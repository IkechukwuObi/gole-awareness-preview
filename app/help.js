// Help and FAQ (#help): getting started, keyboard shortcuts, sound and captions, accessibility, privacy, contact.
import { h } from './dom.js';
import { openOnboarding } from './onboarding.js';

const SHORTCUTS = [
  ['Tab, Shift+Tab', 'Move between buttons, answers and links'],
  ['Enter or Space', 'Press the focused button, or open a pin on the incident map'],
  ['A, B, C, D', 'Pick that answer in a quiz or a decision'],
  ['1 to 9', 'Pick that option in a game, a hotspot in a room sweep, or an answer in Gole Live'],
  ['Alt+Up, Alt+Down', 'Move the selected step in a game where you put steps in order'],
  ['Esc', 'Leave the episode, close a dialog or menu, or leave the SOC map'],
  ['Arrow keys or W, A, S, D', 'Walk around a room in walkthrough mode; Esc ends the walkthrough']
];
const FAQ = [
  ['Why can’t I hear anything?', 'Check the speaker button in the top bar is not muted, and that your device volume is up. Phones and some browsers only allow sound after you tap the page once: tap "Tap for sound" if it appears. Captions always show, so you can carry on with the sound off.'],
  ['Why did my episode not count?', 'An episode is secured when you make the safe call at every critical moment and score at least 70%. A run that goes much faster than anyone could read is scored but does not count. Take it again at a normal pace.'],
  ['Where is my certificate?', 'Finish every episode in a course. A "View my certificate" button then appears on the course page. You can print it or save it as a PDF.'],
  ['Do points or badges change my results?', 'No. Points, streaks and badges are for fun and team pride. They never change a pass mark, a compliance record or a certificate.'],
  ['Do I need the 3D office?', 'No. Every course works the same without it. If your device is slow, choose Light or Off for 3D scenes in Settings, or choose "Continue without 3D" while Gole HQ loads.'],
  ['Can I use my phone?', 'Yes. Gole Awareness works in current versions of Chrome, Edge, Firefox and Safari, on phones, tablets and computers.'],
  ['What happens if my connection drops?', 'Your progress is saved on this device as you go. A notice tells you when you are offline. Live headlines and new 3D rooms come back when you are online again.'],
  ['Where is my data kept?', 'Your account, progress and scores are kept in Gole Awareness’s database on Cloudflare, which may be outside South Africa, so you can sign in on any device. On Gole’s own sovereign cloud, training records stay in South Africa. The privacy notice has the details.']
];

export function render(root, { state, signedIn }) {
  const email = state.user?.email;
  const support = typeof window.SHIELD_SUPPORT === 'object' && window.SHIELD_SUPPORT ? window.SHIELD_SUPPORT : null;
  const sec = (id, title, ...kids) => h('section', { class: 'panel box pr-sec', 'aria-labelledby': id }, h('h2', { id }, title), ...kids);
  root.append(
    h('header', { class: 'pr-head' }, h('p', { class: 'k-label' }, 'Help'), h('h1', null, 'Help and FAQ'),
      h('p', { class: 'muted' }, 'Quick answers about episodes, sound, your progress and your data.')),
    h('nav', { class: 'pr-toc', 'aria-label': 'On this page' }, [['hStart', 'Getting started'], ['hKeys', 'Keyboard shortcuts'], ['hSound', 'Sound and captions'], ['hA11y', 'Accessibility'], ['hFaq', 'Questions'], ['hContact', 'Contact and privacy']]
      .map(([id, t]) => h('a', { href: '#help', 'data-to': id, onclick: e => { e.preventDefault(); const s = root.querySelector('#' + id)?.closest('.pr-sec'); if (!s) return; s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); s.focus({ preventScroll: true }); } }, t))),
    h('div', { class: 'pr-grid' },
      sec('hStart', 'Getting started',
        h('ol', { class: 'pr-steps' },
          h('li', null, h('b', null, 'Open your briefing. '), 'The home page lists the incidents on your list, most urgent first. Mandatory courses show a due date.'),
          h('li', null, h('b', null, 'Pick a case and play an episode. '), 'The case lead briefs you, then the attack happens. Spot the red flags and make the safe call.'),
          h('li', null, h('b', null, 'See your result. '), 'Score 70% or more, with the safe call at every critical moment, to secure the episode. Retry as often as you like.'),
          h('li', null, h('b', null, 'Finish the course. '), 'Every episode secured unlocks the course certificate and its badge.')),
        signedIn ? h('button', { type: 'button', class: 'btn', onclick: () => openOnboarding({ email }) }, 'Show the welcome tour again') : null),
      sec('hKeys', 'Keyboard shortcuts',
        h('p', { class: 'muted' }, 'Everything works with a keyboard. Shortcuts only act when you are not typing in a box.'),
        h('table', { class: 'pr-keys' }, h('caption', { class: 'sr-only' }, 'Keyboard shortcuts'),
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Keys'), h('th', { scope: 'col' }, 'What it does'))),
          h('tbody', null, SHORTCUTS.map(([k, v]) => h('tr', null, h('td', null, k.split(', ').map((x, i) => [i ? ', ' : '', h('kbd', null, x)])), h('td', null, v)))))),
      sec('hSound', 'Sound and captions',
        h('ul', { class: 'pr-list' },
          h('li', null, 'Each character has a voice that matches them. The first line of a scene waits a moment so you can see the screen first.'),
          h('li', null, 'Captions are always on, with the speaker’s name. Use the replay button on a caption to hear a line again.'),
          h('li', null, 'The speaker button in the top bar, or in an episode, mutes every voice. Your choice is remembered on this device.'),
          h('li', null, 'Slow the voices down or speed them up, and make captions bigger, in Settings.')),
        signedIn ? h('a', { class: 'btn small', href: '#settings' }, 'Open Settings') : null),
      sec('hA11y', 'Accessibility',
        h('ul', { class: 'pr-list' },
          h('li', null, 'Designed to WCAG 2.1 AA: keyboard access throughout, visible focus, a skip link, labelled controls, and status shown by shape and words as well as colour.'),
          h('li', null, 'Buttons, answers and results are labelled for screen readers, and captions show every spoken line as text.'),
          h('li', null, 'Timers add pressure but never cost points, and you can turn them off inside an episode.'),
          h('li', null, 'Reduce motion in Settings (or on your device) stops camera moves, animations and smooth scrolling.'),
          h('li', null, 'Use your browser zoom to make everything bigger. Windows high contrast mode keeps a clear focus outline.'))),
      sec('hFaq', 'Questions',
        h('div', { class: 'pr-faq' }, FAQ.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a))))),
      sec('hContact', 'Contact and privacy',
        h('p', null, 'Questions about which courses you must do, or a due date: ask your IT or security team.'),
        support?.email ? h('p', null, 'Gole Awareness support: ', h('a', { href: 'mailto:' + String(support.email) }, String(support.email))) : h('p', { class: 'muted' }, 'Problems with the platform itself: your IT team can reach Gole support through your organisation’s service agreement.'),
        h('p', null, h('a', { href: 'privacy.html' }, 'Privacy and POPIA notice'), ' · ', h('a', { href: '#changelog' }, 'What’s new')))));
  root.querySelectorAll('.pr-sec').forEach(s => s.setAttribute('tabindex', '-1'));
}
