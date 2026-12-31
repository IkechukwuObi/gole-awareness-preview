import { api } from './api.js';
import { esc, toast, ICONS, MS_LOGO, portrait, initials, BRAND, brand, MARK, SOVEREIGN, EMBLEM, lower } from './ui.js';
import { initNarrator, stop as stopVoice, enterScene, isTalking, mouth, isMuted, setMuted, prefetch } from './narrator.js';
import { narrationLines } from '../shared/scoring.mjs';
import { LEVEL_NAMES } from '../shared/games.mjs';
import { renderPlayer } from './player.js';
import { cityName, provinceName, COURSE_CITY, CITY } from './places.js';
import { ZA, project } from './zamap.js';
import { renderIncidentMap } from './incmap.js';
import { watchBlock, wireWatch } from './videos.js';
import { profile, heroStats, renderTrophies, HOST } from './gamify.js';
import { renderLive, hostStrip, wireHostStrip, hostIntroText } from './live.js';
import { openKit } from './kit.js';
import { wireHtml, startWire } from './news.js';
import { openPretest, pretestPlan } from './pretest.js';
import { initProduct, productRoute, skip3d } from './product.js';

const app = document.getElementById('app');
const state = { config: null, user: null, courses: [], progress: new Map(), assignments: [], world: null, dispose: null };
const pkey = (c, e) => `${c}/${e}`;

// ---------- 3D world (optional: the app works fully without it) ----------
async function startWorld() {
  try {
    if (skip3d()) throw new Error('3D scenes are off for this visit (Settings or a slow load)');
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL2 not available');
    const w = await import('./world.js');
    const bar = document.getElementById('loadbar');
    await w.initWorld(document.getElementById('world'), state.courses, { isTalking, mouth, onProgress: p => { if (bar) bar.style.width = Math.round(p * 100) + '%'; } });
    state.world = w;
  } catch (e) {
    console.warn('3D disabled:', e.message);
    document.body.classList.add('no3d');
  }
}

// ---------- data ----------
async function loadProgress() {
  const [{ progress }, { assignments }] = await Promise.all([api.progress(), api.myAssignments().catch(() => ({ assignments: [] }))]);
  state.progress = new Map(progress.map(p => [pkey(p.course_id, p.episode_id), p]));
  state.assignments = assignments;
}
const fmtDue = d => new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
const openAssignment = cid => state.assignments.find(a => a.course_id === cid && !a.completed_at && !a.exempt);
const dueChip = cid => { const a = openAssignment(cid); if (!a) return ''; const late = new Date(a.due_at) < new Date(); return `<span class="chip ${late ? 'late' : 'due'}">${late ? 'Overdue' : 'Due'} ${fmtDue(a.due_at)}</span>`; };
const passedCount = c => c.episodes.filter(e => state.progress.get(pkey(c.id, e.id))?.passed).length;
const totalEpisodes = () => state.courses.reduce((n, c) => n + c.episodes.length, 0);
const totalPassed = () => state.courses.reduce((n, c) => n + passedCount(c), 0);

