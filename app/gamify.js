// Points, streaks, badges and the team leaderboard. Everything here is derived from the learner's own progress,
// so it can never disagree with the scored record. Extras that are only for fun (the beat the clock bonus and the
// Gole Live quiz show) are kept in this browser and never change a pass, a score or a certificate.
import { esc, ICONS } from './ui.js';

const LS = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const LSset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const zaDay = d => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' });
const DAY = 864e5;

// The host who opens each course and runs Gole Live.
export const HOST = { name: 'Ayanda Zwane', role: 'Host, Gole Live', skin: '#6b4329', hair: '#140d0a', hairStyle: 'afro', outfit: '#0e7c74', glasses: false,
  voice: { lang: 'en-ZA', id: 'host', gender: 'f', pitch: 1.03, rate: 1.02 } };

const extrasKey = email => 'gs-extras:' + (email || 'guest');
export function extras(email) {
  const x = LS(extrasKey(email), {});
  return { clock: x.clock || {}, live: x.live || { best: 0, plays: 0, last: 0 }, days: x.days || [] };
}
function saveExtras(email, x) { LSset(extrasKey(email), x); }
export function noteActivity(email) {
  const x = extras(email), d = zaDay(Date.now());
  if (!x.days.includes(d)) { x.days.push(d); x.days = x.days.slice(-120); saveExtras(email, x); }
}
// Keep the best beat the clock bonus per episode.
export function saveClock(email, key, bonus) {
  const x = extras(email); if (!(bonus > (x.clock[key] || 0))) return false;
  x.clock[key] = Math.round(bonus); saveExtras(email, x); noteActivity(email); return true;
}
export function saveLive(email, score) {
  const x = extras(email), best = score > (x.live.best || 0);
  x.live = { best: Math.max(x.live.best || 0, score), plays: (x.live.plays || 0) + 1, last: score };
  saveExtras(email, x); noteActivity(email); return best;
}

