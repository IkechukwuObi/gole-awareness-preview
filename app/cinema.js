// Cinema layer for the episode player: the lesson told the way a good explainer film tells it.
// - Kinetic captions: the line appears a phrase at a time, word by word as it is spoken, with its key word boxed.
// - Live numbers: a figure in the line ("forty percent", "R73 500") counts up on a dial as it is said.
// - Live screens: debriefs and habits are typed onto the room's own wall screen, and the camera glides to it.
// - Sentinel: Gole's small mascot in the corner reacts to safe and risky choices.
// Everything is driven by narrator.spokenIndex(), so it stays in step with recorded voices, the browser's voice and
// silent captions alike. Turned off in Settings (Classic captions) or with reduced motion, it falls back to the old
// caption box. The full line always stays in the caption element for screen readers.
import { spokenIndex } from './narrator.js';
import { portrait, setMouth } from './ui.js';

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALE = { hundred: 100, thousand: 1e3, million: 1e6, billion: 1e9 };
const NUMWORD = new RegExp(`\\b(?:(?:${[...Object.keys(ONES), ...Object.keys(TENS), 'hundred', 'thousand', 'million', 'billion', 'and', 'a'].join('|')})[ -]?)+\\b`, 'gi');

// "forty percent" -> 40, "nine in ten" handled by the caller, "two hundred and fifty" -> 250
export function wordsToNumber(w) {
  let total = 0, cur = 0, any = false;
  for (const t of String(w).toLowerCase().split(/[ -]+/)) {
    if (t in ONES) { cur += ONES[t]; any = true; } else if (t in TENS) { cur += TENS[t]; any = true; }
    else if (t === 'hundred') { cur = (cur || 1) * 100; any = true; } else if (t in SCALE) { total += (cur || 1) * SCALE[t]; cur = 0; any = true; }
    else if (t === 'and' || t === 'a') continue; else return null;
  }
  return any ? total + cur : null;
}

// The figure worth showing in a line: a percentage, a rand amount, "X in Y", or a big count. Returns
// { at, value, unit, label, text } where at is the character the figure starts at, or null.
export function findStat(text) {
  const t = String(text);
  const cands = [];
  for (const m of t.matchAll(/(\d[\d ,.]*)\s?(%|percent\b)/gi)) cands.push({ at: m.index, value: parseFloat(m[1].replace(/[ ,]/g, '')), unit: '%', end: m.index + m[0].length });
  for (const m of t.matchAll(NUMWORD)) {
    const after = t.slice(m.index + m[0].length).match(/^\s*(percent|per cent)\b/i);
    const v = wordsToNumber(m[0].trim());
    if (after && v != null && v <= 100) cands.push({ at: m.index, value: v, unit: '%', end: m.index + m[0].length + after[0].length });
  }
  for (const m of t.matchAll(/\bR\s?(\d[\d ,.]*\d|\d)(\s?(?:million|billion|m|bn)\b)?/g)) {
    let v = parseFloat(m[1].replace(/[ ,]/g, '')); const big = (m[2] || '').trim().toLowerCase();
    if (big.startsWith('b')) v *= 1e9; else if (big.startsWith('m')) v *= 1e6;
    if (v >= 100) cands.push({ at: m.index, value: v, unit: 'R', end: m.index + m[0].length });
  }
  for (const m of t.matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight|nine)\s+(?:in|out of)\s+(\d+|five|ten|twenty|hundred)\b/gi)) {
    const a = /\d/.test(m[1]) ? +m[1] : wordsToNumber(m[1]), b = /\d/.test(m[2]) ? +m[2] : wordsToNumber(m[2]);
    if (a && b && a <= b) cands.push({ at: m.index, value: Math.round(a / b * 100), unit: '%', ratio: `${a} in ${b}`, end: m.index + m[0].length });
  }
  if (!cands.length) return null;
  const c = cands.sort((x, y) => x.at - y.at)[0];
  if (!Number.isFinite(c.value) || c.value <= 0) return null;
  // a few words after the figure become its label ("of Africa's phishing detections")
  const rest = t.slice(c.end).replace(/^[\s,:]+/, '').split(/[.;!?]/)[0].split(/\s+/).filter(Boolean).slice(0, 5).join(' ');
  return { ...c, label: rest.replace(/[,]$/, ''), text: t.slice(c.at, c.end) };
}

