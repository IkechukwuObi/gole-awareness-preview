// Voices with three tiers, chosen per line:
// 1. Pre-rendered audio from /audio/manifest.json (scripts/render-voice.mjs: self-hosted Kokoro or ElevenLabs),
//    keyed by a hash of the text, with an optional lip sync cue track.
// 2. The browser's own speech synthesis. Every character gets its own voice: gender, accent and a stable
//    pick among the voices this device has, plus their own pitch and rate.
// 3. Silent captions, timed to reading speed.
// Lip sync follows the actual words in every tier (see lipsync.js).
import { fnv1a } from '../shared/scoring.mjs';
import { plain } from './ui.js';
import * as lip from './lipsync.js';

const AUDIO = window.SHIELD_DEMO ? 'audio/' : '/audio/';  // the demo build is a static folder and serves audio next to index.html
let manifest = {}, muted = false, current = null, talking = false, token = 0;
try { muted = localStorage.getItem('gs-muted') === '1'; } catch { /* storage unavailable */ }

export async function initNarrator() {
  // Voices load late on phones (Chrome on Android fills the list only after voiceschanged), so ask for them now,
  // in every build. The demo build has no pre-rendered audio, so it skips the manifest only.
  if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); }
  if (window.SHIELD_DEMO) return;
  try { const r = await fetch(`${AUDIO}manifest.json`, { cache: 'no-cache' }); if (r.ok) manifest = (await r.json()).lines || {}; } catch { /* no rendered audio yet */ }
}

// ---- sound on phones ----
// iPhone and iPad play speech only after the page has spoken once inside a tap, and Chrome on Android refuses
// speech until the person has tapped the page. So the first tap anywhere unlocks sound: a silent clip for the
// media player and an empty, silent utterance for the speech engine. If speech still does not start, a
// "Tap for sound" button appears, and tapping it unlocks and replays the line.
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let heard = false, lastArgs = null, pill = null;
function loadVoices() { if (synth && synth.getVoices().length) cache.clear(); }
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
  if (synth) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.rate = 2; synth.speak(u); synth.resume?.(); } catch { /* not supported */ } loadVoices(); }
}
const UNLOCK_EVENTS = ['touchend', 'pointerup', 'click', 'keydown'];
const gotSound = () => { if (heard) return; heard = true; for (const ev of UNLOCK_EVENTS) removeEventListener(ev, unlockAudio, true); };
for (const ev of UNLOCK_EVENTS) addEventListener(ev, unlockAudio, { capture: true, passive: true });
function showPill() {
  if (muted || pill?.isConnected) return;
  pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'sound-pill'; pill.setAttribute('aria-label', 'Turn on sound');
  pill.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg><span>Tap for sound</span>';
  pill.onclick = () => { heard = false; unlockAudio(); hidePill(); if (lastArgs) setTimeout(() => speak(...lastArgs), 120); };
  document.body.appendChild(pill);
}
function hidePill() { pill?.remove(); pill = null; }
// Some voices (iOS) are novelty or robot voices; never give one to a character.
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|kathy|ralph|fred|grandma|grandpa|eddy|flo\b|reed|rocko|sandy|shelley|deranged|hysterical|pipe organ/i;

export const isTalking = () => talking;
export const isMuted = () => muted;
export const mouth = dt => lip.mouth(dt);
export function setMuted(v) { muted = v; try { localStorage.setItem('gs-muted', v ? '1' : '0'); } catch { /* ignore */ } if (v) { stop(); hidePill(); } }
export const hasStudioVoice = () => Object.keys(manifest).length > 0;

let settle = null;  // resolves the line that is playing, so an interrupted line never leaves its caller waiting
export function stop() {
  token++; talking = false; lip.end();
  if (current) { current.pause(); current = null; }
  try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch { /* not supported */ }
  const s = settle; settle = null; s?.();
}

// ---- per character browser voice ----
const FEMALE = /female|woman|zira|hazel|susan|samantha|karen|moira|tessa|libby|sonia|leah|aria|jenny|emma|ava|natasha|catherine|fiona|veena|serena|victoria|allison|kate|martha|amy|olivia|salli|joanna|kendra|kimberly|ivy|clara|ruth|michelle|sara|nicole|maisie|abbi|bella|hollie|elsie|ada|imani|yan/i;
const MALE = /\bmale|man\b|david|mark|george|ryan|luke|guy|daniel|james|thomas|oliver|arthur|alex|fred|ralph|aaron|liam|brian|matthew|justin|joey|tom\b|william|christopher|eric|roger|andrew|brandon|elliot|noah|alfie|ethan|connor|duncan|ken\b|prabhat|wayne/i;
const genderOf = v => (FEMALE.test(v.name) ? 'f' : MALE.test(v.name) ? 'm' : '?');
const h = s => parseInt(fnv1a(String(s)), 16);
const cache = new Map();
export function voiceFor(p = {}) {
  const key = `${p.id}|${p.gender}|${p.lang}`;
  if (cache.has(key)) return cache.get(key);
  const all = synth ? synth.getVoices().filter(v => /^en/i.test(v.lang) && !NOVELTY.test(v.name)) : [];
  if (!all.length) return null;
  const want = p.lang || 'en-ZA';
  const score = v => (v.lang === want ? 6 : v.lang.startsWith('en-ZA') ? 6 : /en-GB/i.test(v.lang) ? 3 : /en-(AU|IE|NZ)/i.test(v.lang) ? 2 : 0)
    + (/natural|neural/i.test(v.name) ? 10 : /online|premium|enhanced|google/i.test(v.name) ? 5 : 0)
    + (p.gender ? (genderOf(v) === p.gender ? 5 : genderOf(v) === '?' ? 0 : -8) : 0);
  const ranked = all.map(v => [score(v), v]).sort((a, b) => b[0] - a[0]);
  const pool = ranked.filter(([s]) => s >= ranked[0][0] - 3).map(([, v]) => v);
  const v = pool[h(p.id || 'narrator') % pool.length];
  cache.set(key, v);
  return v;
}
// If the device has few voices, characters still sound different through pitch and pace.
const tune = p => ({ pitch: p.pitch ?? (1 + ((h(p.id || 'x') % 21) - 10) / 100 * (p.gender === 'm' ? .9 : 1.2)), rate: p.rate ?? (.96 + (h((p.id || 'x') + 'r') % 9) / 100) });

