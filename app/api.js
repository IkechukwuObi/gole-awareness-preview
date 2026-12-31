// API client. In the self contained demo build (window.SHIELD_DEMO), the same calls are served from the browser.
import { scoreEpisode, assessEngagement } from '../shared/scoring.mjs';
import { makeDemoAdmin, ADMIN_DEMO_PASSWORD, DOMAIN } from './demoadmin.js';

async function call(method, path, body) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method, credentials: 'same-origin',
      headers: { 'x-requested-with': 'shield', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch { const e = new Error('Gole Awareness could not be reached. Check your connection and try again.'); e.status = 0; throw e; }
  let data = null;
  if (res.headers.get('content-type')?.includes('json')) { try { data = await res.json(); } catch { data = null; } }
  if (!res.ok) { const e = new Error(data?.error || `Request failed (${res.status})`); e.status = res.status; throw e; }
  return data;
}

const demo = window.SHIELD_DEMO;
// Demo storage: this browser's localStorage, with an in-memory copy so the demo still works when storage is blocked.
const mem = new Map();
const store = {
  get(k, d) {
    try { const raw = localStorage.getItem('gs-demo-' + k); if (raw !== null) return JSON.parse(raw) ?? d; } catch { /* storage unavailable */ }
    return mem.has(k) ? (mem.get(k) ?? d) : d;
  },
  set(k, v) { mem.set(k, v); try { localStorage.setItem('gs-demo-' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
};

// ---- demo accounts ----
// The self contained demo has no server, so accounts live in this browser only. Passwords are never stored:
// each one is salted and run through PBKDF2 (SHA-256, 150 000 rounds) and only the result is kept.
// Wrong passwords are counted per email and sign in pauses for 5 minutes after 5 in a row.
// On Gole's cloud the server does all of this instead (with Entra ID SSO and MFA), and nothing here is trusted.
const MIN_PW = 12, MAX_FAILS = 5, LOCK_MS = 5 * 60 * 1000, SESSION_MS = 12 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
const fieldError = (field, message, status = 400) => { const e = new Error(message); e.field = field; e.status = status; return e; };
const norm = email => String(email || '').trim().toLowerCase();
function fnv(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0; return h; }
function newSalt() {
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < b.length; i++) b[i] = Math.random() * 256 | 0;
  return hex(b);
}
async function hashPw(pw, salt) {
  if (globalThis.crypto?.subtle) {
    const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    return 'p2:' + hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 }, key, 256));
  }
  let h = salt + pw; for (let r = 0; r < 4000; r++) h = fnv(h + r + salt).toString(16) + h.slice(0, 64); // fallback where Web Crypto is missing
  return 'f1:' + h.slice(0, 64);
}
function sameHash(a, b) { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }
const accounts = () => store.get('accounts', {});
function checkEmail(email) {
  if (!email) throw fieldError('email', 'Enter your work email address.');
  if (!EMAIL_RE.test(email) || email.length > 254) throw fieldError('email', 'That does not look like a valid email address. Check it and try again.');
}
function checkNewPassword(pw, email, field = 'password') {
  if (!pw) throw fieldError(field, 'Choose a password.');
  if (pw.length < MIN_PW) throw fieldError(field, `Use at least ${MIN_PW} characters. Four random words works well.`);
  if (pw.length > 200) throw fieldError(field, 'That password is too long. Use 200 characters or fewer.');
  if (norm(pw) === email || (email && norm(pw).includes(email.split('@')[0]) && email.split('@')[0].length > 3)) throw fieldError(field, 'Do not use your email address in your password.');
  if (/^(.)\1+$/.test(pw) || /^(?:password|qwerty|123456|letmein|welcome)/i.test(pw)) throw fieldError(field, 'That password is too easy to guess. Try four random words.');
}
function throttleState(email) { const t = store.get('throttle', {})[email]; return t && t.until > Date.now() ? t : null; }
function noteFail(email) {
  const all = store.get('throttle', {}), prev = all[email], t = prev && !(prev.until && prev.until <= Date.now()) ? prev : { n: 0, until: 0 };
  t.n = (t.n || 0) + 1; if (t.n >= MAX_FAILS) { t.until = Date.now() + LOCK_MS; t.n = 0; }
  all[email] = t; store.set('throttle', all); return t;
}
function clearFails(email) { const all = store.get('throttle', {}); delete all[email]; store.set('throttle', all); }
function startSession(acct) {
  store.set('user', { v: 2, id: 'u-' + fnv(acct.email).toString(36), email: acct.email, name: acct.name, department: acct.department || 'General', role: acct.role === 'admin' ? 'admin' : 'learner', track: acct.track || 'all', must_change_password: Boolean(acct.must_change_password), exp: Date.now() + SESSION_MS });
  const all = accounts(); if (all[acct.email]) { all[acct.email].last_login_at = new Date().toISOString(); store.set('accounts', all); }
}
function currentUser() {
  const u = store.get('user', null);
  const acct = u && accounts()[u.email];
  if (!u || u.v !== 2 || !(u.exp > Date.now()) || !acct || acct.active === false) { const e = new Error('Please sign in.'); e.status = 401; throw e; }
  // role and name always come from the account, so an admin's change takes effect at once
  return { ...u, name: acct.name, role: acct.role === 'admin' ? 'admin' : 'learner', track: acct.track || u.track, department: acct.department || u.department, must_change_password: Boolean(acct.must_change_password) };
}
const progressKey = () => 'progress:' + currentUser().email;
const ADMIN_EMAIL = 'admin@' + DOMAIN;
const demoAdmin = demo ? makeDemoAdmin({ store, demo, accounts, saveAccounts: a => store.set('accounts', a), currentUser, hashPw, newSalt, fieldError, adminEmail: ADMIN_EMAIL }) : null;
const certCode = (email, courseId) => { const h = (fnv(email + '|' + courseId) * 2654435761 >>> 0).toString(36).toUpperCase().padStart(7, '0'); return `GA-${h.slice(0, 4)}-${h.slice(4, 7)}${(fnv(courseId) % 36).toString(36).toUpperCase()}`; };

