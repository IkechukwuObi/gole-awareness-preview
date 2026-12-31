// Settings (#settings): voices, caption size, motion, 3D scenes, the welcome tour, activity recorded on this
// device, and (demo build) resetting your own progress. Every choice is kept on this device only.
import { h } from './dom.js';
import { toast } from './ui.js';
import * as narrator from './narrator.js';
import { getPrefs, setPref, clearSkip3d } from './prefs.js';
import { track, renderEngagement, clearEvents } from './analytics.js';
import { openOnboarding } from './onboarding.js';

// A labelled group of radio buttons that reads well to screen readers and looks like the app's segmented control.
function choice(name, legend, options, value, onPick, hint) {
  const hintId = hint ? name + 'Hint' : null;
  return h('fieldset', { class: 'pr-choice', 'aria-describedby': hintId },
    h('legend', null, legend),
    h('div', { class: 'pr-seg' }, options.map(([v, label]) => h('label', null,
      h('input', { type: 'radio', name, value: v, checked: v === value, onchange: e => { if (e.target.checked) onPick(v); } }), h('span', null, label)))),
    hint ? h('p', { class: 'dim pr-hint', id: hintId }, hint) : null);
}

export function render(root, { state }) {
  const p = getPrefs(), user = state.user, demo = Boolean(state.config?.demo);
  const changed = (setting, value) => track('settings_changed', { setting, value: String(value) });
  const sec = (id, title, ...kids) => h('section', { class: 'panel box pr-sec', 'aria-labelledby': id }, h('h2', { id }, title), ...kids);

  // ---- voices ----
  const voiceSwitch = h('button', { type: 'button', class: 'pr-switch', role: 'switch', 'aria-checked': String(!narrator.isMuted()), 'aria-labelledby': 'sVoiceL' }, h('i'));
  voiceSwitch.onclick = () => {
    const on = narrator.isMuted();  // currently muted, so this click turns voices on
    narrator.setMuted(!on); voiceSwitch.setAttribute('aria-checked', String(on));
    track('voice_muted', { muted: !on, where: 'settings' });
    const tb = document.getElementById('topMute'); if (tb) { tb.setAttribute('aria-pressed', String(!on)); tb.title = on ? 'Mute sound' : 'Sound is off'; }
    toast(on ? 'Voices on.' : 'Voices muted. Captions still show every line.');
  };
  // Speech speed shows only once the narrator offers it (proposal in product.md), so it never appears and does nothing.
  const rateRow = typeof narrator.setRate === 'function' ? choice('sRate', 'Speaking speed',
    [['0.85', 'Slower'], ['1', 'Normal'], ['1.15', 'Faster']], String(narrator.getRate?.() ?? 1),
    v => { narrator.setRate(+v); changed('rate', v); }) : null;

  // ---- captions ----
  const preview = h('div', { class: 'caption on pr-cap-demo', 'aria-hidden': 'true' }, h('b', null, 'Naledi Mokoena'), h('p', null, 'Dumelang. Before you click that link, look at who really sent it.'));

  // ---- 3D ----
  const world = state.world, qualityAware = Boolean(world && typeof world.setQuality === 'function');
  const q = ['low', 'high'].includes(p.quality) && !qualityAware ? 'auto' : p.quality;
  const qOptions = [['auto', 'On'], ...(qualityAware ? [['low', 'Light'], ['high', 'Full']] : []), ['off', 'Off']];
  const qNote = h('p', { class: 'pr-note', role: 'status' });
  const reloadBtn = h('button', { type: 'button', class: 'btn small', hidden: true, onclick: () => location.reload() }, 'Reload now');
  const wantNow = () => getPrefs().quality !== 'off', hasNow = Boolean(world) && !document.body.classList.contains('no3d');

  // ---- reset (demo build only: on Gole's cloud, records belong to the organisation) ----
  const resetSec = demo && user ? sec('sReset', 'Start again',
    h('p', null, 'Clear your episode scores, attempts, points and streak on this device and start every course from the beginning.'),
    h('p', { class: 'dim' }, 'Certificates already issued stay valid, and your organisation’s completion records are not changed.'),
    h('button', { type: 'button', class: 'btn danger', onclick: () => confirmReset(user.email) }, 'Reset my progress')) : null;

  // A tip when the device only has basic voices: Microsoft Edge ships natural South African voices (Leah and Luke).
  function voiceTip() {
    const box = h('p', { class: 'dim pr-tip', hidden: '' });
    const fill = () => {
      const q = narrator.voiceQuality?.(), edge = /Edg\//.test(navigator.userAgent || '');
      if (q === 'basic' && !edge) { box.textContent = 'For more natural voices, open Gole Awareness in Microsoft Edge. It has South African English voices built in.'; box.hidden = false; }
      else if (q === 'none') { box.textContent = 'This browser has no speech voices, so lines show as captions.'; box.hidden = false; }
      else box.hidden = true;
    };
    fill(); try { window.speechSynthesis.addEventListener('voiceschanged', fill); } catch { /* no speech engine */ }
    return box;
  }
  const engagement = h('div', { class: 'pr-eng' });
  root.append(
    h('header', { class: 'pr-head' }, h('p', { class: 'k-label' }, 'Settings'), h('h1', null, 'Settings'),
      h('p', { class: 'muted' }, 'These choices are kept on this device and browser.')),
    h('div', { class: 'pr-grid' },
      sec('sSound', 'Sound',
        h('div', { class: 'pr-row' }, h('div', null, h('b', { id: 'sVoiceL' }, 'Character voices'), h('p', { class: 'dim' }, 'Off keeps every line as a caption.')), voiceSwitch),
        rateRow, voiceTip()),
      sec('sCap', 'Captions',
        choice('sCaps', 'Caption size', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']], p.captions, v => { setPref('captions', v); changed('captions', v); }),
        choice('sCine', 'Caption style', [['1', 'Film style'], ['0', 'Classic box']], (() => { try { return localStorage.getItem('gs-cine') === '0' ? '0' : '1'; } catch { return '1'; } })(),
          v => { try { localStorage.setItem('gs-cine', v); } catch { /* ignore */ } changed('cine', v); },
          'Film style shows each line word by word as it is spoken, with the key word boxed, live number dials and lessons on the room screen. Classic box shows the whole line at once.'),
        preview),
      sec('sMotion', 'Motion',
        choice('sMot', 'Animation and camera movement', [['system', 'Follow my device'], ['reduce', 'Reduce motion']], p.motion,
          v => { setPref('motion', v); changed('motion', v); toast(v === 'reduce' ? 'Motion reduced. 3D camera moves change after a reload.' : 'Following your device setting.'); },
          'Reduce motion stops animations, smooth scrolling and sweeping camera moves.')),
      sec('s3d', '3D office',
        choice('s3dQ', '3D scenes', qOptions, q, v => {
          setPref('quality', v); clearSkip3d(); changed('quality', v);
          if (qualityAware && v !== 'off') world.setQuality(v);
          const onOff = wantNow() !== hasNow, detail = !onOff && hasNow && v !== q;  // Light and Full rebuild the rooms
          const needs = onOff || detail;
          qNote.textContent = onOff ? (wantNow() ? '3D switches on when the page reloads.' : '3D switches off when the page reloads.') : detail ? 'The new 3D detail level applies when the page reloads.' : '';
          reloadBtn.hidden = !needs;
        }, 'Light is easier on phones and older computers. Off loads fastest and uses the least data and battery. Every course works the same without 3D.'),
        h('div', { class: 'pr-row' }, qNote, reloadBtn)),
      sec('sTour', 'Welcome tour',
        h('p', null, 'A one minute introduction to episodes, sound and captions, and where your progress lives.'),
        h('button', { type: 'button', class: 'btn', onclick: () => openOnboarding({ email: user?.email }) }, 'Show the welcome tour'),
        h('p', null, h('a', { href: '#help' }, 'Help and FAQ'), ' · ', h('a', { href: '#changelog' }, 'What’s new'), ' · ', h('a', { href: 'privacy.html' }, 'Privacy notice'))),
      sec('sEng', 'Activity on this device',
        h('p', { class: 'dim' }, 'A simple record of how training went on this device, so you and your administrator can see what helps. It holds no name or email, is never sent anywhere, and you can clear it.'),
        engagement,
        h('button', { type: 'button', class: 'btn small ghost', onclick: () => { clearEvents(); renderEngagement(engagement, h); toast('Activity record cleared.'); } }, 'Clear this record')),
      resetSec));
  renderEngagement(engagement, h);
  if (!hasNow && wantNow()) { qNote.textContent = '3D is not running on this visit.'; }
}

function confirmReset(email) {
  if (document.querySelector('dialog.pr-dlg[open]')) return;
  const d = h('dialog', { class: 'pr-dlg', 'aria-labelledby': 'rsT', 'aria-describedby': 'rsP' });
  const cancel = h('button', { type: 'button', class: 'btn ghost', onclick: () => d.close() }, 'Cancel');
  const go = h('button', { type: 'button', class: 'btn danger', onclick: () => {
    for (const k of ['gs-demo-progress:' + email, 'gs-demo-attempts:' + email, 'gs-extras:' + email]) { try { localStorage.removeItem(k); } catch { /* ignore */ } }
    d.close(); toast('Your progress has been reset.');
    location.hash = '#home'; setTimeout(() => location.reload(), 300);
  } }, 'Yes, reset my progress');
  d.append(h('h2', { id: 'rsT' }, 'Reset your progress?'),
    h('p', { id: 'rsP' }, 'Every course goes back to the start, and your scores, points and streak on this device are cleared. This cannot be undone.'),
    h('div', { class: 'actions pr-dlg-act' }, cancel, go));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal(); cancel.focus();
}
