// Game mechanics: one entry per new segment type. Pure functions shared by the server and the browser.
// Each entry knows how to score raw learner actions (never a client score), its maximum, which lines are spoken,
// how long it should take, and how to validate authored content. See research/blueprint.md section 1.
export const GAME_SCORING = { flag: 10, falseAlarm: -3, decision: 50, card: 10, span: 10, orderMax: 40, pick: 50 };
export const TRIAGE_ACTIONS = ['trust', 'verify', 'report', 'delete'];
// scene (alias person) = something in front of you in the room; teams = a Microsoft Teams chat (chat is drawn as WhatsApp).
export const TRIAGE_KINDS = ['mail', 'sms', 'chat', 'teams', 'call', 'web', 'qr', 'scene', 'person'];
export const PII = ['name', 'id', 'phone', 'email', 'address', 'bank', 'health', 'biometric', 'child', 'other'];
export const GAME_LINES = {
  sweepStart: 'Look around. Open everything before you decide.',
  triageStart: 'Sort each one. Trust it, check it another way, or report it.',
  triageReview: 'Here are the ones that got past you.',
  spotStart: 'One of these is genuine. Which one?',
  spotProve: 'Now show me what gives the fake away.',
  boardStart: 'Put each card where it belongs.',
  orderStart: 'Put these steps in the right order.',
  redactStart: 'Black out anything personal before this goes out.',
  debrief: 'Here is the path you took, next to the safest path.',
  confidence: 'How sure are you?',
  barkGood: 'Good catch.',
  barkCareful: 'Careful.',
  barkNext: 'Next.',
  boardDone: 'Here is where each one belongs.',
  orderDone: 'Here is where each step belongs.',
  orderFirst: 'The first step matters most. Look again at what comes first.',
  redactMissed: 'Something sensitive went out. Look at what was missed.',
  redactClean: 'Clean. Only what the recipient needs left the building.'
};
// Triage: "check another way" and "report it" are both safe moves (the courses teach: report when unsure). Picking the
// other safe move earns half the card's points and never fails a critical gate. A card with strict: true needs its exact answer.
export const TRIAGE_SAFE_ALT = { verify: 'report', report: 'verify' };
export const triageSafe = (c, p) => p === c.answer || (!c.strict && TRIAGE_SAFE_ALT[c.answer] === p);

const C = GAME_SCORING;
const arr = v => (Array.isArray(v) ? v.map(Number).filter(Number.isInteger) : []);
const uniq = a => [...new Set(a)];
const words = s => String(s || '').split(/\s+/).filter(Boolean).length;
const read = n => Math.max(2500, n / 230 * 60000 * .45);
function tagScore(items, tagged) {
  let pts = 0; const set = new Set(tagged);
  items.forEach((it, j) => { if (set.has(j)) pts += it.flag ? C.flag : C.falseAlarm; });
  return Math.max(0, pts);
}
const flagsIn = items => items.filter(it => it.flag).length;

