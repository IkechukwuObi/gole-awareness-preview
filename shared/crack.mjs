// Password guessability estimate for the password lab (segment type crack). Pure and synchronous, shared by the
// browser and the content validator, so an authored answer ("cracked within a day") always matches what the lab shows.
// The approach follows zxcvbn (Dropbox, MIT): split the password into the patterns an attacker tries first (common
// passwords, words, years, sequences, keyboard runs, repeats), count the guesses each needs, multiply, and turn the
// total into time under fixed attack speeds. This is a much smaller original version written for teaching; only the
// common password list is taken from zxcvbn (vendor/zxcvbn). Nothing here sends, stores or logs what is typed.
import { COMMON_PASSWORDS } from '../vendor/zxcvbn/common-passwords.mjs';

const RANK = new Map(COMMON_PASSWORDS.map((w, i) => [w, i + 1]));
// Words people in South Africa put in passwords (seasons, teams, places, slang). An attacker's list starts with these.
const LOCAL = ['password', 'welcome', 'summer', 'winter', 'spring', 'autumn', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august',
  'september', 'october', 'november', 'december', 'monday', 'friday', 'springbok', 'springboks', 'bokke', 'bafana', 'chiefs', 'pirates', 'sundowns',
  'mzansi', 'joburg', 'jozi', 'pretoria', 'durban', 'capetown', 'soweto', 'braai', 'lekker', 'eish', 'sharp', 'ubuntu', 'amandla', 'admin', 'letmein',
  'company', 'office', 'secret', 'qwerty', 'god', 'love', 'jesus', 'family', 'mother', 'father', 'baby', 'princess', 'sunshine', 'master'];
const LOCAL_RANK = new Map(LOCAL.map((w, i) => [w, 20 + i * 4]));
const L33T = { '@': 'a', 4: 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', $: 's', 5: 's', 7: 't', '+': 't', 8: 'b', 9: 'g' };
const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', '1qaz2wsx3edc4rfv', 'qazwsxedc', '!@#$%^&*()'];
// An unknown word that reads like a real word: about the size of the vocabulary an attacker's word list covers.
const WORD_GUESSES = 20000;
export const SPEEDS = { offline: 1e4, online: 100 / 3600 };  // guesses per second: stolen, properly hashed database; login page with lockout
export const BUCKETS = { day: 'Within a day', years: 'Days to 100 years', centuries: 'Over 100 years' };

function seqLen(s) { // ascending or descending run like abcd, 6543
  if (s.length < 3) return 0;
  const d = s.charCodeAt(1) - s.charCodeAt(0); if (Math.abs(d) !== 1) return 0;
  for (let i = 2; i < s.length; i++) if (s.charCodeAt(i) - s.charCodeAt(i - 1) !== d) return 0;
  return s.length;
}
const onRow = s => s.length >= 4 && ROWS.some(r => r.includes(s) || [...r].reverse().join('').includes(s));
const deLeet = s => [...s].map(c => L33T[c] || c).join('');

// Cheapest way to guess one run of letters (or letters mixed with look-alike symbols), using dynamic programming
// over dictionary hits. Returns { guesses, words: [found pieces], leet, company }.
function letters(raw, extra) {
  const low = raw.toLowerCase(), plain = deLeet(low), n = plain.length;
  const best = Array(n + 1).fill(Infinity), from = Array(n + 1).fill(null); best[0] = 1;
  const dict = w => (extra.has(w) ? 10 : LOCAL_RANK.get(w) ?? RANK.get(w));
  for (let j = 1; j <= n; j++) for (let i = Math.max(0, j - 16); i < j; i++) {
    const w = plain.slice(i, j), rw = low.slice(i, j); let g = dict(w), kind = 'dict';
    if (g === undefined && /[^a-z]/.test(rw)) { g = 70 ** w.length; kind = 'brute'; }  // look-alike symbols only help an attacker inside real words
    else if (g === undefined) {
      if (onRow(w)) { g = 40 * w.length; kind = 'keyboard'; } else if (seqLen(w)) { g = 26 * w.length; kind = 'sequence'; }
      else if (/^(.)\1+$/.test(w)) { g = 26 * w.length; kind = 'repeat'; }
      else if (w.length >= 3 && w.length <= 7 && /[aeiouy]/.test(w) && /[^aeiouy]/.test(w)) { g = WORD_GUESSES; kind = 'word'; }
      else { g = 26 ** w.length; kind = 'brute'; }
    }
    if (best[i] * g < best[j]) { best[j] = best[i] * g; from[j] = { i, w, rw, kind }; }
  }
  const parts = []; for (let j = n; j > 0;) { const f = from[j]; parts.unshift(f); j = f.i; }
  let g = best[n] * Math.max(1, parts.length);
  // capitals: First letter only is the first thing tried; capitals elsewhere add a little
  const up = (raw.match(/[A-Z]/g) || []).length, lowc = (raw.match(/[a-z]/g) || []).length;
  if (up && lowc) g *= /^[A-Z][^A-Z]*$/.test(raw) ? 2 : 2 ** Math.min(up, lowc, 6);
  else if (up) g *= 2;
  const leet = parts.some(p => p.kind === 'dict' && p.rw !== p.w);
  if (leet) g *= 2;
  return { guesses: g, parts, leet, company: parts.some(p => extra.has(p.w)) };
}
function digits(s) {
  const y = +s;
  if (s.length === 4 && y >= 1950 && y <= 2035) return { guesses: 90, kind: 'year' };
  if ((s.length === 6 || s.length === 8) && /^(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])/.test(s)) return { guesses: 365 * 100, kind: 'date' };
  if (seqLen(s) || onRow(s)) return { guesses: 10 * s.length, kind: 'sequence' };
  if (/^(.)\1+$/.test(s)) return { guesses: 10 * s.length, kind: 'repeat' };
  return { guesses: 10 ** s.length, kind: 'digits' };
}

