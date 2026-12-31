// Interiors: turns each course's box into a believable South African workplace. Window walls with a view of the
// course's city, ceilings with recessed lights, glass partitions, acoustic panels, real floor finishes, a proper
// data centre for the server rooms and a video wall for the SOC, then dresses the free space with local touches
// (proteas, strelitzia, spekboom, the flag, a load shedding schedule, a kettle and a box of rooibos).
// Everything here is decoration: game props keep their ids and positions, and any failure falls back to plain walls.
import * as THREE from 'three';
import { backMaterial } from './looks.js';
import { COURSE_CITY } from './places.js';

const BASE = (window.SHIELD_ASSET_BASE || '/assets/') + 'rooms/';
const loader = new THREE.TextureLoader();
const texCache = new Map();
// A tiled texture from assets/rooms (generated originals, see assets/CREDITS.txt). Every use shares one image and,
// in three.js, one GPU upload (same source); textures handed out before the image arrives are updated when it does.
function tex(name, { repeat = [1, 1], srgb = true, aniso = 4, clamp = false } = {}) {
  let entry = texCache.get(name);
  if (!entry) {
    entry = { base: null, waiting: [] };
    entry.base = loader.load(BASE + name, () => { for (const t of entry.waiting) t.needsUpdate = true; entry.waiting.length = 0; }, undefined, () => console.warn('room texture failed', name));
    texCache.set(name, entry);
  }
  const ready = Boolean(entry.base.image);
  const t = ready ? entry.base.clone() : new THREE.Texture();
  if (!ready) { t.source = entry.base.source; entry.waiting.push(t); }
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.repeat.set(repeat[0], repeat[1]);
  if (ready) t.needsUpdate = true;
  return t;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Which kind of room each course is. room.type in data.js overrides this.
export const ROOM_TYPE = {
  phishing: 'office', 'voice-sms': 'callcentre', passwords: 'vault', ransomware: 'server', physical: 'lobby', remote: 'home',
  popia: 'office', mobile: 'street', web: 'cafe', cloud: 'server', ai: 'lab', 'social-insider': 'office', leaders: 'boardroom',
  finance: 'office', engineering: 'office', sales: 'boardroom', marketing: 'studio', incident: 'soc'
};
const SCENE_OF = { sandton: 'jhb', johannesburg: 'jhb', pretoria: 'jhb', midrand: 'jhb', soweto: 'jhb', capetown: 'cpt', stellenbosch: 'mountain', george: 'mountain',
  durban: 'dbn', richardsbay: 'coast', gqeberha: 'coast', eastlondon: 'coast' };
const VIEWS = new Set(['jhb-morning', 'jhb-day', 'jhb-golden', 'jhb-night', 'cpt-day', 'mountain-golden', 'mountain-dusk', 'dbn-day', 'coast-day', 'coast-golden', 'inland-day', 'inland-morning', 'inland-night']);
const TIMES = ['day', 'morning', 'golden', 'dusk', 'night'];
export function viewFor(courseId, sky) {
  if (!TIMES.includes(sky)) return null;
  const scene = SCENE_OF[COURSE_CITY[courseId]] || 'inland';
  if (VIEWS.has(`${scene}-${sky}`)) return `view-${scene}-${sky}.jpg`;
  const near = { morning: ['day', 'golden'], day: ['morning', 'golden'], golden: ['dusk', 'day', 'morning'], dusk: ['golden', 'night'], night: ['dusk'] }[sky];
  for (const t of near) if (VIEWS.has(`${scene}-${t}`)) return `view-${scene}-${t}.jpg`;
  return VIEWS.has(`jhb-${sky}`) ? `view-jhb-${sky}.jpg` : null;
}

// ---------- geometry batching ----------
// Vertex coloured pieces merged into one mesh per object: a whole kitchenette or plant is a single draw call.
const MATTE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78, metalness: 0 });
const GLOSS = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .32, metalness: .35 });
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
const GEO = {
  box: () => new THREE.BoxGeometry(1, 1, 1), cyl: s => new THREE.CylinderGeometry(.5, .5, 1, s || 16), cone: s => new THREE.ConeGeometry(.5, 1, s || 12),
  sph: s => new THREE.SphereGeometry(.5, s || 12, Math.max(6, Math.round((s || 12) * .66))), plane: () => new THREE.PlaneGeometry(1, 1),
  tor: () => new THREE.TorusGeometry(.5, .08, 6, 14), hemi: () => new THREE.SphereGeometry(.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
};
// Concatenate non-indexed geometries that share the same attributes (all VC pieces do). Kept local instead of
// importing BufferGeometryUtils so a missing addon can never take the rest of the 3D world down with it.
function mergeGeometries(list) {
  const names = Object.keys(list[0].attributes), out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = list[0].attributes[n].itemSize; let len = 0;
    for (const g of list) { const a = g.attributes[n]; if (!a || a.itemSize !== size) return null; len += a.array.length; }
    const arr = new Float32Array(len); let o = 0;
    for (const g of list) { arr.set(g.attributes[n].array, o); o += g.attributes[n].array.length; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export class VC {
  constructor() { this.parts = { matte: [], gloss: [], glow: [] }; }
  add(kind, seg, [sx, sy, sz], [x, y, z], color, { r = [0, 0, 0], fin = 'matte' } = {}) {
    // a single bad number would make the whole merged mesh NaN (and three.js complain about its bounding sphere)
    if (![sx, sy, sz, x, y, z, ...r].every(Number.isFinite)) { console.warn('VC piece skipped: non-finite size or position', kind); return this; }
    const g = GEO[kind](seg).toNonIndexed();
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(r[0], r[1], r[2])), _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    _c.set(color); const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts[fin].push(g); return this;
  }
  box(w, h, d, x, y, z, color, o) { return this.add('box', 0, [w, h, d], [x, y, z], color, o); }
  cyl(r, h, x, y, z, color, o = {}) { return this.add('cyl', o.seg, [r * 2, h, r * 2], [x, y, z], color, o); }
  cone(r, h, x, y, z, color, o = {}) { return this.add('cone', o.seg, [r * 2, h, r * 2], [x, y, z], color, o); }
  sph(rx, ry, rz, x, y, z, color, o = {}) { return this.add('sph', o.seg, [rx * 2, ry * 2, rz * 2], [x, y, z], color, o); }
  // Build one mesh per finish. cast: whether it casts shadows (overhead things must not, or they block the key light).
  build(parent, { cast = true, receive = true, name } = {}) {
    const out = new THREE.Group(); if (name) out.name = name;
    for (const [fin, list] of Object.entries(this.parts)) {
      if (!list.length) continue;
      const merged = list.length === 1 ? list[0] : mergeGeometries(list);
      if (!merged) { for (const g of list) out.add(new THREE.Mesh(g, fin === 'gloss' ? GLOSS : fin === 'glow' ? GLOW : MATTE)); continue; }
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, fin === 'gloss' ? GLOSS : fin === 'glow' ? GLOW : MATTE);
      m.castShadow = cast && fin !== 'glow'; m.receiveShadow = receive; out.add(m);
      for (const g of list) if (g !== merged) g.dispose();
    }
    parent?.add(out); return out;
  }
}
function texturedPlane(w, h, map, { x = 0, y = 0, z = 0, ry = 0, rx = 0, basic = false, emissive = null, transparent = false, opacity = 1, side = THREE.FrontSide } = {}) {
  const mat = basic ? new THREE.MeshBasicMaterial({ map, toneMapped: false, transparent, opacity, side })
    : new THREE.MeshStandardMaterial({ map, roughness: .8, transparent, opacity, side, ...(emissive ? { emissive: '#ffffff', emissiveMap: emissive, emissiveIntensity: 1 } : {}) });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); return m;
}
const shadeHex = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// ---------- free space bookkeeping ----------
// Footprints of everything placed (x0, x1, z0, z1 in room coordinates); dressing only goes where nothing is.
export class Space {
  constructor(W, D) { this.W = W; this.D = D; this.boxes = []; this.walls = { back: [], left: [], right: [] }; }
  block(x0, x1, z0, z1) { this.boxes.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]); }
  blockObject(o, pad = .05) {
    const b = new THREE.Box3().setFromObject(o); if (b.isEmpty()) return;
    this.block(b.min.x - pad, b.max.x + pad, b.min.z - pad, b.max.z + pad);
  }
  free(x, z, w, d) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    if (x0 < -this.W / 2 - .01 || x1 > this.W / 2 + .01 || z0 < -this.D / 2 - .01 || z1 > this.D / 2 + .01) return false;
    return !this.boxes.some(b => x0 < b[1] && x1 > b[0] && z0 < b[3] && z1 > b[2]);
  }
  // wall intervals: along x for the back wall, along z for side walls; [a, b, top] where top is how high it is used
  wallUse(wall, a, b) { this.walls[wall].push([Math.min(a, b), Math.max(a, b)]); }
  wallFree(wall, a, b) { return !this.walls[wall].some(([p, q]) => a < q && b > p); }
  take(x, z, w, d) { if (!this.free(x, z, w, d)) return false; this.block(x - w / 2, x + w / 2, z - d / 2, z + d / 2); return true; }
}

// ---------- the shell ----------
const FLOOR = {
  carpet: (R, W, D) => new THREE.MeshStandardMaterial({ map: tex('carpet_tile.jpg', { repeat: [W / 2, D / 2] }), color: mix(R.floor_, '#ffffff', .25), roughness: .95 }),
  concrete: (R, W, D) => new THREE.MeshStandardMaterial({ map: tex('concrete.jpg', { repeat: [W / 3, D / 3] }), color: mix(R.floor_, '#ffffff', .35), roughness: .42, metalness: .02 }),
  tile: (R, W, D) => new THREE.MeshStandardMaterial({ map: tex('porcelain.jpg', { repeat: [W / 1.2, D / 1.2] }), color: mix(R.floor_, '#ffffff', .55), roughness: .28 }),
  raised: (R, W, D) => new THREE.MeshStandardMaterial({ map: tex('raised_floor.jpg', { repeat: [W / 1.2, D / 1.2] }), color: '#d9dde4', roughness: .55, metalness: .15 })
};
export function floorMaterial(type, R, W, D) {
  if (type === 'server') return FLOOR.raised(R, W, D);
  if (type === 'soc') return FLOOR.carpet({ floor_: '#5a6172' }, W, D);
  if (R.floorType === 'wood') return null; // room.js keeps its photographic wood
  return (FLOOR[R.floorType] || FLOOR.carpet)(R, W, D);
}
export function wallMaterial(R, type) {
  const dark = ['server', 'soc', 'vault'].includes(type);
  // a SOC is dimmed for the screens, not a cave: mid grey-blue walls that still read under the video wall's glow
  const color = type === 'soc' ? mix(R.wall, '#6b7482', .7) : R.wall;
  return new THREE.MeshStandardMaterial({ map: tex('plaster.jpg', { repeat: [3, 1] }), color, roughness: dark ? .7 : .92 });
}

