// What's new (#changelog): release notes in plain language, newest first.
import { h } from './dom.js';

const RELEASES = [
  { date: '2026-12-11', name: 'December 2026 release', items: [
    ['253 content fixes', 'Every course and episode was played through and checked line by line. 253 corrections went in: wrong or unclear answers and explanations, names, amounts and South African details such as SARS, POPIA and the Information Regulator.'],
    ['Answers in a new order every time', 'Quiz options and the replies in phone calls are shuffled on every attempt, so the right answer is never in the same place twice and the letters A to D follow what you see on screen.'],
    ['Fairer triage scoring', 'When a message is suspicious, checking it through a channel you trust and reporting it are both safe. The other safe choice now earns half the points instead of counting as a mistake.'],
    ['Risky choices no longer reach the best ending', 'In the branching stories, a path that takes a real risk can no longer finish on the best outcome.'],
    ['Faces that match the names', 'Portraits were matched to every character, so each face fits the name and the 3D body, and no two course leads share a face.'],
    ['Voices that match the characters', 'Each character is given a voice of their own gender where your device has one, and the pitch is adjusted where it does not. South African names and rand amounts are respelled for the voice so they sound right. A scene waits a moment before the first line, so you see the screen first, and lines no longer talk over each other.'],
    ['South African offices and server rooms', 'Rooms now look like real South African workplaces: offices with city views through the window, a reception, boardrooms, a call centre, a taxi rank, a caf\u00e9, a security operations centre and proper server rooms with rows of racks.'],
    ['Walk through a room', 'A walkthrough mode lets you move around a room yourself, like a property viewing, and drag loose furniture such as plants and chairs around. The host stays quiet while you explore.'],
    ['Help, Settings and a welcome tour', 'A short welcome for first time learners, a Help and FAQ page with keyboard shortcuts, and Settings for voices, speaking speed, caption size, reduced motion and the 3D detail level.'],
    ['Better on slow connections', 'A notice tells you when you are offline, and you can carry on without 3D if Gole HQ is slow to load.'],
    ['Security and privacy', 'Stricter security headers, a POPIA privacy notice that lists everything stored on your device, and activity statistics that never leave your browser.'],
    ['Accessibility', 'A skip link, clearer focus outlines (also in Windows high contrast mode), better contrast, captions that screen readers announce, and a reduce motion switch in Settings.'],
    ['Tested end to end', 'Automated tests play every episode of every course and check sign in, scoring, certificates and the admin console. All of them pass for this release.']
  ] }
];

export function render(root) {
  const fmt = d => new Date(d + 'T12:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
  root.append(
    h('header', { class: 'pr-head' }, h('p', { class: 'k-label' }, 'What’s new'), h('h1', null, 'What’s new in Gole Awareness'),
      h('p', { class: 'muted' }, 'The latest improvements, in plain language.')),
    ...RELEASES.map(r => h('section', { class: 'panel box pr-rel', 'aria-labelledby': 'rel-' + r.date },
      h('h2', { id: 'rel-' + r.date }, r.name, ' ', h('time', { datetime: r.date, class: 'dim' }, fmt(r.date))),
      h('ul', { class: 'pr-changes' }, r.items.map(([t, d]) => h('li', null, h('b', null, t), h('p', null, d)))))),
    h('p', { class: 'dim' }, h('a', { href: '#help' }, 'Help and FAQ'), ' · ', h('a', { href: 'privacy.html' }, 'Privacy notice')));
}
