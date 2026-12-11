// Plays every episode of every course through the shared scoring engine, with no browser and no dependencies.
// Run: node tests/play.mjs   (exit code 1 when anything fails)
// For each episode it builds the best set of learner actions and the worst set, the way the player records them,
// and checks: best = full marks and a pass, worst = low and a fail, retry halves the points, random play never gives
// NaN or a negative score, every segment validates, and every call and branch graph ends on every path.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { GAMES, bestAnswer, walk, bestPath, LAYOUT_FOR } from '../shared/games.mjs';
import { scoreEpisode, narrationLines, expectedMs, assessEngagement } from '../shared/scoring.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const sandbox = { window: {} };
runInNewContext(readFileSync(root + 'data.js', 'utf8'), sandbox);
const DATA = sandbox.window.SHIELD_DEMO;
// The kinds the player can draw (app/player.js KIND_LABEL).
const SIM_KINDS = ['mail', 'sms', 'chat', 'teams', 'call', 'web', 'desk', 'scene', 'person', 'item', 'qr'];
const KNOWN = new Set(['say', 'learn', 'wrap', 'talk', 'sim', 'quiz', ...Object.keys(GAMES)]);

const fails = [], warns = [];
const fail = (where, msg) => fails.push(`${where}: ${msg}`);
const warn = (where, msg) => warns.push(`${where}: ${msg}`);
let rnd = 12345; const rand = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const ri = n => Math.floor(rand() * n);
const finite = x => typeof x === 'number' && Number.isFinite(x);

