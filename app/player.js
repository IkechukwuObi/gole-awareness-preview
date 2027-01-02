// Episode player. Content is centre stage; characters appear as live 3D comms tiles in the corners, react in the
// room, or take the stage briefly in "brief" moments. Each segment type is a mechanic with its own layout:
// brief, stage, split, cinema, lane, board (see research/blueprint.md). Scoring is always redone on the server.
import { esc, rich, portrait, setMouth, ICONS, toast, ST_ICON, MARK } from './ui.js';
import { speak, stop, enterScene, isTalking, isMuted, setMuted, mouth, prefetch } from './narrator.js';
import { createCinema } from './cinema.js';
import { api } from './api.js';
import { GENERIC_LINES, varied, simAsk, nextEpisodeLine, phrase, howFor, expectedMs, scoreEpisode, narrationLines } from '../shared/scoring.mjs';
import { GAMES, LAYOUT_FOR, bestPath, GAME_LINES, GAME_SCORING, triageSafe, HOWTO, levelOf, LEVEL_NAMES, LEVEL_RULES, LEVEL_LINES } from '../shared/games.mjs';
const WORKY = new Set(['spotfake', 'sim', 'triage', 'board', 'order', 'inbox', 'phone', 'crack', 'redact', 'terminal', 'gate', 'wifi']);
import { saveClock } from './gamify.js';
import { GAME_UI, GAME_NAMES } from './games.js';

const pref = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch { return d; } };
const setPref = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* ignore */ } };
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const KIND_LABEL = { mail: 'Email', sms: 'SMS', chat: 'WhatsApp', teams: 'Teams', call: 'Phone call', web: 'Web page', desk: 'On screen', scene: 'In the room', person: 'In person', item: 'Evidence', qr: 'QR code' };
// The channel a message is drawn as. Authors use kind chat for Teams, LinkedIn and AI assistants too, so the sender line
// decides the label and chrome; kind call for someone standing in front of you is drawn as in person.
function channel(kind, from = '') {
  const f = String(from || '');
  if (kind === 'person') return { k: 'scene', label: 'In person' };
  if (kind === 'chat' || kind === 'teams') {
    if (kind === 'teams' || /\bteams\b/i.test(f)) return { k: 'teams', label: 'Teams' };
    if (/linkedin/i.test(f)) return { k: 'chat', label: 'LinkedIn' };
    if (/instagram/i.test(f)) return { k: 'chat', label: 'Instagram' };
    if (/coding agent|chatbot|assistant/i.test(f)) return { k: 'chat', label: 'AI assistant' };
    if (/^(visitor|prospect)\b|at the stand/i.test(f)) return { k: 'scene', label: 'In person' };
    if (f && !/whatsapp|^\+?\d|group/i.test(f)) return { k: 'chat', label: 'Message' };
  }
  if (kind === 'call' && /^(walk in|staff gate|printer tray|visitor|receptionist)\b/i.test(f)) return { k: 'scene', label: 'In person' };
  // someone standing in front of you (walk in, visitor, contractor) reads "In person"; objects in the room stay "In the room"
  if (kind === 'scene' && /^(walk in|staff gate|visitor|receptionist|contractor|courier|delivery)\b/i.test(f)) return { k: 'scene', label: 'In person' };
  if (kind === 'call' && /\bteams\b/i.test(f)) return { k: 'call', label: 'Teams call' };
  return { k: KIND_LABEL[kind] ? kind : 'item', label: KIND_LABEL[kind] || 'Evidence' };
}
const badge = c => { const ch = channel(c.kind, c.from || c.subject); return `<span class="ch ch-${esc(ch.k)}">${esc(ch.label)}</span>`; };
const ACTION = { trust: ['Safe, carry on', 'shield'], verify: ['Check another way', 'phone'], report: ['Report it', 'flag'], delete: ['Delete it', 'x'] };
const FORMAT_LABEL = { case: 'Case file', shift: 'Shift', live: 'Live line', spot: 'Spot the fake', lockdown: 'Lockdown', myth: 'Myth buster', rapid: 'Rapid fire', finale: 'Final shift' };