// ---------- chrome ----------
function topbar(active) {
  const pct = Math.round(totalPassed() / Math.max(1, totalEpisodes()) * 100);
  return `<header class="top">
    <a href="#home" style="text-decoration:none;color:inherit" aria-label="Gole Awareness home">${brand(state.config.org)}</a>
    <nav aria-label="Main">${[['home', '#home', 'Courses'], ['trophies', '#trophies', 'Leaderboard'], ['live', '#live', 'Gole Live'], ...(state.user.role === 'admin' ? [['admin', '#admin/overview', 'Admin']] : [])]
      .map(([k, href, label]) => `<a href="${href}"${active === k ? ' class="on" aria-current="page"' : ''}>${label}</a>`).join('')}</nav>
    <span class="grow"></span>${SOVEREIGN}
    <button class="icon-btn" id="topMute" aria-pressed="${isMuted()}" aria-label="Mute sound" title="${isMuted() ? 'Sound is off' : 'Mute sound'}">${isMuted() ? ICONS.mute : ICONS.volume}</button>
    <div class="ring" style="--p:${pct}" title="Your training progress" aria-label="Your training progress ${pct}%">${pct}%</div>
    <div class="me"><button class="avatar" id="meBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Account">${esc(initials(state.user))}</button></div>
    <div class="menu panel" id="meMenu" role="menu"><div class="who"><b>${esc(state.user.name || state.user.email)}</b><div class="dim">${esc(state.user.email)}</div></div>
      ${state.user.has_password !== false ? '<button role="menuitem" id="mPw">Change password</button>' : ''}
      <a role="menuitem" href="privacy.html">Privacy notice</a>
      <a role="menuitem" href="#help">Help and FAQ</a><a role="menuitem" href="#settings">Settings</a><a role="menuitem" href="#changelog">What’s new</a>
      <button role="menuitem" id="mOut">Sign out</button></div>
  </header>`;
}
function wireTop() {
  const mb = app.querySelector('#topMute');
  if (mb) mb.onclick = () => { const m = !isMuted(); setMuted(m); mb.setAttribute('aria-pressed', m); mb.title = m ? 'Sound is off' : 'Mute sound'; mb.innerHTML = m ? ICONS.mute : ICONS.volume; };
  const btn = app.querySelector('#meBtn'), menu = app.querySelector('#meMenu');
  if (!btn) return;
  // close on a click outside or Escape; armed each time the menu opens, so it works every time, not only the first
  const shut = () => { menu.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', outside); removeEventListener('keydown', onEsc); };
  const outside = e => { if (!menu.contains(e.target)) shut(); };
  const onEsc = e => { if (e.key === 'Escape') { shut(); btn.focus(); } };
  btn.onclick = e => { e.stopPropagation(); const o = menu.classList.toggle('open'); btn.setAttribute('aria-expanded', o);
    if (o) { document.addEventListener('click', outside); addEventListener('keydown', onEsc); } else shut(); };
  app.querySelector('#mOut').onclick = async () => { await api.logout().catch(() => {}); state.user = null; if (location.hash === '#login') route(); else location.hash = '#login'; };
  app.querySelector('#mPw')?.addEventListener('click', () => passwordDialog(false));
}

// ---------- screens ----------
const field = (id, label, type, ac, ph, extra = '') => `<div class="field"><label for="${id}">${label}</label>
  <div class="inwrap"><input id="${id}" name="${id}" type="${type}" autocomplete="${ac}" placeholder="${esc(ph)}" aria-describedby="${id}-e" ${extra}>${type === 'password' ? `<button type="button" class="peek" data-for="${id}" aria-label="Show password" aria-pressed="false">Show</button>` : ''}</div>
  <div class="ferr" id="${id}-e"></div></div>`;
function login(params) {
  closeMap(true);
  state.world?.onPick?.(null); state.world?.onHover?.(null);
  state.world?.showCampus();
  const c = state.config, reg = Boolean(c.register) && state.loginMode === 'register';
  const n = (window.SHIELD_DEMO?.courses || state.courses).length, min = c.minPassword || 12;
  const keepEmail = state.loginEmail || '';
  app.innerHTML = `<main class="login"><section class="login-card panel" aria-labelledby="loginTitle">
      ${brand(c.org)}
      <h1 id="loginTitle">Train like it’s a real attack.</h1>
      <p class="lead">${n ? `${n} courses, each one` : 'Every course is'} its own office at Gole HQ, with characters who talk you through it. Spot the red flags, make the call, see what happens.</p>
      ${params.get('sso') === 'failed' ? '<p class="err">Microsoft sign in did not complete. Try again, or contact your administrator.</p>' : ''}
      ${c.entra ? `<a class="btn ms" href="/auth/entra/login">${MS_LOGO} Sign in with Microsoft</a>` : ''}
      ${c.entra && c.localLogin ? '<div class="or">or use your Gole Awareness password</div>' : ''}
      ${c.localLogin ? `${c.register ? `<div class="seg auth-seg" role="tablist" aria-label="Sign in or create an account">
          <button type="button" role="tab" aria-selected="${!reg}" data-m="signin">Sign in</button>
          <button type="button" role="tab" aria-selected="${reg}" data-m="register">Create account</button></div>` : ''}
        <form id="lf" novalidate>
        ${reg ? field('ln', 'Full name', 'text', 'name', 'Name as it should appear on certificates', 'maxlength="80"') : ''}
        ${field('le', 'Work email', 'email', reg ? 'email' : 'username', 'you@company.co.za', `inputmode="email" spellcheck="false" value="${esc(keepEmail)}"`)}
        ${field('lp', 'Password', 'password', reg ? 'new-password' : 'current-password', reg ? `At least ${min} characters` : 'Your password')}
        ${reg ? field('lc', 'Confirm password', 'password', 'new-password', 'Type the same password again') : ''}
        ${reg ? `<p class="hint">At least ${min} characters. Four random words works well, like river-taxi-mango-cloud.</p>` : ''}
        <div class="err" id="lerr" role="alert" aria-live="assertive"></div>
        <button class="btn primary" id="lgo" style="width:100%">${reg ? 'Create account and start' : 'Sign in'}</button></form>` : ''}
      ${c.demo && c.server ? `<p class="demo-note">Your account and progress are saved securely on Gole’s server, so you can sign in on any device.</p>` : c.demo ? `<p class="demo-note"><b>Demo build.</b> Accounts, passwords and progress are kept only in this browser on this device. On Gole’s cloud, staff sign in with their company Microsoft account (Entra ID with MFA) or an account their administrator creates.</p>` : ''}
      ${c.demo && c.demoAdmin && !reg ? `<div class="demo-admin"><div><b>See the admin side</b><span>Email <code>${esc(c.demoAdmin.email)}</code><br>Password <code>${esc(c.demoAdmin.password)}</code></span></div>
        <button type="button" class="btn small" id="useAdmin">Use demo admin</button></div>` : ''}
      <div class="login-foot">${SOVEREIGN}<a class="legal-link" href="privacy.html">Privacy and POPIA notice</a><a class="legal-link" href="#help">Help</a></div>
    </section>
    <aside class="facts panel"><b>Why this works</b><p class="muted" style="margin:6px 0 12px">People remember what they practise. Every episode teaches, simulates a real attack, checks understanding and scores you, so your organisation can see where risk really sits.</p>
      <b>Sovereign by design</b><p class="muted" style="margin:6px 0 0">Built in South Africa for South African organisations. On Gole’s cloud, training records live in South Africa, under POPIA and South African jurisdiction.${c.demo ? ' This preview keeps your account and progress only in this browser.' : ''}</p></aside></main>`;
  app.querySelectorAll('.auth-seg button').forEach(b => b.onclick = () => {
    state.loginEmail = app.querySelector('#le')?.value.trim() || state.loginEmail;
    state.loginMode = b.dataset.m; login(params); app.querySelector(state.loginMode === 'register' ? '#ln' : (state.loginEmail ? '#lp' : '#le'))?.focus();
  });
  wirePeek(app);
  const form = app.querySelector('#lf'); if (!form) return;
  app.querySelector('#useAdmin')?.addEventListener('click', () => { form.querySelector('#le').value = c.demoAdmin.email; form.querySelector('#lp').value = c.demoAdmin.password; if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event('submit', { cancelable: true })); });
  const ids = { name: 'ln', email: 'le', password: 'lp', confirm: 'lc' };
  const clear = () => { form.querySelectorAll('.ferr').forEach(x => x.textContent = ''); form.querySelectorAll('input').forEach(i => i.removeAttribute('aria-invalid')); app.querySelector('#lerr').textContent = ''; };
  const show = (fieldName, msg) => {
    const input = fieldName && form.querySelector('#' + ids[fieldName]);
    if (input) { input.setAttribute('aria-invalid', 'true'); form.querySelector(`#${ids[fieldName]}-e`).textContent = msg; input.focus(); }
    else app.querySelector('#lerr').textContent = msg;
  };
  form.querySelectorAll('input').forEach(i => i.addEventListener('input', () => { i.removeAttribute('aria-invalid'); const fe = form.querySelector(`#${i.id}-e`); if (fe) fe.textContent = ''; }));
  form.addEventListener('submit', async e => {
    e.preventDefault(); clear();
    const v = id => form.querySelector('#' + id)?.value ?? '';
    const email = v('le').trim();
    if (reg && v('ln').trim().length < 2) return show('name', 'Enter your full name. It appears on your certificates.');
    if (!email) return show('email', 'Enter your work email address.');
    if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return show('email', 'That does not look like a valid email address. Check it and try again.');
    if (!v('lp')) return show('password', reg ? 'Choose a password.' : 'Enter your password.');
    if (reg && v('lp').length < min) return show('password', `Use at least ${min} characters. Four random words works well.`);
    if (reg && v('lp') !== v('lc')) return show('confirm', 'The two passwords do not match.');
    const btn = form.querySelector('#lgo'), label = btn.textContent;
    btn.disabled = true; btn.textContent = reg ? 'Creating your account…' : 'Checking…';
    try {
      if (reg) await api.register({ name: v('ln'), email, password: v('lp'), confirm: v('lc') });
      else await api.login(email, v('lp'));
      state.loginEmail = ''; state.loginMode = 'signin';
      await boot();
      if (reg) toast('Account created. Welcome to Gole Awareness.');
      const dest = state.user?.role === 'admin' && !reg ? '#admin/overview' : '#home';
      if (location.hash === dest) route(); else location.hash = dest;
    } catch (x) {
      btn.disabled = false; btn.textContent = label;
      if (x.status === 401 && !x.field) { const p = form.querySelector('#lp'); p.value = ''; p.setAttribute('aria-invalid', 'true'); }
      show(x.field, x.message);
    }
  });
}
function wirePeek(root) {
  root.querySelectorAll('.peek').forEach(b => b.onclick = () => {
    const i = root.querySelector('#' + b.dataset.for), on = i.type === 'password';
    i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show';
    b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); i.focus();
  });
}

