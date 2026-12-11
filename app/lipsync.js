// Word-driven lip sync. Turns the spoken text into a timeline of mouth shapes (visemes), then follows a clock:
//  - pre-rendered audio with a cue file (ElevenLabs /with-timestamps alignment, Kokoro captioned_speech word times,
//    or Rhubarb output converted at render time): exact timings
//  - pre-rendered audio without cues: estimated timeline stretched to the audio's real duration
//  - browser speech: estimated timeline, re-synced on every word boundary event the voice reports
// Output is { open, wide } in 0..1, read by the 3D character and the 2D portrait every frame.

// open, wide per shape (Rhubarb-style A..H + X)
const SHAPE = { X: [.04, .5], A: [0, .55], B: [.28, .7], C: [.5, .8], D: [.9, .6], E: [.62, .35], F: [.38, .12], G: [.16, .62], H: [.45, .6] };
const DIGRAPH = { th: 'H', sh: 'F', ch: 'F', ph: 'G', wh: 'F', oo: 'F', ee: 'C', ea: 'C', ou: 'E', ow: 'E', ai: 'D', ay: 'C' };
function shapeOf(ch) {
  if ('mbp'.includes(ch)) return 'A';
  if ('fv'.includes(ch)) return 'G';
  if ('a'.includes(ch)) return 'D';
  if ('ei'.includes(ch)) return 'C';
  if ('o'.includes(ch)) return 'E';
  if ('uwq'.includes(ch)) return 'F';
  if ('l'.includes(ch)) return 'H';
  if ('y'.includes(ch)) return 'C';
  if (/[a-z0-9]/.test(ch)) return 'B';
  return 'X';
}
const syllables = w => Math.max(1, (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) || []).length);

// Estimated timeline: [{ i: charIndex, t: startMs, s: shape }], plus total duration.
export function estimate(text, rate = 1) {
  const cues = [], words = [...text.matchAll(/[A-Za-z0-9'’]+|[.,;:!?]/g)];
  let t = 0;
  for (const m of words) {
    const w = m[0];
    if (/^[.,;:!?]$/.test(w)) { cues.push({ i: m.index, t, s: 'X' }); t += (w === ',' ? 180 : 320) / rate; continue; }
    const dur = (110 + syllables(w) * 170) / rate, lw = w.toLowerCase(), parts = [];
    for (let k = 0; k < lw.length; k++) {
      const dg = DIGRAPH[lw.slice(k, k + 2)];
      if (dg) { parts.push({ k, s: dg }); k++; continue; }
      const s = shapeOf(lw[k]); if (!parts.length || parts.at(-1).s !== s) parts.push({ k, s });
    }
    parts.forEach((p, n) => cues.push({ i: m.index + p.k, t: t + dur * n / parts.length, s: p.s }));
    t += dur + 40 / rate;
    cues.push({ i: m.index + w.length, t: t - 40 / rate, s: 'X' });
  }
  return { cues, total: t };
}

// Exact timeline from per-character alignment (ElevenLabs style: characters[], character_start_times_seconds[]).
export function fromAlignment(text, al) {
  const cues = [];
  (al.characters || []).forEach((c, i) => { const s = shapeOf(c.toLowerCase()); if (!cues.length || cues.at(-1).s !== s) cues.push({ i, t: al.character_start_times_seconds[i] * 1000, s }); });
  const end = al.character_end_times_seconds?.at(-1);
  return { cues, total: end ? end * 1000 : (cues.at(-1)?.t || 0) + 200 };
}
// Word timings (Kokoro-FastAPI captioned_speech: [{ word, start_time, end_time }]): shapes spread across each word.
export function fromWords(text, words) {
  const cues = []; let from = 0;
  for (const w of words) {
    const i = text.indexOf(w.word, from); if (i >= 0) from = i + w.word.length;
    const sub = estimate(w.word), span = (w.end_time - w.start_time) * 1000;
    for (const c of sub.cues) cues.push({ i: Math.max(0, i) + c.i, t: w.start_time * 1000 + c.t / sub.total * span, s: c.s });
  }
  return { cues, total: (words.at(-1)?.end_time || 0) * 1000 };
}

let tl = null, clock = () => 0, scale = 1, offset = 0, speaker = null, cur = { open: 0, wide: .5 }, shape = 'X';
let ci = 0, held = false, heldT = 0;  // ci: cursor into the cues (each frame walks forward from here, not from 0)

export function begin({ text, cues = null, rate = 1, who = null, getTime = null }) {
  tl = cues || estimate(text, rate); speaker = who; scale = 1; offset = 0; ci = 0; held = false;
  const t0 = performance.now();
  clock = getTime || (() => performance.now() - t0);
}
// Audio duration became known: stretch an estimated timeline to it.
export function fitTo(ms) { if (tl && tl.total > 0 && ms > 0) scale = ms / tl.total; }
const cueAt = charIndex => { if (!tl) return null; for (const x of tl.cues) if (x.i >= charIndex) return x; return null; };
// Browser voice reported a word boundary (or a new sentence piece started) at charIndex: shift so that cue happens now.
// Called from speech events, so it stays cheap: one pass over the cues, no allocation.
export function boundary(charIndex) {
  const c = cueAt(charIndex); if (!c) return;
  held = false; offset = c.t * scale - clock();
}
// Between sentence pieces the voice is silent: close the mouth until the next piece starts.
export function hold(charIndex) {
  if (!tl) return;
  const c = cueAt(charIndex); held = true; heldT = c ? c.t : tl.total;
}
export const duration = () => (tl ? tl.total * scale : 0);
export function end() { tl = null; speaker = null; held = false; ci = 0; }
export const currentSpeaker = () => speaker;
// How far through the line the voice is: the character index of the current cue (for caption highlighting).
export function spokenIndex() {
  if (!tl) return -1;
  return tl.cues[ci]?.i ?? -1;
}

// Called every animation frame; smoothed so shapes blend over ~70 ms.
export function mouth(dt = 1 / 60) {
  let target = SHAPE.X; shape = 'X';
  if (tl && !held) {
    const t = (clock() + offset) / scale, cues = tl.cues;
    if (ci >= cues.length || (cues[ci] && cues[ci].t > t)) ci = 0;  // clock moved back (re-sync): walk again from the start
    while (ci + 1 < cues.length && cues[ci + 1].t <= t) ci++;
    const c = cues[ci] && cues[ci].t <= t ? cues[ci] : null;
    if (c && t < tl.total + 150) { target = SHAPE[c.s]; shape = c.s; }
  } else if (tl && held) {
    while (ci + 1 < tl.cues.length && tl.cues[ci + 1].t <= heldT) ci++;
  }
  const k = Math.min(1, dt / .07);
  cur = { open: cur.open + (target[0] - cur.open) * k, wide: cur.wide + (target[1] - cur.wide) * k };
  return { ...cur, shape, speaker };
}
