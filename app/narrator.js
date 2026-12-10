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
  if (window.SHIELD_DEMO) return;
  try { const r = await fetch(`${AUDIO}manifest.json`, { cache: 'no-cache' }); if (r.ok) manifest = (await r.json()).lines || {}; } catch { /* no rendered audio yet */ }
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
}

export const isTalking = () => talking;
export const isMuted = () => muted;
export const mouth = dt => lip.mouth(dt);
export function setMuted(v) { muted = v; try { localStorage.setItem('gs-muted', v ? '1' : '0'); } catch { /* ignore */ } if (v) stop(); }
export const hasStudioVoice = () => Object.keys(manifest).length > 0;

export function stop() {
  token++; talking = false; lip.end();
  if (current) { current.pause(); current = null; }
  try { speechSynthesis.cancel(); } catch { /* not supported */ }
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
  const all = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  if (!all.length) return null;
  const want = p.lang || 'en-ZA';
  const score = v => (v.lang === want ? 6 : v.lang.startsWith('en-ZA') ? 6 : /en-GB/i.test(v.lang) ? 3 : /en-(AU|IE|NZ)/i.test(v.lang) ? 2 : 0)
    + (/natural|neural/i.test(v.name) ? 10 : /online|premium|enhanced|google/i.test(v.name) ? 5 : 0)
    + (p.gender ? (genderOf(v) === p.gender ? 5 : genderOf(v) === '?' ? 0 : -8) : 0);
  const ranked = all.map(v => [score(v), v]).sort((a, b) => b[0] - a[0]);
  const pool = ranked.filter(([s]) => s >= ranked[0][0] - 3).map(([, v]) => v);
  const v = pool[h(p.id || 'narrator') % pool.length];
  if (speechSynthesis.getVoices().length) cache.set(key, v);
  return v;
}
// If the device has few voices, characters still sound different through pitch and pace.
const tune = p => ({ pitch: p.pitch ?? (1 + ((h(p.id || 'x') % 21) - 10) / 100 * (p.gender === 'm' ? .9 : 1.2)), rate: p.rate ?? (.96 + (h((p.id || 'x') + 'r') % 9) / 100) });

// Resolves when the line has finished (or been interrupted). Never rejects.
// voice = { id, gender, lang, pitch, rate }; who = speaker id for the 3D scene ('narrator' or a cast id).
export function speak(text, voice = {}, who = 'narrator') {
  stop();
  const my = token, clean = plain(text), t = tune(voice);
  const readMs = Math.min(14000, 1200 + clean.length * 55);
  return new Promise(resolve => {
    let fell = false;
    const done = () => { if (my === token) { talking = false; lip.end(); } resolve(); };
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
    function fallback() {
      if (fell) return; fell = true; current = null;
      if (my !== token) return resolve();
      lip.begin({ text: clean, rate: t.rate, who });  // start on the estimate; re-synced when the voice actually starts
      if (!muted && 'speechSynthesis' in window && speechSynthesis.getVoices().length) {
        try {
          const u = new SpeechSynthesisUtterance(clean);
          u.lang = voice.lang || 'en-ZA'; u.pitch = t.pitch; u.rate = t.rate;
          const v = voiceFor(voice); if (v) { u.voice = v; u.lang = v.lang; if (/natural|neural|online/i.test(v.name)) { u.pitch = 1; u.rate = Math.min(1, t.rate + .02); } }
          u.onstart = () => lip.begin({ text: clean, rate: t.rate, who });
          u.onboundary = e => { if (e.name === 'word' || e.charIndex) lip.boundary(e.charIndex); };
          u.onend = done; u.onerror = done;
          speechSynthesis.speak(u);
          setTimeout(() => { if (my === token && talking && !speechSynthesis.speaking) done(); }, 1500);
          return;
        } catch { /* fall through to silent */ }
      }
      setTimeout(done, Math.max(readMs, lip.duration()));
    }
  });
}