export function renderPlayer(root, { course, episode, world, onExit, onNext, onRetry, user, startAt = 0, practice = false }) {
  // practice: the opening meeting (and anything else that is watched, not scored): no level, no result saved
  const n = course.narrator, segs = episode.segments, cast = course.cast || {};
  const answers = { flags: {}, choices: {}, quiz: {}, game: {}, conf: {}, tries: {} };
  // difficulty rises episode by episode: fewer second tries and more time pressure further into the course
  const LV = levelOf(course, episode), RULE = LEVEL_RULES(LV);
  let idx = Math.max(0, Math.min(segs.length - 1, startAt | 0)), alive = true, timers = RULE.timers || pref('gs-timers', true);
  // Beat the clock: optional speed bonus on triage and sweep rounds. Fun points only, never part of the score.
  const hasClock = segs.some(x => x.t === 'triage' || x.t === 'sweep');
  let btc = hasClock && (RULE.clock || pref('gs-btc', false)), clockBonus = 0;
  // Engagement telemetry: active time per segment counts only while the tab is visible and the person is present.
  const tel = { start: Date.now(), segs: {} };
  let lastInput = Date.now();
  const touch = () => { lastInput = Date.now(); };
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, touch, { passive: true }));
  const meter = setInterval(() => {
    if (!alive) return;
    const seg = tel.segs[idx] ||= { i: idx, activeMs: 0, hiddenMs: 0, ms: 0 };
    seg.ms += 1000;
    if (document.visibilityState !== 'visible') seg.hiddenMs += 1000;
    else if (Date.now() - lastInput < 60000 || isTalking()) seg.activeMs += 1000;
  }, 1000);

  const epNo = course.episodes.indexOf(episode) + 1;
  root.innerHTML = `<div class="player" data-layout="brief" style="--acc:${esc(course.accent)}">
    <header class="hud">
      <button class="icon-btn" id="pExit" aria-label="Leave episode" title="Leave episode">${ICONS.back}</button>
      <div class="mission"><span class="fmt">${practice ? 'Gole HQ · Opening meeting' : `<i class="lvl-chip lv${LV}">Level ${LV} · ${esc(LEVEL_NAMES[LV - 1])}</i> ${esc(FORMAT_LABEL[episode.format] || 'Episode')} · ${epNo}/${course.episodes.length}`}</span><b>${esc(episode.title)}</b></div>
      <div class="pips" id="pDots" aria-hidden="true">${segs.map(() => '<i></i>').join('')}</div>
      <div class="breach" id="pBreach" hidden aria-label="Breach meter"><span>Breach</span><div><i id="pBreachBar"></i></div><b id="pBreachVal">0%</b></div>
      <div class="pts"${practice ? ' hidden' : ''} title="Points so far (confirmed by the server at the end)"><b id="pPts">0</b><span>pts</span></div>
      ${episode.brief ? `<button class="icon-btn" id="pRead" aria-label="Read the field notes" title="Read the field notes">${ICONS.book || '📖'}</button>` : ''}
      ${hasClock ? `<button class="btn small clockbtn" id="pClock" aria-pressed="${btc}" title="Beat the clock: answer triage and sweep rounds fast for bonus points">${ICONS.clock} <span>Beat the clock</span><b id="pClockPts">${btc ? '+0' : 'off'}</b></button>` : ''}
      <button class="icon-btn" id="pTimer" aria-pressed="${!timers}" title="${timers ? 'Turn off timers' : 'Turn on timers'}" aria-label="Timers">${ICONS.clock || '⏱'}</button>
      <button class="icon-btn" id="pMute" aria-pressed="${isMuted()}" aria-label="Mute voices" title="Mute voices">${isMuted() ? ICONS.mute : ICONS.volume}</button>
    </header>
    <div class="howto" id="pHow" hidden aria-live="polite"></div>
    <main class="stage" id="pStage"></main>
    <div class="castbar" id="pCast"></div>
    <footer class="dock">
      <div class="choices" id="pChoices"></div>
      <div class="caption" id="pCap"><b id="pWho"></b><p id="pLine" aria-live="polite" aria-atomic="true"></p><button class="icon-btn sm" id="pReplay" aria-label="Replay line" title="Replay line">${ICONS.replay}</button></div>
      <div class="actions" id="pActions"></div>
    </footer></div>`;
  const $ = id => root.querySelector('#' + id);
  // phones with the 3D room: long panels fold to their heading, so the room stays in view; Read more opens them
  root.addEventListener('click', e => { const b = e.target.closest?.('.fold-open'); if (!b) return; const card = b.closest('article, section'); const open = !card.classList.contains('open'); card.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); b.textContent = open ? 'Show less' : 'Read more'; });
  const P = root.querySelector('.player');
  // The cinema layer (kinetic captions, live numbers, the room screen, the sentinel). Classic captions in Settings turn it off.
  const cine = createCinema({ root: P, world, accent: course.accent, enabled: pref('gs-cine', true), dock: P.querySelector('.dock') });
  P.classList.toggle('cine-on', cine.enabled);
  P.classList.toggle('room3d', Boolean(world));
  // phones: one tap hides the lesson's panels to look at the room and the people in it, another brings them back
  if (world) {
    const peek = document.createElement('button'); peek.className = 'icon-btn peekbtn'; peek.id = 'pPeek'; peek.type = 'button';
    peek.setAttribute('aria-pressed', 'false'); peek.title = 'Look at the room'; peek.setAttribute('aria-label', 'Look at the room');
    peek.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    peek.onclick = () => { const on = !P.classList.contains('peek'); P.classList.toggle('peek', on); peek.setAttribute('aria-pressed', String(on)); peek.title = on ? 'Back to the lesson' : 'Look at the room'; };
    P.querySelector('.hud')?.insertBefore(peek, $('pMute'));
  }
  cine.onReplay(() => $('pReplay').click());
  if (cine.enabled) { world?.cinemaGrade?.(true); setTimeout(() => alive && world?.cinemaGrade?.(true), 1500); }
  const dockEl = P.querySelector('.dock');
  const dockRO = 'ResizeObserver' in window ? new ResizeObserver(() => P.style.setProperty('--dock-h', `${dockEl.offsetHeight}px`)) : null;
  dockRO?.observe(dockEl);
  // the captions float above the dock: the stage keeps clear of them, so no panel or game card ever sits under the words
  { const k = P.querySelector('.kine'); if (k && 'ResizeObserver' in window) { const ro = new ResizeObserver(() => P.style.setProperty('--kine-h', `${Math.ceil(k.offsetHeight)}px`)); ro.observe(k); } }
  // Fetch this episode's recorded lines ahead, in the order they are spoken, so no line waits for the network.
  try {
    const mine = narrationLines(course).filter(l => l.key.startsWith(`${course.id}/${episode.id}/`) || l.key.startsWith(`${course.id}/_/`));
    const pv = who => ((who && who !== 'narrator' && cast[who]) ? cast[who] : course.narrator).voice;
    const ordered = mine.map(l => ({ text: l.text, voice: pv(l.who), seg: +l.key.split('/')[2] || 0 })).sort((a, b) => Math.abs(a.seg - idx) - Math.abs(b.seg - idx) || a.seg - b.seg);
    prefetch(ordered);
  } catch { /* the player still speaks every line as it comes */ }
  // A double click, or a second tap, must not land on the next question that appears under the pointer.
  let shownAt = 0;
  const settle = () => { shownAt = performance.now(); };
  const early = () => performance.now() - shownAt < 320;
  const person = who => (who && who !== 'narrator' && cast[who]) ? cast[who] : n;

  // ---------- cast tiles ----------
  let tiles = [];
  function setCast(list) {
    // list: [{ who, size: 'sm'|'lg' }]; characters standing in the room get a live 3D tile, others a portrait
    $('pCast').innerHTML = list.map(t => { const p = person(t.who); const live = world?.hasCastBody?.(t.who);
      return `<figure class="castcam ${t.size || 'sm'} ${live ? 'live' : ''}" data-who="${esc(t.who)}"><div class="cc-view">${live ? '' : portrait(p)}</div>
        <figcaption><b>${esc(p.name)}</b><span>${esc(p.role)}</span></figcaption><i class="rec" aria-hidden="true"></i></figure>`; }).join('');
    tiles = [...$('pCast').querySelectorAll('.castcam')];
    world?.setCastCams?.(tiles.filter(t => t.classList.contains('live')).map(t => ({ who: t.dataset.who, el: t.querySelector('.cc-view') })));
  }
  let lastT = performance.now();
  const lipLoop = now => {
    if (!alive) return;
    const m = mouth(Math.min(.1, (now - lastT) / 1000)); lastT = now;
    const talking = isTalking();
    for (const t of tiles) {
      const me = talking && (m.speaker || 'narrator') === t.dataset.who;
      t.classList.toggle('talking', me);
      setMouth(t.querySelector('.pface'), me ? m.open : 0);
    }
    cine.mouth(talking && person(m.speaker || 'narrator').name === cine.guideName ? m.open : 0);
    requestAnimationFrame(lipLoop);
  };
  requestAnimationFrame(lipLoop);

  // ---------- captions and voice ----------
  let lastLine = null, introP = null;
  // the "here is what to do" line (and the level line at the start) plays first; the segment's own lines wait for it
  function say(shown, spoken = shown, who = 'narrator') {
    // the generic "here is the round" line says what the explanation just said: skip it then
    if (howJust && STARTS.has(spoken)) { howJust = false; return Promise.resolve(); }
    if (introP) { const my = introP; return my.then(() => (my === introP && alive ? (introP = null, sayNow(shown, spoken, who)) : null)); }
    return sayNow(shown, spoken, who);
  }
  function sayNow(shown, spoken = shown, who = 'narrator') {
    if (!shown) return Promise.resolve();
    const p = person(who);
    $('pWho').textContent = p.name; $('pCap').dataset.who = who;
    $('pLine').innerHTML = rich(shown); $('pCap').classList.add('on');
    lastLine = { spoken, who };
    world?.stageLine?.(who, spoken);  // the 3D scene: a greeting wave, a shrug, the presenter shows the file
    cine.guide(p);
    const cid = cine.line(shown, spoken, p.name);
    return speak(spoken, p.voice, who).then(r => { cine.lineEnd(cid); return r; });
  }
  $('pReplay').onclick = () => { if (!lastLine) return; if (lastLine.scene) return lastLine.scene(); const cid = cine.line(lastLine.spoken, lastLine.spoken, person(lastLine.who).name); speak(lastLine.spoken, person(lastLine.who).voice, lastLine.who, { delay: 0 }).then(() => cine.lineEnd(cid)); };
  function openBrief() {
    const b = episode.brief; if (!b) return;
    const R = t => rich(String(t)).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    const li = a => (a || []).map(x => `<li>${R(x)}</li>`).join('');
    const src = (b.sources || []).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label)}</a> <small>${esc(x.licence || '')}</small>`).join('<br>');
    const d = document.createElement('div'); d.className = 'brief-modal'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
    d.innerHTML = `<div class="brief panel"><button class="icon-btn brief-x" aria-label="Close">${ICONS.back || '×'}</button>
      <span class="fmt">Field notes · ${esc(episode.title)}</span><h2>${esc(b.title)}</h2>
      ${b.body.map(t => `<p>${R(t)}</p>`).join('')}
      <div class="brief-cols"><div><h4>Spot it</h4><ul>${li(b.signs)}</ul></div><div><h4>Do this now</h4><ul>${li(b.doNow)}</ul></div></div>
      ${b.za ? `<p class="brief-za"><b>South Africa</b> ${R(b.za)}</p>` : ''}
      <p class="brief-src"><b>Sources</b><br>${src}</p></div>`;
    const close = () => { d.remove(); removeEventListener('keydown', esc2, true); closeBrief = null; $('pRead')?.focus({ preventScroll: true }); };
    const esc2 = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key === 'Tab') { // keep focus inside the dialog
        const f = [...d.querySelectorAll('button, a[href]')], first = f[0], last = f[f.length - 1];
        if (!d.contains(document.activeElement)) { e.preventDefault(); first?.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    closeBrief?.(); closeBrief = close;
    addEventListener('keydown', esc2, true); d.onclick = e => { if (e.target === d || e.target.closest('.brief-x')) close(); };
    root.appendChild(d); d.querySelector('.brief-x').focus();
  }
  let closeBrief = null;
  if ($('pRead')) $('pRead').onclick = openBrief;
  $('pMute').onclick = () => { const m = !isMuted(); setMuted(m); $('pMute').setAttribute('aria-pressed', m); $('pMute').innerHTML = m ? ICONS.mute : ICONS.volume; };
  const clockAdd = n => { if (n <= 0) return; clockBonus += Math.round(n); const b = $('pClockPts'); if (b) { b.textContent = '+' + clockBonus; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } };
  if ($('pClock')) $('pClock').onclick = () => { btc = !btc; setPref('gs-btc', btc); $('pClock').setAttribute('aria-pressed', btc); $('pClockPts').textContent = btc ? '+' + clockBonus : 'off';
    toast(btc ? 'Beat the clock is on. Fast, correct answers in triage and sweep rounds earn bonus points.' : 'Beat the clock is off.'); };
  $('pTimer').onclick = () => { timers = !timers; setPref('gs-timers', timers); $('pTimer').setAttribute('aria-pressed', !timers); $('pTimer').title = timers ? 'Turn off timers' : 'Turn on timers'; toast(timers ? 'Timers on. They add pressure, never cost points.' : 'Timers off. Nothing about your score changes.'); };
  $('pExit').onclick = () => { alive = false; cleanup(); stop(); onExit(); };
  let keyHandler = null;
  const keys = e => { if (e.key === 'Escape') $('pExit').click(); else if (keyHandler && !e.repeat && !e.metaKey && !e.ctrlKey && !e.target.closest?.('input,textarea,select')) keyHandler(e); };
  addEventListener('keydown', keys);
  const timersRunning = new Set();
  const cleanup = () => { howRO?.disconnect(); world?.cinemaGrade?.(false); cine.destroy(); dockRO?.disconnect(); closeBrief?.(); removeEventListener('keydown', keys); clearInterval(meter); for (const t of timersRunning) clearInterval(t);
    ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => removeEventListener(ev, touch)); world?.setCastCams?.([]); world?.onPropPick?.(null); world?.clearGlow?.(); world?.stopTour?.(); world?.endStage?.(); };

  function actions(list) {
    $('pActions').innerHTML = list.map((a, i) => `<button class="btn ${a.primary ? 'primary' : ''}" data-i="${i}" ${a.disabled ? 'disabled' : ''}>${a.label}</button>`).join('');
    [...$('pActions').children].forEach((b, i) => b.onclick = e => { if (!early()) list[i].go(e); });
    settle(); $('pActions').querySelector('.primary:not(:disabled)')?.focus({ preventScroll: true });
  }
  const next = () => { idx++; idx < segs.length ? show() : finish(); };
  // Continue unlocks after a short minimum on reading steps, so content cannot be skipped blind.
  const cont = (label = 'Continue') => {
    actions([{ label: `${label} ${ICONS.play}`, primary: true, go: next }]);
    const s = segs[idx];
    if (!['say', 'talk', 'learn', 'wrap'].includes(s.t) || window.SHIELD_DEMO_FAST) return;
    const btn = $('pActions').querySelector('.primary'), until = Date.now() + Math.min(expectedMs(s) * .6, 10000), my = idx;
    btn.disabled = true;
    const t = setInterval(() => {
      if (!alive || idx !== my) return clearInterval(t);
      const left = Math.ceil((until - Date.now()) / 1000);
      if (left <= 0) { clearInterval(t); btn.disabled = false; btn.innerHTML = `${label} ${ICONS.play}`; btn.focus({ preventScroll: true }); }
      else btn.textContent = `${label} in ${left}s`;
    }, 250);
  };
  const points = () => { try { $('pPts').textContent = scoreEpisode(episode, answers).score; } catch { /* display only */ } };
  const bump = () => { points(); const el = $('pPts').parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); };
  function dots() { [...$('pDots').children].forEach((d, i) => d.className = i < idx ? 'done' : i === idx ? 'on' : ''); }
  function layout(name) { P.dataset.layout = name; document.body.dataset.layout = name; }
  function verdict(v) { $('pCap').classList.remove('ok', 'bad'); if (v) $('pCap').classList.add(v); if (v === 'ok') cine.react('good', 'Nice!'); else if (v === 'bad') cine.react('bad', 'Eish'); }
  function setBreach(v) {
    $('pBreach').hidden = v === null;
    if (v === null) return;
    $('pBreachBar').style.width = `${v}%`; $('pBreachVal').textContent = `${v}%`;
    $('pBreach').className = `breach ${v >= 70 ? 'hot' : v >= 35 ? 'warm' : ''}`;
    world?.setMeter?.(v);
  }
  const defaultCast = () => setCast([{ who: 'narrator' }]);
  // each kind of round is explained aloud the first time it comes up in a course; after that the task bar shows the steps
  const howKey = `gs-howto:${course.id}`;
  const heardHow = new Set((() => { try { return JSON.parse(localStorage.getItem(howKey) || '[]'); } catch { return []; } })());
  let levelSaid = false, retries = 0, howJust = false;
  const STARTS = new Set(Object.entries(GAME_LINES).filter(([k]) => /Start$/.test(k)).map(([, v]) => v));
  // the task bar floats over the top of the stage: push the stage's content below it, so nothing starts underneath
  const fitHow = () => { const hb = $('pHow'), st = $('pStage'); if (!hb || !st) return;
    // a margin, not padding: the stage's own box starts below the bar, so content scrolled up is clipped there instead of sliding under it
    st.style.marginTop = '';
    // the first free line under the top bar and the task strip, for the live number ring
    { const hud0 = P.querySelector('.hud'), low = !hb.hidden && hb.offsetParent ? hb : hud0; if (low) P.style.setProperty('--top-free', Math.ceil(low.getBoundingClientRect().bottom - P.getBoundingClientRect().top + 10) + 'px'); }
    if (hb.hidden) return;
    // sit just under the header, however many rows the header wraps to (a Beat the clock button makes it taller)
    const hud = P.querySelector('.hud'); if (hud) hb.style.top = Math.ceil(hud.getBoundingClientRect().bottom - P.getBoundingClientRect().top + 6) + 'px';
    const pad = Math.ceil(hb.getBoundingClientRect().bottom - st.getBoundingClientRect().top + 6);
    st.style.marginTop = pad > 0 ? pad + 'px' : ''; P.style.setProperty('--top-free', Math.ceil(hb.getBoundingClientRect().bottom - P.getBoundingClientRect().top + 10) + 'px'); };
  const howRO = window.ResizeObserver ? new ResizeObserver(() => fitHow()) : null;
  queueMicrotask(() => { const hb = $('pHow'); if (hb && howRO) howRO.observe(hb); });
  const howStep = n => $('pHow')?.querySelectorAll('li').forEach((li, k) => { li.classList.toggle('done', k < n); li.classList.toggle('now', k === n); });

  // laptops and landscape tablets: the lesson panel goes on whichever side of the room has nobody on it
  let sideT = 0;
  function placePanel() {
    clearTimeout(sideT); P.classList.remove('panel-left');
    if (!world?.screenTargets || innerWidth < 900 || innerHeight > innerWidth) return;
    let tries = 0;
    const look = () => {
      if (!alive) return;
      if (world.cameraMoving?.() && tries++ < 14) { sideT = setTimeout(look, 350); return; }
      const panel = $('pStage')?.querySelector(':scope > :is(.quiz, .dossier, .debrief, .work:has(> .art))'); if (!panel) return;
      const pr = panel.getBoundingClientRect(), w = pr.width + 60, W = innerWidth, people = world.screenTargets().filter(t => t.kind === 'person' && t.rect);
      // how much of each person's head and body (their top 62%) the panel would hide on that side
      const hit = (a, b) => people.reduce((n, t) => { const r = t.rect, bot = r.top + (r.bottom - r.top) * .62;
        return n + Math.max(0, Math.min(b, r.right) - Math.max(a, r.left)) * Math.max(0, Math.min(pr.bottom, bot) - Math.max(pr.top, r.top)) / Math.max(1, (r.right - r.left) * (bot - r.top)); }, 0);
      P.classList.toggle('panel-left', hit(0, w) < hit(W - w, W));
      // look once more after people have finished walking to their places
      if (!again) { again = true; sideT = setTimeout(look, 2600); }
    };
    let again = false;
    sideT = setTimeout(look, 500);
  }
  function show() {
    if (!alive) return;
    placePanel();
    enterScene();  // the segment's first line waits about a second so the screen is seen first
    const s = segs[idx]; dots();
    $('pStage').innerHTML = ''; $('pChoices').innerHTML = ''; $('pActions').innerHTML = '';
    keyHandler = null; cine.segment(); P.classList.remove('screen-on'); clearTimeout(workT); P.classList.remove('acting');
    if (!(s.focus && WORKY.has(s.t) && world?.working?.() === s.focus)) world?.endStage?.(); world?.resetEffects?.(); world?.onPropPick?.(null); verdict(null); setBreach(null);
    layout(s.layout || LAYOUT_FOR[s.t] || 'stage');
    introP = null;
    const how = howFor(course, s.t), hb = $('pHow');
    if (how) {
      hb.hidden = false;
      hb.innerHTML = `<b>${ICONS.play} Your task</b><ol>${how.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
    } else hb.hidden = true;
    P.classList.toggle('has-how', Boolean(how));
    fitHow();
    let chain = null; const my = idx;
    if (idx === 0 && !levelSaid && !practice) { levelSaid = true; chain = sayNow(course.phrases?.level?.[course.episodes.indexOf(episode)] || LEVEL_LINES[`level${LV}`]); }
    howJust = false;
    if (how && !practice && !heardHow.has(s.t)) { heardHow.add(s.t); howJust = true; try { localStorage.setItem(howKey, JSON.stringify([...heardHow])); } catch { /* private mode */ } chain = chain ? chain.then(() => (alive && idx === my ? sayNow(how.say) : null)) : sayNow(how.say); }
    introP = chain;
    const fn = MECH[s.t]; if (fn) fn(s, idx); else if (GAME_UI[s.t]) GAME_UI[s.t](s, kit(idx)); else next();
  }
  // Before a hands-on round the narrator does the room's job in 3D (sits at the laptop and types, works the server rack,
  // takes the phone), then the camera goes into the screen and the round opens. A tap skips straight to the round.
  let workT = 0;
  function enterWork(focus, dist = 3) {
    const ms = !practice && focus && world?.workAt ? world.workAt(focus) : 0;
    if (!ms) { world?.focusCenter?.(focus, dist); return; }
    const my = idx;
    P.classList.add('acting');
    const done = () => { clearTimeout(workT); P.removeEventListener('pointerdown', skip, true); if (!alive || idx !== my || !P.classList.contains('acting')) return; P.classList.remove('acting'); world?.focusCenter?.(focus, Math.min(dist, innerWidth < 700 ? 2.2 : 2.6)); };
    const skip = e => { if (e.target.closest?.('.hud')) return; done(); };
    P.addEventListener('pointerdown', skip, true);
    workT = setTimeout(done, ms);
  }
  // The toolkit the tool simulations in games.js draw with (they record raw actions in answers.game like the rest).
  function kit(i) {
    return { stage: $('pStage'), say, actions, cont, next, bump, points, verdict, settle, early, defaultCast, world, enterWork,
      retry: RULE.retry, level: LV,
      screen: spec => { const on = () => P.classList.add('screen-on'); if (cine.screen({ ...spec, onShown: on })) on(); },
      keys: f => { keyHandler = f; }, answer: v => (answers.game[i] = v), live: () => alive && idx === i };
  }

  // ---------- artefacts: realistic chrome per channel ----------
  function artefact(kind, { title = '', meta = '', from = '', body = '' } = {}) {
    const ch = channel(kind, `${from} ${title} ${meta}`.trim()), k = ch.k;
    const head = {
      mail: `<div class="chrome mail"><span class="dots3"><i></i><i></i><i></i></span><b>Outlook</b><span class="grow"></span><span>${rich(meta)}</span></div><div class="mailhead"><h3>${rich(title)}</h3>${from ? `<p>${rich(from)}</p>` : ''}</div>`,
      sms: `<div class="chrome phone"><span>${rich(meta || '09:41')}</span><span class="grow"></span><span>5G ▮▮▮</span></div><div class="threadhead"><b>${rich(title)}</b></div>`,
      chat: ch.label === 'WhatsApp' ? `<div class="chrome wa"><b>${rich(title)}</b><span class="grow"></span><span>${rich(meta)}</span></div>` : null,
      teams: `<div class="chrome teams"><span class="k">Teams</span><b>${rich(title)}</b><span class="grow"></span><span>${rich(meta)}</span></div>`,
      web: `<div class="chrome web"><span class="dots3"><i></i><i></i><i></i></span><span class="url">${rich(title)}</span></div>`,
      call: `<div class="chrome callh"><b>${rich(title)}</b><span>${rich(meta)}</span></div>`,
      qr: `<div class="chrome qr"><b>${rich(title)}</b><span>${rich(meta)}</span></div>`
    }[k] || `<div class="chrome plain"><span class="k">${esc(ch.label)}</span><b>${rich(title)}</b><span class="grow"></span><span>${rich(meta)}</span></div>`;
    return `<section class="art art-${k}" aria-label="${esc(ch.label)}">${head}<div class="art-body">${body}</div></section>`;
  }
  function taggable(items, j0 = '') {
    return items.map((it, j) => `<button class="it" data-j="${j}" data-side="${j0}">${it.label ? `<span class="lab">${esc(it.label)}</span>` : ''}<span class="tx">${rich(it.text)}</span></button>`).join('');
  }
  function reveal(btn, it, tagged) {
    btn.classList.add(it.flag ? 'flag' : 'fine');
    // a tap on something harmless is a false alarm and costs points, so say so (GAME_SCORING.falseAlarm)
    const cost = !it.flag && tagged ? ` <span class="cost">No red flag here (${String(GAME_SCORING.falseAlarm).replace('-', '−')} points).</span>` : '';
    btn.insertAdjacentHTML('beforeend', `<em>${it.flag ? 'Red flag.' : 'Looks normal.'}${cost}${it.why ? ' ' + rich(it.why) : ''}</em>`);
    if (tagged) bump();
  }
  function showMissed(scope, items, tagged) {
    scope.querySelectorAll('.it').forEach(b => { const j = +b.dataset.j, it = items[j]; b.disabled = true;
      if (it.flag && !tagged.has(j)) { b.classList.add('missed'); b.insertAdjacentHTML('beforeend', `<em>Missed red flag. ${rich(it.why || '')}</em>`); } });
  }
  // Three choices labelled A, B, C, shuffled; keyboard letters work.
  function choicePanel(choices, onPick, { target = $('pChoices'), labels = 'ABC' } = {}) {
    const order = shuffle(choices.map((c, k) => ({ c, k })));
    target.innerHTML = order.map((o, i) => `<button class="choice" data-k="${o.k}" aria-keyshortcuts="${labels[i]}"><span class="key">${labels[i]}</span><span>${rich(o.c.text)}</span><span class="tag"></span></button>`).join('');
    keyHandler = e => { const i = labels.toLowerCase().indexOf(e.key.toLowerCase()); const b = target.querySelectorAll('.choice')[i]; if (i >= 0 && b && !b.disabled) b.click(); };
    target.querySelectorAll('.choice').forEach(b => b.onclick = () => {
      if (early() || b.disabled) return;
      keyHandler = null; target.querySelectorAll('.choice').forEach(x => { x.disabled = true; });  // one pick only; a retry re-arms the rest
      onPick(+b.dataset.k, b);
    });
    settle(); target.firstElementChild?.focus({ preventScroll: true });
  }
  function markChoices(target, choices, k) {
    target.querySelectorAll('.choice').forEach(b => { b.disabled = true; const c = choices[+b.dataset.k]; const tag = b.querySelector('.tag');
      if (c.ok) { b.classList.add('right'); tag.textContent = 'Safe choice'; } else if (+b.dataset.k === k) { b.classList.add('wrong'); tag.textContent = 'Risky choice'; } });
  }
  // After a wrong first pick: keep the picked option struck out, re-enable the rest, and bring the keyboard shortcuts back.
  function rearm(box, except) {
    box.querySelectorAll('.choice').forEach(x => { if (x !== except) x.disabled = false; });
    keyHandler = e => { const b = [...box.querySelectorAll('.choice')].find(x => x.querySelector('.key')?.textContent.toLowerCase() === e.key.toLowerCase()); if (b && !b.disabled) b.click(); };
  }
  function confidence(i, then) {
    $('pChoices').insertAdjacentHTML('beforeend', `<div class="conf" role="group" aria-label="How sure are you?"><span>How sure are you?</span>
      ${['Not sure', 'Fairly sure', 'Certain'].map((l, c) => `<button class="btn sm" data-c="${c + 1}">${l}</button>`).join('')}</div>`);
    const box = $('pChoices').querySelector('.conf');
    box.querySelectorAll('button').forEach(b => b.onclick = () => { answers.conf[i] = +b.dataset.c; box.remove(); then(); });
    box.querySelector('button').focus({ preventScroll: true });
  }

  // ---------- mechanics ----------
  const MECH = {
    // Brief: a short dossier card while the narrator speaks in the room.
    say(s) {
      if (s.who && s.who !== 'narrator') { layout('cinema'); setCast([{ who: s.who, size: 'lg' }, { who: 'narrator' }]); world?.npcGesture?.(s.who, 'Wave'); }
      else {
        setCast([]);
        // the episode opens like a meeting: a colleague walks in from the door and the team gathers round the lead
        const team = idx === 0 ? Object.keys(cast).filter(w => world?.hasCastBody?.(w)).slice(0, 3) : [];
        const meet = (tries = 0) => { const my = idx; if (!alive || idx !== my) return;
          const ok = world.stage({ type: 'talk', kind: 'walk-in meeting', whos: ['narrator', ...team], frame: true, side: 'right' });
          if (!ok && tries < 4) setTimeout(() => { if (alive && idx === my) meet(tries + 1); }, 900); };  // the room may still be arriving
        if (team.length && world?.stage) meet();
        else { world?.focusNarrator?.('right'); if (idx === 0) world?.gesture?.('Wave'); }
      }
      if (idx === 0) $('pStage').innerHTML = `<article class="dossier panel"><div class="k">${esc(FORMAT_LABEL[episode.format] || 'Briefing')}</div><h2>${esc(episode.title)}</h2>
        <p class="lead">${esc(episode.summary)}</p>${episode.behaviour ? `<p class="habit">${ICONS.check}<span>${esc(episode.behaviour)}</span></p>` : ''}
        <p class="dim">${esc(course.env.name)} · ${episode.minutes ? `${episode.minutes} min` : `${segs.length} steps`}</p><button type="button" class="linkbtn fold-open" aria-expanded="false">Read more</button></article>`;
      say(s.text, s.text, s.who || 'narrator'); cont();
    },
    learn(s) {
      setCast([]); world?.focusNarrator?.('right');
      $('pStage').innerHTML = `<article class="dossier panel"><div class="k">Debrief</div><h2>${rich(s.title)}</h2><p>${rich(s.body)}</p>
        <ul class="points">${(s.points || []).map((p, i) => `<li style="animation-delay:${i * 140}ms"><i>${i + 1}</i><span>${rich(p)}</span></li>`).join('')}</ul><button type="button" class="linkbtn fold-open" aria-expanded="false">Read more</button></article>`;
      { const on = () => P.classList.add('screen-on'); if (cine.screen({ kicker: `${course.env?.name || 'Debrief'} · Debrief`, title: s.title, items: s.points?.length ? s.points : [s.body], prefer: s.focus, onShown: on })) on(); }
      say(s.say || s.body); cont();
    },
    wrap(s) {
      setCast([]); world?.focusNarrator?.('right');
      $('pStage').innerHTML = `<article class="dossier panel"><div class="k">Habit to keep</div><h2>${esc(episode.behaviour || 'Remember this')}</h2>
        <ul class="points">${(s.points || []).map((p, k) => `<li style="animation-delay:${k * 140}ms"><i>${ICONS.check}</i><span>${rich(p)}</span></li>`).join('')}</ul><button type="button" class="linkbtn fold-open" aria-expanded="false">Read more</button></article>`;
      // upright phones: the card already carries the habit, so the camera stays on the guide above it instead of the room's screen
      if (innerWidth < 700 && innerHeight > innerWidth) world?.focusNarrator?.('right', true); else { const on = () => P.classList.add('screen-on'); if (cine.screen({ kicker: `${course.env?.name || 'Gole'} · Habit to keep`, title: episode.behaviour || 'Remember this', items: s.points || [], onShown: on })) on(); }
      say(s.say || phrase(course, 'endEpisode', epNo - 1)); cont('See my result');
    },
    // Cinema: dialogue plays as subtitles with the speakers' live tiles; the transcript builds on screen.
    talk(s) {
      const whos = [...new Set(s.lines.map(l => l.who))].filter(w => w !== 'narrator');
      setCast([...whos.map(w => ({ who: w, size: whos.length > 2 ? 'sm' : 'lg' })), { who: 'narrator' }]);
      const inRoom = whos.find(w => world?.hasCastBody?.(w));
      if (s.focus) world?.focusCenter?.(s.focus, 3.4); else world?.focusNarrator?.('right');
      // the people in the conversation act it out in the room (acting.js); the camera frames them unless a prop has focus
      if (world?.stage) world.stage({ type: 'talk', kind: s.kind, whos: s.lines.map(l => l.who), focus: s.focus, frame: !s.focus, side: 'right', board: s.board });
      else if (inRoom) world?.npcGesture?.(inRoom, 'Wave');
      $('pStage').innerHTML = `<article class="scene-card${s.board ? ' meeting' : ''}"><div class="k">${esc(s.kind || 'Scene')}</div><h2>${rich(s.title || 'Listen in')}</h2>${s.meta ? `<p class="dim">${rich(s.meta)}</p>` : ''}
        <button type="button" class="linkbtn tr-open" id="pTrOpen" aria-expanded="false">Read the conversation</button>
        <ol class="transcript">${s.lines.map((l, i) => `<li data-i="${i}" class="${l.who === 'narrator' ? 'nar' : ''}"><b>${esc(person(l.who).name)}</b><p>${rich(l.text)}</p></li>`).join('')}</ol>
        ${s.lines.length > 2 ? '<button type="button" class="linkbtn tr-all" id="pTrAll">Show every line now</button>' : ''}</article>`;
      const my = idx, items = [...$('pStage').querySelectorAll('.transcript li')];
      let run = 0;
      // fast readers can open the whole transcript at once instead of waiting for each line to be spoken
      // phones: the conversation is heard and captioned over the room; the written transcript opens on request
      $('pTrOpen')?.addEventListener('click', e => { const card = e.currentTarget.closest('.scene-card'), open = !card.classList.contains('open'); card.classList.toggle('open', open); e.currentTarget.setAttribute('aria-expanded', String(open)); e.currentTarget.textContent = open ? 'Hide the conversation' : 'Read the conversation'; });
      $('pTrAll')?.addEventListener('click', e => { run++; stop(); items.forEach(li => { li.classList.add('shown'); li.classList.remove('now'); }); e.currentTarget.remove(); });
      const play = async () => {
        const r = ++run; items.forEach(li => li.classList.remove('shown', 'now'));
        for (const [i, l] of s.lines.entries()) {
          if (!alive || idx !== my || r !== run) return;
          items[i].classList.add('shown', 'now'); if (items[i].offsetParent) items[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          // a meeting: whoever speaks puts their point up on the room's screen as they walk up to it
          if (l.board) cine.screen({ kicker: s.kind || 'Meeting', title: l.board.title, items: l.board.items || [], glide: false });
          // "let me show you": they walk over to it together; on the scene's first line they are already there, so the shot is never empty
          if (l.show) world?.stageShow?.(l.who, l.show, i === 0);
          if (s.board) world?.stageCue?.(l.who, l.board);  // in a meeting only the person with a slide walks up to the screen  // "let me show you": they walk over to it together
          await say(l.text, l.text, l.who); lastLine = { scene: play };
          if (r !== run) return; items[i].classList.remove('now');
          await new Promise(res => setTimeout(res, 250));
        }
      };
      lastLine = { scene: play }; play(); cont();
    },
    // Stage: one artefact, tag what looks wrong, then decide.
    sim(s, i) {
      defaultCast(); enterWork(s.focus);
      const tagged = new Set(), total = s.items.filter(x => x.flag).length;
      $('pStage').innerHTML = `<div class="work">${artefact(s.kind, { title: s.title, meta: s.meta, body: `<div class="items">${taggable(s.items)}</div>` })}
        <p class="hint">Tap anything that looks wrong. <span id="pCount"></span></p></div>`;
      const count = () => { $('pCount').textContent = `${[...tagged].filter(j => s.items[j].flag).length} of ${total} red flags found.`; };
      count();
      $('pStage').querySelectorAll('.it').forEach(b => b.onclick = () => { const j = +b.dataset.j; if (tagged.has(j) || b.disabled) return; tagged.add(j); answers.flags[i] = [...tagged]; reveal(b, s.items[j], true); count(); });
      say(s.say || phrase(course, 'inspect'));
      actions([{ label: 'I’ve seen enough, decide', primary: true, go: decide }]);
      function decide() {
        answers.flags[i] = [...tagged]; showMissed($('pStage'), s.items, tagged); $('pActions').innerHTML = '';
        $('pStage').classList.add('compact');
        say(s.ask || simAsk(course, epNo - 1, i));
        choicePanel(s.choices, k => {
          answers.choices[i] = k; const c = s.choices[k]; $('pChoices').querySelector('.why.retry')?.remove();
          if (!c.ok && !answers.tries[i] && RULE.retry) {
            answers.tries[i] = 2; const b = $('pChoices').querySelectorAll('.choice')[[...$('pChoices').querySelectorAll('.choice')].findIndex(x => +x.dataset.k === k)];
            b.classList.add('wrong'); b.querySelector('.tag').textContent = 'Risky choice'; world?.effect?.('breach'); verdict('bad');
            $('pChoices').insertAdjacentHTML('beforeend', `<div class="why retry"><b>That would not go well.</b> ${rich(c.outcome)} <span class="dim">You have one more try, for half the points.</span></div>`);
            say(`Breach. ${c.outcome}`, c.outcome); rearm($('pChoices'), b); return;
          }
          markChoices($('pChoices'), s.choices, k); bump();
          world?.effect?.(c.ok ? 'shield' : 'breach'); verdict(c.ok ? 'ok' : 'bad');
          const go = () => { say(`${c.ok ? 'Safe. ' : 'Breach. '}${c.outcome}`, c.outcome); cont(); };
          if (s.conf && answers.tries[i] !== 2) confidence(i, go); else go();
        });
      }
    },
    quiz(s, i) {
      // upright screens: the question card sits low, so the guide stands in the top half of the shot, head and all
      defaultCast(); world?.focusNarrator?.('left', innerHeight > innerWidth);
      $('pStage').innerHTML = `<section class="quiz panel"><div class="k">${s.recall ? 'Callback' : 'Pop quiz'}</div><h2>${rich(s.q)}</h2>
        <div class="opts" id="pOpts"></div><div id="pWhy"></div></section>`;
      say(s.q);
      const opts = $('pOpts');
      // Shown in a random order: the answer key was nearly always B or C. data-k keeps the authored index for scoring.
      const qorder = shuffle(s.options.map((_, k) => k));
      opts.innerHTML = qorder.map((k, pos) => `<button class="choice" data-k="${k}"><span class="key">${'ABCD'[pos]}</span><span>${rich(s.options[k])}</span><span class="tag"></span></button>`).join('');
      keyHandler = e => { const k = 'abcd'.indexOf(e.key.toLowerCase()); const b = opts.querySelectorAll('.choice')[k]; if (k >= 0 && b && !b.disabled) b.click(); };
      let attempt = 1; settle();
      opts.querySelectorAll('.choice').forEach(b => b.onclick = () => {
        if (early() || b.disabled) return;
        keyHandler = null; const k = +b.dataset.k; answers.quiz[i] = k; if (attempt === 2) answers.tries[i] = 2;
        opts.querySelectorAll('.choice').forEach(x => { x.disabled = true; x.classList.toggle('picked', x === b); });
        const go = () => {
          const ok = k === s.answer;
          if (!ok && attempt === 1 && RULE.retry) {
            attempt = 2; b.classList.remove('picked'); b.classList.add('wrong'); b.querySelector('.tag').textContent = 'Not this one';
            const again = phrase(course, 'tryAgain', retries++);
            $('pWhy').innerHTML = `<div class="why retry">${esc(again)} <span class="dim">A right answer now earns half the points.</span></div>`;
            say(again); verdict('bad'); rearm(opts, b); return;
          }
          bump(); verdict(null);
          opts.querySelectorAll('.choice').forEach(x => { if (+x.dataset.k === s.answer) x.classList.add('right'); else if (+x.dataset.k === k) x.classList.add('wrong'); });
          $('pWhy').innerHTML = `<div class="why"><b>${ok ? 'Correct.' : 'Not quite.'}</b> ${rich(s.why)}</div>`;
          say((ok ? 'Correct. ' : 'Not quite. ') + s.why, s.why); cont();
        };
        if (s.conf === false || attempt === 2) go(); else confidence(i, go);
      });
    },

    // Sweep: the room is the level. Glowing props hold evidence; open them all, then decide.
    sweep(s, i) {
      defaultCast(); world?.roomWide?.();
      const a = answers.game[i] = { opened: [], flags: {} }, sweepT0 = Date.now(), budget = s.spots.length * 25;
      world?.glowProps?.(s.spots.map(x => x.prop));
      const sweepBonus = ok => { if (!btc || !ok) return; const left = budget - (Date.now() - sweepT0) / 1000; if (left > 0) { clockAdd(20 + left / 2); toast(`Beat the clock: plus ${Math.round(20 + left / 2)}`); } };
      const open = n => {
        const sp = s.spots[n]; if (!sp) return;
        if (!a.opened.includes(n)) a.opened.push(n);
        world?.focusCenter?.(sp.prop, 2.2); world?.markProp?.(sp.prop, 'done');
        const tagged = new Set(a.flags[n] || []);
        $('pStage').innerHTML = `<div class="work">${artefact(sp.kind, { title: sp.title, meta: sp.meta, body: `<div class="items">${taggable(sp.items)}</div>` })}
          <p class="hint">${esc(s.phr?.hint || 'Tap anything that looks wrong, then go back to the room.')}</p></div>`;
        $('pStage').querySelectorAll('.it').forEach(b => { const j = +b.dataset.j; if (tagged.has(j)) reveal(b, sp.items[j]);
          b.onclick = () => { if (tagged.has(j)) return; tagged.add(j); a.flags[n] = [...tagged]; reveal(b, sp.items[j], true); }; });
        if (sp.say) say(sp.say);
        actions([{ label: `${ICONS.back} Back to the room`, go: overview }, ...(a.opened.length === s.spots.length ? [{ label: `${s.choices ? 'Decide' : 'Done'} ${ICONS.play}`, primary: true, go: finishSweep }] : [])]);
      };
      const overview = () => {
        $('pStage').innerHTML = `<div class="sweep-tray panel compact"><div class="k">Investigate the room</div><h2>${rich(s.title)}</h2>
          <p class="dim">${world && !document.body.classList.contains('no3d') ? 'Tap a glowing object, or pick it here.' : 'Pick each item to inspect it.'} ${a.opened.length} of ${s.spots.length} checked.</p>
          <div class="spots">${s.spots.map((sp, k) => `<button class="spot ${a.opened.includes(k) ? 'done' : ''}" data-k="${k}"><span class="key">${k + 1}</span><span>${esc(sp.label)}</span>${a.opened.includes(k) ? ICONS.check : ''}</button>`).join('')}</div></div>`;
        $('pStage').querySelectorAll('.spot').forEach(b => b.onclick = () => open(+b.dataset.k));
        // round 9: the camera fits every glowing object into the part of the screen the panel leaves free
        requestAnimationFrame(() => requestAnimationFrame(() => { if (alive) frameSweep(); }));
        keyHandler = e => { const k = +e.key - 1; if (k >= 0 && k < s.spots.length) open(k); };
        actions(a.opened.length === s.spots.length ? [{ label: `${s.choices ? 'Decide' : 'Done'} ${ICONS.play}`, primary: true, go: finishSweep }] : []);
      };
      const frameSweep = () => {
        const ids = s.spots.map(x => x.prop), tray = $('pStage').querySelector('.sweep-tray.compact');
        if (!world?.framePropsInto || !tray) { world?.roomWide?.(); return; }
        const W = innerWidth, H = innerHeight, t = tray.getBoundingClientRect(), side = t.width < W * .6;
        let y0 = 8, y1 = H - 8, x0 = side ? t.right + 14 : 12, x1 = W - 12;
        // everything drawn over the room: the top bar, the task strip, the caption, the guide's portrait, the buttons
        for (const el of document.querySelectorAll('.player .hud, #pHow:not([hidden]), #pCap, #pCast > *, #pActions > *, .kine:not([hidden]), .guide')) {
          const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || el.contains(tray)) continue;
          if (r.bottom < H * .35) y0 = Math.max(y0, r.bottom + 10); else if (r.top > H * .5 && r.right > x0 && r.left < x1) y1 = Math.min(y1, r.top - 10);
        }
        if (!side) y1 = Math.min(y1, t.top - 10);
        world.framePropsInto(ids, { x0, y0, x1, y1 });
      };
      world?.onPropPick?.(id => { const k = s.spots.findIndex(x => x.prop === id); if (k >= 0) open(k); });
      say(s.say || 'Look around. Open everything before you decide.');
      overview();
      function finishSweep() {
        world?.onPropPick?.(null); world?.clearGlow?.(); keyHandler = null;
        if (!s.choices) { sweepBonus(true); return next(); }
        world?.roomWide?.(); layout('stage');
        $('pStage').innerHTML = `<div class="sweep-tray panel"><div class="k">Decision</div><h2>${rich(s.ask)}</h2></div>`;
        $('pActions').innerHTML = '';
        say(s.ask);
        choicePanel(s.choices, k => { a.choice = k; const c = s.choices[k]; markChoices($('pChoices'), s.choices, k); bump(); sweepBonus(c.ok);
          world?.effect?.(c.ok ? 'shield' : 'breach'); verdict(c.ok ? 'ok' : 'bad'); say(`${c.ok ? 'Safe. ' : 'Breach. '}${c.outcome}`, c.outcome); cont(); });
      }
    },

    // Lane: a queue of messages; sort each one. Feedback comes at the end of the round.
    triage(s, i) {
      defaultCast(); enterWork(s.focus, 3);
      const acts = s.actions || ['trust', 'verify', 'report'];
      const order = shuffle(s.cards.map((c, k) => k)), picks = (answers.game[i] = { picks: {} }).picks;
      let pos = 0, timer = null, cardT0 = Date.now(), hint = '';
      const LIM = Math.round((s.timer || 8) * RULE.timerScale);
      const draw = () => {
        cardT0 = Date.now();
        if (timer) { clearInterval(timer); timersRunning.delete(timer); timer = null; }
        if (pos >= order.length) return review();
        const k = order[pos], c = s.cards[k];
        // round 8: no queue list beside the card (it read as clutter); a one line hint on the last choice instead
        $('pStage').innerHTML = `<div class="lane lane-solo">
          <div class="current">${hint ? `<p class="lane-hint ${hint[0]}" role="status">${esc(hint[1])}</p>` : ''}${artefact(c.kind, { title: c.subject || c.from || channel(c.kind).label, meta: c.subject ? c.from : '', body: `<div class="msg">${rich(c.text)}</div>` })}
            ${(timers && s.timer) || btc ? `<div class="tbar ${btc ? 'btc' : ''}"><i id="pTbar"></i></div>` : ''}<p class="dim">${pos + 1} of ${order.length}${btc ? ` · answer in ${LIM} seconds for a bonus` : ''}</p></div>
          <div class="acts">${acts.map((a, n) => `<button class="act act-${a}" data-a="${a}"><span class="key">${n + 1}</span>${esc(ACTION[a][0])}</button>`).join('')}</div></div>`;
        $('pStage').querySelectorAll('.act').forEach(b => b.onclick = () => pick(b.dataset.a));
        keyHandler = e => { const a = acts[+e.key - 1]; if (a) pick(a); }; settle();
        $('pStage').querySelector('.act')?.focus({ preventScroll: true });
        if ((timers && s.timer) || btc) {
          const t0 = Date.now(), bar = $('pTbar');
          timer = setInterval(() => { const f = Math.min(1, (Date.now() - t0) / (LIM * 1000)); if (bar) { bar.style.width = `${(1 - f) * 100}%`; bar.classList.toggle('late', f > .7); } }, 100);
          timersRunning.add(timer);
        }
      };
      const HINT_OK = ['Good call.', 'Right move.', 'That is the one.', 'Spot on.'];
      const pick = a => { if (early() || pos >= order.length) return; const k = order[pos], c = s.cards[k], el = (Date.now() - cardT0) / 1000; picks[k] = a; if (btc && a === c.answer && el < LIM) clockAdd(5 + (LIM - el) * 2);
        hint = a === c.answer ? ['ok', HINT_OK[pos % HINT_OK.length]] : triageSafe(c, a) ? ['alt', (s.phr?.alt || 'Safe, but {move} was the better move.').replace('{move}', ACTION[c.answer][0].toLowerCase())] : ['bad', s.phr?.bad || 'Not the safe choice. The review at the end shows why.'];
        pos++; points(); draw(); };
      const review = () => {
        keyHandler = null;
        // Check another way and report it are both safe: the other one is a half miss, never a breach.
        const safeAlt = (c, k) => picks[k] !== c.answer && acts.includes(picks[k]) && triageSafe(c, picks[k]);
        const misses = s.cards.map((c, k) => ({ c, k })).filter(({ c, k }) => picks[k] !== c.answer);
        const got = s.cards.length - misses.length; bump();
        world?.effect?.(misses.some(m => m.c.critical && !safeAlt(m.c, m.k)) ? 'breach' : 'shield');
        $('pStage').innerHTML = `<section class="review panel"><div class="k">Round review</div><h2>${got} of ${s.cards.length} sorted correctly</h2>
          ${misses.length ? `<ul class="misses">${misses.map(({ c, k }) => `<li class="${safeAlt(c, k) ? 'alt' : c.critical ? 'crit' : ''}">${badge(c)}
            <div><p>${rich(c.text)}</p><p class="dim">You chose <b>${esc(ACTION[picks[k]]?.[0] || 'nothing')}</b>. Best: <b>${esc(ACTION[c.answer][0])}</b>.${safeAlt(c, k) ? ' Yours was also safe, for half the points.' : ''} ${rich(c.why)}</p></div></li>`).join('')}</ul>`
            : `<p class="good">${esc(s.phr?.good || 'Clean sweep. Every message handled the right way.')}</p>`}</section>`;
        say(misses.length ? (s.phr?.review || GAME_LINES.triageReview) : (s.phr?.good || GAME_LINES.barkGood));
        cont();
      };
      say(s.say || GAME_LINES.triageStart);
      draw();
    },

    // Split: two versions side by side. Pick the genuine one, then prove what gives the fake away.
    spotfake(s, i) {
      defaultCast(); enterWork(s.focus, 3);
      const a = answers.game[i] = { pick: null, tags: { left: [], right: [] } };
      const side = (name, d) => artefact(s.kind, { title: d.title || s.title, meta: d.meta, body: `<div class="items">${taggable(d.items, name)}</div>` });
      $('pStage').innerHTML = `<div class="split-wrap"><h2 class="split-ask">${rich(s.ask || GAME_LINES.spotStart)}</h2><div class="split"><div class="half" data-side="left">${side('left', s.left)}<button class="btn pickbtn" data-p="left">This one is genuine</button></div>
        <div class="half" data-side="right">${side('right', s.right)}<button class="btn pickbtn" data-p="right">This one is genuine</button></div></div></div>`;
      $('pStage').querySelectorAll('.it').forEach(b => b.disabled = true);
      say(s.say || s.ask || 'One of these is genuine. Which one?');
      $('pStage').querySelectorAll('.pickbtn').forEach(b => b.onclick = () => {
        if (a.pick) return;
        a.pick = b.dataset.p; const real = s.left.real ? 'left' : 'right', ok = a.pick === real; bump();
        $('pStage').querySelectorAll('.pickbtn').forEach(x => x.remove());
        $('pStage').querySelector('.split-ask')?.insertAdjacentHTML('afterend', `<p class="tap-hint">${esc(s.phr?.prove || 'Now tap the parts of the fake message that gave it away, then press Done.')}</p>`);
        $('pStage').querySelector(`.half[data-side="${real}"]`).classList.add('real');
        $('pStage').querySelector(`.half[data-side="${real === 'left' ? 'right' : 'left'}"]`).classList.add('fake');
        verdict(ok ? 'ok' : 'bad'); world?.effect?.(ok ? 'shield' : 'breach');
        say(`${ok ? 'Right.' : 'Not that one.'} ${s.phr?.prove || GAME_LINES.spotProve}`, s.phr?.prove || GAME_LINES.spotProve); howStep(2);
        settle();
        $('pStage').querySelectorAll('.it').forEach(btn => { btn.disabled = false; btn.onclick = () => {
          if (early() || btn.disabled) return;
          const sd = btn.dataset.side, j = +btn.dataset.j, list = a.tags[sd]; if (list.includes(j)) return; list.push(j);
          reveal(btn, s[sd].items[j], true); }; });
        actions([{ label: `Done ${ICONS.play}`, primary: true, go: () => {
          for (const sd of ['left', 'right']) { const tg = new Set(a.tags[sd]); $('pStage').querySelectorAll(`.half[data-side="${sd}"] .it`).forEach(btn => { const it = s[sd].items[+btn.dataset.j]; btn.disabled = true;
            if (it.flag && !tg.has(+btn.dataset.j)) { btn.classList.add('missed'); btn.insertAdjacentHTML('beforeend', `<em>Missed. ${rich(it.why || '')}</em>`); } }); }
          bump(); cont(); } }]);
      });
    },

    // Cinema: a live call. The caller speaks; you pick your reply. Silence (timer) lets them push harder.
    call(s, i) {
      setCast([{ who: s.caller, size: 'lg' }, { who: 'narrator' }]);
      if (s.focus) world?.focusCenter?.(s.focus, 3); else world?.focusNarrator?.('left');
      const a = answers.game[i] = { path: [] }; let id = s.start, timer = null;
      world?.stage?.({ type: 'call', kind: s.kind, whos: [s.caller, ...Object.values(s.nodes || {}).map(nd => nd.who).filter(Boolean)], focus: s.focus, frame: false });
      const caller = person(s.caller);
      // "Kevin" from IT -> Kevin; "Pieter Botha, COO" -> Pieter; Ms Naidoo -> Ms Naidoo
      const waitName = (() => { const nm = String(caller.short || caller.name || 'They').replace(/["“”]/g, '').replace(/,.*$/, '').replace(/\s+from\b.*$/, '').trim(); const w = nm.split(/\s+/); return /^(mr|mrs|ms|dr|prof)\.?$/i.test(w[0]) && w[1] ? `${w[0]} ${w[1]}` : w[0] || 'They'; })();
      $('pStage').innerHTML = `<article class="scene-card callcard"><div class="k">${esc(s.kind || 'Live call')}</div><h2>${rich(s.title)}</h2>${s.meta ? `<p class="dim">${rich(s.meta)}</p>` : ''}
        <div class="wave" aria-hidden="true">${'<i></i>'.repeat(24)}</div><ol class="transcript" id="pTx"></ol></article>`;
      const tx = $('pTx');
      const step = async () => {
        if (!alive) return;
        if (timer) { clearInterval(timer); timersRunning.delete(timer); timer = null; }
        if (s.endings[id]) return ending(s.endings[id], id);
        const node = s.nodes[id], who = node.who || s.caller;
        tx.insertAdjacentHTML('beforeend', `<li class="shown"><b>${esc(person(who).name)}</b><p>${rich(node.line)}</p></li>`); tx.lastElementChild.scrollIntoView({ block: 'nearest' });
        $('pChoices').innerHTML = '';
        await say(node.line, node.line, who);
        if (!alive) return;
        const here = id;
        // Replies in a random order (the safe one was usually B); data-k keeps the authored index for the path and scoring.
        $('pChoices').innerHTML = (timers && s.timer && node.onTimeout ? `<div class="rtimer"><i id="pRt"></i><span>${esc(waitName)} is waiting</span></div>` : '') +
          shuffle(node.replies.map((_, k) => k)).map((k, p) => `<button class="choice reply" data-k="${k}"><span class="key">${'ABC'[p]}</span><span>${rich(node.replies[k].text)}</span></button>`).join('');
        keyHandler = e => { const k = 'abc'.indexOf(e.key.toLowerCase()); const b = $('pChoices').querySelectorAll('.reply')[k]; if (k >= 0 && b) b.click(); };
        $('pChoices').querySelectorAll('.reply').forEach(b => b.onclick = () => { if (!early()) go(+b.dataset.k); });
        settle(); $('pChoices').querySelector('.reply')?.focus({ preventScroll: true });
        if (timers && s.timer && node.onTimeout) {
          const t0 = Date.now(), bar = $('pRt');
          timer = setInterval(() => { if (id !== here) return; const f = (Date.now() - t0) / (s.timer * 1000); if (bar) bar.style.width = `${Math.max(0, 1 - f) * 100}%`; if (f >= 1) go(-1); }, 100);
          timersRunning.add(timer);
        }
        function go(k) {
          if (id !== here) return; keyHandler = null;
          if (timer) { clearInterval(timer); timersRunning.delete(timer); timer = null; }
          a.path.push(k);
          if (k >= 0) tx.insertAdjacentHTML('beforeend', `<li class="shown me"><b>You</b><p>${rich(node.replies[k].text)}</p></li>`);
          else tx.insertAdjacentHTML('beforeend', '<li class="shown me"><b>You</b><p class="dim">(silence)</p></li>');
          id = k >= 0 ? node.replies[k].next : node.onTimeout; step();
        }
      };
      const ending = (e, endId) => {
        $('pChoices').innerHTML = ''; keyHandler = null; bump();
        verdict(e.ok ? 'ok' : 'bad'); world?.effect?.(e.ok ? 'shield' : 'breach');
        debrief(s, a.path, endId, true);
        say(e.outcome, e.outcome, e.who || 'narrator'); cont();
      };
      // The setup line ("Your desk phone rings...") is shown and spoken before the caller's first line.
      if (s.say) {
        $('pStage').querySelector('.callcard h2')?.insertAdjacentHTML('afterend', `<p class="call-setup">${rich(s.say)}</p>`);
        say(s.say).then(() => { if (alive && idx === i) step(); });
      } else step();
    },

    // Branch: a chain of decisions; consequences accumulate on the breach meter.
    branch(s, i) {
      defaultCast();
      // while the guide introduces the decision, the camera is on the guide, not an empty corner of the room
      world?.focusNarrator?.(innerWidth < 700 && innerHeight > innerWidth ? 'right' : 'left');
      const a = answers.game[i] = { path: [] }; let id = s.start, meterV = 0; setBreach(0);
      const step = () => {
        if (!alive) return;
        if (s.endings[id]) return ending(s.endings[id], id);
        const node = s.nodes[id];
        const upright = innerWidth < 700 && innerHeight > innerWidth;
        // a message card already shows what is on that screen, so the camera stays wide on the room instead of sitting behind
        // the card; on upright phones with no card and nothing to look at, it frames the guide in the room
        if (node.artefact) world?.focusNarrator?.('left', innerHeight > innerWidth); else if (node.focus) world?.focusCenter?.(node.focus, 2.8); else if (upright) world?.focusNarrator?.(); else world?.roomWide?.();
        $('pStage').innerHTML = `<div class="work">${node.artefact ? artefact(node.artefact.kind, { title: node.artefact.title, meta: node.artefact.meta, body: `<div class="msg">${rich(node.artefact.body)}</div>` }) : ''}
          <section class="sweep-tray panel"><div class="k">${rich(s.title)}</div><h2>${rich(node.ask)}</h2></section></div>`;
        const who = node.who || 'narrator';
        if (who !== 'narrator') { setCast([{ who, size: 'lg' }, { who: 'narrator' }]); world?.npcGesture?.(who, 'Wave'); } else defaultCast();
        (node.say ? say(node.say, node.say, who) : Promise.resolve()).then(() => { if (alive && s.nodes[id] === node) say(node.ask); });
        choicePanel(node.choices, k => {
          a.path.push(k); const c = node.choices[k];
          meterV = Math.max(0, Math.min(100, meterV + (c.breach || 0))); setBreach(meterV);
          if (c.breach >= 25) world?.effect?.('breach');
          id = c.next; step();
        });
      };
      const ending = (e, endId) => {
        $('pChoices').innerHTML = ''; keyHandler = null; bump();
        verdict(e.ok ? 'ok' : 'bad'); world?.effect?.(e.ok ? 'shield' : 'breach'); world?.roomWide?.();
        debrief(s, a.path, endId, false);
        say(e.outcome, e.outcome, e.who || 'narrator'); cont();
      };
      if (s.say) say(s.say).then(step); else step();
    },

    // Board: sort cards onto targets. Tap a card, then a target.
    board(s, i) {
      defaultCast(); enterWork(s.focus, 3);
      const a = answers.game[i] = { place: {} }; let sel = null;
      const cards = shuffle(s.cards);
      const draw = (checked = false) => {
        $('pStage').innerHTML = `<div class="boardgame"><div class="tray" aria-label="Cards">${cards.filter(c => !a.place[c.id]).map(c => `<button class="card ${sel === c.id ? 'sel' : ''}" data-c="${esc(c.id)}">${rich(c.text)}</button>`).join('') || '<p class="dim">All placed.</p>'}</div>
          <div class="targets">${s.targets.map(t => `<div class="target" data-t="${esc(t.id)}"><button class="thead" data-t="${esc(t.id)}">${esc(t.label)}</button>
            <div class="placed">${cards.filter(c => a.place[c.id] === t.id).map(c => `<button class="card placed-card ${checked ? (c.target === t.id ? 'right' : 'wrong') : ''}" data-c="${esc(c.id)}" ${checked ? 'disabled' : ''}>${rich(c.text)}${checked ? `<em>${c.target === t.id ? '' : `Belongs in ${esc(s.targets.find(x => x.id === c.target).label)}. `}${rich(c.why)}</em>` : ''}</button>`).join('')}</div></div>`).join('')}</div></div>`;
        if (checked) return;
        $('pStage').querySelectorAll('.tray .card').forEach(b => b.onclick = () => { sel = b.dataset.c; draw(); });
        $('pStage').querySelectorAll('.placed-card').forEach(b => b.onclick = () => { delete a.place[b.dataset.c]; sel = b.dataset.c; draw(); });
        $('pStage').querySelectorAll('.thead').forEach(b => b.onclick = () => { if (!sel) return toast('Pick a card first, then tap where it goes.'); a.place[sel] = b.dataset.t; sel = null; draw(); });
        const done = Object.keys(a.place).length === s.cards.length;
        actions([{ label: `Check ${ICONS.play}`, primary: true, disabled: !done, go: () => { draw(true); bump(); const right = s.cards.filter(c => a.place[c.id] === c.target).length; say(`${right} of ${s.cards.length} in the right place. ${s.phr?.done || GAME_LINES.boardDone}`, s.phr?.done || GAME_LINES.boardDone); cont(); } }]);
      };
      say(s.say || GAME_LINES.boardStart);
      draw();
    },

    // Order: put the response steps in sequence.
    order(s, i) {
      defaultCast(); enterWork(s.focus, 3);
      let ord = shuffle(s.steps.map((x, k) => k)); if (ord.every((v, k) => v === k)) ord = [...ord].reverse();
      const a = answers.game[i] = { order: ord }; let sel = null;
      const draw = (checked = false) => {
        a.order = ord;
        $('pStage').innerHTML = `<section class="orderer panel"><div class="k">Sequence</div><h2>${rich(s.title)}</h2><ol class="steps">${ord.map((k, p) => `<li class="${sel === p ? 'sel' : ''} ${checked ? (k === p ? 'right' : 'wrong') : ''}">
          <span class="num">${p + 1}</span><button class="stx" data-p="${p}" ${checked ? 'disabled' : ''}>${rich(s.steps[k].text)}${checked ? `<em>${k === p ? '' : `Should be step ${k + 1}. `}${rich(s.steps[k].why)}</em>` : ''}</button>
          ${checked ? '' : `<span class="mv"><button class="icon-btn sm" data-up="${p}" aria-label="Move up" ${p === 0 ? 'disabled' : ''}>▲</button><button class="icon-btn sm" data-dn="${p}" aria-label="Move down" ${p === ord.length - 1 ? 'disabled' : ''}>▼</button></span>`}</li>`).join('')}</ol>
          ${checked ? `<p class="order-sum"><b>${ord.filter((k, p) => k === p).length} of ${ord.length} in place.</b> Points count every pair of steps you put in the right order relative to each other, so a near miss still scores.</p>
            <details class="order-right"><summary>Show the right order</summary><ol>${s.steps.map(x => `<li>${rich(x.text)}</li>`).join('')}</ol></details>`
            : '<p class="dim">Tap a step, then tap where it should go. Or use the arrows.</p>'}</section>`;
        if (checked) return;
        const swap = (x, y) => { [ord[x], ord[y]] = [ord[y], ord[x]]; ord = [...ord]; };
        $('pStage').querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const p = +b.dataset.up; swap(p, p - 1); sel = null; draw(); });
        $('pStage').querySelectorAll('[data-dn]').forEach(b => b.onclick = () => { const p = +b.dataset.dn; swap(p, p + 1); sel = null; draw(); });
        $('pStage').querySelectorAll('.stx').forEach(b => b.onclick = () => { const p = +b.dataset.p; if (sel === null) sel = p; else { const it = ord.splice(sel, 1)[0]; ord.splice(p, 0, it); ord = [...ord]; sel = null; } draw(); });
        keyHandler = e => { if (sel === null || !e.altKey) return; if (e.key === 'ArrowUp' && sel > 0) { swap(sel, sel - 1); sel--; draw(); } if (e.key === 'ArrowDown' && sel < ord.length - 1) { swap(sel, sel + 1); sel++; draw(); } };
        actions([{ label: `Lock it in ${ICONS.play}`, primary: true, go: () => { keyHandler = null; draw(true); bump();
          const r = GAMES.order.score(s, a); world?.effect?.(r.gate === false ? 'breach' : 'shield'); say(r.gate === false ? (s.phr?.first || GAME_LINES.orderFirst) : (s.phr?.done || GAME_LINES.orderDone)); cont(); } }]);
      };
      say(s.say || GAME_LINES.orderStart);
      draw();
    },

    // Redact: black out personal information before the document leaves the organisation.
    redact(s, i) {
      defaultCast(); enterWork(s.focus, 2.6);
      const a = answers.game[i] = { marked: [] };
      const body = `<p class="doc">${s.spans.map((sp, k) => { const m = sp.text.match(/^(\s*)([\s\S]*?)(\s*)$/); return `${m[1] ? ' ' : ''}<button class="span" data-k="${k}">${rich(m[2])}</button>${m[3] ? ' ' : ''}`; }).join('')}</p>`;
      $('pStage').innerHTML = `<div class="work">${artefact(s.kind, { title: s.title, meta: s.meta, body })}<p class="hint">Tap any words to black them out. Tap again to undo.</p></div>`;
      $('pStage').querySelectorAll('.span').forEach(b => b.onclick = () => { const k = +b.dataset.k; const on = !a.marked.includes(k); a.marked = on ? [...a.marked, k] : a.marked.filter(x => x !== k); b.classList.toggle('black', on); points(); });
      say(s.say || 'Black out anything personal before this goes out.');
      actions([{ label: `Send ${ICONS.play}`, primary: true, go: () => {
        const m = new Set(a.marked); let missedCrit = false;
        $('pStage').querySelectorAll('.span').forEach(b => { const k = +b.dataset.k, sp = s.spans[k]; b.disabled = true;
          if (sp.pii && m.has(k)) b.classList.add('ok'); else if (sp.pii) { b.classList.add('missed'); if (sp.critical) missedCrit = true; } else if (m.has(k)) b.classList.add('over');
          if (sp.pii) b.insertAdjacentHTML('afterend', `<span class="note">${esc(sp.pii.toUpperCase())}: ${rich(sp.why)}</span>`); });
        bump(); verdict(missedCrit ? 'bad' : 'ok'); world?.effect?.(missedCrit ? 'breach' : 'shield');
        say(missedCrit ? (s.phr?.missed || GAME_LINES.redactMissed) : (s.phr?.clean || GAME_LINES.redactClean)); cont(); } }]);
    }
  };

  // The path you took next to the safest path (call and branch).
  function debrief(s, path, endId, isCall) {
    const best = bestPath(s), e = s.endings[endId];
    const yours = []; let id = s.start;
    for (const k of path) { const node = s.nodes[id]; if (!node) break; const o = k >= 0 ? (node.replies || node.choices)[k] : null;
      yours.push({ ask: isCall ? node.line : node.ask, pick: o ? o.text : '(no answer)', why: o?.why || '' }); id = o ? o.next : node.onTimeout; }
    const ideal = best.path.map(x => { const node = s.nodes[x.node], o = (node.replies || node.choices)[x.pick]; return { pick: o.text, why: o.why || '' }; });
    $('pStage').insertAdjacentHTML('beforeend', `<section class="debrief panel ${e.ok ? 'ok' : 'bad'}"><div class="k">${e.ok ? 'Contained' : 'Breach'}</div><h2>${rich(e.title)}</h2>
      <div class="paths"><div><b>Your path</b><ol>${yours.map(y => `<li>${rich(y.pick)}${y.why ? `<em>${rich(y.why)}</em>` : ''}</li>`).join('')}</ol></div>
      <div><b>Safest path</b><ol>${ideal.map(y => `<li>${rich(y.pick)}${y.why ? `<em>${rich(y.why)}</em>` : ''}</li>`).join('')}</ol></div></div></section>`);
  }

  async function finish() {
    if (practice) { alive = false; cleanup(); stop(); return onExit?.(); }
    dots(); $('pChoices').innerHTML = ''; $('pActions').innerHTML = ''; setBreach(null); layout('brief'); setCast([]);
    world?.showCourse?.(course.id, 'right');
    let result, engagement = null;
    const telemetry = { totalMs: Date.now() - tel.start, segments: Object.values(tel.segs) };
    try { ({ result, engagement } = await api.submit(course.id, episode.id, answers, telemetry)); }
    catch (e) { toast(`Your result could not be saved: ${e.message}`); result = null; }
    if (!alive) return;
    const clockSaved = clockBonus && result && user?.email ? saveClock(user.email, `${course.id}/${episode.id}`, clockBonus) : false;
    const nextEp = course.episodes[course.episodes.indexOf(episode) + 1];
    const typeName = t => ({ sim: 'Simulation', sweep: 'Room sweep', triage: 'Triage', spotfake: 'Spot the fake', call: 'Live call', branch: 'Incident chain', board: 'Sort the evidence', order: 'Sequence', redact: 'Redaction', quiz: 'Quiz' }[t] || GAME_NAMES[t] || t);
    const stars = result?.stars || 0;
    // When a type appears more than once (two Spot the fake rounds, two quizzes), number the rows so they can be told apart.
    const per = result?.perSegment || [], typeCount = {}, typeSeen = {};
    per.forEach(p => { const t = segs[p.segIdx].t; typeCount[t] = (typeCount[t] || 0) + 1; });
    const rowName = p => { const t = segs[p.segIdx].t; typeSeen[t] = (typeSeen[t] || 0) + 1; return `${typeName(t)}${typeCount[t] > 1 ? ` ${typeSeen[t]}` : ''}`; };
    const rowTip = p => { const sg = segs[p.segIdx]; return String(sg.title || sg.q || '').replace(/`/g, ''); };
    $('pStage').innerHTML = result ? `<section class="result panel ${result.passed ? 'pass' : ''}">${result.passed ? MARK('seal') : ''}
      <span class="st ${result.passed ? 'done' : 'not_started'}">${result.passed ? ST_ICON.done + ' Secured. Recorded for your organisation' : ST_ICON.not_started + ' Not secured yet'}</span>
      <div class="stars" aria-label="${stars} of 3 stars">${[1, 2, 3].map(k => `<i class="${k <= stars ? 'on' : ''}">★</i>`).join('')}</div>
      <h2>${result.score} of ${result.max} points</h2>
      <p class="muted">${result.passed ? 'This episode counts towards your course completion.' : engagement && !engagement.counted ? 'Good result, but you went through this too quickly for it to count. Take it at a normal pace.' : 'To secure an episode, make the safe call at every critical moment and score at least 70%. Rewind and try it again: every attempt makes the patterns easier to spot.'}</p>
      <ul class="gates">${(result.gates || []).map(g => `<li class="${g.safe ? 'safe' : 'unsafe'}">${g.safe ? ICONS.check : '✕'} ${typeName(g.type)}: ${g.safe ? 'safe call' : 'risky call'}</li>`).join('')}</ul>
      <div class="bars">${per.map(p => `<div class="bar"${rowTip(p) ? ` title="${esc(rowTip(p))}"` : ''}><span>${esc(rowName(p))}</span><div><i style="width:${p.max ? Math.round(p.pts / p.max * 100) : 0}%"></i></div><span>${p.pts}/${p.max}</span></div>`).join('')}</div>
      <p class="rank-note" id="pRank" hidden></p>
      ${clockBonus ? `<p class="clock-note">${ICONS.clock} Beat the clock bonus: <b>+${clockBonus}</b> points${clockSaved ? ', a new best for this episode' : ''}. Fun points for your badges page; they do not change this score.</p>` : ''}
      </section>` : '';
    if (result?.passed) world?.effect?.('shield');
    // where this result puts the learner's team on the leaderboard
    if (result && api.leaderboard) api.leaderboard().then(({ teams, mine }) => {
      const el = $('pRank'); if (!el || !alive || !teams?.length) return;
      const k = teams.findIndex(t => t.department === mine);
      el.innerHTML = k >= 0 ? `${ICONS.check} Your team, ${esc(mine)}, is <b>number ${k + 1} of ${teams.length}</b> on the leaderboard with ${teams[k].points.toLocaleString('en-ZA')} points a person. <a href="#trophies">See the leaderboard</a>` : `<a href="#trophies">See the leaderboard</a>`;
      el.hidden = false;
    }).catch(() => {});
    say(result?.passed ? (nextEp ? nextEpisodeLine(nextEp.title, epNo - 1, course) : phrase(course, 'passedLast')) : phrase(course, 'retry', epNo));
    actions([
      ...(!result?.passed ? [{ label: `${ICONS.replay} Rewind and try again`, primary: true, go: () => { alive = false; cleanup(); stop(); import('./analytics.js').then(m => m.restartEpisode(course.id, episode.id)).catch(() => {}); if (onRetry) onRetry(); else renderPlayer(root, { course, episode, world, onExit, onNext }); } }] : []),
      ...(nextEp && result?.passed ? [{ label: `Next episode ${ICONS.play}`, primary: true, go: () => { alive = false; cleanup(); stop(); onNext(nextEp); } }] : []),
      { label: 'Back to the case', go: () => { alive = false; cleanup(); stop(); onExit(); } }
    ]);
  }

  show();
  return () => { alive = false; cleanup(); stop(); document.body.dataset.layout = ''; };
}
