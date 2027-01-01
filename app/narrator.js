// Voices with three tiers, chosen per line:
// 1. Pre-rendered audio from /audio/manifest.json (self-hosted Kokoro or ElevenLabs), keyed by a hash of the text,
//    with an optional lip sync cue track. Skipped in the demo build, which has no audio folder.
// 2. The browser's own speech synthesis. Every character gets a voice of their own gender from a table of known
//    voice names per platform (browsers do not report a voice's gender), South African English first.
// 3. Silent captions, timed to reading speed (muted, no speech engine, or the device refused speech).
// Lip sync follows the actual words in every tier (see lipsync.js). Captions are drawn by the caller and are always
// shown; spokenIndex() tells a caller how far the voice has got, for highlighting.
//
// Timing rules (release checklist 2.1, 2.2):
// - One line at a time. speak() stops whatever is playing and cancels any line still waiting to start.
// - When a page or a new segment opens (enterScene()), its first line waits ENTRY_DELAY_MS (1.2 s) so the learner
//   sees the screen before the voice starts. Lines that answer something the learner just did start at once
//   (after a short gap when another line had to be cut off, because Safari drops a line spoken straight after
//   cancel()). A change of speaker straight after a line gets a natural pause.
import { fnv1a } from '../shared/scoring.mjs';
import { plain } from './ui.js';
import * as lip from './lipsync.js';
import { respell, setPronunciation, listPronunciations } from './pronounce.js';

const AUDIO = window.SHIELD_DEMO ? 'audio/' : '/audio/';  // the demo build is a static folder and serves audio next to index.html
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let manifest = {}, muted = false, current = null, talking = false, token = 0;
try { muted = localStorage.getItem('gs-muted') === '1'; } catch { /* storage unavailable */ }

// Speaking speed chosen in Settings (localStorage "gs-speech-rate"): a multiplier on every character's own rate,
// on studio audio playback, and on caption timing when nothing is spoken. Kept between 0.8 and 1.3.
const RATE_KEY = 'gs-speech-rate';
const clampRate = x => { const n = +x; return Number.isFinite(n) && n > 0 ? Math.max(.8, Math.min(1.3, n)) : 1; };
let userRate = 1;
try { userRate = clampRate(localStorage.getItem(RATE_KEY) || 1); } catch { /* storage unavailable */ }
export const getRate = () => userRate;
export function setRate(x) {
  userRate = clampRate(x);
  try { localStorage.setItem(RATE_KEY, String(userRate)); } catch { /* ignore */ }
  cache.clear();  // voices are re-tuned with the new speed on the next line
}

let ENTRY_DELAY_MS = 1200;
const CUT_GAP_MS = 180, TURN_GAP_MS = 280;
let entryAt = -Infinity, entryPending = false, lastEnd = -Infinity, lastWho = null;
// A page or a new segment just appeared: its first line waits ENTRY_DELAY_MS from now.
export function enterScene() { entryAt = performance.now(); entryPending = true; }
export function setEntryDelay(ms) { ENTRY_DELAY_MS = Math.max(0, Math.min(3000, +ms || 0)); }

