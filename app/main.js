import { api } from './api.js';
import { esc, rich, toast, ICONS, MS_LOGO, portrait, initials, BRAND, brand, MARK, SOVEREIGN, EMBLEM } from './ui.js';
import { initNarrator, stop as stopVoice, isTalking, mouth, isMuted, setMuted } from './narrator.js';
import { renderPlayer } from './player.js';
import { cityName, provinceName, SA, LESOTHO, PROVINCES, COURSE_CITY, CITY } from './places.js';
import { profile, heroStats, renderTrophies } from './gamify.js';
import { renderLive, hostStrip, wireHostStrip } from './live.js';
import { openKit, openClip } from './kit.js';
import { openPretest, pretestPlan } from './pretest.js';

const app = document.getElementById('app');
const state = { config: null, user: null, courses: [], progress: new Map(), assignments: [], world: null, dispose: null };
const pkey = (c, e) => `${c}/${e}`;

// ---------- 3D world (optional: the app works fully without it) ----------
async function startWorld() {
  try {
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
  const pct = Math.round(totalPassed() / totalEpisodes() * 100);
  return `<header class="top">
    <a href="#home" style="text-decoration:none;color:inherit" aria-label="Gole Awareness home">${brand(state.config.org)}</a>
    <nav aria-label="Main"><a href="#home" class="${active === 'home' ? 'on' : ''}">Courses</a><a href="#trophies" class="${active === 'trophies' ? 'on' : ''}">Badges</a><a href="#live" class="${active === 'live' ? 'on' : ''}">Gole Live</a>${state.user.role === 'admin' ? `<a href="#admin/overview" class="${active === 'admin' ? 'on' : ''}">Admin</a>` : ''}</nav>
    <span class="grow"></span>${SOVEREIGN}
    <button class="icon-btn" id="topMute" aria-pressed="${isMuted()}" aria-label="Mute sound" title="${isMuted() ? 'Sound is off' : 'Mute sound'}">${isMuted() ? ICONS.mute : ICONS.volume}</button>
    <div class="ring" style="--p:${pct}" title="Your training progress" aria-label="Your training progress ${pct}%">${pct}%</div>
    <div class="me"><button class="avatar" id="meBtn" aria-haspopup="menu" aria-expanded="false" aria-label="Account">${esc(initials(state.user))}</button></div>
    <div class="menu panel" id="meMenu" role="menu"><div class="who"><b>${esc(state.user.name || state.user.email)}</b><div class="dim">${esc(state.user.email)}</div></div>
      ${state.user.has_password !== false ? '<button role="menuitem" id="mPw">Change password</button>' : ''}
      <button role="menuitem" id="mOut">Sign out</button></div>
  </header>`;
}
function wireTop() {
  const mb = app.querySelector('#topMute');
  if (mb) mb.onclick = () => { const m = !isMuted(); setMuted(m); mb.setAttribute('aria-pressed', m); mb.title = m ? 'Sound is off' : 'Mute sound'; mb.innerHTML = m ? ICONS.mute : ICONS.volume; };
  const btn = app.querySelector('#meBtn'), menu = app.querySelector('#meMenu');
  if (!btn) return;
  btn.onclick = e => { e.stopPropagation(); const o = menu.classList.toggle('open'); btn.setAttribute('aria-expanded', o); };
  document.addEventListener('click', () => menu.classList.remove('open'), { once: true });
  app.querySelector('#mOut').onclick = async () => { await api.logout().catch(() => {}); state.user = null; location.hash = '#login'; route(); };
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
      ${c.demo ? `<p class="demo-note"><b>Demo build.</b> Accounts, passwords and progress are kept only in this browser on this device. On Gole’s cloud, staff sign in with their company Microsoft account (Entra ID with MFA) or an account their administrator creates.</p>` : ''}
      ${c.demo && c.demoAdmin && !reg ? `<div class="demo-admin"><div><b>See the admin side</b><span>Email <code>${esc(c.demoAdmin.email)}</code><br>Password <code>${esc(c.demoAdmin.password)}</code></span></div>
        <button type="button" class="btn small" id="useAdmin">Use demo admin</button></div>` : ''}
      <div class="login-foot">${SOVEREIGN}</div>
    </section>
    <aside class="facts panel"><b>Why this works</b><p class="muted" style="margin:6px 0 12px">People remember what they practise. Every episode teaches, simulates a real attack, checks understanding and scores you, so your organisation can see where risk really sits.</p>
      <b>Sovereign by design</b><p class="muted" style="margin:6px 0 0">Built in South Africa for South African organisations. Training records live on Gole’s sovereign cloud in South Africa, under POPIA and South African jurisdiction. Nothing is sent offshore.</p></aside></main>`;
  app.querySelectorAll('.auth-seg button').forEach(b => b.onclick = () => {
    state.loginEmail = app.querySelector('#le')?.value.trim() || state.loginEmail;
    state.loginMode = b.dataset.m; login(params); app.querySelector(state.loginMode === 'register' ? '#ln' : (state.loginEmail ? '#lp' : '#le'))?.focus();
  });
  wirePeek(app);
  const form = app.querySelector('#lf'); if (!form) return;
  app.querySelector('#useAdmin')?.addEventListener('click', () => { form.querySelector('#le').value = c.demoAdmin.email; form.querySelector('#lp').value = c.demoAdmin.password; form.requestSubmit(); });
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
function sevSummary() {
  const open = state.courses.filter(c => !isResolved(c)), n = l => open.filter(c => sevOf(c).level === l).length;
  return `<span class="sevsum">${[1, 2, 3, 4].filter(l => n(l)).map(l => `<span class="sev s${l}">${n(l)} ${SEV_LABEL[l]}</span>`).join('')}${open.length ? '' : '<span class="sev s4">All resolved</span>'}</span>`;
}

const MAP_TIP = 'Click or tap a pin to open that course';
function closeMap(leaving) {
  const was = document.body.classList.contains('mapview');
  document.body.classList.remove('mapview');
  document.getElementById('mapHud')?.remove();
  if (state.mapKeys) { removeEventListener('keydown', state.mapKeys); state.mapKeys = null; }
  if (was && !leaving) state.world?.showCampus();
}
function openMapView() {
  const w = state.world; if (!w) return;
  closeMap(true);
  document.body.classList.add('mapview'); w.showMap?.();
  const byProv = new Map();
  for (const c of state.courses.slice().sort((a, b) => sevOf(a).level - sevOf(b).level || a.order - b.order)) {
    const p = provinceName(c.id); if (!byProv.has(p)) byProv.set(p, []); byProv.get(p).push(c);
  }
  const hud = document.createElement('div'); hud.id = 'mapHud';
  hud.innerHTML = `<button class="btn" id="mapBack">${ICONS.back} Back to the queue</button><div id="mapTip" class="panel" aria-live="polite">${MAP_TIP}</div>
    <div id="mapPick" class="panel"><label for="mapSel">Or choose an incident by province</label><select id="mapSel"><option value="">Choose a course…</option>
      ${[...byProv.keys()].sort().map(p => `<optgroup label="${esc(p)}">${byProv.get(p).map(c => `<option value="${esc(c.id)}">SEV ${sevOf(c).level} · ${esc(c.title)}${isResolved(c) ? ' (resolved)' : ''}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="maplegend panel"><b>Severity</b>${[1, 2, 3, 4].map(l => `<span><i class="sev s${l}"></i>${SEV_LABEL[l]}</span>`).join('')}</div>`;
  document.body.appendChild(hud);
  state.mapKeys = e => { if (e.key === 'Escape') closeMap(); };
  addEventListener('keydown', state.mapKeys);
  hud.querySelector('#mapBack').onclick = () => closeMap();
  hud.querySelector('#mapSel').onchange = e => { if (e.target.value) location.hash = `#course/${e.target.value}`; };
  hud.querySelector('#mapBack').focus();
}

function home() {
  const w = state.world; w?.showCampus();
  const firstName = (state.user.name || '').split(' ')[0] || 'there';
  const mand = state.assignments.filter(a => !a.completed_at && !a.exempt).sort((a, b) => new Date(a.due_at) - new Date(b.due_at)).map(a => state.courses.find(c => c.id === a.course_id)).filter(Boolean);
  const AUD = state.config.audiences || { all: 'Everyone' }, track = state.user.track || 'all', filter = state.homeFilter || 'you';
  const mine = state.courses.filter(c => c.audiences.includes('all') || c.audiences.includes(track))
    .sort((a, b) => (b.audiences.includes(track) && track !== 'all') - (a.audiences.includes(track) && track !== 'all') || a.order - b.order);
  const shown = (filter === 'you' ? mine : state.courses).slice().sort((a, b) => isResolved(a) - isResolved(b) || sevOf(a).level - sevOf(b).level || a.order - b.order);
  const nextC = mand[0] || mine.find(c => passedCount(c) < c.episodes.length) || state.courses.find(c => passedCount(c) < c.episodes.length);
  app.innerHTML = `${topbar('home')}<main class="home">
    <section class="hero"><div>
      <h1>${totalPassed() ? `Welcome back, ${esc(firstName)}.` : `Welcome, ${esc(firstName)}.`}</h1>
      <p>${w ? 'Every pin on the map is a simulated incident' : 'Every case below is a simulated incident'}, drawn from real South African cases and coloured by how dangerous the habit is. Work the queue from the most critical down. ${w ? 'Pick one on the map, or a case below, to replay it and stop it.' : 'Pick a case below to replay it and stop it.'}</p>
      <div class="stats">
        <div class="stat panel"><div class="ring lg" style="--p:${Math.round(totalPassed() / totalEpisodes() * 100)}">${totalPassed()}</div><div><b>${totalPassed()} of ${totalEpisodes()}</b><span>episodes passed</span></div></div>
        <div class="stat panel"><div><b>${state.courses.filter(c => passedCount(c) === c.episodes.length).length} of ${state.courses.length}</b><span>courses complete</span></div></div>
        ${w ? '<button class="btn" id="mapBtn" style="align-self:center">View the map</button>' : ''}
        ${nextC ? `<a class="btn primary" href="#course/${esc(nextC.id)}" style="align-self:center">${passedCount(nextC) ? 'Continue' : 'Start'}: ${esc(nextC.title)} ${ICONS.play}</a>` : ''}
      </div>${heroStats(profile(state.user, state.courses, state.progress))}</div>
      ${mandatoryPanel()}</section>
    <section class="rail-wrap"><div class="queue-title"><span class="live-dot"></span>Incident queue <small>most critical first</small>${sevSummary()}</div><div class="rail-head">
        <div class="seg" role="tablist" aria-label="Which courses">
          <button role="tab" aria-selected="${filter === 'you'}" data-f="you">For you <span>${mine.length}</span></button>
          <button role="tab" aria-selected="${filter === 'all'}" data-f="all">All courses <span>${state.courses.length}</span></button></div>
        <label class="track-pick"><span>My role</span><select id="trackSel" aria-label="My role track">${Object.entries(AUD).map(([k, v]) => `<option value="${k}" ${k === track ? 'selected' : ''}>${esc(k === 'all' ? 'General staff' : v)}</option>`).join('')}</select></label>
        <span class="dim" style="font-size:13px;margin-left:auto">${shown.length} courses · ${shown.reduce((n, c) => n + c.episodes.length, 0)} episodes</span></div>
      <div class="rail" id="rail">${shown.map(c => {
        const done = passedCount(c), pct = Math.round(done / c.episodes.length * 100);
        const idx = state.courses.indexOf(c), inc = `INC-${4821 + idx * 37}`, due = dueChip(c.id), over = /overdue/i.test(due);
        const status = done === c.episodes.length ? ['resolved', 'RESOLVED'] : done ? ['progress', 'ACTIVE'] : ['open', 'OPEN'];
        const sv = sevOf(c), sla = c.severity?.slaDays;
        return `<a class="course-card ticket" href="#course/${esc(c.id)}" data-id="${esc(c.id)}" style="--acc:${esc(c.accent)};text-decoration:none">
          <div class="tk"><span class="sev s${sv.level}" title="${esc(sv.raised ? `Raised from ${SEV_LABEL[sv.base]} ${sv.why === 'overdue' ? 'because it is overdue' : 'for your role'}` : 'Base severity')}">SEV ${sv.level} ${sv.label.toUpperCase()}${sv.raised ? ' ▲' : ''}</span><code>${inc}</code><span class="st ${status[0]}">${status[1]}</span></div>
          <div class="row"><div class="ic">${ICONS[c.icon] || ICONS.shield}</div><div class="ring" style="--p:${pct}">${done}/${c.episodes.length}</div></div>
          <h3>${esc(c.title)}</h3>${dueChip(c.id)}${c.audiences.includes('all') ? '' : `<span class="aud">${c.audiences.map(a => esc(AUD[a] || a)).join(' · ')}</span>`}<p>${esc(c.tagline)}</p><div class="meta tkmeta"><span>📍 ${esc(provinceName(c.id))}</span>${sla && status[0] !== 'resolved' ? `<span>⏱ Resolve within ${sla} days</span>` : ''}<span>Lead: ${esc(c.narrator.name.split(' ')[0])}</span></div></a>`;
      }).join('')}</div></section></main>`;
  wireTop();
  app.querySelectorAll('.seg button').forEach(b => b.onclick = () => { state.homeFilter = b.dataset.f; home(); });
  app.querySelector('#trackSel').onchange = async e => {
    try { await api.setTrack(e.target.value); state.user.track = e.target.value; state.homeFilter = 'you'; toast(`Courses tailored for ${e.target.value === 'all' ? 'general staff' : AUD[e.target.value]}.`); home(); }
    catch (x) { toast(x.message); }
  };
  const rail = app.querySelector('#rail');
  app.querySelector('#mapBtn')?.addEventListener('click', () => openMapView());
  rail.querySelectorAll('.course-card').forEach(card => {
    card.addEventListener('mouseenter', () => w && peek(card.dataset.id));
    card.addEventListener('focus', () => w && peek(card.dataset.id));
  });
  rail.addEventListener('mouseleave', () => w?.highlight?.(null));
  if (w) {
    for (const c of state.courses) { const a = openAssignment(c.id); w.setPinStatus?.(c.id, passedCount(c) === c.episodes.length ? 'done' : a && new Date(a.due_at) < new Date() ? 'overdue' : 'todo'); }
    w.onHover(id => { rail.querySelectorAll('.course-card').forEach(c => c.style.borderColor = c.dataset.id === id ? 'var(--acc)' : '');
      const tip = document.getElementById('mapTip'), c = id && state.courses.find(x => x.id === id);
      if (tip) tip.innerHTML = c ? `<b>${esc(c.title)}</b><span>${esc(provinceName(id))} · SEV ${sevOf(c).level} ${sevOf(c).label} · click to open</span>` : MAP_TIP; });
    w.onPick(id => { location.hash = `#course/${id}`; });
  }
  function peek(id) { w.highlight?.(id); }
}

function mandatoryPanel() {
  const open = state.assignments.filter(a => !a.completed_at && !a.exempt);
  if (!state.assignments.length) return '';
  const late = open.filter(a => new Date(a.due_at) < new Date());
  const byCourse = new Map(state.courses.map(c => [c.id, c]));
  return `<aside class="mand panel ${late.length ? 'has-late' : ''}" aria-label="Mandatory training">
    <div class="mand-head"><b>Your mandatory training</b><span>${open.length ? `${open.length} to do${late.length ? `, ${late.length} overdue` : ''}` : 'All done. Thank you.'}</span></div>
    ${open.slice(0, 6).map(a => { const c = byCourse.get(a.course_id); if (!c) return ''; const isLate = new Date(a.due_at) < new Date();
      return `<a class="mand-row" href="#course/${esc(c.id)}" style="--acc:${esc(c.accent)}"><span class="ic">${ICONS[c.icon] || ICONS.shield}</span><span class="t">${esc(c.title)}<small>${passedCount(c)} of ${c.episodes.length} episodes</small></span><span class="chip ${isLate ? 'late' : 'due'}">${isLate ? 'Overdue' : 'Due'} ${fmtDue(a.due_at)}</span></a>`; }).join('')}
    ${open.length > 6 ? `<p class="dim" style="font-size:13px;margin:8px 0 0">and ${open.length - 6} more</p>` : ''}</aside>`;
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
  const prov = provinceName(c.id), W = 300, H = 262, LON0 = 16.3, LON1 = 33.0, LAT0 = -22.0, LAT1 = -35.0;
  const P = ([lon, lat]) => [((lon - LON0) / (LON1 - LON0) * W).toFixed(1), ((LAT0 - lat) / (LAT0 - LAT1) * H).toFixed(1)].join(',');
  const d = pts => 'M' + pts.map(P).join('L') + 'Z', id = 'sa' + c.id.replace(/\W/g, '');
  const [px, py] = P(CITY[COURSE_CITY[c.id]] || CITY.johannesburg).split(',');
  return `<figure class="locator" aria-label="This incident is in ${esc(prov)}"><svg viewBox="0 0 ${W} ${H}" role="img">
    <defs><clipPath id="${id}"><path clip-rule="evenodd" d="${d(SA)}${d(LESOTHO)}"/></clipPath></defs>
    <g clip-path="url(#${id})">${Object.entries(PROVINCES).map(([n, p]) => `<path d="${d(p.poly)}" class="prov ${n === prov ? 'hot' : ''}"/>`).join('')}</g>
    <path d="${d(SA)}" class="sa"/><path d="${d(LESOTHO)}" class="les"/>
    <circle cx="${px}" cy="${py}" r="14" class="pulse"/><circle cx="${px}" cy="${py}" r="5" class="dot"/></svg>
    <figcaption><span>This incident is happening in</span><b>${esc(prov)}</b></figcaption></figure>`;
}

function course(id) {
  const c = state.courses.find(x => x.id === id);
  if (!c) { location.hash = '#home'; return; }
  state.world?.showCourse(c.id, 'right');
  const done = passedCount(c), mins = ep => ep.minutes || Math.max(4, Math.round(JSON.stringify(ep).length / 900));
  const FMT = { case: 'Case file', shift: 'Shift', live: 'Live line', spot: 'Spot the fake', lockdown: 'Lockdown', myth: 'Myth buster', rapid: 'Rapid fire', finale: 'Final shift' };
  app.innerHTML = `${topbar('home')}<main class="course" style="--acc:${esc(c.accent)}"><section class="course-side">
    <a class="back" href="#home">${ICONS.back} ${state.world ? 'Back to the map' : 'Back to courses'}</a>
    <span class="chip acc">Incident in ${esc(provinceName(c.id))}</span> <span class="chip">${esc(c.env.name)}</span> ${dueChip(c.id)}
    <h1>${esc(c.title)}</h1><p class="tag">${esc(c.tagline)}</p>
    ${hostStrip(c)}
    <div class="course-tools">${api.testOut && pretestPlan(c, state.progress).length ? `<button class="btn small" id="cPre">${ICONS.clock} Pre-test: skip what you know</button>` : ''}
      <button class="btn small" id="cClip">${ICONS.play} Short video clip</button><button class="btn small" id="cKit">${ICONS.megaphone} Comms kit</button></div>
    ${locator(c)}
    ${severityPanel(c)}
    ${c.audience ? `<p class="audience">Recommended for: ${esc(c.audience)}</p>` : ''}
    <div class="eps">${c.episodes.map((e, i) => {
      const p = state.progress.get(pkey(c.id, e.id));
      return `<div class="ep ${p?.passed ? 'done' : ''}"><div class="n">${p?.passed ? ICONS.check : i + 1}</div>
        <div>${e.format ? `<span class="fmt-badge fmt-${esc(e.format)}">${esc(FMT[e.format] || e.format)}</span>` : ''}<h3>${esc(e.title)}</h3><p>${esc(e.summary)}</p><div class="sc">About ${mins(e)} minutes${p?.tested_out ? ' · tested out in the pre-test' : p ? ` · best ${p.best_score}/${p.max_score} · ${p.attempts} attempt${p.attempts > 1 ? 's' : ''}` : ''}</div></div>
        <a class="btn small ${!p?.passed && (i === 0 || state.progress.get(pkey(c.id, c.episodes[i - 1].id))?.passed) ? 'primary' : ''}" href="#play/${esc(c.id)}/${esc(e.id)}" aria-label="${p ? 'Replay' : 'Play'} ${esc(e.title)}">${p ? 'Replay' : 'Play'}</a></div>`;
    }).join('')}</div>
    <p class="dim" style="font-size:13px;margin-top:16px">${done === c.episodes.length ? 'Course complete. Replay any episode to beat your score.' : `${done} of ${c.episodes.length} episodes passed.`}</p>
    ${done === c.episodes.length ? `<a class="btn primary" href="#certificate/${esc(c.id)}">View my certificate</a>` : ''}
  </section><div aria-hidden="true"></div></main>`;
  wireTop();
  state.dispose = wireHostStrip(app, c);
  app.querySelector('#cKit').onclick = () => openKit(c);
  app.querySelector('#cClip').onclick = () => openClip(c);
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

function play(cid, eid) {
  const c = state.courses.find(x => x.id === cid), e = c?.episodes.find(x => x.id === eid);
  if (!e) { location.hash = '#home'; return; }
  state.world?.showCourse(c.id, 'right');
  app.innerHTML = '<div id="playerRoot"></div>';
  const root = app.querySelector('#playerRoot');
  state.dispose = renderPlayer(root, {
    course: c, episode: e, world: state.world, user: state.user,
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
  const { renderAdmin } = await import('./admin.js');
  renderAdmin(app.querySelector('#adm'), tab, state.user);
}

async function certificate(cid) {
  document.documentElement.dataset.theme = 'light'; document.body.classList.add('admin-mode');
  app.innerHTML = `${topbar('home')}<div class="admin"><p class="muted">Preparing your certificate…</p></div>`; wireTop();
  const { certificates, name, org } = await api.certificates();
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
      <footer><span>Supports POPIA section 19 security safeguards and ISO 27001 A.6.3 awareness training</span><span>Issued on Gole sovereign cloud · Hosted in South Africa</span></footer>
    </div><img class="cert-wm" src="${EMBLEM(640)}" alt=""></article>`
    : `<p class="panel box">Finish every episode in this course to unlock its certificate.</p><p style="margin-top:14px"><a class="btn" href="#course/${esc(cid)}">${ICONS.back} Back to course</a></p>`;
  app.querySelector('#cPrint')?.addEventListener('click', () => window.print());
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
  const d = document.createElement('dialog');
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
function route() {
  state.dispose?.(); state.dispose = null; stopVoice();
  closeMap(true);
  app.scrollTop = 0;
  const [path, qs] = (location.hash.slice(1) || 'home').split('?');
  const params = new URLSearchParams(qs || '');
  const [view, a, b] = path.split('/');
  const lightView = ['admin', 'certificate', 'verify'].includes(view);
  document.body.classList.toggle('admin-mode', lightView);
  if (lightView) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
  if (view === 'verify') return verifyPage(a || '');
  if (!state.user) return login(params);
  if (view === 'login') { location.hash = '#home'; return; }
  if (state.user.must_change_password) passwordDialog(true);
  if (view === 'course') return course(a);
  if (view === 'play') return play(a, b);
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

addEventListener('hashchange', route);
(async () => {
  try {
    await initNarrator();
    await boot();
    route();
  } catch (e) {
    app.innerHTML = `<div class="boot">${MARK('boot-mark')}<div class="wordmark big">Gole <b>Awareness</b></div><p class="err">Gole Awareness could not start: ${esc(e.message)}</p><p class="muted">Refresh the page, or contact your administrator.</p></div>`;
  }
})();