// Every path through a call or branch graph (timeouts included for calls). Returns false if any path does not end.
function allPaths(s, timeouts) {
  const out = []; let ok = true;
  const go = (id, path, depth) => {
    if (s.endings?.[id]) { out.push({ path, end: id }); return; }
    const n = s.nodes?.[id]; if (!n || depth > 20) { ok = false; return; }
    (n.replies || n.choices || []).forEach((o, k) => go(o.next, [...path, k], depth + 1));
    if (timeouts && n.onTimeout) go(n.onTimeout, [...path, -1], depth + 1);
  };
  go(s.start, [], 0);
  return { ok, out };
}
function worstGraph(s, timeouts) {
  const { out } = allPaths(s, timeouts);
  let w = out[0];
  for (const p of out) { const e = s.endings[p.end], we = s.endings[w.end]; if ((e.pts || 0) < (we.pts || 0) || ((e.pts || 0) === (we.pts || 0) && !e.ok && we.ok)) w = p; }
  return { path: w.path };
}
function worstGame(s) {
  const notFlag = items => items.map((it, j) => (it.flag ? -1 : j)).filter(j => j >= 0);
  switch (s.t) {
    case 'sweep': return { flags: Object.fromEntries(s.spots.map((sp, i) => [i, notFlag(sp.items)])), ...(s.choices ? { choice: s.choices.findIndex(c => !c.ok) } : {}) };
    case 'triage': { const acts = s.actions || ['trust', 'verify', 'report']; return { picks: Object.fromEntries(s.cards.map((c, i) => [i, acts.find(a => a !== c.answer)])) }; }
    case 'spotfake': { const real = s.left.real ? 'left' : 'right', fake = real === 'left' ? 'right' : 'left'; return { pick: fake, tags: { [fake]: notFlag(s[fake].items), [real]: s[real].items.map((_, j) => j) } }; }
    case 'call': return worstGraph(s, true);
    case 'branch': return worstGraph(s, false);
    case 'board': { const t = s.targets.map(x => x.id); return { place: Object.fromEntries(s.cards.map(c => [c.id, t.find(x => x !== c.target)])) }; }
    case 'order': return { order: s.steps.map((_, i) => s.steps.length - 1 - i) };
    case 'redact': return { marked: s.spans.map((sp, i) => (sp.pii ? -1 : i)).filter(i => i >= 0) };
    case 'inbox': return { picks: Object.fromEntries(s.mails.map((m, i) => [i, m.phish ? 'keep' : 'report'])) };
    case 'gate': return { picks: Object.fromEntries(s.visitors.map((v, i) => [i, v.answer === 'admit' ? 'deny' : 'admit'])) };
    case 'crack': return { picks: Object.fromEntries(s.probes.map((p, i) => [i, p.answer === 'day' ? 'centuries' : 'day'])) };
    case 'wifi': return { flags: notFlag(s.networks), pick: s.networks.findIndex(n => !n.best) };
    case 'terminal': return { answers: Object.fromEntries(s.asks.map((q, i) => [i, (q.answer + 1) % q.options.length])) };
    case 'phone': return { picks: Object.fromEntries(s.notes.map((n, i) => [i, n.answer === 'trust' ? 'report' : 'trust'])) };
    default: return {};
  }
}
function randomGame(s) {
  const sub = n => [...Array(n).keys()].filter(() => rand() < .5);
  switch (s.t) {
    case 'sweep': return { flags: Object.fromEntries(s.spots.map((sp, i) => [i, sub(sp.items.length)])), choice: s.choices ? ri(s.choices.length) : undefined };
    case 'triage': { const acts = s.actions || ['trust', 'verify', 'report']; return { picks: Object.fromEntries(s.cards.map((c, i) => [i, acts[ri(acts.length)]])) }; }
    case 'spotfake': return { pick: rand() < .5 ? 'left' : 'right', tags: { left: sub(s.left.items.length), right: sub(s.right.items.length) } };
    case 'call': case 'branch': { const { out } = allPaths(s, s.t === 'call'); const p = out[ri(out.length)].path; return { path: rand() < .2 ? p.slice(0, ri(p.length + 1)) : p }; }
    case 'board': { const t = s.targets.map(x => x.id); return { place: Object.fromEntries(s.cards.filter(() => rand() < .9).map(c => [c.id, t[ri(t.length)]])) }; }
    case 'order': { const o = s.steps.map((_, i) => i).sort(() => rand() - .5); return { order: o }; }
    case 'redact': return { marked: sub(s.spans.length) };
    case 'inbox': return { picks: Object.fromEntries(s.mails.filter(() => rand() < .9).map((m, i) => [i, rand() < .5 ? 'report' : 'keep'])) };
    case 'gate': { const g = ['admit', 'call', 'deny']; return { picks: Object.fromEntries(s.visitors.map((v, i) => [i, g[ri(3)]])) }; }
    case 'crack': { const b = ['day', 'years', 'centuries']; return { picks: Object.fromEntries(s.probes.map((p, i) => [i, b[ri(3)]])) }; }
    case 'wifi': return { flags: sub(s.networks.length), pick: rand() < .1 ? undefined : ri(s.networks.length) };
    case 'terminal': return { answers: Object.fromEntries(s.asks.map((q, i) => [i, ri(q.options.length)])) };
    case 'phone': { const acts = s.actions || ['trust', 'verify', 'report']; return { picks: Object.fromEntries(s.notes.map((n, i) => [i, acts[ri(acts.length)]])) }; }
    default: return {};
  }
}
// Answers in the shape app/player.js records them.
function build(ep, mode) {
  const a = { flags: {}, choices: {}, quiz: {}, game: {}, conf: {}, tries: {} };
  ep.segments.forEach((s, i) => {
    if (mode === 'empty') { if (GAMES[s.t]) a.game[i] = {}; return; }
    if (s.t === 'sim') {
      if (mode === 'best' || mode === 'retry') { a.flags[i] = s.items.map((it, j) => (it.flag ? j : -1)).filter(j => j >= 0); a.choices[i] = s.choices.findIndex(c => c.ok); }
      else if (mode === 'worst') { a.flags[i] = s.items.map((it, j) => (it.flag ? -1 : j)).filter(j => j >= 0); a.choices[i] = s.choices.findIndex(c => !c.ok); a.tries[i] = 2; }
      else { a.flags[i] = s.items.map((_, j) => j).filter(() => rand() < .5); a.choices[i] = ri(s.choices.length); if (rand() < .3) a.tries[i] = 2; }
      if (mode === 'retry') a.tries[i] = 2;
    } else if (s.t === 'quiz') {
      if (mode === 'best' || mode === 'retry') a.quiz[i] = s.answer;
      else if (mode === 'worst') { a.quiz[i] = (s.answer + 1) % s.options.length; a.tries[i] = 2; }
      else { a.quiz[i] = ri(s.options.length); if (rand() < .3) a.tries[i] = 2; }
      if (mode === 'retry') a.tries[i] = 2;
    } else if (GAMES[s.t]) {
      a.game[i] = mode === 'best' || mode === 'retry' ? bestAnswer(s) : mode === 'worst' ? worstGame(s) : mode === 'empty' ? {} : randomGame(s);
    }
  });
  return a;
}

