// The African set for each course room: a painted feature wall with the course's own city skyline, an Ndebele border
// and the real South African case the course is built on; a shweshwe rug; and a framed beadwork print. Everything is
// drawn on canvas at runtime (no downloads), one texture per room, and placed only on stretches of wall the room's
// furniture has left free.
import * as THREE from 'three';
import { lookOf } from './looks.js';
import { COURSE_CITY, cityName } from './places.js';

const SA = { red: '#de3831', blue: '#002395', green: '#007a4d', gold: '#ffb612', black: '#16181c', white: '#fbfaf5' };
const NDEBELE = [SA.red, SA.gold, SA.green, SA.blue, '#e07b2a', '#6a3d9a'];
function seeded(n) { let s = n * 9301 + 49297; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }
const hash = str => [...String(str)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// One row of Ndebele house painting: thick black outlines, white ground, blocks of strong colour in stepped shapes.
function ndebeleBand(x, y0, w, h, seed) {
  const r = seeded(seed), cell = h * 1.25, n = Math.ceil(w / cell);
  x.fillStyle = SA.white; x.fillRect(0, y0, w, h);
  for (let i = 0; i < n; i++) {
    const cx = i * cell, a = NDEBELE[Math.floor(r() * NDEBELE.length)], b = NDEBELE[Math.floor(r() * NDEBELE.length)], kind = i % 4;
    x.save(); x.translate(cx, y0);
    x.fillStyle = a;
    if (kind === 0) { x.beginPath(); x.moveTo(cell * .1, h * .85); x.lineTo(cell * .5, h * .15); x.lineTo(cell * .9, h * .85); x.closePath(); x.fill(); }
    else if (kind === 1) { x.fillRect(cell * .12, h * .2, cell * .76, h * .6); x.fillStyle = b; x.fillRect(cell * .32, h * .38, cell * .36, h * .24); }
    else if (kind === 2) { x.beginPath(); x.moveTo(cell * .5, h * .12); x.lineTo(cell * .88, h * .5); x.lineTo(cell * .5, h * .88); x.lineTo(cell * .12, h * .5); x.closePath(); x.fill(); }
    else { for (let k = 0; k < 3; k++) { x.fillStyle = k % 2 ? b : a; x.fillRect(cell * (.12 + k * .12), h * (.2 + k * .12), cell * (.76 - k * .24), h * (.6 - k * .24)); } }
    x.strokeStyle = SA.black; x.lineWidth = Math.max(4, h * .07); x.strokeRect(cell * .04, h * .08, cell * .92, h * .84);
    x.restore();
  }
  x.fillStyle = SA.black; x.fillRect(0, y0, w, h * .06); x.fillRect(0, y0 + h * .94, w, h * .06);
}

// Skylines and landscapes, drawn as one dark silhouette over the sky. Stylised, not to scale.
const SKYLINE = {
  johannesburg(x, w, h, base) { towers(x, w, base, 11); tower(x, w * .62, base, h * .62, 10); ponte(x, w * .38, base, h * .34); },
  sandton(x, w, h, base) { towers(x, w, base, 21, 1.35); x.fillRect(w * .48, base - h * .55, w * .06, h * .55); },
  midrand(x, w, h, base) { towers(x, w, base, 5, .8); bridge(x, w, base - h * .12, h); },
  pretoria(x, w, h, base) { hills(x, w, base, h * .18, 3); unionBuildings(x, w * .52, base - h * .16, h); jacarandas(x, w, base); },
  capetown(x, w, h, base) { tableMountain(x, w, base, h); towers(x, w, base, 9, .45); },
  durban(x, w, h, base) { towers(x, w, base, 7, .7); arch(x, w * .55, base, h * .42); waves(x, w, base); },
  gqeberha(x, w, h, base) { towers(x, w, base, 3, .5); lighthouse(x, w * .78, base, h * .32); cranes(x, w * .2, base, h); waves(x, w, base); },
  eastlondon(x, w, h, base) { hills(x, w, base, h * .12, 5); lighthouse(x, w * .7, base, h * .3); waves(x, w, base); },
  richardsbay(x, w, h, base) { cranes(x, w * .3, base, h); cranes(x, w * .62, base, h); ship(x, w * .45, base); waves(x, w, base); },
  polokwane(x, w, h, base) { hills(x, w, base, h * .16, 9); baobab(x, w * .3, base, h * .42); baobab(x, w * .72, base, h * .3); },
  bloemfontein(x, w, h, base) { hills(x, w * .6, base, h * .14, 4); windpump(x, w * .74, base, h * .36); towers(x, w * .5, base, 4, .35); },
  pietermaritzburg(x, w, h, base) { hills(x, w, base, h * .22, 6); clocktower(x, w * .5, base, h * .4); },
  mbombela(x, w, h, base) { hills(x, w, base, h * .34, 2); hills(x, w, base, h * .2, 8); baobab(x, w * .2, base, h * .22); }
};
function towers(x, w, base, seed, scale = 1) { const r = seeded(seed); for (let i = 0; i < 14; i++) { const bw = w * (.025 + r() * .04), bx = w * (.05 + r() * .9), bh = (60 + r() * 150) * scale; x.fillRect(bx, base - bh, bw, bh); } }
function tower(x, cx, base, th) { x.fillRect(cx - 7, base - th, 14, th); x.beginPath(); x.ellipse(cx, base - th * .86, 26, 14, 0, 0, Math.PI * 2); x.fill(); x.fillRect(cx - 2, base - th - 40, 4, 40); }
function ponte(x, cx, base, th) { x.beginPath(); x.ellipse(cx, base - th / 2, 34, th / 2, 0, 0, Math.PI * 2); x.fill(); x.fillRect(cx - 34, base - th / 2, 68, th / 2); }
function hills(x, w, base, amp, seed) { const r = seeded(seed); x.beginPath(); x.moveTo(0, base); for (let i = 0; i <= 12; i++) x.lineTo(w * i / 12, base - amp * (.4 + r() * .6)); x.lineTo(w, base); x.closePath(); x.fill(); }
function tableMountain(x, w, base, h) { x.beginPath(); x.moveTo(0, base); x.lineTo(w * .12, base - h * .3); x.lineTo(w * .22, base - h * .48); x.lineTo(w * .7, base - h * .48); x.lineTo(w * .78, base - h * .36); x.lineTo(w * .86, base - h * .44); x.lineTo(w * .95, base - h * .2); x.lineTo(w, base); x.closePath(); x.fill(); }
function arch(x, cx, base, ah) { x.save(); x.lineWidth = 12; x.strokeStyle = x.fillStyle; x.beginPath(); x.moveTo(cx - ah * 1.1, base); x.quadraticCurveTo(cx, base - ah * 2.1, cx + ah * 1.1, base); x.stroke(); x.restore(); x.beginPath(); x.ellipse(cx, base, ah * .8, ah * .28, 0, Math.PI, 0); x.fill(); }
function waves(x, w, base) { x.save(); x.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 30; i++) x.fillRect(w * i / 30, base + 6 + (i % 3) * 5, w / 40, 3); x.restore(); }
function lighthouse(x, cx, base, lh) { x.beginPath(); x.moveTo(cx - 16, base); x.lineTo(cx - 9, base - lh); x.lineTo(cx + 9, base - lh); x.lineTo(cx + 16, base); x.closePath(); x.fill(); x.fillRect(cx - 14, base - lh - 18, 28, 18); x.save(); x.fillStyle = 'rgba(255,214,120,.55)'; x.beginPath(); x.moveTo(cx, base - lh - 9); x.lineTo(cx + 160, base - lh - 40); x.lineTo(cx + 160, base - lh + 20); x.closePath(); x.fill(); x.restore(); }
function cranes(x, cx, base, h) { x.fillRect(cx - 5, base - h * .5, 10, h * .5); x.fillRect(cx - 70, base - h * .5, 150, 9); x.fillRect(cx + 60, base - h * .5, 5, 60); }
function ship(x, cx, base) { x.beginPath(); x.moveTo(cx - 120, base - 30); x.lineTo(cx + 120, base - 30); x.lineTo(cx + 100, base); x.lineTo(cx - 105, base); x.closePath(); x.fill(); x.fillRect(cx + 50, base - 70, 40, 40); }
function bridge(x, w, y, h) { x.fillRect(0, y, w, 10); for (let i = 1; i < 8; i++) x.fillRect(w * i / 8 - 6, y, 12, h * .2); }
function unionBuildings(x, cx, base, h) { x.fillRect(cx - 210, base - 70, 420, 70); for (const d of [-150, 150]) { x.fillRect(cx + d - 18, base - 140, 36, 70); x.beginPath(); x.arc(cx + d, base - 140, 22, Math.PI, 0); x.fill(); } x.beginPath(); x.ellipse(cx, base - 70, 120, 34, 0, Math.PI, 0); x.fill(); }
function jacarandas(x, w, base) { x.save(); x.fillStyle = 'rgba(150,110,210,.75)'; const r = seeded(4); for (let i = 0; i < 9; i++) { const cx = w * (.05 + r() * .9); x.beginPath(); x.arc(cx, base - 50, 26 + r() * 16, 0, Math.PI * 2); x.fill(); } x.restore(); }
function baobab(x, cx, base, bh) { x.beginPath(); x.moveTo(cx - bh * .16, base); x.quadraticCurveTo(cx - bh * .2, base - bh * .5, cx - bh * .1, base - bh * .8); x.lineTo(cx + bh * .1, base - bh * .8); x.quadraticCurveTo(cx + bh * .2, base - bh * .5, cx + bh * .16, base); x.closePath(); x.fill();
  x.save(); x.lineWidth = 7; x.strokeStyle = x.fillStyle; for (const a of [-1.1, -.6, -.15, .3, .8]) { x.beginPath(); x.moveTo(cx, base - bh * .78); x.lineTo(cx + Math.sin(a) * bh * .45, base - bh * .78 - Math.cos(a) * bh * .3); x.stroke(); } x.restore(); }
