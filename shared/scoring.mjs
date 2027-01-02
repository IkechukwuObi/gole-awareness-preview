// Pure functions shared by the server and the browser. No Node imports here.
import { GAMES, GAME_LINES, HOWTO, LEVEL_LINES } from './games.mjs';
export const SCORING = { flag: 10, falseAlarm: -3, decision: 50, quiz: 20 };
export const PASS_SHARE = 0.7;
export const RULE_VERSION = 4;  // 4: on triage, verify and report are both safe (half points for the other one)
// A wrong first pick gets a reply and one more try. A right answer on the retry earns half the points; the pass mark is only judged at the end.
export const RETRY_SHARE = 0.5;
const tried = (answers, i) => (answers.tries?.[i] === 2 ? RETRY_SHARE : 1);

// Server side scoring. answers = { flags: {segIdx: [itemIdx]}, choices: {segIdx: idx}, quiz: {segIdx: idx},
//   game: {segIdx: raw actions for a game segment}, conf: {segIdx: 1|2|3}, tries: {segIdx: 1|2} }. Nothing the client says about its own score is trusted.
// Pass: every gate decision safe and at least 70% of points (blueprint section 2).
export function scoreEpisode(ep, answers = {}) {
  let score = 0, max = 0, flagsFound = 0, flagsTotal = 0, falseAlarms = 0, decisions = 0, decisionsOk = 0, quizTotal = 0, quizOk = 0;
  const gates = [], perSegment = [];
  ep.segments.forEach((s, i) => {
    if (s.t === 'sim') {
      const raw = answers.flags?.[i], tagged = new Set((Array.isArray(raw) ? raw : []).map(Number).filter(Number.isInteger));
      let pts = 0;
      s.items.forEach((it, j) => {
        if (it.flag) flagsTotal++;
        if (tagged.has(j)) { if (it.flag) { flagsFound++; pts += SCORING.flag; } else { falseAlarms++; pts += SCORING.falseAlarm; } }
      });
      pts = Math.max(0, pts);
      const ok = Boolean(s.choices[answers.choices?.[i]]?.ok);
      decisions += 2; if (ok) { decisionsOk++; pts += Math.round(SCORING.decision * tried(answers, i)); }
      const m = s.items.filter(x => x.flag).length * SCORING.flag + SCORING.decision;
      gates.push({ segIdx: i, type: 'sim', safe: ok }); score += pts; max += m; perSegment.push({ segIdx: i, pts, max: m });
    } else if (s.t === 'quiz') {
      quizTotal++; decisions++;
      const ok = answers.quiz?.[i] === s.answer, got = ok ? Math.round(SCORING.quiz * tried(answers, i)) : 0; if (ok) { quizOk++; score += got; }
      max += SCORING.quiz; perSegment.push({ segIdx: i, pts: got, max: SCORING.quiz });
    } else if (GAMES[s.t]) {
      const r = GAMES[s.t].score(s, answers.game?.[i] || {});
      score += r.pts; max += r.max; decisions += r.decisions;
      if (r.gate !== null && r.gate !== undefined) gates.push({ segIdx: i, type: s.t, safe: r.gate });
      perSegment.push({ segIdx: i, pts: r.pts, max: r.max, ...(r.end ? { end: r.end, meter: r.meter } : {}) });
    }
  });
  const gatesSafe = gates.every(g => g.safe);
  const passed = gates.length > 0 && gatesSafe && score >= Math.round(max * PASS_SHARE);
  const pct = max ? score / max : 0;
  const stars = !passed ? 0 : pct >= .9 && falseAlarms === 0 ? 3 : pct >= .9 ? 2 : 1;
  return { score, max, passed, stars, gates, perSegment, rule: RULE_VERSION, flagsFound, flagsTotal, falseAlarms, decisions, decisionsOk, quizTotal, quizOk };
}