function checkSegment(course, ep, s, i, ctx) {
  const w = `${course.id}/${ep.id}#${i}(${s.t})`;
  if (!KNOWN.has(s.t)) return fail(w, 'unknown segment type: the player would skip it silently');
  if (!LAYOUT_FOR[s.t]) warn(w, 'no layout');
  if (!finite(expectedMs(s)) || expectedMs(s) <= 0) fail(w, 'expectedMs is not a positive number');
  if (GAMES[s.t]) for (const e of GAMES[s.t].validate(s, ctx)) fail(w, e);
  const whoOk = who => !who || who === 'narrator' || ctx.cast.has(who);
  switch (s.t) {
    case 'say': if (!s.text) fail(w, 'say needs text'); if (!whoOk(s.who)) fail(w, `who "${s.who}" not in cast`); break;
    case 'learn': if (!s.title || !s.body) fail(w, 'learn needs title and body'); break;
    case 'wrap': if (!Array.isArray(s.points) || !s.points.length) fail(w, 'wrap needs points'); break;
    case 'talk': if (!s.lines?.length || s.lines.some(l => !l.text || !whoOk(l.who))) fail(w, 'talk lines need text and a who in cast'); break;
    case 'sim':
      if (!SIM_KINDS.includes(s.kind)) fail(w, `kind "${s.kind}" not drawable`);
      if (!s.items?.length || s.items.some(it => !it.text || typeof it.flag !== 'boolean')) fail(w, 'sim items need text and a boolean flag');
      if (!s.items?.some(it => it.flag)) fail(w, 'sim has no red flag');
      if (!s.choices || s.choices.length < 2 || s.choices.length > 3) fail(w, 'sim needs 2 or 3 choices (keys A to C)');
      if (s.choices?.filter(c => c.ok).length !== 1) fail(w, 'sim needs exactly one ok choice');
      if (s.choices?.some(c => !c.text || !c.outcome)) fail(w, 'every sim choice needs text and outcome');
      break;
    case 'quiz':
      if (!Array.isArray(s.options) || s.options.length < 2 || s.options.length > 4) fail(w, 'quiz needs 2 to 4 options (keys A to D)');
      if (typeof s.answer !== 'number' || !Number.isInteger(s.answer) || s.answer < 0 || s.answer >= (s.options?.length || 0)) fail(w, `quiz answer ${JSON.stringify(s.answer)} is not a valid option index`);
      if (!s.q || !s.why) fail(w, 'quiz needs q and why');
      if (new Set(s.options || []).size !== (s.options || []).length) fail(w, 'quiz has duplicate options');
      break;
    case 'sweep': if (s.choices && (s.choices.length < 2 || s.choices.length > 3)) fail(w, 'sweep decision needs 2 or 3 choices'); if (s.spots?.length > 9) fail(w, 'more spots than number keys'); break;
    case 'triage': {
      if ((s.actions || []).length > 4) fail(w, 'too many actions');
      // check another way and report it are both safe: swapping them never fails a gate and earns half points
      const acts = s.actions || ['trust', 'verify', 'report'], swap = { verify: 'report', report: 'verify' };
      const alt = c => (!c.strict && swap[c.answer] && acts.includes(swap[c.answer]) ? swap[c.answer] : c.answer);
      const r = GAMES.triage.score(s, { picks: Object.fromEntries(s.cards.map((c, k) => [k, alt(c)])) });
      const want = s.cards.reduce((t, c) => t + (alt(c) === c.answer ? 10 : 5), 0);
      if (r.gate === false) fail(w, 'picking report instead of verify (or the reverse) fails a critical card');
      if (r.pts !== want) fail(w, `safe alternative scores ${r.pts}, expected ${want}`);
      break;
    }
    case 'board':
      // the player compares dataset strings with ===, so ids and targets must be strings
      if (s.cards.some(c => typeof c.id !== 'string' || typeof c.target !== 'string') || s.targets.some(t => typeof t.id !== 'string')) fail(w, 'board ids and targets must be strings');
      break;
    case 'call':
      for (const [id, n] of Object.entries(s.nodes || {})) { if (!Array.isArray(n.replies)) fail(w, `call node ${id} must use replies (the player reads node.replies)`); else if (n.replies.length > 3) fail(w, `call node ${id} has more than 3 replies (keys A to C)`); }
      break;
    case 'branch':
      for (const [id, n] of Object.entries(s.nodes || {})) if (!Array.isArray(n.choices)) fail(w, `branch node ${id} must use choices (the player reads node.choices)`);
      break;
  }
  if (s.t === 'call' || s.t === 'branch') {
    const { ok, out } = allPaths(s, s.t === 'call');
    if (!ok) fail(w, 'a path does not reach an ending within 20 steps');
    const top = Math.max(...Object.values(s.endings).map(e => e.pts || 0));
    for (const p of out) {
      const r = walk(s, p.path, { timeouts: s.t === 'call' }); if (!r || r.end !== p.end) fail(w, `walk disagrees on path ${p.path}`);
      // content lint (QA A, E8): only the ending scores, so a risky path should not reach the best ending
      else if (s.t === 'branch' && (s.endings[r.end].pts || 0) === top && r.meter >= 25) warn(w, `path ${p.path.join(',')} reaches the best ending "${r.end}" with breach ${r.meter}`);
    }
    const b = bestPath(s); if (!b.end) fail(w, 'no best path');
  }
}

