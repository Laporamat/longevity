import { state } from '../state.js';

const MODE_LOGIN = 'login';
const MODE_SIGNUP = 'signup';

function getModeFromHash() {
  const hash = window.location.hash || '';
  if (hash.includes('signup')) return MODE_SIGNUP;
  return MODE_LOGIN;
}

export function authView() {
  const mode = getModeFromHash();
  const isLogin = mode === MODE_LOGIN;
  return `
    <section class="max-w-md mx-auto py-8 sm:py-12 animate-fade-in" data-view-init="initAuth">
      <div class="text-center mb-8">
        <h1 class="text-2xl sm:text-3xl font-bold text-white mb-2">${isLogin ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</h1>
        <p class="text-slate-400 text-sm">${isLogin ? 'กรอกอีเมลเพื่อรับรหัส OTP ใช้เข้าสู่ระบบ' : 'กรอกอีเมลเพื่อรับรหัส OTP ใช้ยืนยันและสร้างบัญชี'}</p>
      </div>
      <div class="card rounded-2xl p-6 sm:p-8 shadow-card">
        <div class="flex rounded-xl bg-surface-800 p-1 mb-6">
          <a href="#/auth" id="tab-login" class="flex-1 py-2 text-center rounded-lg text-sm font-medium transition-colors ${isLogin ? 'bg-surface-700 text-white' : 'text-slate-400 hover:text-slate-200'}">เข้าสู่ระบบ</a>
          <a href="#/auth/signup" id="tab-signup" class="flex-1 py-2 text-center rounded-lg text-sm font-medium transition-colors ${!isLogin ? 'bg-surface-700 text-white' : 'text-slate-400 hover:text-slate-200'}">สมัครสมาชิก</a>
        </div>
        <form id="otp-form" class="space-y-4">
          <div>
            <label for="auth-email" class="block text-sm font-medium text-slate-300 mb-2">อีเมล</label>
            <input id="auth-email" name="email" type="email" required placeholder="you@example.com" autocomplete="email"
              class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-3 text-white placeholder-slate-500 input-focus transition-shadow" />
          </div>
          <button type="submit" id="btn-request-otp" class="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">
            <span id="btn-request-text">ส่งรหัส OTP</span>
            <span id="btn-request-loading" class="hidden">กำลังส่ง...</span>
          </button>
        </form>
        <form id="verify-form" class="hidden space-y-4 mt-6 pt-6 border-t border-surface-700">
          <p id="verify-hint" class="text-sm text-slate-400"></p>
          <div>
            <label for="auth-code" class="block text-sm font-medium text-slate-300 mb-2">รหัส 6 หลัก</label>
            <input id="auth-code" name="code" type="text" inputmode="numeric" maxlength="6" required placeholder="000000" autocomplete="one-time-code"
              class="w-full bg-surface-800 border border-surface-600 rounded-xl px-4 py-3 text-white text-center text-lg tracking-widest placeholder-slate-500 input-focus" />
          </div>
          <button type="submit" id="btn-verify" class="w-full py-3 rounded-xl bg-brand-500 hover:bg-brand-400 text-slate-900 font-semibold btn-primary">
            <span id="btn-verify-text">ยืนยันรหัส</span>
            <span id="btn-verify-loading" class="hidden">กำลังตรวจสอบ...</span>
          </button>
          <button type="button" id="btn-back-email" class="w-full py-2 text-sm text-slate-400 hover:text-slate-200">เปลี่ยนอีเมล</button>
        </form>
        <div id="auth-message" class="mt-4 hidden rounded-xl px-4 py-3 text-sm" role="alert"></div>
      </div>
      <p class="text-center text-slate-500 text-xs mt-6">รหัส OTP ใช้ได้ 10 นาที • ไม่มีบัญชีก็สมัครได้ด้วยอีเมลเดียวกัน</p>
    </section>
  `;
}

function showMessage(el, type, text) {
  if (!el) return;
  el.textContent = text;
  el.className = 'mt-4 rounded-xl px-4 py-3 text-sm ';
  if (type === 'error') el.className += 'bg-red-500/15 text-red-300 border border-red-500/30';
  else if (type === 'success') el.className += 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30';
  else el.className += 'bg-slate-500/15 text-slate-300 border border-surface-600';
  el.classList.remove('hidden');
}

function hideMessage(el) {
  if (el) el.classList.add('hidden');
}