function windpump(x, cx, base, wh) { x.save(); x.lineWidth = 5; x.strokeStyle = x.fillStyle; x.beginPath(); x.moveTo(cx - 26, base); x.lineTo(cx, base - wh); x.lineTo(cx + 26, base); x.stroke(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; x.beginPath(); x.moveTo(cx, base - wh); x.lineTo(cx + Math.cos(a) * 34, base - wh + Math.sin(a) * 34); x.stroke(); } x.restore(); }
function clocktower(x, cx, base, th) { x.fillRect(cx - 130, base - 60, 260, 60); x.fillRect(cx - 16, base - th, 32, th); x.beginPath(); x.moveTo(cx - 20, base - th); x.lineTo(cx, base - th - 36); x.lineTo(cx + 20, base - th); x.fill(); }

// Course motifs: one simple line drawing per subject, drawn large and faint behind the case.
const MOTIF = {
  phishing(x) { x.strokeRect(-70, -45, 140, 90); x.beginPath(); x.moveTo(-70, -45); x.lineTo(0, 10); x.lineTo(70, -45); x.stroke(); x.beginPath(); x.moveTo(40, -110); x.lineTo(40, 10); x.arc(25, 10, 15, 0, Math.PI); x.stroke(); },
  'voice-sms'(x) { x.strokeRect(-40, -80, 80, 160); x.beginPath(); x.arc(0, 62, 8, 0, 7); x.stroke(); x.beginPath(); for (const r of [40, 62]) { x.moveTo(60 + r * .6, -70); x.arc(60, -40, r, -1, .2); } x.stroke(); },
  passwords(x) { x.beginPath(); x.arc(-40, 0, 34, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-6, 0); x.lineTo(90, 0); x.lineTo(90, 26); x.moveTo(62, 0); x.lineTo(62, 20); x.stroke(); },
  ransomware(x) { x.strokeRect(-60, -10, 120, 90); x.beginPath(); x.arc(0, -10, 40, Math.PI, 0); x.stroke(); x.beginPath(); x.arc(0, 30, 10, 0, 7); x.stroke(); },
  physical(x) { for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(i * 24, 80); x.lineTo(i * 24, -70); x.lineTo(i * 24 + 6, -84); x.stroke(); } x.beginPath(); x.moveTo(-84, -40); x.lineTo(84, -40); x.moveTo(-84, 40); x.lineTo(84, 40); x.stroke(); },
  remote(x) { x.strokeRect(-80, -50, 160, 100); x.beginPath(); x.moveTo(-100, 64); x.lineTo(100, 64); x.stroke(); x.beginPath(); for (const r of [20, 40]) x.arc(0, 0, r, -2.4, -.75); x.stroke(); },
  popia(x) { x.strokeRect(-60, -80, 120, 160); for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(-40, -50 + i * 26); x.lineTo(40, -50 + i * 26); x.stroke(); } },
  mobile(x) { x.strokeRect(-40, -80, 80, 160); x.beginPath(); x.moveTo(-70, -30); x.lineTo(-120, -30); x.lineTo(-120, 10); x.lineTo(-90, 10); x.lineTo(-80, 26); x.lineTo(-80, 10); x.stroke(); },
  web(x) { x.beginPath(); x.arc(0, 0, 80, 0, 7); x.moveTo(-80, 0); x.lineTo(80, 0); x.ellipse(0, 0, 34, 80, 0, 0, 7); x.stroke(); },
  cloud(x) { x.beginPath(); x.arc(-40, 10, 40, Math.PI * .5, Math.PI * 1.5); x.arc(0, -20, 50, Math.PI, 0); x.arc(50, 10, 40, -Math.PI * .5, Math.PI * .5); x.closePath(); x.stroke(); },
  ai(x) { x.beginPath(); x.arc(0, -10, 70, 0, 7); x.stroke(); x.beginPath(); x.arc(-24, -20, 10, 0, 7); x.arc(24, -20, 10, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-30, 24); x.lineTo(30, 24); x.stroke(); },
  'social-insider'(x) { x.beginPath(); x.arc(-30, -30, 26, 0, 7); x.stroke(); x.beginPath(); x.arc(40, -10, 20, 0, 7); x.stroke(); x.strokeRect(-70, 10, 80, 60); },
  leaders(x) { x.strokeRect(-80, -30, 160, 100); x.strokeRect(-30, -60, 60, 30); },
  finance(x) { x.beginPath(); x.arc(0, 0, 80, 0, 7); x.stroke(); x.font = '900 110px Sora, Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('R', 0, 6); },
  engineering(x) { x.font = '900 120px "JetBrains Mono", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('{ }', 0, 0); },
  sales(x) { x.beginPath(); x.moveTo(-100, 20); x.lineTo(-40, -20); x.lineTo(0, 10); x.lineTo(40, -20); x.lineTo(100, 20); x.stroke(); x.strokeRect(-60, 20, 120, 40); },
  marketing(x) { x.beginPath(); x.moveTo(-80, -20); x.lineTo(40, -70); x.lineTo(40, 70); x.lineTo(-80, 20); x.closePath(); x.stroke(); x.strokeRect(-100, -20, 20, 40); },
  incident(x) { x.beginPath(); x.moveTo(0, -90); x.lineTo(90, 70); x.lineTo(-90, 70); x.closePath(); x.stroke(); x.fillRect(-6, -30, 12, 60); x.fillRect(-6, 44, 12, 12); }
};

const SKIES = [['#f3a55c', '#ffe0a8'], ['#4f8fd6', '#cfe5ff'], ['#e46b4f', '#ffc98a'], ['#2f5fa8', '#9fd0ef']];
function wrap(x, text, maxW) { const out = []; let l = ''; for (const w of String(text).split(/\s+/)) { const t = l ? `${l} ${w}` : w; if (x.measureText(t).width > maxW && l) { out.push(l); l = w; } else l = t; } if (l) out.push(l); return out; }

const cache = new Map();
export function muralTexture(course, caseSeg) {
  const key = `${course.id}:${caseSeg?.headline || ''}`; if (cache.has(key)) return cache.get(key);
  const W = 1600, H = 640, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const city = COURSE_CITY[course.id] || 'johannesburg', band = 58, sky = SKIES[hash(course.id) % SKIES.length];
  const g = x.createLinearGradient(0, band, 0, H - band); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, band, W, H - band * 2);
  // sun
  x.fillStyle = 'rgba(255,240,200,.85)'; x.beginPath(); x.arc(W * .16, H * .36, 54, 0, Math.PI * 2); x.fill();
  const base = H - band - 22;
  x.fillStyle = '#1d2238'; (SKYLINE[city] || SKYLINE.johannesburg)(x, W, H - band * 2, base);
  x.fillStyle = '#141826'; x.fillRect(0, base, W, H - band - base);
  ndebeleBand(x, 0, W, band, hash(course.id)); ndebeleBand(x, H - band, W, band, hash(course.id) + 3);
  // the case panel
  const px = W * .5, py = band + 34, pw = W * .46, ph = H - band * 2 - 68;
  x.fillStyle = 'rgba(10,16,32,.86)'; x.fillRect(px, py, pw, ph);
  x.fillStyle = course.accent || '#03d9cc'; x.fillRect(px, py, 10, ph);
  x.save(); x.translate(px + pw - 120, py + ph - 110); x.globalAlpha = .14; x.strokeStyle = '#ffffff'; x.fillStyle = '#ffffff'; x.lineWidth = 10; x.lineCap = 'round'; (MOTIF[course.id] || MOTIF.incident)(x); x.restore();
  x.fillStyle = SA.gold; x.fillRect(px + 34, py + 30, 236, 40); x.fillStyle = '#04232a'; x.font = '800 22px Inter, sans-serif'; x.textBaseline = 'middle'; x.fillText('REAL SOUTH AFRICAN CASE', px + 44, py + 51);
  x.textBaseline = 'alphabetic';
  if (caseSeg) {
    x.fillStyle = '#ffffff'; x.font = '800 40px Sora, Inter, sans-serif';
    const lines = wrap(x, caseSeg.headline, pw - 70).slice(0, 4); lines.forEach((l, i) => x.fillText(l, px + 34, py + 122 + i * 48));
    x.fillStyle = '#b8c6e0'; x.font = '600 24px Inter, sans-serif'; x.fillText(`${caseSeg.outlet} · ${caseSeg.date}`, px + 34, py + 122 + lines.length * 48 + 22);
  }
  // the course title over the skyline, and where it is
  x.fillStyle = 'rgba(255,255,255,.95)'; x.font = '800 30px Sora, Inter, sans-serif'; x.fillText(course.title.length > 34 ? course.title.slice(0, 33) + '…' : course.title, 40, band + 64);
  x.font = '600 22px Inter, sans-serif'; x.fillStyle = 'rgba(255,255,255,.8)'; x.fillText(cityName(course.id), 40, band + 96);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cache.set(key, t); return t;
}

