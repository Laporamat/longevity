import { state } from '../state.js';
import { multiLatest } from '../worldbank.js';

function el(id) { return document.getElementById(id); }
const SYS = 'system', USER = 'user', BOT = 'bot';

function msgHTML(sender, text) {
  const isUser = sender === USER;
  const base = isUser ? 'bg-brand-500/20 border-brand-500/40 ml-auto' : 'bg-surface-800/80 border-surface-600';
  const name = isUser ? 'คุณ' : 'โค้ชอายุยืน';
  return `
    <div class="max-w-[85%] ${base} border rounded-2xl px-4 py-3 animate-fade-in">
      <div class="text-xs font-medium text-slate-400 mb-1.5">${name}</div>
      <div class="whitespace-pre-wrap leading-relaxed text-slate-100">${text}</div>
    </div>
  `;
}

async function simpleBrain(prompt) {
  const p = prompt.toLowerCase();
  // shortcuts
  if (/(hello|สวัสดี)/.test(p)) {
    return 'สวัสดี! ฉันคือผู้ช่วยด้านอายุยืน ช่วยถามได้เลย เช่น “life expectancy ไทยเท่าไหร่” หรือ “โปรโตคอลไม่ตาย”';
  }
  if (/ง่วง|งีบ|นอนหลับ|หลับยาก|นอนไม่หลับ|ตื่นบ่อย|sleep/.test(p)) {
    return [
      'ถ้าง่วง/อยากปรับการนอน:',
      '• จัดตารางตื่น-เข้านอนคงที่ ลดแสงจอ 60–90 นาที ก่อนนอน',
      '• หลีกเลี่ยงคาเฟอีน 8 ชม.ก่อนนอน และแอลกอฮอล์ตอนดึก',
      '• ห้องนอนมืด เงียบ เย็น 18–20°C และใช้เตียงเพื่อหลับเท่านั้น',
      '• ถ้างีบ: 10–20 นาทีช่วงบ่ายต้นๆ เลี่ยงหลัง 16:00',
      '• ถ้า 2 สัปดาห์ยังไม่ดีขึ้นหรือมีกรนดัง/หยุดหายใจ ควรปรึกษาแพทย์',
    ].join('\n');
  }
  if (/คาเฟอีน|กาแฟ|ชา|energy|เครื่องดื่ม/.test(p)) {
    return [
      'แนวทางคาเฟอีนปลอดภัย:',
      '• จำกัด ~200–400 มก./วัน (ขึ้นกับบุคคล)',
      '• หยุดรับหลังบ่ายต้นๆ เพื่อไม่รบกวนการนอน',
      '• หลีกเลี่ยง “คาเฟอีนชดเชย” ตอนเย็น หากง่วงให้งีบสั้นแทน',
    ].join('\n');
  }
  if (/เครียด|วิตก|stress|กังวล/.test(p)) {
    return [
      'จัดการความเครียดระยะสั้น:',
      '• หายใจยาว 4-7-8, เดินเบาๆ 10–20 นาที',
      '• จัดวาระแก้ปัญหา: เขียนสิ่งกวนใจ → งานย่อย → ทำทีละอย่าง',
      '• เลี่ยงข่าว/โซเชียลก่อนนอน 1–2 ชม.',
      '• ถ้ารบกวนชีวิตประจำวันต่อเนื่อง ควรปรึกษาผู้เชี่ยวชาญ',
    ].join('\n');
  }
  if (/โปรโตคอล|protocol|don't.?die|ไม่ตาย/.test(p)) {
    return [
      'โปรโตคอลหลักที่แนะนำ:',
      '• ขับขี่ปลอดภัย/งดเมาแล้วขับ',
      '• ป้องกันหกล้ม/กันแดด/ตรวจผิวหนัง',
      '• ออกกำลังกายแรงต้าน+แอโรบิก',
      '• นอนหลับมีคุณภาพ 7–9 ชม.',
      '• วัคซีน/ทันตสุขภาพ/สุขภาพจิต',
    ].join('\n');
  }
  // world bank facts
  if (/life expectancy|อายุขัย|อายุคาดเฉลี่ย/.test(p)) {
    const data = await multiLatest(state.country.id);
    if (data.lifeExpectancy.value) {
      return `อายุคาดเฉลี่ยใน ${state.country.name} ประมาณ ${data.lifeExpectancy.value.toFixed(1)} ปี (ปี ${data.lifeExpectancy.date})`;
    }
    return 'ยังหาค่าล่าสุดของ life expectancy ไม่ได้';
  }
  if (/mortality|ตาย|เสียชีวิต|ทารก/.test(p)) {
    const data = await multiLatest(state.country.id);
    if (data.mortalityUnder5.value) {
      return `อัตราการเสียชีวิตก่อนอายุ 5 ปีใน ${state.country.name} ≈ ${data.mortalityUnder5.value.toFixed(1)} ต่อ 1,000 (ปี ${data.mortalityUnder5.date})`;
    }
    return 'ยังหาค่า mortality ไม่ได้';
  }
  if (/obes|อ้วน|bmi/.test(p)) {
    const data = await multiLatest(state.country.id);
    if (data.obesity18plus.value) {
      return `สัดส่วนโรคอ้วนผู้ใหญ่ใน ${state.country.name} ≈ ${data.obesity18plus.value.toFixed(1)}% (ปี ${data.obesity18plus.date})`;
    }
  }
  if (/health.*spend|ค่าใช้จ่าย|สุขภาพ|รายหัว/.test(p)) {
    const data = await multiLatest(state.country.id);
    if (data.healthSpendPerCapita.value) {
      return `ค่าใช้จ่ายด้านสุขภาพต่อหัว ≈ $${Math.round(data.healthSpendPerCapita.value).toLocaleString()} USD (ปี ${data.healthSpendPerCapita.date})`;
    }
  }
  // default guidance
  if (/อาหาร|diet|กินอะไร|อาหารอะไรดี/.test(p)) {
    return 'หลักการอาหารเพื่ออายุยืน: โปรตีนพอดี, ใยอาหารสูง, จำกัด ultraprocessed, ควบคุมน้ำตาล/โซเดียม, ความสมดุลพลังงาน';
  }
  if (/ออกกำลังกาย|exercise|workout/.test(p)) {
    return 'โปรแกรมพื้นฐาน: แรงต้าน 2–3 วัน/สัปดาห์, แอโรบิกโซน 2 150–300 นาที/สัปดาห์, HIIT เป็นครั้งคราว, เดินให้เยอะ';
  }
  return [
    'ขยายความอีกนิดได้ไหม? หัวข้อที่ช่วยได้:',
    '• การนอน: ง่วง/นอนไม่หลับ/งีบ',
    '• โภชนาการ: โปรตีน/คาเฟอีน/ควบคุมแคลอรี',
    '• ออกกำลังกาย: แรงต้าน/แอโรบิก/HIIT',
    '• ตัวชี้วัดประเทศ: life expectancy, mortality, obesity ฯลฯ',
  ].join('\n');
}