// Words that carry a security lesson; one per phrase gets the box.
const KEY = /^(never|always|stop|pause|verify|report|check|call|phish\w*|scam\w*|fraud\w*|fake|genuine|real|link|sender|password\w*|passphrase\w*|otp|mfa|popia|ransom\w*|breach\w*|malware|deepfake\w*|urgent|urgency|pressure|deadline|domain|qr|wi-?fi|vpn|update\w*|backup\w*|lock\w*|tailgat\w*|badge|usb|personal|consent|share|shared|leak\w*|safe|risk\w*|trust\w*|privacy|encrypt\w*|patch\w*|admin|secret\w*|token\w*|invoice\w*|bank\w*|payment\w*|sim|swap|vishing|smishing|spoof\w*|clean|shred\w*|isolate|contain\w*)$/i;
function keyScore(w, i) {
  const bare = w.replace(/[^\w%'-]/g, '');
  if (!bare) return 0;
  if (/^R?\d/.test(bare) || /%$/.test(bare)) return 9;
  if (wordsToNumber(bare.toLowerCase()) != null && bare.length > 2) return 5;
  if (/^[A-Z]{2,}s?$/.test(bare)) return 7;                // OTP, MFA, SARS, POPIA
  if (KEY.test(bare)) return 6;
  if (i > 0 && /^[A-Z][a-z]{3,}/.test(bare)) return 2;     // a name or place mid phrase
  return 0;
}

// Splits a line into phrases of at most six words, breaking after punctuation where it can.
export function phrases(text) {
  const words = [...String(text).matchAll(/\S+/g)].map(m => ({ w: m[0], at: m.index, end: m.index + m[0].length }));
  const out = []; let cur = [];
  words.forEach((x, i) => {
    cur.push(x);
    const stop = /[.!?;:]$/.test(x.w), comma = /,$/.test(x.w);
    if (stop || (comma && cur.length >= 3) || cur.length >= 6 || i === words.length - 1) { out.push(cur); cur = []; }
  });
  for (const p of out) {
    let best = -1, bs = 0; p.forEach((x, i) => { const s = keyScore(x.w, i); if (s > bs) { bs = s; best = i; } });
    if (best >= 0 && bs >= 5) p[best].key = true;
  }
  return out;
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, unit) => unit === 'R' ? (v >= 1e9 ? `R${(v / 1e9).toFixed(1).replace(/\.0$/, '')}bn` : v >= 1e6 ? `R${(v / 1e6).toFixed(1).replace(/\.0$/, '')}m` : `R${Math.round(v).toLocaleString('en-ZA')}`) : `${Math.round(v)}`;

export function createCinema({ root, world, accent = '#03d9cc', enabled = true, dock = null }) {
  const host = document.createElement('div');
  host.className = 'cine'; host.style.setProperty('--acc', accent);
  host.innerHTML = `<div class="kine"><div class="kine-top"><span class="kine-who" aria-hidden="true"></span><span class="kine-tag" aria-hidden="true" hidden></span><button class="kine-replay" type="button" aria-label="Replay line" title="Replay line"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div><p class="kine-line" aria-hidden="true"></p></div>
    <div class="cstat" aria-hidden="true" hidden><svg viewBox="0 0 120 120"><circle class="trk" cx="60" cy="60" r="50"/><circle class="arc" cx="60" cy="60" r="50"/></svg>
      <div class="cstat-v"><b></b><i></i></div><span class="cstat-l"></span></div>
    <div class="sentinel guide" data-mood="idle" aria-hidden="true" hidden><div class="guide-face"></div><span class="guide-name"></span><span class="bubble"></span></div>`;
  root.appendChild(host);
  const kine = host.querySelector('.kine'), line = host.querySelector('.kine-line'), tag = host.querySelector('.kine-tag'), whoEl = host.querySelector('.kine-who');
  const stat = host.querySelector('.cstat'), sentinel = host.querySelector('.sentinel') || kine.querySelector('.sentinel');
  // On phones the line joins the dock (above the buttons), so it never covers what you are reading or tapping.
  const narrowMQ = matchMedia('(max-width: 700px)');
  const place = () => {
    if (dock && narrowMQ.matches) { if (kine.parentNode !== dock) dock.prepend(kine); kine.classList.add('docked'); } else if (kine.parentNode !== host) { host.prepend(kine); kine.classList.remove('docked'); }
    // phones: the guide's face sits in the caption next to their name, so it never covers what you are reading
    const sn = host.querySelector('.sentinel') || kine.querySelector('.sentinel');
    if (sn) { if (narrowMQ.matches) { if (sn.parentNode !== kine.querySelector('.kine-top')) kine.querySelector('.kine-top').prepend(sn); sn.classList.add('inline'); }
      else if (sn.parentNode !== host) { host.append(sn); sn.classList.remove('inline'); } }
  };
  narrowMQ.addEventListener?.('change', place);
  // the stage keeps clear of the kinetic line: its height (with its gap above the dock) goes on the player as --kine-h
  const kineRO = window.ResizeObserver ? new ResizeObserver(() => { if (!kine.classList.contains('docked')) root.style.setProperty('--kine-h', Math.ceil(Math.max(70, kine.getBoundingClientRect().height + 18)) + 'px'); }) : null;
  kineRO?.observe(kine);
  let on = enabled, raf = 0, ph = [], cur = -1, stInfo = null, stShown = false, screenJob = null, alive = true, hideT = 0;
  host.classList.toggle('off', !on);
  place();

  function renderPhrase(i) {
    cur = i; const p = ph[i]; if (!p) return;
    line.innerHTML = p.map((x, j) => `<span class="w${x.key ? ' key' : ''}" data-j="${j}">${esc(x.w)}</span>`).join(' ');
    line.classList.remove('in'); void line.offsetWidth; line.classList.add('in');
  }
  let began = false, startedAt = 0;
  let lineId = 0;
  function lineEnd(id) { if (id !== lineId || !ph.length) return; cancelAnimationFrame(raf); raf = 0; if (cur < ph.length - 1) renderPhrase(ph.length - 1); finish(); if (stInfo && !stShown) showStat(stInfo); }
  function finish() { if (ph[cur]) ph[cur].forEach((x, j) => line.children[j]?.classList.add('said')); }
  function tick() {
    raf = 0; if (!alive || !ph.length) return;
    const k = spokenIndex();
    if (k >= 0) began = true;
    if (k >= 0) {
      let pi = ph.findIndex(p => k < p[p.length - 1].end); if (pi < 0) pi = ph.length - 1;
      if (pi !== cur) renderPhrase(pi);
      const spans = line.children;
      ph[cur].forEach((x, j) => spans[j]?.classList.toggle('said', k >= x.at));
      if (stInfo && !stShown && k >= stInfo.at) showStat(stInfo);
    }
    if (performance.now() - startedAt > 45000) { finish(); return; }
    raf = requestAnimationFrame(tick);
  }
  function showStat(s) {
    stShown = true; stat.hidden = false; stat.classList.remove('in'); void stat.offsetWidth; stat.classList.add('in');
    const b = stat.querySelector('b'), unit = stat.querySelector('i'), arc = stat.querySelector('.arc');
    unit.textContent = s.unit === '%' ? '%' : '';
    stat.querySelector('.cstat-l').textContent = s.ratio ? `${s.ratio} ${s.label}` : s.label;
    const frac = s.unit === '%' ? Math.min(1, s.value / 100) : .78, C = 2 * Math.PI * 50;
    arc.style.strokeDasharray = `${C}`; arc.style.strokeDashoffset = `${C}`;
    const t0 = performance.now(), dur = 1100;
    const step = now => {
      if (!alive || stat.hidden) return;
      const e = Math.min(1, (now - t0) / dur), q = 1 - Math.pow(1 - e, 3);
      b.textContent = fmt(s.value * q, s.unit); arc.style.strokeDashoffset = `${C * (1 - frac * q)}`;
      if (e < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    clearTimeout(hideT); hideT = setTimeout(() => { stat.classList.remove('in'); setTimeout(() => { stat.hidden = true; }, 400); }, 5200);
  }

  // A new line starts: spoken is what the voice says (spokenIndex counts in it); shown may add a verdict word.
  function lineStart(shown, spoken, whoName = '') {
    if (!on) return;
    whoEl.textContent = whoName; const id = ++lineId;
    const sp = String(spoken || '').replace(/`/g, '');
    const lead = String(shown || '').replace(/`/g, '').slice(0, Math.max(0, String(shown).length - String(spoken).length)).trim().replace(/[.:]$/, '');
    tag.hidden = !lead; tag.textContent = lead; tag.dataset.v = /breach|not quite|risky|wrong/i.test(lead) ? 'bad' : 'good';
    ph = phrases(sp); cur = -1; stInfo = findStat(sp); stShown = false; began = false; startedAt = performance.now();
    if (!ph.length) { kine.classList.remove('show'); return id; }
    kine.classList.add('show'); renderPhrase(0);
    if (!raf) raf = requestAnimationFrame(tick);
    return id;
  }

  // ---------- live screen ----------
  // lines: [{ text, key }] typed onto the room's main screen one after another, under a title, like a deck on the wall.
  let seq = 0;
  function screen(spec = {}, tries = 0) {
    const { title = '', kicker = '', items = [], prefer, glide = true } = spec;
    clearScreen(); const my = ++seq;
    if (!on || !world?.liveScreen) return false;
    const id = world.mainScreen?.(prefer);
    if (!id) {  // the room may still be arriving (the dive from the map): try again shortly, for this segment only
      if (tries < 5) setTimeout(() => { if (alive && my === seq && spec.onShown) { if (screen(spec, tries + 1)) spec.onShown(); } }, 700);
      return false;
    }
    const board = world.surfaceKind?.(id) === 'board', H = board ? 640 : 720;
    const c = document.createElement('canvas'); c.width = 1280; c.height = H;
    const g = c.getContext('2d'), ls = world.liveScreen(id, c); if (!ls) return false;
    const job = screenJob = { ls, dead: false, id };
    const plainText = s => String(s).replace(/`/g, '').replace(/\*\*/g, '');
    const wrap = (txt, width, font) => { g.font = font; const out = []; let l = ''; for (const w of plainText(txt).split(/\s+/)) { const t = l ? `${l} ${w}` : w; if (g.measureText(t).width > width && l) { out.push(l); l = w; } else l = t; } if (l) out.push(l); return out; };
    const rows = items.map(t => wrap(t, 1000, '500 40px Inter, system-ui, sans-serif'));
    const total = rows.reduce((n, r) => n + r.join(' ').length, 0) || 1;
    const t0 = performance.now(), dur = Math.min(6500, 1200 + total * 24);
    const draw = now => {
      if (job.dead) return;
      const shown = Math.floor(total * Math.min(1, (now - t0) / dur));
      const ink = board ? '#13284d' : '#e8f1ff', head = board ? '#0b1a33' : '#ffffff', mark = board ? '#0d7a72' : accent;
      if (board) { g.fillStyle = '#f6f8fb'; g.fillRect(0, 0, 1280, H); g.strokeStyle = '#c9d2df'; g.lineWidth = 10; g.strokeRect(5, 5, 1270, H - 10); }
      else { g.fillStyle = '#061226'; g.fillRect(0, 0, 1280, H); const gr = g.createLinearGradient(0, 0, 1280, H); gr.addColorStop(0, 'rgba(3,217,204,.10)'); gr.addColorStop(1, 'rgba(30,111,217,.08)'); g.fillStyle = gr; g.fillRect(0, 0, 1280, H); }
      g.fillStyle = mark; g.fillRect(64, 64, 8, 64);
      g.font = '700 26px Inter, system-ui, sans-serif'; g.fillStyle = mark; g.fillText(plainText(kicker).toUpperCase(), 92, 88);
      g.font = '800 54px Sora, Inter, system-ui, sans-serif'; g.fillStyle = head;
      wrap(title, 1100, '800 54px Sora, Inter, system-ui, sans-serif').slice(0, 2).forEach((l, i) => g.fillText(l, 92, 146 + i * 62));
      let y = title.length > 34 ? 300 : 250, left = shown;
      rows.forEach((r, i) => {
        if (left <= 0 || y > H - 30) return;
        g.fillStyle = mark; g.beginPath(); g.arc(80, y - 13, 15, 0, Math.PI * 2); g.fill();
        g.fillStyle = board ? '#ffffff' : '#04232a'; g.font = '800 20px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(String(i + 1), 80, y - 6); g.textAlign = 'left';
        g.font = '500 40px Inter, system-ui, sans-serif'; g.fillStyle = ink;
        for (const l of r) { if (left <= 0) break; const s = l.slice(0, left); g.fillText(s, 112, y); left -= l.length + 1; if (left <= 0 && Math.floor(now / 400) % 2) { g.fillStyle = mark; g.fillRect(112 + g.measureText(s).width + 6, y - 34, 4, 40); } y += 50; }
        y += 22;
      });
      ls.update();
      if (shown < total || (now - t0) < dur + 1200) requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
    if (glide) world.focusCenter?.(id, innerWidth < 700 ? 3.4 : 4.8);
    return true;
  }
  function clearScreen() { seq++; if (screenJob) { screenJob.dead = true; screenJob.ls.restore(); screenJob = null; } }

  // ---------- sentinel ----------
  let moodT = 0;
  function react(mood, word = '') {
    if (!on) return;
    sentinel.dataset.mood = mood; const b = sentinel.querySelector('.bubble'); b.textContent = word; b.classList.toggle('show', Boolean(word));
    clearTimeout(moodT); moodT = setTimeout(() => { sentinel.dataset.mood = 'idle'; b.classList.remove('show'); }, 2600);
  }

  // ---------- the guide: the person speaking, as a talking portrait in the corner (replaced the shield mascot) ----------
  let guideWho = '';
  function guide(p) {
    if (!p || !p.name || p.name === guideWho) return;
    guideWho = p.name;
    sentinel.querySelector('.guide-face').innerHTML = portrait(p);
    sentinel.querySelector('.guide-name').textContent = String(p.name).replace(/^"|".*$/g, '').split(' ')[0];
    if (/^#[0-9a-f]{3,8}$/i.test(p.accent || '')) sentinel.style.setProperty('--gacc', p.accent);
    sentinel.hidden = !on;
  }
  const mouth = open => setMouth(sentinel.querySelector('.pface'), open);

  return {
    line: lineStart, lineEnd, screen, clearScreen, react, guide, mouth, get guideName() { return guideWho; }, onReplay(fn) { kine.querySelector('.kine-replay').onclick = fn; },
    segment() { clearScreen(); kine.classList.remove('show'); stat.hidden = true; tag.hidden = true; ph = []; },
    setEnabled(v) { on = Boolean(v); host.classList.toggle('off', !on); kine.hidden = !on; sentinel.hidden = !on || !guideWho; if (!on) { clearScreen(); kine.classList.remove('show'); } },
    get enabled() { return on; },
    destroy() { kineRO?.disconnect(); narrowMQ.removeEventListener?.('change', place); kine.remove(); alive = false; cancelAnimationFrame(raf); clearTimeout(hideT); clearTimeout(moodT); clearScreen(); host.remove(); }
  };
}