export async function initNarrator() {
  // Voices load late on phones (Chrome on Android fills the list only after voiceschanged), so ask for them now,
  // in every build. The demo build has no pre-rendered audio, so it skips the manifest only.
  if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); }
  enterScene();
  // Pre-recorded voices (Kokoro, one voice per character) ship with every build, the demo build included.
  try { const r = await fetch(`${AUDIO}manifest.json`, { cache: 'no-cache' }); if (r.ok) manifest = (await r.json()).lines || {}; } catch { /* no rendered audio yet */ }
  manifestDone();
}
let manifestDone; const manifestReady = new Promise(r => { manifestDone = r; setTimeout(r, 8000); });
// A line's recording: keyed by the speaker's voice and the text, so the same words said by two characters keep two voices.
const entryFor = (voice, clean) => manifest[fnv1a(`${voice?.id || 'narrator'}|${clean}`)] || manifest[fnv1a(clean)];
const fileOf = e => (typeof e === 'string' ? e : e?.file);
// No wait before a line: clips for the lines coming up are fetched ahead (a few at a time) and kept as blobs.
const ready = new Map(), fetching = new Map(), READY_MAX = 48;
function warm(file) {
  if (!file || ready.has(file) || fetching.has(file)) return fetching.get(file);
  const p = fetch(`${AUDIO}${file}`, { priority: 'high' }).then(r => (r.ok ? r.blob() : null)).then(b => {
    fetching.delete(file); if (!b) return;
    ready.set(file, URL.createObjectURL(b));
    while (ready.size > READY_MAX) { const [k, u] = ready.entries().next().value; ready.delete(k); URL.revokeObjectURL(u); }
  }).catch(() => fetching.delete(file));
  fetching.set(file, p); return p;
}
// prefetch([{ text, voice }]): fetch the recordings for these lines, in order, two at a time.
export async function prefetch(list = []) {
  if (muted) return;
  await manifestReady;  // the course page can ask before the list of recordings has arrived
  const files = list.map(l => fileOf(entryFor(l.voice, plain(l.text)))).filter(f => f && !ready.has(f));
  for (let i = 0; i < files.length; i += 2) await Promise.all(files.slice(i, i + 2).map(warm));
}
// Voice timing for quality checks: how long each line waited between its start and the first sound.
const stats = [];
export const voiceStats = () => stats.slice();
export const hasClip = (text, voice) => Boolean(fileOf(entryFor(voice, plain(text))));

// ---- sound on phones ----
// iPhone and iPad play speech only after the page has spoken once inside a tap, and Chrome (desktop and Android)
// refuses speech until the person has interacted with the page. So the first tap anywhere unlocks sound: a silent
// clip for the media player and an empty, silent utterance for the speech engine. If speech still does not start,
// a "Tap for sound" button appears, and tapping it unlocks and replays the line.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let heard = false, lastArgs = null, pill = null, voiceCount = 0;
const cache = new Map();               // voice id -> { v, pitch, rate }
function loadVoices() {
  if (!synth) return;
  const n = synth.getVoices().length;
  if (n && n !== voiceCount) { voiceCount = n; cache.clear(); }
}
const waitVoices = ms => new Promise(res => {
  if (!synth || synth.getVoices().length) return res();
  const t = setTimeout(res, ms);
  synth.addEventListener?.('voiceschanged', () => { clearTimeout(t); res(); }, { once: true });
});
// Runs on every tap until the device has actually spoken once (a tap that does not count as a gesture on one
// browser counts on the next one).
export function unlockAudio() {
  if (heard) return;
  try { const a = new Audio(SILENT); a.volume = 0; a.play()?.catch?.(() => {}); } catch { /* no media player */ }
  if (synth) {
    try { synth.resume?.(); if (!synth.speaking && !synth.pending) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.rate = 2; synth.speak(u); } } catch { /* not supported */ }
    loadVoices();
  }
}
const UNLOCK_EVENTS = ['touchend', 'pointerup', 'click', 'keydown'];
const gotSound = () => { if (heard) return; heard = true; for (const ev of UNLOCK_EVENTS) removeEventListener(ev, unlockAudio, true); };
for (const ev of UNLOCK_EVENTS) addEventListener(ev, unlockAudio, { capture: true, passive: true });
function showPill() {
  if (muted || pill?.isConnected) return;
  pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'sound-pill'; pill.setAttribute('aria-label', 'Turn on sound');
  pill.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg><span>Tap for sound</span>';
  pill.onclick = () => { heard = false; unlockAudio(); hidePill(); if (lastArgs) speak(lastArgs[0], lastArgs[1], lastArgs[2], { delay: 150 }); };
  document.body.appendChild(pill);
}
function hidePill() { pill?.remove(); pill = null; }

export const isTalking = () => talking;
export const isMuted = () => muted;
export const mouth = dt => lip.mouth(dt);
// Character index (in the caption text) the voice has reached, or -1 when nothing is playing. Cheap every frame.
export const spokenIndex = () => lip.spokenIndex();
export function setMuted(v) { muted = Boolean(v); try { localStorage.setItem('gs-muted', muted ? '1' : '0'); } catch { /* ignore */ } if (muted) { stop(); hidePill(); } }
export const hasStudioVoice = () => Object.keys(manifest).length > 0;
// How natural the voices on this device are: 'natural' when a neural voice is installed (Edge's online voices,
// Apple premium voices), 'basic' otherwise, 'none' with no speech engine. Settings uses it to suggest a better browser.
export function voiceQuality() {
  const all = synth ? synth.getVoices().filter(v => /^en/i.test(langOf(v))) : [];
  if (!all.length) return 'none';
  return all.some(v => /natural|neural|online|premium|enhanced/i.test(v.name)) ? 'natural' : 'basic';
}
export const hasSAVoice = () => (synth ? synth.getVoices() : []).some(v => /^en-ZA/i.test(langOf(v)));

