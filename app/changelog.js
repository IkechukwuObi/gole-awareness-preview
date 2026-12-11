// What's new (#changelog): release notes in plain language, newest first.
import { h } from './dom.js';

const RELEASES = [
  { date: '2026-12-11', name: 'December 2026 release', items: [
    ['Content checked course by course', 'Every course and episode was played through and checked line by line. Wrong or unclear answers and explanations were fixed, and South African details such as SARS, POPIA and the Information Regulator were checked.'],
    ['Voices that match the characters', 'Each character now speaks with a voice of their own gender, and South African names are pronounced properly. A scene waits a moment before the first line, so you can see the screen first, and lines no longer talk over each other.'],
    ['South African offices and server rooms', 'Rooms look like real South African places: offices with city views, a reception that says Sawubona, boardrooms, a call centre, a taxi rank, a caf\u00e9, a security operations centre and proper server rooms with rows of racks.'],
    ['Walk through a room', 'A walkthrough mode lets you move around a room yourself, like a property viewing, and drag loose furniture to look behind it.'],
    ['Help, Settings and a welcome tour', 'A short welcome for first time learners, a Help and FAQ page with keyboard shortcuts, and Settings for voices, caption size, reduced motion and 3D.'],
    ['Better on slow connections', 'A notice tells you when you are offline, and you can carry on without 3D if Gole HQ is slow to load.'],
    ['Security and privacy', 'Stricter security headers, a POPIA privacy notice that lists everything stored on your device, and activity statistics that never leave your browser.'],
    ['Accessibility', 'A skip link, clearer focus outlines, better contrast, support for Windows high contrast mode and reduced motion everywhere.'],
    ['Tested end to end', 'Automated tests now play every episode of every course and check sign in, scoring, certificates and the admin console before each release.']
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
