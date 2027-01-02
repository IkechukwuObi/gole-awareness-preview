// Builds one course's room: floor, furniture, narrator and staff, signage, light anchors; interior.js adds the
// architecture (window wall and view, ceiling, partitions, data hall) and the South African dressing.
import * as THREE from 'three';
import { prop, character, kitMap } from './assets.js';
import { buildProp, textTexture, mat } from './props.js';
import { WALL_KINDS } from './sets.js';
import { africanSet, africanWall } from './murals.js';
import { applyLook, backMaterial } from './looks.js';
import { ROOM_TYPE, Space, viewFor, floorMaterial, buildShell, dress, ledField, rackLeds, nocBench, sideTable, frontWall, socGrid } from './interior.js';

const ON_SURFACE = new Set(['monitor', 'laptop', 'deskphone', 'cup', 'lamp', 'sticky', 'mobile', 'badge']);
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

// What a monitor or laptop shows: a mail and chat desktop, tinted by the screen colour (blue, amber, red on a breach).
let deskTex = null;
function desktopTexture() {
  return deskTex ||= canvasTex('desktop-ui', 256, 160, (x, w, h) => {
    x.fillStyle = '#c9d8ee'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 14); x.fillStyle = '#7f9cc4'; x.fillRect(0, 14, 54, h - 14);
    for (let i = 0; i < 7; i++) { x.fillStyle = i === 1 ? '#ffffff' : '#e8eef8'; x.fillRect(58, 18 + i * 19, 86, 16); x.fillStyle = '#5b6f8f'; x.fillRect(62, 22 + i * 19, 40 + (i * 13) % 36, 3); x.fillRect(62, 28 + i * 19, 60, 2); }
    x.fillStyle = '#ffffff'; x.fillRect(148, 18, w - 152, h - 22); x.fillStyle = '#5b6f8f';
    for (let i = 0; i < 9; i++) x.fillRect(154, 26 + i * 12, (i % 3 === 2 ? 50 : 90) - (i * 7) % 20, 3);
    for (let i = 0; i < 5; i++) { x.fillStyle = '#eef3fb'; x.fillRect(4, 20 + i * 14, 46, 10); }
  });
}

// Kinds that hang on a wall, and kinds that stand against one (they decide where the glass can go).
const WALL_W = { board: 2.8, wallscreen: 3.1, door: 1.4 };
const HUGGERS = /^(k:bookcase|kf:cabinet|kf:shelf|shelf$|vault$|k:kitchenCoffeeMachine|kr:wall_orderwindow|k:wallWindow)/;

