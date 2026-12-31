// Runs the demo build's in-browser API (app/api.js + app/demoadmin.js) and the gamification maths in node,
// with a tiny localStorage stand in: sign up, sign in, lockout, play and score, rushed attempts, pre-test,
// certificates and verification, the admin console calls, the team leaderboard, points, badges and streaks.
// Run: node tests/flows.mjs   (exit code 1 when anything fails)
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const sandbox = { window: {} };
runInNewContext(readFileSync(root + 'data.js', 'utf8'), sandbox);
const mem = new Map();
globalThis.window = { SHIELD_DEMO: sandbox.window.SHIELD_DEMO };
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
globalThis.document = { baseURI: 'http://localhost/', getElementById: () => null };
const { api } = await import('../app/api.js');
const { bestAnswer } = await import('../shared/games.mjs');
const { expectedMs } = await import('../shared/scoring.mjs');
const { profile } = await import('../app/gamify.js');
const { pretestPlan } = await import('../app/pretest.js');
const { faceKey } = await import('../app/faces.js');
const { HOST } = await import('../app/gamify.js');

const fails = []; let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
const rejects = async (p, status, msg) => { try { await p; fails.push(`${msg}: did not fail`); } catch (e) { checks++; if (status && e.status !== status) fails.push(`${msg}: status ${e.status}, wanted ${status} (${e.message})`); } };
const D = window.SHIELD_DEMO;
const best = ep => { const a = { flags: {}, choices: {}, quiz: {}, game: {}, conf: {}, tries: {} };
  ep.segments.forEach((s, i) => { if (s.t === 'sim') { a.flags[i] = s.items.map((it, j) => (it.flag ? j : -1)).filter(j => j >= 0); a.choices[i] = s.choices.findIndex(c => c.ok); }
    else if (s.t === 'quiz') a.quiz[i] = s.answer; else if (s.t in { sweep: 1, triage: 1, spotfake: 1, call: 1, branch: 1, board: 1, order: 1, redact: 1, inbox: 1, gate: 1, crack: 1, wifi: 1, terminal: 1, phone: 1, case: 1 }) a.game[i] = bestAnswer(s); });
  return a; };
const paced = ep => { const segments = ep.segments.map((s, i) => ({ i, activeMs: expectedMs(s) * 1.2, hiddenMs: 0, ms: expectedMs(s) * 1.2 })); return { totalMs: segments.reduce((n, s) => n + s.ms, 0), segments }; };

// ---- accounts ----
const cfg = await api.config(); ok(cfg.demo && !cfg.demoAdmin, 'config keeps the demo admin login off the page');
const { ADMIN_DEMO_PASSWORD, DOMAIN } = await import('../app/demoadmin.js');
const ADM = { email: 'admin@' + DOMAIN, password: ADMIN_DEMO_PASSWORD };
await rejects(api.me(), 401, 'me before sign in');
await rejects(api.register({ name: 'T', email: 'a@b.co.za', password: 'x', confirm: 'x' }), 400, 'register short name');
await rejects(api.register({ name: 'Thandi Test', email: 'nope', password: 'river-taxi-mango-cloud', confirm: 'river-taxi-mango-cloud' }), 400, 'register bad email');
await rejects(api.register({ name: 'Thandi Test', email: 'thandi@example.co.za', password: 'short', confirm: 'short' }), 400, 'register short password');
await rejects(api.register({ name: 'Thandi Test', email: 'thandi@example.co.za', password: 'river-taxi-mango-cloud', confirm: 'river-taxi-mango-clou' }), 400, 'register mismatch');
await api.register({ name: 'Thandi Test', email: 'Thandi@Example.co.za', password: 'river-taxi-mango-cloud', confirm: 'river-taxi-mango-cloud' });
const me = (await api.me()).user; ok(me.email === 'thandi@example.co.za' && me.role === 'learner', 'registered learner is signed in, email lower case');
await rejects(api.register({ name: 'Again', email: 'thandi@example.co.za', password: 'river-taxi-mango-cloud', confirm: 'river-taxi-mango-cloud' }), 409, 'register duplicate');
await api.logout(); await rejects(api.me(), 401, 'me after sign out');
await rejects(api.login('thandi@example.co.za', 'wrong-password-123'), 401, 'wrong password');
await api.login('thandi@example.co.za', 'river-taxi-mango-cloud'); ok((await api.me()).user.email === 'thandi@example.co.za', 'sign in works');
// lockout after five wrong passwords, then the right one is refused too
await api.logout();
for (let i = 0; i < 4; i++) await rejects(api.login('lock@example.co.za', 'wrong-password-123'), 401, 'wrong ' + i);
await rejects(api.login('lock@example.co.za', 'wrong-password-123'), 429, 'fifth wrong locks');
await rejects(api.login('lock@example.co.za', 'anything-at-all-1'), 429, 'locked stays locked');
await api.login('thandi@example.co.za', 'river-taxi-mango-cloud');

