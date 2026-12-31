// Procedural low poly prop kit. Every course environment is built from these, so a new course only needs data.
import * as THREE from 'three';
import { rackMaterials, strelitzia, protea, spekboom, flagPole } from './interior.js';
import { KINDS, screenArt, boardArt } from './sets.js';

const mats = new Map();
export function mat(color, emissive = 0, ei = 0) {
  const key = `${color}|${emissive}|${ei}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: .62, metalness: .12 }));
  return mats.get(key);
}
const geo = new Map();
const box = (w, h, d) => { const k = `b${w},${h},${d}`; if (!geo.has(k)) geo.set(k, new THREE.BoxGeometry(w, h, d)); return geo.get(k); };
const cyl = (rt, rb, h, s = 16) => { const k = `c${rt},${rb},${h},${s}`; if (!geo.has(k)) geo.set(k, new THREE.CylinderGeometry(rt, rb, h, s)); return geo.get(k); };
const sph = (r, s = 14) => { const k = `s${r},${s}`; if (!geo.has(k)) geo.set(k, new THREE.SphereGeometry(r, s, Math.round(s * .75))); return geo.get(k); };

function B(g, w, h, d, color, x, y, z, e = 0, ei = 0) { const m = new THREE.Mesh(box(w, h, d), mat(color, e, ei)); m.position.set(x, y, z); g.add(m); return m; }
function C(g, rt, rb, h, color, x, y, z, s) { const m = new THREE.Mesh(cyl(rt, rb, h, s), mat(color)); m.position.set(x, y, z); g.add(m); return m; }
function S(g, r, color, x, y, z, e = 0, ei = 0) { const m = new THREE.Mesh(sph(r), mat(color, e, ei)); m.position.set(x, y, z); g.add(m); return m; }

const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
function shadow(g, w, d) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), shadowMat); m.rotation.x = -Math.PI / 2; m.position.y = .012; g.add(m); }

export function textTexture(text, { w = 512, h = 256, bg = '#0a2250', fg = '#ffffff', accent = '#03d9cc', size = 64, sub = '' } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, w, h); gr.addColorStop(0, bg); gr.addColorStop(1, '#04102a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(120,170,230,.18)'; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
  x.fillStyle = accent; x.fillRect(0, h - 10, w, 10);
  x.fillStyle = fg; x.font = `700 ${size}px Sora, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  let s = size; while (x.measureText(text).width > w * .88 && s > 16) { s -= 4; x.font = `700 ${s}px Sora, Arial, sans-serif`; }
  x.fillText(text, w / 2, sub ? h * .42 : h / 2);
  if (sub) { x.fillStyle = accent; x.font = `600 ${Math.round(s * .45)}px Sora, Arial, sans-serif`; x.fillText(sub, w / 2, h * .72); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function screen(g, w, h, x, y, z, color = '#1e6fd9') {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, toneMapped: false })); m.position.set(x, y, z); g.add(m); return m;
}

