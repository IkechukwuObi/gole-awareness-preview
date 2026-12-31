// Game mechanics: one entry per new segment type. Pure functions shared by the server and the browser.
// Each entry knows how to score raw learner actions (never a client score), its maximum, which lines are spoken,
// how long it should take, and how to validate authored content. See research/blueprint.md section 1.
import { estimate, BUCKETS } from './crack.mjs';
export const GAME_SCORING = { flag: 10, falseAlarm: -3, decision: 50, card: 10, span: 10, orderMax: 40, pick: 50 };
export const TRIAGE_ACTIONS = ['trust', 'verify', 'report', 'delete'];
// scene (alias person) = something in front of you in the room; teams = a Microsoft Teams chat (chat is drawn as WhatsApp).
export const TRIAGE_KINDS = ['mail', 'sms', 'chat', 'teams', 'call', 'web', 'qr', 'scene', 'person'];
export const PII = ['name', 'id', 'phone', 'email', 'address', 'bank', 'health', 'biometric', 'child', 'other'];

// How to play: what the learner must do, said out loud and shown on screen before they act. Ike, 31 Dec: "explain what
// the user must do before they do it... speak to them like humans, direct them". Spoken the first time a game type
// appears in an episode; the steps stay on screen every time.
export const HOWTO = {
  spotfake: { steps: ['Read both messages', 'Tap the one you think is genuine', 'Then tap what gave the fake away'], say: 'Here is what to do. Read both messages carefully. Tap the button under the one you think is genuine. Then tap every part of the fake that gave it away.' },
  sim: { steps: ['Tap anything that looks wrong', 'Then choose what you would do'], say: 'Here is what to do. Read the message, and tap anything that looks wrong, like the sender, the link or the deadline. Then choose what you would do.' },
  triage: { steps: ['Read each message', 'Choose: trust it, check it another way, or report it'], say: 'Here is what to do. Each message comes up one at a time. Read it, then tap trust it, check it another way, or report it.' },
  sweep: { steps: ['Tap each glowing object in the room', 'Tap what looks wrong', 'Then make your decision'], say: 'Here is what to do. Tap each glowing object in the room, or pick it from the list. Tap anything that looks wrong, then come back and decide.' },
  call: { steps: ['Listen to the caller', 'Pick what you would say each time'], say: 'Here is what to do. Listen to the caller. Each time they stop, pick what you would say back.' },
  branch: { steps: ['Read what is happening', 'Pick what you would do', 'Each choice changes what happens next'], say: 'Here is what to do. Read what is happening and pick what you would do. Every choice changes what happens next.' },
  board: { steps: ['Pick up each card', 'Drop it in the column where it belongs'], say: 'Here is what to do. Drag each card into the column where it belongs. You can also tap a card, then tap its column.' },
  order: { steps: ['Put the steps in order', 'Use the arrows to move a step up or down', 'Then check your order'], say: 'Here is what to do. Put these steps in the order you would do them. Use the arrows to move a step up or down, then check your order.' },
  redact: { steps: ['Tap every piece of personal information', 'Then send it'], say: 'Here is what to do. Tap every piece of personal information to black it out. Only send it when nothing private is left.' },
  quiz: { steps: ['Pick the best answer'], say: 'Here is what to do. Read the question and tap the best answer. If you miss, you get one more try for half the points.' },
  inbox: { steps: ['Open each email', 'Check the sender and the links', 'Keep it or report it'], say: 'Here is what to do. Open each email. Check who really sent it and where the links go. Then keep it, or report it as phishing.' },
  phone: { steps: ['Open each notification', 'Choose what to do with it'], say: 'Here is what to do. Open each notification on the phone, and choose what you would do with it.' },
  crack: { steps: ['Guess how long each password lasts', 'Run the test', 'Then build your own'], say: 'Here is what to do. For each password, guess how long it would survive a cracking rig, then run the test and see.' },
  gate: { steps: ['Check each visitor against the log', 'Sign them in, call the host, or refuse entry'], say: 'Here is what to do. You are on reception. Check each visitor against today\'s log, then sign them in, call their host, or refuse entry.' },
  wifi: { steps: ['Tap each network to look closer', 'Mark any traps', 'Join the safe one'], say: 'Here is what to do. Tap each network to look closer. Mark any that look like a trap, then join the safe one.' },
  terminal: { steps: ['Tap a command or type one', 'Find what happened', 'Answer the questions'], say: 'Here is what to do. Tap a command, or type your own, to search the logs. When you have found what happened, answer the questions.' },
  case: { steps: ['Open the three parts of the case', 'Choose what would have stopped it'], say: 'Here is what to do. This really happened in South Africa. Tap each part of the case file to open it, then choose what would have stopped it.' }
};
// Difficulty rises episode by episode. Level n is the episode's place in its course. Higher levels give fewer second
// chances and more time pressure; they never change what counts as a pass.
export const LEVEL_NAMES = ['Starter', 'Core', 'Challenge', 'Hard', 'Expert', 'Boss round'];
export const levelOf = (course, episode) => Math.max(1, Math.min(LEVEL_NAMES.length, course.episodes.indexOf(episode) + 1));
export const LEVEL_RULES = n => ({ retry: n <= 3, timers: n >= 3, clock: n >= 5, timerScale: n >= 4 ? .75 : 1 });
export const LEVEL_LINES = Object.fromEntries(LEVEL_NAMES.map((nm, i) => [`level${i + 1}`,
  [`Level 1, ${nm}. We start easy.`, `Level 2, ${nm}. A little harder now.`, `Level 3, ${nm}. Timers are on from here.`, `Level 4, ${nm}. No second tries from here on.`, `Level 5, ${nm}. Beat the clock is on. Stay sharp.`, `Level 6, ${nm}. Everything you have learned, all at once.`][i]]));