export function initAuth() {
  const otpForm = document.getElementById('otp-form');
  const verifyForm = document.getElementById('verify-form');
  const emailEl = document.getElementById('auth-email');
  const codeEl = document.getElementById('auth-code');
  const messageEl = document.getElementById('auth-message');
  const btnRequest = document.getElementById('btn-request-otp');
  const btnRequestText = document.getElementById('btn-request-text');
  const btnRequestLoading = document.getElementById('btn-request-loading');
  const btnVerify = document.getElementById('btn-verify');
  const btnVerifyText = document.getElementById('btn-verify-text');
  const btnVerifyLoading = document.getElementById('btn-verify-loading');
  const verifyHint = document.getElementById('verify-hint');
  const btnBackEmail = document.getElementById('btn-back-email');

  let emailTemp = '';

  function setRequestLoading(loading) {
    if (!btnRequest || !btnRequestText || !btnRequestLoading) return;
    btnRequest.disabled = loading;
    btnRequestText.classList.toggle('hidden', loading);
    btnRequestLoading.classList.toggle('hidden', !loading);
  }

  function setVerifyLoading(loading) {
    if (!btnVerify || !btnVerifyText || !btnVerifyLoading) return;
    btnVerify.disabled = loading;
    btnVerifyText.classList.toggle('hidden', loading);
    btnVerifyLoading.classList.toggle('hidden', !loading);
  }

  otpForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = (emailEl?.value || '').trim();
    if (!email) return;
    hideMessage(messageEl);
    setRequestLoading(true);
    try {
      const r = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = r.json ? await r.json().catch(() => ({})) : {};
      if (!r.ok) {
        let msg = 'ส่งรหัสไม่สำเร็จ';
        if (data.detail) msg = Array.isArray(data.detail) ? (data.detail[0]?.msg || data.detail[0]?.loc?.join(' ') || String(data.detail[0])) : String(data.detail);
        showMessage(messageEl, 'error', msg);
        setRequestLoading(false);
        return;
      }
      emailTemp = email;
      if (verifyHint) verifyHint.textContent = `กรอกรหัส 6 หลักที่ส่งไปที่ ${email}`;
      otpForm.classList.add('hidden');
      verifyForm?.classList.remove('hidden');
      showMessage(messageEl, 'success', 'ส่งรหัสแล้ว กรุณาตรวจอีเมล (หรือเทอร์มินัลในโหมด dev)');
      if (codeEl) { codeEl.value = ''; codeEl.focus(); }
    } catch (err) {
      showMessage(messageEl, 'error', 'การเชื่อมต่อขัดข้อง ลองใหม่');
      console.error(err);
    }
    setRequestLoading(false);
  });

  verifyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = (codeEl?.value || '').trim();
    if (!code) return;
    hideMessage(messageEl);
    setVerifyLoading(true);
    try {
      const r = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailTemp, code }),
      });
      const data = r.json ? await r.json().catch(() => ({})) : {};
      if (!r.ok) {
        let msg = 'รหัสไม่ถูกต้องหรือหมดอายุ';
        if (data.detail) msg = Array.isArray(data.detail) ? (data.detail[0]?.msg || String(data.detail[0])) : String(data.detail);
        showMessage(messageEl, 'error', msg);
        setVerifyLoading(false);
        return;
      }
      const token = data.token;
      const email = data.email;
      if (token && email) {
        window.localStorage.setItem('longevity.token', token);
        window.localStorage.setItem('longevity.email', email);
        if (window.state) window.state.user = { email, token };
        showMessage(messageEl, 'success', 'เข้าสู่ระบบสำเร็จ กำลังพาไปหน้าหลัก...');
        if (window.updateAuthUI) window.updateAuthUI();
        setTimeout(() => { window.location.hash = '#/'; }, 800);
      } else {
        showMessage(messageEl, 'error', 'ตอบกลับจากเซิร์ฟเวอร์ไม่สมบูรณ์');
      }
    } catch (err) {
      showMessage(messageEl, 'error', 'การเชื่อมต่อขัดข้อง ลองใหม่');
      console.error(err);
    }
    setVerifyLoading(false);
  });

  btnBackEmail?.addEventListener('click', () => {
    verifyForm?.classList.add('hidden');
    otpForm?.classList.remove('hidden');
    hideMessage(messageEl);
    if (emailEl) emailEl.focus();
  });
}