// ---- graphs shared by call and branch ----
const optsOf = n => n.replies || n.choices || [];
export function walk(seg, path, { timeouts = false } = {}) {
  let id = seg.start; const steps = []; let meter = 0;
  for (let k = 0; k <= 20; k++) {
    if (seg.endings?.[id]) return { end: id, steps, meter: Math.max(0, Math.min(100, meter)) };
    const n = seg.nodes?.[id]; if (!n) return null;
    const p = Array.isArray(path) ? path[k] : undefined;
    if (p === undefined || p === null) return { end: null, steps, at: id, meter };
    let next;
    if (p === -1 && timeouts) next = n.onTimeout;
    else { const o = optsOf(n)[p]; next = o?.next; meter += Number(o?.breach) || 0; }
    if (!next) return null;
    steps.push({ node: id, pick: p }); id = next;
  }
  return null;
}
// Shortest route (in nodes) from start to the best ending, and that route itself.
export function bestPath(seg) {
  const best = Math.max(...Object.values(seg.endings || {}).map(e => e.pts || 0));
  const q = [[seg.start, []]], seen = new Set();
  while (q.length) {
    const [id, path] = q.shift();
    const end = seg.endings?.[id]; if (end) { if ((end.pts || 0) === best) return { nodes: path.length, path, end: id }; continue; }
    if (seen.has(id)) continue; seen.add(id);
    const n = seg.nodes?.[id]; if (!n) continue;
    optsOf(n).forEach((o, i) => q.push([o.next, [...path, { node: id, pick: i }]]));
  }
  return { nodes: 2, path: [], end: null };
}
function graphMax(seg) { return Math.max(0, ...Object.values(seg.endings || {}).map(e => e.pts || 0)); }
function graphScore(seg, ans, timeouts) {
  const path = Array.isArray(ans?.path) ? ans.path.slice(0, 21).map(Number) : [];
  const r = walk(seg, path, { timeouts });
  const decisions = Math.max(2, bestPath(seg).nodes);
  if (!r || !r.end) return { pts: 0, max: graphMax(seg), gate: false, decisions, end: null, meter: r?.meter || 0 };
  const e = seg.endings[r.end];
  return { pts: e.pts || 0, max: graphMax(seg), gate: Boolean(e.ok), decisions, end: r.end, meter: r.meter };
}
function graphValidate(seg, ctx, { timeouts, kids, minN, maxN }) {
  const e = [], nodes = seg.nodes || {}, ends = seg.endings || {}, ids = Object.keys(nodes);
  const timeoutTargets = new Set(Object.values(nodes).map(n => n.onTimeout).filter(Boolean));
  if (!nodes[seg.start]) e.push('start must be a node');
  if (ids.length < minN || ids.length > maxN) e.push(`needs ${minN} to ${maxN} nodes (has ${ids.length})`);
  for (const [id, n] of Object.entries(nodes)) {
    const o = optsOf(n);
    if (o.length < 2 || o.length > 3) e.push(`node ${id} needs 2 or 3 ${kids}`);
    for (const x of o) {
      if (!x.text || !(nodes[x.next] || ends[x.next])) e.push(`node ${id}: every ${kids.slice(0, -1)} needs text and a next that exists (got "${x.next}")`);
      if (kids === 'choices' && (!Number.isInteger(x.breach) || x.breach < 0 || x.breach > 100 || !x.why)) e.push(`node ${id}: choices need why and an integer breach 0 to 100`);
    }
    if (timeouts && seg.timer && !n.onTimeout && !timeoutTargets.has(id)) e.push(`node ${id} needs onTimeout because the call has a timer (nodes reached by a timeout are exempt)`);
    if (n.onTimeout && (!nodes[n.onTimeout] || ends[n.onTimeout])) e.push(`node ${id}: onTimeout must point to a node, never an ending`);
    if (n.who && n.who !== 'narrator' && !ctx.cast.has(n.who)) e.push(`node ${id}: who "${n.who}" is not in cast`);
    if (n.focus && !ctx.props.has(n.focus)) e.push(`node ${id}: focus "${n.focus}" is not a prop id`);
  }
  // reachable and acyclic
  const seen = new Set(), stack = new Set();
  const dfs = id => {
    if (ends[id]) return; if (stack.has(id)) { e.push(`cycle through ${id}`); return; } if (seen.has(id)) return;
    seen.add(id); stack.add(id);
    const n = nodes[id]; if (n) { for (const x of optsOf(n)) dfs(x.next); if (n.onTimeout) dfs(n.onTimeout); }
    stack.delete(id);
  };
  dfs(seg.start);
  for (const id of ids) if (!seen.has(id)) e.push(`node ${id} cannot be reached`);
  const max = graphMax(seg), endList = Object.values(ends);
  if (!endList.some(x => x.ok && x.pts === max)) e.push('the best-scoring ending must be ok: true');
  for (const [id, x] of Object.entries(ends)) {
    if (!x.title || !x.outcome || !Number.isInteger(x.pts)) e.push(`ending ${id} needs title, outcome and integer pts`);
    if (!x.ok && x.pts !== 0) e.push(`ending ${id}: unsafe endings score 0`);
  }
  if (!endList.some(x => !x.ok)) e.push('needs at least one unsafe ending, so the decision matters');
  return e;
}
function luhnValid(d) { let s = 0; for (let i = 0; i < d.length; i++) { let n = +d[d.length - 1 - i]; if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; }
function realLookingIds(text) { return (String(text).match(/\b\d[\d ]{11,16}\d\b/g) || []).map(x => x.replace(/\s/g, '')).filter(d => d.length === 13 && luhnValid(d)); }

export const GAMES = {
  sweep: {
    score(s, a = {}) {
      let pts = 0, gate = null;
      s.spots.forEach((sp, i) => { pts += tagScore(sp.items, arr(a.flags?.[i])); });
      if (s.choices) { const ok = Boolean(s.choices[a.choice]?.ok); gate = ok; if (ok) pts += C.decision; }
      return { pts, max: this.max(s), gate, decisions: s.spots.length + (s.choices ? 1 : 0) };
    },
    max: s => s.spots.reduce((m, sp) => m + flagsIn(sp.items) * C.flag, 0) + (s.choices ? C.decision : 0),
    lines(s, k, add) { add(k, s.say || GAME_LINES.sweepStart); s.spots.forEach((sp, n) => add(`${k}/s${n}`, sp.say)); if (s.choices) { add(`${k}/ask`, s.ask); s.choices.forEach((c, i) => add(`${k}/c${i}`, c.outcome)); } },
    expectedMs: s => 4000 + 2500 * s.spots.reduce((n, sp) => n + sp.items.length, 0),
    validate(s, ctx) {
      const e = [], sp = s.spots || [];
      if (sp.length < 2 || sp.length > 6) e.push('sweep needs 2 to 6 spots');
      if (uniq(sp.map(x => x.prop)).length !== sp.length) e.push('sweep spots must use different props');
      for (const x of sp) {
        if (!ctx.props.has(x.prop)) e.push(`spot prop "${x.prop}" is not a prop id in env.props`);
        if (!x.label || !x.title || !ctx.SIM_KINDS.includes(x.kind)) e.push(`spot "${x.prop}" needs label, title and a valid kind`);
        if (!x.items?.length || x.items.length > 5 || x.items.some(it => !it.text || !it.why || typeof it.flag !== 'boolean')) e.push(`spot "${x.prop}" needs 1 to 5 items with text, why and boolean flag`);
      }
      const all = sp.flatMap(x => x.items || []);
      if (!all.some(it => it.flag) || !all.some(it => !it.flag)) e.push('sweep needs at least one flag and at least one harmless item');
      if (s.choices) choicesCheck(s, e);
      return e;
    }
  },
  triage: {
    score(s, a = {}) {
      let pts = 0, gate = null; const picks = a.picks || {};
      const crit = s.cards.map((c, i) => [c, i]).filter(([c]) => c.critical);
      const acts = s.actions || ['trust', 'verify', 'report'], safe = (c, p) => acts.includes(p) && triageSafe(c, p);
      s.cards.forEach((c, i) => { if (picks[i] === c.answer) pts += C.card; else if (safe(c, picks[i])) pts += C.card / 2; });
      if (crit.length) gate = crit.every(([c, i]) => safe(c, picks[i]));
      return { pts, max: this.max(s), gate, decisions: s.cards.length };
    },
    max: s => s.cards.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.triageStart); },
    expectedMs: s => 3500 * s.cards.length,
    validate(s) {
      const e = [], acts = s.actions || ['trust', 'verify', 'report'], cards = s.cards || [];
      if (acts.length < 2 || acts.length > 4 || acts.some(x => !TRIAGE_ACTIONS.includes(x))) e.push('triage actions must be 2 to 4 of trust, verify, report, delete');
      if (cards.length < 4 || cards.length > 16) e.push('triage needs 4 to 16 cards');
      for (const c of cards) if (!acts.includes(c.answer) || !TRIAGE_KINDS.includes(c.kind) || !c.text || !c.why) e.push(`triage card "${String(c.text).slice(0, 30)}" needs kind, text, why and an answer from actions`);
      if (acts.includes('trust') && cards.filter(c => c.answer === 'trust').length < Math.ceil(cards.length * .3)) e.push('at least 30% of triage cards must be genuine (answer trust)');
      if (cards.filter(c => c.critical).length > 3) e.push('at most 3 critical cards');
      if (cards.some(c => c.strict !== undefined && typeof c.strict !== 'boolean')) e.push('triage strict must be true or false');
      return e;
    }
  },
  spotfake: {
    score(s, a = {}) {
      const realSide = s.left.real ? 'left' : 'right', fake = realSide === 'left' ? 'right' : 'left';
      const ok = a.pick === realSide;
      let tagPts = 0;
      for (const side of ['left', 'right']) for (const j of uniq(arr(a.tags?.[side]))) { const it = s[side].items[j]; if (it) tagPts += it.flag ? C.flag : C.falseAlarm; }
      return { pts: (ok ? C.pick : 0) + Math.max(0, tagPts), max: this.max(s), gate: ok, decisions: 2, fake };
    },
    max: s => C.pick + flagsIn((s.left.real ? s.right : s.left).items) * C.flag,
    lines(s, k, add) { add(k, s.say || GAME_LINES.spotStart); add(`${k}/ask`, s.ask || GAME_LINES.spotStart); },
    expectedMs: s => 6000 + 2000 * (s.left.items.length + s.right.items.length),
    validate(s, ctx) {
      const e = [];
      if (!s.left || !s.right || Boolean(s.left.real) === Boolean(s.right.real)) { e.push('spotfake needs left and right, exactly one with real: true'); return e; }
      if (!ctx.SIM_KINDS.includes(s.kind)) e.push('spotfake needs a valid kind');
      const real = s.left.real ? s.left : s.right, fake = s.left.real ? s.right : s.left;
      if (real.items?.some(it => it.flag)) e.push('only the fake side may have flag: true items');
      const f = flagsIn(fake.items || []);
      if (f < 2 || f > 5 || !(fake.items || []).some(it => !it.flag)) e.push('the fake side needs 2 to 5 flags and at least one harmless item');
      if ([...real.items || [], ...fake.items || []].some(it => !it.text)) e.push('every spotfake item needs text');
      if ((fake.items || []).some(it => !it.why)) e.push('every item on the fake side needs why');
      return e;
    }
  },
  call: {
    score(s, a) { return graphScore(s, a, true); },
    max: graphMax,
    lines(s, k, add) {
      for (const [id, n] of Object.entries(s.nodes)) add(`${k}/n:${id}`, n.line, n.who || s.caller);
      for (const [id, x] of Object.entries(s.endings)) add(`${k}/e:${id}`, x.outcome, x.who || 'narrator');
      add(k, s.say);
    },
    expectedMs(s) { const p = bestPath(s); return read(words(p.path.map(x => s.nodes[x.node].line).join(' '))) + 3000 * p.nodes; },
    validate(s, ctx) {
      const e = graphValidate(s, ctx, { timeouts: true, kids: 'replies', minN: 2, maxN: 7 });
      if (!ctx.cast.has(s.caller)) e.push(`call caller "${s.caller}" is not in cast`);
      for (const [id, n] of Object.entries(s.nodes || {})) if (!n.line) e.push(`call node ${id} needs a line`);
      if (s.focus && !ctx.props.has(s.focus)) e.push(`focus "${s.focus}" is not a prop id`);
      return e;
    }
  },
  branch: {
    score(s, a) { return graphScore(s, a, false); },
    max: graphMax,
    lines(s, k, add) {
      for (const [id, n] of Object.entries(s.nodes)) { add(`${k}/n:${id}`, n.say, n.who || 'narrator'); add(`${k}/n:${id}/ask`, n.ask); }
      for (const [id, x] of Object.entries(s.endings)) add(`${k}/e:${id}`, x.outcome, x.who || 'narrator');
      add(k, s.say);
    },
    expectedMs(s) { const p = bestPath(s); return read(words(p.path.map(x => `${s.nodes[x.node].say || ''} ${s.nodes[x.node].ask || ''}`).join(' '))) + 3000 * p.nodes; },
    validate(s, ctx) {
      const e = graphValidate(s, ctx, { timeouts: false, kids: 'choices', minN: 2, maxN: 6 });
      for (const [id, n] of Object.entries(s.nodes || {})) {
        if (!n.ask) e.push(`branch node ${id} needs ask`);
        if (n.artefact && (!ctx.SIM_KINDS.includes(n.artefact.kind) || !n.artefact.title || !n.artefact.body)) e.push(`branch node ${id}: artefact needs a valid kind, title and body`);
      }
      return e;
    }
  },
  board: {
    score(s, a = {}) { let pts = 0; for (const c of s.cards) if (a.place?.[c.id] === c.target) pts += C.card; return { pts, max: this.max(s), gate: null, decisions: s.cards.length }; },
    max: s => s.cards.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.boardStart); },
    expectedMs: s => 3000 * s.cards.length,
    validate(s) {
      const e = [], t = s.targets || [], c = s.cards || [], tids = t.map(x => x.id);
      if (t.length < 2 || t.length > 4 || uniq(tids).length !== t.length || t.some(x => !x.label)) e.push('board needs 2 to 4 targets with unique ids and labels');
      if (c.length < 4 || c.length > 8 || uniq(c.map(x => x.id)).length !== c.length) e.push('board needs 4 to 8 cards with unique ids');
      for (const x of c) if (!tids.includes(x.target) || !x.text || !x.why) e.push(`board card ${x.id} needs text, why and a target that exists`);
      for (const id of tids) if (!c.some(x => x.target === id)) e.push(`board target ${id} gets no cards`);
      return e;
    }
  },
  order: {
    score(s, a = {}) {
      const n = s.steps.length, o = arr(a.order);
      const ok = o.length === n && uniq(o).length === n && o.every(i => i >= 0 && i < n);
      let pts = 0, gate = s.firstCritical ? false : null;
      if (ok) {
        const pos = new Map(o.map((step, p) => [step, p])); let good = 0, all = 0;
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { all++; if (pos.get(i) < pos.get(j)) good++; }
        pts = Math.round(C.orderMax * good / all);
        if (s.firstCritical) gate = o[0] === 0;
      }
      return { pts, max: C.orderMax, gate, decisions: s.firstCritical ? 2 : 1 };
    },
    max: () => C.orderMax,
    lines(s, k, add) { add(k, s.say || GAME_LINES.orderStart); },
    expectedMs: s => 3000 * s.steps.length,
    validate(s) {
      const e = [], st = s.steps || [];
      if (st.length < 4 || st.length > 7) e.push('order needs 4 to 7 steps');
      if (st.some(x => !x.text || !x.why) || uniq(st.map(x => x.text)).length !== st.length) e.push('order steps need unique text and a why');
      return e;
    }
  },
  redact: {
    score(s, a = {}) {
      const m = new Set(arr(a.marked)); let pts = 0;
      s.spans.forEach((sp, i) => { if (m.has(i)) pts += sp.pii ? C.span : C.falseAlarm; });
      const crit = s.spans.map((sp, i) => [sp, i]).filter(([sp]) => sp.critical);
      return { pts: Math.max(0, pts), max: this.max(s), gate: crit.length ? crit.every(([, i]) => m.has(i)) : null, decisions: s.spans.filter(x => x.pii).length };
    },
    max: s => s.spans.filter(x => x.pii).length * C.span,
    lines(s, k, add) { add(k, s.say || GAME_LINES.redactStart); },
    expectedMs: s => 1500 * s.spans.length,
    validate(s, ctx) {
      const e = [], sp = s.spans || [], pii = sp.filter(x => x.pii);
      if (sp.length < 4 || sp.length > 16) e.push('redact needs 4 to 16 spans');
      if (pii.length < 2 || pii.length > 6) e.push('redact needs 2 to 6 personal information spans');
      if (sp.length - pii.length < 2) e.push('redact needs at least 2 ordinary spans');
      for (const x of pii) if (!PII.includes(x.pii) || !x.why) e.push(`redact span "${x.text}" needs a pii type from the list and a why`);
      if (!ctx.SIM_KINDS.includes(s.kind)) e.push('redact needs a valid kind');
      for (const x of sp) if (realLookingIds(x.text).length) e.push(`"${x.text}" passes the SA ID checksum: use a fictional number that does not`);
      return e;
    }
  }
};
function choicesCheck(s, e) {
  if (!s.ask) e.push('a final decision needs ask');
  if (s.choices.filter(c => c.ok).length !== 1) e.push('exactly one correct choice required');
  if (s.choices.some(c => !c.text || !c.outcome)) e.push('every choice needs text and outcome');
}
export const GAME_TYPES = Object.keys(GAMES);
export const LAYOUT_FOR = { say: 'brief', learn: 'brief', wrap: 'brief', talk: 'cinema', call: 'cinema', sim: 'stage', sweep: 'stage', redact: 'stage', quiz: 'stage', branch: 'stage', spotfake: 'split', triage: 'lane', board: 'board', order: 'board' };

// The perfect set of raw actions for a segment: used by tests and the content validator.
export function bestAnswer(s) {
  const flagged = items => items.map((it, j) => (it.flag ? j : -1)).filter(j => j >= 0);
  switch (s.t) {
    case 'sweep': return { flags: Object.fromEntries(s.spots.map((sp, i) => [i, flagged(sp.items)])), ...(s.choices ? { choice: s.choices.findIndex(c => c.ok) } : {}) };
    case 'triage': return { picks: Object.fromEntries(s.cards.map((c, i) => [i, c.answer])) };
    case 'spotfake': { const real = s.left.real ? 'left' : 'right', fake = real === 'left' ? 'right' : 'left'; return { pick: real, tags: { [fake]: flagged(s[fake].items), [real]: [] } }; }
    case 'call': case 'branch': return { path: bestPath(s).path.map(x => x.pick) };
    case 'board': return { place: Object.fromEntries(s.cards.map(c => [c.id, c.target])) };
    case 'order': return { order: s.steps.map((_, i) => i) };
    case 'redact': return { marked: s.spans.map((sp, i) => (sp.pii ? i : -1)).filter(i => i >= 0) };
    default: return {};
  }
}
