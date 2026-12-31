// Accounts, sessions, progress and the team leaderboard, kept in Cloudflare D1 (SQL) behind the Worker.
// Before this, the demo build kept accounts in the browser only, so a new phone or a cleared browser lost them.
//
// Security:
// - Passwords are never stored. Each is salted (16 random bytes) and run through PBKDF2 SHA-256 at 100 000 rounds
//   (the most Cloudflare Workers allows); only the result is kept, and it is compared in constant time.
// - A session is 32 random bytes in an HttpOnly, Secure, SameSite=Lax cookie. Only its SHA-256 is stored, so a copy
//   of the database cannot be used to sign in. Sessions last 30 days and end on sign out.
// - Five wrong passwords for an email pause sign in for that email for 5 minutes.
// - Every write needs the x-requested-with header the app sends (a simple guard against cross-site form posts),
//   bodies are capped at 64 KB, and every field is checked and length capped.
// - Scores are worked out here from the course data, never taken from the browser.
import { scoreEpisode, assessEngagement } from '../shared/scoring.mjs';

const MIN_PW = 12, MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000, SESSION_S = 30 * 24 * 3600, ITER = 100000;
const COOKIE = 'gole_session';
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const norm = e => String(e || '').trim().toLowerCase();
const now = () => new Date().toISOString();

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, department TEXT NOT NULL DEFAULT 'General', role TEXT NOT NULL DEFAULT 'learner', track TEXT NOT NULL DEFAULT 'all', salt TEXT NOT NULL, hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, last_login_at TEXT, changed_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS progress (user_id TEXT NOT NULL, course_id TEXT NOT NULL, episode_id TEXT NOT NULL, best_score INTEGER NOT NULL DEFAULT 0, max_score INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, passed INTEGER NOT NULL DEFAULT 0, passed_at TEXT, tested_out INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, course_id, episode_id))`,
  `CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, course_id TEXT NOT NULL, episode_id TEXT NOT NULL, score INTEGER NOT NULL, max INTEGER NOT NULL, passed INTEGER NOT NULL, counted INTEGER NOT NULL, integrity TEXT, active_sec INTEGER, duration_sec INTEGER, pretest INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS attempts_user ON attempts(user_id)`,
  `CREATE TABLE IF NOT EXISTS login_fails (email TEXT PRIMARY KEY, count INTEGER NOT NULL, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS signup_limits (ip_hash TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS certs (code TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, course TEXT NOT NULL, completed_at TEXT NOT NULL)`
];
let ready = null;
const ensure = db => (ready ||= db.batch(SCHEMA.map(s => db.prepare(s))).catch(e => { ready = null; throw e; }));

// course data: data.js is served by the assets layer; its first line is window.SHIELD_DEMO = {...};
let coursesP = null;
async function courses(env, request) {
  if (!coursesP) coursesP = env.ASSETS.fetch(new URL('/data.js', request.url)).then(r => r.text()).then(t => {
    const line = t.split('\n')[0]; return JSON.parse(line.slice(line.indexOf('{'), line.lastIndexOf('}') + 1)).courses;
  }).catch(e => { coursesP = null; throw e; });
  return coursesP;
}

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const fail = (status, error, field = '') => json({ error, field }, status);
async function body(request) {
  const len = +request.headers.get('content-length') || 0;
  if (len > 65536) throw Object.assign(new Error('That request is too large.'), { status: 413 });
  const t = await request.text(); if (t.length > 65536) throw Object.assign(new Error('That request is too large.'), { status: 413 });
  try { return t ? JSON.parse(t) : {}; } catch { throw Object.assign(new Error('That request could not be read.'), { status: 400 }); }
}

async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, key, 256));
}
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
function same(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
function pwProblem(pw, email) {
  pw = String(pw || '');
  if (pw.length < MIN_PW) return `Use at least ${MIN_PW} characters. A short sentence or four random words works well.`;
  if (pw.length > 200) return 'Use 200 characters or fewer.';
  const local = email.split('@')[0];
  if (local.length > 3 && pw.toLowerCase().includes(local)) return 'Leave your email name out of your password.';
  if (/^(.)\1+$/.test(pw) || /^(password|123456|qwerty)/i.test(pw)) return 'That password is too easy to guess.';
  return '';
}

const cookieOf = request => (request.headers.get('cookie') || '').split(/;\s*/).map(c => c.split('=')).find(([k]) => k === COOKIE)?.[1] || '';
const setCookie = token => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_S}`;
const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
const publicUser = u => ({ id: u.id, email: u.email, name: u.name, department: u.department, role: u.role === 'admin' ? 'admin' : 'learner', track: u.track, must_change_password: false });

async function startSession(db, user) {
  const token = rand(32);
  await db.batch([
    db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha(token), user.id, now(), Date.now() + SESSION_S * 1000),
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now(), user.id),
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Date.now())
  ]);
  return token;
}
async function userOf(db, request) {
  const t = cookieOf(request); if (!/^[0-9a-f]{64}$/.test(t)) return null;
  const row = await db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1').bind(await sha(t), Date.now()).first();
  return row || null;
}
const certCode = (email, courseId) => { const f = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; return h; };
  const h = (f(email + '|' + courseId) * 2654435761 >>> 0).toString(36).toUpperCase().padStart(7, '0'); return `GA-${h.slice(0, 4)}-${h.slice(4, 7)}${(f(courseId) % 36).toString(36).toUpperCase()}`; };

