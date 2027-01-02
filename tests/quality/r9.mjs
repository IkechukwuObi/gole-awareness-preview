// Round 9 quality check (Gole Awareness). Needs the local server on PORT (default 8080) and a local test account:
// GS_TEST_EMAIL and GS_TEST_PW in the environment. Never run against the live site.
// Round 9 sweep: every segment of the given items. Checks conversations (speaker present, facing a listener,
// listeners facing the speaker, every line with a recording) and walking (nobody inside furniture).
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { readFileSync, writeFileSync } from 'fs';
const [,, w = '1366', h = '768', listFile, out] = process.argv;
const items = readFileSync(listFile, 'utf8').trim().split('\n').map(l => l.split(' '));
const b = await pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args.filter(a => !a.startsWith('--single-process')), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const pg = await (await b.newContext({ viewport: { width: +w, height: +h }, isMobile: +w < 700, hasTouch: +w < 700 })).newPage();
pg.setDefaultTimeout(150000);
const errs = []; pg.on('pageerror', e => errs.push(e.message));
const P = process.env.PORT || 8080;
await pg.goto(`http://localhost:${P}/`, { waitUntil: 'load' });
await pg.evaluate(async ([EM, PW]) => { localStorage.setItem('gs-tour-done', '1'); localStorage.setItem('gs-onboarded:c@test.co.za', 'x'); localStorage.setItem('gs-intro-seen:c@test.co.za', '1'); const { api } = await import('/app/api.js'); try { await api.register({ name: 'Ike Test', email: EM, password: PW, confirm: PW }); } catch { await api.login(EM, PW); } }, [process.env.GS_TEST_EMAIL || 'c@test.co.za', process.env.GS_TEST_PW]);
await pg.goto(`http://localhost:${P}/?debug=1#home`, { waitUntil: 'load' }); await pg.reload({ waitUntil: 'load' }); await pg.mouse.click(5, 300); await pg.waitForTimeout(3000);
const res = [];
let lastCourse = null;
for (const [course, ei, si, t, dur] of items) {
  if (course !== lastCourse) { await pg.evaluate(c => { location.hash = '#course/' + c; }, course); await pg.waitForTimeout(5000); lastCourse = course; }
  const eid = await pg.evaluate(([c, e]) => window.SHIELD_DEMO.courses.find(x => x.id === c).episodes[+e].id, [course, ei]);
  await pg.evaluate(() => { window.__gsSpoken = []; });
  await pg.evaluate(([c, e, i]) => { location.hash = `#play/${c}/${e}?seg=${i}&t=${Date.now()}`; }, [course, eid, si]);
  const r = { course, ep: +ei, seg: +si, t, issues: [], samples: 0, heard: 0 };
  await pg.waitForTimeout(1200);
  if (!(await pg.evaluate(() => Boolean(document.querySelector('#pLine'))))) r.issues.push({ k: 'player-not-open' });
  const obs = await pg.evaluate(async () => { const w = await import('/app/world.js'); return w.obstacleBoxes ? w.obstacleBoxes() : []; });
  // the checks run inside the page ten times a second, so a walk that cuts through a desk for a moment is caught
  await pg.evaluate(async (obs) => {
    const w = await import('/app/world.js'); clearInterval(window.__r9t);
    const M = window.__r9 = { issues: [], seen: {}, samples: 0 };
    const add = (k, o) => { if (M.seen[k]) return; M.seen[k] = 1; M.issues.push(o); };
    const ang = (p, q) => { if (!p.faceAt) return null; const a = Math.atan2(p.faceAt[0] - p.at[0], p.faceAt[1] - p.at[1]), b2 = Math.atan2(q.at[0] - p.at[0], q.at[1] - p.at[1]); let d = Math.abs(a - b2) % (2 * Math.PI); if (d > Math.PI) d = 2 * Math.PI - d; return d * 180 / Math.PI; };
    window.__r9t = setInterval(() => {
      let s; try { s = w.stageInfo(); } catch { return; } M.samples++;
      for (const p of [...s.people, ...s.returning]) for (const o of obs) {
        const chair = /chair|stool|sofa|bench/.test(o.kind); if (chair && !p.walking) continue;
        if (chair && p.seatAt && Math.hypot(p.at[0] - p.seatAt[0], p.at[1] - p.seatAt[1]) < .7) continue;  // sitting down in it
        const m = chair ? .08 : .02;
        if (p.at[0] > o.x0 + m && p.at[0] < o.x1 - m && p.at[1] > o.z0 + m && p.at[1] < o.z1 - m) add(`in:${p.who}:${o.kind}`, { k: 'inside-furniture', who: p.who, kind: o.kind, at: p.at, walking: p.walking, mode: s.mode });
      }
      if (!s.active || !s.talking || s.mode === 'work') return;
      const sp = s.people.find(p => p.who === s.talking), phoney = ['remote', 'intercom'].includes(s.mode);
      if (!sp && !s.remote.includes(s.talking)) add('absent:' + s.talking, { k: 'speaker-absent', who: s.talking, mode: s.mode });
      if (s.mode === 'meeting') return;
      const listeners = s.people.filter(p => p !== sp && !['observer', 'phone', 'screen', 'intercom', 'return'].includes(p.role));
      if (sp && !phoney && !['phone', 'screen', 'intercom'].includes(sp.role)) {
        if (!listeners.length && !s.remote.length) add('alone:' + sp.who, { k: 'talking-to-nobody', who: sp.who, mode: s.mode });
        else if (listeners.length && !sp.walking) { const mid = { at: [listeners.reduce((a, q) => a + q.at[0], 0) / listeners.length, listeners.reduce((a, q) => a + q.at[1], 0) / listeners.length] }; const best = Math.min(...listeners.map(q => ang(sp, q) ?? 999), listeners.length > 1 ? (ang(sp, mid) ?? 999) : 999); if (best > 40) add('sface:' + sp.who, { k: 'speaker-faces-away', who: sp.who, deg: Math.round(best), mode: s.mode }); }
      }
      if (sp && !sp.walking) for (const q of listeners) { if (q.walking) continue; const d = ang(q, sp); if (d !== null && d > 35) add('lface:' + q.who + ':' + sp.who, { k: 'listener-looks-away', who: q.who, at: sp.who, deg: Math.round(d), mode: s.mode }); }
    }, 100);
  }, obs);
  await pg.waitForTimeout(+dur * 1000);
  const mon = await pg.evaluate(() => { clearInterval(window.__r9t); return window.__r9; });
  r.samples = mon.samples; r.issues.push(...mon.issues);
  const heard = await pg.evaluate(() => window.__gsSpoken || []);
  r.heard = heard.length;
  for (const x of heard) if (!x.clip && x.who && x.who !== 'host') r.issues.push({ k: 'no-audio', who: x.who, id: x.id });
  res.push(r); process.stdout.write(`${course} ${ei}.${si} ${t} issues=${r.issues.length}\n`);
  writeFileSync(out, JSON.stringify({ w, h, res, errs }, null, 0));
}
await b.close();