// Split into words (letters with look-alike symbols inside them, like P@ssw0rd), digit runs and other runs.
function tokens(s) {
  const out = [];
  for (const run of s.match(/[A-Za-z@$!0-9+]+|[^A-Za-z@$!0-9+]+/g) || []) {
    if (!/[A-Za-z]/.test(run)) { out.push(...(run.match(/[0-9]+|[^0-9]+/g) || [])); continue; }
    const m = run.match(/^([^A-Za-z]*)([A-Za-z](?:.*[A-Za-z])?)([^A-Za-z]*)$/);
    for (const part of [m[1], null, m[3]]) {
      if (part === null) out.push(m[2]); else if (part) out.push(...(part.match(/[0-9]+|[^0-9]+/g) || []));
    }
  }
  return out;
}
// estimate(pw, { extra: ['mabena'] }) -> { guesses, seconds: { offline, online }, bucket, label, reasons: [...], length }
export function estimate(pw, { extra = [] } = {}) {
  const s = String(pw || ''), ex = new Set(extra.map(w => String(w).toLowerCase()));
  const reasons = [];
  if (!s) return { guesses: 1, seconds: { offline: 0, online: 0 }, bucket: 'day', label: BUCKETS.day, reasons: ['Nothing typed yet.'], length: 0 };
  const whole = deLeet(s.toLowerCase());
  let guesses;
  const top = RANK.get(s.toLowerCase()) ?? RANK.get(whole) ?? LOCAL_RANK.get(whole);
  if (top) {
    guesses = top * (s.toLowerCase() !== whole ? 2 : 1) * (/[A-Z]/.test(s) ? 2 : 1);
    reasons.push(`It is on the list of the most common passwords (number ${top}). Crackers try that list first.`);
  } else {
    const toks = tokens(s);
    guesses = 1; let seps = new Set(), wordsFound = 0, leet = false, company = false, symbols = 0;
    for (const t of toks) {
      if (/[A-Za-z]/.test(t)) {
        const r = letters(t, ex); guesses *= r.guesses; leet ||= r.leet; company ||= r.company;
        for (const p of r.parts) if (p.kind === 'dict' || p.kind === 'word') wordsFound++;
        for (const p of r.parts) {
          if (p.kind === 'dict' && RANK.has(p.w) && p.w.length >= 4 && !ex.has(p.w)) reasons.push(`"${p.w}" is a common password on its own.`);
          if (p.kind === 'keyboard') reasons.push(`"${p.w}" is a keyboard pattern.`);
          if (p.kind === 'sequence') reasons.push(`"${p.w}" is a simple sequence.`);
          if (p.kind === 'repeat') reasons.push(`"${p.w}" is one letter repeated.`);
        }
      } else if (/^[0-9]+$/.test(t)) {
        const d = digits(t); guesses *= d.guesses;
        if (d.kind === 'year') reasons.push(`"${t}" looks like a year. Years are among the first things tried.`);
        else if (d.kind === 'date') reasons.push(`"${t}" looks like a date, such as a birthday.`);
        else if (d.kind === 'sequence') reasons.push(`"${t}" is a number sequence.`);
        else if (d.kind === 'repeat') reasons.push(`"${t}" is one digit repeated.`);
      } else {
        // separators between words: the first choice of separator counts, repeating it adds almost nothing
        const key = t.replace(/(.)\1+/g, '$1');
        if (/^[ ._-]+$/.test(t)) { guesses *= seps.has(key) ? 1 : 10; seps.add(key); }
        else { symbols += t.length; guesses *= t === '!' || t === '.' ? 10 : 33 ** t.length; }
      }
    }
    if (toks.length > 1) guesses *= toks.length;
    if (leet) reasons.push('Swapping letters for look-alike symbols (@ for a, 0 for o) is one of the first tricks crackers try.');
    if (company) reasons.push('It contains the company name, which a targeted attacker tries first.');
    if (wordsFound >= 4 && !company) reasons.push(`${wordsFound} separate words: every extra word multiplies the guesses needed.`);
    if (symbols && guesses < 1e10) reasons.push('Symbols on their own do not help much when the rest is predictable.');
  }
  if (s.length < 12) reasons.push(`Only ${s.length} characters. Length matters more than symbols.`);
  const seconds = { offline: guesses / SPEEDS.offline, online: guesses / SPEEDS.online };
  const bucket = seconds.offline < 86400 ? 'day' : seconds.offline < 100 * 365.25 * 86400 ? 'years' : 'centuries';
  return { guesses, seconds, bucket, label: BUCKETS[bucket], reasons: [...new Set(reasons)], length: s.length };
}

