import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..', '..');

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

const PORT = process.env.PORT || 8000;
const OTP_TTL_MS = 10 * 60 * 1000;
const WB_API = 'https://api.worldbank.org/v2';

// --- In-memory stores (used when MONGO_URI is not set) ---
const otpStore = new Map();
const sessions = new Map();
const accounts = new Map();
const checklists = new Map();
const chats = [];
const dailyLogs = new Map(); // userId -> { date: { sleepHours, exerciseMinutes, mood, notes } }
const feedbackList = [];
const WB_INDICATORS = {
  lifeExpectancy: 'SP.DYN.LE00.IN',
  mortalityUnder5: 'SH.DYN.MORT',
  healthSpendPerCapita: 'SH.XPD.CHEX.PC.CD',
  obesity18plus: 'SH.STA.OB18.ZS',
  population: 'SP.POP.TOTL',
};
const PROTOCOL_ITEMS = [
  { id: 'drive_safety', label: 'ขับขี่ปลอดภัย: คาดเข็มขัด/หมวกกันน็อค, ไม่เล่นมือถือ' },
  { id: 'no_drunk', label: 'งดเมาแล้วขับ / จำกัดแอลกอฮอล์' },
  { id: 'fall_prevent', label: 'ป้องกันการหกล้ม: รองเท้า/ไฟสว่าง/เก็บพื้นที่' },
  { id: 'sun_protect', label: 'กันแดดและตรวจผิวหนังเป็นประจำ' },
  { id: 'med_adherence', label: 'ทานยา/เสริมอาหารตามแพทย์สั่ง' },
  { id: 'exercise', label: 'ออกกำลังกาย: แรงต้าน + แอโรบิก รวม ≥150 นาที/สัปดาห์' },
  { id: 'sleep', label: 'นอน 7–9 ชั่วโมง คุณภาพดี สม่ำเสมอ' },
  { id: 'dental', label: 'ดูแลสุขภาพช่องปาก: แปรง/ไหมขัดฟัน/พบทันตแพทย์' },
  { id: 'vaccination', label: 'รับวัคซีนตามคำแนะนำอายุและความเสี่ยง' },
  { id: 'relationships', label: 'รักษาความสัมพันธ์/สุขภาพจิต: พูดคุย เชื่อมโยง' },
];
const TIPS = [
  'นอน 7–9 ชม. สม่ำเสมอ ช่วยการฟื้นตัวและฮอร์โมน',
  'ออกกำลังแรงต้าน 2–3 ครั้ง/สัปดาห์ รักษามวลกล้ามเนื้อและกระดูก',
  'กินผักผลไม้หลากสี เพิ่มไฟโตนิวเทรียนต์',
  'จำกัดน้ำตาลและอาหาร ultra-processed',
  'ดื่มน้ำให้พอ ตรวจสีปัสสาวะ',
  'กันแดดและตรวจผิวผิดปกติเป็นประจำ',
  'คาดเข็มขัดและหมวกกันน็อคทุกครั้ง',
  'พบทันตแพทย์และตรวจสุขภาพประจำปี',
  'รักษาความสัมพันธ์และกิจกรรมทางสังคม',
  'จัดการความเครียด: หายใจลึก ออกกำลัง เดิน',
];

// --- Optional MongoDB (only if MONGO_URI set and mongodb installed) ---
let db = null;
const mongoUri = process.env.MONGO_URI;
if (mongoUri) {
  try {
    const { MongoClient } = await import('mongodb');
    const client = new MongoClient(mongoUri);
    await client.connect();
    db = client.db(process.env.DB_NAME || 'longevity');
    console.log('[Node] MongoDB connected');
  } catch (e) {
    console.warn('[Node] MongoDB skip:', e.message || e);
  }
}

function getEmailFromToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  if (db) {
    return db.collection('sessions').findOne({ token }).then(doc => doc?.email ?? null);
  }
  return Promise.resolve(sessions.get(token) ?? null);
}

