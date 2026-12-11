// Admin console for the self contained demo build. A sample organisation is generated once in this browser and
// every change an admin makes is kept here too. Real accounts created on the sign in page join the same
// organisation, so assignments, reminders and tracking also work for them. On Gole's cloud the server does this.
const DAY = 864e5;
const PEOPLE = [
  ['Thandi Mokoena', 'Finance', 'Financial Manager', 'finance'], ['Sipho Ndlovu', 'Finance', 'Accounts Payable Clerk', 'finance'],
  ['Ayesha Patel', 'Finance', 'Payroll Administrator', 'finance'], ['Johan Botha', 'Executive', 'Chief Operating Officer', 'exec'],
  ['Nomvula Khumalo', 'Executive', 'Chief Executive Officer', 'exec'], ['Kagiso Molefe', 'IT', 'Systems Engineer', 'engineer'],
  ['Ruan Pretorius', 'IT', 'Cloud Engineer', 'engineer'], ['Priya Naidoo', 'IT', 'Service Desk Lead', 'engineer'],
  ['Lerato Dlamini', 'HR', 'HR Business Partner', 'hr'], ['Fatima Davids', 'HR', 'Recruiter', 'hr'],
  ['Themba Nkosi', 'Sales', 'Account Executive', 'sales'], ['Chantal Jacobs', 'Sales', 'Sales Manager', 'manager'],
  ['Bongani Zulu', 'Sales', 'Pre-sales Consultant', 'presales'], ['Naledi Sithole', 'Marketing', 'Marketing Lead', 'marketing'],
  ['Craig Peters', 'Marketing', 'Social Media Specialist', 'marketing'], ['Zanele Mthembu', 'Operations', 'Operations Manager', 'manager'],
  ['Tshepo Maseko', 'Operations', 'Dispatch Coordinator', 'frontline'], ['Annelie Steyn', 'Operations', 'Site Supervisor', 'frontline'],
  ['Mpho Radebe', 'Customer Service', 'Contact Centre Agent', 'frontline'], ['Sibusiso Cele', 'Customer Service', 'Contact Centre Agent', 'frontline'],
  ['Nadia Hendricks', 'Customer Service', 'Team Leader', 'manager'], ['Vusi Shabalala', 'Operations', 'Driver', 'frontline'],
  ['Kabelo Tau', 'IT', 'Junior Developer', 'engineer'], ['Refilwe Moloi', 'Finance', 'Credit Controller', 'finance'],
  ['Dineo Phiri', 'Legal', 'Compliance Officer', 'all'], ['Pieter van der Merwe', 'Legal', 'Legal Advisor', 'all'],
  ['Lindiwe Mahlangu', 'Customer Service', 'Contact Centre Agent', 'frontline'], ['Karabo Mokoena', 'Sales', 'Sales Administrator', 'sales']
];
const MANAGERS = { Finance: 'thandi.mokoena', Executive: 'nomvula.khumalo', IT: 'kagiso.molefe', HR: 'lerato.dlamini', Sales: 'chantal.jacobs', Marketing: 'naledi.sithole', Operations: 'zanele.mthembu', 'Customer Service': 'nadia.hendricks', Legal: 'johan.botha' };
export const DOMAIN = 'demo.gole.africa';
const mail = n => n.toLowerCase().replace(/[^a-z ]/g, '').trim().replace(/\s+/g, '.') + '@' + DOMAIN;
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const iso = ms => new Date(ms).toISOString();