export function humanTime(sec) {
  if (!(sec >= 1)) return 'instantly';
  const u = [['year', 365.25 * 86400], ['month', 30.4 * 86400], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
  if (sec >= 100 * 365.25 * 86400) { const y = sec / (365.25 * 86400); return y >= 1e6 ? 'millions of years' : y >= 1000 ? 'thousands of years' : 'centuries'; }
  for (const [n, s] of u) if (sec >= s) { const v = Math.round(sec / s); return `${v} ${n}${v === 1 ? '' : 's'}`; }
  return 'instantly';
}
// The lab's build step: what a new passphrase has to pass. Returns a list of { ok, text } checks.
export function policyChecks(pw, { min = 14, ban = [] } = {}) {
  const s = String(pw || ''), e = estimate(s, { extra: ban }), low = s.toLowerCase();
  return [
    { ok: s.length >= min, text: `At least ${min} characters (now ${s.length})` },
    { ok: !RANK.has(low) && !RANK.has(deLeet(low)), text: 'Not a common password' },
    { ok: !ban.some(w => low.includes(String(w).toLowerCase()) || deLeet(low).includes(String(w).toLowerCase())), text: `No company or personal names${ban.length ? ` (${ban.join(', ')})` : ''}` },
    { ok: e.bucket === 'centuries', text: 'Would take over 100 years to crack' }
  ];
}
