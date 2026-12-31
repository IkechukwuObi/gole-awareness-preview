// The hub: the Gole Awareness training floor, an operations room of simulated incidents. A holographic map of South Africa sits on the
// ops table; every course is a live incident pin in a South African city. Picking a pin replays that incident
// as a holographic reconstruction (the course scene).
import * as THREE from 'three';
import { prop, character, play } from './assets.js';
import { textTexture } from './props.js';
import { CITY, COURSE_CITY, SA, LESOTHO, PROVINCES } from './places.js';
export { cityName } from './places.js';

const MAP_W = 5.2; // metres across the table
const LON0 = 16.3, LON1 = 33.0, LAT0 = -22.0, LAT1 = -35.0;
const sx = MAP_W / (LON1 - LON0);
const toXZ = ([lon, lat]) => new THREE.Vector2((lon - (LON0 + LON1) / 2) * sx, (lat - (LAT0 + LAT1) / 2) * -sx * 1.12);

function tint(o, color) { o.traverse(m => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.color.set(color); m.material.roughness = .5; m.material.metalness = .3; } }); }

// ---- live screens: canvases redrawn a few times a second, so the wall and the desks feel like a working SOC ----
const SANS = 'Sora, Arial, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
function liveScreen(w, h, pxW, pxH, draw) {
  const c = document.createElement('canvas'); c.width = pxW; c.height = pxH;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  const s = { mesh, tex, ctx: c.getContext('2d'), w: pxW, h: pxH, last: -1, draw };
  return s;
}
function panel(x, w, h, title, accent = '#03d9cc') {
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#071a33'); g.addColorStop(1, '#030b1a');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(60,140,220,.10)'; x.lineWidth = 1;
  for (let i = 0; i < w; i += 24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
  for (let i = 0; i < h; i += 24) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
  if (title) { x.fillStyle = accent; x.fillRect(0, 0, 6, 34); x.fillStyle = '#cfe6ff'; x.font = `700 20px ${SANS}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(title, 16, 18); }
}
export const SEVCOL = { 1: '#ff4a5c', 2: '#ff8a4a', 3: '#f5b942', 4: '#03d9cc' };
const SEVNAME = { 1: 'CRIT', 2: 'HIGH', 3: 'MED', 4: 'LOW' };
const rnd = (a => () => (a = (a * 16807) % 2147483647) / 2147483647)(42);
const HOSTS = ['jhb-vpn-02', 'cpt-mail-01', 'mid-ad-dc1', 'dbn-fw-03', 'pta-web-04', 'jhb-pam-01', 'plk-edge-02', 'gq-erp-01'];
const EVENTS = ['AUTH FAIL', 'MFA DENY', 'GEO-ANOMALY', 'PHISH URL BLOCK', 'MACRO EXEC', 'SMB SCAN', 'DNS TUNNEL?', 'IMPOSSIBLE TRAVEL', 'PRIV ESC', 'NEW INBOX RULE'];
const sast = () => new Date().toLocaleTimeString('en-ZA', { hour12: false, timeZone: 'Africa/Johannesburg' });

function drawMap(s, t, courses) {
  const x = s.ctx, W = s.w, H = s.h;
  panel(x, W, H, 'THREAT MAP · SOUTH AFRICA · LIVE');
  x.textAlign = 'right'; x.fillStyle = '#7fb4e6'; x.font = `600 18px ${MONO}`; x.fillText(`${sast()} SAST`, W - 18, 18);
  const pad = 60, mw = W * .62, mh = H - 120, ox = pad, oy = 60;
  const P = ([lon, lat]) => [ox + (lon - 16) / 17.2 * mw, oy + (-lat - 22) / 13 * mh];
  x.beginPath(); SA.forEach((p, i) => { const [a, b] = P(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath();
  const lg = x.createLinearGradient(0, oy, 0, oy + mh); lg.addColorStop(0, 'rgba(10,140,170,.35)'); lg.addColorStop(1, 'rgba(10,80,140,.25)');
  x.fillStyle = lg; x.fill(); x.strokeStyle = '#03d9cc'; x.lineWidth = 2.5; x.shadowColor = '#03d9cc'; x.shadowBlur = 12; x.stroke(); x.shadowBlur = 0;
  x.beginPath(); LESOTHO.forEach((p, i) => { const [a, b] = P(p); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.strokeStyle = '#1e6fd9'; x.lineWidth = 1.5; x.stroke();
  // attack arcs from outside the country onto the incident cities
  const origins = [[W * .02, H * .2], [W * .6, H * .12], [W * .02, H * .9], [W * .62, H * .95]];
  // only the critical and high incidents get a travelling arc, slowly, so the wall reads as calm and deliberate
  courses.forEach((c, i) => {
    const city = CITY[COURSE_CITY[c.id]]; if (!city) return;
    const [cx, cy] = P([city.lon ?? city[0], city.lat ?? city[1]]);
    const lvl = c.severity?.level || 3;
    if (lvl > 2) { const pu = (t * .35 + i * .21) % 1; x.strokeStyle = SEVCOL[lvl]; x.globalAlpha = .7 * (1 - pu); x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, 4 + pu * 16, 0, 7); x.stroke(); x.globalAlpha = 1; x.fillStyle = SEVCOL[lvl]; x.beginPath(); x.arc(cx, cy, 4.5, 0, 7); x.fill(); return; }
    const k = ((t * .16 + i * .137) % 1), o = origins[i % 4];
    const mx = (o[0] + cx) / 2, my = Math.min(o[1], cy) - 90;
    x.strokeStyle = SEVCOL[c.severity?.level || 3]; x.globalAlpha = .3 + .35 * (1 - k); x.lineWidth = 2;
    x.beginPath(); x.moveTo(o[0], o[1]); x.quadraticCurveTo(mx, my, cx, cy); x.stroke(); x.globalAlpha = 1;
    const q = 1 - k, hx = q * q * o[0] + 2 * q * k * mx + k * k * cx, hy = q * q * o[1] + 2 * q * k * my + k * k * cy;
    for (let j = 6; j >= 0; j--) { const kk = Math.max(0, k - j * .012), qq = 1 - kk, tx = qq * qq * o[0] + 2 * qq * kk * mx + kk * kk * cx, ty = qq * qq * o[1] + 2 * qq * kk * my + kk * kk * cy; x.globalAlpha = 1 - j / 7; x.fillStyle = j ? '#ff8a4a' : '#fff1d6'; x.beginPath(); x.arc(tx, ty, j ? 3.2 - j * .3 : 4.5, 0, 7); x.fill(); }
    x.globalAlpha = 1; void hx; void hy;
    const pulse = (t * .5 + i * .3) % 1;
    x.strokeStyle = SEVCOL[c.severity?.level || 3]; x.globalAlpha = 1 - pulse; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 5 + pulse * 22, 0, 7); x.stroke(); x.globalAlpha = 1;
    x.fillStyle = SEVCOL[c.severity?.level || 3]; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.fill();
  });
  // incident feed on the right
  const fx = ox + mw + 40; x.textAlign = 'left';
  x.fillStyle = '#cfe6ff'; x.font = `700 20px ${SANS}`; x.fillText('ACTIVE INCIDENTS', fx, 72);
  const list = [...courses].sort((a, b) => (a.severity?.level || 3) - (b.severity?.level || 3)), rows = list.slice(0, 11), off = list.length > 11 ? Math.floor(t / 3) % (list.length - 10) : 0;
  for (let r = 0; r < rows.length; r++) {
    const c = list[r + off], lvl = c.severity?.level || 3, y = 108 + r * 38;
    x.fillStyle = SEVCOL[lvl]; x.fillRect(fx, y - 12, 8, 24);
    x.fillStyle = SEVCOL[lvl]; x.font = `800 13px ${MONO}`; x.fillText(`SEV${lvl}`, fx + 16, y);
    x.fillStyle = '#9fc3e8'; x.font = `600 14px ${MONO}`; x.fillText(`INC-${4821 + courses.indexOf(c) * 37}`, fx + 62, y);
    x.fillStyle = '#e8f2ff'; x.font = `600 16px ${SANS}`; x.fillText((c.title || c.id).slice(0, 26), fx + 152, y);
  }
}
function drawChart(s, t) {
  const x = s.ctx, W = s.w, H = s.h; panel(x, W, H, 'EVENTS PER SECOND · SIEM');
  const n = 80; x.beginPath();
  for (let i = 0; i <= n; i++) { const v = .5 + .22 * Math.sin((i + t * 6) * .21) + .12 * Math.sin((i + t * 6) * .67) + .08 * Math.sin((i + t * 6) * 1.9); const px = 20 + i / n * (W - 40), py = H - 30 - v * (H - 110); i ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.strokeStyle = '#03d9cc'; x.lineWidth = 3; x.shadowColor = '#03d9cc'; x.shadowBlur = 10; x.stroke(); x.shadowBlur = 0;
  x.lineTo(W - 20, H - 30); x.lineTo(20, H - 30); x.closePath(); x.fillStyle = 'rgba(3,217,204,.10)'; x.fill();
  x.fillStyle = '#fff'; x.font = `700 44px ${SANS}`; x.textAlign = 'right'; x.fillText((12400 + Math.round(Math.sin(t) * 900)).toLocaleString('en-ZA'), W - 22, 70);
}
function drawBars(s, t) {
  const x = s.ctx, W = s.w, H = s.h; panel(x, W, H, 'ALERT QUEUE BY SEVERITY', '#f5b942');
  const labels = ['CRIT', 'HIGH', 'MED', 'LOW', 'INFO'], cols = ['#ff4a5c', '#ff8a4a', '#f5b942', '#03d9cc', '#1e6fd9'];
  labels.forEach((l, i) => {
    const v = .25 + .6 * Math.abs(Math.sin(t * .3 + i * 1.3)) * (1 - i * .08), y = 70 + i * ((H - 90) / 5), bw = (W - 200) * v;
    x.fillStyle = '#9fc3e8'; x.font = `600 18px ${MONO}`; x.textAlign = 'left'; x.fillText(l, 20, y + 14);
    x.fillStyle = cols[i]; x.fillRect(100, y, bw, 26); x.fillStyle = '#fff'; x.fillText(String(Math.round(v * 60)), 110 + bw, y + 14);
  });
}
function drawLog(s, t) {
  const x = s.ctx, W = s.w, H = s.h; panel(x, W, H, 'CORRELATED EVENTS', '#ff4a5c');
  // a new event every 1.4 s: it slides in at the top and flashes, the rest move down a row
  const step = t / 1.4, n = Math.floor(step), f = step - n, slide = Math.min(1, f / .25), rowH = (H - 70) / 9;
  x.font = `500 16px ${MONO}`; x.textAlign = 'left'; x.textBaseline = 'middle';
  for (let r = 0; r < 9; r++) {
    const k = n - r + 1000, h = HOSTS[(k * 7) % HOSTS.length], e = EVENTS[(k * 3) % EVENTS.length], sev = k % 7 === 0 ? 1 : k % 3 === 0 ? 2 : 3;
    const d = new Date(Date.now() - (r + f) * 1400).toLocaleTimeString('en-ZA', { hour12: false, timeZone: 'Africa/Johannesburg' });
    const y = 62 + (r - 1 + slide) * rowH;
    if (r === 0) { x.globalAlpha = slide; const fl = Math.max(0, 1 - f * 1.4); x.fillStyle = `rgba(255,74,92,${.18 + fl * .35})`; x.fillRect(10, y - rowH / 2 + 2, W - 20, rowH - 4); }
    x.fillStyle = SEVCOL[sev]; x.fillRect(12, y - 9, 5, 18);
    x.fillStyle = r === 0 ? '#ffffff' : `rgba(170,205,240,${1 - r * .09})`;
    x.fillText(`${d}  ${e.padEnd(18)} ${h}  10.${(k * 13) % 250}.${(k * 7) % 250}.${(k * 29) % 250}`, 26, y);
    x.globalAlpha = 1;
  }
}
function drawTicker(s, t, courses) {
  const x = s.ctx, W = s.w, H = s.h;
  x.fillStyle = '#04070d'; x.fillRect(0, 0, W, H);
  if (!s.items) {
    const list = [...courses].sort((a, b) => (a.severity?.level || 3) - (b.severity?.level || 3));
    s.items = list.map((c, i) => ({ lvl: c.severity?.level || 3, text: `INC-${4821 + courses.indexOf(c) * 37}  ${(c.title || c.id).toUpperCase()}  ·  ${EVENTS[i % EVENTS.length]}  ·  ${HOSTS[i % HOSTS.length]}` }));
    x.font = `700 22px ${MONO}`; s.widths = s.items.map(it => x.measureText(it.text).width + 150); s.total = s.widths.reduce((a, b) => a + b, 0);
  }
  x.font = `700 22px ${MONO}`; x.textBaseline = 'middle'; x.textAlign = 'left';
  let px = -((t * 120) % s.total);
  for (let pass = 0; pass < 3 && px < W; pass++) s.items.forEach((it, i) => {
    if (px < W && px + s.widths[i] > 0) {
      x.fillStyle = SEVCOL[it.lvl]; x.fillRect(px + 20, 9, 74, 20);
      x.fillStyle = '#04070d'; x.font = `800 15px ${MONO}`; x.fillText(SEVNAME[it.lvl], px + 28, H / 2 + 1);
      x.fillStyle = it.lvl <= 2 ? '#ffd9dc' : '#cfe6ff'; x.font = `700 22px ${MONO}`; x.fillText(it.text, px + 108, H / 2 + 1);
    }
    px += s.widths[i];
  });
  const gl = x.createLinearGradient(0, 0, 160, 0); gl.addColorStop(0, '#04070d'); gl.addColorStop(1, 'rgba(4,7,13,0)'); x.fillStyle = gl; x.fillRect(0, 0, 160, H);
  const gr = x.createLinearGradient(W - 160, 0, W, 0); gr.addColorStop(0, 'rgba(4,7,13,0)'); gr.addColorStop(1, '#04070d'); x.fillStyle = gr; x.fillRect(W - 160, 0, 160, H);
}
function drawNodes(s, t) {
  const x = s.ctx, W = s.w, H = s.h; panel(x, W, H, 'NETWORK TOPOLOGY · EDGE');
  const pts = []; for (let i = 0; i < 26; i++) pts.push([60 + ((i * 97) % (W - 120)) + Math.sin(t * .5 + i) * 8, 70 + ((i * 53) % (H - 110)) + Math.cos(t * .4 + i) * 8]);
  x.lineWidth = 1;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); if (d < 150) { x.strokeStyle = `rgba(60,170,255,${.5 - d / 330})`; x.beginPath(); x.moveTo(...pts[i]); x.lineTo(...pts[j]); x.stroke(); } }
  pts.forEach((p, i) => { x.fillStyle = i === Math.floor(t) % 26 ? '#ff4a5c' : '#03d9cc'; x.beginPath(); x.arc(p[0], p[1], i % 5 ? 4 : 7, 0, 7); x.fill(); });
}
function drawBrand(s, t) {
  const x = s.ctx, W = s.w, H = s.h; panel(x, W, H, '');
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#ffffff'; x.font = `800 120px ${SANS}`; x.shadowColor = '#03d9cc'; x.shadowBlur = 24; x.fillText('SOC', W / 2, H * .42); x.shadowBlur = 0;
  x.fillStyle = '#03d9cc'; x.font = `600 22px ${SANS}`; x.fillText('GOLE AWARENESS · TRAINING FLOOR', W / 2, H * .72);
  x.fillStyle = Math.sin(t * 1.1) > 0 ? '#34d399' : '#2a9a72'; x.font = `600 18px ${MONO}`; x.fillText('● SIMULATED INCIDENTS · SOUTH AFRICA', W / 2, H * .86);
}
function drawMini(kind) {
  return (s, t) => {
    const x = s.ctx, W = s.w, H = s.h;
    x.fillStyle = '#04101f'; x.fillRect(0, 0, W, H);
    if (kind === 0) { x.strokeStyle = '#03d9cc'; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < 40; i++) { const px = i / 39 * W, py = H * .55 - Math.sin(i * .5 + t * 3) * H * .2 - Math.sin(i * 1.7) * 8; i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); x.fillStyle = '#1e6fd9'; for (let i = 0; i < 8; i++) x.fillRect(8 + i * 30, H - 10 - (20 + 20 * Math.abs(Math.sin(t + i))), 18, 20 + 20 * Math.abs(Math.sin(t + i))); }
    else if (kind === 1) { x.font = `500 11px ${MONO}`; for (let r = 0; r < 10; r++) { x.fillStyle = r % 4 === 0 ? '#ff6b6b' : '#8fc1ef'; x.fillText(`${EVENTS[(r + Math.floor(t)) % EVENTS.length]} ${HOSTS[(r * 3 + Math.floor(t)) % HOSTS.length]}`, 6, 14 + r * 13); } }
    else if (kind === 2) { x.fillStyle = '#0c2a4a'; x.fillRect(10, 10, W - 20, H - 20); x.strokeStyle = '#03d9cc'; x.beginPath(); x.arc(W * .3, H * .5, 40, -1.57, -1.57 + 6.28 * ((t * .2) % 1)); x.lineWidth = 10; x.stroke(); x.fillStyle = '#f5b942'; x.fillRect(W * .55, 30, (W * .35) * Math.abs(Math.sin(t * .7)), 16); x.fillStyle = '#ff4a5c'; x.fillRect(W * .55, 60, (W * .35) * Math.abs(Math.sin(t * .5 + 1)), 16); x.fillStyle = '#03d9cc'; x.fillRect(W * .55, 90, (W * .35) * Math.abs(Math.sin(t * .9 + 2)), 16); }
    else { x.strokeStyle = 'rgba(3,217,204,.5)'; x.lineWidth = 1; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(W / 2, H / 2, 8 + i * 9, 0, 7); x.stroke(); } x.fillStyle = '#ff4a5c'; const a = t * 1.5; x.beginPath(); x.moveTo(W / 2, H / 2); x.arc(W / 2, H / 2, 110, a, a + .5); x.closePath(); x.globalAlpha = .4; x.fill(); x.globalAlpha = 1; }
  };
}

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .6, metalness: .2, ...o });
function deskUnit(miniScreens, nMon = 3, len = 2.6) {
  const g = new THREE.Group(), top = M('#6f7782', { roughness: .5 }), leg = M('#2a2f38', { metalness: .6 });
  const t = new THREE.Mesh(new THREE.BoxGeometry(len, .04, .85), top); t.position.y = .74; t.castShadow = t.receiveShadow = true; g.add(t);
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.05, .72, .75), leg); l.position.set(sx * (len / 2 - .05), .36, 0); g.add(l); }
  const modesty = new THREE.Mesh(new THREE.BoxGeometry(len - .1, .45, .02), M('#3a404b')); modesty.position.set(0, .5, -.38); g.add(modesty);
  const frame = M('#111418', { roughness: .4, metalness: .5 });
  for (let i = 0; i < nMon; i++) {
    const a = (i - (nMon - 1) / 2), mon = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(.66, .4, .03), frame); body.castShadow = true; mon.add(body);
    const scr = miniScreens[(i + nMon) % miniScreens.length];
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.62, .36), scr.mesh.material); face.position.z = .017; mon.add(face);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(.04, .2, .04), frame); stem.position.set(0, -.27, -.03); mon.add(stem);
    mon.position.set(a * .68, 1.12, -.22); mon.rotation.y = -a * .28; mon.position.z += Math.abs(a) * .08;
    g.add(mon);
  }
  const kb = new THREE.Mesh(new THREE.BoxGeometry(.44, .02, .15), M('#1b1e24')); kb.position.set(0, .77, .12); g.add(kb);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(.06, .02, .1), M('#1b1e24')); mouse.position.set(.34, .77, .14); g.add(mouse);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.04, .035, .1, 12), M('#c9a27a')); cup.position.set(-.6, .81, .1); g.add(cup);
  return g;
}
function chair() {
  const g = new THREE.Group(), m = M('#15181d', { roughness: .8 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.5, .08, .48), m); seat.position.y = .46; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.46, .6, .06), m); back.position.set(0, .82, .24); g.add(back);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .4, 8), M('#555', { metalness: .8 })); post.position.y = .23; g.add(post);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, leg = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, .3), M('#333', { metalness: .7 })); leg.position.set(Math.sin(a) * .14, .04, Math.cos(a) * .14); leg.rotation.y = a; g.add(leg); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// An analyst: an empty wrapper that becomes a realistic Rocketbox person when the hub opens (upgradeAll in world.js).
function analyst(model, seed, skin, pose) {
  const group = new THREE.Group();
  const ch = { group, mixer: new THREE.AnimationMixer(group), acts: {}, personSeed: [model, seed, skin] };
  ch.onUpgrade = c => {
    const a = c.acts[pose]; if (!a) return;
    c.mixer.stopAllAction(); a.reset().play(); c.current = a; c.mixer.update(rnd() * 4);
  };
  return ch;
}
const SKIN = { dark: '#3a2315', brown: '#7a4a2a', light: '#e2bc9c' };

export function buildHub(courses) {
  const g = new THREE.Group(); g.name = 'hub';
  const teal = new THREE.Color('#03d9cc');
  // a real control room: dark floor, dark walls, ceiling with light strips
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), M('#1a1d22', { roughness: .85 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const wallM = M('#1c222b', { roughness: .9 });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(30, 7), wallM); back.position.set(0, 3.5, -11.5); g.add(back);
  for (const sx of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(26, 7), wallM); w.position.set(sx * 13, 3.5, 1.5); w.rotation.y = -sx * Math.PI / 2; g.add(w); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), new THREE.MeshBasicMaterial({ color: '#07090c' })); ceil.position.set(0, 6.6, 1.5); ceil.rotation.x = Math.PI / 2; g.add(ceil);
  const stripM = new THREE.MeshBasicMaterial({ color: '#cfe2ff', toneMapped: false });
  // (the ceiling light strips were dropped: from the landing camera they streaked across the menu and the video wall)
  void stripM;
  // cable trays in the floor, as in a raised-floor ops room
  for (const sx of [-1, 1]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(.4, .01, 20), M('#0b0d10')); tr.position.set(sx * 4.2, .006, 1); g.add(tr);
    // a lit guide line along each tray, as in a raised-floor ops room at night
    const ln = new THREE.Mesh(new THREE.BoxGeometry(.05, .012, 20), new THREE.MeshBasicMaterial({ color: '#0e8f96', toneMapped: false })); ln.position.set(sx * 4.2, .012, 1); g.add(ln); }

  // the video wall: one big live threat map flanked by dashboards
  const live = [];
  const bezel = M('#050607', { roughness: .3, metalness: .6 });
  // each wall screen has light running round its frame, so the eye is drawn to what the screens show
  const comets = [], cometM = new THREE.MeshBasicMaterial({ color: '#03d9cc', toneMapped: false, transparent: true, opacity: .9, depthWrite: false });
  const edgeM = new THREE.MeshBasicMaterial({ color: '#0d4f6e', toneMapped: false });
  const wallScreen = (s, w, h, x, y) => {
    const f = new THREE.Mesh(new THREE.BoxGeometry(w + .12, h + .12, .08), bezel); f.position.set(x, y, -11.42); g.add(f); s.mesh.position.set(x, y, -11.37); g.add(s.mesh); live.push(s);
    for (const [ew, eh, ex, ey] of [[w + .14, .018, 0, h / 2 + .07], [w + .14, .018, 0, -h / 2 - .07], [.018, h + .14, -w / 2 - .07, 0], [.018, h + .14, w / 2 + .07, 0]]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(ew, eh), edgeM); e.position.set(x + ex, y + ey, -11.365); g.add(e); }
    for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.5, .05), cometM); m.position.z = -11.36; g.add(m); comets.push({ m, w: w + .14, h: h + .14, x, y, ph: k * .5 + x * .01, sp: .06 + (w > 5 ? 0 : .03) }); }
  };
  const perim = (c, u) => {  // a point and direction along the frame: top left to right, right side down, bottom back, left side up
    const P = 2 * (c.w + c.h), d = ((u % 1) + 1) % 1 * P;
    if (d < c.w) return [c.x - c.w / 2 + d, c.y + c.h / 2, 0];
    if (d < c.w + c.h) return [c.x + c.w / 2, c.y + c.h / 2 - (d - c.w), Math.PI / 2];
    if (d < 2 * c.w + c.h) return [c.x + c.w / 2 - (d - c.w - c.h), c.y - c.h / 2, 0];
    return [c.x - c.w / 2, c.y - c.h / 2 + (d - 2 * c.w - c.h), Math.PI / 2];
  };
  wallScreen(liveScreen(8.4, 4.0, 1600, 760, (s, t) => drawMap(s, t, courses)), 8.4, 4.0, 0, 3.5);
  wallScreen(liveScreen(3.6, 1.9, 720, 380, drawNodes), 3.6, 1.9, -6.3, 4.55);
  wallScreen(liveScreen(3.6, 1.9, 720, 380, drawChart), 3.6, 1.9, -6.3, 2.45);
  wallScreen(liveScreen(3.6, 1.9, 720, 380, drawBrand), 3.6, 1.9, 6.3, 4.55);
  { const lg = liveScreen(3.6, 1.9, 720, 380, drawLog); lg.fast = true; wallScreen(lg, 3.6, 1.9, 6.3, 2.45); }
  wallScreen(liveScreen(2.4, 1.9, 480, 380, drawBars), 2.4, 1.9, -9.6, 3.5);
  wallScreen(liveScreen(2.4, 1.9, 480, 380, drawNodes), 2.4, 1.9, 9.6, 3.5);
  // a scrolling alert ticker along the foot of the video wall
  const ticker = liveScreen(21.6, .34, 2400, 38, (sc, t) => drawTicker(sc, t, courses));
  { const f = new THREE.Mesh(new THREE.BoxGeometry(21.8, .44, .06), bezel); f.position.set(0, 1.12, -11.43); g.add(f); ticker.mesh.position.set(0, 1.12, -11.39); g.add(ticker.mesh); }
  // room light: cool ceiling fill plus soft pools over the desk blocks, so the crew reads against the dark room
  g.add(new THREE.HemisphereLight('#a9c4ea', '#20242b', 2.3));
  for (const [lx, lz] of [[-6.2, 2.1], [6.2, 2.1], [0, -6.4]]) { const l = new THREE.PointLight('#d8e6ff', 16, 9, 1.4); l.position.set(lx, 4.6, lz); g.add(l); }
  const wallGlow = new THREE.PointLight('#3a8fff', 14, 16, 1.6); wallGlow.position.set(0, 3.4, -9.5); g.add(wallGlow);
  // emblem above the video wall
  const emblemTex = new THREE.TextureLoader().load(`${window.SHIELD_ASSET_BASE || '/assets/'}brand/gole-emblem.png`);
  emblemTex.colorSpace = THREE.SRGBColorSpace;
  const emblem = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9), new THREE.MeshBasicMaterial({ map: emblemTex, transparent: true, toneMapped: false, depthWrite: false }));
  emblem.position.set(0, 6.05, -11.35); g.add(emblem);

  // desk rows with multi-monitor consoles; analysts on shift, seated, facing the wall
  const minis = [0, 1, 2, 3].map(k => liveScreen(.62, .36, 256, 150, drawMini(k)));
  live.push(...minis);
  const analysts = [];
  // [x, z, rotY, seat?] desk positions: two side blocks of two rows, and a back row under the wall
  const desks = [[-7.6, 3.6], [-4.8, 3.6], [-7.6, .6], [-4.8, .6], [4.8, 3.6], [7.6, 3.6], [4.8, .6], [7.6, .6], [-4.2, -6.4], [-1.4, -6.4], [1.4, -6.4], [4.2, -6.4]];
  // who sits where: mostly black, some white, as in a Johannesburg SOC
  const crew = [['male-casual_2', 'dark'], ['female-formal', 'dark'], ['male-suit', 'light'], ['female-casual', 'dark'], ['male-casual_hoodie', 'brown'], ['female-suit', 'light'],
    ['male-suit', 'dark'], ['female-formal', 'brown'], ['male-casual_2', 'dark'], ['female-casual', 'light'], ['male-casual_hoodie', 'dark'], ['female-suit', 'dark']];
  desks.forEach(([x, z], i) => {
    const d = deskUnit(minis, i % 3 === 2 ? 2 : 3); d.position.set(x, 0, z); g.add(d);
    // a strip of light under the front edge of each desk
    const led = new THREE.Mesh(new THREE.BoxGeometry(2.1, .015, .015), new THREE.MeshBasicMaterial({ color: i % 4 === 1 ? '#ffb612' : '#03d9cc', toneMapped: false })); led.position.set(x, .7, z + .42); g.add(led);
    const c = chair(); c.position.set(x + (i % 2 ? .1 : -.1), 0, z + .72); c.rotation.y = (i % 3 - 1) * .15; g.add(c);
    if (i === 3 || i === 10) return; // a couple of empty seats: someone is on a break
    const [model, look] = crew[i];
    const a = analyst(model, `soc-${i}`, SKIN[look], 'sit');
    a.group.position.set(x + (i % 2 ? .1 : -.1), 0, z + .62); a.group.rotation.y = Math.PI; g.add(a.group); analysts.push(a);
  });
  // two shift leads at the video wall, briefing and pointing at the map
  [[-4.0, -9.2, Math.PI * .8, 'male-suit', 'dark', 'present'], [4.3, -9.0, -Math.PI * .78, 'female-suit', 'light', 'present'], [-2.2, 6.4, Math.PI, 'female-formal', 'dark', 'phone']]
    .forEach(([x, z, ry, model, look, pose], i) => { const a = analyst(model, `lead-${i}`, SKIN[look], pose); a.group.position.set(x, 0, z); a.group.rotation.y = ry; g.add(a.group); analysts.push(a); });

  // the ops table and the holographic map
  const table = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, .9, 6), new THREE.MeshStandardMaterial({ color: '#101d36', roughness: .4, metalness: .6 }));
  table.position.y = .45; table.castShadow = true; table.receiveShadow = true; g.add(table);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.42, .03, 8, 6), new THREE.MeshBasicMaterial({ color: teal, toneMapped: false }));
  rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 6; rim.position.y = .91; g.add(rim);
  const map = new THREE.Group(); map.position.y = 1.02; g.add(map);
  const shape = new THREE.Shape(SA.map(toXZ));
  shape.holes.push(new THREE.Path(LESOTHO.map(toXZ)));
  const land = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .08, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: '#08304a', emissive: '#0aa6b8', emissiveIntensity: .22, transparent: true, opacity: .9, roughness: .35 }));
  land.rotation.x = Math.PI / 2; land.position.y = .08; map.add(land);
  const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(SA.map(toXZ).map(v => new THREE.Vector3(v.x, .09, v.y))), new THREE.LineBasicMaterial({ color: teal }));
  map.add(edge);
  const les = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(LESOTHO.map(toXZ).map(v => new THREE.Vector3(v.x, .09, v.y))), new THREE.LineBasicMaterial({ color: '#1e6fd9' }));
  map.add(les);
  // province borders and names, drawn once on a canvas and laid over the land
  {
    const CW = 2048, hM = (LAT0 - LAT1) * sx * 1.12, CH = Math.round(CW * hM / MAP_W), c2 = document.createElement('canvas'); c2.width = CW; c2.height = CH;
    const x = c2.getContext('2d'), P = ([lon, lat]) => [(lon - LON0) / (LON1 - LON0) * CW, (LAT0 - lat) / (LAT0 - LAT1) * CH];
    const trace = pts => { pts.forEach((q, i) => { const [a, b] = P(q); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); };
    x.beginPath(); trace(SA); trace(LESOTHO); x.save(); x.clip('evenodd');
    const tints = ['rgba(3,217,204,.16)', 'rgba(30,111,217,.20)', 'rgba(3,217,204,.08)', 'rgba(60,140,230,.14)'];
    Object.values(PROVINCES).forEach((p, i) => { x.beginPath(); trace(p.poly); x.fillStyle = tints[i % tints.length]; x.fill(); x.lineWidth = 3; x.strokeStyle = 'rgba(160,225,255,.75)'; x.stroke(); });
    x.restore();
    x.beginPath(); trace(SA); x.lineWidth = 5; x.strokeStyle = '#03d9cc'; x.stroke();
    x.beginPath(); trace(LESOTHO); x.lineWidth = 4; x.strokeStyle = '#1e6fd9'; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [name, p] of Object.entries(PROVINCES)) { const [a, b] = P(p.label), small = name === 'Gauteng'; x.font = `700 ${small ? 28 : 38}px Inter, system-ui, sans-serif`; x.fillStyle = 'rgba(215,240,255,.82)'; x.fillText(name.toUpperCase(), a, b); }
    const tex = new THREE.CanvasTexture(c2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W, hM), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
    sheet.rotation.x = -Math.PI / 2; sheet.position.set(0, .096, 0); map.add(sheet);
  }
  // scan ring sweeping across the map
  const circle = []; for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; circle.push(new THREE.Vector3(Math.cos(a) * .05, 0, Math.sin(a) * .05)); }
  const scan = new THREE.Line(new THREE.BufferGeometry().setFromPoints(circle), new THREE.LineBasicMaterial({ color: teal, transparent: true, opacity: .6 }));
  scan.position.copy(new THREE.Vector3(toXZ(CITY.johannesburg).x, .1, toXZ(CITY.johannesburg).y)); map.add(scan);

  // incident pins: one per course, nudged apart where cities are close
  const pins = new Map(), pickables = [], placed = [];
  courses.forEach(c => {
    const base = toXZ(CITY[COURSE_CITY[c.id]] || CITY.johannesburg).clone();
    let p = base.clone(), n = 0;
    while (placed.some(q => q.distanceTo(p) < .32) && n < 24) { n++; const a = n * 2.4; p = base.clone().add(new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(.2 + n * .045)); }
    placed.push(p);
    const pin = new THREE.Group(); pin.position.set(p.x, .09, p.y);
    const col = new THREE.Color(c.accent), sevc = new THREE.Color(SEVCOL[c.severity?.level || 3]);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .7, 8), new THREE.MeshBasicMaterial({ color: sevc, transparent: true, opacity: .55, toneMapped: false }));
    beam.position.y = .35; pin.add(beam);
    const head = new THREE.Mesh(new THREE.OctahedronGeometry(.075), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    head.position.y = .76; pin.add(head);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.07, .1, 32), new THREE.MeshBasicMaterial({ color: sevc, transparent: true, opacity: .8, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .01; pin.add(ring);
    // a generous invisible hit target so small pins are easy to pick
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .95, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = .45; hit.userData.courseId = c.id; pin.add(hit); pickables.push(hit);
    map.add(pin);
    pins.set(c.id, { pin, head, ring, beam, status: 'todo' });
  });
  // labels for cities (static, small)
  const anchors = { look: new THREE.Vector3(0, 1.1, .2), key: new THREE.Vector3(0, 7, 4) };
  return {
    group: g, map, pins, pickables, anchors, analysts,
    tick(t, hoveredId) {
      const k = (t * .12) % 1; scan.scale.setScalar(1 + k * 46); scan.material.opacity = .35 * (1 - k);
      for (const [id, p] of pins) {
        const hot = id === hoveredId;
        p.head.rotation.y = t * .5; p.head.position.y = .76 + Math.sin(t * 1.2 + p.pin.position.x * 3) * .015;
        const s = hot ? 1.7 : p.status === 'overdue' ? 1.12 + Math.sin(t * 2.5) * .08 : 1;
        p.head.scale.lerp(new THREE.Vector3(s, s, s), .2);
        const ph = ((t * .5 + p.pin.position.z) % 2.4) / 2.4, calm = p.status === 'done';
        p.ring.scale.setScalar(calm ? 1 : 1 + ph * .9);
        p.ring.material.opacity = calm ? .9 : .75 * (1 - ph);
        p.beam.material.opacity = hot ? .95 : p.status === 'done' ? .25 : .55;
      }
      for (const a of analysts) a.mixer.update(1 / 60);
      for (const c of comets) { const [px, py, rz] = perim(c, c.ph + t * c.sp); c.m.position.x = px; c.m.position.y = py; c.m.rotation.z = rz; }
      if (t - ticker.last > .04) { ticker.last = t; ticker.draw(ticker, t); ticker.tex.needsUpdate = true; }
      // redraw the screens: the threat map and the event log smoothly, the rest a few times a second, staggered
      for (let i = 0; i < live.length; i++) { const s = live[i], every = i === 0 ? .09 : s.fast ? .12 : .3 + i * .004; if (t - s.last > every) { s.last = t; s.draw(s, t); s.tex.needsUpdate = true; } }
    },
    setStatus(id, status) {
      const p = pins.get(id); if (!p) return; p.status = status;
      if (status === 'done') { p.head.material.color.set('#34d399'); p.ring.material.color.set('#34d399'); }
      if (status === 'overdue') { p.ring.material.color.set('#ff4a5c'); }
    }
  };
}

// The floor of an incident reconstruction: a holographic stage under the course scene.
export function holoStage(w, d, accent) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CircleGeometry(Math.max(w, d) * .95, 64), new THREE.MeshStandardMaterial({ color: '#06101f', roughness: .9 }));
  base.rotation.x = -Math.PI / 2; base.position.y = -.22; g.add(base);
  const grid = new THREE.PolarGridHelper(Math.max(w, d) * .95, 16, 10, 64, '#0f3b5a', '#0b2540'); grid.position.y = -.21; g.add(grid);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(w, d) * .95, .025, 6, 96), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = -.2; g.add(ring);
  return g;
}