// Back wall: glazing between solid piers (boards, screens and signs need a wall to hang on).
// Returns the meshes built and the free glazing segments.
function backWall(g, ctx) {
  const { W, D, H, R, type, space, view, lowPower } = ctx;
  const wallM = ctx.wallM, frameM = new THREE.MeshStandardMaterial({ color: '#1c1f24', roughness: .45, metalness: .6 });
  const zf = -D / 2 - .1;
  const feature = backMaterial(ctx.course?.id);  // a brick, concrete, slatted, records, tiled or painted back wall (looks.js)
  const glazed = !feature && type !== 'vault' && type !== 'soc' && (view || R.sky === 'studio' || type === 'server' || type === 'hub');
  const occ = space.walls.back.map(([a, b]) => [a - .12, b + .12]).sort((p, q) => p[0] - q[0]);
  let segs = [];
  if (glazed) {
    let x = -W / 2 + .35;
    for (const [a, b] of occ) { if (a - x > .8) segs.push([x, Math.min(a, W / 2 - .35)]); x = Math.max(x, b); }
    if (W / 2 - .35 - x > .8) segs.push([x, W / 2 - .35]);
  }
  const gTop = H - .42, gBot = .06;
  // solid parts of the back wall: everything that is not glass
  const solid = [];
  let x = -W / 2;
  for (const [a, b] of segs) { if (a - x > .001) solid.push([x, a]); x = b; }
  if (W / 2 - x > .001) solid.push([x, W / 2]);
  const wall = new THREE.Group();
  for (const [a, b] of solid) { const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, H, .2), feature || wallM); m.position.set((a + b) / 2, H / 2, zf); m.receiveShadow = true; m.castShadow = true; wall.add(m); }
  for (const [a, b] of segs) {
    const head = new THREE.Mesh(new THREE.BoxGeometry(b - a, H - gTop, .2), wallM); head.position.set((a + b) / 2, (H + gTop) / 2, zf); wall.add(head);
  }
  g.add(wall);
  if (!segs.length) return { wall, segs };
  const vc = new VC();
  const glassM = new THREE.MeshStandardMaterial({ color: '#b8c8d4', roughness: .04, metalness: .1, transparent: true, opacity: .14, depthWrite: false, envMapIntensity: 1.4 });
  for (const [a, b] of segs) {
    const w = b - a, cx = (a + b) / 2, gh = gTop - gBot;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, gh), glassM); glass.position.set(cx, gBot + gh / 2, -D / 2 - .06); glass.renderOrder = 2; g.add(glass);
    vc.box(w + .04, .06, .12, cx, gTop, -D / 2 - .05, '#1c1f24', { fin: 'gloss' }).box(w + .04, .07, .12, cx, gBot, -D / 2 - .05, '#1c1f24', { fin: 'gloss' });
    const n = Math.max(1, Math.round(w / 1.35));
    for (let i = 0; i <= n; i++) vc.box(.05, gh, .1, a + i * w / n, gBot + gh / 2, -D / 2 - .05, '#1c1f24', { fin: 'gloss' });
    // roller blinds, part way down: offices feel lived in when the sun is managed
    if (!['server', 'hub', 'lobby', 'street'].includes(type) && R.sky !== 'studio') for (let i = 0; i < n; i++) {
      const drop = [.18, .34, .1, .26, .4][(((i + Math.round(cx * 3)) % 5) + 5) % 5] * gh, bx = a + (i + .5) * w / n;
      vc.box(w / n - .06, drop, .012, bx, gTop - .03 - drop / 2, -D / 2 + .02, mix(R.wall, '#d8d2c6', .6));
      vc.box(w / n - .04, .07, .07, bx, gTop - .04, -D / 2 + .03, '#e6e6e6');
    }
  }
  vc.build(g, { cast: false });
  // what lies beyond the glass
  if (type === 'server' || type === 'hub') dataHall(g, ctx, segs);
  else if (R.outside) exterior(g, ctx);
  else {
    // phones get the 1024 px version of the view (a third of the texture memory)
    const map = view ? tex(lowPower ? view.replace(/\.jpg$/, '-s.jpg') : view, { repeat: [1, .8], clamp: true }) : studioTexture();
    const back = texturedPlane(W + .4, H - .3, map, { x: 0, y: (H - .3) / 2, z: -D / 2 - 1.0, basic: true });
    back.material.color.set(R.sky === 'night' ? '#cfd6e6' : '#ffffff');
    g.add(back);
    // reveals: dark returns at the sides of the light well so you never see past the picture
    const rev = new VC();
    rev.box(.05, H, 1, -W / 2 - .2, H / 2, -D / 2 - .6, '#2a2d33').box(.05, H, 1, W / 2 + .2, H / 2, -D / 2 - .6, '#2a2d33');
    rev.box(W + .4, .05, 1, 0, -.02, -D / 2 - .6, '#3a3d42');
    rev.build(g, { cast: false });
    // sky cap over the light well, facing down only: seen when looking up through the glass, invisible from above
    const capCol = { morning: '#7fb0e2', day: '#5d9be0', golden: '#8fa0c4', dusk: '#3a3c78', night: '#0a1022' }[R.sky] || '#eef1f7';
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(W + .4, 1.0), new THREE.MeshBasicMaterial({ color: capCol, toneMapped: false }));
    cap.rotation.x = Math.PI / 2; cap.position.set(0, H - .3, -D / 2 - .55); g.add(cap);
  }
  return { wall, segs };
}
let studioTex = null;
function studioTexture() {
  return studioTex ||= canvasTex(256, 128, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f6fb'); gr.addColorStop(1, '#dfe4ee'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
}

// Ceiling: one sided, facing down, so the high establishing shots still look straight in (a doll's house trick).
function ceiling(g, ctx) {
  const { W, D, H, R, type } = ctx;
  if (type === 'street') return null;
  const dark = ['server', 'vault', 'cafe'].includes(type);
  const m = new THREE.MeshStandardMaterial({ map: tex('ceiling.jpg', { repeat: [W / 2.4, D / 2.4] }), color: dark ? '#4a4e56' : type === 'soc' ? '#9aa0aa' : '#ffffff', roughness: .95,
    emissive: new THREE.Color(R.practical).lerp(new THREE.Color('#ffffff'), .6), emissiveMap: tex('ceiling_emis.png', { repeat: [W / 2.4, D / 2.4], srgb: false }), emissiveIntensity: 1.1 });
  const c = new THREE.Mesh(new THREE.PlaneGeometry(W, D), m); c.rotation.x = Math.PI / 2; c.position.y = H - .005; c.castShadow = false; c.receiveShadow = false; g.add(c);
  return m;
}

// Glass partition along one side wall, with a corridor beyond it: depth for the camera and an office that breathes.
function glassSide(g, ctx, side) {
  const { W, D, H, R, wallM } = ctx, sx = side === 'left' ? -1 : 1, xw = sx * W / 2;
  const vc = new VC();
  const glassM = new THREE.MeshStandardMaterial({ color: '#c9d6de', roughness: .05, metalness: .1, transparent: true, opacity: .16, depthWrite: false });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(D, H - .1), glassM); glass.rotation.y = -sx * Math.PI / 2; glass.position.set(xw, (H - .1) / 2 + .05, 0); glass.renderOrder = 2; g.add(glass);
  // frosted band with a shweshwe inspired pattern (the indigo print cloth of South Africa), for privacy and so nobody walks into it
  const band = texturedPlane(D, .32, shweshweTexture(), { x: xw + sx * -.005, y: 1.25, z: 0, ry: -sx * Math.PI / 2, basic: true, transparent: true, opacity: .85 });
  g.add(band);
  for (let i = 0; i <= 4; i++) vc.box(.06, H, .05, xw, H / 2, -D / 2 + i * D / 4, '#1c1f24', { fin: 'gloss' });
  vc.box(.08, .05, D, xw, H - .03, 0, '#1c1f24', { fin: 'gloss' }).box(.08, .06, D, xw, .03, 0, '#1c1f24', { fin: 'gloss' });
  // corridor: floor, far wall, ceiling strip, two prints and a strelitzia
  const cw = 1.6, xc = xw + sx * cw / 2, xf = xw + sx * cw;
  vc.box(cw, .2, D, xc, -.1, 0, '#8d8a84');
  vc.box(.15, H, D, xf + sx * .075, H / 2, 0, mix(R.wall, '#f2efe9', .5));
  vc.box(cw, H, .15, xc, H / 2, -D / 2 - .075, '#2a2d33');
  vc.build(g, { cast: false });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(cw, D), new THREE.MeshStandardMaterial({ color: '#f4f4f2', emissive: '#fff4e0', emissiveIntensity: .25 })); ceil.rotation.x = Math.PI / 2; ceil.position.set(xc, H, 0); g.add(ceil);
  for (const [k, z] of [[0, -1.6], [1, 1.2]]) {
    const art = texturedPlane(1.1, .78, artTexture(k), { x: xf - sx * .032, y: 1.55, z, ry: -sx * Math.PI / 2 });
    g.add(art);
    const fr = new VC(); fr.box(.03, .86, 1.18, xf - sx * .015, 1.55, z, '#16130f'); fr.build(g, { cast: false });
  }
  const st = strelitzia(); st.position.set(xc, 0, -.2); g.add(st);
  return glass;
}
let shweTex = null;
function shweshweTexture() {
  return shweTex ||= (() => {
    const t = canvasTex(512, 64, (x, w, h) => {
      x.fillStyle = 'rgba(240,244,248,.55)'; x.fillRect(0, 0, w, h);
      x.fillStyle = 'rgba(255,255,255,.95)';
      for (let i = 0; i < w; i += 32) {
        x.beginPath(); x.moveTo(i + 16, 8); x.lineTo(i + 28, 32); x.lineTo(i + 16, 56); x.lineTo(i + 4, 32); x.closePath(); x.fill();
        x.fillStyle = 'rgba(200,210,222,.9)'; x.beginPath(); x.arc(i + 16, 32, 5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.95)';
        for (const yy of [4, 60]) { x.beginPath(); x.arc(i, yy, 3, 0, 7); x.fill(); }
      }
    });
    t.wrapS = THREE.RepeatWrapping; t.repeat.set(6, 1); return t;
  })();
}
const artTexs = [];
function artTexture(k) {
  // abstract prints in the colours of the Highveld and the Karoo
  return artTexs[k] ||= canvasTex(256, 180, (x, w, h) => {
    const pals = [['#e8dcc4', '#c9673a', '#2f5d62', '#e3a33b', '#1f2a36'], ['#f1ece2', '#7a8b5b', '#d9a441', '#9c3d2e', '#2c3e50']][k % 2];
    x.fillStyle = pals[0]; x.fillRect(0, 0, w, h);
    if (k % 2 === 0) { for (let i = 0; i < 5; i++) { x.fillStyle = pals[1 + i % 4]; x.beginPath(); x.ellipse(40 + i * 46, 120 - (i % 2) * 30, 50, 60 - i * 6, 0, Math.PI, 0); x.fill(); } x.fillStyle = pals[3]; x.beginPath(); x.arc(190, 45, 20, 0, 7); x.fill(); }
    else { for (let i = 0; i < 9; i++) { x.fillStyle = pals[1 + i % 4]; x.fillRect(20 + i * 24, 30 + (i * 37) % 60, 18, 100 - (i * 23) % 50); } }
    x.strokeStyle = '#ffffff'; x.lineWidth = 14; x.strokeRect(0, 0, w, h);
  });
}

// Acoustic felt panels on a side wall (the room is full of hard glass, so offices add these).
function acoustic(g, ctx, side, accent) {
  const { W, D, H, space } = ctx, sx = side === 'left' ? -1 : 1, xw = sx * (W / 2 - .025);
  const vc = new VC(), cols = [mix(accent, '#2f3440', .65), '#3c414b', mix(accent, '#c9b79c', .55), '#8a7f72'];
  let placed = 0;
  for (let i = 0; i < 9; i++) {
    const z = -D / 2 + .55 + i * .7; if (z > D / 2 - .5) break;
    if (!space.wallFree(side, z - .34, z + .34)) continue;
    // a band above head height, clear of notice boards and kitchen cupboards below
    const h = .62 + (i % 3) * .08, y = 2.55 + (i % 2) * .06;
    vc.box(.04, h, .6, xw, y, z, cols[i % cols.length]); placed++;
  }
  if (placed) vc.build(g, { cast: false });
}

