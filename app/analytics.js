// Privacy friendly product analytics. Events stay in this browser (localStorage "gs-events"), are never sent
// anywhere, carry no name or email, and can be seen and cleared by the learner in Settings. No third party tracking.
// Event names and fields are documented in the QA folder (analytics-events.md). The summary feeds the
// "Engagement" panel (Settings for the learner; the demo admin can show the same summary, see renderEngagement).
const KEY = 'gs-events', MAX = 500;
export const EVENTS = ['episode_start', 'episode_complete', 'score', 'drop_off', 'voice_muted', 'onboarding_done', 'settings_changed', 'offline', 'no3d_continue'];

export function readEvents() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function track(n, props = {}) {
  if (!EVENTS.includes(n)) return;
  const ev = { n, t: new Date().toISOString() };
  for (const [k, v] of Object.entries(props)) if (['string', 'number', 'boolean'].includes(typeof v)) ev[k] = typeof v === 'string' ? v.slice(0, 60) : v;
  const all = readEvents(); all.push(ev);
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(-MAX))); } catch { /* storage full or blocked: analytics are optional */ }
}
export function clearEvents() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }

// Plain numbers for the Engagement panel.
export function summarise(list = readEvents()) {
  const count = n => list.filter(e => e.n === n).length;
  const starts = count('episode_start'), completes = count('episode_complete');
  const scores = list.filter(e => e.n === 'score' && e.max > 0).map(e => e.score / e.max * 100);
  const drops = list.filter(e => e.n === 'drop_off');
  const bySeg = {};
  for (const d of drops) { const k = Number.isInteger(d.segment) ? d.segment + 1 : '?'; bySeg[k] = (bySeg[k] || 0) + 1; }
  const topDrop = Object.entries(bySeg).sort((a, b) => b[1] - a[1])[0] || null;
  const mutes = list.filter(e => e.n === 'voice_muted');
  const onb = list.filter(e => e.n === 'onboarding_done');
  return {
    events: list.length, since: list[0]?.t || null,
    starts, completes, completionRate: starts ? Math.round(Math.min(completes, starts) / starts * 100) : null,
    passed: list.filter(e => e.n === 'episode_complete' && e.passed).length,
    avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    dropOffs: drops.length, topDropSegment: topDrop ? { segment: topDrop[0], times: topDrop[1] } : null,
    mutedNow: mutes.length ? Boolean(mutes[mutes.length - 1].muted) : null, muteToggles: mutes.length,
    onboarding: onb.length ? (onb[onb.length - 1].skipped ? 'skipped' : 'completed') : 'not yet'
  };
}

// Builds the Engagement panel. Used by Settings and offered to the demo admin (one call, see product.md).
export function renderEngagement(el, h) {
  const s = summarise();
  const row = (k, v) => h('div', null, h('dt', null, k), h('dd', null, v));
  el.replaceChildren(
    h('dl', { class: 'pr-stats' },
      row('Episodes started', String(s.starts)),
      row('Episodes finished', String(s.completes)),
      row('Finish rate', s.completionRate == null ? 'No episodes yet' : s.completionRate + '%'),
      row('Average score', s.avgScore == null ? 'No scores yet' : s.avgScore + '%'),
      row('Left part way', s.dropOffs ? `${s.dropOffs}${s.topDropSegment ? `, most often at step ${s.topDropSegment.segment}` : ''}` : 'Never'),
      row('Voices', s.mutedNow == null ? 'Never changed' : s.mutedNow ? 'Muted' : 'On'),
      row('Welcome tour', s.onboarding)),
    h('p', { class: 'dim pr-fine' }, s.events ? `${s.events} events recorded on this device${s.since ? ` since ${new Date(s.since).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}. Nothing here leaves this browser.` : 'Nothing recorded on this device yet. Nothing here ever leaves this browser.'));
}

// ---- automatic events, without changing the player ----
// Registered when this module first loads, which is before main.js adds its own hashchange listener, so the
// player's step dots are still on screen when a learner leaves an episode part way.
let playing = null;  // { c, e, finished }
const playOf = hash => { const m = /^#play\/([^/?]+)\/([^/?]+)/.exec(hash || ''); return m ? { c: decodeURIComponent(m[1]), e: decodeURIComponent(m[2]) } : null; };
const stepNow = () => { const dots = document.querySelectorAll('#pDots i'); const i = [...dots].findIndex(d => d.classList.contains('on')); return i >= 0 ? i : undefined; };
function leaving() { if (playing && !playing.finished) track('drop_off', { course: playing.c, episode: playing.e, segment: stepNow() }); playing = null; }
function arrived(hash) { const p = playOf(hash); if (p) { playing = { ...p, finished: false }; track('episode_start', { course: p.c, episode: p.e }); } }
// "Rewind and try again" replays the episode on the same address, so no route change announces it: the player
// calls this, and the rewind counts as a new start (and a new possible drop off).
export function restartEpisode(courseId, episodeId) {
  playing = { c: String(courseId), e: String(episodeId), finished: false };
  track('episode_start', { course: playing.c, episode: playing.e, retry: true });
}
let started = false;
export function startAutoEvents(api) {
  if (started || typeof window === 'undefined') return;
  started = true;
  arrived(location.hash);
  // api.submit is what the player calls at the end of an episode; wrapping it records the result without a hook
  // inside the player. The result is passed through untouched.
  if (api && typeof api.submit === 'function') {
    const submit = api.submit.bind(api);
    api.submit = async (courseId, episodeId, ...rest) => {
      const out = await submit(courseId, episodeId, ...rest);
      try {
        const r = out?.result;
        if (r) {
          track('episode_complete', { course: courseId, episode: episodeId, passed: Boolean(r.passed), counted: out.engagement ? out.engagement.counted !== false : true });
          track('score', { course: courseId, episode: episodeId, score: r.score, max: r.max });
        }
        if (playing && playing.c === courseId && playing.e === episodeId) playing.finished = true;
      } catch { /* analytics must never break a result */ }
      return out;
    };
  }
}
if (typeof window !== 'undefined' && typeof addEventListener === 'function') {
  addEventListener('hashchange', e => {
    const was = playOf(new URL(e.oldURL || location.href).hash), now = playOf(location.hash);
    if (was && (!now || now.c !== was.c || now.e !== was.e)) leaving();
    if (now && (!was || now.c !== was.c || now.e !== was.e)) arrived(location.hash);
  });
  addEventListener('pagehide', () => leaving());
  // mute buttons in the top bar and the player: their own handler has already flipped aria-pressed
  addEventListener('click', e => { const b = e.target.closest?.('#topMute, #pMute'); if (b) track('voice_muted', { muted: b.getAttribute('aria-pressed') === 'true', where: b.id === 'pMute' ? 'player' : 'topbar' }); });
}
