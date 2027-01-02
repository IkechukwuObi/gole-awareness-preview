// Round 9 quality check (Gole Awareness). Needs the local server on PORT (default 8080) and a local test account:
// GS_TEST_EMAIL and GS_TEST_PW in the environment. Never run against the live site.
// Round 9 check: in every pick-an-object game (room sweep), each glowing object is on screen and no panel, caption or
// button covers it. Usage: node r9sweep.mjs W H out.json [items: course:ep:seg,...]
import chromium from '@sparticuz/chromium';
import { chromium as pw } from 'playwright-core';
import { writeFileSync } from 'fs';
const [,, w, h, out, only] = process.argv;
const b = await pw.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args.filter(a => !a.startsWith('--single-process')), '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await (await b.newContext({ viewport: { width: +w, height: +h }, isMobile: +w < 700, hasTouch: +w < 700 })).newPage();
pg.setDefaultTimeout(150000);
const P = process.env.PORT || 8080;
await pg.goto(`http://localhost:${P}/`, { waitUntil: 'load' });
await pg.evaluate(async ([EM, PW]) => { localStorage.setItem('gs-tour-done', '1'); localStorage.setItem('gs-onboarded:c@test.co.za', 'x'); localStorage.setItem('gs-intro-seen:c@test.co.za', '1'); const { api } = await import('/app/api.js'); try { await api.register({ name: 'Ike Test', email: EM, password: PW, confirm: PW }); } catch { await api.login(EM, PW); } }, [process.env.GS_TEST_EMAIL || 'c@test.co.za', process.env.GS_TEST_PW]);
await pg.goto(`http://localhost:${P}/?debug=1#home`, { waitUntil: 'load' }); await pg.reload({ waitUntil: 'load' }); await pg.mouse.click(5, 300); await pg.waitForTimeout(2500);
let items = await pg.evaluate(() => { const o = []; for (const c of window.SHIELD_DEMO.courses) c.episodes.forEach((e, ei) => e.segments.forEach((s, i) => { if (s.t === 'sweep') o.push([c.id, ei, i, e.id]); })); return o; });
if (only) items = items.filter(x => only.split(',').includes(`${x[0]}:${x[1]}:${x[2]}`));
const res = []; let last = null;
for (const [c, ei, si, eid] of items) {
  if (c !== last) { await pg.evaluate(x => { location.hash = '#course/' + x; }, c); await pg.waitForTimeout(4500); last = c; }
  await pg.evaluate(([x, e, i]) => { location.hash = `#play/${x}/${e}?seg=${i}&t=${Date.now()}`; }, [c, eid, si]);
  await pg.waitForTimeout(+(process.env.WAIT || 5200));
  const r = await pg.evaluate(async ([x, ei, si]) => {
    const w = await import('/app/world.js'), s = window.SHIELD_DEMO.courses.find(k => k.id === x).episodes[+ei].segments[+si];
    const props = w.propScreenRects(s.spots.map(k => k.prop)), W = innerWidth, H = innerHeight;
    const panels = [];
    for (const el of document.querySelectorAll('body *')) {
      if (/^(CANVAS|SCRIPT|STYLE)$/.test(el.tagName)) continue;
      const v = el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true; if (!v) continue;
      const bb = el.getBoundingClientRect(); if (bb.width < 4 || bb.height < 4 || bb.width * bb.height > W * H * .6) continue;
      const cs = getComputedStyle(el), bg = cs.backgroundColor.match(/[\d.]+/g), alpha = bg ? (bg.length > 3 ? +bg[3] : 1) : 0;
      const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (alpha < .3 && !own && el.tagName !== 'BUTTON' && el.tagName !== 'IMG') continue;
      let op = 1; for (let a = el; a && a !== document.body; a = a.parentElement) op *= +getComputedStyle(a).opacity; if (op < .2) continue;
      panels.push({ r: [bb.left, bb.top, bb.right, bb.bottom], name: (el.id ? '#' + el.id : el.tagName.toLowerCase()) + (typeof el.className === 'string' && el.className ? '.' + el.className.split(/\s+/)[0] : '') });
    }
    return props.map(p => {
      if (p.missing) return { id: p.id, missing: true };
      const x0 = Math.max(0, p.x0), y0 = Math.max(0, p.y0), x1 = Math.min(W, p.x1), y1 = Math.min(H, p.y1);
      const area = Math.max(0, p.x1 - p.x0) * Math.max(0, p.y1 - p.y0), vis = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
      const onScreen = area ? vis / area : 0;
      let n = 0, hit = 0; const by = {};
      for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const px = x0 + (x1 - x0) * (i + .5) / 7, py = y0 + (y1 - y0) * (j + .5) / 7; n++; const c = panels.filter(q => px >= q.r[0] && px <= q.r[2] && py >= q.r[1] && py <= q.r[3]); if (c.length) { hit++; for (const q of c) by[q.name] = (by[q.name] || 0) + 1; } }
      return { id: p.id, rect: [p.x0, p.y0, p.x1, p.y1], onScreen: +onScreen.toFixed(2), cover: vis ? +(hit / n).toFixed(2) : 1, by: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3).map(k => k[0]), behind: p.behind };
    });
  }, [c, ei, si]);
  const bad = r.filter(p => p.missing || p.onScreen < .6 || p.cover > .25 || p.behind > 0);
  res.push({ c, ei, si, props: r, bad: bad.length });
  if (process.env.SHOT) await pg.screenshot({ path: `/home/user/shots/sw-${c}-${ei}-${si}-${w}.jpg`, type: 'jpeg', quality: 60 });
  console.log(`${w}x${h} ${c} ${ei}.${si} bad=${bad.length}`, bad.map(p => `${p.id}:${p.onScreen}/${p.cover}/${p.by}`).join(' '));
  writeFileSync(out, JSON.stringify(res));
}
await b.close();
