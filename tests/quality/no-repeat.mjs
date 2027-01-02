// No-repeat check (round 10, Ike 2 Jan: "Don't let any lesson, any game, or any template sound the same, or let them
// have the same text at all throughout the entire platform"). Run before every push: node tests/quality/no-repeat.mjs
// It reads every learner-facing line in data.js, plus every line the app speaks from code (narrationLines and the host
// intros), and fails on exact repeats and on near repeats (two lines sharing a run of 7 or more words).
// An episode's own title quoted in a level or next-episode line counts as its name, not as repeated wording.
// --json prints the details.
import { readFileSync } from 'fs';
import vm from 'vm';
const R = process.argv.slice(2).find(a => !a.startsWith('--')) || new URL('../..', import.meta.url).pathname;
const s = { window: {} }; vm.runInNewContext(readFileSync(R + '/data.js', 'utf8'), s);
const D = s.window.SHIELD_DEMO;
const SKIP = new Set(['from', 'name', 'role', 'outlet', 'place', 'date', 'subject', 'id', 'url', 'icon', 'accent', 'model', 'skin', 'hair', 'outfit', 'hairStyle', 'lang', 'body', 'tag', 'prop', 'focus', 'kind', 'format', 'target', 'answer', 'c', 'who', 'licence', 'ground', 'screen', 'style', 'elevenlabsVoiceId', 'gender', 'label', 'recall']);
const items = [];
const walk = (o, path) => {
  if (typeof o === 'string') { const w = o.replace(/`[^`]*`/g, ' ').split(/\s+/).filter(x => /[a-z]{2,}/i.test(x)); if (w.length >= 4) items.push({ path, text: o }); return; }
  if (Array.isArray(o)) return o.forEach((x, i) => walk(x, path + '[' + i + ']'));
  if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (SKIP.has(k) || k === 'env' || k === 'sources') continue; walk(v, path + '.' + k); }
};
D.courses.forEach(c => walk(c, c.id));
for (const k of Object.keys(D)) if (k !== 'courses') walk(D[k], k);
// lines the app says from code: only those whose text is not already a line in data.js
{
  const { narrationLines } = await import(R + '/shared/scoring.mjs');
  // the host's course intros live in data.js (course.phrases.hostIntro), so the walk above already covers them
  const inData = new Set(items.map(x => x.text));
  for (const c of D.courses) {
    const spoken = narrationLines(c).map(l => ({ path: 'spoken:' + l.key, text: l.text }));
    const mine = new Set();
    for (const l of spoken) if (!inData.has(l.text) && !mine.has(l.text) && l.text.split(/\s+/).filter(x => /[a-z]{2,}/i.test(x)).length >= 4) { mine.add(l.text); items.push(l); }
  }
}
const TITLES = D.courses.flatMap(c => c.episodes.map(e => e.title.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim())).filter(t => t.split(' ').length >= 3);
// an episode's own title quoted in a level or next line is its name, not repeated wording
const norm0 = t => t.toLowerCase().replace(/`[^`]*`/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const norm = t => { let n = norm0(t); if (!TITLES.includes(n)) for (const ti of TITLES) n = n.split(ti).join(' title '); return n.replace(/\s+/g, ' ').trim(); };
const exact = new Map();
for (const it of items) { const n = norm(it.text); (exact.get(n) || exact.set(n, []).get(n)).push(it); }
const ex = [...exact.values()].filter(v => v.length > 1);
// near duplicates: shared run of 7+ words between two different lines (different normalised text)
const N = 7, runs = new Map();
items.forEach((it, i) => { const w = norm(it.text).split(' '); const seen = new Set(); for (let j = 0; j + N <= w.length; j++) { const g = w.slice(j, j + N).join(' '); if (seen.has(g)) continue; seen.add(g); (runs.get(g) || runs.set(g, []).get(g)).push(i); } });
const pairs = new Map();
for (const [g, ids] of runs) { const u = [...new Set(ids)]; if (u.length < 2) continue; for (let a = 0; a < u.length; a++) for (let b = a + 1; b < u.length; b++) { if (norm(items[u[a]].text) === norm(items[u[b]].text)) continue; const k = u[a] + ':' + u[b]; (pairs.get(k) || pairs.set(k, []).get(k)).push(g); } }
const out = { lines: items.length, exactGroups: ex.length, exactExtra: ex.reduce((n, v) => n + v.length - 1, 0), nearPairs: pairs.size };
if (process.argv.includes('--json')) console.log(JSON.stringify({ out, ex: ex.map(v => v.map(x => ({ path: x.path, text: x.text }))), near: [...pairs].map(([k, g]) => { const [a, b] = k.split(':').map(Number); return { a: items[a], b: items[b], shared: g[0] }; }) }));
else { console.log(JSON.stringify(out)); process.exitCode = ex.length || pairs.size ? 1 : 0; }