export function buildRoom(course, B, opts = {}) {
  applyLook(course);
  const R = course.room, acc = new THREE.Color(course.accent);
  const g = new THREE.Group();
  const W = B.roomW, D = B.roomD, H = B.roomH;
  const type = R.type || ROOM_TYPE[course.id] || 'office', lowPower = Boolean(opts.lowPower);
  const space = new Space(W, D);
  const sx = x => THREE.MathUtils.clamp(x * 1.05, -W / 2 + .5, W / 2 - .5), sz = z => THREE.MathUtils.clamp(z * 1.0, -D / 2 + .35, D / 2 - .4);
  // copies, so the layout passes below can move things without touching the course data
  const all = [...course.env.props, ...(R.extras || [])].map(e => [...e]);
  const sideMount = (kind, rot) => { if (kind !== 'board' && kind !== 'wallscreen') return false; const a = ((rot % 360) + 360) % 360; return (a >= 60 && a <= 120) || (a >= 240 && a <= 300); };
  // layout passes for rooms whose data was written for a plain box: an override in slot 5 of an entry gives its
  // exact room position ({ abs: [x, z, ry], y, opts }) instead of the scaled data position
  let bench = null, grid = null;
  // an authored layout (exact positions in slot 5, see the room patches) is used as written
  const authored = all.some(e => e[5]?.abs);
  try {
    if (type === 'server' && !authored) bench = serverLayout(all, { W, D, sx, sz, sideMount, narrator: course.env.narrator });
    if (type === 'soc') grid = socLayout(all, { W, D, H, sx, sz, sideMount });
  } catch (e) { console.warn('room layout pass skipped:', course.id, e.message); bench = null; grid = null; }
  // 1. which stretches of wall the course already uses
  for (const [kind, x0, z0, rot = 0, , ov] of all) {
    if (ov?.skip) continue;
    const x = ov?.abs ? ov.abs[0] : sx(x0), z = ov?.abs ? ov.abs[1] : sz(z0);
    if (ov?.tile) continue; // the SOC video wall: the back wall is the screens' own
    if (ov?.abs && ov.wall) { const ww = (ov.ww || WALL_KINDS[kind] || WALL_W[kind] || 1) / 2; space.wallUse(ov.wall, (ov.wall === 'back' ? x : z) - ww, (ov.wall === 'back' ? x : z) + ww); continue; }
    if (ov?.side) { space.wallUse(ov.side < 0 ? 'left' : 'right', z - 1.4, z + 1.4); continue; }
    if (sideMount(kind, rot)) space.wallUse(x0 < 0 ? 'left' : 'right', z - WALL_W[kind] / 2, z + WALL_W[kind] / 2);
    else if (kind === 'board') space.wallUse('back', x - WALL_W[kind] / 2, x + WALL_W[kind] / 2); // screens stand on legs, glass may run behind them
    else if (/^kf:pictureframe/.test(kind) && z0 <= -3.2) space.wallUse('back', x - .7, x + .7);
    else if (kind === 'door' && z0 <= -3 && !R.outside) space.wallUse('back', x - .75, x + .75); // outside rooms: the door is in the glass
    else if (HUGGERS.test(kind)) {
      if (z0 <= -2.7) space.wallUse('back', x - .8, x + .8);
      if (x0 <= -3.9) space.wallUse('left', z - .9, z + .9);
      if (x0 >= 3.9) space.wallUse('right', z - .9, z + .9);
    }
  }
  const glazedHint = !backMaterial(course.id) && type !== 'vault' && type !== 'soc' && (type === 'server' || viewFor(course.id, R.sky) || R.sky === 'studio');

  // 2. floor: photographic wood, or a real finish (carpet tiles, polished concrete, porcelain, raised access floor)
  let floorMat = null;
  try { floorMat = R.floorType === 'wood' && type !== 'server' && type !== 'soc' ? woodMaterial(R.floor_) : floorMaterial(type, R, W, D); } catch (e) { console.warn('floor', e.message); }
  floorMat ||= R.floorType === 'wood' ? woodMaterial(R.floor_) : new THREE.MeshStandardMaterial({ map: floorTexture(R.floorType, R.floor_), roughness: R.floorType === 'tile' ? .45 : .85 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W, .2, D), floorMat);
  floor.position.y = -.1; floor.receiveShadow = true; g.add(floor);
  // course sign: on the bulkhead above the glass when the back wall is glazed, else on the wall
  const smallSign = glazedHint || type === 'soc'; // the SOC's video wall fills the back wall, its name goes above it
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(smallSign ? 2.0 : 2.6, smallSign ? .3 : .62), new THREE.MeshBasicMaterial({ map: textTexture(course.env.name.toUpperCase(), { w: 768, h: smallSign ? 116 : 184, accent: course.accent, size: smallSign ? 56 : 64 }), toneMapped: false }));
  if (smallSign) sign.position.set(W * .3, H - .2, -D / 2 + .012); else { sign.position.set(W * .3, H * .78, -D / 2 + .01); space.wallUse('back', W * .3 - 1.35, W * .3 + 1.35); }
  g.add(sign);
  // accent strip along the open front edge of the floor slab
  const strip = new THREE.Mesh(new THREE.BoxGeometry(W, .05, .05), new THREE.MeshBasicMaterial({ color: acc, toneMapped: false }));
  strip.position.set(0, .02, D / 2); g.add(strip);

  // 3. furniture
  const props = {}, MAP = kitMap(), placed = [], npcs = [], surfaces = [], onTop = [], racks = [], deskKit = [];
  const fabric = '#' + new THREE.Color(course.accent).lerp(new THREE.Color('#2a3550'), .78).getHexString();
  // desks and tables known up front (data order does not matter: a laptop may be listed before its desk)
  const deskPts = all.filter(e => SURFACES.has(e[0]) && !e[5]?.skip).map(e => ({ kind: e[0], x: e[5]?.abs ? e[5].abs[0] : sx(e[1]), z: e[5]?.abs ? e[5].abs[1] : sz(e[2]) }));
  const surfaceAt = (x, z) => deskPts.find(p => Math.hypot(p.x - x, p.z - z) < 1.0);
  if (bench) {
    const b = nocBench(bench.len); b.position.set(bench.x, 0, bench.z); b.rotation.y = bench.ry; b.name = 'noc-bench'; g.add(b);
    b.updateMatrixWorld(true); space.blockObject(b);
    const bb = new THREE.Box3().setFromObject(b); surfaces.push({ x: bench.x, z: bench.z, y: .75, ry: bench.ry, box: bb });
  }
  for (const [kind, x0, z0, rot = 0, extra, ov] of all) {
    if (ov?.skip) continue;
    const opts2 = typeof extra === 'object' && extra ? { ...extra, ...(ov?.opts || {}) } : { ...(ov?.opts || {}) }, id = typeof extra === 'string' ? extra : null;
    let x = sx(x0), z = sz(z0), y = opts2.y || 0, ry = -rot * Math.PI / 180;
    if (ov?.abs) { [x, z, ry] = ov.abs; if (ov.y !== undefined) y = ov.y; }
    else if (sideMount(kind, rot)) { x = (x0 < 0 ? -1 : 1) * (W / 2 - .12); ry = x0 < 0 ? Math.PI / 2 : -Math.PI / 2; }
    else if (['wallscreen', 'board', 'window'].includes(kind)) { z = -D / 2 + .12; if (kind !== 'window') ry = 0; }
    if (kind === 'window') continue;
    if (kind === 'cloudprop') z = Math.max(z, -1.7); // hung from the ceiling, in front of the rack row's cable trays
    let stand = null, benchAt = null;
    if (ON_SURFACE.has(kind) && !ov?.abs) {
      const s = surfaceAt(x, z);
      if (s) { x = s.x + (x - s.x) * .6; z = s.z + (z - s.z) * .6; }
      else if (kind === 'mobile' && (benchAt = all.find(e => /^(bench|kcb:bench)$/.test(e[0]) && Math.hypot(sx(e[1]) - x, sz(e[2]) - z) < 1.1))) {
        // a phone left on the street bench, lying on the seat
        x = THREE.MathUtils.clamp(x, sx(benchAt[1]) - .6, sx(benchAt[1]) + .6); z = sz(benchAt[2]) + .05; y = .47 - .757;
      } else {
        // nothing to stand it on: a small side table, not a phone on a pole or a laptop on the carpet; nudged clear of
        // anything already standing there
        const spot = [[0, 0], [.45, 0], [-.45, 0], [0, .45], [0, -.45], [.45, .45], [-.45, .45]].find(([dx, dz]) => space.free(x + dx, z + dz, .62, .62));
        if (spot) { x += spot[0]; z += spot[1]; }
        stand = sideTable(); stand.position.set(x, 0, z); stand.rotation.y = ry; stand.name = 'side-table'; g.add(stand);
        stand.updateMatrixWorld(true); space.blockObject(stand);
      }
    }
    let o;
    if (kind === 'npc') {
      const npcModel = opts2.model || 'male-casual_hoodie';
      const ch = character(npcModel, { skin: ['#8a5a3c', '#5e3a24', '#c99a74', '#3e2416', '#a8724f'][npcs.length % 5], hair: '#16100c', outfit: opts2.c || '#3a4a6e', trousers: '#2a2f3a' });
      if (ch) ch.personSeed = [npcModel, course.cast?.[opts2.who]?.name || `${course.id}-${npcs.length}`, course.cast?.[opts2.who]?.skin || ['#8a5a3c', '#5e3a24', '#c99a74', '#3e2416', '#a8724f'][npcs.length % 5], course.cast?.[opts2.who]?.body];
      if (!ch) continue;
      o = ch.group; ch.walk = opts2.walk || null; ch.dir = 1; ch.speakerId = opts2.who || null; npcs.push(ch);
      if (ch.walk) space.block(sx(ch.walk[0]) - .4, sx(ch.walk[1]) + .4, z - .45, z + .45); else space.block(x - .45, x + .45, z - .45, z + .45); space.boxes[space.boxes.length - 1].person = true;
    } else {
      const k = MAP[kind] || kind;
      o = k.includes(':') ? prop(k, opts2.s || 1, { fabric }) : null;
      if (!o) o = buildProp(kind, ov?.opts ? { ...opts2, id } : extra, course.accent);
      if (o && !ov?.abs && ON_SURFACE.has(kind) && k.includes(':')) y = stand || surfaceAt(x, z) ? .75 : y;
      if (o && ov?.abs && ov.top && k.includes(':')) y = .75;
      if (kind === 'monitor' && k.includes(':') && o.userData.size) { const kb = prop('k:computerKeyboard'); if (kb) { kb.position.set(0, 0, .3); o.add(kb); } }
      if ((kind === 'monitor' || kind === 'laptop') && k.includes(':') && o.userData.size) {
        // a glowing panel over the model's screen, so screens can turn red on a breach
        const sz2 = o.userData.size, scr = new THREE.Mesh(new THREE.PlaneGeometry(sz2.x * .86, sz2.y * (kind === 'laptop' ? .5 : .62)), new THREE.MeshBasicMaterial({ color: '#1e6fd9', map: desktopTexture(), toneMapped: false }));
        scr.position.set(0, sz2.y * (kind === 'laptop' ? .62 : .6), kind === 'laptop' ? -sz2.z * .2 : .045); if (kind === 'laptop') scr.rotation.x = -.25;
        scr.userData.base = '#9cc2ff'; scr.material.color.set('#9cc2ff'); o.add(scr); o.userData.screen = scr;
      }
    }
    o.position.set(x, y, z); o.rotation.y = ry;
    // a laptop or monitor never runs into another one on the same desk: slide it along the desk until it is clear
    if (kind === 'monitor' || kind === 'laptop') {
      const along = Math.abs(Math.cos(ry)) > .7 ? 'x' : 'z';
      for (let k = 0; k < 8; k++) {
        o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o);
        const hit = deskKit.find(q => { const I = bb.clone().intersect(q.box); if (I.isEmpty()) return false; const sz = I.getSize(new THREE.Vector3()); return Math.min(sz.x, sz.y, sz.z) > .015; });
        if (!hit) break;
        const I = bb.clone().intersect(hit.box).getSize(new THREE.Vector3()), c = hit.box.getCenter(new THREE.Vector3());
        const dir = Math.sign(o.position[along] - c[along]) || 1;
        o.position[along] += dir * (I[along] + .04);
      }
      o.updateMatrixWorld(true); deskKit.push({ o, box: new THREE.Box3().setFromObject(o) });
    }
    if (kind === 'door') o.userData.entry = 'door';  // where a visitor walks in from (acting.js)
    // things on a wall (or turned to face along one) are looked at square on when an episode focuses them
    if (ov?.wall || ((FACING.test(kind) || ov?.abs) && Math.abs(Math.sin(ry)) > .85 && Math.abs(x) > W / 2 - 1)) o.userData.faces = true;
    if (['board', 'wallscreen'].includes(kind) && !ov?.abs && (sideMount(kind, rot) || z <= -D / 2 + .2)) o.userData.faces = true;
    o.userData.kind ||= kind; g.add(o); placed.push({ kind, x, z });
    // keep the floor in front of a wall mounted thing clear of later dressing (a plant in front of a whiteboard)
    if (ov?.wall && WALL_FRONT.test(kind)) {
      const half = (ov.ww || WALL_KINDS[kind] || WALL_W[kind] || 1) / 2, dd = .75;
      if (ov.wall === 'back') space.block(x - half, x + half, -D / 2, -D / 2 + dd);
      else if (ov.wall === 'left') space.block(-W / 2, -W / 2 + dd, z - half, z + half);
      else space.block(W / 2 - dd, W / 2, z - half, z + half);
    }
    if (id) props[id] = o;
    // unnamed wall displays are kept too, so the cinema layer can show the lesson on the room's big screen
    else if ((o.userData.screen && /wallscreen|tv|display/.test(kind)) || (o.userData.board && kind === 'board')) props[`_${kind}${Object.keys(props).length}`] = o;
    // bookkeeping for the dressing pass
    if (kind !== 'npc') {
      o.updateMatrixWorld(true);
      if (ON_SURFACE.has(kind)) onTop.push([x, z]);
      else if (kind !== 'cloudprop' && (!['board', 'wallscreen'].includes(kind) || !sideMount(kind, rot))) space.blockObject(o);
      if (SURFACES.has(kind)) { const bb = new THREE.Box3().setFromObject(o); surfaces.push({ x, z, y: bb.max.y, ry, box: bb }); }
      if (kind === 'rack') racks.push({ x, z, o });
      if (!id && LOOSE.test(kind)) o.userData.drag = true;
    }
  }

  // Round 9: someone who talks face to face in a lesson but has no place in the room would leave the other person
  // talking to nobody. They wait out of sight at a free spot by the room's edge and step in for their conversation
  // (acting.js shows them, then hides them again when it ends).
  try {
    const FACE_OFF = /call|whatsapp|voice|line\b|intercom|teams|video|interview|\bsoc\b|desk call/i;
    const have = new Set(npcs.map(c => c.speakerId).filter(Boolean)), want = [];
    for (const e of course.episodes || []) for (const s of e.segments || []) {
      if (s.t !== 'talk' || s.board || FACE_OFF.test(String(s.kind || ''))) continue;
      for (const l of s.lines || []) if (l.who && l.who !== 'narrator' && l.who !== 'host' && !have.has(l.who) && course.cast?.[l.who] && !want.includes(l.who)) want.push(l.who);
    }
    const [gnx, gnz] = course.env.narrator || [-2.6, 1.2];
    const cand = [];
    for (let x = -W / 2 + .8; x <= W / 2 - .8; x += .35) for (let z = -D / 2 + .9; z <= D / 2 - .6; z += .35) cand.push({ x, z });
    for (const who of want) {
      const cm = course.cast[who], model = cm.model || 'female-casual';
      // near the front corners, clear of furniture and of the narrator, reachable on foot
      cand.sort((a, b) => (Math.abs(b.x) + b.z * 1.2) - (Math.abs(a.x) + a.z * 1.2));
      const spot = cand.find(c => space.free(c.x, c.z, 1.0, 1.0) && Math.hypot(c.x - sx(gnx), c.z - (sz(gnz) + .3)) > 1.6);
      if (!spot) continue;
      const ch = character(model, { skin: cm.skin, hair: cm.hair || '#16100c', outfit: cm.outfit || '#3a4a6e', trousers: shade(cm.outfit || '#3a4a6e', .55) });
      if (!ch) continue;
      ch.personSeed = [model, cm.name || `${course.id}-${who}`, cm.skin, cm.body];
      ch.speakerId = who; ch.guest = true; ch.walk = null; ch.dir = 1;
      ch.group.position.set(spot.x, 0, spot.z); ch.group.rotation.y = Math.atan2(-spot.x, -spot.z); ch.group.visible = false;
      g.add(ch.group); npcs.push(ch); space.block(spot.x - .45, spot.x + .45, spot.z - .45, spot.z + .45); space.boxes[space.boxes.length - 1].person = true;
    }
  } catch (e) { console.warn('room guests skipped:', course.id, e.message); }

  // speaking cast members get a mouth too (added after placement so the head position is final)
  for (const ch of npcs) if (!ch.walk) addMouth(ch);
  // narrator
  const n = course.narrator;
  const narrator = character(R.model || 'female-casual', { skin: n.skin, hair: n.hair, outfit: n.outfit, trousers: shade(n.outfit, .55) });
  if (narrator) narrator.personSeed = [R.model || 'female-casual', n.name, n.skin, n.body];
  const [nx, nz, nr] = course.env.narrator || [-2.6, 1.2, 25];
  if (narrator) { narrator.group.position.set(sx(nx), 0, sz(nz) + .3); narrator.group.rotation.y = -nr * Math.PI / 180 * .6; g.add(narrator.group); addMouth(narrator); }
  space.block(sx(nx) - .5, sx(nx) + .5, sz(nz) + .3 - .5, sz(nz) + .3 + .5); space.boxes[space.boxes.length - 1].person = true;
  // keep the camera's line to the narrator and the middle of the room clear of new furniture
  space.block(-2.2, 2.2, D / 2 - 1.2, D / 2); space.boxes[space.boxes.length - 1].soft = true; // not furniture: the tour may stand here

  // 4. the architecture (windows, ceiling, partitions) and 5. the dressing; each falls back on failure
  let panelM = null, drag = [], leds = null;
  const shellG = new THREE.Group();
  const ctx = { g: shellG, W, D, H, R, course, type, space, lowPower, racks, surfaces, socGrid: grid?.grid || null, socCells: grid?.free || [],
    topFree: (x, z, r) => surfaces.some(s => x > s.box.min.x + .08 && x < s.box.max.x - .08 && z > s.box.min.z + .08 && z < s.box.max.z - .08) && !onTop.some(([a, b]) => Math.hypot(a - x, b - z) < r + .22),
    topTake: (x, z) => onTop.push([x, z]) };
  try { const sh = buildShell(ctx); panelM = sh.panelM; g.add(shellG); }
  catch (e) { console.warn('room shell fell back:', course.id, e.message); for (const c of [...shellG.children]) shellG.remove(c); panelM = legacyShell(g, R, W, D, H); }
  try { const ag = new THREE.Group(); ctx.g = ag; africanWall(ctx); ag.name = 'african-wall'; g.add(ag); } catch (e) { console.warn('african wall skipped:', course.id, e.message); }
  try { const dg = new THREE.Group(); ctx.g = dg; drag = dress(ctx); g.add(dg); } catch (e) { console.warn('room dressing skipped:', course.id, e.message); drag = []; }
  try { const ag = new THREE.Group(); ctx.g = ag; africanSet(ctx); ag.name = 'african-set'; g.add(ag); } catch (e) { console.warn('african set skipped:', course.id, e.message); }
  try {
    const pts = [];
    for (const r of racks) { r.o.updateMatrix(); for (const p of rackLeds(12)) pts.push({ pos: p.clone().applyMatrix4(r.o.matrix), ry: r.o.rotation.y }); }
    leds = ledField(pts); if (leds) g.add(leds);
  } catch (e) { console.warn('rack lights skipped', e.message); }
  panelM ||= new THREE.MeshStandardMaterial({ emissive: R.practical, emissiveIntensity: 1.1 });
  for (const o of Object.values(props)) o.userData.drag = false;   // game hotspots never move
  const draggables = [...drag, ...g.children.filter(o => o.userData?.drag && !Object.values(props).includes(o))];

  const tickers = []; g.traverse(o => { if (o.isInstancedMesh && o.userData.tick) tickers.push(o.userData.tick); });
  const room = { course, type, group: g, props, placed, narrator, npcs, anchors: null, back: null, panelM, strip, center: new THREE.Vector3(), draggables: [...new Set(draggables)], bounds: { W, D, H }, space, glassSide: ctx.glassSide || null };
  // the walk-through tour closes the open camera side with a front wall and a corridor; taken away afterwards
  let front = null;
  room.closeFront = () => { try { front ||= frontWall({ W, D, H, R, wallM: ctx.wallM, accent: course.accent }); if (!front.parent) g.add(front); } catch (e) { console.warn('front wall skipped', e.message); } };
  room.openFront = () => { if (front?.parent) g.remove(front); };
  room.tick = (t, dt) => { for (const f of tickers) f(dt, room.breach ? 1 : 0); };
  // anchors for the shared light rig
  room.anchors = { key: new THREE.Vector3(2.2, H + 2.2, D / 2 + 4.5), target: new THREE.Vector3(0, .6, -.8), practical: new THREE.Vector3(-W / 4, H - .6, -.6) };
  return room;
}
// Server rooms: the course data puts an office desk in the middle of the floor. Real server rooms keep the floor
// clear and seat operators at a NOC bench along a side wall, under the wall display. Desks become one bench,
// chairs line up in front of it, and everything that sat on a desk (and the router) goes on the bench top.
const TOP_ORDER = ['monitor', 'k:computerScreen', 'laptop', 'k:laptop', 'router', 'deskphone', 'mobile', 'cup', 'lamp', 'sticky', 'badge'];
const MOVABLE_DECOR = /^(bin|plant|parcel|k:trashcan|k:pottedPlant|k:cardboardBox)/;
function serverLayout(all, { W, D, sx, sz, sideMount, narrator }) {
  const desks = [], seats = [], tops = [];
  all.forEach((e, i) => {
    const k = e[0];
    if (SURFACES.has(k)) desks.push(i); else if (k === 'chair' || k === 'k:chairDesk' || k === 'k:chair') seats.push(i);
    else if (TOP_ORDER.includes(k)) tops.push(i);
  });
  if (!desks.length && !tops.length) return null;
  const len = THREE.MathUtils.clamp(.75 * tops.length, 2.4, 3.6);
  // the side wall that carries a wall display is the NOC wall; else the side with fewer things against it
  const screenSide = all.find(e => e[0] === 'wallscreen' && sideMount(e[0], e[3] || 0));
  const sides = screenSide ? [screenSide[1] < 0 ? -1 : 1, screenSide[1] < 0 ? 1 : -1] : [-1, 1];
  const moving = new Set([...desks, ...seats, ...tops]);
  const blockers = all.map((e, i) => ({ e, i })).filter(({ e, i }) => !moving.has(i) && !MOVABLE_DECOR.test(e[0]) && !(sideMount(e[0], e[3] || 0)) && e[0] !== 'wallscreen' && e[0] !== 'board')
    .map(({ e }) => ({ x: sx(e[1]), z: sz(e[2]), r: e[0] === 'npc' ? .5 : e[0] === 'rack' ? .65 : .45 }));
  const [nx, nz] = narrator || [-2.6, 1.2]; blockers.push({ x: sx(nx), z: sz(nz) + .3, r: .55 });
  let pick = null;
  for (const s of sides) for (const zc of [0, .4, -.4, .8, -.8, 1.2, 1.6]) {
    if (pick) break;
    if (zc - len / 2 < -D / 2 + .35 || zc + len / 2 > D / 2 - .3) continue;
    const xin = s * (W / 2 - 1.75); // the bench plus a row of chairs reaches this far into the room
    const clash = blockers.some(b => (s < 0 ? b.x - b.r < -W / 2 + 1.75 + .05 : b.x + b.r > W / 2 - 1.75 - .05) && b.z + b.r > zc - len / 2 - .2 && b.z - b.r < zc + len / 2 + .2);
    if (!clash) pick = { s, zc, xin };
  }
  if (!pick) return null;
  const { s, zc } = pick, bx = s * (W / 2 - .42), ry = s < 0 ? Math.PI / 2 : -Math.PI / 2;
  for (const i of desks) all[i][5] = { skip: true };
  const order = [...tops].sort((a, b) => TOP_ORDER.indexOf(all[a][0]) - TOP_ORDER.indexOf(all[b][0]));
  order.forEach((i, n) => {
    const k = all[i][0], screenish = k === 'monitor' || k === 'k:computerScreen';
    const z = zc - len / 2 + (n + .5) * len / order.length, x = bx - s * (screenish ? -.12 : .12);
    all[i][5] = { abs: [x, z, ry], top: true, y: k === 'router' ? .75 : undefined };
  });
  seats.forEach((i, n) => { const z = zc - len / 2 + (n + .5) * len / Math.max(1, seats.length); all[i][5] = { abs: [s * (W / 2 - 1.2), z, -ry] }; });
  // the side display above the bench is raised onto the wall, clear of the operators' monitors
  for (const e of all) if (e[0] === 'wallscreen' && sideMount(e[0], e[3] || 0) && (e[1] < 0 ? -1 : 1) === s) e[5] = { abs: [s * (W / 2 - .06), sz(e[2]), s < 0 ? Math.PI / 2 : -Math.PI / 2], wallMount: true, opts: { wallMount: true, y0: 2.42 } };
  // bins, boxes and plants in the operators' way move further into the room
  for (const e of all) if (MOVABLE_DECOR.test(e[0]) && !e[5]) { const x = sx(e[1]), z = sz(e[2]); if (Math.abs(x) > W / 2 - 1.8 && Math.sign(x) === s && z > zc - len / 2 - .4 && z < zc + len / 2 + .4) e[5] = { abs: [s * (W / 2 - 2.0), z, -(e[3] || 0) * Math.PI / 180] }; }
  return { x: bx, z: zc, ry, len };
}
// SOC: the course's back wall screens become cells of one video wall grid, and a whiteboard that the data put on
// the back wall moves to a free stretch of side wall (the video wall needs the whole back wall).
const TALL = /^(rack|shelf|vault|door|desk|table|k:desk|k:table|k:bookcase|kf:cabinet|kf:shelf|k:kitchen)/;
function socLayout(all, { W, D, H, sx, sz, sideMount }) {
  const grid = socGrid(W, H), cells = [...grid.cells];
  for (const e of all) {
    if (e[0] !== 'wallscreen' || sideMount('wallscreen', e[3] || 0) || !cells.length) continue;
    const c = cells.shift(), label = typeof e[4] === 'object' && e[4]?.label ? e[4].label : 'INCIDENT QUEUE';
    e[5] = { abs: [c.x, -D / 2 + .065, 0], tile: true, opts: { tile: { w: c.w, h: c.h, y: c.y }, label } };
  }
  for (const e of all) {
    if (e[0] !== 'board' || sideMount('board', e[3] || 0)) continue;
    const pref = e[1] < 0 ? [-1, 1] : [1, -1];
    let done = false;
    for (const s of pref) for (const zc of [1.4, .9, .4, -.1, 1.9, -.6]) {
      if (done || zc - 1.35 < -D / 2 + .1 || zc + 1.35 > D / 2 - .1) continue;
      const clash = all.some(o => o !== e && !o[5]?.skip && (TALL.test(o[0]) || sideMount(o[0], o[3] || 0)) && Math.sign(o[1]) === s && Math.abs(sx(o[1])) > W / 2 - 1.3 && Math.abs(sz(o[2]) - zc) < 1.35 + .5);
      if (!clash) { e[5] = { abs: [s * (W / 2 - .12), zc, s < 0 ? Math.PI / 2 : -Math.PI / 2], side: s }; done = true; }
    }
  }
  return { grid, free: cells };
}