// ---------- dressing: small objects, each one draw call ----------
export function strelitzia(scale = 1) {
  // bird of paradise in a tall grey planter
  const vc = new VC();
  vc.cyl(.24, .62, 0, .31, 0, '#5d6066', { seg: 18 }).cyl(.22, .04, 0, .61, 0, '#3b2a1e', { seg: 18 });
  const leaf = (a, tilt, h) => {
    const dx = Math.sin(a), dz = Math.cos(a);
    vc.cyl(.012, h, dx * h * .22, .62 + h / 2, dz * h * .22, '#4f7a3a', { r: [tilt * dz, 0, -tilt * dx], seg: 5 });
    vc.sph(.07, .26, .015, dx * h * .45, .62 + h + .1, dz * h * .45, a % 2 > 1 ? '#3f6e36' : '#4c8040', { r: [tilt * dz * 1.6, a, -tilt * dx * 1.6], seg: 10 });
  };
  for (let i = 0; i < 9; i++) leaf(i * 2.39, .22 + (i % 3) * .1, .6 + (i % 4) * .14);
  for (const [a, h] of [[.8, .95], [3.6, .85]]) {
    const x = Math.sin(a) * .12, z = Math.cos(a) * .12, y = .62 + h;
    vc.cyl(.01, h, x, .62 + h / 2, z, '#5b7d3d', { seg: 5 });
    vc.cone(.03, .2, x + .07, y + .02, z, '#3b6a8a', { r: [0, 0, -1.45], seg: 6 });       // the beak
    for (let k = 0; k < 3; k++) vc.cone(.018, .2, x + .02 + k * .025, y + .1, z + (k - 1) * .02, '#f08a24', { r: [(k - 1) * .3, 0, -.25 + k * .2], seg: 5 }); // orange sepals
  }
  const o = new THREE.Group(); vc.build(o); o.scale.setScalar(scale); o.userData.drag = true; return o;
}
export function protea(onSurface = true) {
  // king protea in a glass vase: pink bracts around a pale dome
  const vc = new VC();
  vc.cyl(.06, .22, 0, .11, 0, '#cfe3e8', { seg: 14, fin: 'gloss' });
  for (const [x, z, h, s] of [[0, 0, .32, 1], [.06, .03, .26, .7], [-.05, .04, .28, .65]]) {
    vc.cyl(.007, h, x, .22 + h / 2 - .1, z, '#5a6b3a', { seg: 4 });
    const y = .22 + h - .08;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; vc.cone(.022 * s, .11 * s, x + Math.sin(a) * .04 * s, y + .02, z + Math.cos(a) * .04 * s, i % 2 ? '#e48aa0' : '#d4677f', { r: [Math.cos(a) * .7, 0, -Math.sin(a) * .7], seg: 4 }); }
    vc.sph(.045 * s, .035 * s, .045 * s, x, y + .045 * s, z, '#f3e2d6', { seg: 10 });
    vc.sph(.05 * s, .02, .02, x + .05, y - .07, z, '#4d6b3a', { seg: 6 });
  }
  const o = new THREE.Group(); vc.build(o); o.userData.drag = true; o.userData.surface = onSurface; return o;
}
export function spekboom() {
  // Portulacaria afra in a terracotta pot: small round leaves on red stems
  const vc = new VC();
  vc.cyl(.11, .17, 0, .085, 0, '#b4613b', { seg: 14 }).cyl(.1, .02, 0, .17, 0, '#3a2a1d', { seg: 14 });
  let seed = 3; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let b = 0; b < 6; b++) {
    const a = b * 1.05, len = .16 + rnd() * .12, dx = Math.sin(a) * .5, dz = Math.cos(a) * .5;
    vc.cyl(.008, len, dx * len * .4, .17 + len / 2, dz * len * .4, '#8a3b2e', { r: [dz * .5, 0, -dx * .5], seg: 4 });
    for (let l = 0; l < 7; l++) vc.sph(.022, .012, .022, dx * len * (.3 + l * .1) + (rnd() - .5) * .05, .19 + len * (.3 + l * .1), dz * len * (.3 + l * .1) + (rnd() - .5) * .05, rnd() > .5 ? '#5f9a3a' : '#4d8a30', { seg: 6 });
  }
  const o = new THREE.Group(); vc.build(o); o.userData.drag = true; o.userData.surface = true; return o;
}
let flagTex = null;
function flagTexture() {
  // The national flag, drawn from the same geometry as the za-flag symbol in index.html
  return flagTex ||= canvasTex(360, 240, (x) => {
    x.scale(4, 4);
    x.fillStyle = '#E03C31'; x.fillRect(0, 0, 90, 30); x.fillStyle = '#001489'; x.fillRect(0, 30, 90, 30);
    const Y = (wdt, col) => { x.strokeStyle = col; x.lineWidth = wdt; x.beginPath(); x.moveTo(0, 0); x.lineTo(45, 30); x.lineTo(0, 60); x.stroke(); x.beginPath(); x.moveTo(45, 30); x.lineTo(90, 30); x.stroke(); };
    Y(20, '#FFFFFF'); Y(12, '#007749');
    x.fillStyle = '#FFB81C'; x.beginPath(); x.moveTo(0, 9); x.lineTo(31, 30); x.lineTo(0, 51); x.fill();
    x.fillStyle = '#000000'; x.beginPath(); x.moveTo(0, 15); x.lineTo(22, 30); x.lineTo(0, 45); x.fill();
  });
}
export function flagPole() {
  const o = new THREE.Group(), vc = new VC();
  vc.cyl(.16, .04, 0, .02, 0, '#2a2a2e', { fin: 'gloss', seg: 18 }).cyl(.016, 2.45, 0, 1.24, 0, '#c9a548', { fin: 'gloss', seg: 8 }).sph(.035, .035, .035, 0, 2.5, 0, '#d8b45a', { fin: 'gloss' });
  vc.build(o);
  // the flag hangs from the pole in soft folds
  const geo = new THREE.PlaneGeometry(.9, .6, 18, 6), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const u = (pos.getX(i) + .45) / .9; pos.setZ(i, Math.sin(u * 9) * .045 * u); pos.setY(i, pos.getY(i) - u * u * .12); }
  geo.computeVertexNormals();
  const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTexture(), roughness: .85, side: THREE.DoubleSide }));
  f.position.set(.47, 2.08, 0); f.castShadow = true; o.add(f);
  o.userData.drag = true; return o;
}
let lsTex = null;
function loadSheddingTexture() {
  // A notice board: the load shedding schedule everyone checks, and the other notes every SA office has
  return lsTex ||= canvasTex(640, 448, (x, w, h) => {
    x.fillStyle = '#b98b5e'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${Math.random() > .5 ? '90,60,30' : '230,200,160'},.25)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    // schedule sheet
    x.save(); x.translate(26, 22); x.rotate(-.012);
    x.fillStyle = '#fbfbf7'; x.fillRect(0, 0, 360, 290);
    x.fillStyle = '#1a1a1a'; x.font = '700 22px Arial'; x.fillText('LOAD SHEDDING SCHEDULE', 16, 32);
    x.font = '600 14px Arial'; x.fillStyle = '#c0392b'; x.fillText('Stage 2 · Block 4 · this week', 16, 54);
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], slots = ['06:00', '10:00', '14:00', '18:00', '22:00'];
    x.font = '600 13px Arial'; x.fillStyle = '#333';
    slots.forEach((s, i) => x.fillText(s, 70 + i * 56, 82));
    days.forEach((d, r) => {
      x.fillStyle = '#333'; x.fillText(d, 16, 108 + r * 34);
      slots.forEach((s, c) => { const on = (r * 2 + c) % 5 === 1 || (r + c) % 7 === 0; x.fillStyle = on ? '#e74c3c' : '#e8ecef'; x.fillRect(66 + c * 56, 92 + r * 34, 50, 24); if (on) { x.fillStyle = '#fff'; x.font = '700 11px Arial'; x.fillText('OFF', 80 + c * 56, 108 + r * 34); x.font = '600 13px Arial'; } });
    });
    x.fillStyle = '#555'; x.font = 'italic 12px Arial'; x.fillText('Charge your laptop and phone before the slot. Gen on for the server room.', 16, 276);
    x.restore();
    const note = (tx, ty, r, col, lines) => { x.save(); x.translate(tx, ty); x.rotate(r); x.fillStyle = col; x.fillRect(0, 0, 200, 120); x.fillStyle = '#222'; x.font = '700 16px Arial'; lines.forEach((l, i) => { x.font = i ? '500 14px Arial' : '700 16px Arial'; x.fillText(l, 12, 26 + i * 22); }); x.restore(); };
    note(410, 24, .03, '#fff3a8', ['Braai Friday', '16:00 on the deck', 'Bring your own meat']);
    note(406, 170, -.02, '#d6f0ff', ['Suspicious email?', 'Do not click.', 'Report it to IT', 'ext 4040']);
    note(60, 330, .015, '#ffffff', ['Fire assembly point', 'Car park, bay C']);
    note(300, 318, -.03, '#ffd8c8', ['Please wash your mug', 'Thank you!']);
    for (const [px, py] of [[200, 26], [500, 30], [500, 176], [160, 336], [400, 322]]) { x.fillStyle = '#c0392b'; x.beginPath(); x.arc(px, py, 6, 0, 7); x.fill(); }
    x.strokeStyle = '#6b4a2e'; x.lineWidth = 16; x.strokeRect(0, 0, w, h);
  });
}
function noticeBoard() {
  const o = new THREE.Group();
  o.add(texturedPlane(1.1, .77, loadSheddingTexture(), { y: 0, z: .015 }));
  const vc = new VC(); vc.box(1.14, .81, .025, 0, 0, 0, '#6b4a2e'); vc.build(o, { cast: false });
  return o;
}
let rbTex = null;
function rooibosTexture() {
  return rbTex ||= canvasTex(128, 96, (x, w, h) => {
    x.fillStyle = '#b8401f'; x.fillRect(0, 0, w, h); x.fillStyle = '#f2c14e'; x.fillRect(0, h * .62, w, h * .38);
    x.fillStyle = '#fff'; x.font = '700 22px Arial'; x.textAlign = 'center'; x.fillText('ROOIBOS', w / 2, 34); x.font = '600 13px Arial'; x.fillText('80 tea bags', w / 2, 54);
    x.fillStyle = '#7a2e14'; x.font = '600 12px Arial'; x.fillText('South African', w / 2, 82);
  });
}
function kitchenette(len = 1.8) {
  // base units, worktop with a sink, kettle, rooibos, mugs, wall cupboards and a bar fridge
  const o = new THREE.Group(), vc = new VC();
  vc.box(len, .86, .6, 0, .43, 0, '#eef0f1').box(len + .02, .04, .62, 0, .88, 0, '#2d2f33', { fin: 'gloss' });
  for (let i = 0; i < Math.round(len / .6); i++) { vc.box(.004, .76, .58, -len / 2 + (i + 1) * len / Math.round(len / .6), .45, .301, '#c9cdd1'); vc.box(.12, .015, .02, -len / 2 + (i + .5) * len / Math.round(len / .6), .8, .31, '#8a8f96', { fin: 'gloss' }); }
  vc.box(.42, .02, .36, len / 2 - .4, .905, 0, '#b8bec5', { fin: 'gloss' }).cyl(.012, .22, len / 2 - .4, 1.0, -.2, '#c9cdd2', { fin: 'gloss' });
  vc.box(len, .62, .34, 0, 1.78, -.13, '#f4f5f6').box(len + .02, .02, .36, 0, 1.47, -.13, '#2d2f33');
  // kettle and mugs
  vc.cyl(.075, .2, -len / 2 + .3, 1.0, .02, '#e9e9e9', { fin: 'gloss', seg: 16 }).cyl(.08, .02, -len / 2 + .3, .91, .02, '#222').add('tor', 0, [.12, .14, .12], [-len / 2 + .38, 1.03, .02], '#d9d9d9', { r: [0, 0, Math.PI / 2] });
  for (const [mx, c] of [[-.1, '#2e86de'], [.02, '#ffffff'], [.13, '#007749']]) vc.cyl(.04, .09, mx, .945, .12, c, { seg: 12 });
  // bar fridge on the open end
  vc.box(.55, .86, .58, len / 2 + .3, .43, 0, '#dfe3e6', { fin: 'gloss' }).box(.02, .3, .02, len / 2 + .07, .55, .3, '#8a8f96', { fin: 'gloss' });
  vc.build(o);
  const box = new THREE.Mesh(new THREE.BoxGeometry(.16, .12, .08), [0, 1, 2, 3, 4, 5].map(i => i === 4 ? new THREE.MeshStandardMaterial({ map: rooibosTexture(), roughness: .8 }) : new THREE.MeshStandardMaterial({ color: '#b8401f', roughness: .8 })));
  box.position.set(-len / 2 + .58, .96, .05); box.castShadow = true; o.add(box);
  return o;
}
function waterCooler() {
  const vc = new VC();
  vc.box(.32, 1.0, .32, 0, .5, 0, '#e8eaec').cyl(.15, .4, 0, 1.2, 0, '#7fb8e6', { fin: 'gloss', seg: 16 }).box(.08, .04, .04, 0, .82, .17, '#2e86de');
  const o = new THREE.Group(); vc.build(o); o.userData.drag = true; return o;
}
function receptionDesk(accent) {
  const o = new THREE.Group(), vc = new VC();
  vc.box(2.4, 1.08, .55, 0, .54, 0, '#efe9df').box(2.5, .04, .62, 0, 1.1, 0, '#2a2a2e', { fin: 'gloss' });
  vc.box(2.36, .06, .5, 0, .78, -.36, '#7a5a3e').box(2.4, .1, .02, 0, .2, .28, mix(accent, '#ffffff', .2), { fin: 'glow' });
  for (let i = 0; i < 12; i++) vc.box(.12, .9, .015, -1.1 + i * .2, .5, .285, i % 2 ? '#7a5a3e' : '#8a684a');
  vc.build(o);
  const sign = texturedPlane(1.2, .22, canvasTex(512, 96, (x, w, h) => { x.fillStyle = '#efe9df'; x.fillRect(0, 0, w, h); x.fillStyle = '#16233d'; x.font = '700 54px Sora, Arial'; x.textAlign = 'center'; x.fillText('Dumelang · Welcome', w / 2, 66); }), { y: .82, z: .29 });
  o.add(sign);
  return o;
}

