import { state, setCountry } from '../state.js';
import { listCountries, multiLatest } from '../worldbank.js';

function numberFmt(n, digits = 0) {
  if (n == null) return '-';
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(n);
}

function bmi(kg, cm) {
  if (!kg || !cm || cm <= 0) return null;
  return kg / ((cm / 100) ** 2);
}

export function dashboardView() {
  return `
    <section class="space-y-6 animate-fade-in" data-view-init="initDashboard">
      <div id="personal-summary" class="hidden card rounded-2xl p-5 bg-gradient-to-br from-brand-900/20 to-surface-800/80 border-brand-700/40">
        <h2 class="font-semibold text-brand-200 mb-3">สรุปส่วนตัว</h2>
        <div id="personal-cards" class="grid grid-cols-2 sm:grid-cols-4 gap-3"></div>
        <a href="#/protocol" class="inline-block mt-3 text-sm text-brand-400 hover:text-brand-300 font-medium">ดูโปรโตคอล →</a>
      </div>
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl sm:text-3xl font-bold text-white tracking-tight">ภาพรวมสุขภาพสาธารณะ</h1>
          <p class="text-slate-400 mt-1">ประเทศ: <span id="country-name" class="font-medium text-slate-200">${state.country.name}</span></p>
        </div>
        <div class="flex gap-2 w-full sm:w-auto">
          <select id="country-select" class="flex-1 sm:flex-none bg-surface-800 border border-surface-600 rounded-xl px-4 py-2.5 text-white input-focus min-w-0"></select>
          <button id="reload-btn" type="button" class="px-4 py-2.5 rounded-xl bg-surface-700 hover:bg-surface-600 text-white font-medium transition-colors">โหลดข้อมูล</button>
        </div>
      </div>
      <div id="dashboard-error" class="hidden rounded-xl bg-red-500/15 border border-red-500/30 px-4 py-3 text-sm text-red-300"></div>
      <div id="stats" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"></div>
      <div class="card rounded-2xl p-5">
        <h2 class="font-semibold text-slate-200 mb-4">แนวโน้ม Life Expectancy</h2>
        <div class="h-64 sm:h-72">
          <canvas id="lifeChart" height="120"></canvas>
        </div>
      </div>
      <p class="text-xs text-slate-500">แหล่งข้อมูล: World Bank Open Data</p>
    </section>
  `;
}

export function initDashboard() {
  const select = document.getElementById('country-select');
  const nameEl = document.getElementById('country-name');
  const reloadBtn = document.getElementById('reload-btn');
  const stats = document.getElementById('stats');
  const summaryEl = document.getElementById('personal-summary');
  const personalCards = document.getElementById('personal-cards');
  let chart;

  function renderPersonalSummary() {
    const hasProfile = state.profile && (state.profile.weightKg != null || state.profile.heightCm != null);
    let checklistCount = 0;
    try {
      const raw = localStorage.getItem('longevity.checklist');
      if (raw) {
        const obj = JSON.parse(raw);
        checklistCount = Object.values(obj).filter(Boolean).length;
      }
    } catch {}
    const logs = state.dailyLogs || [];
    const last7 = logs.filter(l => {
      const d = new Date(l.date + 'T12:00:00');
      const now = new Date();
      return (now - d) / (24 * 60 * 60 * 1000) <= 7;
    }).length;
    if (!hasProfile && checklistCount === 0 && last7 === 0) {
      if (summaryEl) summaryEl.classList.add('hidden');
      return;
    }
    if (summaryEl) summaryEl.classList.remove('hidden');
    if (!personalCards) return;
    const cards = [];
    if (state.profile?.weightKg != null && state.profile?.heightCm != null) {
      const val = bmi(state.profile.weightKg, state.profile.heightCm);
      let cat = 'ปกติ';
      if (val < 18.5) cat = 'น้ำหนักน้อย';
      else if (val >= 23 && val < 25) cat = 'น้ำหนักเกิน';
      else if (val >= 25) cat = 'อ้วน';
      cards.push({ label: 'BMI', value: val.toFixed(1), sub: cat });
    }
    cards.push({ label: 'โปรโตคอล', value: `${checklistCount}/10`, sub: 'รายการที่ทำ' });
    if (logs.length > 0) {
      cards.push({ label: 'บันทึก 7 วัน', value: last7, sub: 'วัน' });
    }
    personalCards.innerHTML = cards.map(c => `
      <div class="card rounded-xl p-3">
        <div class="text-slate-400 text-xs">${c.label}</div>
        <div class="text-lg font-bold text-white">${c.value || '—'}</div>
        <div class="text-xs text-slate-400">${c.sub}</div>
      </div>
    `).join('');
  }

  function showError(msg) {
    const errEl = document.getElementById('dashboard-error');
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }
  }
  function hideError() {
    const errEl = document.getElementById('dashboard-error');
    if (errEl) errEl.classList.add('hidden');
  }

  function fillStats(data) {
    hideError();
    const cards = [
      { label: 'Life Expectancy (ปี)', value: data.lifeExpectancy.value, digits: 1 },
      { label: 'Under-5 Mortality (ต่อ 1,000)', value: data.mortalityUnder5.value, digits: 1 },
      { label: 'Health Spend/Capita (US$)', value: data.healthSpendPerCapita.value, digits: 0 },
      { label: 'Obesity 18+ (%)', value: data.obesity18plus.value, digits: 1 },
      { label: 'Population', value: data.population.value, digits: 0 },
    ];
    if (stats) stats.innerHTML = cards.map(c => `
      <div class="card rounded-xl p-4 hover:border-surface-600 transition-colors">
        <div class="text-slate-400 text-sm">${c.label}</div>
        <div class="text-2xl font-bold text-white mt-1">${numberFmt(c.value, c.digits)}</div>
      </div>
    `).join('');
  }

  async function loadCountries() {
    if (!select) return;
    select.innerHTML = '<option value="">กำลังโหลด...</option>';
    try {
      const countries = await listCountries();
      select.innerHTML = countries.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
      select.value = state.country.id;
    } catch (e) {
      select.innerHTML = '<option value="">โหลดรายชื่อประเทศไม่สำเร็จ</option>';
      console.error(e);
    }
  }

  async function loadData() {
    if (nameEl) nameEl.textContent = state.country.name;
    hideError();
    let data;
    try {
      data = await multiLatest(state.country.id);
    } catch (e) {
      console.error(e);
      showError('โหลดข้อมูลไม่สำเร็จ ลองใหม่หรือตรวจสอบเครือข่าย');
      return;
    }
    fillStats(data);
    const canvas = document.getElementById('lifeChart');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const labels = (data.lifeExpectancy.series || []).map(p => p.date).reverse();
    const values = (data.lifeExpectancy.series || []).map(p => p.value).reverse();
    if (chart) chart.destroy();
    chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Life Expectancy',
          data: values,
          borderColor: '#0ea5e9',
          backgroundColor: 'rgba(14,165,233,0.2)',
          tension: 0.2
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#94a3b8' }, grid: { color: '#1f2937' } },
          y: { ticks: { color: '#94a3b8' }, grid: { color: '#1f2937' } },
        }
      }
    });
  }

  select.addEventListener('change', (e) => {
    const id = e.target.value;
    const text = e.target.options[e.target.selectedIndex].text;
    setCountry(id, text);
  });
  reloadBtn.addEventListener('click', loadData);
  renderPersonalSummary();
  loadCountries().then(loadData);
}