// A stylised person, used for narrators and background staff.
export function person({ skin = '#8a5a3c', hair = '#111', hairStyle = 'short', outfit = '#13306e', glasses = false } = {}, scale = 1) {
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  g.add(body); shadow(g, .9, .9);
  const legs = new THREE.Mesh(cyl(.13, .15, .7, 8), mat('#1a2236')); legs.position.y = .35; body.add(legs);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.26, .45, 4, 10), mat(outfit)); torso.position.y = 1.02; body.add(torso);
  head.position.y = 1.62; body.add(head);
  head.add(new THREE.Mesh(sph(.22, 18), mat(skin)));
  const H = mat(hair);
  const add = (m, x, y, z) => { m.position.set(x, y, z); head.add(m); return m; };
  if (hairStyle === 'puff') { add(new THREE.Mesh(new THREE.SphereGeometry(.235, 18, 12, 0, Math.PI * 2, 0, Math.PI * .5), H), 0, .03, 0); add(new THREE.Mesh(sph(.14), H), 0, .2, -.14); }
  else if (hairStyle === 'short') add(new THREE.Mesh(new THREE.SphereGeometry(.232, 18, 12, 0, Math.PI * 2, 0, Math.PI * .42), H), 0, .03, -.01);
  else if (hairStyle === 'long') { add(new THREE.Mesh(new THREE.SphereGeometry(.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * .5), H), 0, .02, 0); add(new THREE.Mesh(box(.42, .42, .12), H), 0, -.18, -.14); }
  else if (hairStyle === 'braids' || hairStyle === 'locs') { add(new THREE.Mesh(new THREE.SphereGeometry(.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * .5), H), 0, .02, 0); for (let i = -2; i <= 2; i++) add(new THREE.Mesh(cyl(.025, .025, .38, 5), H), i * .08, -.16, -.17); }
  else if (hairStyle === 'bun') { add(new THREE.Mesh(new THREE.SphereGeometry(.235, 18, 12, 0, Math.PI * 2, 0, Math.PI * .45), H), 0, .03, 0); add(new THREE.Mesh(sph(.09), H), 0, .16, -.2); }
  else if (hairStyle === 'afro') add(new THREE.Mesh(sph(.33, 16), H), 0, .1, -.05);
  else if (hairStyle === 'scarf') { const sc = mat('#2b5aa8'); add(new THREE.Mesh(new THREE.SphereGeometry(.25, 18, 12, 0, Math.PI * 2, 0, Math.PI * .62), sc), 0, .0, -.01); add(new THREE.Mesh(cyl(.2, .27, .18, 12), sc), 0, -.24, -.02); }
  if (glasses) { const gm = new THREE.MeshBasicMaterial({ color: 0x03d9cc }); for (const x of [-.08, .08]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.05, .009, 6, 16), gm); r.position.set(x, .02, .205); head.add(r); } }
  for (const x of [-.075, .075]) add(new THREE.Mesh(sph(.022, 8), mat('#0a0a0a')), x, .02, .2);
  const mouth = add(new THREE.Mesh(sph(.035, 10), mat('#3a1414')), 0, -.09, .2); mouth.scale.set(1.3, .25, .5);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .45, 3, 6), mat(outfit)); arm.position.set(s * .33, 1, 0); arm.rotation.z = s * .12; body.add(arm); }
  g.scale.setScalar(scale);
  g.userData = { head, mouth, body };
  return g;
}