// Accounts on the server: when the site's Worker has its SQL database (Cloudflare D1), sign up, sign in, progress,
// scores, certificates and the leaderboard all go to it, so an account works on any phone or browser and survives a
// cleared browser. The session is an HttpOnly cookie the page cannot read. Without the server (a local copy, or before
// the database exists) the same calls fall back to this browser, as before. The demo administrator stays local.
let serverP = null;
const server = () => (serverP ||= fetch('/api/auth/status', { credentials: 'same-origin', headers: { 'x-requested-with': 'shield' } })
  .then(r => r.ok).catch(() => false));
let adminLocal = false;  // set while the demo administrator is signed in (that account lives in this browser only)
try { adminLocal = sessionStorage.getItem('gs-admin-local') === '1'; } catch { /* storage unavailable */ }
const setAdminLocal = v => { adminLocal = v; try { v ? sessionStorage.setItem('gs-admin-local', '1') : sessionStorage.removeItem('gs-admin-local'); } catch { /* */ } };
const viaServer = async () => !adminLocal && await server();
const rethrow = e => { if (e.status === 400 || e.status === 409 || e.status === 401) e.field = e.field ?? ''; throw e; };
async function callF(method, path, body) {
  try { return await call(method, path, body); } catch (e) { return rethrow(e); }
}

