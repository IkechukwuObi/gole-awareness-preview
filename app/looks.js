// Each course's room has its own look, so no two rooms read alike from the doorway: what the back wall is made of
// (glass with a view, face brick, off shutter concrete, walnut slats, a records wall, kitchen tiles, a painted
// feature wall), the wall colour, the floor, and which African touches it carries. Before this every room shared the
// same glass back wall, rug and frieze, and the rooms looked alike.
import * as THREE from 'three';

// back: glass | brick | redbrick | concrete | darkconcrete | slats | records | tiles | paint
// paint: the feature wall colour and its stripe; frieze and rug: the Ndebele frieze and the shweshwe rug
export const LOOK = {
  phishing:         { back: 'glass', wall: '#eef1f5', floor: ['carpet', '#4f5f78'], frieze: false, rug: false, scene: 'Open plan office' },
  'voice-sms':      { back: 'paint', paint: ['#123a6b', '#ffcf3f'], wall: '#d9e2ef', floor: ['carpet', '#2e3a52'], frieze: false, rug: false, scene: 'Call centre floor' },
  passwords:        { back: 'darkconcrete', wall: '#3a3f47', floor: ['concrete', '#5a5e66'], frieze: false, rug: false, scene: 'Identity vault' },
  ransomware:       { back: 'darkconcrete', wall: '#2b2d33', floor: ['concrete', '#3d4048'], frieze: false, rug: false, scene: 'Incident war room' },
  physical:         { back: 'glass', wall: '#e8e2d6', floor: ['tile', '#cfc6b4'], frieze: true, rug: true, scene: 'Reception and lobby' },
  remote:           { back: 'paint', paint: ['#c8693f', '#f6e3c8'], wall: '#f3e9da', floor: ['wood', '#a77b52'], frieze: false, rug: true, scene: 'Home office' },
  popia:            { back: 'records', wall: '#e6e0d2', floor: ['wood', '#7a6852'], frieze: false, rug: false, scene: 'Records room' },
  mobile:           { back: 'glass', wall: '#dfe5e9', floor: null, frieze: false, rug: false, scene: 'Taxi rank and street' },
  web:              { back: 'redbrick', wall: '#5b3a2e', floor: ['wood', '#6a4a32'], frieze: false, rug: false, scene: 'Coffee shop' },
  cloud:            { back: 'glass', wall: '#e3e8ee', floor: null, frieze: false, rug: false, scene: 'Cloud desk and data hall' },
  ai:               { back: 'paint', paint: ['#f4f4fb', '#7b5cff'], wall: '#ecebf6', floor: ['tile', '#d7d6e2'], frieze: false, rug: true, scene: 'AI lab' },
  'social-insider': { back: 'tiles', wall: '#f2ede4', floor: ['wood', '#c49a6c'], frieze: true, rug: false, scene: 'Staff kitchen' },
  leaders:          { back: 'glass', wall: '#262b35', floor: ['wood', '#4a3a2c'], frieze: true, rug: true, scene: 'Executive boardroom' },
  finance:          { back: 'paint', paint: ['#0f4a3c', '#d9b25c'], wall: '#e4ebe6', floor: ['carpet', '#33463f'], frieze: false, rug: false, scene: 'Finance floor' },
  engineering:      { back: 'brick', wall: '#d8dde6', floor: ['concrete', '#6a6f78'], frieze: false, rug: false, scene: 'Engineering loft' },
  sales:            { back: 'slats', wall: '#efe5d8', floor: ['wood', '#8a6240'], frieze: false, rug: false, scene: 'Client meeting room' },
  marketing:        { back: 'glass', wall: '#f4e8ef', floor: null, frieze: false, rug: true, scene: 'Brand studio' },
  incident:         { back: 'glass', wall: '#1d2230', floor: null, frieze: false, rug: false, scene: 'Security operations centre' }
};
export const lookOf = id => LOOK[id] || { back: 'glass', frieze: false, rug: false };

// course data first, then the look: colours and floor change, the room's type and furniture stay as authored
export function applyLook(course) {
  const L = LOOK[course.id]; if (!L || course.room.__look) return;
  const R = course.room; R.__look = true;
  if (L.wall) R.wall = L.wall;
  if (L.floor) { R.floorType = L.floor[0]; R.floor_ = L.floor[1]; }
}

