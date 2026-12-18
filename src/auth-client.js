/* Cek sesi login untuk deployment proxy.
 * Di mode lokal (langsung ke Apps Script) tidak ada gerbang login.
 */
const _BC = window.BD_CONFIG || {};
export const AUTH_REQUIRED = String(_BC.API_MODE || '').toLowerCase() === 'proxy'
  || (!_BC.WEBAPP_URL && !_BC.TOKEN);

export function cekSesi() {
  if (!AUTH_REQUIRED) return Promise.resolve(true);
  return fetch('/api/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }).then(r => r.ok).catch(() => false);
}

export function keLogin() {
  const next = location.pathname + location.search + location.hash;
  location.replace('/login.html?next=' + encodeURIComponent(next));
}

export function pasangAuthUI() {
  document.querySelectorAll('[data-auth-logout]').forEach(el => {
    if (!AUTH_REQUIRED) {
      el.style.display = 'none';
      return;
    }
    el.addEventListener('click', async e => {
      e.preventDefault();
      try {
        await fetch('/api/logout', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store'
        });
      } catch (err) { /* tetap arahkan ke login */ }
      location.replace('/login.html');
    });
  });
}