// ---------- server room and data hall ----------
const RACK = { w: .6, h: 2.05, d: 1.0 }; // matches the rack prop in props.js
let rackFrontM = null, rackBodyM = null;
function rackMaterials() {
  rackFrontM ||= new THREE.MeshStandardMaterial({ map: tex('rack_front.jpg', { clamp: true }), emissive: '#7fe8ff', emissiveMap: tex('rack_emis.png', { srgb: false, clamp: true }), emissiveIntensity: 1.6, roughness: .5, metalness: .4 });
  rackBodyM ||= new THREE.MeshStandardMaterial({ color: '#15171b', roughness: .45, metalness: .55 });
  return { front: rackFrontM, body: rackBodyM };
}
export { rackMaterials };
// Instanced LEDs: a few hundred tiny lights, one draw call, a handful re-coloured every frame or so.
export function ledField(points) {
  if (!points.length) return null;
  const geo = new THREE.BoxGeometry(.012, .008, .004), mat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const inst = new THREE.InstancedMesh(geo, mat, points.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  const pal = ['#33ff99', '#33ff99', '#33ff99', '#4ba6ff', '#ffb020', '#33ff99'];
  points.forEach((p, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry || 0); inst.setMatrixAt(i, m.compose(p.pos, q, s)); inst.setColorAt(i, c.set(pal[i % pal.length])); });
  inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.castShadow = false; inst.receiveShadow = false;
  const base = points.map((_, i) => pal[i % pal.length]);
  let acc = 0, alarm = 0;
  inst.userData.tick = (dt, alert) => {
    acc += dt; if (acc < .12) return; acc = 0;
    const n = Math.max(1, Math.round(points.length * .08));
    for (let k = 0; k < n; k++) { const i = (Math.random() * points.length) | 0; inst.setColorAt(i, c.set(Math.random() < .35 ? '#06100a' : alert ? '#ff3344' : base[i])); }
    if (alert !== alarm) { alarm = alert; for (let i = 0; i < points.length; i++) if (i % 3 === 0) inst.setColorAt(i, c.set(alert ? '#ff3344' : base[i])); }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  };
  return inst;
}
// LED positions on a rack front, in the rack's own space (front face at +z).
export function rackLeds(n = 22) {
  const out = [];
  for (let i = 0; i < n; i++) { const y = .18 + (i / n) * (RACK.h - .32), x = i % 2 ? .2 : -.22; out.push(new THREE.Vector3(x, y, RACK.d / 2 + .004), new THREE.Vector3(x + .03, y, RACK.d / 2 + .004)); }
  return out;
}

// The data hall behind the server room's glass: contained cold aisles running away from the viewer. The hall is
// wider and deeper than the room (it is only ever seen through the glass), so it reads as a real data centre floor.
// Racks, rack fronts and LEDs are three instanced meshes, and all the containment glass is one more: four draw calls
// whatever the number of rows.
function dataHall(g, ctx, segs) {
  const { W, D, H, lowPower } = ctx;
  const z0 = -D / 2 - .2, depth = lowPower ? 7.2 : 11, zc = z0 - depth / 2, HW = W + (lowPower ? 2 : 5); // hall width
  const hallM = new THREE.MeshStandardMaterial({ color: '#2b3038', roughness: .8, emissive: '#1a2230', emissiveIntensity: .6 });
  const shell = new VC();
  shell.box(HW, .2, depth, 0, -.1, zc, '#3a3f47');
  shell.box(.2, H, depth, -HW / 2 - .1, H / 2, zc, '#23272e').box(.2, H, depth, HW / 2 + .1, H / 2, zc, '#23272e').box(HW + .4, H, .2, 0, H / 2, z0 - depth - .1, '#1f232a');
  // the wall either side of the room's glass, seen at an angle through it
  shell.box((HW - W) / 2, H, .2, -(W + HW) / 4, H / 2, z0 + .1, '#23272e').box((HW - W) / 2, H, .2, (W + HW) / 4, H / 2, z0 + .1, '#23272e');
  shell.build(g, { cast: false });
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(HW, depth), new THREE.MeshStandardMaterial({ map: tex('raised_floor.jpg', { repeat: [HW / 1.2, depth / 1.2] }), color: '#aeb6c2', roughness: .6, emissive: '#1a2230', emissiveIntensity: .5 }));
  fl.rotation.x = -Math.PI / 2; fl.position.set(0, .002, zc); g.add(fl);
  const cl = new THREE.Mesh(new THREE.PlaneGeometry(HW, depth), hallM); cl.rotation.x = Math.PI / 2; cl.position.set(0, H, zc); g.add(cl);
  // racks: pods of two rows along z, fronts facing the cold aisle between them; a hot aisle between pods
  const pod = 1.3 + 2 * RACK.d + .9, nPods = Math.max(2, Math.floor((HW - .6) / pod));
  const aisles = Array.from({ length: nPods }, (_, i) => (i - (nPods - 1) / 2) * pod);
  const per = Math.floor((depth - 2.4) / RACK.w), mats = rackMaterials();
  const bodies = [], fronts = [], leds = [];
  const bodyGeo = new THREE.BoxGeometry(RACK.d, RACK.h, RACK.w), frontGeo = new THREE.PlaneGeometry(RACK.w - .04, RACK.h - .04);
  for (const ax of aisles) for (const side of [-1, 1]) {
    const rx = ax + side * (.65 + RACK.d / 2), face = -side; // front faces the aisle
    for (let i = 0; i < per; i++) {
      const rz = z0 - .9 - i * RACK.w - RACK.w / 2;
      bodies.push(new THREE.Vector3(rx, RACK.h / 2, rz));
      fronts.push({ p: new THREE.Vector3(rx + face * (RACK.d / 2 + .003), RACK.h / 2, rz), ry: face > 0 ? Math.PI / 2 : -Math.PI / 2 });
      for (const l of rackLeds(lowPower ? 4 : 8)) leds.push({ pos: new THREE.Vector3(rx + face * (RACK.d / 2 + .006), l.y, rz + l.x * (face > 0 ? -1 : 1)), ry: face > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const bi = new THREE.InstancedMesh(bodyGeo, mats.body, bodies.length);
  bodies.forEach((p, i) => bi.setMatrixAt(i, mtx.compose(p, q.identity(), one))); bi.castShadow = false; g.add(bi);
  const fi = new THREE.InstancedMesh(frontGeo, mats.front, fronts.length);
  fronts.forEach((f, i) => fi.setMatrixAt(i, mtx.compose(f.p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.ry), one))); g.add(fi);
  const led = ledField(leds); if (led) g.add(led);
  // containment: glass doors at the near end and a translucent roof over each cold aisle (merged into one mesh),
  // overhead trays, aisle lights, air handlers on the far wall
  const vc = new VC(), roofM = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: .22, roughness: .1, depthWrite: false });
  const len = per * RACK.w, glassParts = [];
  const plane = (w, h, x, y, z, rx) => { const p = new THREE.PlaneGeometry(w, h).toNonIndexed(); p.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), one)); glassParts.push(p); };
  for (const ax of aisles) {
    const zn = z0 - .9, zf = zn - len;
    vc.box(1.3, .06, .06, ax, RACK.h + .03, zn, '#2a2e35', { fin: 'gloss' }).box(.05, RACK.h, .05, ax - .62, RACK.h / 2, zn, '#2a2e35', { fin: 'gloss' }).box(.05, RACK.h, .05, ax + .62, RACK.h / 2, zn, '#2a2e35', { fin: 'gloss' });
    vc.box(.04, RACK.h - .1, .04, ax, RACK.h / 2, zn, '#2a2e35', { fin: 'gloss' }).box(.25, .1, .01, ax - .3, 1.75, zn + .01, '#1f6fd9', { fin: 'glow' });
    plane(1.3, len, ax, RACK.h + .02, (zn + zf) / 2, -Math.PI / 2); plane(1.24, RACK.h - .06, ax, RACK.h / 2, zn + .005, 0);
    // yellow fibre runway and black ladder trays above each row
    for (const s of [-1, 1]) {
      const tx = ax + s * (.65 + RACK.d / 2);
      vc.box(.3, .1, len + .6, tx, RACK.h + .38, (zn + zf) / 2, '#e8b923').box(.4, .04, len + .6, tx, RACK.h + .72, (zn + zf) / 2, '#16181c', { fin: 'gloss' });
      for (let k = 0; k < len; k += 1.8) vc.box(.012, H - RACK.h - .72, .012, tx - .18, (H + RACK.h + .72) / 2, zn - k, '#666', { fin: 'gloss' });
    }
    for (let k = 0; k < len; k += 1.2) vc.box(.5, .02, .3, ax, H - .02, zn - .4 - k, '#ffffff', { fin: 'glow' }); // aisle lights
  }
  const merged = mergeGeometries(glassParts);
  if (merged) { merged.computeBoundingSphere(); const roof = new THREE.Mesh(merged, roofM); roof.renderOrder = 1; g.add(roof); }
  for (const p of glassParts) if (p !== merged) p.dispose();
  // air handlers (CRAH) along the far wall: cabinets in the batch, grilles in one more mesh
  const grilleM = new THREE.MeshStandardMaterial({ map: tex('grille.jpg', { repeat: [2, 2] }), color: '#d8dce2', roughness: .6, emissive: '#1a2230', emissiveIntensity: .4 });
  const grilles = [];
  const nAh = Math.floor((HW - 1.6) / 3.4) + 1;
  for (let i = 0; i < nAh; i++) { const x = (i - (nAh - 1) / 2) * 3.4;
    vc.box(1.8, 2.1, .9, x, 1.05, z0 - depth + .5, '#c9ced6');
    const gp = new THREE.PlaneGeometry(1.6, 1.2).toNonIndexed(); gp.translate(x, 1.3, z0 - depth + .96); grilles.push(gp);
  }
  const gm = grilles.length ? mergeGeometries(grilles) : null;
  if (gm) { gm.computeBoundingSphere(); g.add(new THREE.Mesh(gm, grilleM)); }
  vc.build(g, { cast: false });
  return { led };
}

