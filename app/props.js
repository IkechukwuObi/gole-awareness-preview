// Procedural low poly prop kit. Every course environment is built from these, so a new course only needs data.
import * as THREE from 'three';

const mats = new Map();
export function mat(color, emissive = 0, ei = 0) {
  const key = `${color}|${emissive}|${ei}`;
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: .62, metalness: .12, flatShading: true }));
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
  mobile(g) { C(g, .05, .09, .8, '#1f2f52', 0, .4, 0, 8); B(g, .16, .02, .3, '#111827', 0, .82, 0); const s = screen(g, .14, .27, 0, .832, 0, '#4ba6ff'); s.rotation.x = -Math.PI / 2; g.userData.screen = s; g.userData.liftable = true; },
  chair(g) { B(g, .5, .07, .5, '#26324d', 0, .48, 0); B(g, .5, .55, .07, '#26324d', 0, .78, .23); C(g, .04, .04, .44, '#111', 0, .24, 0, 6); C(g, .25, .25, .03, '#111', 0, .03, 0, 10); shadow(g, .8, .8); },
  plant(g) { C(g, .2, .16, .35, '#c2683a', 0, .175, 0, 10); S(g, .32, '#2f8a5a', 0, .62, 0); S(g, .22, '#3aa66b', .15, .82, .05); S(g, .18, '#277a4e', -.14, .78, -.06); shadow(g, .8, .8); },
  shelf(g) { B(g, 1.2, 1.8, .4, '#1f2f52', 0, .9, 0); for (let i = 0; i < 4; i++) { B(g, 1.1, .03, .36, '#2c406b', 0, .25 + i * .45, .01); for (let j = 0; j < 5; j++) B(g, .12, .3, .26, ['#4ba6ff', '#ffb020', '#03d9cc', '#a78bfa', '#ff4a5c'][(i + j) % 5], -.4 + j * .2, .42 + i * .45, .02); } shadow(g, 1.5, .7); },
  rack(g) { B(g, .8, 2, .9, '#0d1424', 0, 1, 0); for (let i = 0; i < 10; i++) { B(g, .7, .12, .02, '#1a2540', 0, .3 + i * .16, .455); B(g, .03, .03, .02, i % 3 ? '#03d9cc' : '#4ba6ff', .28, .3 + i * .16, .47, i % 3 ? '#03d9cc' : '#4ba6ff', 2); } shadow(g, 1.1, 1.2); },
  door(g) { B(g, 1.2, 2.3, .14, '#24365e', 0, 1.15, 0); B(g, 1, 2.1, .02, '#3a5a9a', 0, 1.08, .08); S(g, .04, '#ffb020', .38, 1.05, .1); },
  gate(g) { for (const x of [-.9, .9]) B(g, .3, 1, 1, '#2c406b', x, .5, 0); B(g, 1.5, .05, .05, '#ff4a5c', 0, .85, 0, '#ff4a5c', 1); for (const x of [-.9, .9]) B(g, .14, .08, .14, '#03d9cc', x, 1.04, .3, '#03d9cc', 2); shadow(g, 2.4, 1.4); },
  car(g) { B(g, 1.9, .5, .9, '#3b5998', 0, .45, 0); B(g, 1, .4, .82, '#2f4878', -.1, .85, 0); for (const [x, z] of [[-.6, -.45], [.6, -.45], [-.6, .45], [.6, .45]]) { const w = C(g, .2, .2, .12, '#111', x, .2, z, 12); w.rotation.x = Math.PI / 2; } B(g, .05, .1, .2, '#ffe9a8', .96, .5, .28, '#ffe9a8', 1.5); B(g, .05, .1, .2, '#ffe9a8', .96, .5, -.28, '#ffe9a8', 1.5); shadow(g, 2.4, 1.3); },
  router(g) { B(g, .4, .08, .26, '#e8eef8', 0, .04, 0); for (const x of [-.14, .14]) B(g, .02, .3, .02, '#e8eef8', x, .22, -.1); for (let i = 0; i < 4; i++) B(g, .02, .02, .01, '#34d399', -.1 + i * .07, .06, .135, '#34d399', 2); shadow(g, .6, .5); },
  sofa(g) { B(g, 1.8, .4, .8, '#5b3a6e', 0, .3, 0); B(g, 1.8, .5, .2, '#5b3a6e', 0, .65, -.3); B(g, .2, .3, .8, '#4a2e5a', -.9, .55, 0); B(g, .2, .3, .8, '#4a2e5a', .9, .55, 0); shadow(g, 2.2, 1.1); },
  cup(g) { C(g, .05, .04, .1, '#f2f2f2', 0, .83, 0, 10); },
  board(g, o) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: textTexture(o.label || 'NOTES', { bg: '#e8eef8', fg: '#0a1a38', accent: o.accent, size: 44 }), toneMapped: false })); m.position.set(0, 1.5, 0); g.add(m); B(g, 2.7, 1.4, .04, '#9aa7bd', 0, 1.5, -.03); },
  wallscreen(g, o) { B(g, 3, 1.7, .1, '#0b1530', 0, 1.9, 0); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 1.56), new THREE.MeshBasicMaterial({ map: textTexture(o.label || 'GOLE', { accent: o.accent, size: 72 }), toneMapped: false })); m.position.set(0, 1.9, .06); g.add(m); g.userData.screen = m; for (const x of [-1.2, 1.2]) B(g, .08, 1.1, .08, '#0b1530', x, .55, 0); },
  usb(g) { B(g, .2, .04, .07, '#111', 0, .02, 0); B(g, .07, .025, .05, '#aaa', .13, .02, 0); const r = new THREE.Mesh(new THREE.RingGeometry(.22, .26, 28), new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: .7, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.position.y = .02; g.add(r); g.userData.ring = r; },
  lamp(g) { C(g, .08, .1, .03, '#222', 0, .795, 0, 10); C(g, .015, .015, .4, '#222', 0, 1, 0, 6); const sh = C(g, .06, .14, .14, '#ffb020', 0, 1.2, 0, 12); sh.material = mat('#ffb020', '#ffb020', .6); },
  bench(g) { B(g, 1.6, .08, .45, '#7a5a3a', 0, .45, 0); for (const x of [-.7, .7]) B(g, .08, .45, .4, '#333', x, .22, 0); shadow(g, 1.9, .7); },
  sign(g, o) { B(g, .06, 1.6, .06, '#9aa7bd', 0, .8, 0); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .5), new THREE.MeshBasicMaterial({ map: textTexture(o.label || 'SIGN', { w: 512, h: 196, accent: o.accent, size: 56 }), toneMapped: false, side: THREE.DoubleSide })); m.position.set(0, 1.55, .04); g.add(m); shadow(g, .5, .5); },
  bin(g, o) { C(g, .22, .18, .55, o.label ? '#3a4a6e' : '#2a3a5e', 0, .275, 0, 12); if (o.label) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.36, .14), new THREE.MeshBasicMaterial({ map: textTexture(o.label, { w: 256, h: 96, size: 44, accent: o.accent }), toneMapped: false })); m.position.set(0, .35, .215); g.add(m); } shadow(g, .6, .6); },
  printer(g) { B(g, .8, .45, .6, '#d9e2f0', 0, .5, 0); B(g, .8, .5, .6, '#2a3a5e', 0, .25, 0); B(g, .5, .02, .3, '#ffffff', 0, .74, .1); shadow(g, 1, .8); },
  window(g) { B(g, 2, 1.6, .08, '#9aa7bd', 0, 1.5, 0); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.86, 1.46), new THREE.MeshBasicMaterial({ color: '#1e4a8a', transparent: true, opacity: .8, toneMapped: false })); m.position.set(0, 1.5, .05); g.add(m); B(g, .04, 1.46, .04, '#9aa7bd', 0, 1.5, .06); },
  npc(g, o) { g.add(person({ outfit: o.c || '#3a4a6e', skin: ['#8a5a3c', '#d9a982', '#5e3a24', '#b07f5a'][Math.abs(Math.round((o.c || '').length * 7)) % 4], hairStyle: ['short', 'long', 'bun', 'bald'][Math.floor(Math.random() * 4)] }, .92)); },
  parcel(g) { B(g, .4, .3, .3, '#c79a5a', 0, .15, 0); B(g, .41, .04, .31, '#e8d3a8', 0, .2, 0); shadow(g, .6, .5); },
  vault(g) { B(g, 1.2, 1.6, 1, '#4a5568', 0, .8, 0); const d = C(g, .38, .38, .06, '#718096', 0, .9, .52, 20); d.rotation.x = Math.PI / 2; const h = C(g, .06, .06, .1, '#ffb020', 0, .9, .56, 8); h.rotation.x = Math.PI / 2; shadow(g, 1.6, 1.4); },
  sticky(g) { B(g, .12, .005, .12, '#ffe066', 0, .785, 0, '#ffe066', .2); },
  cloudprop(g) { const m = mat('#e8f1ff', '#4ba6ff', .25); for (const [x, y, z, r] of [[0, 2.4, 0, .7], [.7, 2.2, .1, .5], [-.7, 2.25, 0, .55], [.3, 2.75, -.1, .5], [-.3, 2.7, .1, .45]]) { const s = new THREE.Mesh(sph(r, 14), m); s.position.set(x, y, z); g.add(s); } C(g, .03, .03, 1.6, '#4ba6ff', 0, .8, 0, 6); },
  brain(g) { const m = mat('#e879f9', '#e879f9', .7); const s = new THREE.Mesh(new THREE.IcosahedronGeometry(.45, 1), m); s.position.y = 1.4; g.add(s); g.userData.spin = s; C(g, .3, .4, .9, '#2a1a4a', 0, .45, 0, 8); shadow(g, .9, .9); }
};

export function buildProp(kind, extra, accent) {
  const g = new THREE.Group();
  const opts = typeof extra === 'object' && extra ? { ...extra, accent } : { accent };
  (K[kind] || K.parcel)(g, opts);
  return g;
}