export function makeDemoAdmin({ store, demo, accounts, saveAccounts, currentUser, hashPw, newSalt, fieldError, adminEmail }) {
  const courses = demo.courses, byId = new Map(courses.map(c => [c.id, c]));
  const fail = (msg, status = 400) => { const e = new Error(msg); e.status = status; return e; };
  const requireAdmin = () => { const u = currentUser(); if (u.role !== 'admin') throw fail('Only administrators can do that.', 403); return u; };

  function seed() {
    const now = Date.now(), r = rng(20261210), org = { v: 1, created: now, users: [], assignments: [], rows: [], prog: {}, attempts: [], notifications: [], audit: [], seq: 1,
      settings: { reminders: { onAssign: true, beforeDays: [7, 2], dueDay: true, overdueEveryDays: 3, escalateAfterDays: [7, 14] }, quietHours: { enabled: true, start: 8, end: 17, weekdaysOnly: true }, enforceIntegrity: true, digest: { enabled: false, hour: 9 } } };
    const core = ['phishing', 'voice-sms', 'passwords', 'ransomware', 'popia', 'incident'];
    PEOPLE.forEach(([name, department, job_title, track], i) => {
      const joined = i >= PEOPLE.length - 3 ? now - (4 + i % 5) * DAY : now - (120 + Math.floor(r() * 400)) * DAY;
      org.users.push({ id: 'p' + (i + 1), email: mail(name), name, department, job_title, track, track_set: track !== 'all' ? track : null, manager_email: MANAGERS[department] && mail(MANAGERS[department].replace('.', ' ')) !== mail(name) ? MANAGERS[department] + '@' + DOMAIN : null,
        role: 'learner', active: i !== 21, sso: true, created_at: iso(joined), last_login_at: r() < .9 ? iso(now - Math.floor(r() * 20 * DAY)) : null });
    });
    org.assignments.push(
      { id: 'a1', name: '2026 annual security awareness', course_ids: core, target_type: 'all', target_value: null, due_days: 45, recurring_months: 12, active: true, created_at: iso(now - 38 * DAY) },
      { id: 'a2', name: 'Payment fraud for finance and executives', course_ids: ['finance', 'leaders'], target_type: 'track', target_value: 'finance', due_days: 21, recurring_months: null, active: true, created_at: iso(now - 30 * DAY) },
      { id: 'a3', name: 'New joiner induction', course_ids: ['phishing', 'passwords', 'physical'], target_type: 'new_joiners', target_value: null, due_days: 14, recurring_months: null, active: true, created_at: iso(now - 90 * DAY) });
    org.seq = 4;
    applyAssignments(org, now);
    // progress and attempts
    for (const u of org.users) {
      const keen = .5 + r() * .6; org.prog[u.id] = {};
      for (const c of courses) {
        const assigned = org.rows.some(x => x.user_id === u.id && x.course_id === c.id);
        if (!assigned && r() > .25) continue;
        const L = c.episodes.length, n = r() < (assigned ? keen * .85 : keen * .3) ? L : Math.floor(r() * L);
        if (!n && r() > .5) continue;
        let time = 0, rushed = false;
        for (let k = 0; k < c.episodes.length; k++) {
          const tries = k < n ? 1 + (r() < .3 ? 1 : 0) : (r() < .35 ? 1 : 0);
          for (let t = 0; t < tries; t++) {
            const pass = k < n && t === tries - 1, rush = !pass && r() < .06, dist = !rush && r() < .03;
            const active = Math.round((rush ? 60 + r() * 90 : 260 + r() * 360)), at = now - Math.floor(r() * 34 * DAY);
            const pct = pass ? 72 + Math.floor(r() * 29) : rush ? 70 + Math.floor(r() * 25) : 35 + Math.floor(r() * 34);
            org.attempts.push([u.id, c.id, k, pct, pass ? 1 : 0, rush ? 0 : 1, rush ? 1 : dist ? 2 : 0, active, Math.round(active * (dist ? 2.8 : 1.15)), at, !pass && !rush ? 1 : 0]);
            time += active; if (t === tries - 1) rushed = rush;
          }
        }
        org.prog[u.id][c.id] = { passed: n, timeSec: time, rushed, at: iso(now - Math.floor(r() * 30 * DAY)) };
      }
    }
    for (const row of org.rows) {
      const p = org.prog[row.user_id]?.[row.course_id], c = byId.get(row.course_id);
      if (p && p.passed === c.episodes.length) row.completed_at = p.at;
    }
    org.rows.find(x => x.user_id === 'p9' && x.course_id === 'ransomware' && !x.completed_at) && (org.rows.find(x => x.user_id === 'p9' && x.course_id === 'ransomware').exempt = true);
    for (const row of org.rows.filter(x => !x.completed_at && !x.exempt && Date.parse(x.due_at) < now).slice(0, 14)) {
      const u = org.users.find(x => x.id === row.user_id);
      org.notifications.push({ created_at: iso(Date.parse(row.due_at) + DAY * (1 + Math.floor(r() * 3))), kind: 'overdue', user_id: u.id, to_address: u.email, name: u.name, subject: `Overdue: ${byId.get(row.course_id).title}`, channel: 'email', status: 'logged' });
    }
    for (const a of org.assignments) org.audit.push({ at: a.created_at, actor: adminEmail, action: 'assignment_created', target: a.name, ip: '196.22.142.10' });
    org.audit.push({ at: iso(now - 37 * DAY), actor: adminEmail, action: 'users_imported', target: `${PEOPLE.length} people from HR export`, ip: '196.22.142.10' });
    org.audit.push({ at: iso(now - 12 * DAY), actor: adminEmail, action: 'settings_updated', target: 'reminders', ip: '196.22.142.10' });
    org.notifications.sort((a, b) => b.created_at.localeCompare(a.created_at)); org.audit.sort((a, b) => b.at.localeCompare(a.at));
    return org;
  }

  function matches(a, u) {
    if (!u.active) return false;
    if (a.target_type === 'all') return true;
    if (a.target_type === 'department') return (u.department || '').toLowerCase() === String(a.target_value || '').toLowerCase();
    if (a.target_type === 'user') return u.email === String(a.target_value || '').toLowerCase();
    if (a.target_type === 'track') return u.track === a.target_value || (a.target_value === 'finance' && u.track === 'exec');
    if (a.target_type === 'new_joiners') return Date.parse(u.created_at) >= Date.parse(a.created_at);
    return false;
  }
  function applyAssignments(org, now = Date.now()) {
    let created = 0;
    // Someone who already had training and now matches a new rule (a role or department change) gets the full window from today,
    // so a role switch never makes courses overdue at once. First time rows keep their historic dates.
    const had = new Set(org.rows.map(x => x.user_id));
    for (const a of org.assignments.filter(x => x.active)) for (const u of org.users) {
      if (!matches(a, u)) continue;
      for (const cid of a.course_ids) {
        if (org.rows.some(x => x.user_id === u.id && x.course_id === cid && x.assignment_id === a.id)) continue;
        const start = Math.max(Date.parse(a.created_at), Date.parse(u.created_at), had.has(u.id) ? now : 0);
        org.rows.push({ id: 'r' + (org.seq++), user_id: u.id, assignment_id: a.id, course_id: cid, due_at: iso(start + a.due_days * DAY), completed_at: null, exempt: false, cycle: 1 });
        created++;
      }
    }
    return created;
  }
  // Real demo accounts join the organisation; their progress comes from their own record.
  function load() {
    let org = store.get('org', null);
    if (!org || org.v !== 1) org = seed();
    const acc = accounts();
    for (const a of Object.values(acc)) {
      let u = org.users.find(x => x.email === a.email);
      if (!u) { u = { id: 'u' + (org.seq++), email: a.email, name: a.name, department: a.department || 'Unassigned', job_title: '', track: a.track || 'all', track_set: null, manager_email: null, role: a.role || 'learner', active: a.active !== false, sso: false, created_at: a.created_at || iso(Date.now()), last_login_at: a.last_login_at || null }; org.users.push(u); }
      u.account = true; u.sso = false; u.name = a.name; u.role = a.role || u.role; u.track = a.track || u.track; u.last_login_at = a.last_login_at || u.last_login_at; u.active = a.active !== false;
    }
    applyAssignments(org);
    return org;
  }
  const save = org => store.set('org', org);
  function progOf(org, u) {
    if (!u.account) return org.prog[u.id] || {};
    const raw = store.get('progress:' + u.email, {}), out = {}, log = store.get('attempts:' + u.email, []);
    for (const c of courses) {
      const rows = c.episodes.map(e => raw[`${c.id}/${e.id}`]).filter(Boolean);
      if (!rows.length) continue;
      const mine = log.filter(a => a.course_id === c.id);
      out[c.id] = { passed: rows.filter(x => x.passed).length, timeSec: mine.reduce((n, a) => n + (a.active_sec || 0), 0), rushed: mine.at(-1)?.integrity === 'rushed', at: rows.map(x => x.passed_at).filter(Boolean).sort().pop() };
    }
    return out;
  }
  function statusOf(org, row, prog) {
    const c = byId.get(row.course_id), p = prog[row.course_id], done = row.completed_at || (p && p.passed === c.episodes.length ? p.at || iso(Date.now()) : null);
    if (done) return { status: 'done', done };
    if (row.exempt) return { status: 'exempt' };
    if (Date.parse(row.due_at) < Date.now()) return { status: 'overdue' };
    return { status: p?.passed ? 'in_progress' : 'not_started' };
  }
  function attemptsOf(org, u) {
    if (u.account) return store.get('attempts:' + u.email, []).slice().reverse().map(a => ({ ...a, episode: byId.get(a.course_id)?.episodes.find(e => e.id === a.episode_id)?.title, course: byId.get(a.course_id)?.title }));
    return org.attempts.filter(a => a[0] === u.id).sort((a, b) => b[9] - a[9]).map(a => {
      const c = byId.get(a[1]), e = c.episodes[a[2]];
      return { created_at: iso(a[9]), course_id: c.id, course: c.title, episode_id: e.id, episode: e.title, score: Math.round(a[3] / 10), max: 10, passed: Boolean(a[4] || (a[6] === 1 && a[3] >= 70)), counted: Boolean(a[5]), integrity: ['ok', 'rushed', 'distracted'][a[6]], integrity_reasons: a[6] === 1 ? ['Finished far faster than the content can be read'] : a[6] === 2 ? ['The page was in the background for most of the episode'] : [], active_sec: a[7], duration_sec: a[8] };
    });
  }
  const audit = (org, action, target) => { org.audit.unshift({ at: iso(Date.now()), actor: currentUser().email, action, target, ip: 'this browser' }); org.audit.length = Math.min(org.audit.length, 300); };
  const logNote = (org, u, kind, subject) => { org.notifications.unshift({ created_at: iso(Date.now()), kind, user_id: u.id, to_address: u.email, name: u.name, subject, channel: 'email', status: 'logged' }); org.notifications.length = Math.min(org.notifications.length, 400); };
  const totalEpisodes = courses.reduce((n, c) => n + c.episodes.length, 0);

  function trackingData(org, dept) {
    const users = org.users.filter(u => u.active && (!dept || u.department === dept));
    const rows = users.map(u => {
      const prog = progOf(org, u), mine = org.rows.filter(x => x.user_id === u.id), cells = {};
      let done = 0, overdue = 0, assigned = 0;
      for (const row of mine) {
        if (cells[row.course_id]) continue;
        const s = statusOf(org, row, prog), p = prog[row.course_id], c = byId.get(row.course_id);
        cells[row.course_id] = { status: s.status, passed: p?.passed || 0, of: c.episodes.length, due: row.due_at, time: p?.timeSec || 0, rushed: Boolean(p?.rushed) };
        assigned++; if (s.status === 'done') done++; if (s.status === 'overdue') overdue++;
      }
      const atts = u.account ? store.get('attempts:' + u.email, []).filter(a => a.integrity !== 'ok').length : org.attempts.filter(a => a[0] === u.id && a[6]).length;
      return { id: u.id, name: u.name, email: u.email, department: u.department, assigned, done, overdue, cells, timeSec: Object.values(prog).reduce((n, p) => n + (p.timeSec || 0), 0), integrityFlags: atts };
    });
    return { courses: courses.map(c => ({ id: c.id, title: c.title, accent: c.accent, audiences: c.audiences })), departments: [...new Set(org.users.map(u => u.department))].sort(), rows };
  }

  return {
    seedAdmin: async () => {
      const acc = accounts();
      if (acc[adminEmail]) return;
      const salt = newSalt();
      acc[adminEmail] = { email: adminEmail, name: 'Gole Admin (demo)', salt, hash: await hashPw(ADMIN_DEMO_PASSWORD, salt), role: 'admin', track: 'all', department: 'IT', created_at: iso(Date.now() - 200 * DAY) };
      saveAccounts(acc);
    },
    // Team leaderboard: departments, never named people. Points per person are the best score on each episode
    // (0 to 100) plus 150 for each finished course, averaged across the team so small teams can win.
    leaderboard: () => {
      const u = currentUser(), org = load(), active = org.users.filter(x => x.active), teams = {};
      for (const p of active) {
        let pts = 0;
        if (p.account) {
          const raw = store.get('progress:' + p.email, {});
          for (const r of Object.values(raw)) if (r?.max_score) pts += Math.round(r.best_score / r.max_score * 100);
        } else {
          const best = new Map();
          for (const a of org.attempts) if (a[0] === p.id && a[5]) best.set(a[1] + '/' + a[2], Math.max(best.get(a[1] + '/' + a[2]) || 0, a[3]));
          for (const v of best.values()) pts += v;
        }
        const prog = progOf(org, p);
        const done = courses.filter(c => prog[c.id]?.passed === c.episodes.length).length; pts += done * 150;
        const t = teams[p.department || 'Unassigned'] ||= { department: p.department || 'Unassigned', people: 0, points: 0, courses: 0 };
        t.people++; t.points += pts; t.courses += done;
      }
      const me = org.users.find(x => x.email === u.email);
      save(org);
      return { teams: Object.values(teams).map(t => ({ department: t.department, people: t.people, points: Math.round(t.points / t.people), coursesPerPerson: +(t.courses / t.people).toFixed(1) })).sort((a, b) => b.points - a.points), mine: me?.department || u.department || null };
    },
    myAssignments: () => {
      const u = currentUser(), org = store.get('org', null) ? load() : null;
      if (!org) return [];
      const me = org.users.find(x => x.email === u.email); if (!me) return [];
      save(org);
      const prog = progOf(org, me);
      return org.rows.filter(x => x.user_id === me.id).map(row => { const s = statusOf(org, row, prog); return { course_id: row.course_id, due_at: row.due_at, completed_at: s.done || null, exempt: row.exempt }; });
    },
    api: {
      overview: async () => {
        requireAdmin(); const org = load(); save(org); const now = Date.now();
        const active = org.users.filter(u => u.active), progs = new Map(active.map(u => [u.id, progOf(org, u)]));
        let assigned = 0, completed = 0, overdue = 0; const overdueP = new Set(), deptAgg = {};
        for (const row of org.rows) {
          const u = active.find(x => x.id === row.user_id); if (!u || row.exempt) continue;
          const s = statusOf(org, row, progs.get(u.id)); assigned++;
          const d = deptAgg[u.department] ||= { users: new Set(), a: 0, c: 0 }; d.users.add(u.id); d.a++;
          if (s.status === 'done') { completed++; d.c++; } if (s.status === 'overdue') { overdue++; overdueP.add(u.id); }
        }
        const allAtt = [...org.attempts.filter(a => active.some(u => u.id === a[0]))];
        const weak = new Map();
        for (const a of allAtt) { if (now - a[9] > 180 * DAY) continue; const k = a[1] + '/' + a[2], w = weak.get(k) || { n: 0, bad: 0, c: a[1], e: a[2] }; w.n++; w.bad += a[10]; weak.set(k, w); }
        return {
          compliance: assigned ? Math.round(completed / assigned * 100) : null, assigned, overdue, overduePeople: overdueP.size,
          flaggedAttempts: allAtt.filter(a => a[6] && now - a[9] < 30 * DAY).length + active.filter(u => u.account).reduce((n, u) => n + store.get('attempts:' + u.email, []).filter(a => a.integrity !== 'ok').length, 0),
          users: active.length, fullyTrained: active.filter(u => courses.every(c => progs.get(u.id)[c.id]?.passed === c.episodes.length)).length,
          perCourse: courses.map(c => ({ title: c.title, accent: c.accent, rate: Math.round(active.filter(u => progs.get(u.id)[c.id]?.passed === c.episodes.length).length / Math.max(1, active.length) * 100) })),
          perDepartment: Object.entries(deptAgg).map(([department, d]) => ({ department, users: d.users.size, completion: Math.round(d.c / d.a * 100) })).sort((a, b) => a.completion - b.completion),
          weakSpots: [...weak.values()].filter(w => w.n >= 3 && w.bad).map(w => ({ episode: byId.get(w.c).episodes[w.e].title, course: byId.get(w.c).title, attempts: w.n, wrongRate: Math.round(w.bad / w.n * 100) })).sort((a, b) => b.wrongRate - a.wrongRate).slice(0, 6)
        };
      },
      tracking: async dept => { requireAdmin(); const org = load(); save(org); return trackingData(org, dept); },
      detail: async (id, opts = {}) => {
        requireAdmin(); const org = load(), u = org.users.find(x => x.id === id); if (!u) throw fail('That person was not found.', 404);
        const prog = progOf(org, u);
        return { user: u, assignments: org.rows.filter(x => x.user_id === id).map(row => { const s = statusOf(org, row, prog), a = org.assignments.find(x => x.id === row.assignment_id); return { id: row.id, course_id: row.course_id, course: byId.get(row.course_id)?.title, name: a?.name, due_at: row.due_at, completed_at: s.done || null, exempt: row.exempt, cycle: row.cycle }; }),
          attempts: opts.all ? attemptsOf(org, u) : attemptsOf(org, u).slice(0, 40), notifications: org.notifications.filter(n => n.user_id === id).slice(0, 20) };
      },
      remind: async id => {
        requireAdmin(); const org = load(), u = org.users.find(x => x.id === id); if (!u) throw fail('That person was not found.', 404);
        const open = org.rows.filter(x => x.user_id === id && statusOf(org, x, progOf(org, u)).status !== 'done' && !x.exempt);
        if (!open.length) return { sent: false, reason: `${u.name} has nothing outstanding.` };
        logNote(org, u, 'manual', `Reminder: ${open.length} security awareness course${open.length > 1 ? 's' : ''} to finish`); audit(org, 'reminder_sent', u.email); save(org);
        return { sent: true, status: 'logged' };
      },
      runEngine: async () => {
        requireAdmin(); const org = load(); let sent = 0, completed = 0; const today = new Date().toISOString().slice(0, 10);
        for (const u of org.users.filter(x => x.active)) {
          const prog = progOf(org, u);
          for (const row of org.rows.filter(x => x.user_id === u.id)) {
            const s = statusOf(org, row, prog);
            if (s.status === 'done' && !row.completed_at) { row.completed_at = s.done; completed++; }
            if (s.status === 'overdue' && !org.notifications.some(n => n.user_id === u.id && n.created_at.startsWith(today) && n.subject.endsWith(byId.get(row.course_id).title))) { logNote(org, u, 'overdue', `Overdue: ${byId.get(row.course_id).title}`); sent++; }
          }
        }
        audit(org, 'reminder_engine_run', `${sent} reminders`); save(org);
        return { reminders: { sent }, completed };
      },
      updateRow: async (id, patch) => {
        requireAdmin(); const org = load(), row = org.rows.find(x => x.id === id); if (!row) throw fail('That assignment row was not found.', 404);
        if (patch.dueAt) { const t = Date.parse(patch.dueAt); if (!Number.isFinite(t)) throw fail('Pick a valid due date.'); row.due_at = iso(t); audit(org, 'due_date_changed', `${row.course_id} for ${org.users.find(u => u.id === row.user_id)?.email}`); }
        if ('exempt' in patch) { row.exempt = Boolean(patch.exempt); audit(org, row.exempt ? 'exemption_granted' : 'exemption_removed', `${row.course_id} for ${org.users.find(u => u.id === row.user_id)?.email}`); }
        save(org); return { ok: true };
      },
      assignments: async () => {
        requireAdmin(); const org = load(); save(org);
        return { assignments: org.assignments.slice().reverse().map(a => {
          const rows = org.rows.filter(x => x.assignment_id === a.id && org.users.find(u => u.id === x.user_id)?.active);
          let done = 0, overdue = 0; for (const row of rows) { const u = org.users.find(x => x.id === row.user_id), s = statusOf(org, row, progOf(org, u)).status; if (s === 'done') done++; if (s === 'overdue') overdue++; }
          return { ...a, rows: rows.length, done, overdue };
        }) };
      },
      createAssignment: async b => {
        requireAdmin(); const org = load();
        const name = String(b.name || '').trim(), ids = (b.courseIds || []).filter(id => byId.has(id)), due = parseInt(b.dueDays, 10);
        if (!name) throw fail('Give the assignment a name.');
        if (!ids.length) throw fail('Tick at least one course.');
        if (!(due >= 1 && due <= 365)) throw fail('Due within must be between 1 and 365 days.');
        if (['department', 'user'].includes(b.targetType) && !String(b.targetValue || '').trim()) throw fail(b.targetType === 'user' ? 'Enter the person’s email.' : 'Enter the department.');
        if (b.targetType === 'user' && !org.users.some(u => u.email === String(b.targetValue).trim().toLowerCase())) throw fail('Nobody with that email is in the organisation yet. Add them under People first.');
        const a = { id: 'a' + (org.seq++), name, course_ids: ids, target_type: b.targetType, target_value: b.targetType === 'user' ? String(b.targetValue).trim().toLowerCase() : (b.targetValue || null), due_days: due, recurring_months: b.recurringMonths ? +b.recurringMonths : null, active: true, created_at: iso(Date.now()) };
        org.assignments.push(a);
        const before = org.rows.length, created = applyAssignments(org);
        for (const row of org.rows.slice(before)) if (org.settings.reminders.onAssign) { const u = org.users.find(x => x.id === row.user_id); if (!org.notifications.some(n => n.user_id === u.id && n.subject === `New training: ${name}`)) logNote(org, u, 'assigned', `New training: ${name}`); }
        audit(org, 'assignment_created', name); save(org); return { created };
      },
      toggleAssignment: async (id, active) => { requireAdmin(); const org = load(), a = org.assignments.find(x => x.id === id); if (!a) throw fail('Assignment not found.', 404); a.active = Boolean(active); audit(org, active ? 'assignment_resumed' : 'assignment_paused', a.name); save(org); return { ok: true }; },
      users: async () => {
        requireAdmin(); const org = load(); save(org);
        return { totalEpisodes, users: org.users.map(u => ({ ...u, passed: Object.values(progOf(org, u)).reduce((n, p) => n + (p.passed || 0), 0) })) };
      },
      updateUser: async (id, patch) => {
        const me = requireAdmin(), org = load(), u = org.users.find(x => x.id === id); if (!u) throw fail('That person was not found.', 404);
        if (u.email === me.email && ('role' in patch || patch.active === false)) throw fail('You cannot change your own role or deactivate yourself.');
        if (patch.manager_email && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(patch.manager_email)) throw fail('The manager’s email does not look valid.');
        for (const k of ['department', 'manager_email', 'role', 'track', 'track_set', 'active']) if (k in patch) u[k] = patch[k];
        if (u.account) { const acc = accounts(), a = acc[u.email]; if (a) { for (const k of ['role', 'track', 'department', 'active']) if (k in patch) a[k] = patch[k]; saveAccounts(acc); } }
        audit(org, 'user_updated', `${u.email}: ${Object.keys(patch).join(', ')}`); applyAssignments(org); save(org); return { ok: true };
      },
      resetPassword: async id => {
        requireAdmin(); const org = load(), u = org.users.find(x => x.id === id); if (!u) throw fail('That person was not found.', 404);
        const temp = tempPassword(), acc = accounts(); let a = acc[u.email];
        if (!a) { a = acc[u.email] = { email: u.email, name: u.name, role: u.role, track: u.track, department: u.department, created_at: u.created_at }; u.account = true; u.sso = false; }
        a.salt = newSalt(); a.hash = await hashPw(temp, a.salt); a.must_change_password = true; saveAccounts(acc);
        audit(org, 'password_reset', u.email); save(org); return { tempPassword: temp };
      },
      createUser: async b => {
        requireAdmin(); const org = load();
        const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim();
        if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) throw fail('Enter a valid work email address.');
        if (name.length < 2) throw fail('Enter the person’s full name.');
        if (org.users.some(u => u.email === email) || accounts()[email]) throw fail('Someone with that email is already in the organisation.', 409);
        if (b.manager_email && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(b.manager_email)) throw fail('The manager’s email does not look valid.');
        const temp = tempPassword(), salt = newSalt(), acc = accounts();
        acc[email] = { email, name, salt, hash: await hashPw(temp, salt), role: b.role === 'admin' ? 'admin' : 'learner', track: 'all', department: b.department || 'Unassigned', must_change_password: true, created_at: iso(Date.now()) };
        saveAccounts(acc);
        org.users.push({ id: 'u' + (org.seq++), email, name, department: b.department || 'Unassigned', job_title: '', track: 'all', track_set: null, manager_email: b.manager_email || null, role: acc[email].role, active: true, sso: false, account: true, created_at: acc[email].created_at, last_login_at: null });
        applyAssignments(org); audit(org, 'user_created', email); save(org);
        return { ok: true, tempPassword: temp };
      },
      importUsers: async csv => {
        requireAdmin(); const org = load();
        const lines = String(csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (lines.length < 2) throw fail('Paste a header row and at least one person.');
        const head = lines[0].toLowerCase().split(',').map(s => s.trim()), col = k => head.indexOf(k);
        if (col('email') < 0) throw fail('The header row needs an email column.');
        let created = 0, updated = 0; const errors = [];
        for (const [i, line] of lines.slice(1).entries()) {
          const cells = line.split(',').map(s => s.trim()), g = k => col(k) >= 0 ? cells[col(k)] || '' : '';
          const email = g('email').toLowerCase();
          if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) { errors.push(`Row ${i + 2}: invalid email`); continue; }
          const u = org.users.find(x => x.email === email), patch = { name: g('name') || u?.name || email.split('@')[0], department: g('department') || u?.department || 'Unassigned', manager_email: g('manager_email') || u?.manager_email || null, job_title: g('job_title') || u?.job_title || '', track: g('track') || u?.track || 'all' };
          if (u) { Object.assign(u, patch); updated++; } else { org.users.push({ id: 'u' + (org.seq++), email, ...patch, track_set: g('track') || null, role: g('role') === 'admin' ? 'admin' : 'learner', active: true, sso: true, created_at: iso(Date.now()), last_login_at: null }); created++; }
        }
        applyAssignments(org); audit(org, 'users_imported', `${created} added, ${updated} updated`); save(org);
        return { created, updated, errors };
      },
      notifications: async () => { requireAdmin(); const org = load(); return { emailEnabled: false, demo: true, notifications: org.notifications.slice(0, 200) }; },
      settings: async () => { requireAdmin(); const org = load(); return { settings: org.settings, emailEnabled: false, teamsEnabled: false, demo: true }; },
      saveSettings: async s => {
        requireAdmin(); const org = load(), h = v => { const n = parseInt(v, 10); if (!(n >= 0 && n <= 24)) throw fail('Hours must be between 0 and 24.'); return n; };
        const every = parseInt(s.reminders.overdueEveryDays, 10); if (!(every >= 1 && every <= 30)) throw fail('Overdue reminders must repeat every 1 to 30 days.');
        const q = { enabled: Boolean(s.quietHours.enabled), start: h(s.quietHours.start), end: h(s.quietHours.end), weekdaysOnly: Boolean(s.quietHours.weekdaysOnly) };
        if (q.enabled && q.end <= q.start) throw fail('The sending window must end after it starts.');
        org.settings = { reminders: { ...s.reminders, overdueEveryDays: every }, quietHours: q, enforceIntegrity: Boolean(s.enforceIntegrity), digest: { enabled: Boolean(s.digest.enabled), hour: h(s.digest.hour) } };
        audit(org, 'settings_updated', 'reminders and integrity'); save(org); return { ok: true };
      },
      testEmail: async () => { throw fail('Email is not connected in the demo build. On Gole’s cloud this sends a test message to you.'); },
      audit: async () => { requireAdmin(); const org = load(); return { events: org.audit.slice(0, 200) }; },
      exportRows: async () => { requireAdmin(); const org = load(); return trackingData(org, ''); },
      resetDemo: async () => { requireAdmin(); store.set('org', null); return { ok: true }; }
    }
  };
}
export const ADMIN_DEMO_PASSWORD = 'Gole-Admin-Demo-2026';
function tempPassword() {
  const words = ['river', 'taxi', 'mango', 'cloud', 'baobab', 'karoo', 'jacaranda', 'protea', 'marula', 'kudu', 'thorn', 'harbour', 'summit', 'lantern', 'copper', 'meadow'];
  const b = new Uint32Array(4); globalThis.crypto?.getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => b[i] = Math.random() * 2 ** 32);
  const pick = [...words], out = [];
  for (const n of b) out.push(pick.splice(n % pick.length, 1)[0]);
  return out.join('-');
}