// ---- the one line that is playing (or waiting to start) ----
let job = null;
export function stop() {
  token++; talking = false; lip.end();
  const j = job; job = null;
  if (j) { j.dead = true; for (const t of j.timers) clearTimeout(t); j.timers.clear(); }
  if (current) { current.pause(); current = null; }
  try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch { /* not supported */ }
  j?.finish?.();
}

// Chrome keeps talking after a reload or when the tab navigates away, and iOS can leave a half spoken line queued.
try { synth?.cancel(); } catch { /* not supported */ }
addEventListener('pagehide', () => stop());
// Tab hidden: hold the line and pick it up again from the current sentence when the learner comes back.
document.addEventListener('visibilitychange', () => {
  if (!job) return;
  if (document.hidden) job.suspend?.(); else job.resume?.();
});

// ---- per character browser voice ----
// Browsers do not say whether a voice is male or female, so known voice names are listed per platform.
// Sources: Readium Speech voice list (github.com/readium/speech, json/en.json, BSD 3-Clause), Microsoft Edge read
// aloud voices, Apple and Android voice names as they appear in speechSynthesis.getVoices().
const F_NAMES = new Set('leah libby sonia natasha hayley clara heather neerja emily yan asilia molly ezinne rosa luna imani jenny aria michelle emma emmamultilingual ava avamultilingual zira hazel susan catherine linda heera tessa kate stephanie serena martha matilda karen moira fiona tara isha sangeeta veena samantha allison nicky zoe victoria'.split(' '));
const M_NAMES = new Set('luke ryan thomas william williammultilingual liam prabhat connor chilemba mitchell abeo james wayne elimu guy eric steffan christopher roger andrew andrewmultilingual brian brianmultilingual david mark george richard ravi sean daniel oliver arthur jamie lee gordon aman rishi evan nathan tom alex aaron'.split(' '));
const CHILD = /\b(ana|maisie|joelle|junior)\b/i;
// Novelty and robotic voices (Apple's sound effect voices and the Eloquence set); never given to a character.
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|kathy|ralph|\bfred\b|grandma|grandpa|\beddy\b|\bflo\b|\breed\b|rocko|sandy|shelley|deranged|hysterical/i;
// Android and ChromeOS Google voices: short codes in the name, or numbered "Google UK English 3 (Natural)".
const ANDROID = { tpc: 'f', iob: 'f', iog: 'f', tpf: 'f', sfg: 'f', iom: 'm', iol: 'm', tpd: 'm', gba: 'f', gbc: 'f', gbg: 'f', rjs: 'm', gbb: 'm', gbd: 'm', aua: 'f', auc: 'f', aub: 'm', aud: 'm', ena: 'f', enc: 'f', end: 'm', ene: 'm' };
const NUMBERED = { us: { 1: 'f', 2: 'f', 3: 'm', 4: 'm', 5: 'f', 6: 'm', 7: 'f', 8: 'f' }, uk: { 1: 'm', 2: 'f', 3: 'm', 4: 'f', 5: 'm', 6: 'f', 7: 'f' }, australian: { 1: 'f', 2: 'm', 3: 'f', 4: 'm', 5: 'm' } };
const IS_ANDROID = /Android/i.test(navigator.userAgent || '');
const langOf = v => String(v.lang || '').replace('_', '-');
// 'f', 'm', '?' when the name tells nothing, or 'f?' (probably female). Chrome on Android often lists one entry per
// language ("English (United Kingdom)") that plays the phone's default voice for that language, which is a female
// voice on stock Google speech services, so those count as probably female there.
export function genderOf(v) {
  const low = String(v?.name || '').toLowerCase();
  if (/\bfemale\b/.test(low)) return 'f';
  if (/\bmale\b/.test(low)) return 'm';
  if (low === 'google us english') return 'f';
  const code = low.match(/x-([a-z]{3})-(?:local|network)/); if (code && ANDROID[code[1]]) return ANDROID[code[1]];
  if (/-language\b/.test(low)) return 'f';
  const num = low.match(/(?:google|chrome os) (us|uk|australian) english (\d)/); if (num) return NUMBERED[num[1]][num[2]] || '?';
  const tokens = low.replace(/^microsoft /, '').split(/[^a-z]+/).filter(Boolean);
  for (const t of tokens.slice(0, 2)) { if (F_NAMES.has(t)) return 'f'; if (M_NAMES.has(t)) return 'm'; }
  return IS_ANDROID ? 'f?' : '?';
}
const LANG_SCORE = l => (/^en-ZA/i.test(l) ? 40 : /^en-GB/i.test(l) ? 30 : /^en-(AU|IE)/i.test(l) ? 24 : /^en-NZ/i.test(l) ? 20 : /^en-US/i.test(l) ? 16 : /^en/i.test(l) ? 8 : -100);
const QUALITY = n => (/natural|neural/i.test(n) ? 30 : /online/i.test(n) ? 25 : /premium/i.test(n) ? 22 : /enhanced/i.test(n) ? 18 : /^google/i.test(n) ? 15 : /network/i.test(n) ? 12 : 5);
function scoreFor(v, want) {
  const g = genderOf(v), l = langOf(v);
  const match = !want.gender ? 0 : g === want.gender ? 100 : (g === 'f?' && want.gender === 'f') ? 60 : (g === '?' || g === 'f?') ? 0 : -100;
  return match + LANG_SCORE(l) + QUALITY(v.name) + (CHILD.test(v.name) ? -400 : 0);
}
const h = s => parseInt(fnv1a(String(s)), 16);
const group = id => String(id || 'narrator').split(':')[0];
let saved = {};
try { saved = JSON.parse(localStorage.getItem('gs-voices') || '{}'); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem('gs-voices', JSON.stringify(saved)); } catch { /* ignore */ } };