const K = {
  desk(g) { B(g, 1.6, .08, .8, '#2a3f6b', 0, .74, 0); for (const [x, z] of [[-.74, -.34], [.74, -.34], [-.74, .34], [.74, .34]]) B(g, .06, .74, .06, '#1a2744', x, .37, z); shadow(g, 2, 1.2); },
  table(g) { B(g, 2.4, .08, 1.1, '#3a2f2a', 0, .74, 0); C(g, .1, .14, .74, '#1a1a22', -.8, .37, 0); C(g, .1, .14, .74, '#1a1a22', .8, .37, 0); shadow(g, 2.8, 1.5); },
  monitor(g) { B(g, .9, .55, .05, '#0b1530', 0, 1.18, 0); g.userData.screen = screen(g, .84, .49, 0, 1.18, .028); B(g, .06, .3, .06, '#0b1530', 0, .92, -.02); B(g, .3, .02, .2, '#0b1530', 0, .79, 0); },
  laptop(g) { B(g, .6, .03, .42, '#9aa7bd', 0, .795, 0); const lid = new THREE.Group(); lid.position.set(0, .81, -.2); lid.rotation.x = -.25; g.add(lid);
    B(lid, .6, .4, .02, '#9aa7bd', 0, .2, 0); g.userData.screen = screen(lid, .54, .34, 0, .2, .012); },
  deskphone(g) { B(g, .3, .08, .24, '#1a2236', 0, .8, 0); B(g, .28, .05, .08, '#26324d', 0, .86, -.06); g.userData.screen = screen(g, .12, .06, .05, .845, .07, '#03d9cc'); g.userData.screen.rotation.x = -1; },
  // A smartphone lying face up at desk height: room.js puts it on a desk, or on a small side table when none is near.
  mobile(g) {
    const y = .757;
    B(g, .078, .008, .16, '#16181d', 0, y, 0); B(g, .074, .002, .156, '#2a2e36', 0, y - .005, 0);
    const s = screen(g, .068, .146, 0, y + .0045, 0, '#4ba6ff'); s.rotation.x = -Math.PI / 2; g.userData.screen = s;
    B(g, .012, .003, .012, '#0b0c0f', -.022, y - .006, -.065); // camera bump on the back
  },
  chair(g) { B(g, .5, .07, .5, '#26324d', 0, .48, 0); B(g, .5, .55, .07, '#26324d', 0, .78, .23); C(g, .04, .04, .44, '#111', 0, .24, 0, 6); C(g, .25, .25, .03, '#111', 0, .03, 0, 10); shadow(g, .8, .8); },
  plant(g) { C(g, .2, .16, .35, '#c2683a', 0, .175, 0, 10); S(g, .32, '#2f8a5a', 0, .62, 0); S(g, .22, '#3aa66b', .15, .82, .05); S(g, .18, '#277a4e', -.14, .78, -.06); shadow(g, .8, .8); },
  shelf(g) { B(g, 1.2, 1.8, .4, '#1f2f52', 0, .9, 0); for (let i = 0; i < 4; i++) { B(g, 1.1, .03, .36, '#2c406b', 0, .25 + i * .45, .01); for (let j = 0; j < 5; j++) B(g, .12, .3, .26, ['#4ba6ff', '#ffb020', '#03d9cc', '#a78bfa', '#ff4a5c'][(i + j) % 5], -.4 + j * .2, .42 + i * .45, .02); } shadow(g, 1.5, .7); },
  rack(g) {
    // a 42U, 600 mm cabinet: perforated front door look, servers and patch panels behind (LEDs are added per room)
    const m = rackMaterials();
    const body = new THREE.Mesh(box(.6, 2.05, 1.0), m.body); body.position.y = 1.025; body.castShadow = true; body.receiveShadow = true; g.add(body);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(.56, 2.0), m.front); front.position.set(0, 1.025, .501); g.add(front);
    B(g, .6, .03, 1.0, '#0d0f12', 0, 2.065, 0); for (const x of [-.29, .29]) B(g, .02, 2.0, .02, '#2a2e35', x, 1.025, .505);
    shadow(g, .9, 1.3);
  },
  door(g) {
    // aluminium framed glass door with a push bar and an access card reader beside it
    B(g, 1.24, .08, .16, '#2a2e35', 0, 2.24, 0); for (const x of [-.58, .58]) B(g, .08, 2.28, .16, '#2a2e35', x, 1.14, 0);
    const gl = new THREE.Mesh(box(1.08, 2.18, .02), new THREE.MeshStandardMaterial({ color: '#9fb8c8', transparent: true, opacity: .35, roughness: .05, metalness: .2 })); gl.position.set(0, 1.1, .02); g.add(gl);
    B(g, .8, .04, .05, '#c9ced6', 0, 1.05, .07); B(g, .16, .3, .16, '#3a4048', 0, .15, .02);
    B(g, .09, .14, .03, '#15171b', .78, 1.25, .08); B(g, .02, .02, .01, '#34d399', .78, 1.3, .1, '#34d399', 2);
  },
  gate(g, o) { KINDS.gate(g, o); },
  oldgate(g) { for (const x of [-.9, .9]) B(g, .3, 1, 1, '#2c406b', x, .5, 0); B(g, 1.5, .05, .05, '#ff4a5c', 0, .85, 0, '#ff4a5c', 1); for (const x of [-.9, .9]) B(g, .14, .08, .14, '#03d9cc', x, 1.04, .3, '#03d9cc', 2); shadow(g, 2.4, 1.4); },
  car(g, o) { KINDS.car(g, o); },
  oldcar(g) { B(g, 1.9, .5, .9, '#3b5998', 0, .45, 0); B(g, 1, .4, .82, '#2f4878', -.1, .85, 0); for (const [x, z] of [[-.6, -.45], [.6, -.45], [-.6, .45], [.6, .45]]) { const w = C(g, .2, .2, .12, '#111', x, .2, z, 12); w.rotation.x = Math.PI / 2; } B(g, .05, .1, .2, '#ffe9a8', .96, .5, .28, '#ffe9a8', 1.5); B(g, .05, .1, .2, '#ffe9a8', .96, .5, -.28, '#ffe9a8', 1.5); shadow(g, 2.4, 1.3); },
  router(g) { B(g, .4, .08, .26, '#e8eef8', 0, .04, 0); for (const x of [-.14, .14]) B(g, .02, .3, .02, '#e8eef8', x, .22, -.1); for (let i = 0; i < 4; i++) B(g, .02, .02, .01, '#34d399', -.1 + i * .07, .06, .135, '#34d399', 2); shadow(g, .6, .5); },
  sofa(g) { B(g, 1.8, .4, .8, '#5b3a6e', 0, .3, 0); B(g, 1.8, .5, .2, '#5b3a6e', 0, .65, -.3); B(g, .2, .3, .8, '#4a2e5a', -.9, .55, 0); B(g, .2, .3, .8, '#4a2e5a', .9, .55, 0); shadow(g, 2.2, 1.1); },
  cup(g) { C(g, .05, .04, .1, '#f2f2f2', 0, .83, 0, 10); },
  board(g, o) {
    // a real whiteboard: aluminium frame, marker tray, the team's writing on it
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: o.lines || o.notes ? boardArt(o.label || 'NOTES', o.lines, o.notes, o.accent) : whiteboardTexture(o.label || 'NOTES', o.accent), roughness: .25, metalness: 0 })); g.userData.board = m;
    m.position.set(0, 1.5, .012); g.add(m);
    B(g, 2.68, 1.38, .03, '#b9c0c8', 0, 1.5, -.004); B(g, 2.0, .04, .08, '#b9c0c8', 0, .84, .04);
    for (const [x, c] of [[-.3, '#1f4fbf'], [-.18, '#c0392b'], [-.06, '#1e8449']]) { const mk = C(g, .012, .012, .13, c, x, .875, .05, 8); mk.rotation.z = Math.PI / 2; }
  },
  wallscreen(g, o) {
    if (o.tile) {
      // one panel of a video wall (the SOC): wall mounted, no stand
      const { w, h, y } = o.tile;
      B(g, w + .02, h + .02, .04, '#050607', 0, y, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: screenTexture(o.label || 'SOC', o.accent), toneMapped: false })); m.position.set(0, y, .022); m.userData.base = '#ffffff'; g.add(m); g.userData.screen = m;
      return;
    }
    // a slim display on a floor stand, or (wallMount: a NOC wall above the operators' bench) high on the wall
    const yc = o.wallMount ? (o.y0 || 2.0) : 1.9;
    B(g, 2.98, 1.7, .06, '#0a0c10', 0, yc, 0); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.62), new THREE.MeshBasicMaterial({ map: o.screen ? screenArt(o.screen, o.label, o.accent) : textTexture(o.label || 'GOLE', { accent: o.accent, size: 72 }), toneMapped: false })); m.position.set(0, yc, .032); m.userData.base = '#ffffff'; g.add(m); g.userData.screen = m;
    if (o.wallMount) { B(g, .6, .4, .04, '#2a2e35', 0, yc, -.04); return; }
    for (const x of [-1.1, 1.1]) { B(g, .06, 1.1, .06, '#2a2e35', x, .55, -.02); B(g, .5, .03, .36, '#2a2e35', x, .015, 0); }
    shadow(g, 3, .6);
  },
  usb(g) { B(g, .2, .04, .07, '#111', 0, .02, 0); B(g, .07, .025, .05, '#aaa', .13, .02, 0); const r = new THREE.Mesh(new THREE.RingGeometry(.22, .26, 28), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: .7, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = .02; g.add(r); g.userData.ring = r; },
  // An access card on a lanyard, lying face up on a desk (social-insider: "Access badge lying face up").
  badge(g) { B(g, .12, .006, .08, '#f3f6fb', 0, .783, 0); B(g, .12, .007, .018, '#03d9cc', 0, .784, -.031); B(g, .03, .007, .035, '#5b6b88', -.03, .784, .01); B(g, .02, .004, .26, '#1e3a8a', 0, .781, -.17); },
  lamp(g) { C(g, .08, .1, .03, '#222', 0, .795, 0, 10); C(g, .015, .015, .4, '#222', 0, 1, 0, 6); const sh = C(g, .06, .14, .14, '#ffb020', 0, 1.2, 0, 12); sh.material = mat('#ffb020', '#ffb020', .6); },
  bench(g) { B(g, 1.6, .08, .45, '#7a5a3a', 0, .45, 0); for (const x of [-.7, .7]) B(g, .08, .45, .4, '#333', x, .22, 0); shadow(g, 1.9, .7); },
  sign(g, o) {
    if (o.label) {
      // a wayfinding sign on a post: white panel, dark lettering, a bar in the course colour; readable from both sides
      C(g, .025, .025, 1.75, '#3a3f47', 0, .875, 0, 10); C(g, .2, .22, .03, '#2a2e35', 0, .015, 0, 20);
      B(g, 1.24, .46, .03, '#e9edf2', 0, 1.55, 0);
      const t = wayTexture(o.label, o.accent);
      for (const [z, ry] of [[.017, 0], [-.017, Math.PI]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .42), new THREE.MeshStandardMaterial({ map: t, roughness: .5 })); m.position.set(0, 1.55, z); m.rotation.y = ry; g.add(m); }
      shadow(g, .5, .5); return;
    }
    // an A-frame pavement sign with a printed QR poster on both faces
    const poster = qrPosterTexture(o.id === 'qrsign' ? 'parking' : 'wifi', o.accent), a = .2, h = 1.0;
    // two leaves hinged at the top, feet apart; s = -1 is the front leaf (feet towards +z), s = 1 the back one
    const top = h * Math.cos(a);
    for (const s of [1, -1]) {
      const leaf = new THREE.Group(); leaf.position.set(0, top, 0); leaf.rotation.x = s * a; g.add(leaf);
      B(leaf, .62, h, .025, '#1d2433', 0, -h / 2, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.54, .9), new THREE.MeshStandardMaterial({ map: poster, roughness: .55 }));
      m.position.set(0, -h / 2 - .01, -s * .0135); if (s > 0) m.rotation.y = Math.PI; leaf.add(m);
    }
    B(g, .6, .03, .03, '#2a2e35', 0, top + .005, 0); // hinge
    for (const x of [-.27, .27]) B(g, .012, .012, 2 * (top - .4) * Math.tan(a), '#8a8f96', x, .4, 0);
    shadow(g, .8, .7);
  },
  bin(g, o) {
    // an office bin: brushed steel body (or a coloured recycling bin when it carries a label), darker rim and liner
    C(g, .17, .145, .46, o.label ? '#2f5d8a' : '#7d848d', 0, .23, 0, 20); C(g, .175, .175, .025, '#3a3f47', 0, .465, 0, 20); C(g, .15, .15, .01, '#15171b', 0, .47, 0, 20); if (o.label) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.26, .1), new THREE.MeshBasicMaterial({ map: textTexture(o.label, { w: 256, h: 96, size: 44, accent: o.accent }), toneMapped: false })); m.position.set(0, .3, .168); g.add(m); } shadow(g, .5, .5); },
  printer(g, o) {
    // an office multifunction printer on its cabinet, or (small) a home inkjet standing on a table
    if (o.small) { const y = o.y0 ?? .75; B(g, .44, .16, .34, '#e9edf2', 0, y + .08, 0); B(g, .3, .01, .12, '#ffffff', 0, y + .17, -.08); B(g, .3, .02, .14, '#2a2e35', 0, y + .05, .18); return; }
    B(g, .62, .55, .55, '#e9edf2', 0, .62, 0); B(g, .62, .34, .55, '#2a2e35', 0, .17, 0); B(g, .5, .03, .3, '#ffffff', 0, .92, .05); B(g, .3, .02, .2, '#f4f4f4', .05, .5, .29); B(g, .14, .06, .02, '#1b1d21', .18, .86, .28); shadow(g, .9, .8);
  },
  window(g) { B(g, 2, 1.6, .08, '#9aa7bd', 0, 1.5, 0); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.46), new THREE.MeshBasicMaterial({ color: '#1e4a8a', transparent: true, opacity: .8, toneMapped: false })); m.position.set(0, 1.5, .05); g.add(m); B(g, .04, 1.46, .04, '#9aa7bd', 0, 1.5, .06); },
  npc(g, o) { g.add(person({ outfit: o.c || '#3a4a6e', skin: ['#8a5a3c', '#d9a982', '#5e3a24', '#b07f5a'][Math.abs(Math.round((o.c || '').length * 7)) % 4], hairStyle: ['short', 'long', 'bun', 'bald'][Math.floor(Math.random() * 4)] }, .92)); },
  parcel(g) { B(g, .4, .3, .3, '#c79a5a', 0, .15, 0); B(g, .41, .04, .31, '#e8d3a8', 0, .2, 0); shadow(g, .6, .5); },
  vault(g) { B(g, 1.2, 1.6, 1, '#4a5568', 0, .8, 0); const d = C(g, .38, .38, .06, '#718096', 0, .9, .52, 20); d.rotation.x = Math.PI / 2; const h = C(g, .06, .06, .1, '#ffb020', 0, .9, .56, 8); h.rotation.x = Math.PI / 2; shadow(g, 1.6, 1.4); },
  sticky(g) { B(g, .12, .005, .12, '#ffe066', 0, .785, 0, '#ffe066', .2); },
  // The cloud team's NOC display: two panels hung from the ceiling on drop rods, showing tenant health and external
  // sharing for the company's Microsoft 365 style tenant (no real logos).
  cloudprop(g) {
    const y = 2.62, w = 1.46, h = .82;
    for (const [x, k] of [[-.76, 0], [.76, 1]]) {
      B(g, w + .04, h + .04, .05, '#0a0c10', x, y, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tenantTexture(k), toneMapped: false })); m.position.set(x, y, .027); g.add(m);
      for (const dx of [-.35, .35]) C(g, .012, .012, 3.4 - y - h / 2, '#2a2e35', x + dx, (3.4 + y + h / 2) / 2, -.01, 6);
    }
    B(g, 3.0, .04, .06, '#2a2e35', 0, y + h / 2 + .03, -.01);
  },
  brain(g) { const m = mat('#e879f9', '#e879f9', .7); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(.45, 1), m); s.position.y = 1.4; g.add(s); g.userData.spin = s; C(g, .3, .4, .9, '#2a1a4a', 0, .45, 0, 8); shadow(g, .9, .9); }
};