function getAuth(req, res, next) {
  getEmailFromToken(req.headers.authorization)
    .then(email => {
      req.authEmail = email;
      next();
    })
    .catch(() => { req.authEmail = null; next(); });
}

// --- OTP (dev: log to console) ---
function sendOtpEmail(toEmail, code) {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (host && user && pass) {
    // TODO: use nodemailer if you add it
    console.log('[DEV] OTP for', toEmail, ':', code);
    return true;
  }
  console.log('[DEV] OTP for', toEmail, ':', code);
  return true;
}

// --- World Bank ---
async function wbFetch(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`WB ${res.status}`);
  return res.json();
}

async function latestIndicator(country, indicatorId) {
  const url = `${WB_API}/country/${country}/indicator/${indicatorId}?format=json&per_page=60`;
  const data = await wbFetch(url).catch(() => []);
  const arr = Array.isArray(data) && data[1] ? data[1] : [];
  const withVal = arr.filter(d => d.value != null);
  const latest = withVal[0];
  const series = withVal.map(d => ({ date: d.date, value: d.value }));
  return latest ? { value: latest.value, date: latest.date, series } : { value: null, date: null, series: [] };
}

async function fetchCountries() {
  const url = `${WB_API}/country?format=json&per_page=400`;
  const data = await wbFetch(url).catch(() => []);
  const arr = Array.isArray(data) && data[1] ? data[1] : [];
  return arr
    .filter(c => c.region?.value !== 'Aggregates')
    .map(c => ({ id: c.id, name: c.name, region: c.region?.value }));
}

async function multiLatestIndicators(country) {
  const ids = Object.values(WB_INDICATORS);
  const results = await Promise.all(ids.map(id => latestIndicator(country, id)));
  return {
    lifeExpectancy: results[0],
    mortalityUnder5: results[1],
    healthSpendPerCapita: results[2],
    obesity18plus: results[3],
    population: results[4],
  };
}