function activeDays(email, progress) {
  const days = new Set(extras(email).days);
  // the demo build keeps an attempt log in this browser; the cloud build has passed dates on each episode
  for (const a of LS('gs-demo-attempts:' + email, [])) if (a?.created_at) days.add(zaDay(a.created_at));
  for (const p of progress.values()) if (p?.passed_at) days.add(zaDay(p.passed_at));
  return days;
}
function streaks(days) {
  const has = d => days.has(zaDay(d));
  let start = Date.now(); if (!has(start)) start -= DAY;
  let current = 0; for (let t = start; has(t); t -= DAY) current++;
  const sorted = [...days].sort(); let best = 0, run = 0, prev = null;
  for (const d of sorted) { const t = Date.parse(d + 'T12:00:00Z'); run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  return { current, best: Math.max(best, current), today: has(Date.now()) };
}

export const LEVELS = ['Rookie', 'Analyst', 'Responder', 'Defender', 'Guardian', 'Sentinel', 'Shield master'];
export const TIER = { gold: { label: 'Gold', col: '#f5c451', ink: '#3a2a00' }, silver: { label: 'Silver', col: '#c9d6e6', ink: '#1d2a3c' }, bronze: { label: 'Bronze', col: '#d38c55', ink: '#2e1608' } };

export function profile(user, courses, progress) {
  let scored = 0, coursePts = 0;
  const badges = courses.map(c => {
    const rows = c.episodes.map(e => progress.get(`${c.id}/${e.id}`));
    const pcts = rows.map(r => r?.max_score ? Math.round(r.best_score / r.max_score * 100) : 0);
    pcts.forEach(p => { scored += p; });
    const done = rows.filter(r => r?.passed).length, complete = done === c.episodes.length;
    const avg = Math.round(pcts.reduce((n, p) => n + p, 0) / c.episodes.length);
    if (complete) coursePts += 150;
    return { course: c, done, of: c.episodes.length, avg, tier: complete ? (avg >= 90 ? 'gold' : avg >= 75 ? 'silver' : 'bronze') : null, testedOut: rows.filter(r => r?.tested_out).length };
  });
  const x = extras(user.email), clock = Object.values(x.clock).reduce((n, v) => n + v, 0), live = x.live.best || 0;
  const points = scored + coursePts + clock + live;
  const lvl = Math.min(LEVELS.length - 1, Math.floor(points / 1200));
  return { points, parts: { scored, courses: coursePts, clock, live }, level: { n: lvl + 1, name: LEVELS[lvl], into: points - lvl * 1200, span: 1200 },
    streak: streaks(activeDays(user.email, progress)), badges, earned: badges.filter(b => b.tier).length, live: x.live };
}

// A hexagonal medal with the course icon; grey and dashed until earned.
export function badgeSvg(c, tier, size = 64) {
  const t = TIER[tier], col = t?.col || '#2a3d60', ink = t?.ink || '#8ca3c4';
  const icon = (ICONS[c.icon] || ICONS.shield).replace('<svg', `<svg x="20" y="20" width="24" height="24" color="${t ? '#ffffff' : ink}"`);
  return `<svg class="badge-svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
    <defs><linearGradient id="bg-${esc(c.id)}-${tier || 'x'}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}"/><stop offset="1" stop-color="${col}" stop-opacity="${t ? .72 : .5}"/></linearGradient></defs>
    <path d="M32 3 57 17.5v29L32 61 7 46.5v-29z" fill="url(#bg-${esc(c.id)}-${tier || 'x'})" stroke="${t ? '#fff' : '#4a6690'}" stroke-opacity="${t ? .55 : 1}" stroke-width="1.5" ${t ? '' : 'stroke-dasharray="3 3"'}/>
    <path d="M32 9 52 20.5v23L32 55 12 43.5v-23z" fill="none" stroke="${ink}" stroke-opacity=".35"/>
    <circle cx="32" cy="32" r="14" fill="${t ? c.accent : '#14284a'}" opacity="${t ? .9 : .7}"/>${icon}</svg>`;
}

// The strip on the home page.
export function heroStats(p) {
  return `<div class="gstats" aria-label="Your points, streak and badges">
    <a class="gstat panel" href="#trophies" title="Points, level and team board"><span class="gk">${ICONS.coins || '★'}</span><div><b>${p.points.toLocaleString('en-ZA')}</b><span>points · ${esc(p.level.name)}</span></div></a>
    <a class="gstat panel" href="#trophies" title="Days in a row with training"><span class="gk flame ${p.streak.current ? 'on' : ''}">🔥</span><div><b>${p.streak.current} day${p.streak.current === 1 ? '' : 's'}</b><span>${p.streak.today ? 'streak, done today' : p.streak.current ? 'streak, play today to keep it' : 'streak, start one today'}</span></div></a>
    <a class="gstat panel" href="#trophies" title="Badges earned"><span class="gk">${ICONS.shield}</span><div><b>${p.earned} of ${p.badges.length}</b><span>badges</span></div></a>
    <a class="gstat panel live" href="#live" title="Play the Gole Live quiz show"><span class="gk">${ICONS.megaphone || '🎙'}</span><div><b>Gole Live</b><span>${p.live.best ? `best ${p.live.best} pts` : 'quiz show, 3 rounds'}</span></div></a></div>`;
}

// The trophies page: level, streak, badges and the team leaderboard.
export async function renderTrophies(el, { user, courses, progress, api }) {
  const p = profile(user, courses, progress), pct = Math.round(p.level.into / p.level.span * 100);
  el.innerHTML = `<section class="trophies">
    <div class="tro-head panel"><div class="lvl"><div class="ring lg" style="--p:${pct}">${p.level.n}</div><div><span class="k">Level ${p.level.n}</span><h1>${esc(p.level.name)}</h1>
      <p class="dim">${p.points.toLocaleString('en-ZA')} points. ${p.level.n < LEVELS.length ? `${(p.level.span - p.level.into).toLocaleString('en-ZA')} more to ${esc(LEVELS[p.level.n])}.` : 'Top level reached.'}</p></div></div>
      <dl class="pts-split"><div><dt>Best episode scores</dt><dd>${p.parts.scored.toLocaleString('en-ZA')}</dd></div><div><dt>Courses finished</dt><dd>${p.parts.courses.toLocaleString('en-ZA')}</dd></div>
        <div><dt>Beat the clock</dt><dd>${p.parts.clock.toLocaleString('en-ZA')}</dd></div><div><dt>Gole Live best</dt><dd>${p.parts.live.toLocaleString('en-ZA')}</dd></div></dl>
      <div class="streak"><span class="flame ${p.streak.current ? 'on' : ''}">🔥</span><div><b>${p.streak.current}-day streak</b><span>Best ${p.streak.best} days. ${p.streak.today ? 'Done for today.' : 'Play any episode or Gole Live today to keep it going.'}</span></div></div>
      <p class="fine">Points are for fun and team pride. They never change a pass mark, a compliance record or a certificate.</p></div>
    <div class="tro-grid">
      <div class="panel tro-badges"><h2>Badges <small>${p.earned} of ${p.badges.length}</small></h2><p class="dim">Finish every episode in a course to earn its badge. Average 75% for silver and 90% for gold.</p>
        <div class="badges">${p.badges.map(b => `<a class="badge ${b.tier || 'locked'}" href="#course/${esc(b.course.id)}" style="--acc:${esc(b.course.accent)}" title="${esc(b.course.title)}">${badgeSvg(b.course, b.tier)}
          <b>${esc(b.course.title)}</b><span>${b.tier ? `${TIER[b.tier].label} · ${b.avg}%` : `${b.done} of ${b.of} episodes`}</span></a>`).join('')}</div></div>
      <div class="panel tro-teams"><h2>Team leaderboard</h2><p class="dim">Departments, not people. Average points per person, so a small team can top the board.</p><div id="teamBoard" class="teamboard"><p class="dim">Loading…</p></div></div>
    </div></section>`;
  const box = el.querySelector('#teamBoard');
  try {
    if (!api.leaderboard) throw new Error('off');
    const { teams, mine } = await api.leaderboard();
    if (!teams?.length) { box.innerHTML = '<p class="dim">No team scores yet. They appear once people in your organisation finish their first episodes.</p>'; return; }
    const top = Math.max(1, ...teams.map(t => t.points));
    box.innerHTML = `<ol>${teams.map((t, i) => `<li class="${t.department === mine ? 'mine' : ''}"><span class="rk">${i + 1}</span><div class="tm"><b>${esc(t.department)}${t.department === mine ? ' <em>your team</em>' : ''}</b>
      <span>${t.people} ${t.people === 1 ? 'person' : 'people'} · ${t.coursesPerPerson} courses each</span><i style="--w:${Math.round(t.points / top * 100)}%"></i></div><b class="tp">${t.points.toLocaleString('en-ZA')}</b></li>`).join('')}</ol>
      ${mine ? '' : '<p class="dim">You are not in a department yet, so your points do not count for a team.</p>'}`;
  } catch { box.innerHTML = '<p class="dim">The team board appears once your organisation turns it on.</p>'; }
}
