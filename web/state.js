export const state = {
  country: { id: 'THA', name: 'Thailand' },
  cache: new Map(),
  userId: null,
  user: null,
  profile: { weightKg: null, heightCm: null },
  dailyLogs: [],
};

export function setCountry(id, name) {
  state.country = { id, name };
  window.localStorage.setItem('longevity.country', JSON.stringify(state.country));
}

export function setProfile(weightKg, heightCm) {
  state.profile = { weightKg: weightKg ?? null, heightCm: heightCm ?? null };
  window.localStorage.setItem('longevity.profile', JSON.stringify(state.profile));
}

export function loadPersisted() {
  const saved = window.localStorage.getItem('longevity.country');
  if (saved) {
    try {
      const obj = JSON.parse(saved);
      if (obj?.id && obj?.name) state.country = obj;
    } catch {}
  }
  let uid = window.localStorage.getItem('longevity.userId');
  if (!uid) {
    uid = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2);
    window.localStorage.setItem('longevity.userId', uid);
  }
  state.userId = uid;
  const email = window.localStorage.getItem('longevity.email');
  const token = window.localStorage.getItem('longevity.token');
  if (email && token) state.user = { email, token };
  const profileSaved = window.localStorage.getItem('longevity.profile');
  if (profileSaved) {
    try {
      const p = JSON.parse(profileSaved);
      if (p && (p.weightKg != null || p.heightCm != null)) state.profile = p;
    } catch {}
  }
  const logsSaved = window.localStorage.getItem('longevity.dailyLogs');
  if (logsSaved) {
    try {
      const arr = JSON.parse(logsSaved);
      if (Array.isArray(arr)) state.dailyLogs = arr;
    } catch {}
  }
}

export function logout() {
  window.localStorage.removeItem('longevity.email');
  window.localStorage.removeItem('longevity.token');
  state.user = null;
}