async function chatBrain(msg, country, countryName) {
  const q = (msg || '').toLowerCase();
  const name = countryName || country;
  if (/สวัสดี|hello/.test(q)) return 'สวัสดี ฉันคือผู้ช่วยด้านอายุยืน';
  if (/โปรโตคอล|don't|protocol|ไม่ตาย/.test(q)) return 'หลัก: ความปลอดภัยการขับขี่, ป้องกันหกล้ม, กันแดด, ออกกำลังกาย, นอน, วัคซีน, ทันตกรรม, สุขภาพจิต';
  if (/life|อายุขัย/.test(q)) {
    const d = await latestIndicator(country, 'SP.DYN.LE00.IN');
    if (d.value != null) return `อายุคาดเฉลี่ยใน ${name} ≈ ${Number(d.value).toFixed(1)} ปี (ปี ${d.date})`;
    return 'ยังหาค่า life expectancy ไม่ได้';
  }
  if (/mortality|ตาย|ทารก/.test(q)) {
    const d = await latestIndicator(country, 'SH.DYN.MORT');
    if (d.value != null) return `Under-5 mortality ใน ${name} ≈ ${Number(d.value).toFixed(1)} ต่อ 1,000 (ปี ${d.date})`;
    return 'ยังหาค่า mortality ไม่ได้';
  }
  if (/obes|อ้วน/.test(q)) {
    const d = await latestIndicator(country, 'SH.STA.OB18.ZS');
    if (d.value != null) return `Obesity 18+ ใน ${name} ≈ ${Number(d.value).toFixed(1)}% (ปี ${d.date})`;
    return 'ยังหาค่า obesity ไม่ได้';
  }
  if (/spend|ค่าใช้จ่าย|รายหัว/.test(q)) {
    const d = await latestIndicator(country, 'SH.XPD.CHEX.PC.CD');
    if (d.value != null) return `Health spend/Capita ใน ${name} ≈ $${Math.round(Number(d.value)).toLocaleString()} USD (ปี ${d.date})`;
    return 'ยังหาค่า spend ไม่ได้';
  }
  if (/อาหาร|diet/.test(q)) return 'หลักการอาหาร: โปรตีนพอดี ใยอาหารสูง จำกัด ultraprocessed คุมแคลอรี น้ำตาล โซเดียม';
  if (/ออกกำลังกาย|exercise|workout/.test(q)) return 'แนะนำ: แรงต้าน 2–3 วัน/สัปดาห์ แอโรบิก 150–300 นาที/สัปดาห์ HIIT เป็นครั้งคราว เดินให้เยอะ';
  return 'ลองถามเรื่อง life expectancy, mortality, obesity, diet, exercise หรือโปรโตคอลไม่ตาย';
}

// --- Plan ---
function planForCountry() {
  return {
    shortTerm: [
      'ตรวจสอบและคาดเข็มขัด/หมวกกันน็อคทุกครั้ง',
      'ตั้งเป้านอน 7–9 ชม. และปิดจอก่อนนอน 1 ชม.',
      'เดินหรือออกกำลังเบาๆ อย่างน้อย 10 นาทีวันนี้',
      'ดื่มน้ำให้เพียงพอ และจำกัดเครื่องดื่มหวาน',
      'นัดวัคซีน/ตรวจสุขภาพประจำปีถ้ายังไม่ทำ',
    ],
    longTerm: [
      'ออกกำลังแรงต้าน 2–3 ครั้ง/สัปดาห์ และแอโรบิก 150 นาที/สัปดาห์',
      'รับประทานอาหารหลากหลาย เน้นผักผลไม้และโปรตีนคุณภาพ',
      'จัดการความเครียดและรักษาความสัมพันธ์ทางสังคม',
      'ป้องกันหกล้ม: ไฟสว่าง รองเท้าเหมาะสม เก็บของให้เป็นที่',
      'พบทันตแพทย์และตรวจผิวหนังเป็นประจำ',
    ],
  };
}

// ---------- API routes ----------

app.post('/api/auth/request-otp', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return res.status(400).json({ detail: 'Invalid email' });
  }
  const code = crypto.randomInt(0, 1e6).toString().padStart(6, '0');
  otpStore.set(email, { code, expires: Date.now() + OTP_TTL_MS });
  if (!sendOtpEmail(email, code)) {
    return res.status(503).json({ detail: 'Failed to send email' });
  }
  res.json({});
});

app.post('/api/auth/verify-otp', (req, res) => {
  const email = (req.body?.email || '').trim().toLowerCase();
  const code = (req.body?.code || '').trim();
  if (!email || !code) {
    return res.status(400).json({ detail: 'email and code required' });
  }
  const entry = otpStore.get(email);
  if (!entry) {
    return res.status(400).json({ detail: 'Invalid or expired code' });
  }
  if (Date.now() > entry.expires) {
    otpStore.delete(email);
    return res.status(400).json({ detail: 'Code expired' });
  }
  if (entry.code !== code) {
    return res.status(400).json({ detail: 'Invalid code' });
  }
  otpStore.delete(email);
  const token = crypto.randomBytes(32).toString('base64url');
  const session = { token, email, createdAt: new Date() };
  if (db) {
    db.collection('sessions').insertOne(session).catch(() => {});
  } else {
    sessions.set(token, email);
  }
  res.json({ token, email });
});

app.get('/api/account', getAuth, (req, res) => {
  if (!req.authEmail) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }
  const done = (payload) => res.json(payload);
  if (db) {
    db.collection('accounts').findOne({ email: req.authEmail })
      .then(acc => done({ weightKg: acc?.weightKg ?? null, heightCm: acc?.heightCm ?? null }))
      .catch(() => done({ weightKg: null, heightCm: null }));
  } else {
    const acc = accounts.get(req.authEmail) || {};
    done({ weightKg: acc.weightKg ?? null, heightCm: acc.heightCm ?? null });
  }
});