// South African dressing pieces, also usable from data.js as prop kinds.
const EXTRA = { strelitzia: () => strelitzia(), protea: () => protea(false), spekboom: () => spekboom(), flag: () => flagPole() };

function whiteboardTexture(label, accent = '#1f4fbf') {
  // drawn at 1024 x 512, or half that on phones (a quarter of the memory)
  const small = matchMedia('(pointer: coarse)').matches, c = document.createElement('canvas'); c.width = small ? 512 : 1024; c.height = small ? 256 : 512; const x = c.getContext('2d');
  if (small) x.scale(.5, .5);
  x.fillStyle = '#fbfcfd'; x.fillRect(0, 0, 1024, 512);
  const gr = x.createLinearGradient(0, 0, 1024, 512); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(210,220,230,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 512);
  x.fillStyle = '#1a3f9a'; x.font = '700 64px Arial, sans-serif'; x.textAlign = 'left';
  let s = 64; while (x.measureText(label).width > 900 && s > 24) { s -= 4; x.font = `700 ${s}px Arial, sans-serif`; }
  x.fillText(label, 48, 96);
  x.strokeStyle = '#1a3f9a'; x.lineWidth = 4; x.beginPath(); x.moveTo(48, 116); x.lineTo(48 + Math.min(900, x.measureText(label).width), 120); x.stroke();
  x.font = '500 30px Arial, sans-serif'; x.fillStyle = '#2b2b2b';
  ['Check the sender, not the name', 'Verify on a known number', 'Report it: ext 4040'].forEach((l, i) => { x.fillText('•  ' + l, 60, 190 + i * 52); });
  // sticky notes
  [['#fff07a', 700, 170], ['#ffc4d6', 840, 200], ['#b8f0c8', 720, 320]].forEach(([col, nx, ny], i) => { x.save(); x.translate(nx, ny); x.rotate((i - 1) * .05); x.fillStyle = col; x.fillRect(0, 0, 120, 110); x.fillStyle = 'rgba(0,0,0,.6)'; x.font = '500 20px Arial'; x.fillText(['MFA', 'Patch Fri', 'Backups?'][i], 12, 40); x.restore(); });
  x.strokeStyle = accent; x.lineWidth = 5; x.beginPath(); x.moveTo(520, 420); x.bezierCurveTo(580, 380, 640, 460, 690, 400); x.stroke();
  x.beginPath(); x.moveTo(690, 400); x.lineTo(670, 398); x.moveTo(690, 400); x.lineTo(684, 418); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function buildProp(kind, extra, accent) {
  if (!K[kind] && EXTRA[kind]) return EXTRA[kind]();
  if (!K[kind] && KINDS[kind]) { const g = new THREE.Group(); KINDS[kind](g, typeof extra === 'object' && extra ? { ...extra, accent } : { accent, id: typeof extra === 'string' ? extra : null }); return g; }
  const g = new THREE.Group();
  const opts = typeof extra === 'object' && extra ? { ...extra, accent } : { accent, id: typeof extra === 'string' ? extra : null };
  (K[kind] || K.parcel)(g, opts);
  return g;
}

// ---------- printed and on-screen textures ----------
const texMemo = new Map();
function memoTex(key, w, h, draw) {
  if (texMemo.has(key)) return texMemo.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texMemo.set(key, t); return t;
}
// A QR-code-looking pattern (finder squares, timing rows, seeded modules). It is decoration: it encodes nothing.
function drawQr(x, px, py, size, seed = 7) {
  const n = 29, m = size / n; let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  x.fillStyle = '#ffffff'; x.fillRect(px - m * 2, py - m * 2, size + m * 4, size + m * 4);
  x.fillStyle = '#111111';
  const finder = (cx, cy) => { x.fillRect(px + cx * m, py + cy * m, 7 * m, 7 * m); x.fillStyle = '#fff'; x.fillRect(px + (cx + 1) * m, py + (cy + 1) * m, 5 * m, 5 * m); x.fillStyle = '#111'; x.fillRect(px + (cx + 2) * m, py + (cy + 2) * m, 3 * m, 3 * m); };
  const inFinder = (i, j) => (i < 8 && j < 8) || (i > n - 9 && j < 8) || (i < 8 && j > n - 9);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (inFinder(i, j)) continue;
    const on = (i === 6 || j === 6) ? (i + j) % 2 === 0 : rnd() > .52;
    if (on) x.fillRect(px + i * m, py + j * m, m + .4, m + .4);
  }
  finder(0, 0); finder(n - 7, 0); finder(0, n - 7);
}
function qrPosterTexture(kind, accent = '#03d9cc') {
  return memoTex(`qr-${kind}-${accent}`, 384, 640, (x, w, h) => {
    x.fillStyle = '#f7f8fa'; x.fillRect(0, 0, w, h);
    const head = kind === 'parking' ? '#1f3f8a' : '#0f2a4a';
    x.fillStyle = head; x.fillRect(0, 0, w, 150);
    x.fillStyle = accent; x.fillRect(0, 150, w, 10);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    if (kind === 'parking') {
      x.font = '800 92px Arial'; x.fillText('P', 70, 112);
      x.font = '700 34px Arial'; x.textAlign = 'left'; x.fillText('VISITOR', 128, 70); x.fillText('PARKING', 128, 112);
      x.textAlign = 'center'; x.fillStyle = '#1a1a1a'; x.font = '700 30px Arial'; x.fillText('Pay R45 per day', w / 2, 210);
      x.font = '500 22px Arial'; x.fillStyle = '#444'; x.fillText('Scan to pay or be clamped', w / 2, 244);
      drawQr(x, 92, 280, 200, 11);
      // the pasted-on sticker look: a slightly crooked white edge around the code
      x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; x.save(); x.translate(w / 2, 380); x.rotate(.03); x.strokeRect(-112, -112, 224, 224); x.restore();
      x.fillStyle = '#c0392b'; x.font = '600 18px Arial'; x.fillText('Gate 2 · Reception', w / 2, 540);
      x.fillStyle = '#666'; x.font = '500 15px Arial'; x.fillText('Enquiries at reception only', w / 2, 600);
    } else {
      x.font = '700 40px Arial'; x.fillText('GUEST Wi-Fi', w / 2, 70);
      x.font = '500 22px Arial'; x.fillText('Free for visitors', w / 2, 112);
      x.fillStyle = '#1a1a1a'; x.font = '700 30px Arial'; x.fillText('Scan here to connect', w / 2, 214);
      drawQr(x, 92, 250, 200, 23);
      x.fillStyle = '#333'; x.font = '600 20px Arial'; x.fillText('Network: Gole-Guest', w / 2, 500);
      x.fillStyle = '#666'; x.font = '500 16px Arial'; x.fillText('Ask reception for the password', w / 2, 534);
      x.fillText('Never enter work logins here', w / 2, 562);
    }
  });
}
function wayTexture(label, accent = '#03d9cc') {
  return memoTex(`way-${label}-${accent}`, 512, 180, (x, w, h) => {
    x.fillStyle = '#f2f4f7'; x.fillRect(0, 0, w, h); x.fillStyle = accent; x.fillRect(0, 0, 18, h);
    x.fillStyle = '#16233d'; x.textAlign = 'center'; x.textBaseline = 'middle';
    let s = 64; x.font = `700 ${s}px Arial`; while (x.measureText(label).width > w * .84 && s > 20) { s -= 4; x.font = `700 ${s}px Arial`; }
    x.fillText(label, w / 2 + 9, h / 2 + 2);
  });
}
// One video wall panel: a title bar with the label and a live looking chart under it.
function screenTexture(label, accent = '#03d9cc') {
  return memoTex(`scr-${label}-${accent}`, 512, 288, (x, w, h) => {
    x.fillStyle = '#071226'; x.fillRect(0, 0, w, h); x.fillStyle = '#0d1d38'; x.fillRect(0, 0, w, 44);
    x.fillStyle = accent; x.fillRect(0, 44, w, 3);
    x.fillStyle = '#e8f0ff'; x.font = '700 24px Arial'; x.textBaseline = 'middle';
    let s = 24; while (x.measureText(label).width > w - 60 && s > 12) { s -= 2; x.font = `700 ${s}px Arial`; }
    x.fillText(label, 14, 23);
    x.fillStyle = '#34d399'; x.beginPath(); x.arc(w - 20, 22, 6, 0, 7); x.fill();
    const big = /MTTR|\d/.test(label) ? label.replace(/^.*?(\d+\s*\w*)$/, '$1') : null;
    if (big && big !== label) { x.fillStyle = '#e8f0ff'; x.font = '800 92px Arial'; x.textAlign = 'center'; x.fillText(big, w / 2, 150); x.font = '600 18px Arial'; x.fillStyle = '#9fb6d8'; x.fillText('mean time to respond · 30 days', w / 2, 220); x.textAlign = 'left'; }
    else {
      x.strokeStyle = 'rgba(80,140,220,.16)'; for (let i = 64; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
      x.font = '600 17px Arial';
      [['P1', 'Ransomware note on finance share', '#ff4a5c'], ['P2', 'MFA fatigue: 14 pushes', '#ffb020'], ['P2', 'Lookalike domain registered', '#ffb020'], ['P3', 'Phish reported by 6 users', '#9fb6d8'], ['P3', 'USB found in parking', '#9fb6d8']]
        .forEach(([p, t, c], i) => { x.fillStyle = c; x.fillRect(14, 70 + i * 42, 34, 24); x.fillStyle = '#071226'; x.font = '700 14px Arial'; x.fillText(p, 20, 83 + i * 42); x.fillStyle = '#dbe6f8'; x.font = '600 17px Arial'; x.fillText(t, 60, 83 + i * 42); });
    }
  });
}
// Tenant health (k 0) and external sharing (k 1) for the cloud room's ceiling display.
function tenantTexture(k) {
  return memoTex(`tenant-${k}`, 640, 360, (x, w, h) => {
    x.fillStyle = '#0a1426'; x.fillRect(0, 0, w, h); x.fillStyle = '#12233f'; x.fillRect(0, 0, w, 52);
    x.fillStyle = '#e8f0ff'; x.font = '700 26px Arial'; x.textBaseline = 'middle'; x.fillText(k ? 'External sharing · last 7 days' : 'Tenant health · Isibani Engineering', 18, 27);
    x.font = '600 20px Arial';
    if (!k) {
      [['Mail and calendar', 'Healthy', '#34d399'], ['Files and sites', 'Healthy', '#34d399'], ['Teams and chat', 'Advisory', '#ffb020'], ['Sign-ins and MFA', 'Healthy', '#34d399'], ['Device compliance', '91%', '#ffb020'], ['Anyone links active', '37', '#ff4a5c']]
        .forEach(([a, b, c], i) => { const y = 84 + i * 45; x.fillStyle = c; x.beginPath(); x.arc(30, y, 8, 0, 7); x.fill(); x.fillStyle = '#dbe6f8'; x.fillText(a, 50, y); x.fillStyle = c; x.textAlign = 'right'; x.fillText(b, w - 24, y); x.textAlign = 'left'; });
    } else {
      const vals = [12, 18, 9, 22, 31, 14, 37];
      vals.forEach((v, i) => { const bh = v * 6.2; x.fillStyle = i === 6 ? '#ff4a5c' : '#1e6fd9'; x.fillRect(40 + i * 82, 300 - bh, 52, bh); x.fillStyle = '#9fb6d8'; x.font = '600 16px Arial'; x.fillText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i], 44 + i * 82, 324); });
      x.fillStyle = '#ffb020'; x.font = '700 20px Arial'; x.fillText('Links to outside the company', 40, 76);
      x.fillStyle = '#ff4a5c'; x.font = '700 18px Arial'; x.fillText('37 "anyone with the link"', 40, 104);
    }
  });
}
