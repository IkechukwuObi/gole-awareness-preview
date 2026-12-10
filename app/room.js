// Builds one course's office: shell, window and sky, furniture, narrator and staff, signage, light anchors.
import * as THREE from 'three';
import { prop, character, kitMap } from './assets.js';
import { buildProp, textTexture, mat } from './props.js';

const ON_SURFACE = new Set(['monitor', 'laptop', 'deskphone', 'cup', 'lamp', 'sticky', 'mobile']);
const SURFACES = new Set(['desk', 'table', 'k:desk', 'k:deskCorner', 'k:table', 'k:tableCloth']);

const texCache = new Map();
function canvasTex(key, w, h, draw, repeat) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  texCache.set(key, t); return t;
}
const shade = (hex, f) => '#' + new THREE.Color(hex).multiplyScalar(f).getHexString();

function floorTexture(type, color) {
  return canvasTex(`floor-${type}-${color}`, 512, 512, (x, w, h) => {
    x.fillStyle = color; x.fillRect(0, 0, w, h);
    if (type === 'wood') { for (let i = 0; i < 8; i++) { x.fillStyle = shade(color, .9 + (i % 3) * .07); x.fillRect(0, i * 64, w, 62); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, i * 64 + 62, w, 2); x.fillRect((i * 173) % w, i * 64, 2, 62); } }
    if (type === 'tile') { x.strokeStyle = 'rgba(0,0,0,.14)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } }
    if (type === 'carpet') { for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${Math.random() > .5 ? '255,255,255' : '0,0,0'},.05)`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }
    if (type === 'concrete') { for (let i = 0; i < 1600; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * .08})`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, Math.random() * 6, 0, 7); x.fill(); } }
  }, [type === 'wood' ? 3 : 2, 2]);
}