export const GAME_LINES = {
  sweepStart: 'Look around. Open everything before you decide.',
  triageStart: 'Sort each one. Trust it, check it another way, or report it.',
  triageReview: 'Here are the ones that got past you.',
  spotStart: 'One of these is genuine. Which one?',
  spotProve: 'Now tap the parts of the fake message that gave it away. Tap as many as you find, then press Done.',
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
  redactClean: 'Clean. Only what the recipient needs left the building.',
  inboxStart: 'Work through the inbox. Check who really sent each one and where the links go, then report or keep it.',
  inboxDone: 'Here is how your inbox went.',
  gateStart: 'You are on reception. Check every visitor against today\'s log before you let anyone in.',
  gateDone: 'Here is who you let in, and who you should have.',
  crackStart: 'How long would each of these passwords last against a cracking rig? Make your guess, then run it.',
  crackDone: 'Here is how long each one really lasted.',
  crackBuild: 'Now make your own passphrase that passes the policy. Do not type a password you really use.',
  wifiStart: 'Pick the network you would join. Tap each one to look closer, and mark any that look like a trap.',
  wifiDone: 'Here is what each of those networks really was.',
  terminalStart: 'Here are the logs. Filter them to find what happened, then give your findings.',
  terminalDone: 'Here are the findings.',
  phoneStart: 'Your phone has been busy. Open each notification and decide what to do.',
  phoneDone: 'Here is how you handled your phone.'
};
// Triage: "check another way" and "report it" are both safe moves (the courses teach: report when unsure). Picking the
// other safe move earns half the card's points and never fails a critical gate. A card with strict: true needs its exact answer.
export const TRIAGE_SAFE_ALT = { verify: 'report', report: 'verify' };
export const triageSafe = (c, p) => p === c.answer || (!c.strict && TRIAGE_SAFE_ALT[c.answer] === p);

