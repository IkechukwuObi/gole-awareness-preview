// Communication kit per course (poster, wallpaper, monthly newsletter, comic strip) and a 60 to 90 second
// captioned clip. Everything is drawn in the browser from the course content, so it always matches the training.
import { esc, ICONS, portrait, toast, plain } from './ui.js';
import { HOST } from './gamify.js';

const NAVY = '#050d1f', TEAL = '#03d9cc', INK = '#eef4ff', MUTED = '#b3c7e3';
const SANS = '"Sora Variable", Sora, Inter, Arial, sans-serif', BODY = '"Inter Variable", Inter, Arial, sans-serif';
const strip = s => plain(String(s || '').replace(/\*\*/g, ''));
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const firstSentence = s => { const t = strip(s); const m = t.match(/^.{20,220}?[.!?](\s|$)/); return (m ? m[0] : t.slice(0, 200)).trim(); };

// ---------- content picked from the course ----------
export function kitContent(c) {
  const briefs = c.episodes.map(e => e.brief).filter(Boolean), b = briefs[0] || {};
  const uniq = a => [...new Set(a.map(strip))];
  const signs = uniq(briefs.flatMap(x => x.signs || [])).slice(0, 4), doNow = uniq(briefs.flatMap(x => x.doNow || [])).slice(0, 4);
  const za = strip(briefs.map(x => x.za).find(Boolean) || '');
  let talk = null;
  for (const e of c.episodes) { talk = e.segments.find(s => s.t === 'talk' && s.lines?.length >= 3); if (talk) break; }
  const quiz = c.episodes.flatMap(e => e.segments.filter(s => s.t === 'quiz'))[0];
  return { title: c.title, tagline: strip(c.tagline), headline: strip(b.title || c.title), lede: firstSentence(b.body?.[0] || c.tagline), signs, doNow, za, talk, quiz };
}

// ---------- canvas helpers ----------
function wrap(x, text, maxW) {
  const words = strip(text).split(/\s+/), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
function textBlock(x, text, X, Y, maxW, lh, maxLines = 99) {
  let lines = wrap(x, text, maxW);
  if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…'; }
  lines.forEach((l, i) => x.fillText(l, X, Y + i * lh)); return Y + lines.length * lh;
}
function backdrop(x, W, H, accent, t = 0) {
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#0a1830'); g.addColorStop(1, NAVY); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = x.createRadialGradient(W * .8, H * .2, 0, W * .8, H * .2, Math.max(W, H) * .7); r.addColorStop(0, accent + '40'); r.addColorStop(1, 'transparent'); x.fillStyle = r; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(75,166,255,.07)'; x.lineWidth = 1; const s = Math.round(Math.min(W, H) / 18), o = (t * 8) % s;
  for (let i = -s + o; i < W; i += s) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
  for (let i = -s + o; i < H; i += s) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); }
}
function wordmark(x, X, Y, size) {
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  x.font = `600 ${size}px "Josefin Sans", ${SANS}`; x.fillStyle = INK; x.fillText('GOLE', X, Y);
  const w = x.measureText('GOLE ').width; x.font = `300 ${size}px "Josefin Sans", ${SANS}`; x.fillStyle = TEAL; x.fillText('AWARENESS', X + w, Y);
}
function bullets(x, items, X, Y, maxW, size, color, mark) {
  x.font = `500 ${size}px ${BODY}`;
  for (const it of items) {
    x.fillStyle = color; x.beginPath(); x.arc(X + size * .35, Y - size * .35, size * .22, 0, 7); x.fill();
    x.fillStyle = INK; Y = textBlock(x, it, X + size * 1.1, Y, maxW - size * 1.1, size * 1.32, 3) + size * .55;
  }
  return Y;
}
function toImage(svg, px = 256) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => res(img); img.onerror = () => res(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" `));
  });
}
function rounded(x, X, Y, W, H, r) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, W, H, r) : x.rect(X, Y, W, H); }
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
const canvasBlob = cv => new Promise(r => cv.toBlob(r, 'image/png'));

