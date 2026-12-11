// Product layer: first run welcome, Help and FAQ, Settings, What's new, connection notices and local analytics.
// main.js calls initProduct() once at start up and productRoute() from its router; everything else lives here.
import { h } from './dom.js';
import { applyPrefs, patchMotionQuery } from './prefs.js';
import { startAutoEvents } from './analytics.js';
import { startNetStatus } from './netstatus.js';
import { watchFirstRun } from './onboarding.js';
import { BRAND } from './ui.js';

export { skip3d } from './prefs.js';
const PAGES = {
  help: { title: 'Help and FAQ', load: () => import('./help.js'), needsUser: false },
  settings: { title: 'Settings', load: () => import('./settings.js'), needsUser: true },
  changelog: { title: 'What’s new', load: () => import('./changelog.js'), needsUser: false }
};

const HOME_TITLE = document.title;
// ctx: { api, getUser, getConfig }
let ctx0 = null;
export function initProduct(ctx) {
  ctx0 = ctx;
  // each part is optional: none of them may stop the training from starting
  for (const run of [() => { applyPrefs(); patchMotionQuery(); }, () => startAutoEvents(ctx.api), startNetStatus, () => watchFirstRun(ctx.getUser)]) {
    try { run(); } catch (e) { console.warn('Gole Awareness product layer:', e.message); }
  }
}

// Returns true when the view is one of ours and has been drawn. rc: { app, top(active) -> header html, wireTop, state }
export function productRoute(view, rc) {
  const page = PAGES[view];
  if (!page || (page.needsUser && !rc.state.user) || rc.state.user?.must_change_password) return false;
  const signedIn = Boolean(rc.state.user);
  document.title = `${page.title} | Gole Awareness`;
  addEventListener('hashchange', () => { const v = (location.hash.slice(1) || 'home').split(/[/?]/)[0]; if (!PAGES[v]) document.title = HOME_TITLE; }, { once: true });
  if (signedIn) { rc.app.innerHTML = `${rc.top(view)}<main class="page-wrap prod" id="prodRoot"></main>`; rc.wireTop(); }
  else {
    rc.app.replaceChildren(h('header', { class: 'top prod-top' }, h('a', { href: '#home', class: 'prod-home', 'aria-label': 'Gole Awareness home', html: BRAND })),
      h('main', { class: 'page-wrap prod', id: 'prodRoot' }));
  }
  rc.state.world?.showCampus?.();
  const root = rc.app.querySelector('#prodRoot');
  root.append(h('p', { class: 'dim', role: 'status' }, 'Loading…'));
  const here = location.hash;
  page.load().then(m => {
    if (location.hash !== here || !root.isConnected) return;
    root.replaceChildren();
    const dispose = m.render(root, { ...ctx0, state: rc.state, signedIn });
    if (typeof dispose === 'function') rc.state.dispose = dispose;
  }).catch(e => {
    if (!root.isConnected) return;
    root.replaceChildren(h('div', { class: 'panel box pr-error', role: 'alert' },
      h('p', null, `This page could not load (${e.message}). Check your connection and try again.`),
      h('button', { type: 'button', class: 'btn', 'data-gs-retry': '' }, 'Try again')));
  });
  return true;
}