// Fixtures every real server room has, placed only where the floor is free.
function serverKit(g, ctx, space) {
  const { W, D, H, R } = ctx, vc = new VC(), glow = new VC(), placed = [];
  const tryPlace = (cands, w, d, fn) => { for (const [x, z] of cands) if (space.take(x, z, w, d)) { fn(x, z); placed.push([x, z]); return true; } return false; };
  // UPS cabinets with a status display
  tryPlace([[W / 2 - .45, -D / 2 + 1.1], [-W / 2 + .45, -D / 2 + 1.1], [W / 2 - .45, D / 2 - 1.4]], .7, 1.4, (x, z) => {
    const s = x > 0 ? -1 : 1;
    for (const dz of [-.35, .35]) { vc.box(.65, 1.9, .66, x, .95, z + dz, '#2a2d33', { fin: 'gloss' }); glow.box(.01, .08, .14, x + s * .33, 1.5, z + dz, '#33ffaa'); vc.box(.012, 1.6, .5, x + s * .33, .9, z + dz, '#1d2025'); }
  });
  // CRAC unit with a grille
  tryPlace([[-W / 2 + .5, -D / 2 + 2.2], [W / 2 - .5, -D / 2 + 2.6], [-W / 2 + .5, D / 2 - 1.6]], .9, 1.8, (x, z) => {
    vc.box(.85, 2.0, 1.75, x, 1.0, z, '#d5d9df');
    const s = x > 0 ? -1 : 1, gr = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshStandardMaterial({ map: tex('grille.jpg', { repeat: [2, 2] }), color: '#e2e6ea', roughness: .6 }));
    gr.position.set(x + s * .428, 1.25, z); gr.rotation.y = s * Math.PI / 2; g.add(gr);
    glow.box(.01, .06, .18, x + s * .43, 1.88, z - .5, '#4ba6ff');
  });
  // gas suppression cylinders, red, chained to the wall, with the release panel
  tryPlace([[-W / 2 + .35, -D / 2 + .35], [W / 2 - .35, -D / 2 + .35], [-W / 2 + .35, D / 2 - .5]], .45, .7, (x, z) => {
    for (const dz of [-.18, .18]) { vc.cyl(.13, 1.35, x, .675, z + dz, '#c0262d', { fin: 'gloss', seg: 16 }).sph(.13, .1, .13, x, 1.35, z + dz, '#c0262d', { fin: 'gloss' }).cyl(.03, .12, x, 1.47, z + dz, '#b0b4ba', { fin: 'gloss' }); }
    vc.box(.04, .03, .62, x + (x < 0 ? -.12 : .12), 1.0, z, '#8a8f96');
    const xw = x < 0 ? -W / 2 + .03 : W / 2 - .03, s = x < 0 ? 1 : -1;
    vc.box(.06, .36, .26, xw, 1.55, z + .52, '#d7262f').box(.005, .08, .16, xw + s * .032, 1.62, z + .52, '#f4f4f4');
  });
  // CCTV domes, card reader by the door, fire panel
  for (const [x, z] of [[W / 2 - .5, D / 2 - .6], [-W / 2 + .5, -D / 2 + .6]]) {
    vc.cyl(.08, .03, x, H - .015, z, '#f2f2f2', { seg: 16 });
    vc.add('hemi', 0, [.13, .1, .13], [x, H - .03, z], '#111316', { r: [Math.PI, 0, 0], fin: 'gloss' });
  }
  const cable = new VC();
  // overhead ladder tray along the rack row (if there is one) and a yellow fibre duct
  const racks = ctx.racks || [];
  if (racks.length) {
    const xs = racks.map(r => r.x), zr = racks.reduce((s, r) => s + r.z, 0) / racks.length, xa = Math.min(...xs) - .5, xb = Math.max(...xs) + .5;
    cable.box(xb - xa, .04, .4, (xa + xb) / 2, 2.55, zr, '#16181c', { fin: 'gloss' }).box(xb - xa, .1, .25, (xa + xb) / 2, 2.4, zr + .45, '#e8b923');
    for (let x = xa; x <= xb; x += 1.2) cable.box(.012, H - 2.55, .012, x, (H + 2.55) / 2, zr, '#777', { fin: 'gloss' });
    for (const r of racks) for (let k = 0; k < 6; k++) cable.box(.012, 2.55 - 2.05, .012, r.x - .15 + k * .06, 2.3, r.z - .2, ['#1f6fd9', '#e8b923', '#333'][k % 3]);
  }
  // steel security door on a side wall, with a card reader and the sign everybody ignores
  for (const [side, z] of [['right', 2.3], ['left', 2.3], ['right', -2.3], ['left', -2.4]]) {
    if (!space.wallFree(side, z - .65, z + .65) || !space.free((side === 'left' ? -1 : 1) * (W / 2 - .3), z, .6, 1.2)) continue;
    const sx = side === 'left' ? -1 : 1, xw = sx * (W / 2 - .03);
    vc.box(.06, 2.2, 1.0, xw, 1.1, z, '#5a6068', { fin: 'gloss' }).box(.03, .05, .7, xw - sx * .05, 1.05, z, '#c9ced6', { fin: 'gloss' });
    vc.box(.08, 2.28, .06, xw, 1.14, z - .53, '#2a2e35').box(.08, 2.28, .06, xw, 1.14, z + .53, '#2a2e35').box(.08, .06, 1.12, xw, 2.25, z, '#2a2e35');
    vc.box(.03, .14, .09, xw - sx * .02, 1.25, z + .72, '#15171b'); glow.box(.005, .02, .02, xw - sx * .036, 1.3, z + .72, '#34d399');
    const plate = texturedPlane(.5, .16, signTexture(), { x: xw - sx * .035, y: 1.65, z, ry: -sx * Math.PI / 2 }); g.add(plate);
    space.wallUse(side, z - .65, z + .8); break;
  }
  vc.build(g); glow.build(g, { cast: false }); cable.build(g, { cast: false });
}
let signTex = null;
function signTexture() {
  return signTex ||= canvasTex(320, 102, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0392b'; x.fillRect(0, 0, w, 30); x.fillStyle = '#fff'; x.font = '700 20px Arial'; x.textAlign = 'center'; x.fillText('RESTRICTED AREA', w / 2, 22); x.fillStyle = '#222'; x.font = '600 16px Arial'; x.fillText('Authorised personnel only', w / 2, 58); x.fillText('Swipe your own card. No tailgating.', w / 2, 84); });
}

// The SOC video wall: one tidy grid of 16:9 panels on the back wall. room.js gives the course's own screens their
// cells first (they stay game props); the rest of the cells get dashboards. Nothing overlaps.
export function socGrid(W, H, { cols = 4, rows = 2, cx = -.5 } = {}) {
  const w = 1.84, h = 1.035, gap = .06, base = .85, cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ col: c, row: r, w, h, x: cx + (c - (cols - 1) / 2) * (w + gap), y: base + h / 2 + r * (h + gap) });
  // course screens take the middle of the wall first, top row first
  const order = [[1, 1], [2, 1], [1, 0], [2, 0], [0, 1], [3, 1], [0, 0], [3, 0]];
  cells.sort((a, b) => order.findIndex(([c, r]) => c === a.col && r === a.row) - order.findIndex(([c, r]) => c === b.col && r === b.row));
  return { cells, frame: { x: cx, y: base + rows * (h + gap) / 2 - gap / 2, w: cols * (w + gap) + .1, h: rows * (h + gap) + .06 } };
}
function videoWall(g, ctx) {
  const { D } = ctx, grid = ctx.socGrid;
  if (!grid) return null;
  const vc = new VC(), mats = [0, 1, 2, 3, 4, 5].map(k => new THREE.MeshBasicMaterial({ map: dashTexture(k), toneMapped: false }));
  // one dark mounting frame behind the whole wall, a thin status strip under it
  vc.box(grid.frame.w, grid.frame.h, .05, grid.frame.x, grid.frame.y, -D / 2 + .025, '#090b0e', { fin: 'gloss' });
  vc.box(grid.frame.w - .1, .02, .02, grid.frame.x, grid.frame.y - grid.frame.h / 2 - .04, -D / 2 + .04, '#1f6fd9', { fin: 'glow' });
  const free = ctx.socCells || [];
  free.forEach((c, i) => {
    vc.box(c.w + .02, c.h + .02, .02, c.x, c.y, -D / 2 + .055, '#050607', { fin: 'gloss' });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.h), mats[i % mats.length]); s.position.set(c.x, c.y, -D / 2 + .067); g.add(s);
  });
  vc.build(g, { cast: false });
  return mats;
}
const dashTexs = [];
function dashTexture(k) {
  return dashTexs[k] ||= canvasTex(512, 288, (x, w, h) => {
    x.fillStyle = '#071226'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(80,140,220,.14)';
    for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    x.fillStyle = '#0d1d38'; x.fillRect(0, 0, w, 34);
    x.fillStyle = '#9cc4ff'; x.font = '700 18px Arial';
    const title = ['THREAT MAP · ZA', 'ALERTS / HOUR', 'OPEN INCIDENTS', 'EMAIL GATEWAY', 'IDENTITY · SIGN-INS', 'PATCH COMPLIANCE'][k]; x.fillText(title, 14, 23);
    x.fillStyle = '#34d399'; x.beginPath(); x.arc(w - 18, 17, 5, 0, 7); x.fill();
    x.save(); x.translate(0, 20); x.scale(512 / 384, (288 - 20) / 220);
    if (k === 0) { x.strokeStyle = '#03d9cc'; x.lineWidth = 2; x.beginPath(); [[60, 60], [150, 50], [250, 70], [300, 120], [250, 190], [140, 200], [70, 160], [50, 110]].forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.stroke(); for (const [a, b, c] of [[200, 90, '#ff4a5c'], [110, 170, '#ffb020'], [270, 150, '#ff4a5c'], [160, 120, '#34d399']]) { x.fillStyle = c; x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); x.strokeStyle = c; x.beginPath(); x.arc(a, b, 14, 0, 7); x.stroke(); } }
    if (k === 1) { x.strokeStyle = '#ffb020'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 24; i++) { const y = 180 - (Math.sin(i * .7) * 30 + 60 + (i === 17 ? 70 : 0)); i ? x.lineTo(14 + i * 15, y) : x.moveTo(14, y); } x.stroke(); }
    if (k === 2) { x.font = '600 14px Arial'; ['P1  Ransomware note · finance share', 'P2  MFA fatigue · 14 pushes', 'P2  Lookalike domain registered', 'P3  USB found in parking', 'P3  Phish reported x6'].forEach((l, i) => { x.fillStyle = i === 0 ? '#ff4a5c' : i < 3 ? '#ffb020' : '#9fb6d8'; x.fillText(l, 14, 56 + i * 32); }); }
    if (k === 3) { for (let i = 0; i < 12; i++) { const v = 30 + ((i * 37) % 90); x.fillStyle = i === 9 ? '#ff4a5c' : '#1e6fd9'; x.fillRect(16 + i * 29, 200 - v, 20, v); } x.fillStyle = '#34d399'; x.font = '700 30px Arial'; x.fillText('98.7%', 250, 60); x.font = '600 12px Arial'; x.fillText('blocked', 262, 80); }
    if (k === 4) { x.font = '600 14px Arial'; [['Sign-ins today', '4 812', '#9fb6d8'], ['MFA challenges', '1 207', '#9fb6d8'], ['Impossible travel', '3', '#ffb020'], ['Risky users', '2', '#ff4a5c'], ['Blocked legacy auth', '61', '#34d399']].forEach(([a, b, c], i) => { x.fillStyle = '#9fb6d8'; x.fillText(a, 14, 56 + i * 32); x.fillStyle = c; x.textAlign = 'right'; x.fillText(b, 360, 56 + i * 32); x.textAlign = 'left'; }); }
    if (k === 5) { x.lineWidth = 16; for (const [cx, v, c, l] of [[80, .94, '#34d399', 'Servers'], [190, .81, '#ffb020', 'Laptops'], [300, .67, '#ff4a5c', 'Phones']]) { x.strokeStyle = '#1a2a48'; x.beginPath(); x.arc(cx, 110, 42, 0, 7); x.stroke(); x.strokeStyle = c; x.beginPath(); x.arc(cx, 110, 42, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2); x.stroke(); x.fillStyle = '#e8f0ff'; x.font = '700 18px Arial'; x.textAlign = 'center'; x.fillText(Math.round(v * 100) + '%', cx, 116); x.fillStyle = '#9fb6d8'; x.font = '600 13px Arial'; x.fillText(l, cx, 180); x.textAlign = 'left'; } }
    x.restore();
  });
}

const named = (o, n) => { o.name = n; return o; };

// Boardrooms: a timber slat feature wall.
function slats(g, ctx, side) {
  const { W, D, H, space } = ctx, sx = side === 'left' ? -1 : 1, vc = new VC();
  let n = 0;
  for (let z = -D / 2 + .3; z < D / 2 - .3; z += .11) {
    if (!space.wallFree(side, z - .06, z + .06)) continue;
    vc.box(.035, H - .14, .045, sx * (W / 2 - .02), H / 2, z, n % 3 ? '#8a6544' : '#7a5838'); n++;
  }
  if (n) vc.build(g, { cast: false });
}
// Taxi rank shelter and an informal trader's stall: the street outside the lobby.
function rankShelter(g, ctx, space) {
  const { W, D } = ctx, vc = new VC();
  const x0 = -W / 2 + .1, x1 = -.4, z0 = -D / 2 + .2, z1 = .7;
  for (const [x, z] of [[x0 + .1, z0 + .1], [x1, z0 + .1], [x0 + .1, z1], [x1, z1]]) vc.cyl(.05, 2.75, x, 1.375, z, '#2f6f4f', { fin: 'gloss', seg: 10 });
  const len = z1 - z0 + .5;
  for (let x = x0; x <= x1 + .05; x += .16) vc.box(.12, .03, len, x, 2.8 + (x - x0) * .05, (z0 + z1) / 2, '#a9b1b8', { fin: 'gloss' });
  vc.box(x1 - x0 + .2, .1, .1, (x0 + x1) / 2, 2.74, z1, '#2f6f4f').box(x1 - x0 + .2, .1, .1, (x0 + x1) / 2, 2.74, z0 + .1, '#2f6f4f');
  // bollards and kerb paint
  for (let x = x1 + .6; x < W / 2 - .4; x += 1.1) if (space.free(x, D / 2 - .5, .2, .2)) vc.cyl(.07, .7, x, .35, D / 2 - .5, '#e8b923', { seg: 10 });
  vc.box(W, .012, .12, 0, .006, D / 2 - .25, '#e8e8e8');
  const o = new THREE.Group(); vc.build(o); g.add(o);
  return o;
}
function hawkerStall() {
  // fruit, sweets and airtime on a trestle under a big umbrella
  const vc = new VC();
  vc.box(1.2, .05, .6, 0, .78, 0, '#c8a46a');
  for (const [x, z] of [[-.55, -.25], [.55, -.25], [-.55, .25], [.55, .25]]) vc.cyl(.02, .78, x, .39, z, '#555', { seg: 6 });
  for (let i = 0; i < 3; i++) { vc.box(.34, .14, .26, -.38 + i * .38, .88, -.08, ['#2e86de', '#e74c3c', '#27ae60'][i]); for (let k = 0; k < 6; k++) vc.sph(.04, .04, .04, -.48 + i * .38 + (k % 3) * .08, .98, -.14 + Math.floor(k / 3) * .1, ['#f39c12', '#c0392b', '#f1c40f'][i], { seg: 8 }); }
  vc.box(.3, .2, .02, .35, .95, .2, '#f4f4f4');
  vc.cyl(.018, 2.1, .62, 1.05, .1, '#ddd', { seg: 6 });
  for (let i = 0; i < 8; i++) vc.add('cone', 3, [1.9, .4, 1.9], [.62, 2.18, .1], i % 2 ? '#e74c3c' : '#f5f5f5', { r: [0, i * Math.PI / 4, 0] });
  vc.box(.4, .45, .4, -.9, .225, .3, '#3a5a8a');
  const o = new THREE.Group(); vc.build(o); o.userData.drag = true; return o;
}
// Cafe: pendant lights over the tables and a chalkboard menu with local favourites.
function pendant(y = 2.25) {
  const vc = new VC(), H = 3.4;
  vc.cyl(.006, H - y - .12, 0, (H + y + .12) / 2, 0, '#111', { seg: 4 });
  vc.add('cone', 16, [.34, .2, .34], [0, y + .06, 0], '#1d1d1f', { fin: 'gloss' });
  vc.sph(.05, .05, .05, 0, y - .02, 0, '#ffd59a', { fin: 'glow' });
  const o = new THREE.Group(); vc.build(o, { cast: false }); return o;
}
let menuTex = null;
function menuTexture() {
  return menuTex ||= canvasTex(384, 512, (x, w, h) => {
    x.fillStyle = '#1f2522'; x.fillRect(0, 0, w, h); x.strokeStyle = '#6b4a2e'; x.lineWidth = 18; x.strokeRect(0, 0, w, h);
    x.fillStyle = '#f4f1e8'; x.font = '700 40px Georgia, serif'; x.textAlign = 'center'; x.fillText('Today', w / 2, 70);
    x.font = '500 24px Georgia, serif'; x.textAlign = 'left';
    [['Flat white', 'R34'], ['Red cappuccino', 'R38'], ['Rooibos chai', 'R36'], ['Vetkoek & mince', 'R55'], ['Koeksister', 'R18'], ['Toasted cheese', 'R48']].forEach(([a, b], i) => { x.fillText(a, 34, 140 + i * 52); x.textAlign = 'right'; x.fillText(b, w - 34, 140 + i * 52); x.textAlign = 'left'; });
    x.fillStyle = '#ffd166'; x.font = 'italic 20px Georgia, serif'; x.fillText('Free Wi-Fi: ask for the code', 34, h - 40);
  });
}
// Studio: two softboxes on stands and a neon line on the wall.
function softbox() {
  const vc = new VC();
  for (let i = 0; i < 3; i++) { const a = i * 2.09; vc.cyl(.012, .9, Math.sin(a) * .25, .4, Math.cos(a) * .25, '#222', { r: [Math.cos(a) * .55, 0, -Math.sin(a) * .55], seg: 5 }); }
  vc.cyl(.015, 1.2, 0, 1.3, 0, '#222', { seg: 6 }).box(.7, .5, .3, 0, 2.0, 0, '#141414').box(.66, .46, .01, 0, 2.0, .155, '#fffaf0', { fin: 'glow' });
  const o = new THREE.Group(); vc.build(o); o.userData.drag = true; return o;
}
let neonTex = null;
function neonTexture(color) {
  return neonTex ||= canvasTex(512, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.font = 'italic 700 64px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = color; x.shadowBlur = 24; x.fillStyle = color; x.fillText('make it lekker', w / 2, h / 2); x.shadowBlur = 8; x.fillStyle = '#fff'; x.fillText('make it lekker', w / 2, h / 2);
  });
}