const SEV_LABEL = { 1: 'Critical', 2: 'High', 3: 'Medium', 4: 'Low' };
// Effective severity for this learner: the course's base rating, raised one level for their role, and one more when overdue.
function sevOf(c) {
  const base = c.severity?.level || 3, track = state.user?.track || 'all';
  let level = base, why = null;
  if (track !== 'all' && !c.audiences.includes('all') && c.audiences.includes(track)) { level = Math.max(1, level - 1); why = 'role'; }
  if (/overdue/i.test(dueChip(c.id))) { level = Math.max(1, level - 1); why = 'overdue'; }
  return { base, level, label: SEV_LABEL[level], raised: level < base, why };
}
const isResolved = c => passedCount(c) === c.episodes.length;

function closeMap(leaving) {
  const was = document.body.classList.contains('mapview');
  document.body.classList.remove('mapview');
  document.getElementById('mapHud')?.remove();
  if (state.mapKeys) { removeEventListener('keydown', state.mapKeys); state.mapKeys = null; }
  if (was && !leaving) state.world?.showCampus();
}

const SHORT = { phishing: 'Phishing', 'voice-sms': 'Phone and SMS scams', passwords: 'Passwords', ransomware: 'Ransomware', physical: 'Physical security',
  remote: 'Remote and travel', popia: 'POPIA and personal data', mobile: 'Mobile and messaging', web: 'Safe browsing', cloud: 'Microsoft 365 and cloud',
  ai: 'AI and deepfakes', 'social-insider': 'Oversharing and insiders', leaders: 'Privileged users', finance: 'Payment fraud', engineering: 'Secrets and supply chain',
  sales: 'Customer data and deals', marketing: 'Brand impersonation', incident: 'Report it fast' };
const short = c => SHORT[c.id] || c.title;
const NUMW = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
const numw = n => NUMW[n] || String(n);
const isLate = c => /overdue/i.test(dueChip(c.id));
const ticks = c => { const n = c.episodes.length, d = passedCount(c);
  return `<span class="ticks" role="img" aria-label="${d} of ${n} episodes passed">${c.episodes.map((e, i) => `<i class="${state.progress.get(pkey(c.id, e.id))?.passed ? 'on' : ''}"></i>`).join('')}</span>`; };
const where = c => `${cityName(c.id)}, ${provinceName(c.id)}`;
const verb = c => passedCount(c) === c.episodes.length ? 'Replay' : passedCount(c) ? 'Continue' : 'Start';
const LANES = [
  { l: 1, name: 'This week', sub: 'Critical. Resolve within 7 days.' },
  { l: 2, name: 'Within two weeks', sub: 'High. Resolve within 14 days.' },
  { l: 3, name: 'This month', sub: 'Medium. Resolve within 30 days.' },
  { l: 4, name: 'When you can', sub: 'Low. Resolve within 45 days.' }];

// The case lead's file: who is running this incident, where it is and how far you are.
function caseCard(c, cls = 'case') {
  const sv = sevOf(c), res = isResolved(c);
  return `<div class="${cls}" style="--acc:${esc(c.accent)}" data-sev="${res ? 'ok' : sv.level}">
    <div class="case-face">${portrait({ ...c.narrator, accent: c.accent })}</div>
    <div class="case-body">
      <p class="case-k"><span class="sevtag">${res ? 'Resolved' : sv.label}</span>${res ? '' : dueChip(c.id)}</p>
      <h2>${esc(c.title)}</h2>
      <p class="case-where">${esc(where(c))}</p>
      <p class="case-tag">${esc(c.tagline)}</p>
      <p class="case-lead"><b>${esc(c.narrator.name)}</b>, ${esc(lower(c.narrator.role))}, leads this case.</p>
      <div class="case-prog">${ticks(c)}<span>${passedCount(c)} of ${c.episodes.length} episodes</span></div>
      <a class="btn primary" href="#course/${esc(c.id)}">${verb(c)} this case ${ICONS.play}</a></div></div>`;
}

const SOC_TIP = '<b>The SOC incident table</b><span>Point at a pin to see the incident. Click it to open the case.</span>';
// The 3D SOC's holographic table, full screen, with a light HUD. Only when the 3D world is running.
function openSocMap() {
  const w = state.world; if (!w) return;
  closeMap(true);
  document.body.classList.add('mapview'); w.showMap?.();
  const hud = document.createElement('div'); hud.id = 'mapHud';
  hud.innerHTML = `<button class="btn" id="mapBack">${ICONS.back} Back to the briefing</button><div id="mapTip" class="panel" aria-live="polite">${SOC_TIP}</div>
    <div class="maplegend panel"><b>Severity</b>${[1, 2, 3, 4].map(l => `<span><i class="sev s${l}"></i>${SEV_LABEL[l]}</span>`).join('')}</div>`;
  document.body.appendChild(hud);
  state.mapKeys = e => { if (e.key === 'Escape') closeMap(); };
  addEventListener('keydown', state.mapKeys);
  hud.querySelector('#mapBack').onclick = () => closeMap();
  hud.querySelector('#mapBack').focus();
}