// Shweshwe: indigo cloth with tiny white printed motifs, edged with a border in the course colour.
function rugTexture(accent, seed) {
  const W = 1024, H = 640, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const grounds = ['#1d3566', '#6b3a1f', '#7a1f2b'], ground = grounds[seed % grounds.length];
  x.fillStyle = ground; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.85)';
  for (let row = 0; row < 20; row++) for (let col = 0; col < 32; col++) {
    const cx = col * 32 + (row % 2) * 16 + 16, cy = row * 32 + 16, k = (row + col + seed) % 3;
    if (k === 0) { x.beginPath(); x.arc(cx, cy, 4, 0, Math.PI * 2); x.fill(); }
    else if (k === 1) { x.beginPath(); x.moveTo(cx, cy - 6); x.lineTo(cx + 6, cy); x.lineTo(cx, cy + 6); x.lineTo(cx - 6, cy); x.closePath(); x.fill(); }
    else { x.fillRect(cx - 1, cy - 7, 2, 14); x.fillRect(cx - 7, cy - 1, 14, 2); }
  }
  x.strokeStyle = accent; x.lineWidth = 26; x.strokeRect(13, 13, W - 26, H - 26);
  x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 4; x.strokeRect(36, 36, W - 72, H - 72);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Beadwork print: concentric diamonds in Zulu bead colours, framed.