// ---------- furniture the room builder asks for ----------
// A NOC bench for the server rooms: one long operator desk against a side wall (worktop, modesty panel, cable
// tray, monitor arm rail), so the operators sit along the wall and the floor in front of the glass stays open.
export function nocBench(len = 3) {
  const o = new THREE.Group(), vc = new VC();
  vc.box(len, .04, .8, 0, .73, 0, '#d9d4cb').box(len, .02, .8, 0, .705, 0, '#2a2d33');
  for (const x of [-len / 2 + .05, len / 2 - .05]) vc.box(.06, .71, .74, x, .355, 0, '#2a2d33', { fin: 'gloss' });
  if (len > 2.2) vc.box(.06, .71, .74, 0, .355, 0, '#2a2d33', { fin: 'gloss' });
  vc.box(len - .1, .42, .02, 0, .48, -.36, '#3a3e46');                 // modesty panel
  vc.box(len - .2, .08, .12, 0, .62, -.3, '#1c1f24', { fin: 'gloss' });  // cable tray
  vc.box(len - .1, .05, .05, 0, .78, -.36, '#8a8f96', { fin: 'gloss' }); // monitor arm rail
  vc.build(o);
  o.userData.surfaceH = .75; return o;
}
// A small round side table (bistro height), for a phone, laptop or desk phone that has no desk near it.
export function sideTable() {
  const o = new THREE.Group(), vc = new VC();
  vc.cyl(.3, .03, 0, .735, 0, '#b08a5e', { seg: 28 }).cyl(.302, .012, 0, .716, 0, '#3a2c1e', { seg: 28 });
  vc.cyl(.025, .7, 0, .37, 0, '#1c1f24', { fin: 'gloss', seg: 10 }).cyl(.22, .02, 0, .01, 0, '#1c1f24', { fin: 'gloss', seg: 24 });
  vc.build(o);
  o.userData.surfaceH = .75; return o;
}

// The front of the room, closed for the walk-through tour only: course cameras look in from this side, so it is
// open the rest of the time. A plaster wall with a glazed section and a pair of glass doors onto a corridor, the
// corridor beyond (floor, far wall with prints, ceiling), wide enough to cover the side corridor too.
export function frontWall({ W, D, H, R, wallM, accent = '#03d9cc' }) {
  const o = new THREE.Group(); o.name = 'tour-front-wall';
  const ext = 1.9, X0 = -W / 2 - ext, X1 = W / 2 + ext, zf = D / 2 + .1, gw = 4.4, gx0 = -gw / 2, gx1 = gw / 2, gTop = H - .42;
  const wm = wallM || new THREE.MeshStandardMaterial({ color: R?.wall || '#e9edf2', roughness: .9 });
  const solid = (a, b) => { const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, H, .2), wm); m.position.set((a + b) / 2, H / 2, zf); m.receiveShadow = true; o.add(m); };
  solid(X0, gx0); solid(gx1, X1);
  const head = new THREE.Mesh(new THREE.BoxGeometry(gw, H - gTop, .2), wm); head.position.set(0, (H + gTop) / 2, zf); o.add(head);
  const vc = new VC(), glow = new VC();
  // glazing: aluminium frame, mullions, a pair of glass doors in the middle with push bars and a card reader
  vc.box(gw, .06, .12, 0, gTop, D / 2 + .05, '#1c1f24', { fin: 'gloss' }).box(gw, .07, .12, 0, .035, D / 2 + .05, '#1c1f24', { fin: 'gloss' });
  for (const x of [gx0, -1.5, -.75, 0, .75, 1.5, gx1]) vc.box(.06, gTop, .1, x, gTop / 2, D / 2 + .05, '#1c1f24', { fin: 'gloss' });
  vc.box(1.5, .05, .1, 0, 2.3, D / 2 + .05, '#1c1f24', { fin: 'gloss' });                 // door head
  for (const x of [-.12, .12]) vc.box(.03, .7, .04, x, 1.05, D / 2 - .02, '#c9ced6', { fin: 'gloss' }); // pull handles
  vc.box(.09, .14, .03, gx1 + .25, 1.25, D / 2 - .02, '#15171b'); glow.box(.02, .02, .01, gx1 + .25, 1.3, D / 2 - .04, '#34d399');
  vc.box(.08, .12, .02, gx0 - .3, 1.2, D / 2 - .01, '#f2f2f2');                            // light switch
  // skirting on the inside face
  vc.box(X1 - X0, .1, .03, 0, .05, D / 2 - .015, shadeHex(R?.wall || '#e9edf2', .7));
  // corridor: floor, far wall, end walls (all inside one batch), its own ceiling, two prints and a plant
  const cd = 2.0, zc = D / 2 + .2 + cd / 2, zfar = D / 2 + .2 + cd;
  vc.box(X1 - X0, .2, cd, 0, -.1, zc, '#8d8a84');
  vc.box(X1 - X0, H, .15, 0, H / 2, zfar + .075, mix(R?.wall || '#e9edf2', '#f2efe9', .5));
  vc.box(.15, H, cd, X0 - .075, H / 2, zc, '#d9d6cf').box(.15, H, cd, X1 + .075, H / 2, zc, '#d9d6cf');
  for (const x of [-1.3, 1.4]) vc.box(1.18, .86, .03, x, 1.55, zfar - .015, '#16130f');
  vc.build(o, { cast: false }); glow.build(o, { cast: false });
  const glassM = new THREE.MeshStandardMaterial({ color: '#c9d6de', roughness: .05, metalness: .1, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(gw, gTop - .07), glassM); glass.position.set(0, (gTop + .07) / 2, D / 2 + .05); glass.renderOrder = 2; o.add(glass);
  const band = texturedPlane(gw, .3, shweshweTexture(), { x: 0, y: 1.3, z: D / 2 + .04, basic: true, transparent: true, opacity: .85, side: THREE.DoubleSide }); o.add(band);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, cd), new THREE.MeshStandardMaterial({ color: '#f4f4f2', emissive: '#fff4e0', emissiveIntensity: .35 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, zc); o.add(ceil);
  for (const [x, k] of [[-1.3, 0], [1.4, 1]]) o.add(texturedPlane(1.1, .78, artTexture(k), { x, y: 1.55, z: zfar - .032, ry: Math.PI }));
  const st = strelitzia(.9); st.position.set(X1 - .6, 0, zc); o.add(st);
  // the room's name on the inside of the door head, in the course colour
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .03), new THREE.MeshBasicMaterial({ color: accent, toneMapped: false })); strip.position.set(0, 2.36, D / 2 - .005); strip.rotation.y = Math.PI; o.add(strip);
  o.traverse(m => { if (m.isMesh) m.castShadow = false; });
  return o;
}

// ---------- build ----------
// ctx: { g, W, D, H, R, course, type, space, wallM, lowPower }. Returns { panelM, tick, glassWalls }.
export function buildShell(ctx) {
  const { g, W, D, H, R, course, type, space } = ctx;
  ctx.view = viewFor(course.id, R.sky);
  ctx.wallM ||= wallMaterial(R, type);
  const out = { panelM: null, ticks: [], back: null };
  const bw = backWall(g, ctx); out.back = bw.wall;
  out.panelM = ceiling(g, ctx);
  // skirting and the bulkhead line
  const trim = new VC(), tcol = shadeHex(R.wall, .7);
  trim.box(W, .1, .03, 0, .05, -D / 2 + .015, tcol).box(.03, .1, D, -W / 2 + .015, .05, 0, tcol).box(.03, .1, D, W / 2 - .015, .05, 0, tcol);
  trim.build(g, { cast: false });
  // side walls: one may become a glass partition with a corridor beyond, the other gets acoustic panels
  const officey = ['office', 'callcentre', 'boardroom', 'lab', 'studio', 'hub'].includes(type);
  const leftFree = space.walls.left.length === 0, rightFree = space.walls.right.length === 0;
  const glassOn = officey && !ctx.lowPower ? (leftFree ? 'left' : rightFree ? 'right' : null) : null;
  out.glassSide = ctx.glassSide = glassOn;
  for (const side of ['left', 'right']) {
    const sx = side === 'left' ? -1 : 1;
    if (side === glassOn) { glassSide(g, ctx, side); continue; }
    const m = new THREE.Mesh(new THREE.BoxGeometry(.2, H, D), ctx.wallM); m.position.set(sx * (W / 2 + .1), H / 2, 0); m.receiveShadow = true; m.castShadow = true; g.add(m);
    // boardrooms get a timber slat wall; rooms full of voices (call centre, studio, lab, SOC, collaboration hub) get felt panels
    if (type === 'boardroom') slats(g, ctx, side); else if (['callcentre', 'studio', 'lab', 'soc', 'hub'].includes(type)) acoustic(g, ctx, side, course.accent);
  }
  if (type === 'soc') videoWall(g, ctx);
  return out;
}

