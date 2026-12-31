// The live line under the landing title: current South African security headlines from /api/news,
// each linked to its source. If the feed can't be reached, it rotates Gole Security tips instead.
import { esc } from './ui.js';

const TIPS = [
  'Your bank will never ask for your OTP or PIN. If a caller does, hang up and phone the number on your card.',
  'SARS does not send links that ask you to log in for a refund. Open eFiling yourself.',
  'A supplier\'s new bank account on an invoice is a warning sign. Confirm it by phone on a number you already have.',
  'If your phone suddenly loses signal, it may be a SIM swap. Call your network and your bank straight away.',
  'A breach of personal information must be reported to the Information Regulator under POPIA. Tell your security team first.',
  'Report cybercrime to SAPS and your bank\'s fraud line quickly. The sooner you report, the more can be stopped.'
];
const ROTATE_MS = 7000;
let cache = null;

// When the news feeds turn the server away, the strip shows the real South African cases the courses are built on,
// each with its own outlet and link, rather than going blank.
function caseItems() {
  const out = [];
  for (const c of window.SHIELD_DEMO?.courses || []) for (const e of c.episodes) for (const sg of e.segments)
    if (sg.t === 'case' && /^https:\/\//.test(sg.url || '')) out.push({ title: sg.headline, link: sg.url, source: `${sg.outlet} · ${sg.date}`, published: null });
  return out.sort(() => Math.random() - .5).slice(0, 8);
}
async function load() {
  if (cache && Date.now() - cache.at < 10 * 60e3) return cache.items;
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
    const r = await fetch('/api/news', { signal: ctl.signal }); clearTimeout(t);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const items = (j.items || []).filter(i => i && i.title && /^https:\/\//.test(i.link || ''));
    cache = { at: Date.now(), items: items.length ? items : caseItems() };
    return cache.items;
  } catch { return caseItems(); }
}

const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat('en-ZA', { numeric: 'auto' }) : null;
function ago(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t) || !rtf) return '';
  const m = Math.round((t - Date.now()) / 60000);
  if (m > -60) return rtf.format(Math.min(-1, m), 'minute');
  if (m > -60 * 24) return rtf.format(Math.round(m / 60), 'hour');
  return rtf.format(Math.round(m / 1440), 'day');
}

export const wireHtml = () => `<div class="wire" id="wire" data-mode="tip">
  <span class="wire-tag" id="wireTag"><i aria-hidden="true"></i><span>Gole Security tip</span></span>
  <p class="wire-line" id="wireLine" aria-live="polite">${esc(TIPS[0])}</p>
  <span class="wire-ctl"><button class="wire-b" id="wirePrev" aria-label="Previous">‹</button><button class="wire-b" id="wirePause" aria-label="Pause" aria-pressed="false">❚❚</button><button class="wire-b" id="wireNext" aria-label="Next">›</button></span>
</div>`;

// Start the rotation inside root. Returns a stop function for when the page changes.
export function startWire(root) {
  const box = root.querySelector('#wire'); if (!box) return () => {};
  const line = box.querySelector('#wireLine'), tag = box.querySelector('#wireTag span'), pauseB = box.querySelector('#wirePause');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let list = TIPS.map(t => ({ tip: t })), i = 0, timer = null, paused = still, alive = true;
  const show = (n, animate = true) => {
    i = (n + list.length) % list.length; const it = list[i];
    const render = () => {
      if (it.tip) { box.dataset.mode = 'tip'; tag.textContent = 'Gole Security tip'; line.textContent = it.tip; }
      else {
        box.dataset.mode = 'live'; tag.textContent = 'Live';
        const when = ago(it.published);
        line.innerHTML = `<a href="${esc(it.link)}" target="_blank" rel="noopener noreferrer">${esc(it.title)}</a><span class="wire-src">${esc(it.source)}${when ? `, ${esc(when)}` : ''}</span>`;
      }
    };
    if (!animate || still) return render();
    line.classList.add('out'); setTimeout(() => { if (!alive) return; render(); line.classList.remove('out'); }, 260);
  };
  const tick = () => { clearTimeout(timer); if (!paused && alive) timer = setTimeout(() => { show(i + 1); tick(); }, ROTATE_MS); };
  box.querySelector('#wireNext').onclick = () => { show(i + 1); tick(); };
  box.querySelector('#wirePrev').onclick = () => { show(i - 1); tick(); };
  const setPause = p => { paused = p; pauseB.setAttribute('aria-pressed', String(p)); pauseB.setAttribute('aria-label', p ? 'Play' : 'Pause'); pauseB.textContent = p ? '▶' : '❚❚'; tick(); };
  pauseB.onclick = () => setPause(!paused);
  // pause while someone is reading or tabbing through it
  box.addEventListener('mouseenter', () => clearTimeout(timer)); box.addEventListener('mouseleave', tick);
  box.addEventListener('focusin', () => clearTimeout(timer)); box.addEventListener('focusout', tick);
  setPause(paused);
  load().then(items => {
    if (!alive || !items.length) return;
    // headlines first, with a tip after every second headline so the advice stays in view
    const mixed = []; items.forEach((it, n) => { mixed.push(it); if (n % 2 === 1) mixed.push({ tip: TIPS[(n >> 1) % TIPS.length] }); });
    list = mixed; show(0); tick();
  });
  return () => { alive = false; clearTimeout(timer); };
}