const local = demo ? {
  config: async () => ({ orgName: 'Gole', org: { slug: 'gole', name: 'Gole' }, audiences: demo.audiences, entra: false, localLogin: true, demo: true, register: true, minPassword: MIN_PW, demoAdmin: { email: ADMIN_EMAIL, password: ADMIN_DEMO_PASSWORD } }),
  me: async () => ({ user: currentUser() }),
  login: async (rawEmail, password) => {
    const email = norm(rawEmail);
    checkEmail(email);
    if (!password) throw fieldError('password', 'Enter your password.');
    if (email === ADMIN_EMAIL) await demoAdmin.seedAdmin();
    const locked = throttleState(email);
    if (locked) throw fieldError('', `Too many wrong attempts. For your security, sign in for this email is paused for ${Math.ceil((locked.until - Date.now()) / 60000)} more minute${locked.until - Date.now() > 60000 ? 's' : ''}.`, 429);
    const acct = accounts()[email];
    const ok = acct ? sameHash(await hashPw(password, acct.salt), acct.hash) : (await hashPw(password, 'no-account'), false);
    if (ok && acct.active === false) throw fieldError('', 'This account has been deactivated. Ask your administrator.', 403);
    if (!ok) {
      const t = noteFail(email);
      if (t.until > Date.now()) throw fieldError('', 'Too many wrong attempts. For your security, sign in for this email is paused for 5 minutes.', 429);
      throw fieldError('', `Email or password is incorrect.${acct ? '' : ' New here? Choose Create account.'}`, 401);
    }
    clearFails(email); startSession(acct);
    return { ok: true };
  },
  register: async ({ name, email: rawEmail, password, confirm }) => {
    const email = norm(rawEmail), cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2) throw fieldError('name', 'Enter your full name. It appears on your certificates.');
    if (cleanName.length > 80) throw fieldError('name', 'Use 80 characters or fewer for your name.');
    checkEmail(email);
    checkNewPassword(password, email);
    if (password !== confirm) throw fieldError('confirm', 'The two passwords do not match.');
    const all = accounts();
    if (all[email]) throw fieldError('email', 'An account with this email already exists. Sign in instead.', 409);
    const salt = newSalt();
    if (email === ADMIN_EMAIL) throw fieldError('email', 'This address is reserved for the demo administrator. Sign in with the details shown below.', 409);
    all[email] = { email, name: cleanName, salt, hash: await hashPw(password, salt), track: 'all', role: 'learner', created_at: new Date().toISOString() };
    const first = Object.keys(all).length === 1, legacy = store.get('progress', null);
    store.set('accounts', all);
    if (first && legacy && typeof legacy === 'object') store.set('progress:' + email, legacy); // keep progress from the earlier, unverified demo
    startSession(all[email]);
    return { ok: true };
  },
  setTrack: async track => {
    const u = currentUser(), all = accounts();
    if (all[u.email]) { all[u.email].track = track; store.set('accounts', all); }
    store.set('user', { ...u, track }); return { ok: true, track };
  },
  logout: async () => { store.set('user', null); return { ok: true }; },
  courses: async () => demo.courses,
  progress: async () => ({ progress: Object.values(store.get(progressKey(), {})) }),
  submit: async (courseId, episodeId, answers, telemetry) => {
    const key = progressKey();
    const ep = demo.courses.find(c => c.id === courseId).episodes.find(e => e.id === episodeId);
    const eng = assessEngagement(ep, telemetry), raw = scoreEpisode(ep, answers), result = { ...raw, passed: raw.passed && eng.integrity !== 'rushed' }, all = store.get(key, {}), k = `${courseId}/${episodeId}`, old = all[k];
    all[k] = { course_id: courseId, episode_id: episodeId, best_score: Math.max(old?.best_score || 0, result.score), max_score: result.max, attempts: (old?.attempts || 0) + 1, passed: Boolean(old?.passed || result.passed), passed_at: old?.passed_at || (result.passed ? new Date().toISOString() : null) };
    store.set(key, all);
    const email = currentUser().email, log = store.get('attempts:' + email, []);
    log.push({ created_at: new Date().toISOString(), course_id: courseId, episode_id: episodeId, score: result.score, max: result.max, passed: result.passed, counted: eng.integrity !== 'rushed', integrity: eng.integrity, integrity_reasons: eng.reasons || [], active_sec: eng.activeSec || 0, duration_sec: eng.durationSec || 0 });
    store.set('attempts:' + email, log.slice(-300));
    return { result, engagement: { ...eng, counted: eng.integrity !== 'rushed' } };
  },
  changePassword: async (current, next) => {
    const u = currentUser(), all = accounts(), acct = all[u.email];
    if (!current) throw fieldError('current', 'Enter your current password.');
    if (!sameHash(await hashPw(current, acct.salt), acct.hash)) throw fieldError('current', 'Your current password is not correct.', 401);
    checkNewPassword(next, u.email, 'next');
    if (next === current) throw fieldError('next', 'Choose a password you have not used here before.');
    acct.salt = newSalt(); acct.hash = await hashPw(next, acct.salt); acct.changed_at = new Date().toISOString(); delete acct.must_change_password;
    store.set('accounts', all); return { ok: true };
  },
  myAssignments: async () => ({ assignments: demoAdmin.myAssignments() }),
  leaderboard: async () => demoAdmin.leaderboard(),
  // Pre-test: a learner who answers every question for an episode correctly tests out of it. The episode is
  // recorded as passed and marked tested_out, so reports can tell it apart from a played episode.
  testOut: async (courseId, results) => {
    const key = progressKey(), all = store.get(key, {}), c = demo.courses.find(x => x.id === courseId), now = new Date().toISOString();
    if (!c) throw fieldError('', 'That course was not found.', 404);
    const email = currentUser().email, log = store.get('attempts:' + email, []), out = [];
    for (const r of results || []) {
      const ep = c.episodes.find(e => e.id === r.episodeId); if (!ep) continue;
      const qs = ep.segments.filter(s => s.t === 'quiz'), asked = (r.asked || []).filter(i => qs[i]);
      if (!asked.length) continue;
      const right = asked.filter((i, n) => qs[i].answer === r.answers?.[n]).length, passed = right === asked.length;
      log.push({ created_at: now, course_id: courseId, episode_id: ep.id, score: right, max: asked.length, passed, counted: true, integrity: 'ok', integrity_reasons: [], active_sec: r.activeSec || 0, duration_sec: r.activeSec || 0, pretest: true });
      if (passed) {
        const k = `${courseId}/${ep.id}`, old = all[k];
        if (!old?.passed) all[k] = { course_id: courseId, episode_id: ep.id, best_score: old?.max_score ? old.max_score : right * 20, max_score: old?.max_score || asked.length * 20, attempts: (old?.attempts || 0) + 1, passed: true, passed_at: now, tested_out: true };
      }
      out.push({ episodeId: ep.id, right, of: asked.length, passed });
    }
    store.set(key, all); store.set('attempts:' + email, log.slice(-300));
    return { results: out };
  },
  certificates: async () => {
    const u = currentUser(), prog = store.get(progressKey(), {}), registry = store.get('certs', {}), certificates = [];
    for (const c of demo.courses) {
      const rows = c.episodes.map(e => prog[`${c.id}/${e.id}`]);
      if (!rows.every(r => r?.passed)) continue;
      const score = Math.round(rows.reduce((n, r) => n + (r.max_score ? r.best_score / r.max_score : 1), 0) / rows.length * 100);
      const code = certCode(u.email, c.id), completedAt = registry[code]?.completedAt || rows.map(r => r.passed_at).filter(Boolean).sort().pop() || new Date().toISOString();
      registry[code] = { name: u.name, course: c.title, completedAt, org: 'Gole' };
      certificates.push({ courseId: c.id, title: c.title, code, completedAt, score });
    }
    store.set('certs', registry);
    return { certificates, name: u.name, org: 'Gole' };
  },
  verify: async code => { const r = store.get('certs', {})[String(code || '').trim().toUpperCase()]; return r ? { valid: true, ...r, local: true } : { valid: false, local: true }; },
  admin: demoAdmin.api
} : null;