// Every line the narrator speaks, with a stable key. The player only ever speaks these exact strings,
// so pre-rendered studio audio covers the whole course.
export const GENERIC_LINES = {
  inspect: 'Inspect this carefully. Tap anything that looks wrong.',
  ask: 'What do you do?',
  ask2: 'Your move. How do you handle this one?',
  ask3: 'So, what would you do here?',
  ask4: 'Over to you. What happens next?',
  endEpisode: 'That is the end of this episode.',
  endEpisode2: 'And that wraps up this episode.',
  endEpisode3: 'That brings this episode to a close.',
  passedLast: 'Well done. That completes the course.',
  tryAgain: 'Not quite. Have another look. You get one more try.',
  tryAgain2: 'Close, but not that one. Look again, you still have a second try.',
  tryAgain3: 'Not that one. Take another look before you answer again.',
  retry: 'Have another go. Every attempt makes the patterns easier to spot.',
  retry2: 'Give it another go. Each round makes the warning signs easier to see.',
  ...GAME_LINES,
  ...Object.fromEntries(Object.entries(HOWTO).map(([t, h]) => [`how_${t}`, h.say])),
  ...LEVEL_LINES
};
// Lines said many times in a course come in a few wordings, picked in turn, so the same sentence is not heard again and again.
export function varied(key, n) {
  const opts = Object.keys(GENERIC_LINES).filter(k => k === key || (k.startsWith(key) && /^\d+$/.test(k.slice(key.length)))).map(k => GENERIC_LINES[k]);
  return opts[((n % opts.length) + opts.length) % opts.length];
}
// the question after a message with no question of its own: a different wording for each such message in an episode
export function simAsk(course, epIdx, segIdx) {
  const ep = course.episodes[epIdx]; let n = epIdx;
  for (let i = 0; i < segIdx; i++) if (ep.segments[i].t === 'sim' && !ep.segments[i].ask) n++;
  return varied('ask', n);
}
// Worded differently after each episode, so the guide never says the same closing line twice in a course.
const NEXT_LINES = [
  t => `Well done. Ready for the next episode: ${t}?`,
  t => `Nicely handled. Up next is ${t}. Shall we carry on?`,
  t => `That one is behind you. ${t} is waiting when you are.`,
  t => `Good work. Next on the list: ${t}.`,
  t => `You earned that. When you are ready, we move on to ${t}.`,
  t => `Strong finish. Let's head into ${t}.`
];
export const nextEpisodeLine = (title, n = 0, course = null) => course?.phrases?.next?.[n] || NEXT_LINES[((n % NEXT_LINES.length) + NEXT_LINES.length) % NEXT_LINES.length](title);
// Round 10 (Ike, 2 Jan: "Don't let any lesson, any game, or any template sound the same"): each course carries its own
// wording for the lines the app says around the lessons (course.phrases), and each game its own feedback (segment.phr).
// The shared lines above are only a fallback for content that has none.
const FALLBACK = { endEpisode: 'endEpisode', inspect: 'inspect', passedLast: 'passedLast', tryAgain: 'tryAgain', retry: 'retry' };
export function phrase(course, key, n = 0) {
  const p = course?.phrases?.[key];
  if (Array.isArray(p) && p.length) return p[((n % p.length) + p.length) % p.length];
  if (typeof p === 'string' && p) return p;
  return FALLBACK[key] ? varied(FALLBACK[key], n) : '';
}
// the how-to for a game type in this course: said out loud, and its sentences shown as the steps
export function howFor(course, t) {
  const say = course?.phrases?.how?.[t];
  if (!say) return HOWTO[t] || null;
  return { say, steps: say.match(/[^.?!]+[.?!]+/g).map(x => x.trim()).filter(Boolean) };
}

