import { state, setProfile } from '../state.js';

function bmi(kg, cm) {
  if (!kg || !cm || cm <= 0) return null;
  const m = cm / 100;
  return kg / (m * m);
}

export function accountView() {
  return `
    <section class="max-w-2xl animate-fade-in" data-view-init="initAccount">
      <div class="mb-6">
        <h1 class="text-2xl sm:text-3xl font-bold text-white tracking-tight">บัญชีผู้ใช้</h1>
        <p class="text-slate-400 mt-1">จัดการน้ำหนักและส่วนสูง สำหรับคำนวณ BMI</p>
      </div>
      <div class="card rounded-2xl p-6 shadow-card">
        <form id="acct-form" class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-slate-300 mb-2">อีเมล</label>
            <input id="email" disabled class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-slate-400 cursor-not-allowed" />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label for="weight" class="block text-sm font-medium text-slate-300 mb-2">น้ำหนัก (กก.)</label>
              <input id="weight" type="number" step="0.1" min="0" placeholder="65" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 input-focus" />
            </div>
            <div>
              <label for="height" class="block text-sm font-medium text-slate-300 mb-2">ส่วนสูง (ซม.)</label>
              <input id="height" type="number" step="0.1" min="0" placeholder="170" class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 input-focus" />
            </div>
          </div>
        </form>
        <div id="bmi" class="mt-4 text-slate-300 font-medium"></div>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <button id="save" type="button" class="px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">บันทึก</button>
          <span id="status" class="text-sm text-slate-400"></span>
        </div>
        <div id="account-error" class="hidden mt-3 rounded-xl bg-red-500/15 border border-red-500/30 px-4 py-2 text-sm text-red-300"></div>
      </div>
    </section>
  `;
}

export function initAccount() {
  const emailEl = document.getElementById('email');
  const wEl = document.getElementById('weight');
  const hEl = document.getElementById('height');
  const statusEl = document.getElementById('status');
  const bmiEl = document.getElementById('bmi');
  const errorEl = document.getElementById('account-error');

  if (!emailEl || !wEl || !hEl) return;

  emailEl.value = state.user?.email || '(ยังไม่เข้าสู่ระบบ)';
  if (!state.user && state.profile) {
    if (state.profile.weightKg != null) wEl.value = state.profile.weightKg;
    if (state.profile.heightCm != null) hEl.value = state.profile.heightCm;
  }

  function showError(msg) {
    if (errorEl) {
      errorEl.textContent = msg;
      errorEl.classList.remove('hidden');
    }
  }
  function hideError() {
    if (errorEl) errorEl.classList.add('hidden');
  }

  function renderBMI() {
    const val = bmi(parseFloat(wEl.value), parseFloat(hEl.value));
    if (bmiEl) {
      if (val) {
        let cat = 'ปกติ';
        if (val < 18.5) cat = 'น้ำหนักน้อย';
        else if (val >= 23 && val < 25) cat = 'น้ำหนักเกิน';
        else if (val >= 25) cat = 'อ้วน';
        bmiEl.textContent = `BMI ≈ ${val.toFixed(1)} (${cat})`;
      } else {
        bmiEl.textContent = '';
      }
    }
  }

  wEl.addEventListener('input', renderBMI);
  hEl.addEventListener('input', renderBMI);

  async function load() {
    if (state.user?.token) {
      if (statusEl) statusEl.textContent = 'กำลังโหลด...';
      hideError();
      try {
        const r = await fetch('/api/account', { headers: { 'Authorization': 'Bearer ' + state.user.token } });
        if (r.ok) {
          const data = await r.json();
          if (data.weightKg != null) wEl.value = data.weightKg;
          if (data.heightCm != null) hEl.value = data.heightCm;
          renderBMI();
        } else {
          showError('โหลดข้อมูลไม่สำเร็จ');
        }
      } catch (e) {
        showError('การเชื่อมต่อขัดข้อง');
        console.error(e);
      }
      if (statusEl) statusEl.textContent = '';
    } else {
      if (statusEl) statusEl.textContent = 'บันทึกเก็บในเครื่องได้โดยไม่ต้องเข้าสู่ระบบ';
    }
  }

  async function save() {
    const weightKg = parseFloat(wEl.value) || null;
    const heightCm = parseFloat(hEl.value) || null;
    setProfile(weightKg, heightCm);
    hideError();
    if (state.user?.token) {
      if (statusEl) statusEl.textContent = 'กำลังบันทึก...';
      try {
        const r = await fetch('/api/account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + state.user.token },
          body: JSON.stringify({ weightKg, heightCm }),
        });
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          showError(data.detail || 'บันทึกไม่สำเร็จ');
          if (statusEl) statusEl.textContent = '';
          return;
        }
        if (statusEl) statusEl.textContent = 'บันทึกแล้ว';
      } catch (e) {
        showError('การเชื่อมต่อขัดข้อง');
        if (statusEl) statusEl.textContent = '';
        console.error(e);
        return;
      }
    } else {
      if (statusEl) statusEl.textContent = 'บันทึกในเครื่องแล้ว';
    }
    renderBMI();
  }

  const saveBtn = document.getElementById('save');
  if (saveBtn) saveBtn.addEventListener('click', save);
  load();
}