// ---- play, score, progress ----
const courses = await api.courses(); ok(courses.length === 18, '18 courses');
ok((await api.progress()).progress.length === 0, 'no progress yet');
const c0 = courses.find(c => c.id === 'phishing');
const rushed = await api.submit(c0.id, c0.episodes[0].id, best(c0.episodes[0]), { totalMs: 3000, segments: [] });
ok(rushed.result.score === rushed.result.max && !rushed.result.passed && rushed.engagement.counted === false, 'a rushed perfect run is scored but does not count');
for (const ep of c0.episodes) { const r = await api.submit(c0.id, ep.id, best(ep), paced(ep)); ok(r.result.passed && r.result.score === r.result.max, `play ${ep.id} passes at a normal pace`); }
const prog = new Map((await api.progress()).progress.map(p => [`${p.course_id}/${p.episode_id}`, p]));
ok(c0.episodes.every(e => prog.get(`${c0.id}/${e.id}`)?.passed), 'all phishing episodes recorded passed');
ok(prog.get(`${c0.id}/${c0.episodes[0].id}`).attempts === 2, 'attempts counted');
const worst = await api.submit(c0.id, c0.episodes[0].id, {}, paced(c0.episodes[0]));
ok(!worst.result.passed && worst.result.score === 0, 'empty answers fail');
ok((await api.progress()).progress.find(p => p.episode_id === c0.episodes[0].id).passed, 'a later fail never takes a pass away');

// ---- certificates ----
const certs = await api.certificates(); const cert = certs.certificates.find(x => x.courseId === 'phishing');
ok(cert && cert.score === 100 && /^GA-/.test(cert.code), 'certificate for a finished course, 100%');
ok(certs.certificates.length === 1, 'no certificate for unfinished courses');
const v = await api.verify(cert.code.toLowerCase()); ok(v.valid && v.course === c0.title, 'certificate verifies (case insensitive)');
ok(!(await api.verify('GA-NOPE-123')).valid, 'unknown certificate does not verify');

// ---- pre-test ----
const c1 = courses.find(c => c.id === 'passwords');
const plan = pretestPlan(c1, prog); ok(plan.length > 0, 'pre-test has questions');
const eps = [...new Set(plan.map(x => x.e))];
const res = eps.map((e, n) => { const mine = plan.filter(x => x.e === e); return { episodeId: e.id, asked: mine.map(x => x.i), answers: mine.map(x => (n === 0 ? (x.q.answer + 1) % x.q.options.length : x.q.answer)), activeSec: 30 }; });
const t = await api.testOut(c1.id, res);
ok(t.results.length === eps.length && !t.results[0].passed && t.results.slice(1).every(r => r.passed), 'pre-test: a miss keeps the episode, all right tests out');
const prog2 = new Map((await api.progress()).progress.map(p => [`${p.course_id}/${p.episode_id}`, p]));
ok(prog2.get(`${c1.id}/${eps[1].id}`)?.tested_out, 'tested out is recorded');
ok(pretestPlan(c1, prog2).every(x => x.e.id === eps[0].id), 'pre-test plan drops episodes already passed');
await rejects(api.testOut('nope', res), 404, 'pre-test unknown course');

