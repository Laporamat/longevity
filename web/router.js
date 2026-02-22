const routes = {};

export function registerRoute(path, render) {
  routes[path] = render;
}

function notFound() {
  return `
    <section class="max-w-md mx-auto py-16 text-center animate-fade-in">
      <h1 class="text-2xl font-bold text-white mb-2">ไม่พบหน้า</h1>
      <p class="text-slate-400 mb-6">ตรวจสอบ URL อีกครั้ง</p>
      <a href="#/" class="inline-block px-5 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">กลับหน้าหลัก</a>
    </section>
  `;
}

export function navigate() {
  const rawHash = window.location.hash || '#/';
  const hash = rawHash.split('?')[0] || '#/';
  const route = routes[hash] || routes['#/'] || routes['#/dashboard'] || notFound;
  const app = document.getElementById('app');
  if (app) app.innerHTML = route();
  const init = document.querySelector('[data-view-init]');
  if (init) {
    const fnName = init.getAttribute('data-view-init');
    if (fnName && typeof window[fnName] === 'function') window[fnName]();
  }
  if (typeof window.updateNavActive === 'function') window.updateNavActive();
}

export function startRouter() {
  window.addEventListener('hashchange', navigate);
  navigate();
}