function home() {
  state.dispose?.(); state.dispose = null;
  // the first time someone signs in, the opening meeting plays before the briefing
  const seenKey = 'gs-intro-seen:' + (state.user?.email || '');
  try { if (window.SHIELD_DEMO?.intro && !localStorage.getItem(seenKey) && !DEBUG) { localStorage.setItem(seenKey, '1'); location.hash = '#intro'; return; } } catch { /* storage unavailable: no auto play */ }
  const w = state.world; w?.showCampus();
  const AUD = state.config.audiences || { all: 'Everyone' }, track = state.user.track || 'all', filter = state.homeFilter || 'you';
  const mine = state.courses.filter(c => c.audiences.includes('all') || c.audiences.includes(track));
  const byPri = (a, b) => sevOf(a).level - sevOf(b).level || isLate(b) - isLate(a) || a.order - b.order;
  const shown = (filter === 'you' ? mine : state.courses).slice().sort(byPri);
  const open = shown.filter(c => !isResolved(c)), crit = open.filter(c => sevOf(c).level === 1);
  const mand = state.assignments.filter(a => !a.completed_at && !a.exempt).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).map(a => state.courses.find(c => c.id === a.course_id)).filter(Boolean);
  const lateN = mand.filter(isLate).length;
  // due dates of the open mandatory courses, earliest first; "next due" only ever names a date still ahead
  const dues = mand.map(c => openAssignment(c.id)?.due_at).filter(Boolean).map(d => new Date(d)).sort((a, b) => a - b);
  const nextDue = dues.find(d => d >= new Date());
  const nextC = mand.find(isLate) || open[0] || mand[0] || shown[0];
  const status = !shown.length ? 'No courses are assigned to you yet. Your administrator will add them.'
    : !open.length ? 'Every incident on your list is resolved.'
    : crit.length ? `${numw(crit.length)} critical incident${crit.length > 1 ? 's are' : ' is'} open on your list. Start with ${short(nextC).toLowerCase()}.`
    : `${numw(open.length)} incident${open.length > 1 ? 's are' : ' is'} open on your list, none critical. Start with ${short(nextC).toLowerCase()}.`;
  const today = new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
  const firstName = (state.user.name || '').split(' ')[0];
  const mandLine = mand.length ? `<p class="bh-mand"><a href="#course/${esc(mand[0].id)}">${numw(mand.length)} of these ${mand.length > 1 ? 'are' : 'is'} mandatory for you${lateN ? `, and ${numw(lateN).toLowerCase()} ${lateN > 1 ? 'are' : 'is'} overdue since ${fmtDue(dues[0])}` : ''}.${nextDue ? ` The next is due ${fmtDue(nextDue)}.` : ''}</a></p>` : '';
  const laneHtml = LANES.map(L => {
    const list = open.filter(c => sevOf(c).level === L.l); if (!list.length) return '';
    return `<div class="wlane" data-l="${L.l}"><div class="lane-h"><h3>${L.name}</h3><p>${L.sub}</p><span class="lane-n">${list.length}</span></div>
      <div class="lane-t">${list.map(c => { const sv = sevOf(c);
        return `<a class="cf" href="#course/${esc(c.id)}" data-id="${esc(c.id)}" style="--acc:${esc(c.accent)}">
          <span class="cf-face">${portrait({ ...c.narrator, accent: c.accent })}</span>
          <span class="cf-body"><span class="cf-where">${esc(where(c))}</span><h4>${esc(c.title)}</h4><span class="cf-tag">${esc(c.tagline)}</span>
            ${c.audiences.includes('all') ? '' : `<span class="cf-aud">For ${esc(c.audiences.map(a => lower(AUD[a] || a)).join(', '))}</span>`}
            <span class="cf-foot">${ticks(c)}<span class="cf-n">${passedCount(c)} of ${c.episodes.length}</span>${dueChip(c.id)}${sv.raised ? `<span class="cf-up" title="${esc(`Raised from ${SEV_LABEL[sv.base]} ${sv.why === 'overdue' ? 'because it is overdue' : 'for your role'}`)}">Raised ${sv.why === 'overdue' ? '(overdue)' : 'for your role'}</span>` : ''}</span></span></a>`; }).join('')}</div></div>`;
  }).join('');
  const done = shown.filter(isResolved);
  app.innerHTML = `${topbar('home')}<main class="home homebrief">
    <section class="bh"><div class="bh-copy">
      <p class="bh-date">${firstName ? `${esc(firstName)}, here is your security briefing for ${today}.` : `Your Gole Security briefing for ${today}.`}</p>
      <h1 class="bh-h">Mzansi is a target. Don't be the way in.</h1>
      ${wireHtml()}
      <p class="bh-lede">${esc(status)} Each incident is a simulated case built from real South African attacks.</p>
      ${mandLine}
      <div class="bh-act">${window.SHIELD_DEMO?.intro ? '<a class="btn primary" href="#intro">Watch the opening meeting</a>' : ''}${w ? `<button class="btn${window.SHIELD_DEMO?.intro ? '' : ' primary'}" id="socMap">Open the SOC map</button>` : ''}<a class="btn" href="#incidents" id="mapJump">See them on the map</a><a class="btn ghost" href="#watch" id="listJump">Your watch list</a></div>
      ${heroStats(profile(state.user, state.courses, state.progress))}</div>
      ${nextC ? caseCard(nextC) : ''}</section>
    <section class="ops" id="incidents" aria-labelledby="opsH"><div class="ops-in">
      <div class="ops-head"><h2 id="opsH">Where the incidents are</h2>
        <p>${open.length ? `${numw(open.length)} open across ${new Set(open.map(c => provinceName(c.id))).size} provinces${done.length ? `, ${numw(done.length).toLowerCase()} resolved` : ''}. Choose one to see the case.` : 'All resolved. Choose one to replay it.'}</p>
        <ul class="ops-key" aria-label="Severity key">${[1, 2, 3, 4].map(l => `<li data-sev="${l}">${SEV_LABEL[l]}</li>`).join('')}<li data-sev="ok">Resolved</li></ul></div>
      <div class="ops-grid"><div class="ops-map" id="opsMap"></div><div class="ops-card" id="opsCard" aria-live="polite"></div></div></div></section>
    <section class="watch" id="watch" aria-labelledby="watchH"><div class="watch-head"><h2 id="watchH">Your watch list</h2>
        <div class="seg" role="tablist" aria-label="Which courses">
          <button role="tab" aria-selected="${filter === 'you'}" data-f="you">For you <span>${mine.length}</span></button>
          <button role="tab" aria-selected="${filter === 'all'}" data-f="all">All courses <span>${state.courses.length}</span></button></div>
        <label class="track-pick"><span>My role</span><select id="trackSel" aria-label="My role track">${Object.entries(AUD).map(([k, v]) => `<option value="${k}" ${k === track ? 'selected' : ''}>${esc(k === 'all' ? 'General staff' : v)}</option>`).join('')}</select></label></div>
      ${laneHtml || '<p class="dim">Nothing open. Replay a resolved case below to keep the habit sharp.</p>'}
      ${done.length ? `<div class="wlane done"><div class="lane-h"><h3>Resolved</h3><p>Replay any time to keep the habit sharp.</p><span class="lane-n">${done.length}</span></div>
        <div class="lane-r">${done.map(c => `<a class="rs" href="#course/${esc(c.id)}" data-id="${esc(c.id)}" style="--acc:${esc(c.accent)}">${ICONS.check}<span>${esc(c.title)}</span></a>`).join('')}</div></div>` : ''}
    </section></main>`;
  wireTop();
  app.querySelectorAll('.seg button').forEach(b => b.onclick = () => { state.homeFilter = b.dataset.f; home(); });
  app.querySelector('#trackSel').onchange = async e => {
    try { await api.setTrack(e.target.value); state.user.track = e.target.value; state.homeFilter = 'you'; await loadProgress().catch(() => {}); toast(`Courses tailored for ${e.target.value === 'all' ? 'general staff' : AUD[e.target.value]}.`); home(); }
    catch (x) { toast(x.message); }
  };
  const jump = (sel, id) => app.querySelector(sel).addEventListener('click', e => { e.preventDefault(); app.querySelector(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  jump('#mapJump', '#incidents'); jump('#listJump', '#watch');
  app.querySelector('#socMap')?.addEventListener('click', () => openSocMap());
  const card = app.querySelector('#opsCard');
  const tiles = () => app.querySelectorAll('.cf, .rs');
  const lit = id => { tiles().forEach(t => t.classList.toggle('lit', !!id && t.dataset.id === id)); w?.highlight?.(id || null); };
  const map = renderIncidentMap(app.querySelector('#opsMap'), shown.map(c => ({
    id: c.id, title: c.title, short: short(c), lonlat: CITY[COURSE_CITY[c.id]] || CITY.johannesburg, city: cityName(c.id), province: provinceName(c.id),
    sev: sevOf(c).level, resolved: isResolved(c), late: isLate(c) })), {
    onHover: id => lit(id),
    onSelect: (id, user) => { const c = state.courses.find(x => x.id === id); card.innerHTML = caseCard(c, 'case oc'); if (user && matchMedia('(max-width: 900px)').matches) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  });
  const stopWire = startWire(app);
  state.dispose = () => { map.dispose(); stopWire(); };
  const first = open[0] || shown[0]; if (first) map.select(first.id);
  tiles().forEach(t => {
    t.addEventListener('mouseenter', () => { map.hover(t.dataset.id); });
    t.addEventListener('focus', () => { map.hover(t.dataset.id); });
    t.addEventListener('mouseleave', () => map.hover(null)); t.addEventListener('blur', () => map.hover(null));
  });
  if (w) {
    for (const c of state.courses) { const a = openAssignment(c.id); w.setPinStatus?.(c.id, isResolved(c) ? 'done' : a && new Date(a.due_at) < new Date() ? 'overdue' : 'todo'); }
    w.onHover(id => { tiles().forEach(t => t.classList.toggle('lit', !!id && t.dataset.id === id)); app.querySelectorAll('#opsMap [data-id]').forEach(n => n.classList.toggle('hov', !!id && n.dataset.id === id));
      const tip = document.getElementById('mapTip'), c = id && state.courses.find(x => x.id === id);
      if (tip) tip.innerHTML = c ? `<b>${esc(c.title)}</b><span>${esc(where(c))}, ${esc(SEV_LABEL[sevOf(c).level].toLowerCase())}. Click to open the case.</span>` : SOC_TIP; });
    w.onPick(id => { location.hash = `#course/${id}`; });
  }
}

const dots = n => `<span class="dots" aria-label="${n} out of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
function severityPanel(c) {
  const v = c.severity; if (!v) return '';
  const sv = sevOf(c);
  return `<div class="sevbox panel s${sv.level}"><div class="sevhead"><span class="sev s${sv.level}">SEV ${sv.level} ${sv.label.toUpperCase()}${sv.raised ? ' ▲' : ''}</span><b>Why this matters</b></div>
    <p>${esc(v.why)}</p>
    <div class="sevmeter"><span>Likelihood</span>${dots(v.likelihood)}<span>Impact</span>${dots(v.impact)}</div>
    <p class="dim sevnote">${isResolved(c) ? 'Resolved. Replay any episode to keep the habit sharp.' : `Resolve within ${v.slaDays} days of assignment.`}${sv.raised ? ` Raised from ${SEV_LABEL[sv.base]} ${sv.why === 'overdue' ? 'because it is overdue' : 'because it is in your role track'}.` : ''}</p></div>`;
}


// A small map of South Africa with the course's province lit up and a pin on the incident city.
function locator(c) {
  const prov = provinceName(c.id), [px, py] = project(CITY[COURSE_CITY[c.id]] || CITY.johannesburg).map(v => v.toFixed(1));
  return `<figure class="locator" aria-label="This incident is in ${esc(cityName(c.id))}, ${esc(prov)}"><svg viewBox="-10 -10 ${ZA.W + 20} ${ZA.H + 20}" role="img" aria-hidden="true">
    <path class="sa" d="${ZA.sa}${ZA.lesotho}" fill-rule="evenodd"/>${Object.entries(ZA.prov).map(([n, p]) => `<path d="${p.d}" class="prov ${n === prov ? 'hot' : ''}"/>`).join('')}
    <path class="coast" d="${ZA.sa}"/><circle cx="${px}" cy="${py}" r="44" class="pulse"/><circle cx="${px}" cy="${py}" r="16" class="dot"/></svg>
    <figcaption><span>This incident is happening in</span><b>${esc(cityName(c.id))}, ${esc(prov)}</b></figcaption></figure>`;
}

function course(id) {
  const c = state.courses.find(x => x.id === id);
  if (!c) { location.hash = '#home'; return; }
  state.world?.showCourse(c.id, 'right');
  // The host's welcome and the first lines of every episode download now, so an episode opens with its voice ready.
  try {
    const firsts = [], seen = new Set();
    for (const l of narrationLines(c)) { const ep = l.key.split('/')[1]; if (ep === '_' || (seen.has(ep) && firsts.filter(x => x.ep === ep).length >= 2)) continue; seen.add(ep); firsts.push({ ep, text: l.text, voice: (l.who && l.who !== 'narrator' && c.cast?.[l.who] ? c.cast[l.who] : c.narrator).voice }); }
    prefetch([{ text: hostIntroText(c), voice: HOST.voice }, ...firsts]);
  } catch (e) { console.warn('first lines not fetched ahead:', e.message); }
  const done = passedCount(c), mins = ep => ep.minutes || Math.max(4, Math.round(JSON.stringify(ep).length / 900));
  const FMT = { case: 'Case file', shift: 'Shift', live: 'Live line', spot: 'Spot the fake', lockdown: 'Lockdown', myth: 'Myth buster', rapid: 'Rapid fire', finale: 'Final shift' };
  app.innerHTML = `${topbar('home')}<main class="course" style="--acc:${esc(c.accent)}"><section class="course-side">
    <a class="back" href="#home">${ICONS.back} ${state.world ? 'Back to the map' : 'Back to courses'}</a>
    <span class="chip acc">Incident in ${esc(provinceName(c.id))}</span> <span class="chip">${esc(c.env.name)}</span> ${dueChip(c.id)}
    <h1>${esc(c.title)}</h1><p class="tag">${esc(c.tagline)}</p>
    ${hostStrip(c)}
    <div class="course-tools">${api.testOut && pretestPlan(c, state.progress).length ? `<button class="btn small" id="cPre">${ICONS.clock} Pre-test: skip what you know</button>` : ''}
      <button class="btn small" id="cKit">${ICONS.megaphone} Comms kit</button>
      ${state.world?.startTour ? `<button class="btn small explore-btn" id="cTour" data-explore-room aria-label="Explore the room in 3D: walk around and look">Explore the room</button>` : ''}</div>
    ${locator(c)}
    ${severityPanel(c)}
    ${c.audience ? `<p class="audience">Recommended for: ${esc(c.audience)}</p>` : ''}
    ${watchBlock(c.id)}
    <div class="eps">${c.episodes.map((e, i) => {
      const p = state.progress.get(pkey(c.id, e.id));
      return `<div class="ep ${p?.passed ? 'done' : ''}"><div class="n">${p?.passed ? ICONS.check : i + 1}</div>
        <div><span class="lvl-chip lv${Math.min(6, i + 1)}">Level ${Math.min(6, i + 1)} · ${esc(LEVEL_NAMES[Math.min(5, i)])}</span>${e.format ? `<span class="fmt-badge fmt-${esc(e.format)}">${esc(FMT[e.format] || e.format)}</span>` : ''}<h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p><div class="sc">About ${mins(e)} minutes${p?.tested_out ? ' · tested out in the pre-test' : p ? ` · best ${p.best_score}/${p.max_score} · ${p.attempts} attempt${p.attempts > 1 ? 's' : ''}` : ''}</div></div>
        <a class="btn small ${!p?.passed && (i === 0 || state.progress.get(pkey(c.id, c.episodes[i - 1].id))?.passed) ? 'primary' : ''}" href="#play/${esc(c.id)}/${esc(e.id)}" aria-label="${p ? 'Replay' : 'Play'} ${esc(e.title)}">${p ? 'Replay' : 'Play'}</a></div>`;
    }).join('')}</div>
    <p class="dim" style="font-size:13px;margin-top:16px">${done === c.episodes.length ? 'Course complete. Replay any episode to beat your score.' : `${done} of ${c.episodes.length} episodes passed.`}</p>
    ${done === c.episodes.length ? `<a class="btn primary" href="#certificate/${esc(c.id)}">View my certificate</a>` : ''}
  </section><div aria-hidden="true"></div></main>`;
  wireTop();
  state.dispose = wireHostStrip(app, c);
  wireWatch(app, c.id);
  app.querySelector('#cKit').onclick = () => openKit(c);
  app.querySelector('#cTour')?.addEventListener('click', () => { stopVoice(); state.world?.startTour?.(); });  // the host stops talking during the walk
  app.querySelector('#cPre')?.addEventListener('click', () => openPretest(c, { progress: state.progress, api, onDone: async () => { await loadProgress().catch(() => {}); if (location.hash === `#course/${c.id}`) { state.dispose?.(); course(c.id); } } }));
}

function trophies() {
  state.world?.showCampus();
  app.innerHTML = `${topbar('trophies')}<main class="page-wrap" id="troRoot"></main>`;
  wireTop();
  renderTrophies(app.querySelector('#troRoot'), { user: state.user, courses: state.courses, progress: state.progress, api });
}
function live() {
  state.world?.showCampus();
  app.innerHTML = `${topbar('live')}<div id="liveRoot"></div>`;
  wireTop();
  state.dispose = renderLive(app.querySelector('#liveRoot'), { user: state.user, courses: state.courses });
}

// ?debug=1 only: GoleDebug.goto(courseId, episodeId, segmentIndex) opens an episode at one segment, for checking a
// single game or scene on a real device. Earlier segments count as unanswered, so the result screen means nothing.
const DEBUG = (() => { try { return new URLSearchParams(location.search).get('debug') === '1'; } catch { return false; } })();
function installGoto() {
  const g = window.GoleDebug ||= {};
  g.goto = (cid, eid, seg = 0) => { location.hash = `#play/${cid}/${eid}?seg=${Number(seg) || 0}`; return `#play/${cid}/${eid}?seg=${Number(seg) || 0}`; };
  g.segments = (cid, eid) => state.courses?.find(c => c.id === cid)?.episodes.find(e => e.id === eid)?.segments.map((x, i) => `${i}: ${x.t}${x.title ? ` ${x.title}` : ''}`);
}
// The opening meeting: six people from Gole HQ round the boardroom table, on why security matters in South Africa.
function intro() {
  const I = window.SHIELD_DEMO?.intro, c = I && state.courses.find(x => x.id === I.course);
  if (!c) { location.hash = '#home'; return; }
  try { localStorage.setItem('gs-intro-seen:' + (state.user?.email || ''), '1'); } catch { /* */ }
  state.world?.showCourse(c.id, 'right');
  app.innerHTML = '<div id="playerRoot"></div>';
  state.dispose = renderPlayer(app.querySelector('#playerRoot'), {
    course: c, episode: I.episode, world: state.world, user: state.user, practice: true,
    onExit: () => { state.dispose?.(); state.dispose = null; location.hash = '#home'; }
  });
}
function play(cid, eid, params) {
  const c = state.courses.find(x => x.id === cid), e = c?.episodes.find(x => x.id === eid);
  if (!e) { location.hash = '#home'; return; }
  state.world?.showCourse(c.id, 'right');
  app.innerHTML = '<div id="playerRoot"></div>';
  const root = app.querySelector('#playerRoot');
  state.dispose = renderPlayer(root, {
    course: c, episode: e, world: state.world, user: state.user, startAt: DEBUG ? Number(params?.get('seg')) || 0 : 0,
    onExit: async () => { await loadProgress().catch(() => {}); location.hash = `#course/${c.id}`; },
    onNext: async nx => { await loadProgress().catch(() => {}); location.hash = `#play/${c.id}/${nx.id}`; },
    onRetry: () => { state.dispose?.(); state.dispose = null; stopVoice(); play(cid, eid); }
  });
}

async function admin(tab) {
  if (state.user.role !== 'admin') { location.hash = '#home'; return; }
  state.world?.showCampus();
  app.innerHTML = `${topbar('admin')}<div id="adm"></div>`;
  wireTop();
  try { const { renderAdmin } = await import('./admin.js'); await renderAdmin(app.querySelector('#adm'), tab, state.user); }
  catch (e) { const el = app.querySelector('#adm'); if (el) el.innerHTML = `<div class="admin"><p class="panel box err">The admin console could not load: ${esc(e.message)}.</p><p style="margin-top:14px"><button class="btn" data-gs-retry>Try again</button></p></div>`; }
}

async function certificate(cid) {
  document.documentElement.dataset.theme = 'light'; document.body.classList.add('admin-mode');
  app.innerHTML = `${topbar('home')}<div class="admin"><p class="muted">Preparing your certificate…</p></div>`; wireTop();
  let certificates = [], name = '', org = '';
  try { ({ certificates, name, org } = await api.certificates()); }
  catch (e) { app.querySelector('.admin').innerHTML = `<p class="panel box err">Your certificate could not be loaded: ${esc(e.message)}</p><p style="margin-top:14px"><button class="btn" data-gs-retry>Try again</button> <a class="btn" href="#course/${esc(cid)}">${ICONS.back} Back to course</a></p>`; return; }
  const c = certificates.find(x => x.courseId === cid);
  const host = location.origin;
  app.querySelector('.admin').innerHTML = c ? `<div class="toolbar"><a class="btn" href="#course/${esc(cid)}">${ICONS.back} Back to course</a><span style="flex:1"></span><button class="btn primary" id="cPrint">Print or save as PDF</button></div>
    <article class="cert"><div class="cert-in">
      <header>${BRAND}<span>Certificate of completion</span></header>
      <p class="cert-k">This certifies that</p><h1>${esc(name)}</h1>
      <p class="cert-k">has completed the ${esc(org)} security awareness course</p><h2>${esc(c.title)}</h2>
      <dl><div><dt>Completed</dt><dd>${new Date(c.completedAt).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' })}</dd></div>
        <div><dt>Score</dt><dd>${c.score}%</dd></div><div><dt>Organisation</dt><dd>${esc(org)}</dd></div>
        <div><dt>Certificate ID</dt><dd class="mono">${esc(c.code)}</dd></div></dl>
      <p class="cert-v">${state.config.demo ? `Certificate ID ${esc(c.code)}. In this demo build the ID can only be checked in this browser; on Gole’s cloud anyone can verify it online.` : `Verify at ${esc(host)}/#verify/${esc(c.code)}`}</p>
      <footer><span>Supports POPIA section 19 security safeguards and ISO 27001 A.6.3 awareness training</span><span>${state.config.demo ? 'Demo certificate · Gole Awareness' : 'Issued on Gole sovereign cloud · Hosted in South Africa'}</span><span><a href="privacy.html">Privacy notice</a></span></footer>
    </div><img class="cert-wm" src="${EMBLEM(640)}" alt=""></article>`
    : lockedCert(cid);
  app.querySelector('#cPrint')?.addEventListener('click', () => window.print());
}

// A certificate that is not earned yet: say which course, how far along the learner is, and offer the next episode.
function lockedCert(cid) {
  const c = state.courses.find(x => x.id === cid);
  if (!c) return `<p class="panel box">This course was not found.</p><p style="margin-top:14px"><a class="btn" href="#home">${ICONS.back} Back to courses</a></p>`;
  const done = passedCount(c), next = c.episodes.find(e => !state.progress.get(pkey(c.id, e.id))?.passed);
  return `<section class="panel box cert-locked"><span class="k">Certificate locked</span><h1 style="margin:6px 0 4px">${esc(c.title)}</h1>
    <p>${done} of ${c.episodes.length} episodes secured. Secure every episode in this course to unlock its certificate.</p>
    <div class="bar" style="margin:12px 0;grid-template-columns:1fr" aria-hidden="true"><div><i style="width:${Math.round(done / Math.max(1, c.episodes.length) * 100)}%"></i></div></div>
    <p style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">${next ? `<a class="btn primary" href="#play/${esc(c.id)}/${esc(next.id)}">Play next: ${esc(next.title)} ${ICONS.play}</a>` : ''}<a class="btn" href="#course/${esc(cid)}">${ICONS.back} Back to course</a></p></section>`;
}

async function verifyPage(code) {
  document.documentElement.dataset.theme = 'light'; document.body.classList.add('admin-mode');
  app.innerHTML = `<main class="admin" style="max-width:640px;padding-top:40px">${BRAND}<h1 style="margin-top:24px">Certificate check</h1><div id="vRes" class="panel box">Checking ${esc(code)}…</div><p style="margin-top:18px"><a href="#home">${ICONS.back} Go to Gole Awareness</a></p></main>`;
  try {
    const r = await api.verify(code);
    app.querySelector('#vRes').innerHTML = r.valid ? `<p><span class="st done">Valid certificate</span></p><p><b>${esc(r.name)}</b> completed <b>${esc(r.course)}</b> on ${new Date(r.completedAt).toLocaleDateString('en-ZA', { day: '2-digit', month: 'short', year: 'numeric' })}, issued by ${esc(r.org)}.</p>`
      : '<p><span class="st overdue">Not found</span></p><p>No certificate matches this code. Check it was typed exactly as printed.</p>';
    if (r.local) app.querySelector('#vRes').insertAdjacentHTML('beforeend', '<p class="dim" style="font-size:13px">Demo build: certificates are checked against this browser only.</p>');
  } catch (e) { app.querySelector('#vRes').textContent = e.message; }
}

function passwordDialog(forced) {
  if (document.querySelector('dialog.pw-dlg[open]')) return;  // one at a time, even when the route changes underneath
  const d = document.createElement('dialog'); d.className = 'pw-dlg';
  d.innerHTML = `<form method="dialog"><h2>${forced ? 'Choose your own password' : 'Change password'}</h2>
    ${forced ? '<p class="muted">You signed in with a temporary password. Pick a new one to continue.</p>' : ''}
    ${field('pc', 'Current password', 'password', 'current-password', 'Your current password')}
    ${field('pn', 'New password', 'password', 'new-password', 'At least 12 characters')}
    ${field('pn2', 'Confirm new password', 'password', 'new-password', 'Type the new password again')}
    <p class="dim" style="font-size:13px;margin:-6px 0 10px">At least 12 characters. Four random words works well, like river-taxi-mango-cloud.</p>
    <div class="err" id="perr"></div>
    <div class="actions" style="justify-content:flex-end">${forced ? '' : '<button class="btn ghost" value="cancel" formnovalidate>Cancel</button>'}<button class="btn primary" id="psave">Save</button></div></form>`;
  document.body.appendChild(d);
  if (forced) d.addEventListener('cancel', e => e.preventDefault());
  d.addEventListener('close', () => d.remove());
  wirePeek(d);
  const ids = { current: 'pc', next: 'pn', confirm: 'pn2' };
  const show = (f, msg) => { d.querySelectorAll('.ferr').forEach(x => x.textContent = ''); d.querySelector('#perr').textContent = '';
    const i = f && d.querySelector('#' + ids[f]); if (i) { i.setAttribute('aria-invalid', 'true'); d.querySelector(`#${ids[f]}-e`).textContent = msg; i.focus(); } else d.querySelector('#perr').textContent = msg; };
  d.querySelectorAll('input').forEach(i => i.addEventListener('input', () => i.removeAttribute('aria-invalid')));
  d.querySelector('#psave').onclick = async e => {
    e.preventDefault();
    const cur = d.querySelector('#pc').value, nx = d.querySelector('#pn').value;
    if (!cur) return show('current', 'Enter your current password.');
    if (nx.length < 12) return show('next', 'Use at least 12 characters. Four random words works well.');
    if (nx !== d.querySelector('#pn2').value) return show('confirm', 'The two new passwords do not match.');
    const btn = d.querySelector('#psave'); btn.disabled = true;
    try { await api.changePassword(cur, nx); state.user.must_change_password = false; d.close(); toast(state.config.demo ? 'Password changed.' : 'Password changed. Other sessions were signed out.'); }
    catch (x) { btn.disabled = false; show(x.field, x.message); }
  };
  d.showModal();
}

// ---------- router ----------
// Each route gets its own tab title, so tabs, history and screen readers can tell pages apart (WCAG 2.4.2). Help, Settings and What's new set theirs in product.js.
const HOME_TITLE = 'Gole Awareness | South African security awareness training';
const ADMIN_TABS = { overview: 'Overview', tracking: 'Tracking', assignments: 'Assignments', users: 'People', notifications: 'Reminders sent', auditpack: 'Audit pack', settings: 'Settings', audit: 'Audit log' };
function setTitle(view, a, b) {
  const c = state.courses.find(x => x.id === a), e = c?.episodes.find(x => x.id === b);
  const t = !state.user && view !== 'verify' && view !== 'help' && view !== 'changelog' ? 'Sign in'
    : view === 'course' && c ? c.title
    : view === 'play' && e ? `${e.title} · ${c.title}`
    : view === 'certificate' && c ? `Certificate: ${c.title}`
    : view === 'admin' ? `Admin: ${ADMIN_TABS[a || 'overview'] || 'Overview'}`
    : { trophies: 'Leaderboard', live: 'Gole Live', verify: 'Certificate check' }[view];
  document.title = t ? `${t} | Gole Awareness` : HOME_TITLE;
}
function route() {
  state.dispose?.(); state.dispose = null; stopVoice(); enterScene();
  if (DEBUG) installGoto();  // again on every route: the 3D world may replace window.GoleDebug when it starts after sign in
  closeMap(true);
  app.scrollTop = 0;
  const [path, qs] = (location.hash.slice(1) || 'home').split('?');
  const params = new URLSearchParams(qs || '');
  const [view, a, b] = path.split('/');
  setTitle(view, a, b);
  const lightView = ['admin', 'certificate', 'verify'].includes(view);
  document.body.classList.toggle('admin-mode', lightView);
  if (lightView) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
  if (view === 'verify') return verifyPage(a || '');
  if (productRoute(view, { app, top: topbar, wireTop, state })) return;  // #help, #changelog (any time), #settings (signed in)
  if (!state.user) return login(params);
  if (view === 'login') { location.hash = '#home'; return; }
  if (state.user.must_change_password) passwordDialog(true);
  if (view === 'course') return course(a);
  if (view === 'play') return play(a, b, params);
  if (view === 'intro') return intro();
  if (view === 'admin') return admin(a || 'overview');
  if (view === 'certificate') return certificate(a);
  if (view === 'trophies') return trophies();
  if (view === 'live') return live();
  return home();
}

async function boot() {
  state.config ||= await api.config();
  try { state.user = (await api.me()).user; } catch (e) { if (e.status !== 401) throw e; state.user = null; }
  if (state.user) {
    state.courses = await api.courses();
    await loadProgress();
    if (!state.world && !document.body.classList.contains('no3d')) {
      app.innerHTML = `<div class="boot">${MARK('boot-mark')}<div class="wordmark big">Gole <b>Awareness</b></div><p>Opening Gole HQ…</p><div class="loadtrack"><i id="loadbar"></i></div>${SOVEREIGN}</div>`;
      await startWorld();
    }
  }
}

// Any screen that fails after it has started shows a message instead of leaving an unhandled rejection.
// Skip link (index.html #skipLink): jumps keyboard focus past the top bar to the page's main content.
const skip = document.getElementById('skipLink');
if (skip) {
  skip.hidden = false;
  skip.addEventListener('click', () => { const m = app.querySelector('main, .admin, #playerRoot'); if (!m) return; if (!m.hasAttribute('tabindex')) m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: false }); });
}
addEventListener('hashchange', () => { try { Promise.resolve(route()).catch(e => toast(`Something went wrong: ${e.message}`)); } catch (e) { toast(`Something went wrong: ${e.message}`); } });
(async () => {
  try {
    initProduct({ api, getUser: () => state.user, getConfig: () => state.config });
    await initNarrator();
    await boot();
    await route();
  } catch (e) {
    app.innerHTML = `<div class="boot">${MARK('boot-mark')}<div class="wordmark big">Gole <b>Awareness</b></div><p class="err">Gole Awareness could not start: ${esc(e.message)}</p><p class="muted">Check your connection and try again, or contact your administrator.</p><button class="btn primary" data-gs-retry>Try again</button></div>`;
  }
})();