// Dress the free space, after the course's own props are placed. Returns objects the learner may move in tour mode.
export function dress(ctx) {
  const { g, W, D, H, type, space, course } = ctx, drag = [];
  const put = (o, x, z, ry = 0) => { o.position.set(x, 0, z); o.rotation.y = ry; g.add(o); if (o.userData.drag) drag.push(o); return o; };
  const corner = [[-W / 2 + .45, -D / 2 + .45], [W / 2 - .45, -D / 2 + .45], [-W / 2 + .45, D / 2 - .7], [W / 2 - .45, D / 2 - .7]];
  if (type === 'server') { serverKit(g, ctx, space); return drag; }
  const warm = !['soc', 'vault', 'street'].includes(type);
  // room.dress in data.js turns the generic dressing on piece by piece for rooms that have their own set
  const opt = ctx.R.dress || null, on = (k, dflt) => (opt ? Boolean(opt[k]) : dflt);
  // strelitzia in a free corner (two in bigger rooms)
  let n = 0; const nPlants = opt ? opt.plants || 0 : 2; for (const [x, z] of corner) if (n < nPlants && space.take(x, z, .55, .55)) { put(named(strelitzia(.95 + n * .1), 'strelitzia'), x, z, n * 1.3); n++; }
  // the flag on its pole near the back
  if (on('flag', ['boardroom', 'lobby', 'office', 'soc', 'vault', 'lab'].includes(type)))
    for (const [x, z] of [[W / 2 - .4, -D / 2 + 1.25], [-W / 2 + .4, -D / 2 + 1.25], [W / 2 - .4, 0], [-W / 2 + .4, 0]]) if (space.take(x, z, .4, .4)) { put(named(flagPole(), 'flag'), x, z, x < 0 ? 0 : Math.PI); break; }
  // notice board with the load shedding schedule on a free stretch of side wall
  if (on('notice', (warm || type === 'vault') && type !== 'studio' && type !== 'cafe')) {
    for (const [side, z] of [['left', -1.2], ['right', -1.2], ['left', 1.0], ['right', 1.0], ['left', 0], ['right', 0]]) {
      if (ctx.glassSide === side || !space.wallFree(side, z - .6, z + .6)) continue;
      const sx = side === 'left' ? -1 : 1, nb = named(noticeBoard(), 'loadshedding-board');
      nb.position.set(sx * (W / 2 - .02), 1.55, z); nb.rotation.y = -sx * Math.PI / 2; g.add(nb); space.wallUse(side, z - .6, z + .6); break;
    }
  }
  // kitchenette with kettle and rooibos along a side wall
  if (on('kitchen', ['office', 'callcentre', 'home', 'lab', 'studio'].includes(type))) {
    for (const [side, z] of [['right', -1.9], ['left', -1.9], ['right', 1.6], ['left', 1.6]]) {
      if (ctx.glassSide === side) continue;
      const sx = side === 'left' ? -1 : 1, x = sx * (W / 2 - .32);
      if (!space.wallFree(side, z - 1.25, z + 1.25) || !space.free(x, z, .62, 2.5)) continue;
      const k = named(kitchenette(1.8), 'kitchenette'); k.position.set(x, 0, z); k.rotation.y = -sx * Math.PI / 2; g.add(k);
      space.take(x, z, .62, 2.5); space.wallUse(side, z - 1.25, z + 1.25); break;
    }
  }
  // water cooler
  if (on('cooler', ['office', 'callcentre', 'lobby'].includes(type))) for (const [x, z] of [[W / 2 - .35, D / 2 - 1.6], [-W / 2 + .35, D / 2 - 1.6], [W / 2 - .35, 1.0]]) if (space.take(x, z, .4, .4)) { put(named(waterCooler(), 'watercooler'), x, z); break; }
  // reception desk for the lobby
  if (type === 'lobby' && on('reception', true)) for (const [x, z] of [[-2.2, -2.5], [2.2, -2.6], [-1.6, -1.8]]) if (space.take(x, z, 2.6, .8)) { const rd = named(receptionDesk(course.accent), 'reception'); rd.position.set(x, 0, z); g.add(rd); break; }
  if (type === 'lobby' && on('reception', true)) for (const [x, z] of [[2.4, 1.6], [-3.6, -.6]]) if (!g.getObjectByName('reception') && space.take(x, z, 2.6, .8)) { const rd = named(receptionDesk(course.accent), 'reception'); rd.position.set(x, 0, z); g.add(rd); break; }
  if (type === 'street' && on('street', true)) {
    named(rankShelter(g, ctx, space), 'taxi-rank-shelter');
    for (const [x, z] of [[3.7, 1.9], [3.6, -.6], [-3.6, 2.2]]) if (space.take(x, z, 1.4, 1.0)) { put(named(hawkerStall(), 'hawker-stall'), x, z, x > 0 ? -Math.PI / 2 : Math.PI / 2); break; }
  }
  if (type === 'cafe' && on('cafe', true)) {
    (ctx.surfaces || []).slice(0, 3).forEach(s => { const p = named(pendant(), 'pendant'); p.position.set((s.box.min.x + s.box.max.x) / 2, 0, (s.box.min.z + s.box.max.z) / 2); g.add(p); });
    for (const [side, z] of [['right', -.6], ['left', .6], ['right', 1.2], ['left', -1.8]]) {
      if (ctx.glassSide === side || !space.wallFree(side, z - .45, z + .45)) continue;
      const sx = side === 'left' ? -1 : 1, m = texturedPlane(.66, .88, menuTexture(), { x: sx * (W / 2 - .02), y: 1.6, z, ry: -sx * Math.PI / 2 });
      m.name = 'menu-board'; g.add(m); space.wallUse(side, z - .45, z + .45); break;
    }
  }
  if (type === 'studio' && on('studio', true)) {
    let k = 0; for (const [x, z, r] of [[-3.4, -1.2, .6], [3.4, 1.6, -2.2], [3.6, -1.6, -.8], [-3.6, 1.2, 2.4]]) if (k < 2 && space.take(x, z, .7, .7)) { put(named(softbox(), 'softbox'), x, z, r); k++; }
    for (const [side, z] of [['left', -1.5], ['right', -1.5], ['left', .8], ['right', .8]]) {
      if (ctx.glassSide === side || !space.wallFree(side, z - .8, z + .8)) continue;
      const sx = side === 'left' ? -1 : 1, m = texturedPlane(1.6, .4, neonTexture(course.accent), { x: sx * (W / 2 - .03), y: 2.3, z, ry: -sx * Math.PI / 2, basic: true, transparent: true });
      m.name = 'neon'; g.add(m); space.wallUse(side, z - .8, z + .8); break;
    }
  }
  // proteas and spekboom on free desk and table tops
  const tops = on('tops', true) ? (ctx.surfaces || []).slice(0, opt?.topsN || 4) : [];
  tops.forEach((s, i) => {
    const o = i % 2 === 0 ? named(protea(), 'protea') : named(spekboom(), 'spekboom'), b = s.box, k = .16;
    for (const [x, z] of [[b.max.x - k, b.min.z + k], [b.min.x + k, b.min.z + k], [b.max.x - k, b.max.z - k], [b.min.x + k, b.max.z - k]]) {
      if (!ctx.topFree(x, z, .14)) continue;
      o.position.set(x, s.y, z); g.add(o); ctx.topTake(x, z, .14); break;
    }
  });
  // a spekboom on the floor by the window in warm rooms
  if (on('spek', warm)) for (const x of [-1.2, 1.4, -3, 3]) if (space.take(x, -D / 2 + .35, .3, .3)) { put(named(spekboom(), 'spekboom'), x, -D / 2 + .35); break; }
  return drag;
}

// ---------- vehicles (real sizes: a sedan is 4.5 m long and 1.45 m tall next to a 1.7 m person) ----------
// One merged mesh per finish. The front of the vehicle points to +z; turn it with rotation.y.
function wheels(vc, xs, zs, r = .32, w = .22) {
  for (const x of xs) for (const z of zs) {
    vc.cyl(r, w, x, r, z, '#16171a', { r: [0, 0, Math.PI / 2], seg: 16 });
    vc.cyl(r * .55, w + .01, x, r, z, '#9aa0a8', { r: [0, 0, Math.PI / 2], seg: 12, fin: 'gloss' });
  }
}
export function car({ color = '#c9ccd1', style = 'sedan' } = {}) {
  const vc = new VC(), glow = new VC(), W = style === 'hatch' ? 1.72 : 1.8, L = style === 'hatch' ? 3.9 : style === 'bakkie' ? 5.3 : 4.6;
  const glass = '#1d2733', trim = '#1b1d21', clear = .2;
  // lower body with bumpers, wheel arches suggested by a dark sill
  vc.box(W, .55, L - .2, 0, clear + .3, 0, color, { fin: 'gloss' });
  vc.box(W + .02, .16, .22, 0, clear + .14, L / 2 - .12, trim).box(W + .02, .16, .22, 0, clear + .14, -L / 2 + .12, trim);
  vc.box(W + .01, .08, L - 1.4, 0, clear + .06, 0, trim);
  const wx = W / 2 - .2, wz = L / 2 - (style === 'bakkie' ? .95 : .8);
  wheels(vc, [-wx, wx], [-wz, wz]);
  if (style === 'bakkie') {
    // double cab bakkie: cab at the front, open load bin at the back
    const cz = .55, cl = 2.3;
    vc.box(W - .08, .55, cl, 0, clear + .85, cz, color, { fin: 'gloss' }).box(W - .1, .5, cl - .3, 0, clear + .87, cz, glass, { fin: 'gloss' });
    vc.box(W - .14, .5, .05, 0, clear + .85, cz + cl / 2 + .02, glass, { r: [-.5, 0, 0], fin: 'gloss' });
    vc.box(W - .02, .06, cl + .02, 0, clear + 1.14, cz, color, { fin: 'gloss' });
    const bl = L - cl - 1.0, bz = cz - cl / 2 - bl / 2 - .05;
    for (const s of [-1, 1]) vc.box(.06, .42, bl, s * (W / 2 - .03), clear + .78, bz, color, { fin: 'gloss' });
    vc.box(W, .42, .06, 0, clear + .78, bz - bl / 2, color, { fin: 'gloss' }).box(W - .12, .02, bl, 0, clear + .58, bz, '#2a2c30');
    vc.box(W - .3, .07, .06, 0, clear + 1.25, cz - cl / 2 + .1, '#2a2c30'); // roll bar
  } else {
    // glasshouse: roof, pillars and tinted windows; a hatch has a short, steep tail
    const cl = style === 'hatch' ? 2.0 : 2.25, cz = style === 'hatch' ? -.35 : -.2, ch = .5, y0 = clear + .57;
    vc.box(W - .14, ch, cl, 0, y0 + ch / 2, cz, glass, { fin: 'gloss' });
    vc.box(W - .1, .05, cl - .25, 0, y0 + ch + .02, cz - .05, color, { fin: 'gloss' });
    vc.box(W - .16, ch * 1.05, .05, 0, y0 + ch / 2, cz + cl / 2 + .18, glass, { r: [-.85, 0, 0], fin: 'gloss' });
    vc.box(W - .16, ch * 1.05, .05, 0, y0 + ch / 2, cz - cl / 2 - (style === 'hatch' ? .02 : .2), glass, { r: [style === 'hatch' ? .25 : .9, 0, 0], fin: 'gloss' });
    for (const s of [-1, 1]) { vc.box(.05, ch, .06, s * (W / 2 - .08), y0 + ch / 2, cz, color); vc.box(.12, .08, .16, s * (W / 2 + .03), y0 + .08, cz + cl / 2 - .05, trim); }
  }
  glow.box(.32, .1, .02, -W / 2 + .3, clear + .45, L / 2 - .09, '#fff3d6').box(.32, .1, .02, W / 2 - .3, clear + .45, L / 2 - .09, '#fff3d6');
  glow.box(.3, .1, .02, -W / 2 + .3, clear + .47, -L / 2 + .09, '#c0262d').box(.3, .1, .02, W / 2 - .3, clear + .47, -L / 2 + .09, '#c0262d');
  vc.box(.5, .12, .01, 0, clear + .2, -L / 2 + .005, '#f2f2ee'); // number plate
  const o = new THREE.Group(); vc.build(o); glow.build(o, { cast: false }); o.userData.size = new THREE.Vector3(W, 1.45, L); return o;
}
// The minibus taxi of every South African rank: a white 16 seater with a short nose and a window band.
export function minibus({ stripe = '#d6342c' } = {}) {
  const vc = new VC(), glow = new VC(), W = 1.9, L = 5.4, clear = .2;
  vc.box(W, 1.75, L - .9, 0, clear + .95, -.35, '#f1f2ef', { fin: 'gloss' });
  vc.box(W - .02, .75, .95, 0, clear + .5, L / 2 - .5, '#f1f2ef', { fin: 'gloss' });   // nose
  vc.box(W - .1, .85, .05, 0, clear + 1.32, L / 2 - 1.0, '#1d2733', { r: [-.45, 0, 0], fin: 'gloss' }); // windscreen
  for (const s of [-1, 1]) vc.box(.02, .52, L - 1.9, s * (W / 2 + .005), clear + 1.4, -.55, '#1d2733', { fin: 'gloss' });
  vc.box(W - .3, .5, .02, 0, clear + 1.3, -L / 2 + .45 - .01, '#1d2733', { fin: 'gloss' });
  for (const s of [-1, 1]) vc.box(.012, .12, L - 1.2, s * (W / 2 + .007), clear + .9, -.2, stripe);
  vc.box(W + .02, .18, .2, 0, clear + .12, L / 2 - .05, '#2a2c30').box(W + .02, .18, .2, 0, clear + .12, -L / 2 + .55, '#2a2c30');
  vc.box(W - .3, .06, L - 2, 0, clear + 1.86, -.4, '#5a5f66'); // roof rails
  wheels(vc, [-W / 2 + .2, W / 2 - .2], [L / 2 - 1.0, -L / 2 + 1.45], .33, .22);
  glow.box(.3, .12, .02, -W / 2 + .3, clear + .55, L / 2 + .01, '#fff3d6').box(.3, .12, .02, W / 2 - .3, clear + .55, L / 2 + .01, '#fff3d6');
  glow.box(.12, .3, .02, -W / 2 + .12, clear + .8, -L / 2 + .44, '#c0262d').box(.12, .3, .02, W / 2 - .12, clear + .8, -L / 2 + .44, '#c0262d');
  const o = new THREE.Group(); vc.build(o); glow.build(o, { cast: false }); o.userData.size = new THREE.Vector3(W, 2.1, L); return o;
}

