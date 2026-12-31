// First run welcome: four short steps, shown once per learner on this device the first time the home briefing
// opens, skippable at any step, and reopened from Help or Settings. Stored as "gs-onboarded:<email>".
import { h } from './dom.js';
import { track } from './analytics.js';
import { EMBLEM, portrait } from './ui.js';
import { speak, stop } from './narrator.js';
import { HOST } from './gamify.js';

const STEPS = [
  { k: 'Dumelang', t: 'Welcome to Gole Awareness',
    p: ['Every course is a simulated security incident built from real attacks on South African organisations: SIM swaps, fake invoices, deepfake calls, ransomware and more.',
      'Each course has its own office at Gole HQ, with a case lead who talks you through it.'] },
  { k: 'How it works', t: 'Learn it, face it, make the call',
    p: ['An episode takes about five to ten minutes. The case lead briefs you, then the attack happens: an email, a call, a message or a room to sweep.',
      'Spot the red flags and make the safe call. Score 70% or more, with the safe call at every critical moment, to secure the episode. Take it at a normal pace: a run that is rushed does not count.'] },
  { k: 'Sound and captions', t: 'Characters speak, captions always show',
    p: ['Turn your sound on to hear the characters. Captions are always on screen, so you can follow with the sound off too.',
      'The speaker button at the top mutes every voice. On a phone, tap "Tap for sound" if a voice does not start. Speaking speed, caption size and motion are in Settings.'] },
  { k: 'Your progress', t: 'Progress, badges and certificates',
    p: ['The ring at the top shows how much of your training is done. Your team’s standing is on the Leaderboard page.',
      'Finish every episode in a course to unlock its certificate. Help, Settings and this tour are in your account menu (your initials, top right).'] }
];

// Lesedi, the host, talks each step through, so the walkthrough works without reading (recorded with every build).
export const ONB_LINES = [
  "Dumelang, I'm Lesedi. Welcome to Gole Awareness. Every course here is a security incident built from real attacks on South African organisations, and each one has its own office at Gole HQ, with a lead who talks you through it.",
  "Here's how it works. The lead briefs you, then the attack happens: an email, a call, a message, or a room to check. Before every game you'll see what to do at the top of the screen. Spot the red flags and make the safe call. Score seventy percent or more to secure the episode.",
  "Turn your sound on to hear everyone. Captions always show, so you can follow with the sound off too. The speaker button at the top mutes the voices. On a phone, tap Tap for sound if a voice doesn't start.",
  "The ring at the top shows how far you are. Your team's standing is on the Leaderboard. Finish every episode in a course for its certificate. You'll find Help, Settings and this walkthrough in your account menu, top right. Let's go."
];

const seenKey = email => 'gs-onboarded:' + (email || 'guest');
export function hasOnboarded(email) { try { return Boolean(localStorage.getItem(seenKey(email))); } catch { return true; } }
function markOnboarded(email) { try { localStorage.setItem(seenKey(email), new Date().toISOString()); } catch { /* ignore */ } }

export function openOnboarding({ email, onClose } = {}) {
  if (document.querySelector('dialog.onb[open]')) return;
  let i = 0, ended = false;
  const back = document.activeElement;
  const d = h('dialog', { class: 'onb', 'aria-labelledby': 'onbT', 'aria-describedby': 'onbP' });
  const kick = h('p', { class: 'k-label' }), title = h('h2', { id: 'onbT' }), body = h('div', { id: 'onbP', class: 'onb-body' });
  const pips = h('div', { class: 'onb-pips', role: 'img' }, STEPS.map(() => h('i')));
  const count = h('span', { class: 'onb-count dim' });
  const prev = h('button', { type: 'button', class: 'btn ghost', onclick: () => go(i - 1) }, 'Back');
  const next = h('button', { type: 'button', class: 'btn primary', onclick: () => (i < STEPS.length - 1 ? go(i + 1) : end(false)) });
  const skip = h('button', { type: 'button', class: 'btn ghost onb-skip', onclick: () => end(true) }, 'Skip');
  const face = h('div', { class: 'onb-host', 'aria-hidden': 'true' }); face.innerHTML = portrait(HOST);
  const replay = h('button', { type: 'button', class: 'linkbtn onb-replay', onclick: () => say() }, 'Hear it again');
  const say = () => { stop(); speak(ONB_LINES[i], HOST.voice, 'host', { delay: 0 }).catch?.(() => {}); };
  d.append(h('div', { class: 'onb-in' }, h('div', { class: 'onb-top' }, face, h('img', { class: 'onb-mark', src: EMBLEM(192), alt: '' })), kick, title, body, replay,
    h('div', { class: 'onb-foot' }, pips, count, h('span', { class: 'grow' }), skip, prev, next)));
  function go(n) {
    i = Math.max(0, Math.min(STEPS.length - 1, n));
    const s = STEPS[i];
    kick.textContent = s.k; title.textContent = s.t;
    body.replaceChildren(...s.p.map(t => h('p', null, t)));
    [...pips.children].forEach((p, k) => p.className = k === i ? 'on' : k < i ? 'done' : '');
    pips.setAttribute('aria-label', `Step ${i + 1} of ${STEPS.length}`);
    count.textContent = `${i + 1} of ${STEPS.length}`;
    prev.hidden = i === 0; skip.hidden = i === STEPS.length - 1;
    next.textContent = i === STEPS.length - 1 ? 'Start my briefing' : 'Next';
    next.focus();
    say();
  }
  function end(skipped) {
    if (ended) return; ended = true;
    markOnboarded(email); stop();
    track('onboarding_done', { skipped, step: i + 1 });
    d.close();
  }
  d.addEventListener('cancel', e => { e.preventDefault(); end(true); });  // Escape counts as Skip
  d.addEventListener('close', () => { d.remove(); if (back?.isConnected) back.focus?.(); onClose?.(); });
  document.body.append(d);
  d.showModal();
  go(0);
}

// Shows the welcome once, the first time the home briefing is on screen for a signed in learner.
// Watches #app for page changes rather than adding a hook to every way into the home page.
export function watchFirstRun(getUser) {
  const app = document.getElementById('app'); if (!app) return;
  let pending = false;
  const check = () => {
    if (pending) return;
    const u = getUser?.();
    if (!u || hasOnboarded(u.email) || !app.querySelector('.homebrief') || document.querySelector('dialog[open]')) return;
    pending = true;
    // a beat after the briefing appears, so the page is seen first
    setTimeout(() => { pending = false; const v = getUser?.(); if (v && !hasOnboarded(v.email) && app.querySelector('.homebrief') && !document.querySelector('dialog[open]')) openOnboarding({ email: v.email }); }, 900);
  };
  new window.MutationObserver(check).observe(app, { childList: true });
  check();
}
