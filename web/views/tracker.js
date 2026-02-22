import { state } from '../state.js';

const STORAGE_KEY = 'longevity.dailyLogs';
const MOOD_LABELS = ['', 'แย่มาก', 'แย่', 'ปานกลาง', 'ดี', 'ดีมาก'];

function loadLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    state.dailyLogs = Array.isArray(arr) ? arr : [];
  } catch {
    state.dailyLogs = [];
  }
  return state.dailyLogs;
}

function saveLogs(logs) {
  state.dailyLogs = logs;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
}

function dateKey(d) {
  const x = d instanceof Date ? d : new Date(d);
  return x.toISOString().slice(0, 10);
}

function formatDateThai(key) {
  const d = new Date(key + 'T12:00:00');
  return d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function trackerView() {
  return `
    <section class="space-y-6 animate-fade-in" data-view-init="initTracker">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-white tracking-tight">บันทึกประจำวัน</h1>
        <p class="text-slate-400 mt-1">บันทึกการนอน ออกกำลังกาย อารมณ์ เพื่อติดตามแนวโน้มสุขภาพ</p>
      </div>
      <div class="card rounded-2xl p-5">
        <h2 class="font-semibold text-slate-200 mb-4">เพิ่มบันทึก</h2>
        <form id="tracker-form" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label for="log-date" class="block text-sm font-medium text-slate-300 mb-2">วันที่</label>
            <input id="log-date" type="date" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white input-focus" required />
          </div>
          <div>
            <label for="log-sleep" class="block text-sm font-medium text-slate-300 mb-2">ชั่วโมงนอน</label>
            <input id="log-sleep" type="number" min="0" max="24" step="0.5" placeholder="7" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 input-focus" />
          </div>
          <div>
            <label for="log-exercise" class="block text-sm font-medium text-slate-300 mb-2">ออกกำลังกาย (นาที)</label>
            <input id="log-exercise" type="number" min="0" max="300" placeholder="30" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 input-focus" />
          </div>
          <div>
            <label for="log-mood" class="block text-sm font-medium text-slate-300 mb-2">อารมณ์ (1–5)</label>
            <select id="log-mood" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white input-focus">
              <option value="">-- เลือก --</option>
              <option value="1">1 - แย่มาก</option>
              <option value="2">2 - แย่</option>
              <option value="3">3 - ปานกลาง</option>
              <option value="4">4 - ดี</option>
              <option value="5">5 - ดีมาก</option>
            </select>
          </div>
          <div class="sm:col-span-2 lg:col-span-4">
            <label for="log-notes" class="block text-sm font-medium text-slate-300 mb-2">หมายเหตุ</label>
            <input id="log-notes" type="text" placeholder="เช่น วิ่ง 5 km, นอนดึก" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 input-focus" />
          </div>
          <div>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">บันทึก</button>
          </div>
        </form>
      </div>
      <div class="card rounded-2xl p-5">
        <h2 class="font-semibold text-slate-200 mb-3">บันทึกล่าสุด</h2>
        <div id="tracker-list" class="space-y-2 text-sm"></div>
        <p id="tracker-empty" class="text-slate-500 py-4 hidden">ยังไม่มีบันทึก — กรอกฟอร์มด้านบนเพื่อเพิ่ม</p>
      </div>
    </section>
  `;
}

export function initTracker() {
  const form = document.getElementById('tracker-form');
  const dateEl = document.getElementById('log-date');
  const listEl = document.getElementById('tracker-list');
  const emptyEl = document.getElementById('tracker-empty');

  dateEl.value = dateKey(new Date());

  function renderList() {
    const logs = loadLogs().slice().sort((a, b) => (b.date > a.date ? 1 : -1)).slice(0, 30);
    if (logs.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');
    listEl.innerHTML = logs.map(log => {
      const sleep = log.sleepHours != null ? `${log.sleepHours} ชม.` : '–';
      const ex = log.exerciseMinutes != null ? `${log.exerciseMinutes} นาที` : '–';
      const mood = log.mood != null ? MOOD_LABELS[log.mood] || log.mood : '–';
      const notes = log.notes ? ` · ${log.notes}` : '';
      return `
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 border-b border-slate-800 last:border-0">
          <span class="font-medium text-slate-200">${formatDateThai(log.date)}</span>
          <span class="text-slate-400">นอน ${sleep}</span>
          <span class="text-slate-400">ออกกำลัง ${ex}</span>
          <span class="text-slate-400">อารมณ์ ${mood}</span>
          <span class="text-slate-500 truncate max-w-[200px]">${notes}</span>
          <button data-date="${log.date}" type="button" class="text-red-400 hover:text-red-300 ml-auto text-xs font-medium">ลบ</button>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('button[data-date]').forEach(btn => {
      btn.addEventListener('click', () => {
        const logs = loadLogs().filter(l => l.date !== btn.getAttribute('data-date'));
        saveLogs(logs);
        renderList();
      });
    });
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const date = dateEl.value;
    const sleepEl = document.getElementById('log-sleep');
    const exEl = document.getElementById('log-exercise');
    const moodEl = document.getElementById('log-mood');
    const notesEl = document.getElementById('log-notes');
    const sleepHours = sleepEl.value ? parseFloat(sleepEl.value) : null;
    const exerciseMinutes = exEl.value ? parseInt(exEl.value, 10) : null;
    const mood = moodEl.value ? parseInt(moodEl.value, 10) : null;
    const notes = (notesEl.value || '').trim() || null;

    const logs = loadLogs();
    const idx = logs.findIndex(l => l.date === date);
    const entry = { date, sleepHours, exerciseMinutes, mood, notes };
    if (idx >= 0) logs[idx] = entry;
    else logs.push(entry);
    saveLogs(logs);
    renderList();
    sleepEl.value = '';
    exEl.value = '';
    moodEl.value = '';
    notesEl.value = '';
  });

  loadLogs();
  renderList();
}
