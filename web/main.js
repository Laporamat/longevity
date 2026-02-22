import { startRouter, registerRoute } from './router.js';
import { loadPersisted, logout, state } from './state.js';
import { dashboardView, initDashboard } from './views/dashboard.js';
import { protocolView, initProtocol } from './views/protocol.js';
import { chatView, initChat } from './views/chat.js';
import { authView, initAuth } from './views/auth.js';
import { accountView, initAccount } from './views/account.js';
import { trackerView, initTracker } from './views/tracker.js';

registerRoute('#/dashboard', dashboardView);
registerRoute('#/protocol', protocolView);
registerRoute('#/chat', chatView);
registerRoute('#/auth', authView);
registerRoute('#/auth/signup', authView);
registerRoute('#/account', accountView);
registerRoute('#/tracker', trackerView);
registerRoute('#/', dashboardView);

window.initDashboard = initDashboard;
window.initProtocol = initProtocol;
window.initChat = initChat;
window.initAuth = initAuth;
window.initAccount = initAccount;
window.initTracker = initTracker;

loadPersisted();
window.state = state;
startRouter();

window.updateAuthUI = function () {
  const wrap = document.getElementById('auth-entry-wrap');
  const nav = document.querySelector('header nav');
  const parent = wrap || nav;
  if (!parent) return;
  parent.innerHTML = '';
  if (state.user) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'px-3 py-2 rounded-lg text-slate-300 hover:bg-surface-800 hover:text-white text-sm font-medium';
    btn.textContent = 'ออกจากระบบ';
    btn.onclick = (e) => { e.preventDefault(); logout(); window.updateAuthUI(); if (window.updateNavActive) window.updateNavActive(); };
    parent.appendChild(btn);
  } else {
    const signup = document.createElement('a');
    signup.href = '#/auth/signup';
    signup.className = 'px-3 py-2 rounded-lg text-slate-300 hover:bg-surface-800 hover:text-white text-sm font-medium';
    signup.textContent = 'สมัครสมาชิก';
    const login = document.createElement('a');
    login.href = '#/auth';
    login.className = 'px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold text-sm btn-primary';
    login.textContent = 'เข้าสู่ระบบ';
    parent.appendChild(signup);
    parent.appendChild(login);
  }
};

function updateNavActive() {
  const hash = (window.location.hash || '#/').split('?')[0];
  document.querySelectorAll('header nav a.nav-link').forEach(a => {
    const href = (a.getAttribute('href') || '').split('?')[0];
    const active = href === hash || (hash === '#/' && href === '#/') || (hash.startsWith('#/auth') && href.startsWith('#/auth'));
    a.classList.toggle('active', active);
  });
}

window.updateNavActive = updateNavActive;
window.addEventListener('hashchange', updateNavActive);
window.updateAuthUI();