const texLoader = new THREE.TextureLoader(), ENV = `${window.SHIELD_ASSET_BASE || '/assets/'}env/`;
const woodTex = {};
function wood(name, srgb) {
  if (!woodTex[name]) { const t = texLoader.load(`${ENV}${name}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2.5, 2); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; woodTex[name] = t; }
  return woodTex[name];
}
function woodMaterial(tint) {
  const c = new THREE.Color(tint || '#8a6a4a').lerp(new THREE.Color('#ffffff'), .45);
  return new THREE.MeshStandardMaterial({ color: c, map: wood('hardwood2_diffuse', true), bumpMap: wood('hardwood2_bump'), bumpScale: .6, roughnessMap: wood('hardwood2_roughness'), roughness: .9, metalness: 0 });
}
let skyPhoto = null;
function photoSky(kind) {
  skyPhoto ||= (() => { const t = texLoader.load(`${ENV}blouberg_sunrise.jpg`); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const t = skyPhoto.clone(); t.needsUpdate = true;
  t.repeat.set(.3, .36); t.offset.set(kind === 'golden' ? .62 : kind === 'morning' ? .4 : .08, .42);
  return t;
}
// What you see through the window: a Johannesburg-ish skyline at the course's time of day.
const SKIES = {
  morning: ['#9cc9f5', '#e9f2ff', '#5b6f8f'], day: ['#5aa2ea', '#cfe6ff', '#4a5d7a'], golden: ['#f29a5b', '#ffd9a0', '#5b3e48'],
  dusk: ['#2c2b5e', '#c75f7e', '#1d1b33'], night: ['#050b1d', '#15284f', '#0a1124'], studio: ['#e9ecf7', '#ffffff', '#c9cfe0'], none: null
};
export function skyTexture(kind) {
  const s = SKIES[kind]; if (!s) return null;
  return canvasTex(`sky-${kind}`, 1024, 384, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s[0]); g.addColorStop(.75, s[1]); x.fillStyle = g; x.fillRect(0, 0, w, h);
    if (kind === 'studio') return;
    let seed = kind.length * 99;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let px = 0; px < w;) {
      const bw = 40 + rnd() * 90, bh = 70 + rnd() * 220; x.fillStyle = s[2]; x.fillRect(px, h - bh, bw, bh);
      if (kind === 'night' || kind === 'dusk') { x.fillStyle = 'rgba(255,214,140,.75)'; for (let wy = h - bh + 10; wy < h - 8; wy += 16) for (let wx = px + 6; wx < px + bw - 8; wx += 14) if (rnd() > .55) x.fillRect(wx, wy, 6, 8); }
      px += bw + 4 + rnd() * 10;
    }
    if (kind === 'day' || kind === 'morning') { x.fillStyle = s[2]; x.fillRect(w * .62, h - 330, 16, 330); x.beginPath(); x.ellipse(w * .62 + 8, h - 330, 34, 18, 0, 0, 7); x.fill(); } // a Hillbrow-style tower
  });
}

export function buildRoom(course, B) {
  const R = course.room, acc = new THREE.Color(course.accent);
  const g = new THREE.Group();
  const W = B.roomW, D = B.roomD, H = B.roomH;
  const wallM = new THREE.MeshStandardMaterial({ color: R.wall, roughness: .9 });
  const trimM = new THREE.MeshStandardMaterial({ color: shade(R.wall, .72), roughness: .8 });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = true; g.add(o); return o; };

  // shell: wood floors use a photographic plank texture with real relief and roughness
  const floorMat = R.floorType === 'wood' ? woodMaterial(R.floor_) : new THREE.MeshStandardMaterial({ map: floorTexture(R.floorType, R.floor_), roughness: R.floorType === 'tile' ? .45 : .85 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, .2, D), floorMat);
  floor.position.y = -.1; floor.receiveShadow = true; g.add(floor);
  const back = box(W, H, .2, wallM, 0, H / 2, -D / 2 - .1);
  box(.2, H, D, wallM, -W / 2 - .1, H / 2, 0); box(.2, H, D, wallM, W / 2 + .1, H / 2, 0);
  box(W, .12, .04, trimM, 0, .06, -D / 2 + .02); box(.04, .12, D, trimM, -W / 2 + .02, .06, 0); box(.04, .12, D, trimM, W / 2 - .02, .06, 0);
  // window with sky
  // daytime windows look out over a real South African view (Bloubergstrand, Cape Town); evenings keep the city skyline
  const sky = ['morning', 'day', 'golden'].includes(R.sky) ? photoSky(R.sky) : skyTexture(R.sky);
  if (sky) {
    const ww = W * .55, wh = H * .5, wx = -W * .12, wy = H * .58;
    box(ww + .16, .1, .14, trimM, wx, wy - wh / 2 - .05, -D / 2 + .02); box(ww + .16, .08, .1, trimM, wx, wy + wh / 2 + .04, -D / 2 + .02);
    for (const sx of [-1, 0, 1]) box(.06, wh, .08, trimM, wx + sx * ww / 2, wy, -D / 2 + .03);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: sky, toneMapped: false }));
    glass.position.set(wx, wy, -D / 2 + .005); g.add(glass);
  }
  // ceiling light panels (the room's glow when seen from outside)
  const panelM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: R.practical, emissiveIntensity: 1.1 });
  for (const px of [-W / 4, W / 4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.2, .05, .7), panelM); p.position.set(px, H - .04, -.6); g.add(p); }
  // course sign on the back wall
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .62), new THREE.MeshBasicMaterial({ map: textTexture(course.env.name.toUpperCase(), { w: 768, h: 184, accent: course.accent, size: 64 }), toneMapped: false }));
  sign.position.set(W * .3, H * .78, -D / 2 + .01); g.add(sign);
  // accent strip along the open front edge of the floor slab
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W, .05, .05), new THREE.MeshBasicMaterial({ color: acc, toneMapped: false }));
  strip.position.set(0, .02, D / 2); g.add(strip);

  // furniture
  const props = {}, MAP = kitMap(), placed = [], npcs = [];
  const fabric = '#' + new THREE.Color(course.accent).lerp(new THREE.Color('#2a3550'), .78).getHexString();
  const sx = x => THREE.MathUtils.clamp(x * 1.05, -W / 2 + .5, W / 2 - .5), sz = z => THREE.MathUtils.clamp(z * 1.0, -D / 2 + .35, D / 2 - .4);
  const all = [...course.env.props, ...(R.extras || [])];
  const surfaceAt = (x, z) => placed.find(p => SURFACES.has(p.kind) && Math.hypot(p.x - x, p.z - z) < 1.0);
  for (const [kind, x0, z0, rot = 0, extra] of all) {
    const opts = typeof extra === 'object' && extra ? extra : {}, id = typeof extra === 'string' ? extra : null;
    let x = sx(x0), z = sz(z0), y = opts.y || 0;
    if (['wallscreen', 'board', 'window'].includes(kind)) z = -D / 2 + .12;
    if (kind === 'window') continue;
    if (ON_SURFACE.has(kind)) { const s = surfaceAt(x, z); if (s) { x = s.x + (x - s.x) * .6; z = s.z + (z - s.z) * .6; } }
    let o;
    if (kind === 'npc') {
      const npcModel = opts.model || 'male-casual_hoodie';
      const ch = character(npcModel, { skin: ['#8a5a3c', '#5e3a24', '#c99a74', '#3e2416', '#a8724f'][npcs.length % 5], hair: '#16100c', outfit: opts.c || '#3a4a6e', trousers: '#2a2f3a' });
      if (ch) ch.personSeed = [npcModel, course.cast?.[opts.who]?.name || `${course.id}-${npcs.length}`, course.cast?.[opts.who]?.skin || ['#8a5a3c', '#5e3a24', '#c99a74', '#3e2416', '#a8724f'][npcs.length % 5]];
      if (!ch) continue;
      o = ch.group; ch.walk = opts.walk || null; ch.dir = 1; ch.speakerId = opts.who || null; npcs.push(ch);
    } else {
      const k = MAP[kind] || kind;
      o = k.includes(':') ? prop(k, opts.s || 1, { fabric }) : null;
      if (!o) o = buildProp(kind, extra, course.accent);
      if (o && ON_SURFACE.has(kind) && k.includes(':')) y = surfaceAt(x, z) ? .75 : y;
      if (kind === 'monitor' && k.includes(':')) { const kb = prop('k:computerKeyboard'); if (kb) { kb.position.set(0, 0, .3); o.add(kb); } }
      if ((kind === 'monitor' || kind === 'laptop') && k.includes(':')) {
        // a glowing panel over the model's screen, so screens can turn red on a breach
        const sz = o.userData.size, scr = new THREE.Mesh(new THREE.PlaneGeometry(sz.x * .86, sz.y * (kind === 'laptop' ? .5 : .62)), new THREE.MeshBasicMaterial({ color: '#1e6fd9', toneMapped: false }));
        scr.position.set(0, sz.y * (kind === 'laptop' ? .62 : .6), kind === 'laptop' ? -sz.z * .2 : sz.z * .5 * 0 + .045); if (kind === 'laptop') scr.rotation.x = -.25;
        o.add(scr); o.userData.screen = scr;
      }
    }
    o.position.set(x, y, z); o.rotation.y = -rot * Math.PI / 180;
    g.add(o); placed.push({ kind, x, z });
    if (id) props[id] = o;
  }

  // speaking cast members get a mouth too (added after placement so the head position is final)
  for (const ch of npcs) if (!ch.walk) addMouth(ch);
  // narrator
  const n = course.narrator;
  const narrator = character(R.model || 'female-casual', { skin: n.skin, hair: n.hair, outfit: n.outfit, trousers: shade(n.outfit, .55) });
  if (narrator) narrator.personSeed = [R.model || 'female-casual', n.name, n.skin];
  const [nx, nz, nr] = course.env.narrator || [-2.6, 1.2, 25];
  if (narrator) { narrator.group.position.set(sx(nx), 0, sz(nz) + .3); narrator.group.rotation.y = -nr * Math.PI / 180 * .6; g.add(narrator.group); addMouth(narrator); }

  // anchors for the shared light rig
  const anchors = { key: new THREE.Vector3(2.2, H + 2.2, D / 2 + 4.5), target: new THREE.Vector3(0, .6, -.8), practical: new THREE.Vector3(-W / 4, H - .6, -.6) };
  return { course, group: g, props, narrator, npcs, anchors, back, panelM, strip, center: new THREE.Vector3() };
}

// A simple mouth on the head bone that opens while the narrator talks.
function addMouth(ch) {
  if (!ch.head) return;
  ch.group.updateMatrixWorld(true);
  const m = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 8), new THREE.MeshStandardMaterial({ color: '#5a2424', roughness: .6 }));
  const headW = ch.head.getWorldPosition(new THREE.Vector3());
  const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(ch.group.getWorldQuaternion(new THREE.Quaternion()));
  const world = headW.clone().addScaledVector(fwd, .118).add(new THREE.Vector3(0, .012, 0));
  ch.head.add(m); m.position.copy(ch.head.worldToLocal(world));
  const s = 1 / ch.head.getWorldScale(new THREE.Vector3()).x; m.scale.set(1.3 * s, .3 * s, .5 * s);
  ch.mouth = m; ch.mouthScale = 1.3 * s;
}
