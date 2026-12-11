// Product layer in node, with tiny browser stand ins: preferences (validation, 3D skip, reduced motion override),
// local analytics (event log, cap, summary, the api.submit wrapper and drop off on leaving an episode).
// Run: node tests/product.mjs   (exit code 1 when anything fails)
const mem = new Map(), sess = new Map(), listeners = {};
const store = m => ({ getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
globalThis.localStorage = store(mem); globalThis.sessionStorage = store(sess);
globalThis.location = { hash: '#home', href: 'http://localhost/#home' };
globalThis.addEventListener = (t, fn) => { (listeners[t] ||= []).push(fn); };
const fire = (t, e = {}) => (listeners[t] || []).forEach(fn => fn(e));
let dots = [];
globalThis.document = { documentElement: { dataset: {} }, querySelectorAll: sel => (sel === '#pDots i' ? dots : []) };
globalThis.window = { matchMedia: q => ({ media: q, matches: q === 'all' }), Node: class {} };
globalThis.matchMedia = q => window.matchMedia(q);

const fails = []; let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };
const P = await import('../app/prefs.js');
const A = await import('../app/analytics.js');

// ---- preferences ----
ok(P.getPrefs().captions === 'normal' && P.getPrefs().quality === 'auto', 'defaults');
P.setPref('captions', 'xl'); ok(P.getPrefs().captions === 'xl' && document.documentElement.dataset.captions === 'xl', 'caption size saved and applied');
P.setPref('captions', '<script>'); ok(P.getPrefs().captions === 'xl', 'unknown values are refused');
mem.set('gs-prefs', '{not json'); ok(P.getPrefs().captions === 'normal', 'damaged storage falls back to defaults');
ok(!P.skip3d(), '3D on by default');
P.setPref('quality', 'off'); ok(P.skip3d(), '3D off from Settings');
P.setPref('quality', 'auto'); P.skip3dThisVisit(); ok(P.skip3d(), 'continue without 3D for this visit'); P.clearSkip3d(); ok(!P.skip3d(), 'skip cleared');
P.patchMotionQuery();
ok(!window.matchMedia('(prefers-reduced-motion: reduce)').matches, 'motion follows the device by default');
P.setPref('motion', 'reduce');
ok(window.matchMedia('(prefers-reduced-motion: reduce)').matches && document.documentElement.dataset.motion === 'reduce', 'reduce motion setting answers the media query');
ok(!window.matchMedia('(prefers-reduced-motion: no-preference)').matches, 'no-preference is false when reduced');
ok(window.matchMedia('(max-width: 900px)').media === '(max-width: 900px)', 'other queries untouched');

// ---- analytics ----
ok(A.summarise([]).completionRate === null && A.summarise([]).avgScore === null, 'empty summary');
A.track('not_an_event'); ok(A.readEvents().length === 0, 'unknown events are ignored');
A.track('voice_muted', { muted: true, email: { secret: 1 } }); ok(A.readEvents()[0].muted === true && !('email' in A.readEvents()[0]), 'only plain values are kept');
const api = { submit: async (c, e) => ({ result: { score: 80, max: 100, passed: true }, engagement: { counted: true } }) };
location.hash = '#play/phishing/ep1';
A.startAutoEvents(api);
ok(A.readEvents().some(e => e.n === 'episode_start' && e.course === 'phishing'), 'episode_start on arrival');
const out = await api.submit('phishing', 'ep1', {}, {});
ok(out.result.score === 80, 'submit result passes through untouched');
location.hash = '#course/phishing'; fire('hashchange', { oldURL: 'http://localhost/#play/phishing/ep1' });
ok(!A.readEvents().some(e => e.n === 'drop_off'), 'no drop off after finishing');
location.hash = '#play/phishing/ep2'; fire('hashchange', { oldURL: 'http://localhost/#course/phishing' });
dots = [{ classList: { contains: () => false } }, { classList: { contains: () => false } }, { classList: { contains: c => c === 'on' } }];
location.hash = '#home'; fire('hashchange', { oldURL: 'http://localhost/#play/phishing/ep2' });
const drop = A.readEvents().find(e => e.n === 'drop_off');
ok(drop && drop.episode === 'ep2' && drop.segment === 2, 'drop off records the step the learner left at');
const s = A.summarise();
ok(s.starts === 2 && s.completes === 1 && s.completionRate === 50 && s.avgScore === 80 && s.dropOffs === 1 && s.topDropSegment.segment === '3' && s.mutedNow === true, 'summary numbers');
for (let i = 0; i < 600; i++) A.track('offline');
ok(A.readEvents().length === 500, 'log is capped at 500 events');
A.clearEvents(); ok(A.readEvents().length === 0, 'clear');

// ---- rewind and try again counts as a new start, and leaving it part way is a drop off ----
location.hash = '#play/phishing/ep3'; fire('hashchange', { oldURL: 'http://localhost/#home' });
await api.submit('phishing', 'ep3', {}, {});
A.restartEpisode('phishing', 'ep3');
ok(A.readEvents().filter(e => e.n === 'episode_start' && e.episode === 'ep3').length === 2 && A.readEvents().some(e => e.n === 'episode_start' && e.retry === true), 'a rewind logs a second start');
location.hash = '#home'; fire('hashchange', { oldURL: 'http://localhost/#play/phishing/ep3' });
ok(A.readEvents().some(e => e.n === 'drop_off' && e.episode === 'ep3'), 'leaving a rewound episode part way is a drop off');
A.clearEvents();

// ---- privacy notice lists every storage key the code uses ----
{
  const { readFileSync, readdirSync } = await import('node:fs');
  const root = new URL('..', import.meta.url);
  const notice = readFileSync(new URL('privacy.html', root), 'utf8');
  const code = readdirSync(new URL('app/', root)).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL('app/' + f, root), 'utf8')).join('\n');
  const keys = new Set();
  // literal keys: 'gs-...' and 'gole....' strings (prefixes such as 'gs-extras:' are listed as gs-extras:<...>)
  for (const m of code.matchAll(/['`]((?:gs-|gole\.)[a-z0-9.-]+:?)['`]/g)) keys.add(m[1]);
  for (const k of ['gs-retry', 'gs-demo-']) keys.delete(k);  // a data attribute, and the demo store's prefix (its keys are listed one by one)
  for (const k of keys) ok(notice.includes(k), `privacy.html lists the storage key ${k}`);
  for (const k of ['accounts', 'user', 'progress:', 'attempts:', 'certs', 'org', 'throttle']) ok(notice.includes('gs-demo-' + k), `privacy.html lists gs-demo-${k}`);
  // release check: no editor notes or [bracketed] template placeholders in the legal text (code samples aside)
  const text = notice.replace(/<style[\s\S]*?<\/style>/, '').replace(/<code>[\s\S]*?<\/code>/g, '').replace(/<[^>]+>/g, ' ');
  ok(!/\[[^\]]*\]/.test(text), 'privacy.html has no [bracketed] placeholders or editor notes');
  ok(!/class="todo"/.test(notice), 'privacy.html has no todo markers');
  // facts only Gole can supply stay visibly marked until they are filled in; a launch must fill them (RELEASE-CHECKLIST)
  const tbc = (notice.match(/class="tbc"/g) || []).length;
  if (tbc) console.log(`note: privacy.html still has ${tbc} field(s) marked "to be confirmed by Gole before launch"`);
}

console.log(`${checks} checks, ${fails.length} failures`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