app.post('/api/account', getAuth, (req, res) => {
  if (!req.authEmail) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }
  const { weightKg, heightCm } = req.body || {};
  const payload = { email: req.authEmail, updatedAt: new Date() };
  if (weightKg != null) payload.weightKg = weightKg;
  if (heightCm != null) payload.heightCm = heightCm;
  if (db) {
    db.collection('accounts').updateOne(
      { email: req.authEmail },
      { $set: payload },
      { upsert: true }
    ).then(() => res.json({})).catch(() => res.status(500).json({ detail: 'Error' }));
  } else {
    const acc = accounts.get(req.authEmail) || {};
    if (weightKg != null) acc.weightKg = weightKg;
    if (heightCm != null) acc.heightCm = heightCm;
    acc.updatedAt = new Date();
    accounts.set(req.authEmail, acc);
    res.json({});
  }
});

app.get('/api/checklist', (req, res) => {
  const userId = (req.query.userId || '').trim();
  if (!userId) {
    return res.status(400).json({ detail: 'userId required' });
  }
  const send = (items) => res.json({ items: items || {} });
  if (db) {
    db.collection('checklists').findOne({ userId })
      .then(doc => send(doc?.items))
      .catch(() => send({}));
  } else {
    const doc = checklists.get(userId);
    send(doc?.items ?? {});
  }
});

app.post('/api/checklist', (req, res) => {
  const { userId, items } = req.body || {};
  if (!userId) {
    return res.status(400).json({ detail: 'userId required' });
  }
  if (db) {
    db.collection('checklists').updateOne(
      { userId },
      { $set: { items: items || {}, updatedAt: new Date() } },
      { upsert: true }
    ).then(() => res.json({})).catch(() => res.status(500).json({ detail: 'Error' }));
  } else {
    checklists.set(userId, { items: items || {}, updatedAt: new Date() });
    res.json({});
  }
});

app.get('/api/plan', (req, res) => {
  res.json(planForCountry(req.query.country || 'THA'));
});

app.post('/api/chat', async (req, res) => {
  const { userId, message, country, countryName } = req.body || {};
  try {
    const reply = await chatBrain(message, country || 'THA', countryName);
    if (db) {
      await db.collection('chats').insertOne({
        userId,
        message,
        reply,
        country: country || 'THA',
        countryName,
        ts: new Date(),
      });
    } else {
      chats.push({ userId, message, reply, ts: new Date() });
    }
    res.json({ reply });
  } catch (e) {
    console.error(e);
    res.status(500).json({ reply: 'เกิดข้อผิดพลาด ลองใหม่' });
  }
});

// ---------- Health & Version ----------
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString(), db: !!db });
});

app.get('/api/version', (req, res) => {
  res.json({ version: '1.0.0', name: 'longevity-api' });
});

// ---------- Countries & Indicators ----------
app.get('/api/countries', async (req, res) => {
  try {
    const list = await fetchCountries();
    res.json(list);
  } catch (e) {
    res.status(502).json({ detail: 'Failed to fetch countries' });
  }
});

app.get('/api/health/indicators', async (req, res) => {
  const country = (req.query.country || 'THA').trim();
  try {
    const data = await multiLatestIndicators(country);
    res.json(data);
  } catch (e) {
    res.status(502).json({ detail: 'Failed to fetch indicators' });
  }
});

app.get('/api/health/trend', async (req, res) => {
  const country = (req.query.country || 'THA').trim();
  const indicator = (req.query.indicator || WB_INDICATORS.lifeExpectancy).trim();
  try {
    const result = await latestIndicator(country, indicator);
    res.json({ value: result.value, date: result.date, series: result.series || [] });
  } catch (e) {
    res.status(502).json({ detail: 'Failed to fetch trend' });
  }
});