const hosted = {
  config: () => call('GET', '/config'),
  me: () => call('GET', '/me'),
  login: (email, password) => call('POST', '/auth/login', { email, password }),
  logout: () => call('POST', '/auth/logout'),
  courses: () => call('GET', '/courses'),
  progress: () => call('GET', '/progress'),
  submit: (courseId, episodeId, answers, telemetry) => call('POST', '/progress', { courseId, episodeId, answers, telemetry }),
  leaderboard: () => call('GET', '/leaderboard'),
  myAssignments: () => call('GET', '/my/assignments'),
  certificates: () => call('GET', '/my/certificates'),
  verify: code => call('GET', `/verify/${encodeURIComponent(code)}`),
  changePassword: (current, next) => call('POST', '/me/password', { current, next }),
  setTrack: track => call('POST', '/me/track', { track }),
  admin: {
    overview: () => call('GET', '/admin/overview'),
    users: () => call('GET', '/admin/users'),
    createUser: u => call('POST', '/admin/users', u),
    updateUser: (id, patch) => call('PATCH', `/admin/users/${encodeURIComponent(id)}`, patch),
    resetPassword: id => call('POST', `/admin/users/${encodeURIComponent(id)}/reset-password`),
    audit: () => call('GET', '/admin/audit'),
    tracking: dept => call('GET', '/admin/tracking' + (dept ? `?department=${encodeURIComponent(dept)}` : '')),
    detail: id => call('GET', `/admin/users/${encodeURIComponent(id)}/detail`),
    remind: id => call('POST', `/admin/users/${encodeURIComponent(id)}/remind`),
    assignments: () => call('GET', '/admin/assignments'),
    createAssignment: b => call('POST', '/admin/assignments', b),
    toggleAssignment: (id, active) => call('PATCH', `/admin/assignments/${encodeURIComponent(id)}`, { active }),
    updateRow: (id, b) => call('PATCH', `/admin/user-assignments/${encodeURIComponent(id)}`, b),
    notifications: () => call('GET', '/admin/notifications'),
    settings: () => call('GET', '/admin/settings'),
    saveSettings: b => call('PUT', '/admin/settings', b),
    testEmail: () => call('POST', '/admin/settings/test-email'),
    runEngine: () => call('POST', '/admin/run-engine', { force: true }),
    importUsers: csv => call('POST', '/admin/users/import', { csv })
  }
};

