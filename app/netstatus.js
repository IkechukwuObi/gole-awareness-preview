// Connection notices: an offline / back online banner, a "slow 3D" notice while Gole HQ loads with a way to carry
// on without 3D, and a generic "Try again" for any error message that offers one (data-gs-retry).
// No service worker on purpose: a cached preview build could serve stale code (see product.md).
import { h } from './dom.js';
import { track } from './analytics.js';
import { skip3dThisVisit } from './prefs.js';

const SLOW_3D_MS = 9000;
let banner = null, hideTimer = null;

function showBanner(online) {
  clearTimeout(hideTimer);
  banner?.remove();
  banner = h('div', { class: `net-banner ${online ? 'ok' : 'off'}`, role: 'status', 'aria-live': 'polite' },
    h('b', null, online ? 'Back online.' : 'You are offline.'),
    h('span', null, online ? ' Everything is working again.' : ' Your progress is saved on this device and nothing is lost. Episodes you have open keep working; live headlines and new 3D rooms need a connection.'),
    online ? null : h('button', { type: 'button', class: 'btn small', onclick: () => { if (navigator.onLine) showBanner(true); else banner?.classList.add('nudge'); setTimeout(() => banner?.classList.remove('nudge'), 400); } }, 'Check again'),
    h('button', { type: 'button', class: 'icon-btn sm net-x', 'aria-label': 'Close this notice', onclick: () => { banner?.remove(); banner = null; } }, '×'));
  document.body.append(banner);
  if (online) hideTimer = setTimeout(() => { banner?.remove(); banner = null; }, 3500);
}

// Whenever the boot screen shows the 3D load bar (first visit, or right after signing in), wait SLOW_3D_MS;
// if it is still loading, offer to continue without 3D.
function watchSlow3d() {
  const app = document.getElementById('app'); if (!app) return;
  let timer = null, t0 = 0;
  const offer = () => {
    timer = null;
    const boot = document.getElementById('loadbar')?.closest('.boot');
    if (!boot || boot.querySelector('.slow3d')) return;
    boot.append(h('div', { class: 'slow3d', role: 'status' },
      h('p', null, 'Gole HQ is taking a while to load on this connection.'),
      h('div', { class: 'slow3d-act' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => { track('no3d_continue', { after: Math.round((Date.now() - t0) / 1000) }); skip3dThisVisit(); location.reload(); } }, 'Continue without 3D'),
        h('button', { type: 'button', class: 'btn ghost', onclick: e => e.currentTarget.closest('.slow3d')?.remove() }, 'Keep waiting')),
      h('p', { class: 'dim' }, 'Every course works the same without 3D. You can switch 3D back on in Settings.')));
  };
  const check = () => {
    const loading = Boolean(document.getElementById('loadbar'));
    if (loading && !timer) { t0 = Date.now(); timer = setTimeout(offer, SLOW_3D_MS); }
    else if (!loading && timer) { clearTimeout(timer); timer = null; }
  };
  new window.MutationObserver(check).observe(app, { childList: true });
  check();
}

let started = false;
export function startNetStatus() {
  if (started) return; started = true;
  addEventListener('offline', () => { track('offline'); showBanner(false); });
  addEventListener('online', () => showBanner(true));
  if (navigator.onLine === false) showBanner(false);
  // Error messages can offer <button data-gs-retry> (CSP allows no inline handlers); a tap reloads the view.
  document.addEventListener('click', e => { if (e.target.closest?.('[data-gs-retry]')) location.reload(); });
  watchSlow3d();
}