// ---------- Me & Profile (alias) ----------
app.get('/api/me', getAuth, (req, res) => {
  if (!req.authEmail) return res.status(401).json({ detail: 'Not authenticated' });
  res.json({ email: req.authEmail });
});

app.get('/api/profile', getAuth, (req, res) => {
  if (!req.authEmail) return res.status(401).json({ detail: 'Not authenticated' });
  const done = (p) => res.json(p);
  if (db) {
    db.collection('accounts').findOne({ email: req.authEmail })
      .then(acc => done({ email: req.authEmail, weightKg: acc?.weightKg ?? null, heightCm: acc?.heightCm ?? null }))
      .catch(() => done({ email: req.authEmail, weightKg: null, heightCm: null }));
  } else {
    const acc = accounts.get(req.authEmail) || {};
    done({ email: req.authEmail, weightKg: acc.weightKg ?? null, heightCm: acc.heightCm ?? null });
  }
});

// ---------- Daily logs ----------
app.get('/api/logs', (req, res) => {
  const userId = (req.query.userId || '').trim();
  const from = (req.query.from || '').trim();
  const to = (req.query.to || '').trim();
  if (!userId) return res.status(400).json({ detail: 'userId required' });
  const run = async () => {
    let list = db
      ? await db.collection('logs').find({ userId }).sort({ date: -1 }).limit(100).toArray()
      : Object.entries(dailyLogs.get(userId) || {}).map(([date, v]) => ({ date, ...v })).sort((a, b) => b.date.localeCompare(a.date));
    if (from) list = list.filter(l => l.date >= from);
    if (to) list = list.filter(l => l.date <= to);
    res.json({ logs: list });
  };
  run().catch(() => res.status(500).json({ detail: 'Error' }));
});

app.post('/api/logs', (req, res) => {
  const userId = (req.body?.userId || '').trim();
  const { date, sleepHours, exerciseMinutes, mood, notes } = req.body || {};
  if (!userId || !date) return res.status(400).json({ detail: 'userId and date required' });
  const entry = { date: String(date).slice(0, 10), userId, updatedAt: new Date() };
  if (sleepHours != null) entry.sleepHours = Number(sleepHours);
  if (exerciseMinutes != null) entry.exerciseMinutes = Number(exerciseMinutes);
  if (mood != null) entry.mood = Number(mood);
  if (notes != null) entry.notes = String(notes).slice(0, 500);
  if (db) {
    db.collection('logs').updateOne(
      { userId, date: entry.date },
      { $set: entry },
      { upsert: true }
    ).then(() => res.json({ ok: true })).catch(() => res.status(500).json({ detail: 'Error' }));
  } else {
    const map = dailyLogs.get(userId) || {};
    map[entry.date] = entry;
    dailyLogs.set(userId, map);
    res.json({ ok: true });
  }
});

app.delete('/api/logs/:date', (req, res) => {
  const userId = (req.query.userId || '').trim();
  const date = (req.params.date || '').slice(0, 10);
  if (!userId) return res.status(400).json({ detail: 'userId required' });
  if (db) {
    db.collection('logs').deleteOne({ userId, date }).then(() => res.json({ ok: true })).catch(() => res.status(500).json({ detail: 'Error' }));
  } else {
    const map = dailyLogs.get(userId);
    if (map) { delete map[date]; dailyLogs.set(userId, map); }
    res.json({ ok: true });
  }
});

// ---------- Protocol items & stats ----------
app.get('/api/protocol/items', (req, res) => {
  res.json({ items: PROTOCOL_ITEMS });
});

app.get('/api/protocol/stats', (req, res) => {
  const userId = (req.query.userId || '').trim();
  if (!userId) return res.status(400).json({ detail: 'userId required' });
  const send = (count, total) => res.json({ completed: count, total, percent: total ? Math.round((100 * count) / total) : 0 });
  if (db) {
    db.collection('checklists').findOne({ userId })
      .then(doc => {
        const items = doc?.items || {};
        const count = Object.values(items).filter(Boolean).length;
        send(count, PROTOCOL_ITEMS.length);
      })
      .catch(() => send(0, PROTOCOL_ITEMS.length));
  } else {
    const doc = checklists.get(userId);
    const items = doc?.items || {};
    const count = Object.values(items).filter(Boolean).length;
    send(count, PROTOCOL_ITEMS.length);
  }
});