export function narrationLines(course) {
  const out = [], add = (key, text, who = 'narrator') => text && out.push({ key, text, who });
  course.episodes.forEach((ep, e) => {
    ep.segments.forEach((s, i) => {
      const k = `${course.id}/${ep.id}/${i}`;
      if (s.t === 'say') add(k, s.text, s.who || 'narrator');
      if (s.t === 'talk') s.lines.forEach((l, j) => add(`${k}/l${j}`, l.text, l.who));
      if (s.t === 'learn') add(k, s.say || s.body);
      if (s.t === 'wrap') add(k, s.say);
      if (s.t === 'sim') { add(k, s.say); add(k + '/ask', s.ask || simAsk(course, e, i)); s.choices.forEach((ch, c) => add(`${k}/c${c}`, ch.outcome)); }
      if (s.t === 'quiz') { add(k, s.q); add(k + '/why', s.why); }
      if (GAMES[s.t]) GAMES[s.t].lines(s, k, (key, text, who) => add(key, text, who || s.who || 'narrator'));
    });
    const nx = course.episodes[e + 1]; if (nx) add(`${course.id}/${ep.id}/next`, nextEpisodeLine(nx.title, e, course));
    ep.segments.forEach((s, i) => { const k = `${course.id}/${ep.id}/${i}`; for (const [pk, t] of Object.entries(s.phr || {})) if (pk !== 'hint' && pk !== 'alt' && pk !== 'bad') add(`${k}/phr_${pk}`, t); });
  });
  const P = course.phrases;
  if (!P) { for (const [k, t] of Object.entries(GENERIC_LINES)) add(`${course.id}/_/${k}`, t); return out; }
  (P.level || []).forEach((t, n) => add(`${course.id}/_/level${n + 1}`, t));
  for (const k of ['passedLast', 'endEpisode', 'inspect']) add(`${course.id}/_/${k}`, P[k]);
  for (const k of ['retry', 'tryAgain']) (P[k] || []).forEach((t, n) => add(`${course.id}/_/${k}${n}`, t));
  for (const [t, say] of Object.entries(P.how || {})) add(`${course.id}/_/how_${t}`, say);
  return out;
}

export function fnv1a(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }

// Engagement integrity: was the episode actually done, or clicked through?
// telemetry = { totalMs, segments: [{ i, ms, activeMs, hiddenMs }] } recorded by the player.
export const INTEGRITY = { wordsPerMinute: 230, readShare: .45, minShareTotal: .4, minShareSegment: .2, maxHiddenShare: .6, minDecisionMs: 6000 };
const words = s => String(s || '').split(/\s+/).filter(Boolean).length;
export function expectedMs(seg) {
  const read = n => Math.max(2500, n / INTEGRITY.wordsPerMinute * 60000 * INTEGRITY.readShare);
  if (seg.t === 'say') return read(words(seg.text));
  if (seg.t === 'talk') return read(words(seg.lines.map(l => l.text).join(' '))) * 1.4;
  if (seg.t === 'learn') return read(words(seg.body) + words((seg.points || []).join(' ')));
  if (seg.t === 'wrap') return read(words((seg.points || []).join(' ')));
  if (seg.t === 'sim') return 6000 + seg.items.length * 2500;
  if (seg.t === 'quiz') return 4000;
  if (GAMES[seg.t]) return GAMES[seg.t].expectedMs(seg);
  return 2000;
}
export function assessEngagement(ep, telemetry) {
  const segs = Array.isArray(telemetry?.segments) ? telemetry.segments : [];
  const byIdx = new Map(segs.map(s => [Number(s.i), s]));
  let expected = 0, active = 0, hidden = 0, shortSegs = 0, fastDecisions = 0;
  ep.segments.forEach((seg, i) => {
    const e = expectedMs(seg), t = byIdx.get(i), a = Math.max(0, Math.min(Number(t?.activeMs) || 0, 30 * 60e3));
    expected += e; active += a; hidden += Math.max(0, Number(t?.hiddenMs) || 0);
    if (a < e * INTEGRITY.minShareSegment) shortSegs++;
    if ((seg.t === 'sim' || seg.t === 'spotfake' || seg.t === 'call' || seg.t === 'branch') && a < Math.min(INTEGRITY.minDecisionMs, e * .5)) fastDecisions++; // short calls can be answered quickly at a normal pace
  });
  const total = Math.max(1, Number(telemetry?.totalMs) || active);
  const reasons = [];
  if (active < expected * INTEGRITY.minShareTotal) reasons.push(`Finished in ${Math.round(active / 1000)}s of an expected ${Math.round(expected / 1000)}s`);
  if (shortSegs >= 2) reasons.push(`${shortSegs} steps skipped almost instantly`);
  if (fastDecisions) reasons.push('Simulation answered without inspecting it');
  let integrity = reasons.length ? 'rushed' : 'ok';
  if (integrity === 'ok' && hidden / total > INTEGRITY.maxHiddenShare) { integrity = 'distracted'; reasons.push('The page was in the background for most of the episode'); }
  return { integrity, reasons, expectedSec: Math.round(expected / 1000), activeSec: Math.round(active / 1000), durationSec: Math.round(total / 1000) };
}
