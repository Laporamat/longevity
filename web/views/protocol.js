const checklist = [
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

function loadState() {
  return {};
}
function saveState(map) {
}

export function protocolView() {
  return `
    <section class="space-y-6 animate-fade-in" data-view-init="initProtocol">
      <div>
        <h1 class="text-2xl sm:text-3xl font-bold text-white tracking-tight">Don't-Die Protocol</h1>
        <p class="text-slate-400 mt-1">เช็คลิสต์นิสัยพื้นฐาน ลดความเสี่ยงที่ป้องกันได้</p>
      </div>
      <div id="protocol-progress" class="hidden card rounded-xl p-4">
        <div class="flex justify-between text-sm text-slate-400 mb-2">
          <span>ความคืบหน้า</span>
          <span id="protocol-count" class="font-semibold text-brand-400">0/10</span>
        </div>
        <div class="h-2.5 bg-surface-800 rounded-full overflow-hidden">
          <div id="protocol-bar" class="h-full bg-brand-500 rounded-full transition-all duration-300" style="width: 0%"></div>
        </div>
      </div>
      <div id="checklist" class="grid grid-cols-1 sm:grid-cols-2 gap-3"></div>
      <div id="protocol-plan-box" class="card rounded-2xl p-5">
        <div class="text-slate-400">กำลังโหลดแผนอัตโนมัติ...</div>
      </div>
      <div class="card rounded-2xl p-5">
        <h2 class="font-semibold text-slate-200 mb-3">คำแนะนำโดยรวม</h2>
        <ul class="list-disc pl-5 text-slate-300 space-y-2">
          <li>โฟกัส high-impact: อุบัติเหตุ, แอลกอฮอล์, หกล้ม, หัวใจและหลอดเลือด</li>
          <li>ทำเล็กๆ สม่ำเสมอ ดีกว่าหนักๆ แล้วหยุด</li>
          <li>ติดตามตัวชี้วัดหลักกับแพทย์ผู้ดูแล</li>
        </ul>
      </div>
    </section>
  `;
}

export function initProtocol() {
  const container = document.getElementById('checklist');
  const map = loadState();
  const uid = localStorage.getItem('longevity.userId');
  const base = '';
  const planBoxId = 'auto-plan-box';
  const effectiveUserId = (window.state?.user?.email) || uid;
  async function fetchRemote() {
    try {
      const r = await fetch('/api/checklist?userId=' + encodeURIComponent(effectiveUserId), {
        headers: window.state?.user?.token ? { 'Authorization': 'Bearer ' + window.state.user.token } : {}
      });
      if (!r.ok) throw new Error('bad');
      const data = await r.json();
      Object.assign(map, data.items || {});
    } catch {
      try {
        const local = JSON.parse(localStorage.getItem('longevity.checklist') || '{}');
        Object.assign(map, local);
      } catch {}
    }
  }
  async function persistRemote() {
    try {
      await fetch('/api/checklist', {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, window.state?.user?.token ? { 'Authorization': 'Bearer ' + window.state.user.token } : {}),
        body: JSON.stringify({ userId: effectiveUserId, items: map }),
      });
    } catch {
      localStorage.setItem('longevity.checklist', JSON.stringify(map));
    }
  }
  function updateProgress() {
    const count = Object.values(map).filter(Boolean).length;
    const total = checklist.length;
    const progressEl = document.getElementById('protocol-progress');
    const countEl = document.getElementById('protocol-count');
    const barEl = document.getElementById('protocol-bar');
    if (progressEl) progressEl.classList.remove('hidden');
    if (countEl) countEl.textContent = `${count}/${total}`;
    if (barEl) barEl.style.width = total ? (100 * count / total) + '%' : '0%';
  }

  function render() {
    if (!container) return;
    container.innerHTML = checklist.map(item => {
      const checked = !!map[item.id];
      return `
        <label class="flex items-start gap-3 card rounded-xl p-4 cursor-pointer hover:border-surface-600 transition-colors">
          <input data-id="${item.id}" type="checkbox" ${checked ? 'checked' : ''} class="mt-1 size-5 accent-brand-500 rounded">
          <span class="text-slate-200">${item.label}</span>
        </label>
      `;
    }).join('');
    updateProgress();
    const planBox = document.getElementById('protocol-plan-box');
    if (!planBox) return;
    planBox.innerHTML = '<div class="text-slate-400">กำลังโหลดแผนอัตโนมัติ...</div>';
    container.querySelectorAll('input[type="checkbox"]').forEach(input => {
      input.addEventListener('change', (e) => {
        map[e.target.getAttribute('data-id')] = e.target.checked;
        persistRemote();
        updateProgress();
      });
    });
  }
  async function loadPlan() {
    const planBox = document.getElementById('protocol-plan-box');
    if (!planBox) return;
    try {
      const r = await fetch('/api/plan?country=' + encodeURIComponent(window.state?.country?.id || 'THA'));
      if (!r.ok) throw new Error('bad');
      const data = await r.json();
      const short = (data.shortTerm || []).map(s => `<li class="text-slate-300">${s}</li>`).join('');
      const long = (data.longTerm || []).map(s => `<li class="text-slate-300">${s}</li>`).join('');
      planBox.innerHTML = `
        <h3 class="font-semibold text-slate-200 mb-3">แผนอัตโนมัติ</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div class="text-slate-400 text-sm mb-2">ระยะสั้น</div>
            <ul class="list-disc pl-5 space-y-1">${short}</ul>
          </div>
          <div>
            <div class="text-slate-400 text-sm mb-2">ระยะยาว</div>
            <ul class="list-disc pl-5 space-y-1">${long}</ul>
          </div>
        </div>
      `;
    } catch {
      planBox.innerHTML = '<div class="text-slate-400">ไม่สามารถโหลดแผนอัตโนมัติ (ตรวจสอบเครือข่ายหรือ backend)</div>';
    }
  }
  fetchRemote().then(render).then(loadPlan);
}