let episodes = 0, segments = 0;
const table = [];
for (const course of DATA.courses) {
  const ctx = {
    SIM_KINDS,
    cast: new Set(Object.keys(course.cast || {})),
    props: new Set((course.env?.props || []).map(p => (typeof p[4] === 'string' ? p[4] : null)).filter(Boolean))
  };
  try { const lines = narrationLines(course); if (lines.some(l => typeof l.text !== 'string' || !l.text.trim())) fail(course.id, 'empty narration line'); } catch (e) { fail(course.id, `narrationLines threw ${e.message}`); }
  for (const ep of course.episodes) {
    episodes++;
    const W = `${course.id}/${ep.id}`;
    if (!ep.segments?.length) { fail(W, 'no segments'); continue; }
    if (ep.segments.at(-1).t !== 'wrap') warn(W, 'last segment is not wrap');
    // the field notes dialog reads brief.body as a list and links each source
    if (ep.brief) { if (!Array.isArray(ep.brief.body)) fail(W, 'brief.body must be a list'); for (const x of ep.brief.sources || []) if (!/^https:\/\//.test(x.url || '')) fail(W, `brief source is not https: ${x.url}`); }
    if (!ep.title || !ep.summary) fail(W, 'episode needs title and summary');
    ep.segments.forEach((s, i) => { segments++; checkSegment(course, ep, s, i, ctx); });
    const run = mode => { try { return scoreEpisode(ep, build(ep, mode)); } catch (e) { fail(W, `${mode}: scoreEpisode threw ${e.message}`); return null; } };
    const best = run('best'), worst = run('worst'), retry = run('retry'), empty = run('empty');
    if (!best) continue;
    if (!finite(best.max) || best.max <= 0) fail(W, `max is ${best.max}`);
    if (best.score !== best.max) fail(W, `best play scores ${best.score} of ${best.max}`);
    if (!best.passed) fail(W, `best play does not pass (gates: ${best.gates.length})`);
    if (best.stars !== 3) fail(W, `best play gets ${best.stars} stars`);
    best.perSegment.forEach(p => { if (p.pts !== p.max) fail(W, `best play: segment ${p.segIdx} ${p.pts}/${p.max}`); });
    if (worst) {
      if (worst.passed) fail(W, 'worst play passes');
      if (worst.score / worst.max > .25) fail(W, `worst play still scores ${worst.score}/${worst.max}`);
      if (worst.score < 0) fail(W, 'worst play is negative');
    }
    if (retry && retry.score > best.score) fail(W, 'retry scores more than best');
    if (empty && (empty.score !== 0 || empty.passed)) fail(W, `doing nothing scores ${empty.score}, passed ${empty.passed}`);
    for (let r = 0; r < 60; r++) {
      const x = run('random'); if (!x) break;
      if (!finite(x.score) || x.score < 0 || x.score > x.max) { fail(W, `random play score ${x.score}/${x.max}`); break; }
      if (x.perSegment.some(p => !finite(p.pts) || p.pts < 0 || p.pts > p.max)) { fail(W, 'random play: a segment out of range'); break; }
      if (x.passed && x.gates.some(g => !g.safe)) { fail(W, 'passed with an unsafe gate'); break; }
    }
    // hostile or malformed answers (the server scores whatever the client sends): never throw, never NaN
    const junk = [null, 'x', 7, -1, 1e9, [], {}, [null, 'a', 2.5, -4, 99], { 0: 'z' }, true];
    for (let r = 0; r < 20; r++) {
      const J = () => junk[ri(junk.length)];
      const a = { flags: {}, choices: {}, quiz: {}, game: {}, conf: {}, tries: {} };
      ep.segments.forEach((s, i) => { a.flags[i] = J(); a.choices[i] = J(); a.quiz[i] = J(); a.tries[i] = J();
        a.game[i] = { flags: { 0: J() }, choice: J(), picks: { 0: J() }, pick: J(), tags: { left: J(), right: J() }, path: J(), place: J(), order: J(), marked: J(), answers: J() }; });
      try { const x = scoreEpisode(ep, a); if (!finite(x.score) || x.score < 0 || x.score > x.max) { fail(W, `junk answers score ${x.score}/${x.max}`); break; } }
      catch (e) { fail(W, `junk answers throw ${e.message}`); break; }
    }
    // integrity: a normal-paced run counts, a click-through does not
    const steady = { totalMs: 0, segments: ep.segments.map((s, i) => ({ i, activeMs: expectedMs(s) * 1.1, hiddenMs: 0 })) };
    steady.totalMs = steady.segments.reduce((t, s) => t + s.activeMs, 0);
    if (assessEngagement(ep, steady).integrity !== 'ok') fail(W, 'a normal-paced run is flagged as rushed');
    const rush = { totalMs: 5000, segments: ep.segments.map((s, i) => ({ i, activeMs: 300, hiddenMs: 0 })) };
    if (assessEngagement(ep, rush).integrity === 'ok') fail(W, 'a 5 second click-through is not flagged');
    table.push({ ep: W, max: best.max, worst: worst?.score, retry: retry?.score, gates: best.gates.length });
  }
}
// Spoken text: web and email addresses are read as words, and the position map back to the caption stays in range.
{
  globalThis.sessionStorage ??= { getItem: () => null, setItem() {} };
  const { respell } = await import('../app/pronounce.js');
  let n = 0;
  for (const course of DATA.courses) for (const l of narrationLines(course)) {
    const t = l.text.replace(/`/g, ''); n++;
    let r; try { r = respell(t); } catch (e) { fail(course.id, `respell threw on "${t.slice(0, 40)}": ${e.message}`); continue; }
    if (/https?:\/\/|\S@\S/.test(r.text)) fail(course.id, `address not made speakable: "${r.text.slice(0, 80)}"`);
    for (let k = 0; k <= r.text.length; k += 7) { const m = r.toSource(k); if (!(m >= 0 && m <= t.length)) { fail(course.id, `respell map out of range on "${t.slice(0, 40)}"`); break; } }
  }
  const x = respell('Forward it to phishing@sars.gov.za. Then open https://office.com.session-check.click/login now.').text;
  if (x !== 'Forward it to phishing at sars dot gov dot za. Then open office dot com dot session-check dot click slash login now.') fail('speech', `address respell gave "${x}"`);
  if (process.argv.includes('-v')) console.log(`spoken lines respelled: ${n}`);
}
const verbose = process.argv.includes('-v');
if (verbose) console.table(table);
console.log(`courses ${DATA.courses.length}, episodes ${episodes}, segments ${segments}`);
console.log(`worst play: highest share ${Math.max(...table.map(t => t.worst / t.max)).toFixed(2)}, all failed: ${!fails.some(f => f.includes('worst play passes'))}`);
for (const w of warns) console.log('WARN ' + w);
for (const f of fails) console.log('FAIL ' + f);
console.log(fails.length ? `${fails.length} failures` : 'all checks passed');
process.exit(fails.length ? 1 : 0);