// ---------- poster (A3 portrait) and wallpaper (16:9) ----------
export async function drawPoster(c, cv) {
  const k = kitContent(c), W = cv.width = 1240, H = cv.height = 1754, x = cv.getContext('2d');
  await document.fonts?.ready;
  backdrop(x, W, H, c.accent);
  x.fillStyle = c.accent; x.fillRect(0, 0, 18, H);
  wordmark(x, 90, 140, 44);
  x.fillStyle = c.accent; x.font = `700 30px ${BODY}`; x.fillText('SECURITY AWARENESS · ' + new Date().toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' }).toUpperCase(), 90, 220);
  x.fillStyle = INK; x.font = `700 104px ${SANS}`; let y = textBlock(x, k.title, 90, 360, W - 180, 112, 3);
  x.fillStyle = MUTED; x.font = `400 40px ${BODY}`; y = textBlock(x, k.tagline, 90, y + 30, W - 180, 54, 3) + 50;
  x.fillStyle = '#ff8592'; x.font = `800 34px ${SANS}`; x.fillText('SPOT IT', 90, y); y = bullets(x, k.signs.slice(0, 3), 90, y + 64, W - 180, 34, '#ff8592') + 30;
  x.fillStyle = TEAL; x.font = `800 34px ${SANS}`; x.fillText('STOP IT', 90, y); y = bullets(x, k.doNow.slice(0, 3), 90, y + 64, W - 180, 34, TEAL);
  if (k.za) { const fy = Math.max(y + 30, H - 330); rounded(x, 90, fy, W - 180, 170, 20); x.fillStyle = 'rgba(3,217,204,.10)'; x.fill(); x.fillStyle = TEAL; x.font = `800 24px ${BODY}`; x.fillText('IN SOUTH AFRICA', 120, fy + 46); x.fillStyle = INK; x.font = `400 28px ${BODY}`; textBlock(x, k.za, 120, fy + 92, W - 240, 36, 2); }
  x.fillStyle = MUTED; x.font = `500 28px ${BODY}`; x.fillText('Not sure? Stop, check another way, and report it to the IT service desk.', 90, H - 90);
  return cv;
}
export async function drawWallpaper(c, cv) {
  const k = kitContent(c), W = cv.width = 1920, H = cv.height = 1080, x = cv.getContext('2d');
  await document.fonts?.ready;
  backdrop(x, W, H, c.accent);
  // keep the left third clear for desktop icons; content sits right of centre
  const X = 820; x.fillStyle = c.accent; x.fillRect(X - 40, 220, 8, 560);
  wordmark(x, X, 200, 36);
  x.fillStyle = INK; x.font = `700 78px ${SANS}`; let y = textBlock(x, k.title, X, 330, W - X - 120, 86, 2);
  x.fillStyle = MUTED; x.font = `400 32px ${BODY}`; y = textBlock(x, k.tagline, X, y + 16, W - X - 140, 44, 2) + 40;
  x.fillStyle = TEAL; x.font = `800 26px ${SANS}`; x.fillText('EVERY TIME', X, y); bullets(x, k.doNow.slice(0, 3), X, y + 52, W - X - 140, 30, TEAL);
  x.fillStyle = 'rgba(179,199,227,.7)'; x.font = `500 22px ${BODY}`; x.fillText('Gole Awareness · simulated incidents drawn from real South African cases', X, H - 70);
  return cv;
}

// ---------- comic strip (four panels) ----------
export async function drawComic(c, cv) {
  const k = kitContent(c), W = cv.width = 1800, H = cv.height = 1180, x = cv.getContext('2d');
  await document.fonts?.ready;
  x.fillStyle = '#f6f1e7'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#0b1a33'; x.font = `800 44px ${SANS}`; x.textAlign = 'left'; x.fillText(k.title.toUpperCase(), 60, 78);
  x.font = `500 24px ${BODY}`; x.fillStyle = '#3e5373'; x.fillText('A four panel story from the course. Fictional, built from real cases.', 60, 116);
  const cast = c.cast || {}, who = w => (w && w !== 'narrator' && cast[w]) ? cast[w] : c.narrator;
  const lines = (k.talk?.lines || []).filter(l => l.text).slice(0, 3).map(l => ({ p: who(l.who), text: strip(l.text) }));
  while (lines.length < 3) lines.push({ p: c.narrator, text: k.signs[lines.length] || k.tagline });
  lines.push({ p: c.narrator, text: 'The lesson: ' + (k.doNow[0] || 'stop and check another way.') });
  const pw = (W - 60 * 2 - 30) / 2, ph = (H - 160 - 60 - 30) / 2;
  for (let i = 0; i < 4; i++) {
    const X = 60 + (i % 2) * (pw + 30), Y = 150 + Math.floor(i / 2) * (ph + 30), L = lines[i];
    rounded(x, X, Y, pw, ph, 14); x.fillStyle = i === 3 ? '#e2f5f3' : '#ffffff'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#0b1a33'; x.stroke();
    const img = await toImage(portrait(L.p), 300);
    if (img) { x.save(); rounded(x, X + 24, Y + ph - 300, 280, 276, 12); x.clip(); x.drawImage(img, X + 14, Y + ph - 310, 300, 300); x.restore(); }
    x.fillStyle = '#0b1a33'; x.font = `700 22px ${BODY}`; x.fillText(L.p.name, X + 24, Y + ph - 312);
    // speech bubble
    const bx = X + 320, by = Y + 28, bw = pw - 350; x.font = `500 27px ${BODY}`;
    const ls = wrap(x, L.text, bw - 44).slice(0, 7), bh = ls.length * 36 + 40;
    rounded(x, bx, by, bw, bh, 22); x.fillStyle = '#ffffff'; x.fill(); x.lineWidth = 3; x.stroke();
    x.beginPath(); x.moveTo(bx + 10, by + bh - 30); x.lineTo(bx - 40, by + bh + 40); x.lineTo(bx + 40, by + bh - 8); x.fillStyle = '#ffffff'; x.fill(); x.stroke();
    x.fillStyle = '#0b1a33'; ls.forEach((l, n) => x.fillText(l, bx + 22, by + 46 + n * 36));
    x.fillStyle = c.accent; x.beginPath(); x.arc(X + pw - 34, Y + 34, 20, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `800 22px ${SANS}`; x.textAlign = 'center'; x.fillText(String(i + 1), X + pw - 34, Y + 42); x.textAlign = 'left';
  }
  x.fillStyle = '#3e5373'; x.font = `500 20px ${BODY}`; x.fillText('Gole Awareness', W - 230, H - 24);
  return cv;
}

// ---------- monthly newsletter (a self contained page to email or print) ----------
export function newsletterHtml(c) {
  const k = kitContent(c), month = new Date().toLocaleDateString('en-ZA', { month: 'long', year: 'numeric' }), q = k.quiz;
  return `<!doctype html><html lang="en-ZA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Security awareness · ${esc(month)} · ${esc(k.title)}</title>
<style>body{margin:0;background:#eef2f7;font:16px/1.6 Inter,Arial,sans-serif;color:#0b1a33}.w{max-width:680px;margin:0 auto;background:#fff}.hd{background:#061228;color:#eef4ff;padding:28px 36px}.hd small{color:#03d9cc;letter-spacing:.12em;font-weight:700}.hd h1{font:700 30px/1.15 Sora,Arial,sans-serif;margin:10px 0 6px}.hd p{color:#b3c7e3;margin:0}
.bd{padding:28px 36px}h2{font:700 19px/1.3 Sora,Arial,sans-serif;margin:26px 0 8px;color:${esc(c.accent)}}.box{background:#f3f8fb;border-left:5px solid ${esc(c.accent)};padding:14px 18px;border-radius:6px}ul{padding-left:20px}li{margin:6px 0}.ft{padding:18px 36px;background:#f3f6fa;color:#5a6e8c;font-size:13px}@media print{body{background:#fff}}</style></head>
<body><div class="w"><div class="hd"><small>GOLE AWARENESS · ${esc(month.toUpperCase())}</small><h1>This month: ${esc(k.title)}</h1><p>${esc(k.tagline)}</p></div><div class="bd">
<h2>${esc(k.headline)}</h2><p>${esc(k.lede)}</p>
<h2>How to spot it</h2><ul>${k.signs.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
<h2>What to do</h2><ul>${k.doNow.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
${k.za ? `<h2>Closer to home</h2><div class="box">${esc(k.za)}</div>` : ''}
${q ? `<h2>Quick quiz</h2><p><b>${esc(strip(q.q))}</b></p><ol type="A">${q.options.map(o => `<li>${esc(strip(o))}</li>`).join('')}</ol><p style="font-size:14px;color:#3e5373">Answer: ${String.fromCharCode(65 + q.answer)}. ${esc(strip(q.why))}</p>` : ''}
<h2>Your training</h2><p>The full course is waiting in Gole Awareness: ${c.episodes.length} short episodes, played as a simulated incident.</p></div>
<div class="ft">Not sure about a message, a call or a visitor? Stop, check another way, and report it to the IT service desk. Reporting is never a nuisance.</div></div></body></html>`;
}

// ---------- the 60 to 90 second captioned clip ----------
export function clipScenes(c) {
  const k = kitContent(c), host = HOST.name.split(' ')[0], s = [];
  s.push({ kind: 'title', head: k.title, sub: 'Quick briefing', cap: `${host} here with your quick briefing: ${k.tagline}` });
  s.push({ kind: 'text', label: 'THE CASE', head: k.headline, cap: k.lede });
  k.signs.slice(0, 3).forEach((t, i) => s.push({ kind: 'text', label: `SPOT IT · ${i + 1}`, tone: '#ff8592', head: t, cap: t }));
  k.doNow.slice(0, 3).forEach((t, i) => s.push({ kind: 'text', label: `STOP IT · ${i + 1}`, tone: TEAL, head: t, cap: t }));
  if (k.za) s.push({ kind: 'text', label: 'IN SOUTH AFRICA', head: k.za.length > 170 ? firstSentence(k.za) : k.za, cap: k.za.length > 170 ? firstSentence(k.za) : k.za });
  s.push({ kind: 'end', head: 'Train the full course', sub: `${c.episodes.length} episodes on Gole Awareness`, cap: 'Stop, check another way, and report it. Train the full course on Gole Awareness.' });
  // timing: reading pace with a floor and ceiling, then fitted into 60 to 90 seconds
  s.forEach(x => { x.dur = Math.min(11, Math.max(4.5, strip(x.cap).split(/\s+/).length / 2.5 + 1.6)); });
  const total = s.reduce((n, x) => n + x.dur, 0), f = total < 60 ? 60 / total : total > 90 ? 90 / total : 1;
  let at = 0; s.forEach(x => { x.dur *= f; x.start = at; at += x.dur; });
  return { scenes: s, total: at };
}
function drawFrame(x, W, H, c, scenes, t, hostImg) {
  const sc = scenes.find(s => t >= s.start && t < s.start + s.dur) || scenes[scenes.length - 1], lt = t - sc.start, fade = Math.min(1, lt / .5, (sc.dur - lt) / .4);
  backdrop(x, W, H, c.accent, t);
  x.save(); x.globalAlpha = Math.max(0, fade);
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  if (sc.kind === 'title' || sc.kind === 'end') {
    if (hostImg) { x.save(); x.beginPath(); x.arc(W * .78, H * .42, 150, 0, 7); x.clip(); x.drawImage(hostImg, W * .78 - 160, H * .42 - 160, 320, 320); x.restore(); x.strokeStyle = c.accent; x.lineWidth = 6; x.beginPath(); x.arc(W * .78, H * .42, 152, 0, 7); x.stroke(); }
    wordmark(x, 90, 120, 34);
    x.fillStyle = c.accent; x.font = `800 26px ${BODY}`; x.fillText(sc.sub.toUpperCase(), 90, 250);
    x.fillStyle = INK; x.font = `700 72px ${SANS}`; textBlock(x, sc.head, 90, 340, W * .55, 80, 3);
  } else {
    x.fillStyle = sc.tone || c.accent; x.font = `800 28px ${BODY}`; x.fillText(sc.label, 90, 170);
    x.fillRect(90, 190, 80 * Math.min(1, lt / .6), 6);
    x.fillStyle = INK; x.font = `700 ${sc.head.length > 110 ? 44 : 54}px ${SANS}`; textBlock(x, sc.head, 90, 280, W - 180, sc.head.length > 110 ? 56 : 66, 5);
    wordmark(x, W - 330, 70, 24);
  }
  x.restore();
  // burned in caption band
  x.fillStyle = 'rgba(2,7,18,.82)'; x.fillRect(0, H - 120, W, 120);
  x.fillStyle = '#fff'; x.font = `500 28px ${BODY}`; x.textAlign = 'center';
  const ls = wrap(x, sc.cap, W - 200).slice(0, 2); ls.forEach((l, i) => x.fillText(l, W / 2, H - 120 + 50 + i * 36 - (ls.length - 1) * 4));
  const end = scenes.at(-1).start + scenes.at(-1).dur; x.fillStyle = c.accent; x.fillRect(0, H - 6, W * Math.min(1, t / end), 6);
}
const vtTime = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${ss}`; };
export function clipVtt(scenes) { return 'WEBVTT\n\n' + scenes.map((s, i) => `${i + 1}\n${vtTime(s.start)} --> ${vtTime(s.start + s.dur)}\n${strip(s.cap)}\n`).join('\n'); }
function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  return ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
}

// ---------- dialogs ----------
function dialog(html, cls = '') {
  const d = document.createElement('dialog'); d.className = `kit-dlg panel ${cls}`;
  d.innerHTML = `<button class="icon-btn kit-x" aria-label="Close">${ICONS.close}</button>${html}`;
  document.body.appendChild(d); d.querySelector('.kit-x').onclick = () => d.close();
  d.addEventListener('close', () => { d.dispatchEvent(new Event('cleanup')); d.remove(); });
  d.showModal(); return d;
}
export function openKit(c) {
  const d = dialog(`<span class="k">Communication kit</span><h2>${esc(c.title)}</h2><p class="dim">Ready to send or print, drawn from this course so the message matches the training. Share them on Teams, email or WhatsApp, or put the poster up at reception.</p>
    <div class="kit-grid">
      <figure class="kit-item"><canvas id="kPoster"></canvas><figcaption><b>Poster</b><span>A3 portrait, PNG</span><button class="btn small" data-dl="poster">${ICONS.download} Download</button></figcaption></figure>
      <figure class="kit-item"><canvas id="kWall"></canvas><figcaption><b>Desktop wallpaper</b><span>1920 by 1080, PNG</span><button class="btn small" data-dl="wall">${ICONS.download} Download</button></figcaption></figure>
      <figure class="kit-item"><canvas id="kComic"></canvas><figcaption><b>Comic strip</b><span>Four panels, PNG</span><button class="btn small" data-dl="comic">${ICONS.download} Download</button></figcaption></figure>
      <figure class="kit-item"><div class="kit-news"><b>${esc(new Date().toLocaleDateString('en-ZA', { month: 'long' }))} newsletter</b><span>${esc(kitContent(c).headline)}</span><i></i><i></i><i></i></div><figcaption><b>Monthly newsletter</b><span>A page to email or print</span>
        <span class="row"><button class="btn small" data-dl="news">${ICONS.download} Download</button><button class="btn small ghost" data-dl="print">Print</button></span></figcaption></figure>
    </div>`, 'kit');
  const cvs = { poster: d.querySelector('#kPoster'), wall: d.querySelector('#kWall'), comic: d.querySelector('#kComic') };
  Promise.all([drawPoster(c, cvs.poster), drawWallpaper(c, cvs.wall), drawComic(c, cvs.comic)]).catch(e => toast('Could not draw the kit: ' + e.message));
  const base = slug(c.title);
  d.querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => {
    const k = b.dataset.dl;
    if (k === 'news') return download(new Blob([newsletterHtml(c)], { type: 'text/html' }), `${base}-newsletter.html`);
    if (k === 'print') { const w = open('', '_blank'); if (!w) return toast('Allow pop-ups to print the newsletter.'); w.document.write(newsletterHtml(c)); w.document.close(); setTimeout(() => w.print(), 400); return; }
    download(await canvasBlob(cvs[k]), `${base}-${k === 'wall' ? 'wallpaper' : k}.png`);
  });
}

export function openClip(c) {
  const { scenes, total } = clipScenes(c), mime = pickMime(), W = 1280, H = 720;
  const d = dialog(`<span class="k">Short clip · about ${Math.round(total)} seconds</span><h2>${esc(c.title)}</h2>
    <p class="dim">A captioned briefing for Teams or WhatsApp. The captions are part of the picture, so it works with the sound off. It records in real time, so keep this window open while it plays.</p>
    <div class="clip-wrap"><canvas id="clipCv" width="${W}" height="${H}"></canvas><video id="clipVid" controls playsinline hidden></video></div>
    <div class="clip-bar"><div class="tbar"><i id="clipProg" style="width:0"></i></div><span id="clipMsg" class="dim"></span></div>
    <div class="clip-acts"><button class="btn primary" id="clipRec">${mime === null ? 'Preview' : 'Record the clip'} ${ICONS.play}</button>
      <button class="btn" id="clipDl" hidden>${ICONS.download} Download video</button><button class="btn" id="clipShare" hidden>Share</button>
      <button class="btn ghost" id="clipVtt">${ICONS.download} Captions file</button></div>`, 'clip');
  const cv = d.querySelector('#clipCv'), x = cv.getContext('2d'), vid = d.querySelector('#clipVid'), msg = d.querySelector('#clipMsg'), prog = d.querySelector('#clipProg');
  let host = null, timer = null, rec = null, blob = null, ext = 'webm';
  toImage(portrait(HOST), 320).then(img => { host = img; drawFrame(x, W, H, c, scenes, .6, host); });
  document.fonts?.ready.then(() => drawFrame(x, W, H, c, scenes, .6, host));
  d.querySelector('#clipVtt').onclick = () => download(new Blob([clipVtt(scenes)], { type: 'text/vtt' }), `${slug(c.title)}-captions.vtt`);
  const stopAll = () => { if (timer) clearInterval(timer); timer = null; if (rec && rec.state !== 'inactive') rec.stop(); };
  d.addEventListener('cleanup', stopAll);
  d.querySelector('#clipRec').onclick = () => {
    const btn = d.querySelector('#clipRec'); btn.disabled = true; vid.hidden = true; cv.hidden = false; blob = null;
    d.querySelector('#clipDl').hidden = d.querySelector('#clipShare').hidden = true;
    const chunks = [];
    if (mime !== null) {
      try {
        rec = new MediaRecorder(cv.captureStream(30), { mimeType: mime || undefined, videoBitsPerSecond: 4_000_000 });
        ext = /mp4/.test(rec.mimeType) ? 'mp4' : 'webm';
        rec.ondataavailable = e => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
          vid.src = URL.createObjectURL(blob); vid.hidden = false; cv.hidden = true; btn.disabled = false; btn.innerHTML = `Record again ${ICONS.replay}`;
          d.querySelector('#clipDl').hidden = false;
          const file = new File([blob], `${slug(c.title)}.${ext}`, { type: blob.type });
          if (navigator.canShare?.({ files: [file] })) d.querySelector('#clipShare').hidden = false;
          msg.textContent = `Ready: ${(blob.size / 1048576).toFixed(1)} MB ${ext.toUpperCase()}${ext === 'webm' ? '. Teams plays it as is; for WhatsApp, phones that cannot open WebM need it converted to MP4 first.' : ', which plays on Teams and WhatsApp.'}`;
        };
        rec.start(1000);
      } catch (e) { rec = null; msg.textContent = 'This browser cannot record video, so this is a preview only.'; }
    }
    const t0 = performance.now();
    timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000; drawFrame(x, W, H, c, scenes, Math.min(t, total - .01), host);
      prog.style.width = `${Math.min(100, t / total * 100)}%`; if (!blob) msg.textContent = `${rec ? 'Recording' : 'Playing'}… ${Math.max(0, Math.ceil(total - t))} seconds left`;
      if (t >= total) { clearInterval(timer); timer = null; if (rec) rec.stop(); else { btn.disabled = false; msg.textContent = 'Preview finished.'; } }
    }, 1000 / 30);
  };
  d.querySelector('#clipDl').onclick = () => blob && download(blob, `${slug(c.title)}-briefing.${ext}`);
  d.querySelector('#clipShare').onclick = async () => {
    try { await navigator.share({ files: [new File([blob], `${slug(c.title)}-briefing.${ext}`, { type: blob.type })], title: c.title, text: `${c.title}: a 60-second security briefing` }); }
    catch (e) { if (e.name !== 'AbortError') toast('Sharing did not work here. Download the video instead.'); }
  };
}