// ---------- outside the glass: a car park or a street, at real scale ----------
// Used instead of the shallow light well when the course's story happens partly outside (room.outside in data.js):
// 'carpark' (bays, palisade fence, boom gate and guard hut), 'boom' (the visitor parking entrance) and 'street'
// (pavement, road and a taxi rank across it). The city view stands far behind, the sky over it.
const SKYTOP = { morning: '#8db9e6', day: '#6aa6e6', golden: '#9db0d0', dusk: '#3a3c78', night: '#0a1022' };
function groundText(text, w = 256, h = 128) {
  return canvasTex(w, h, (x) => { x.clearRect(0, 0, w, h); x.fillStyle = 'rgba(245,245,240,.92)'; x.font = '800 84px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 4); });
}
function exterior(g, ctx) {
  const { W, D, H, R, lowPower } = ctx, kind = R.outside, z0 = -D / 2 - .1;
  const depth = kind === 'street' ? 15 : 16, zb = z0 - depth, XW = W / 2 + 7, HT = 7.5;
  const vc = new VC(), glow = new VC();
  // ground: a pavement strip along the building, then asphalt
  const pave = 1.6, zk = z0 - pave;
  // (in front of the matte line the pavement is only as wide as the room, so it never shows beside the room)
  vc.box(W, .1, .14, 0, -.05, z0 - .07, '#b9b4aa').box(2 * XW, .1, pave - .14, 0, -.05, z0 - .14 - (pave - .14) / 2, '#b9b4aa');
  vc.box(2 * XW, .1, depth - pave, 0, -.06, zk - (depth - pave) / 2, '#4b4d50');
  vc.box(2 * XW, .14, .16, 0, -.02, zk, '#d8d4cc'); // kerb
  const gl = (text, x, z, s = 1, ry = 0) => { const m = texturedPlane(1.2 * s, .6 * s, groundText(text), { x, y: .005, z, rx: -Math.PI / 2, basic: true, transparent: true }); m.rotation.set(-Math.PI / 2, 0, ry); g.add(m); };
  const line = (w, d, x, z) => vc.box(w, .012, d, x, .006, z, '#f2f2ee');
  const parked = [];
  const fence = (zf, gateX) => {
    // palisade fence: steel pales with pointed tops, a boom gate in a gap
    for (let x = -XW; x <= XW; x += .14) { if (x > gateX - 2 && x < gateX + 2.2) continue; vc.box(.045, 2.1, .02, x, 1.05, zf, '#3e4448').cone(.03, .12, x, 2.16, zf, '#3e4448', { seg: 4 }); }
    vc.box(2 * XW, .06, .05, 0, .35, zf + .04, '#3e4448').box(2 * XW, .06, .05, 0, 1.8, zf + .04, '#3e4448');
  };
  const boom = (x, z, len, along) => {
    // pedestal and a red and white arm; along 'x' or 'z'
    vc.box(.4, 1.0, .4, x, .5, z, '#e8b923');
    for (let k = 0; k < Math.round(len / .5); k++) { const o = .35 + k * .5, c = k % 2 ? '#d6342c' : '#f4f4f0'; if (along === 'x') vc.box(.5, .1, .1, x - o, .95, z, c); else vc.box(.1, .1, .5, x, .95, z - o, c); }
  };
  const hut = (x, z) => { vc.box(2.0, 2.4, 1.8, x, 1.2, z, '#e9e3d6').box(2.3, .14, 2.1, x, 2.47, z, '#5a5f66').box(1.3, .8, .04, x, 1.45, z + .91, '#1d2733', { fin: 'gloss' }); glow.box(.9, .05, .03, x, 2.3, z + .93, '#fff3d6'); };
  const lamp = (x, z) => vc.cyl(.06, 5, x, 2.5, z, '#5a5f66', { seg: 8 }).box(.9, .1, .25, x + .4, 5.0, z, '#5a5f66');
  if (kind === 'carpark') {
    // a drop off lane along the kerb with three marked bays (B13 to B15), bays nose in beyond it, the fence far back
    const lz = zk - 1.5;
    for (const [x, n] of [[-3.9, 'B12'], [-1.3, 'B14'], [1.2, 'B13'], [3.7, 'B15']]) { line(.1, 2.6, x - 1.25, zk - 1.3); gl(n, x, zk - 2.2, .8); }
    line(2 * XW, .1, 0, zk - 2.7);
    const bz0 = zk - 6.2, bd = 5.0;
    for (let x = -XW + 1; x <= XW - 1; x += 2.6) line(.1, bd, x, bz0 - bd / 2);
    for (const [x, c, st] of [[-6.6, '#e9e9e6', 'sedan'], [-4.0, '#7b8794', 'bakkie'], [-1.4, '#d9d6cf', 'sedan'], [3.8, '#9a2b2b', 'hatch'], [6.4, '#2f3e57', 'sedan']]) parked.push([x, bz0 - (st === 'bakkie' ? 2.75 : 2.45), 0, c, st]);
    boom(4.6, lz + .9, 2.9, 'z'); // the drop off lane's boom, its arm across the lane
    fence(zb + 1.6, 6.5); hut(4.2, zb + 3.0); lamp(-W / 2 - 1.5, zk - 3); lamp(W / 2 + 2, zk - 3);
    void lz;
  } else if (kind === 'boom') {
    // the visitor parking entrance: boom across the access lane, the guard hut, visitor bays beyond
    boom(4.0, zk - 1.4, 3.4, 'x'); hut(6.2, zk - 2.4);
    line(2 * XW, .1, 0, zk - 3.0);
    const bz0 = zk - 3.2, bd = 5.0;
    for (let x = -XW + 1; x <= XW - 1; x += 2.6) line(.1, bd, x, bz0 - bd / 2);
    gl('VISITORS', -1.3, zk - 2.2, 1.6);
    for (const [x, c, st] of [[-4.0, '#e9e9e6', 'sedan'], [-1.4, '#7b8794', 'bakkie'], [3.8, '#9a2b2b', 'hatch'], [6.4, '#2f3e57', 'sedan']]) parked.push([x, bz0 - (st === 'bakkie' ? 2.75 : 2.45), 0, c, st]);
    fence(zb + 1.6, 1.3); lamp(-W / 2 - 1.5, zk - 3); lamp(W / 2 + 2.5, zk - 4);
  } else if (kind === 'street') {
    // road with a centre line, the far pavement and the taxi rank under its shelter
    const rz0 = zk - .1, rw = 7;
    for (let x = -XW; x < XW; x += 3) line(1.5, .12, x, rz0 - rw / 2);
    vc.box(2 * XW, .012, .1, 0, .006, rz0 - .3, '#e8b923');
    const fz = rz0 - rw, rankD = depth - pave - rw;
    vc.box(2 * XW, .16, rankD, 0, -.02, fz - rankD / 2, '#a9a49a').box(2 * XW, .16, .18, 0, .0, fz, '#d8d4cc');
    const sx0 = -6, sx1 = 6, sz = fz - 3.2;
    for (let x = sx0; x <= sx1; x += 3) { vc.cyl(.06, 2.8, x, 1.4, sz + 1.0, '#2f6f4f', { seg: 8 }); vc.cyl(.06, 2.8, x, 1.4, sz - 1.0, '#2f6f4f', { seg: 8 }); }
    for (let x = sx0 - .3; x <= sx1 + .3; x += .18) vc.box(.14, .03, 2.6, x, 2.86, sz, '#a9b1b8', { fin: 'gloss' });
    vc.box(sx1 - sx0 - .4, .06, .4, 0, .45, sz - .6, '#7a5a3a').box(sx1 - sx0 - .4, .45, .06, 0, .23, sz - .6, '#555');
    // a rank sign on a pole: TAXI RANK
    vc.cyl(.04, 2.6, sx1 + 1.2, 1.3, fz - .6, '#5a5f66', { seg: 8 }); g.add(texturedPlane(1.2, .45, groundText('TAXI RANK', 384, 128), { x: sx1 + 1.2, y: 2.5, z: fz - .57, basic: true, transparent: true }));
    vc.box(1.24, .5, .03, sx1 + 1.2, 2.5, fz - .6, '#1e7b4a');
    const taxis = lowPower ? [-3.2, 3.6] : [-6.6, -3.2, .4, 3.6];
    for (const x of taxis) { const t = minibus(); t.rotation.y = -Math.PI / 2; t.position.set(x, 0, fz - 1.2); g.add(t); }
    lamp(-W / 2 + .5, zk + .35); lamp(W / 2 + 3, zk + .35);
    const ux = 8.2, uz = fz - 1.4;
    vc.cyl(.02, 2.1, ux, 1.05, uz, '#ddd', { seg: 6 });
    for (let i = 0; i < 8; i++) vc.add('cone', 3, [2.0, .42, 2.0], [ux, 2.2, uz], i % 2 ? '#e74c3c' : '#f5f5f5', { r: [0, i * Math.PI / 4, 0] });
    vc.box(1.2, .8, .6, ux, .4, uz, '#c8a46a');
  }
  for (const [x, z, ry, c, st] of parked) { if ((ctx.outsideClear || []).some(([a, b]) => x > a - 1.5 && x < b + 1.5)) continue; const cr = car({ color: c, style: st }); cr.position.set(x, 0, z); cr.rotation.y = ry; g.add(cr); }
  vc.build(g, { cast: false }); glow.build(g, { cast: false });
  // the city behind, then the sky above it; side panels so a glance along the glass never runs off the picture
  const view = ctx.view ? tex(lowPower ? ctx.view.replace(/\.jpg$/, '-s.jpg') : ctx.view, { repeat: [1, .82], clamp: true }) : null, bw = 2 * XW;
  if (view) {
    const back = texturedPlane(bw, HT, view, { x: 0, y: HT / 2 - .2, z: zb, basic: true }); back.material.color.set(R.sky === 'night' ? '#cfd6e6' : '#ffffff'); g.add(back);
    // (everything outside stops short of the matte line, so no edge of it ever shows beside or above the room)
    for (const s of [-1, 1]) { const side = texturedPlane(depth - .3, HT, view, { x: s * XW, y: HT / 2 - .2, z: zb + (depth - .3) / 2, ry: -s * Math.PI / 2, basic: true }); side.material.color.set('#e6ebf2'); g.add(side); }
  }
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(bw, depth - .3), new THREE.MeshBasicMaterial({ color: SKYTOP[R.sky] || '#9cc4ee', toneMapped: false }));
  cap.rotation.x = Math.PI / 2; cap.position.set(0, HT - .25, zb + (depth - .3) / 2); g.add(cap);
  // matte: the outside is only ever seen through the glass. Planes in the scene's own background colour hide it from
  // every course camera (they look in from the open front): beside the room, above it, and over the top.
  const matte = new THREE.MeshBasicMaterial({ color: '#050d1f', toneMapped: false, fog: false });
  const mp = (w, h, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), matte); m.position.set(x, y, z); m.rotation.x = rx; m.name = 'outside-matte'; g.add(m); };
  const zm = -D / 2 - .22, side = XW + .6 - (W / 2 + .2);
  mp(side, HT + .5, -(W / 2 + .2) - side / 2, (HT + .5) / 2 - .2, zm); mp(side, HT + .5, (W / 2 + .2) + side / 2, (HT + .5) / 2 - .2, zm);
  mp(W + .4, HT + .5 - H, 0, H + (HT + .5 - H) / 2 - .2, zm);
  mp(bw + 1.2, depth + .4, 0, HT + .05, zb + depth / 2, -Math.PI / 2);
}
export { exterior };
export { canvasTex, texturedPlane, mix, shadeHex, noticeBoard, kitchenette, waterCooler, softbox, pendant, menuTexture, neonTexture, artTexture, flagTexture };