// ---------- Stats summary ----------
app.get('/api/stats/summary', getAuth, (req, res) => {
  const userId = (req.query.userId || req.authEmail || '').trim();
  if (!userId) return res.status(400).json({ detail: 'userId or auth required' });
  const email = req.authEmail || userId;
  const out = { bmi: null, protocolCompleted: 0, protocolTotal: PROTOCOL_ITEMS.length, logsLast7: 0 };
  const done = () => res.json(out);
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  Promise.all([
    db ? db.collection('accounts').findOne({ email }) : Promise.resolve(accounts.get(email) || {}),
    db ? db.collection('checklists').findOne({ userId }) : Promise.resolve(checklists.get(userId)),
    db ? db.collection('logs').countDocuments({ userId, date: { $gte: weekAgo } }) : Promise.resolve(
      Object.keys(dailyLogs.get(userId) || {}).filter(d => d >= weekAgo).length
    ),
  ]).then(([acc, cl, logs7]) => {
    if (acc?.weightKg != null && acc?.heightCm != null) {
      const m = acc.heightCm / 100;
      out.bmi = Number((acc.weightKg / (m * m)).toFixed(1));
    }
    if (cl?.items) out.protocolCompleted = Object.values(cl.items).filter(Boolean).length;
    out.logsLast7 = typeof logs7 === 'number' ? logs7 : 0;
    done();
  }).catch(() => done());
});

// ---------- Chat history ----------
app.get('/api/chat/history', (req, res) => {
  const userId = (req.query.userId || '').trim();
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  if (!userId) return res.status(400).json({ detail: 'userId required' });
  if (db) {
    db.collection('chats').find({ userId }).sort({ ts: -1 }).limit(limit).toArray()
      .then(list => res.json({ history: list.reverse() }))
      .catch(() => res.json({ history: [] }));
  } else {
    const list = chats.filter(c => c.userId === userId).slice(-limit);
    res.json({ history: list });
  }
});

// ---------- Tips ----------
app.get('/api/tips', (req, res) => {
  const random = req.query.random !== undefined && req.query.random !== 'false';
  if (random) {
    const one = TIPS[Math.floor(Math.random() * TIPS.length)];
    return res.json({ tip: one, all: undefined });
  }
  res.json({ tips: TIPS });
});

// ---------- Feedback ----------
app.post('/api/feedback', (req, res) => {
  const { email, message, page } = req.body || {};
  const entry = { email: (email || '').slice(0, 200), message: (message || '').slice(0, 2000), page: (page || '').slice(0, 100), ts: new Date() };
  if (db) {
    db.collection('feedback').insertOne(entry).then(() => res.json({ ok: true })).catch(() => res.status(500).json({ detail: 'Error' }));
  } else {
    feedbackList.push(entry);
    res.json({ ok: true });
  }
});

// ---------- Static (optional) ----------
const serveStatic = process.env.SERVE_STATIC === '1' || process.env.SERVE_STATIC === 'true';
const indexPath = path.join(projectRoot, 'index.html');
const webPath = path.join(projectRoot, 'web');

if (serveStatic && fs.existsSync(indexPath)) {
  app.use('/web', express.static(webPath));
  app.get('/', (req, res) => res.sendFile(indexPath));
  app.get('/index.html', (req, res) => res.sendFile(indexPath));
  console.log('[Node] Serving frontend from', projectRoot);
}

app.listen(PORT, () => {
  console.log(`[Node] Longevity API http://localhost:${PORT}`);
  if (serveStatic) console.log('[Node] Open http://localhost:' + PORT + ' for the app');
});