// Long lines are spoken in sentence-sized pieces: Chrome cuts off a single utterance after about 15 seconds,
// and short pieces start faster on phones. at = where the piece starts in the full line, for lip sync.
function pieces(text) {
  const out = []; let buf = '', at = 0, pos = 0;
  for (const m of text.matchAll(/[^.!?]+[.!?]+["'’”)]*\s*|[^.!?]+$/g)) {
    if (buf && (buf + m[0]).length > 180) { out.push({ text: buf, at }); at = pos; buf = ''; }
    buf += m[0]; pos += m[0].length;
  }
  if (buf.trim()) out.push({ text: buf, at });
  return out.length ? out : [{ text, at: 0 }];
}

// Resolves when the line has finished (or been interrupted). Never rejects.
// voice = { id, gender, lang, pitch, rate }; who = speaker id for the 3D scene ('narrator' or a cast id).
export function speak(text, voice = {}, who = 'narrator') {
  const hadSpeech = synth && (synth.speaking || synth.pending);
  stop();
  lastArgs = [text, voice, who];
  const my = token, clean = plain(text), t = tune(voice);
  const readMs = Math.min(14000, 1200 + clean.length * 55);
  return new Promise(resolve => {
    let fell = false, finished = false;
    const done = () => { if (finished) return; finished = true; if (my === token) { talking = false; lip.end(); settle = null; } resolve(); };
    settle = done;
    talking = true;
    const entry = manifest[fnv1a(clean)], file = typeof entry === 'string' ? entry : entry?.file;
    if (!muted && file) {
      const a = new Audio(`${AUDIO}${file}`); current = a;
      const cues = entry?.alignment ? lip.fromAlignment(clean, entry.alignment) : entry?.words ? lip.fromWords(clean, entry.words) : null;
      lip.begin({ text: clean, cues, who, getTime: () => a.currentTime * 1000 });
      a.onloadedmetadata = () => { if (!cues) lip.fitTo(a.duration * 1000); };
      a.onended = done; a.onerror = () => fallback();
      a.play().catch(() => fallback());
      return;
    }
    fallback();
    // Captions only, timed to reading speed (muted, no speech engine, or speech refused).
    function silent(from = performance.now()) {
      const left = Math.max(readMs, lip.duration()) - (performance.now() - from);
      setTimeout(done, Math.max(400, left));
    }
    async function fallback() {
      if (fell) return; fell = true; current = null;
      if (my !== token) return done();
      const t0 = performance.now();
      lip.begin({ text: clean, rate: t.rate, who });  // start on the estimate; re-synced when the voice actually starts
      if (muted || !synth) return silent(t0);
      if (!synth.getVoices().length) await waitVoices(1500);
      if (my !== token) return done();
      const v = voiceFor(voice), list = pieces(clean);
      let started = false, dead = false, n = 0;
      const giveUp = () => { if (dead) return; dead = true; try { synth.cancel(); } catch { /* ignore */ } showPill(); silent(t0); };
      const next = () => {
        if (dead || my !== token) return;
        if (n >= list.length) return done();
        const piece = list[n++], u = new SpeechSynthesisUtterance(piece.text);
        u.lang = voice.lang || 'en-ZA'; u.pitch = t.pitch; u.rate = t.rate; u.volume = 1;
        if (v) { u.voice = v; u.lang = v.lang; if (/natural|neural|online/i.test(v.name)) { u.pitch = 1; u.rate = Math.min(1, t.rate + .02); } }
        u.onstart = () => { if (!started) { started = true; gotSound(); hidePill(); lip.begin({ text: clean, rate: t.rate, who }); } };
        u.onboundary = e => { if (e.name === 'word' || e.charIndex) lip.boundary(piece.at + e.charIndex); };
        u.onend = () => { started = true; next(); };
        u.onerror = e => { if (e.error === 'interrupted' || e.error === 'canceled' || dead || my !== token) return; if (!started) giveUp(); else next(); };
        synth.speak(u);
      };
      // Safari can drop a line spoken straight after cancel(), so leave it a moment.
      setTimeout(next, hadSpeech ? 90 : 0);
      // Nothing heard after 4 seconds: the device refused speech. Keep the captions going and offer the sound button.
      setTimeout(() => { if (my === token && !finished && !started && !synth.speaking) giveUp(); }, 4000);
    }
  });
}
