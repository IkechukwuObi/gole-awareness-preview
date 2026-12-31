import { faceKey } from './faces.js';
export const ASSET_BASE = window.SHIELD_ASSET_BASE || '/assets/';
// Portraits sit in a CSS variable, so the address must be absolute or the browser resolves it against the stylesheet.
const FACE_BASE = new URL(`${ASSET_BASE}portraits/`, document.baseURI).href;
// Small UI helpers shared by every screen.
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Content text may wrap URLs and addresses in `backticks`; render those as code. Everything else is escaped.
export const rich = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
export const plain = s => String(s ?? '').replace(/`/g, '');
// Lower case for use mid sentence, keeping acronyms such as IT, HR and AI: "Engineers and IT" -> "engineers and IT".
export const lower = s => String(s ?? '').split(' ').map(w => /^[A-Z0-9]{2,}s?$/.test(w) ? w : w.toLowerCase()).join(' ');

let toastTimer;
export function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
}

const P = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  mail: P('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  phone: P('<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/>'),
  key: P('<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>'),
  bug: P('<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8V5M9 4l1.5 2M15 4l-1.5 2M3 13h4M17 13h4M4 19l3-2M20 19l-3-2M4 7l3 2M20 7l-3 2"/>'),
  door: P('<path d="M4 21h16M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><circle cx="14.5" cy="12" r="1"/>'),
  home: P('<path d="m3 11 9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  shield: P('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  chat: P('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  cloud: P('<path d="M7 18h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18"/>'),
  spark: P('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/><circle cx="12" cy="12" r="2.5"/>'),
  eye: P('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>'),
  crown: P('<path d="m3 8 4 4 5-7 5 7 4-4-2 11H5z"/>'),
  play: P('<path d="M7 4v16l13-8z" fill="currentColor"/>'),
  back: P('<path d="M15 18 9 12l6-6"/>'),
  volume: P('<path d="M11 5 6 9H3v6h3l5 4zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>'),
  mute: P('<path d="M11 5 6 9H3v6h3l5 4zM22 9l-6 6M16 9l6 6"/>'),
  replay: P('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  close: P('<path d="M6 6l12 12M18 6 6 18"/>'),
  check: P('<path d="m5 12 5 5 9-10"/>'),
  clock: P('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>'),
  download: P('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  coins: P('<ellipse cx="9" cy="7" rx="6" ry="3"/><path d="M3 7v5c0 1.7 2.7 3 6 3M3 12v5c0 1.7 2.7 3 6 3"/><ellipse cx="15" cy="13" rx="6" ry="3"/><path d="M9 13v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>'),
  code: P('<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>'),
  briefcase: P('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18"/>'),
  megaphone: P('<path d="M4 10v4h3l8 4V6l-8 4z"/><path d="M7 14l1.5 5h2.5L10 15M18 9a3 3 0 0 1 0 6"/>'),
  book: P('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7M8 11h7"/>'),
  siren: P('<path d="M7 18v-6a5 5 0 0 1 10 0v6"/><path d="M4 21h16v-3H4zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4"/>')
};
export const MS_LOGO = '<svg viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#f25022"/><rect x="11" y="1" width="9" height="9" fill="#7fba00"/><rect x="1" y="11" width="9" height="9" fill="#00a4ef"/><rect x="11" y="11" width="9" height="9" fill="#ffb900"/></svg>';

// A realistic portrait of the same person the 3D scenes use (Microsoft Rocketbox, MIT). The image holds three
// mouth frames side by side; setMouth() moves between them so a portrait can talk along with the voice.
export function portrait(n) {
  const k = faceKey(n), flip = n?.flip ?? (n?.name && n.name !== 'Lesedi Zwane' && [...n.name].reduce((a, c) => a + c.charCodeAt(0), 0) % 2);
  const acc = /^#[0-9a-f]{3,8}$/i.test(n?.accent || '') ? n.accent : '';  // only a hex colour goes into the style attribute
  return `<span class="pface${flip ? ' flip' : ''}" data-f="0" style="--face:url('${FACE_BASE}${k}.webp')${acc ? `;--acc:${acc}` : ''}" role="img" aria-label="${(n?.name || 'Presenter').replace(/[<>&"]/g, '')}"></span>`;
}
// open is 0 to 1 from the voice's mouth level; three frames: closed, half open, open.
export const setMouth = (el, open) => { const f = open > .55 ? '2' : open > .16 ? '1' : '0'; if (el && el.dataset.f !== f) el.dataset.f = f; };

export const initials = u => (u?.name || u?.email || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(s => s[0].toUpperCase()).join('');
export const fmtDate = d => (d ? new Date(d).toLocaleString('en-ZA', { dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

// Status icons (12px) for pills: shape plus word plus colour, never colour alone.
const I = d => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ST_ICON = {
  done: I('<path d="m3 8.5 3.2 3L13 4.5"/>'), in_progress: I('<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>'),
  not_started: I('<circle cx="8" cy="8" r="5.5"/>'), overdue: I('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.5M8 11h.01"/>'),
  exempt: I('<path d="M4 8h8"/>'), flag: I('<path d="M4 14V2.5h7l-1.5 3 1.5 3H4"/>'), safe: I('<path d="M8 1.5 3 3.5v4c0 3.2 2.2 5.4 5 6.5 2.8-1.1 5-3.3 5-6.5v-4z"/><path d="m5.6 8 1.7 1.7L10.6 6.4"/>'),
  breach: I('<path d="m4.5 4.5 7 7M11.5 4.5l-7 7"/>')
};
export const EMBLEM = (size = 96) => `${ASSET_BASE}brand/gole-emblem-${size === 640 ? '' : size}`.replace(/-$/, '') + '.png';
export const MARK = (cls = 'brand-mark') => `<img class="${cls}" src="${EMBLEM(cls === 'brand-mark' ? 96 : 192)}" alt="">`;
// Product lockup: official Gole emblem + product name. Client tenants get a "for <org>" line underneath.
export const brand = org => `<span class="brand">${MARK()}<span><span class="wordmark">Gole <b>Awareness</b></span>${org && org.slug !== 'gole' ? `<span class="brand-sub">for ${esc(org.name)}</span>` : '<span class="brand-sub">Global Outreach · Local Expertise</span>'}</span>${org?.logoUrl ? `<img class="org-logo" src="${esc(org.logoUrl)}" alt="${esc(org.name)}">` : ''}</span>`;
export const BRAND = brand();
export const ZA_FLAG = '<svg class="za" viewBox="0 0 90 60" aria-hidden="true"><use href="#za-flag"/></svg>';
// This build runs on Cloudflare and keeps accounts in Cloudflare D1, which may be outside South Africa, so the badge says
// built in SA, not hosted in SA; Gole's full service on its own sovereign cloud can say hosted again.
export const SOVEREIGN = `<span class="sovereign" title="Built in South Africa. Gole's full service runs on its sovereign cloud in South Africa; this version runs on Cloudflare (see the privacy notice).">${ZA_FLAG}<span>Built in South Africa</span></span>`;