// field errors from the server carry the field name, the same as the local checks
async function call2(method, path, body) {
  try { return await call(method, path, body); } catch (e) { throw e; }
}
export const api = !demo ? hosted : {
  ...local,
  config: async () => ({ ...(await local.config()), server: await server(), demoAdmin: null }),
  me: async () => (await viaServer() ? call2('GET', '/me') : local.me()),
  login: async (email, password) => {
    if (norm(email) === ADMIN_EMAIL) { const r = await local.login(email, password); setAdminLocal(true); return r; }
    setAdminLocal(false);
    return (await server()) ? serverCall('POST', '/auth/login', { email, password }) : local.login(email, password);
  },
  register: async b => ((await server()) && !(setAdminLocal(false))) ? serverCall('POST', '/auth/register', b) : local.register(b),
  logout: async () => { if (adminLocal) { setAdminLocal(false); return local.logout(); } return (await server()) ? call2('POST', '/auth/logout') : local.logout(); },
  setTrack: async t => (await viaServer() ? call2('POST', '/me/track', { track: t }) : local.setTrack(t)),
  changePassword: async (current, next) => (await viaServer() ? serverCall('POST', '/me/password', { current, next }) : local.changePassword(current, next)),
  progress: async () => (await viaServer() ? call2('GET', '/progress') : local.progress()),
  submit: async (courseId, episodeId, answers, telemetry) => (await viaServer() ? call2('POST', '/progress', { courseId, episodeId, answers, telemetry }) : local.submit(courseId, episodeId, answers, telemetry)),
  testOut: async (courseId, results) => (await viaServer() ? call2('POST', '/pretest', { courseId, results }) : local.testOut(courseId, results)),
  leaderboard: async () => (await viaServer() ? call2('GET', '/leaderboard') : local.leaderboard()),
  certificates: async () => (await viaServer() ? call2('GET', '/my/certificates') : local.certificates()),
  verify: async code => ((await server()) ? call2('GET', `/verify/${encodeURIComponent(code)}`).then(r => (r.valid ? r : local.verify(code))) : local.verify(code)),
  myAssignments: async () => (await viaServer() ? { assignments: [] } : local.myAssignments())
};
// the server names the field a problem is in (email, password, confirm, name, current, next), like the local checks do
async function serverCall(method, path, body) {
  let res;
  try { res = await fetch('/api' + path, { method, credentials: 'same-origin', headers: { 'x-requested-with': 'shield', 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { const e = new Error('Gole Awareness could not be reached. Check your connection and try again.'); e.status = 0; throw e; }
  let data = null; try { data = await res.json(); } catch { data = null; }
  if (!res.ok) { const e = new Error(data?.error || `Request failed (${res.status})`); e.status = res.status; e.field = data?.field || ''; throw e; }
  return data;
}