// Loose furniture the learner may push around in tour mode (game hotspots never move).
const FACING = /^(board|wallscreen|printer|vault|keysafe|cabinet|noticeboard|poster|shredder|rack|menuboard)$/;
const WALL_FRONT = /^(board|wallscreen|noticeboard|keysafe|poster|menuboard|cabinet|door)$/;
const LOOSE = /^(plant|chair|bin|parcel|k:pottedPlant|k:chair|k:trashcan|k:cardboardBox|kr:chair|kf:cactus|k:lamp|kf:lamp|kcb:bench|bench|k:coatRack|beanbag|tripod|trolley|kiosk|strelitzia|spekboom)/;

// The original plain shell, kept as the fallback if the interior build fails.
function legacyShell(g, R, W, D, H) {
  const wallM = new THREE.MeshStandardMaterial({ color: R.wall, roughness: .9 });
  const trimM = new THREE.MeshStandardMaterial({ color: shade(R.wall, .72), roughness: .8 });
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; o.castShadow = true; g.add(o); return o; };
  box(W, H, .2, wallM, 0, H / 2, -D / 2 - .1);
  box(.2, H, D, wallM, -W / 2 - .1, H / 2, 0); box(.2, H, D, wallM, W / 2 + .1, H / 2, 0);
  box(W, .12, .04, trimM, 0, .06, -D / 2 + .02); box(.04, .12, D, trimM, -W / 2 + .02, .06, 0); box(.04, .12, D, trimM, W / 2 - .02, .06, 0);
  const sky = ['morning', 'day', 'golden'].includes(R.sky) ? photoSky(R.sky) : skyTexture(R.sky);
  if (sky) {
    const ww = W * .55, wh = H * .5, wx = -W * .12, wy = H * .58;
    box(ww + .16, .1, .14, trimM, wx, wy - wh / 2 - .05, -D / 2 + .02); box(ww + .16, .08, .1, trimM, wx, wy + wh / 2 + .04, -D / 2 + .02);
    for (const s of [-1, 0, 1]) box(.06, wh, .08, trimM, wx + s * ww / 2, wy, -D / 2 + .03);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ map: sky, toneMapped: false }));
    glass.position.set(wx, wy, -D / 2 + .005); g.add(glass);
  }
  const panelM = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: R.practical, emissiveIntensity: 1.1 });
  for (const px of [-W / 4, W / 4]) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.2, .05, .7), panelM); p.position.set(px, H - .04, -.6); g.add(p); }
  return panelM;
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