function beadTexture(seed) {
  const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d'), r = seeded(seed);
  x.fillStyle = '#f4efe4'; x.fillRect(0, 0, S, S);
  const cols = [SA.red, SA.black, SA.gold, SA.green, SA.blue, '#ffffff', '#e07b2a'];
  for (let i = 9; i > 0; i--) { x.fillStyle = cols[Math.floor(r() * cols.length)]; const d = i * 26; x.beginPath(); x.moveTo(S / 2, S / 2 - d); x.lineTo(S / 2 + d, S / 2); x.lineTo(S / 2, S / 2 + d); x.lineTo(S / 2 - d, S / 2); x.closePath(); x.fill(); }
  x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < S; i += 8) for (let j = 0; j < S; j += 8) x.fillRect(i, j, 1, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function plane(w, h, map, mat = 'standard') {
  const m = mat === 'basic' ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, roughness: .85, metalness: 0 });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

// Adds the set to a built room. ctx is room.js's build context (g, W, D, H, course, space, glassSide).
export function africanWall(ctx) {
  const { g, W, D, H, course, space } = ctx, out = [];
  const caseSeg = course.episodes?.[0]?.segments?.find(s => s.t === 'case');
  const sides = ['left', 'right'].filter(s => s !== ctx.glassSide);
  // 1. the feature wall: the widest free stretch of side wall, painted between 1.05 m and the ceiling line
  const top = Math.min(H - .25, 2.55), bottom = 1.05, mh = top - bottom;
  let placed = null;
  // the left wall faces the camera, so it wins whenever it has room; the right wall is the fallback
  outer: for (const side of sides) for (const w of [3.2, 2.8, 2.4, 2.0, 1.7, 1.5]) {
    for (let z = D / 2 - w / 2 - .6; z >= -D / 2 + w / 2 + .25; z -= .05) {
      if (space.wallFree(side, z - w / 2, z + w / 2)) { placed = { side, z, w }; break outer; }
    }
  }
  if (placed) {
    const { side, z, w } = placed, sx = side === 'left' ? -1 : 1, mw = Math.min(w, mh * 2.5);
    const m = plane(mw, mw / 2.5, muralTexture(course, caseSeg), 'basic');
    m.position.set(sx * (W / 2 - .012), bottom + mw / 5, z); m.rotation.y = -sx * Math.PI / 2; m.name = 'african-mural';
    m.material.color = new THREE.Color(.92, .92, .92); g.add(m); out.push(m);
    space.wallUse(side, z - w / 2, z + w / 2);
  }
  ctx.muralSide = placed?.side || null;
  return out;
}
export function africanSet(ctx) {
  const { g, W, D, H, course, space } = ctx, out = [];
  const sides = ['left', 'right'].filter(s => s !== ctx.glassSide), placed = ctx.muralSide ? { side: ctx.muralSide } : null;
  const look = lookOf(course.id);
  // 2. an Ndebele frieze painted round the top of the walls, in the rooms where it fits (reception, boardroom, kitchen)
  if (look.frieze) try {
    const fh = .26, y = H - .2, seed = hash(course.id);
    const strip = (len, key) => { const c = document.createElement('canvas'), n = Math.max(1, Math.round(len / fh / 1.25)); c.width = 128 * n; c.height = 102; ndebeleBand(c.getContext('2d'), 0, c.width, 102, seed + key);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return plane(len, fh, t); };
    // the back strip sits just behind the course sign (+.012), so the sign stays readable
    const back = strip(W, 0); back.position.set(0, y, -D / 2 + .006); back.name = 'ndebele-frieze'; g.add(back); out.push(back);
    for (const sx of [-1, 1]) { const f = strip(D, sx > 0 ? 1 : 2); f.position.set(sx * (W / 2 - .015), y, 0); f.rotation.y = -sx * Math.PI / 2; f.name = 'ndebele-frieze'; g.add(f); out.push(f); }
  } catch (e) { console.warn('frieze skipped', e.message); }
  if (look.rug) {
  // 3. the shweshwe rug in the open middle of the room
  const rw = Math.min(3.4, W * .42), rd = rw * .62;
  const rug = plane(rw, rd, rugTexture(course.accent || '#03d9cc', hash(course.id)));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, .008, Math.min(D / 2 - rd / 2 - .6, D * .12)); rug.receiveShadow = true; rug.name = 'shweshwe-rug';
  g.add(rug); out.push(rug);
  }
  // 4. a framed beadwork print on the other side wall, where it is free
  for (const side of sides.slice().reverse()) {
    if (placed && side === placed.side && sides.length > 1) continue;
    const sx = side === 'left' ? -1 : 1;
    for (const z of [-D / 2 + 1.0, 0, D / 2 - 1.6, -.8, .8]) {
      if (!space.wallFree(side, z - .4, z + .4)) continue;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(.04, .82, .82), new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: .7 }));
      frame.position.set(sx * (W / 2 - .03), 1.7, z); g.add(frame);
      const art = plane(.72, .72, beadTexture(hash(course.id) + 11));
      art.position.set(sx * (W / 2 - .052), 1.7, z); art.rotation.y = -sx * Math.PI / 2; art.name = 'beadwork-print'; g.add(art);
      space.wallUse(side, z - .4, z + .4); out.push(art); break;
    }
    break;
  }
  return out;
}