const C = GAME_SCORING;
export const GATE_ACTIONS = ['admit', 'call', 'deny'];
export const WIFI_LOCKS = ['open', 'wpa2', 'wpa3', 'hotspot'];
export const PHONE_APPS = ['sms', 'whatsapp', 'bank', 'mail', 'auth', 'call'];
export const PHONE_ACTIONS = ['trust', 'verify', 'report'];
const TERM_PTS = 20;
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
// Reception: calling the host and refusing entry are both safe ways to stop someone; the other one earns half.
// Admitting someone who should have been stopped, or turning away a booked visitor, earns nothing.
function gatePts(v, p) {
  if (!GATE_ACTIONS.includes(p)) return 0;
  if (p === v.answer) return C.card;
  if (p === 'admit' || v.answer === 'admit') return 0;  // admitting someone to stop, or turning away a booked visitor
  return C.card / 2;
}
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
  },
  // ---- realistic tool simulations (rendered by app/games.js) ----
  // Inbox: an email client with 4 to 8 messages. Each is reported as phishing or kept. Hovering reveals real addresses.
  inbox: {
    score(s, a = {}) {
      const picks = obj(a.picks); let pts = 0;
      s.mails.forEach((m, i) => { if (picks[i] === (m.phish ? 'report' : 'keep')) pts += C.card; });
      const crit = s.mails.map((m, i) => [m, i]).filter(([m]) => m.critical);
      return { pts, max: this.max(s), gate: crit.length ? crit.every(([, i]) => picks[i] === 'report') : null, decisions: s.mails.length };
    },
    max: s => s.mails.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.inboxStart); },
    expectedMs: s => 5000 + 6000 * s.mails.length,
    validate(s) {
      const e = [], m = s.mails || [];
      if (m.length < 4 || m.length > 8) e.push('inbox needs 4 to 8 mails');
      if (m.filter(x => x.phish).length < 2 || m.filter(x => !x.phish).length < 2) e.push('inbox needs at least 2 phishing and 2 genuine mails');
      for (const x of m) {
        if (!x.from || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(x.addr || '') || !x.subject || !x.body || !x.why || !x.time) e.push(`inbox mail "${x.subject}" needs from, a real looking addr, subject, time, body and why`);
        if (typeof x.phish !== 'boolean') e.push(`inbox mail "${x.subject}" needs phish true or false`);
        if (x.critical && !x.phish) e.push(`inbox mail "${x.subject}": only phishing mails can be critical`);
        for (const l of x.links || []) if (!l.text || !/^https?:\/\/[^\s]+$/.test(l.url || '')) e.push(`inbox mail "${x.subject}": every link needs text and a full url`);
      }
      if (m.filter(x => x.critical).length > 3) e.push('at most 3 critical mails');
      return e;
    }
  },
  // Gate: reception desk. Visitors arrive one by one; check them against today's log. Admit, call the host, or deny.
  gate: {
    score(s, a = {}) {
      const picks = obj(a.picks); let pts = 0;
      s.visitors.forEach((v, i) => { pts += gatePts(v, picks[i]); });
      const crit = s.visitors.map((v, i) => [v, i]).filter(([v]) => v.critical);
      return { pts, max: this.max(s), gate: crit.length ? crit.every(([, i]) => GATE_ACTIONS.includes(picks[i]) && picks[i] !== 'admit') : null, decisions: s.visitors.length };
    },
    max: s => s.visitors.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.gateStart); },
    expectedMs: s => 4000 + 7000 * s.visitors.length,
    validate(s) {
      const e = [], v = s.visitors || [], log = s.log || [];
      if (v.length < 3 || v.length > 7) e.push('gate needs 3 to 7 visitors');
      if (log.length < 2 || log.length > 10 || log.some(x => !x.name || !x.company || !x.host || !x.time)) e.push('gate log needs 2 to 10 bookings with name, company, host and time');
      if (!v.some(x => x.answer === 'admit') || !v.some(x => x.answer !== 'admit')) e.push('gate needs at least one visitor to admit and one to stop');
      for (const x of v) {
        if (!x.name || !x.idName || !x.company || !x.reason || !x.host || !x.why || !GATE_ACTIONS.includes(x.answer)) e.push(`gate visitor "${x.name}" needs name, idName, company, reason, host, why and an answer of admit, call or deny`);
        if (x.critical && x.answer === 'admit') e.push(`gate visitor "${x.name}": a critical visitor must not be an admit`);
        if (x.answer === 'admit' && !log.some(b => b.name === x.name && b.company === x.company)) e.push(`gate visitor "${x.name}" is admitted but not on the log`);
      }
      if (v.filter(x => x.critical).length > 3) e.push('at most 3 critical visitors');
      return e;
    }
  },
  // Crack: password lab. Guess how long each password survives a cracking rig, then build a passphrase (unscored practice:
  // what the learner types never leaves the device and is never part of the answers).
  crack: {
    score(s, a = {}) {
      const picks = obj(a.picks); let pts = 0;
      s.probes.forEach((p, i) => { if (picks[i] === p.answer) pts += C.card; });
      return { pts, max: this.max(s), gate: null, decisions: s.probes.length };
    },
    max: s => s.probes.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.crackStart); if (s.build) add(`${k}/build`, s.build.say || GAME_LINES.crackBuild); },
    expectedMs: s => 6000 + 5000 * s.probes.length + (s.build ? 15000 : 0),
    validate(s) {
      const e = [], p = s.probes || [];
      if (p.length < 3 || p.length > 6) e.push('crack needs 3 to 6 probes');
      for (const x of p) {
        if (!x.pw || !x.why || !Object.keys(BUCKETS).includes(x.answer)) e.push(`crack probe "${x.pw}" needs pw, why and an answer of day, years or centuries`);
        else { const got = estimate(x.pw, { extra: s.ban || [] }).bucket; if (got !== x.answer) e.push(`crack probe "${x.pw}": the estimator says ${got}, the answer says ${x.answer}`); }
      }
      if (new Set(p.map(x => x.answer)).size < 2) e.push('crack probes need at least two different answers');
      if (s.build && (!Number.isInteger(s.build.min) || s.build.min < 8 || s.build.min > 30)) e.push('crack build.min must be 8 to 30');
      return e;
    }
  },
  // Wifi: a phone's Wi-Fi list at a public place. Mark the suspicious networks, then join the safe option.
  wifi: {
    score(s, a = {}) {
      const nets = s.networks, flags = uniq(arr(a.flags)).filter(j => j >= 0 && j < nets.length);
      const pick = Number.isInteger(a.pick) && a.pick >= 0 && a.pick < nets.length ? a.pick : -1;
      let pts = 0; for (const j of flags) pts += nets[j].flag ? C.flag : C.falseAlarm;
      const ok = pick >= 0 && Boolean(nets[pick].best);
      return { pts: Math.max(0, pts) + (ok ? C.decision : 0), max: this.max(s), gate: ok, decisions: 2 };
    },
    max: s => s.networks.filter(n => n.flag).length * C.flag + C.decision,
    lines(s, k, add) { add(k, s.say || GAME_LINES.wifiStart); },
    expectedMs: s => 6000 + 3500 * s.networks.length,
    validate(s) {
      const e = [], n = s.networks || [];
      if (n.length < 3 || n.length > 7) e.push('wifi needs 3 to 7 networks');
      if (n.filter(x => x.best).length !== 1) e.push('wifi needs exactly one best network');
      if (n.some(x => x.best && x.flag)) e.push('the best network cannot be flagged');
      if (!n.some(x => x.flag)) e.push('wifi needs at least one suspicious network');
      for (const x of n) if (!x.ssid || !x.why || !WIFI_LOCKS.includes(x.lock) || !(x.bars >= 1 && x.bars <= 4)) e.push(`wifi network "${x.ssid}" needs ssid, why, lock (${WIFI_LOCKS.join(', ')}) and bars 1 to 4`);
      if (!s.place) e.push('wifi needs a place');
      return e;
    }
  },
  // Terminal: a SOC log hunt. Filter real looking logs with simple commands, then answer what happened.
  terminal: {
    score(s, a = {}) {
      const ans = obj(a.answers); let pts = 0;
      s.asks.forEach((q, i) => { if (ans[i] === q.answer) pts += TERM_PTS; });
      const crit = s.asks.map((q, i) => [q, i]).filter(([q]) => q.critical);
      return { pts, max: this.max(s), gate: crit.length ? crit.every(([q, i]) => ans[i] === q.answer) : null, decisions: s.asks.length };
    },
    max: s => s.asks.length * TERM_PTS,
    lines(s, k, add) { add(k, s.say || GAME_LINES.terminalStart); },
    expectedMs: s => 15000 + 1200 * s.rows.length + 6000 * s.asks.length,
    validate(s) {
      const e = [], cols = s.cols || [], rows = s.rows || [], asks = s.asks || [];
      if (cols.length < 3 || cols.length > 8 || uniq(cols).length !== cols.length || cols.some(c => !/^[a-z_]+$/.test(c))) e.push('terminal needs 3 to 8 unique lower case column names');
      if (rows.length < 6 || rows.length > 40 || rows.some(r => !Array.isArray(r) || r.length !== cols.length)) e.push('terminal needs 6 to 40 rows, each with one value per column');
      if (asks.length < 1 || asks.length > 3) e.push('terminal needs 1 to 3 asks');
      for (const q of asks) if (!q.q || !q.why || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) e.push(`terminal ask "${q.q}" needs q, why, 2 to 4 options and a valid answer index`);
      if (!asks.some(q => q.critical)) e.push('terminal needs at least one critical ask');
      if (!s.file || !s.host) e.push('terminal needs host and file');
      return e;
    }
  },
  // Phone: a lock screen with notifications (SMS, WhatsApp, bank app, email). Open each one and decide.
  phone: {
    score(s, a = {}) {
      const picks = obj(a.picks), acts = s.actions || PHONE_ACTIONS; let pts = 0;
      const safe = (n, p) => acts.includes(p) && triageSafe(n, p);
      s.notes.forEach((n, i) => { if (picks[i] === n.answer) pts += C.card; else if (safe(n, picks[i])) pts += C.card / 2; });
      const crit = s.notes.map((n, i) => [n, i]).filter(([n]) => n.critical);
      return { pts, max: this.max(s), gate: crit.length ? crit.every(([n, i]) => safe(n, picks[i])) : null, decisions: s.notes.length };
    },
    max: s => s.notes.length * C.card,
    lines(s, k, add) { add(k, s.say || GAME_LINES.phoneStart); },
    expectedMs: s => 5000 + 5000 * s.notes.length,
    validate(s) {
      const e = [], n = s.notes || [], acts = s.actions || PHONE_ACTIONS;
      if (acts.some(x => !TRIAGE_ACTIONS.includes(x)) || acts.length < 2) e.push('phone actions must be 2 to 4 of trust, verify, report, delete');
      if (n.length < 3 || n.length > 7) e.push('phone needs 3 to 7 notifications');
      for (const x of n) if (!PHONE_APPS.includes(x.app) || !x.from || !x.text || !x.why || !acts.includes(x.answer) || !x.time) e.push(`phone note "${String(x.text).slice(0, 30)}" needs app (${PHONE_APPS.join(', ')}), from, time, text, why and an answer from actions`);
      if (!n.some(x => x.answer === 'trust')) e.push('phone needs at least one genuine notification');
      if (n.filter(x => x.critical).length > 3) e.push('at most 3 critical notifications');
      return e;
    }
  },
  // Case file: a real, publicly reported South African incident. The learner opens each part of the file, then picks
  // the habit that would have stopped it. A first wrong pick gets a second try for half the points. Never a pass gate.
  case: {
    score(s, a = {}) {
      const ok = Boolean(s.choices?.[a.pick]?.ok), opened = arr(a.opened).filter(j => j >= 0 && j < (s.facts || []).length);
      const pts = ok ? Math.round(C.decision * (a.tries === 2 ? .5 : 1)) : 0;
      return { pts: pts + new Set(opened).size * 5, max: this.max(s), gate: null, decisions: 1 };
    },
    max: s => C.decision + (s.facts || []).length * 5,
    lines(s, k, add) { add(k, s.say); (s.facts || []).forEach((f, n) => add(`${k}/f${n}`, f.text)); add(`${k}/ask`, s.ask); (s.choices || []).forEach((c, i) => add(`${k}/c${i}`, c.outcome)); },
    expectedMs: s => 6000 + 3500 * (s.facts || []).length,
    validate(s) {
      const e = [];
      if (!s.headline || !s.outlet || !s.date || !s.say) e.push('case needs headline, outlet, date and say');
      if (!/^https:\/\/[^\s]+$/.test(s.url || '')) e.push('case needs the https address of its original source');
      if (!s.facts || s.facts.length < 2 || s.facts.length > 4 || s.facts.some(f => !f.label || !f.text)) e.push('case needs 2 to 4 facts with label and text');
      if (!s.choices || s.choices.length !== 3) e.push('case needs exactly 3 choices');
      else choicesCheck(s, e);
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
export const LAYOUT_FOR = { say: 'brief', learn: 'brief', wrap: 'brief', talk: 'cinema', call: 'cinema', sim: 'stage', sweep: 'stage', redact: 'stage', quiz: 'stage', branch: 'stage', spotfake: 'split', triage: 'lane', board: 'board', order: 'board', inbox: 'lane', gate: 'lane', crack: 'board', wifi: 'stage', terminal: 'lane', phone: 'stage', case: 'stage' };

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
    case 'inbox': return { picks: Object.fromEntries(s.mails.map((m, i) => [i, m.phish ? 'report' : 'keep'])) };
    case 'gate': return { picks: Object.fromEntries(s.visitors.map((v, i) => [i, v.answer])) };
    case 'crack': return { picks: Object.fromEntries(s.probes.map((p, i) => [i, p.answer])) };
    case 'wifi': return { flags: s.networks.map((n, j) => (n.flag ? j : -1)).filter(j => j >= 0), pick: s.networks.findIndex(n => n.best) };
    case 'terminal': return { answers: Object.fromEntries(s.asks.map((q, i) => [i, q.answer])) };
    case 'phone': return { picks: Object.fromEntries(s.notes.map((n, i) => [i, n.answer])) };
    case 'case': return { opened: s.facts.map((_, j) => j), pick: s.choices.findIndex(c => c.ok), tries: 1 };
    default: return {};
  }
}