// The voice for one character. Different characters in the same course get different voices where the device has
// enough of the right gender; a course lead (narrator) and the host get the best one. The pick is remembered on
// this device so a character keeps the same voice across episodes and visits.
export function voiceFor(p = {}) { return pick(p).v; }
// whether this device has a voice that is surely this character's gender (a slow recording may wait longer for one)
function rightVoice(p = {}) { try { const c = pick(p); return Boolean(c.v) && (!p.gender || genderOf(c.v) === p.gender); } catch { return false; } }
function pick(p = {}) {
  const id = p.id || 'narrator';
  if (cache.has(id)) return cache.get(id);
  const all = synth ? synth.getVoices().filter(v => /^en/i.test(langOf(v)) && !NOVELTY.test(v.name)) : [];
  if (!all.length) return { v: null, ...tune(p, null, 0) };
  const ranked = all.map(v => [scoreFor(v, p), v]).sort((a, b) => b[0] - a[0]);
  const best = ranked[0][0], pool = ranked.filter(([s]) => s >= best - 25);
  const g = group(id), used = new Map();
  for (const [k, c] of cache) if (group(k) === g && c.v) used.set(c.v.name, (used.get(c.v.name) || 0) + 1);
  let choice = saved[id] && ranked.find(([s, v]) => v.name === saved[id] && s >= best - 20);
  if (!choice && /:narrator$|^host$|^narrator$/.test(id)) choice = pool[0];
  if (!choice) {
    // the best one is kept for the lead; a different voice of the right gender beats the same voice at another pitch
    const unused = list => list.filter(([, v]) => !used.has(v.name));
    const fresh = unused(pool.slice(pool.length > 1 ? 1 : 0)), wider = fresh.length ? fresh : unused(ranked.filter(([s]) => s >= best - 60 && s > 60));
    choice = wider.length ? wider[0] : [...pool].sort((a, b) => (used.get(a[1].name) || 0) - (used.get(b[1].name) || 0))[h(id) % Math.min(pool.length, 2)];
  }
  const v = choice[1], twins = used.get(v.name) || 0;
  if (saved[id] !== v.name) { saved[id] = v.name; save(); }
  const out = { v, ...tune(p, v, twins) };
  // two characters on one voice must never sound identical: keep their pitches at least 0.05 apart
  const near = () => [...cache].some(([k, c]) => group(k) === g && c.v === v && Math.abs(c.pitch - out.pitch) < .05);
  for (let i = 1; i < 6 && near(); i++) out.pitch = Math.max(.7, Math.min(1.35, out.pitch + (i % 2 ? .06 : -.12)));
  cache.set(id, out);
  return out;
}
// Pitch and rate. The character's own values first; then the gender fix: if the only voices on the device are of
// the other gender, pitch moves within natural limits (lower for a man, higher for a woman). Two characters
// sharing one voice are pulled apart a little.
function tune(p, v, twins) {
  const base = p.pitch ?? (1 + ((h(p.id || 'x') % 21) - 10) / 100 * (p.gender === 'm' ? .9 : 1.2));
  let pitch = base, rate = p.rate ?? (.96 + (h((p.id || 'x') + 'r') % 9) / 100);
  const g = v ? genderOf(v) : '?', natural = v && /natural|neural|online/i.test(v.name);
  if (natural) { pitch = 1 + (base - 1) * .5; rate = Math.min(1.02, rate + .02); }  // neural voices sound odd when pushed
  if (p.gender === 'm' && (g === 'f' || g === 'f?')) pitch = Math.min(pitch, .74);
  else if (p.gender === 'f' && g === 'm') pitch = Math.max(pitch, 1.28);
  else if (p.gender === 'm' && g === '?') pitch = Math.min(pitch, .95);
  if (twins) pitch += (twins % 2 ? -1 : 1) * .07 * Math.ceil(twins / 2);
  return { pitch: Math.max(.7, Math.min(1.35, pitch)), rate: Math.max(.7, Math.min(1.45, Math.max(.85, Math.min(1.1, rate)) * userRate)) };
}