const cache = new Map();
function tex(key, w, h, draw, rep) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep);
  cache.set(key, t); return t;
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function bricks(x, w, h, base, mortar) {
  seed = 11; x.fillStyle = mortar; x.fillRect(0, 0, w, h);
  const bh = 32, bw = 96;
  for (let r = 0; r * bh < h; r++) for (let c = -1; c * bw < w; c++) {
    const off = r % 2 ? bw / 2 : 0, v = .82 + rnd() * .3, col = new THREE.Color(base).multiplyScalar(v);
    x.fillStyle = '#' + col.getHexString(); x.fillRect(c * bw + off + 3, r * bh + 3, bw - 6, bh - 6);
    x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(c * bw + off + 3, r * bh + bh - 8, bw - 6, 5);
  }
}
function concrete(x, w, h, base) {
  seed = 23; x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},${rnd() * .06})`; x.beginPath(); x.arc(rnd() * w, rnd() * h, rnd() * 5, 0, 7); x.fill(); }
  // form-tie holes and panel joints of off shutter concrete
  x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2; x.strokeRect(1, 1, w - 2, h - 2);
  x.fillStyle = 'rgba(0,0,0,.35)'; for (const [a, b] of [[.2, .25], [.8, .25], [.2, .75], [.8, .75]]) { x.beginPath(); x.arc(a * w, b * h, 6, 0, 7); x.fill(); }
}
function slatsTex(x, w, h, base) {
  seed = 31; x.fillStyle = '#1b130d'; x.fillRect(0, 0, w, h);
  const n = 16, sw = w / n;
  for (let i = 0; i < n; i++) { const col = new THREE.Color(base).multiplyScalar(.85 + rnd() * .3); x.fillStyle = '#' + col.getHexString(); x.fillRect(i * sw + 3, 0, sw - 6, h);
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(i * sw + 3, 0, 3, h); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(i * sw + 3, rnd() * h, sw - 6, 2); } }
}
function recordsTex(x, w, h) {
  // a wall of archive shelving: grey steel uprights, labelled box files in rows
  seed = 41; x.fillStyle = '#6b6f75'; x.fillRect(0, 0, w, h);
  const rows = 6, rh = h / rows, cols = ['#e8dcc4', '#d9c7a1', '#c9b07d', '#e6e0d2', '#b9c4cf', '#d2b48c'];
  for (let r = 0; r < rows; r++) {
    x.fillStyle = '#4a4e54'; x.fillRect(0, r * rh + rh - 10, w, 10);
    for (let px = 6; px < w - 20;) { const bw = 26 + rnd() * 22, bh = rh - 22 - rnd() * 14; x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.fillRect(px, r * rh + rh - 10 - bh, bw - 3, bh);
      x.fillStyle = '#fff'; x.fillRect(px + 5, r * rh + rh - 10 - bh + 12, bw - 13, 14); x.fillStyle = '#333'; x.fillRect(px + 8, r * rh + rh - 10 - bh + 17, bw - 19, 3); px += bw; }
  }
  for (let i = 0; i <= 4; i++) { x.fillStyle = '#3d4146'; x.fillRect(i * w / 4 - 5, 0, 10, h); }
}
function tilesTex(x, w, h) {
  // white subway tiles with a band of green ones at counter height
  x.fillStyle = '#c9c6bf'; x.fillRect(0, 0, w, h); seed = 53;
  const th = 24, tw = 48;
  for (let r = 0; r * th < h; r++) for (let c = -1; c * tw < w; c++) {
    const off = r % 2 ? tw / 2 : 0, band = r >= 9 && r <= 11; x.fillStyle = band ? '#2f7a64' : `hsl(40, 12%, ${92 + rnd() * 5}%)`;
    x.fillRect(c * tw + off + 2, r * th + 2, tw - 4, th - 4);
  }
}
function paintTex(x, w, h, [base, stripe]) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  // a supergraphic: one bold diagonal band and a thin line, the way offices brand a feature wall
  x.fillStyle = stripe; x.beginPath(); x.moveTo(w * .62, h); x.lineTo(w * .78, h); x.lineTo(w * .98, 0); x.lineTo(w * .82, 0); x.fill();
  x.globalAlpha = .55; x.fillRect(0, h * .72, w, 6); x.globalAlpha = 1;
}

// the material for the back wall, or null to keep the glass and the plain wall
export function backMaterial(courseId) {
  const L = LOOK[courseId]; if (!L || L.back === 'glass') return null;
  const k = L.back;
  const map = k === 'brick' ? tex('brick', 512, 512, (x, w, h) => bricks(x, w, h, '#5d6066', '#9a9a96'), [3, 1.6])
    : k === 'redbrick' ? tex('redbrick', 512, 512, (x, w, h) => bricks(x, w, h, '#9a4a32', '#cbbfae'), [3, 1.6])
    : k === 'concrete' ? tex('concrete', 512, 512, (x, w, h) => concrete(x, w, h, '#9d9a94'), [2.4, 1])
    : k === 'darkconcrete' ? tex('darkconcrete', 512, 512, (x, w, h) => concrete(x, w, h, '#55575c'), [2.4, 1])
    : k === 'slats' ? tex('slats', 512, 512, (x, w, h) => slatsTex(x, w, h, '#7a5234'), [2, 1])
    : k === 'records' ? tex('records', 1024, 512, recordsTex, [2, 1])
    : k === 'tiles' ? tex('tiles', 512, 512, tilesTex, [3, 1])
    : tex('paint-' + courseId, 1024, 512, (x, w, h) => paintTex(x, w, h, L.paint || ['#334', '#fc3']), [1, 1]);
  return new THREE.MeshStandardMaterial({ map, roughness: k === 'tiles' ? .35 : .85, metalness: 0 });
}