export function chatView() {
  return `
    <section class="flex flex-col h-[calc(100vh-8rem)] max-h-[700px] animate-fade-in" data-view-init="initChat">
      <div class="mb-4">
        <h1 class="text-2xl sm:text-3xl font-bold text-white tracking-tight">แชทโค้ชอายุยืน</h1>
        <p class="text-slate-400 text-sm mt-1">ประเทศ: ${state.country.name} • ถามเรื่องสุขภาพ อายุขัย โปรโตคอล ได้เลย</p>
      </div>
      <div id="chat-box" class="flex-1 overflow-auto card rounded-2xl p-4 space-y-3 min-h-[200px]">
        ${msgHTML(SYS, 'ทักทายฉันได้เลย เช่น “life expectancy ไทยเท่าไหร่” หรือ “โปรโตคอลไม่ตาย”')}
      </div>
      <form id="chat-form" class="flex gap-2 mt-4">
        <input id="chat-input" class="flex-1 bg-surface-800 border border-surface-600 rounded-xl px-4 py-3 text-white placeholder-slate-500 input-focus" placeholder="พิมพ์คำถาม...">
        <button type="submit" class="px-5 py-3 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">ส่ง</button>
      </form>
    </section>
  `;
}

export function initChat() {
  const box = el('chat-box');
  const form = el('chat-form');
  const input = el('chat-input');
  if (!box || !form || !input) return;
  async function send(msg) {
    const userHTML = msgHTML(USER, msg);
    box.insertAdjacentHTML('beforeend', userHTML);
    box.scrollTop = box.scrollHeight;
    const thinking = msgHTML(BOT, 'กำลังคิด...');
    const temp = document.createElement('div');
    temp.innerHTML = thinking;
    const waitEl = temp.firstElementChild;
    box.appendChild(waitEl);
    try {
      let reply = null;
      try {
        const r = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: state.userId,
            message: msg,
            country: state.country.id,
            countryName: state.country.name
          }),
        });
        if (r.ok) {
          const data = await r.json();
          reply = data.reply;
        }
      } catch {}
      if (!reply) {
        reply = await simpleBrain(msg);
      }
      waitEl.remove();
      box.insertAdjacentHTML('beforeend', msgHTML(BOT, reply));
      box.scrollTop = box.scrollHeight;
    } catch (e) {
      waitEl.remove();
      box.insertAdjacentHTML('beforeend', msgHTML(BOT, 'เกิดข้อผิดพลาด ลองส่งใหม่หรือตรวจสอบเครือข่าย'));
      console.error(e);
    }
  }
  if (!form || !input) return;
  if (form && input) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = input.value.trim();
      if (!msg) return;
      input.value = '';
      send(msg);
    });
  }
}