// ---- gamification ----
const user = (await api.me()).user, p = profile(user, courses, prog2);
ok(Number.isFinite(p.points) && p.points > 0, 'points are a positive number');
ok(p.badges.find(b => b.course.id === 'phishing').tier === 'gold', 'a perfect course earns gold');
ok(p.earned === 1, 'one badge earned');
ok(p.streak.current >= 1 && p.streak.today, 'played today counts towards the streak');
ok(p.level.n >= 1 && p.level.into >= 0 && p.level.into < p.level.span, 'level maths');
const empty = profile({ email: 'nobody@x.co.za' }, courses, new Map());
ok(empty.points === 0 && empty.streak.current === 0 && empty.earned === 0, 'a new learner has zero points, streak and badges');
const lb = await api.leaderboard(); ok(Array.isArray(lb.teams) && lb.teams.every(x => Number.isFinite(x.points) && x.people > 0), 'leaderboard teams');
const ma = await api.myAssignments(); ok(Array.isArray(ma.assignments), 'my assignments');

// ---- admin ----
await api.logout();
await rejects(api.register({ name: 'Admin', email: ADM.email, password: 'river-taxi-mango-cloud', confirm: 'river-taxi-mango-cloud' }), 409, 'demo admin address is reserved');
await api.login(ADM.email, ADM.password);
ok((await api.me()).user.role === 'admin', 'demo admin signs in as admin');
const A = api.admin;
const ov = await A.overview(); ok(ov.users > 0 && ov.perCourse.length === 18 && ov.perCourse.every(x => Number.isFinite(x.rate)), 'admin overview');
const tr = await A.tracking(''); ok(tr.rows.length > 0 && tr.courses.length === 18, 'admin tracking');
ok(tr.rows.some(r => r.email === 'thandi@example.co.za'), 'a learner account joins the demo organisation');
const us = await A.users(); ok(us.users.length > 0, 'admin users');
const as = await A.assignments(); ok(Array.isArray(as.assignments), 'admin assignments');
for (const k of ['notifications', 'settings', 'audit', 'exportRows']) { try { const r = await A[k](); ok(r, 'admin ' + k); } catch (e) { fails.push(`admin ${k} threw ${e.message}`); } }
const row = tr.rows[0]; try { const d = await A.detail(row.id); ok(d.user, 'admin detail'); } catch (e) { fails.push('admin detail threw ' + e.message); }
try { const r = await A.runEngine(); ok(r, 'run engine'); } catch (e) { fails.push('runEngine threw ' + e.message); }
try { await A.resetDemo(); ok((await A.overview()).users > 0, 'reset demo then reload'); } catch (e) { fails.push('resetDemo threw ' + e.message); }
await api.logout(); await api.login('thandi@example.co.za', 'river-taxi-mango-cloud');
await rejects(A.overview(), 403, 'a learner cannot read the admin overview');

// ---- faces: every character's portrait matches the voice gender ----
const faceGender = k => (/(^|-)(f|bf|wf|hf|mf|xnf|nf)\d/.test(k.replace(/^(adult|biz|rb|v)-/, '')) ? 'f' : /(^|-)(m|bm|wm|hm|mm|nm|xnm)\d/.test(k.replace(/^(adult|biz|rb|v)-/, '')) ? 'm' : '?');
for (const c of D.courses) for (const person of [c.narrator, ...Object.values(c.cast || {})]) {
  const g = person.voice?.gender || person.gender, k = faceKey(person), fg = faceGender(k);
  if (g && fg !== '?' && g !== fg) fails.push(`portrait ${k} (${fg}) does not match ${person.name}'s voice gender ${g} in ${c.id}`);
  checks++;
}
{ const k = faceKey(HOST); if (faceGender(k) !== HOST.voice.gender) fails.push(`host portrait ${k} does not match host voice`); checks++; }

for (const f of fails) console.log('FAIL ' + f);
console.log(`${checks} checks, ${fails.length} failures`);
process.exit(fails.length ? 1 : 0);