async function progressMap(db, uid) {
  const { results } = await db.prepare('SELECT * FROM progress WHERE user_id = ?').bind(uid).all();
  return results.map(r => ({ course_id: r.course_id, episode_id: r.episode_id, best_score: r.best_score, max_score: r.max_score, attempts: r.attempts, passed: Boolean(r.passed), passed_at: r.passed_at, tested_out: Boolean(r.tested_out) }));
}

export async function accounts(request, env, path) {
  const db = env.DB;
  if (!db) return fail(503, 'Accounts are not set up on the server yet.', 'no-db');
  if (request.method !== 'GET' && request.headers.get('x-requested-with') !== 'shield') return fail(403, 'This request was refused.');
  try {
    await ensure(db);
    const M = request.method;
    if (path === '/api/auth/status' && M === 'GET') return json({ ok: true, server: true });

    if (path === '/api/auth/register' && M === 'POST') {
      const b = await body(request), email = norm(b.email), name = String(b.name || '').trim().replace(/\s+/g, ' ');
      const department = String(b.department || 'General').trim().replace(/\s+/g, ' ').slice(0, 60) || 'General';
      if (name.length < 2) return fail(400, 'Enter your full name. It appears on your certificates.', 'name');
      if (name.length > 80) return fail(400, 'Use 80 characters or fewer for your name.', 'name');
      if (!EMAIL_RE.test(email) || email.length > 254) return fail(400, 'Enter a valid email address, like you@company.co.za.', 'email');
      const p = pwProblem(b.password, email); if (p) return fail(400, p, 'password');
      if (b.password !== b.confirm) return fail(400, 'The two passwords do not match.', 'confirm');
      // at most 10 new accounts an hour from one network address (the address itself is not kept, only its hash)
      const ipH = await sha('ip|' + (request.headers.get('cf-connecting-ip') || 'unknown')), lim = await db.prepare('SELECT * FROM signup_limits WHERE ip_hash = ?').bind(ipH).first();
      const fresh = !lim || Date.now() - lim.window_start > 3600e3;
      if (!fresh && lim.count >= 10) return fail(429, 'Too many new accounts from this network in the last hour. Please try again later.');
      await db.prepare('INSERT INTO signup_limits (ip_hash, count, window_start) VALUES (?, 1, ?) ON CONFLICT(ip_hash) DO UPDATE SET count = CASE WHEN ? THEN 1 ELSE count + 1 END, window_start = CASE WHEN ? THEN excluded.window_start ELSE window_start END').bind(ipH, Date.now(), fresh ? 1 : 0, fresh ? 1 : 0).run();
      if (await db.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) return fail(409, 'An account with this email already exists. Sign in instead.', 'email');
      const salt = rand(16), user = { id: 'u-' + rand(8), email, name, department, role: 'learner', track: 'all' };
      await db.prepare('INSERT INTO users (id, email, name, department, role, track, salt, hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(user.id, email, name, department, 'learner', 'all', salt, await hashPw(b.password, salt), now()).run();
      return json({ ok: true, user: publicUser(user) }, 200, { 'set-cookie': setCookie(await startSession(db, user)) });
    }

    if (path === '/api/auth/login' && M === 'POST') {
      const b = await body(request), email = norm(b.email);
      if (!EMAIL_RE.test(email)) return fail(400, 'Enter a valid email address, like you@company.co.za.', 'email');
      if (!b.password) return fail(400, 'Enter your password.', 'password');
      const lock = await db.prepare('SELECT * FROM login_fails WHERE email = ?').bind(email).first();
      if (lock && lock.until > Date.now()) return fail(429, `Too many wrong attempts. For your security, sign in for this email is paused for ${Math.ceil((lock.until - Date.now()) / 60000)} more minute${lock.until - Date.now() > 60000 ? 's' : ''}.`);
      const u = await db.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
      const ok = u ? same(await hashPw(b.password, u.salt), u.hash) : (await hashPw(b.password, 'no-account'), false);
      if (!ok) {
        const count = (lock && lock.until <= Date.now() && lock.count >= MAX_FAILS ? 0 : lock?.count || 0) + 1;
        await db.prepare('INSERT INTO login_fails (email, count, until) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET count = excluded.count, until = excluded.until').bind(email, count, count >= MAX_FAILS ? Date.now() + LOCK_MS : 0).run();
        if (count >= MAX_FAILS) return fail(429, 'Too many wrong attempts. For your security, sign in for this email is paused for 5 minutes.');
        return fail(401, `Email or password is incorrect.${u ? '' : ' New here? Choose Create account.'}`);
      }
      if (!u.active) return fail(403, 'This account has been deactivated. Ask your administrator.');
      await db.prepare('DELETE FROM login_fails WHERE email = ?').bind(email).run();
      return json({ ok: true, user: publicUser(u) }, 200, { 'set-cookie': setCookie(await startSession(db, u)) });
    }

    if (path === '/api/auth/logout' && M === 'POST') {
      const t = cookieOf(request); if (/^[0-9a-f]{64}$/.test(t)) await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha(t)).run();
      return json({ ok: true }, 200, { 'set-cookie': clearCookie });
    }

    // everything below needs a signed in user
    const u = await userOf(db, request);
    if (!u) return fail(401, 'Please sign in.');

    if (path === '/api/me' && M === 'GET') return json({ user: publicUser(u) });
    if (path === '/api/me/track' && M === 'POST') {
      const track = String((await body(request)).track || 'all').slice(0, 40).replace(/[^\w-]/g, '') || 'all';
      await db.prepare('UPDATE users SET track = ? WHERE id = ?').bind(track, u.id).run(); return json({ ok: true, track });
    }
    if (path === '/api/me/password' && M === 'POST') {
      const b = await body(request);
      if (!b.current) return fail(400, 'Enter your current password.', 'current');
      if (!same(await hashPw(b.current, u.salt), u.hash)) return fail(401, 'Your current password is not correct.', 'current');
      const p = pwProblem(b.next, u.email); if (p) return fail(400, p, 'next');
      if (b.next === b.current) return fail(400, 'Choose a password you have not used here before.', 'next');
      const salt = rand(16), t = cookieOf(request);
      await db.batch([
        db.prepare('UPDATE users SET salt = ?, hash = ?, changed_at = ? WHERE id = ?').bind(salt, await hashPw(b.next, salt), now(), u.id),
        db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(u.id, await sha(t))  // other devices are signed out
      ]);
      return json({ ok: true });
    }

    if (path === '/api/progress' && M === 'GET') return json({ progress: await progressMap(db, u.id) });
    if (path === '/api/progress' && M === 'POST') {
      const b = await body(request), all = await courses(env, request);
      const c = all.find(x => x.id === b.courseId), ep = c?.episodes.find(e => e.id === b.episodeId);
      if (!ep) return fail(404, 'That lesson was not found.');
      const eng = assessEngagement(ep, b.telemetry), raw = scoreEpisode(ep, b.answers || {}), counted = eng.integrity !== 'rushed';
      const result = { ...raw, passed: raw.passed && counted };
      const old = await db.prepare('SELECT * FROM progress WHERE user_id = ? AND course_id = ? AND episode_id = ?').bind(u.id, c.id, ep.id).first();
      await db.batch([
        db.prepare(`INSERT INTO progress (user_id, course_id, episode_id, best_score, max_score, attempts, passed, passed_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
          ON CONFLICT(user_id, course_id, episode_id) DO UPDATE SET best_score = MAX(best_score, excluded.best_score), max_score = excluded.max_score, attempts = attempts + 1,
          passed = MAX(passed, excluded.passed), passed_at = COALESCE(passed_at, excluded.passed_at)`).bind(u.id, c.id, ep.id, result.score, result.max, result.passed ? 1 : 0, result.passed ? now() : null),
        db.prepare('INSERT INTO attempts (user_id, course_id, episode_id, score, max, passed, counted, integrity, active_sec, duration_sec, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(u.id, c.id, ep.id, result.score, result.max, result.passed ? 1 : 0, counted ? 1 : 0, String(eng.integrity || ''), Math.round(eng.activeSec || 0), Math.round(eng.durationSec || 0), now())
      ]);
      void old;
      return json({ result, engagement: { ...eng, counted } });
    }
    if (path === '/api/pretest' && M === 'POST') {
      const b = await body(request), c = (await courses(env, request)).find(x => x.id === b.courseId);
      if (!c) return fail(404, 'That course was not found.');
      const out = [], stmts = [];
      for (const r of (Array.isArray(b.results) ? b.results : []).slice(0, 20)) {
        const ep = c.episodes.find(e => e.id === r.episodeId); if (!ep) continue;
        const qs = ep.segments.filter(s => s.t === 'quiz'), asked = (Array.isArray(r.asked) ? r.asked : []).filter(i => qs[i]);
        if (!asked.length) continue;
        const right = asked.filter((i, n) => qs[i].answer === r.answers?.[n]).length, passed = right === asked.length;
        stmts.push(db.prepare('INSERT INTO attempts (user_id, course_id, episode_id, score, max, passed, counted, integrity, active_sec, duration_sec, pretest, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 1, ?)')
          .bind(u.id, c.id, ep.id, right, asked.length, passed ? 1 : 0, 'ok', Math.round(+r.activeSec || 0), Math.round(+r.activeSec || 0), now()));
        if (passed) stmts.push(db.prepare(`INSERT INTO progress (user_id, course_id, episode_id, best_score, max_score, attempts, passed, passed_at, tested_out) VALUES (?, ?, ?, ?, ?, 1, 1, ?, 1)
          ON CONFLICT(user_id, course_id, episode_id) DO UPDATE SET attempts = attempts + 1, tested_out = CASE WHEN passed = 1 THEN tested_out ELSE 1 END, passed = 1, passed_at = COALESCE(passed_at, excluded.passed_at),
          best_score = CASE WHEN max_score > 0 THEN MAX(best_score, max_score) ELSE excluded.best_score END, max_score = CASE WHEN max_score > 0 THEN max_score ELSE excluded.max_score END`)
          .bind(u.id, c.id, ep.id, right * 20, asked.length * 20, now()));
        out.push({ episodeId: ep.id, right, of: asked.length, passed });
      }
      if (stmts.length) await db.batch(stmts);
      return json({ results: out });
    }
    if (path === '/api/leaderboard' && M === 'GET') {
      // teams (departments), never named people: each person's best score per lesson (0 to 100) plus 150 per finished course,
      // averaged across the team so small teams can win
      const all = await courses(env, request), size = Object.fromEntries(all.map(c => [c.id, c.episodes.length]));
      const { results } = await db.prepare(`SELECT u.id, u.department, p.course_id, p.best_score, p.max_score, p.passed FROM users u LEFT JOIN progress p ON p.user_id = u.id WHERE u.active = 1`).all();
      const people = {};
      for (const r of results) {
        const p = people[r.id] ||= { dept: r.department || 'General', pts: 0, passed: {} };
        if (r.course_id && r.max_score) p.pts += Math.round(r.best_score / r.max_score * 100);
        if (r.course_id && r.passed) p.passed[r.course_id] = (p.passed[r.course_id] || 0) + 1;
      }
      const teams = {};
      for (const p of Object.values(people)) {
        const done = Object.entries(p.passed).filter(([c, n]) => n >= (size[c] || Infinity)).length;
        const t = teams[p.dept] ||= { department: p.dept, people: 0, points: 0, courses: 0 };
        t.people++; t.points += p.pts + done * 150; t.courses += done;
      }
      return json({ teams: Object.values(teams).map(t => ({ department: t.department, people: t.people, points: Math.round(t.points / t.people), coursesPerPerson: +(t.courses / t.people).toFixed(1) })).sort((a, b) => b.points - a.points), mine: u.department });
    }
    if (path === '/api/my/certificates' && M === 'GET') {
      const all = await courses(env, request), prog = await progressMap(db, u.id), by = Object.fromEntries(prog.map(r => [`${r.course_id}/${r.episode_id}`, r]));
      const certificates = [], stmts = [];
      for (const c of all) {
        const rows = c.episodes.map(e => by[`${c.id}/${e.id}`]); if (!rows.every(r => r?.passed)) continue;
        const score = Math.round(rows.reduce((n, r) => n + (r.max_score ? r.best_score / r.max_score : 1), 0) / rows.length * 100);
        const code = certCode(u.email, c.id), completedAt = rows.map(r => r.passed_at).filter(Boolean).sort().pop() || now();
        stmts.push(db.prepare('INSERT OR IGNORE INTO certs (code, user_id, name, course, completed_at) VALUES (?, ?, ?, ?, ?)').bind(code, u.id, u.name, c.title, completedAt));
        certificates.push({ courseId: c.id, title: c.title, code, completedAt, score });
      }
      if (stmts.length) await db.batch(stmts);
      return json({ certificates, name: u.name, org: 'Gole' });
    }
    return fail(404, 'Not found.');
  } catch (e) {
    return fail(e.status || 500, e.status ? e.message : 'Something went wrong on our side. Please try again.');
  }
}

// certificate check works for anyone with the code, signed in or not
export async function verify(env, code) {
  if (!env.DB) return json({ valid: false });
  await ensure(env.DB);
  const r = await env.DB.prepare('SELECT name, course, completed_at FROM certs WHERE code = ?').bind(String(code || '').trim().toUpperCase().slice(0, 20)).first();
  return json(r ? { valid: true, name: r.name, course: r.course, completedAt: r.completed_at, org: 'Gole' } : { valid: false });
}