// Long lines are spoken in sentence-sized pieces: Chrome cuts off a single utterance after about 14 seconds,
// and short pieces start faster on phones. A long sentence is split at a comma, semicolon or dash, then at a space.
// at = where the piece starts in the full line, for lip sync and caption progress.
const MAX_PIECE = 140;
export function pieces(text) {
  // A sentence ends at . ! or ? followed by a space or the end, so dots inside sars.gov.za or "..4471" never split a piece.
  const sentences = [...text.matchAll(/.+?(?:[.!?]+["'’”)]*(?=\s|$)\s*|$)/gs)].map(m => ({ text: m[0], at: m.index }));
  const out = [];
  for (const s of sentences.length ? sentences : [{ text, at: 0 }]) {
    let rest = s.text, at = s.at;
    while (rest.length > MAX_PIECE) {
      const head = rest.slice(0, MAX_PIECE);
      let cut = Math.max(head.lastIndexOf(', '), head.lastIndexOf('; '), head.lastIndexOf(': '), head.lastIndexOf(' – '), head.lastIndexOf(' - '));
      if (cut < 40) cut = head.lastIndexOf(' ');
      if (cut < 20) cut = MAX_PIECE - 1;
      out.push({ text: rest.slice(0, cut + 1), at }); at += cut + 1; rest = rest.slice(cut + 1);
    }
    // join short sentences so the voice does not stop after every few words
    const prev = out.at(-1);
    if (prev && prev.text.length + rest.length <= MAX_PIECE && prev.at + prev.text.length === at && /[.!?]["'’”)]*\s*$/.test(prev.text)) prev.text += rest;
    else if (rest.trim()) out.push({ text: rest, at });
  }
  return out.length ? out : [{ text, at: 0 }];
}

// Resolves when the line has finished (or been interrupted). Never rejects.
// voice = { id, gender, lang, pitch, rate }; who = speaker id for the 3D scene ('narrator', a cast id or 'host').
// opts.delay overrides the start delay in ms (0 = now).
export function speak(text, voice = {}, who = 'narrator', opts = {}) {
  const now = performance.now();
  const cut = Boolean(job) || Boolean(current) || Boolean(synth && (synth.speaking || synth.pending));
  stop();
  lastArgs = [text, voice, who];
  const my = token, clean = plain(text);
  let delay = cut ? CUT_GAP_MS : (who !== lastWho && now - lastEnd < 600 ? TURN_GAP_MS : 0);
  if (entryPending) { delay = Math.max(delay, entryAt + ENTRY_DELAY_MS - now); entryPending = false; }
  if (opts.delay != null) delay = opts.delay;
  const readMs = Math.min(14000, (1200 + clean.length * 55) / userRate);
  return new Promise(resolve => {
    const J = job = { dead: false, timers: new Set(), finish: null, suspend: null, resume: null, u: null };
    let finished = false;
    const done = () => {
      if (finished) return; finished = true;
      if (job === J) { job = null; talking = false; lip.end(); }
      lastEnd = performance.now(); lastWho = who;
      resolve();
    };
    J.finish = done;
    const later = (fn, ms) => { const t = setTimeout(() => { J.timers.delete(t); if (!J.dead && my === token) fn(); }, Math.max(0, ms)); J.timers.add(t); };
    later(start, delay);

    function start() {
      J.t0 = performance.now();
      const entry = entryFor(voice, clean), file = fileOf(entry);
      // round 8 check: every line said, with its speaker and whether a studio recording exists (no recording = phone voice)
      try { const L = (window.__gsSpoken ||= []); if (L.length < 4000) L.push({ who, id: voice?.id || 'narrator', g: voice?.gender || '', text: clean.slice(0, 160), clip: Boolean(file) }); } catch { /* ignore */ }
      if (!muted && file) studio(entry, file); else fallback();
    }
    // Round 8: a man must never be heard in a woman's voice (or the other way round). The phone's own voice stands in for a
    // missing or slow recording only when it is surely the right gender; otherwise the line shows as captions.
    function fallback() { if (muted || !synth) return synthesise(); const c = pick(voice); const g = c.v ? genderOf(c.v) : '?'; if (voice?.gender && g !== voice.gender) { stats.push({ who, tier: 'captions-wrong-gender', line: clean.slice(0, 50), device: c.v?.name || '' }); return silent(); } synthesise(); }
    // Captions only, timed to reading speed (muted, no speech engine, or speech refused). The mouth still moves.
    function silent() {
      if (J.dead) return;
      talking = true; J.suspend = J.resume = null;
      lip.begin({ text: clean, rate: userRate, who });
      // nobody is listening, only reading: pace to a brisk silent reading speed (about 280 words a minute), not to speech
      later(done, Math.min(Math.max(readMs, lip.duration()), (700 + clean.length * 42) / userRate) + 200);
    }
    function studio(entry, file) {
      const a = new Audio(ready.get(file) || `${AUDIO}${file}`); current = a;
      a.playbackRate = userRate; a.preservesPitch = true;
      const cues = entry?.alignment ? lip.fromAlignment(clean, entry.alignment) : entry?.words ? lip.fromWords(clean, entry.words) : null;
      const fail = () => { if (current === a) current = null; if (!J.dead && !talking) fallback(); };
      a.onplaying = () => { if (J.dead) return; if (!J.heard) { J.heard = true; stats.push({ who, tier: 'clip', cached: ready.has(file), waitMs: Math.round(performance.now() - J.t0) }); if (stats.length > 400) stats.shift(); } talking = true; gotSound(); hidePill(); };
      lip.begin({ text: clean, cues, who, getTime: () => a.currentTime * 1000 });
      a.onloadedmetadata = () => { if (!cues) lip.fitTo(a.duration * 1000); };
      a.onended = done;
      a.onerror = fail;
      // On a slow connection a recording that is not here yet must not leave the room silent: after 2 s the
      // device's own voice says this line instead (the recording keeps downloading for next time).
      if (!ready.has(file)) {
        const t = setTimeout(() => { J.timers.delete(t); if (J.dead || J.heard || current !== a) return; a.onplaying = a.onended = a.onerror = null; try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* ignore */ } current = null; warm(file); stats.push({ who, tier: 'late-clip', waitMs: 2000, line: clean.slice(0, 50), file }); fallback(); }, rightVoice(voice) ? 2000 : 5000);
        J.timers.add(t);
      }
      J.suspend = () => a.pause();
      J.resume = () => a.play().catch(() => {});
      a.play().catch(fail);
    }
    async function synthesise() {
      if (J.dead) return;
      if (muted || !synth) return silent();
      if (!synth.getVoices().length) await waitVoices(1500);
      if (J.dead || my !== token) return;
      const c = pick(voice), v = c.v, list = pieces(clean);
      let started = false, gaveUp = false, n = 0, retried = false, paused = false;
      const giveUp = () => {
        if (gaveUp || J.dead) return; gaveUp = true; J.u = null;
        try { synth.cancel(); } catch { /* ignore */ }
        showPill(); silent();
      };
      const sayPiece = () => {
        if (J.dead || gaveUp || paused || my !== token) return;
        if (n >= list.length) return done();
        const piece = list[n], spoken = respell(piece.text.replace(/\*/g, ' '));
        const u = new SpeechSynthesisUtterance(spoken.text); J.u = u;  // keep a reference: a collected utterance never fires onend
        u.lang = v ? v.lang : (voice.lang || 'en-ZA'); u.pitch = c.pitch; u.rate = c.rate; u.volume = 1;
        if (v) u.voice = v;
        u.onstart = () => {
          if (J.dead || paused || J.u !== u) return;
          if (!started) { started = true; stats.push({ who, tier: 'browser', line: clean.slice(0, 60), waitMs: Math.round(performance.now() - (J.t0 || performance.now())) }); gotSound(); hidePill(); talking = true; lip.begin({ text: clean, rate: c.rate, who }); }
          lip.boundary(piece.at);
        };
        u.onboundary = e => { if (J.u === u && !J.dead && e.charIndex >= 0) lip.boundary(piece.at + spoken.toSource(e.charIndex)); };
        u.onend = () => {
          if (J.dead || paused || J.u !== u) return;
          started = true; n++;
          if (n < list.length) lip.hold(list[n].at);
          sayPiece();
        };
        u.onerror = e => {
          if (J.dead || paused || gaveUp || J.u !== u || e.error === 'interrupted' || e.error === 'canceled') return;
          if (!started) giveUp(); else { n++; sayPiece(); }  // a failed middle piece is skipped, never repeated
        };
        try { synth.resume?.(); synth.speak(u); } catch { giveUp(); }
      };
      J.suspend = () => { if (gaveUp || paused) return; paused = true; J.u = null; lip.hold(list[Math.min(n, list.length - 1)].at); try { synth.cancel(); } catch { /* ignore */ } };
      J.resume = () => { if (!paused) return; paused = false; synth.resume?.(); later(sayPiece, 300); if (!started) later(() => { if (!started && !paused) giveUp(); }, 6000); };
      sayPiece();
      // The engine can sit "speaking" without a sound (Chrome after many cancels, Android while a network voice
      // loads). Nothing after 3 s: clear it and try once more. Nothing after 6 s: the device refused speech, so keep
      // the captions going and offer the sound button. Nothing happens while the tab is hidden and the line paused.
      later(() => { if (!started && !gaveUp && !paused && !retried) { retried = true; J.u = null; try { synth.cancel(); } catch { /* ignore */ } later(sayPiece, 200); } }, 3000);
      // Before the device has ever spoken (likely still locked) the sound button comes sooner.
      later(() => { if (!started && !paused) giveUp(); }, heard ? 6000 : 3500);
    }
  });
}

// ---- console helpers for testing on a real device (Safari Web Inspector, Chrome remote debugging) ----
// GoleVoice.voices()  every English voice on this device with the gender the picker gives it
// GoleVoice.cast()    which voice each character that has spoken so far was given
// GoleVoice.reset()   forget the remembered voice picks on this device
// GolePronounce.*     see pronounce.js
try {
  window.GoleVoice = {
    voices: () => (synth ? synth.getVoices() : []).filter(v => /^en/i.test(langOf(v))).map(v => ({ name: v.name, lang: v.lang, gender: genderOf(v), local: v.localService, skipped: NOVELTY.test(v.name) || CHILD.test(v.name) })),
    cast: () => [...cache].map(([id, c]) => ({ id, voice: c.v?.name || '(none)', lang: c.v?.lang || '', gender: c.v ? genderOf(c.v) : '', pitch: +c.pitch.toFixed(2), rate: +c.rate.toFixed(2) })),
    reset: () => { cache.clear(); saved = {}; save(); },
    rate: x => (x == null ? userRate : (setRate(x), userRate)),
    entryDelay: setEntryDelay
  };
  window.GolePronounce = {
    list: () => { const l = listPronunciations(); console.table?.(l); return l; },
    set: setPronunciation,
    test: (word, say) => { if (say) setPronunciation(word, say); return speak(word, { id: 'narrator', gender: 'f', lang: 'en-ZA' }, 'narrator', { delay: 0 }); }
  };
} catch { /* ignore */ }
