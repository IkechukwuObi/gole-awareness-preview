// Gole HQ: a cutaway office building with one room per course. The home screen shows the whole building;
// opening a course flies the camera into that room and switches the shared light rig to the room's mood.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { preload, kindsFor, prop, play } from './assets.js';
import { buildRoom } from './room.js';
import { textTexture } from './props.js';
import { buildHub, holoStage } from './hub.js';
import { loadPeopleManifest, upgradeToPerson, faceUpdate } from './assets.js';
import { getPrefs } from './prefs.js';
import { stop as stopVoice } from './narrator.js';
import { createStaging } from './acting.js';

const B = { roomW: 10, roomD: 7, roomH: 3.4, gap: .5, slab: .4 };
const PITCH_X = B.roomW + B.gap, PITCH_Y = B.roomH + B.slab;
let R, scene, cam, comp, bloom, timer, talkingFn = () => false, mouthFn = null, hoverCb = null, clickCb = null;
const rooms = new Map(), list = [], pickables = [];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let envRoom = null, envDay = null;
let mode = 'campus', active = null, hovered = null, shake = 0, lowPower = false, autoLow = false;
const rig = {};
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(-9, -9);
// camera tween state
const cur = { p: new THREE.Vector3(0, 14, 60), l: new THREE.Vector3(0, 6, 0) };
let tw = null;
const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// Upright phones in a room: the lesson's text sits in the lower part of the screen, so the picture is lifted. The point
// the camera looks at (the person speaking, the desk) is drawn about a quarter of the way down instead of in the middle,
// and the extra floor below it sits behind the text. Same scale, nothing cropped.
let baseFov = 38, liftOn = null;
function applyLift() {
  if (!cam) return;
  const w = innerWidth, h = innerHeight, want = mode === 'course' && w <= 1100 && h > w * 1.15;  // upright phones and tablets
  if (want === liftOn) return;
  liftOn = want;
  if (want) {
    const k = 1.32;
    cam.fov = 2 * Math.atan(Math.tan(baseFov * Math.PI / 360) * k) * 180 / Math.PI;
    cam.setViewOffset(w, h * k, 0, h * (k - 1), w, h);
  } else { cam.fov = baseFov; cam.clearViewOffset(); }
  cam.updateProjectionMatrix();
}
function moveCamera(p, l, dur = 1.2) { tw = { fp: cam.position.clone(), fl: cur.l.clone(), tp: p.clone(), tl: l.clone(), t: 0, dur, start: performance.now() }; }

export async function initWorld(canvas, courses, { isTalking, mouth, onProgress } = {}) {
  talkingFn = isTalking || talkingFn; mouthFn = mouth || null;
  // Phones and small tablets: lighter rendering (no bloom pass, native anti-aliasing, lower resolution, 30 frames
  // a second). A phone screen at 3x pixel density costs nine times the pixels of 1x for a picture that looks
  // the same at arm's length.
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 820;
  lowPower = autoLow = phone || matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  // 3D detail level from Settings ("gs-prefs".quality): Light forces the phone path, Full forces the desktop path,
  // On (auto) keeps the guess above. Off never gets here (main.js skips the world).
  const q = getPrefs().quality;
  if (q === 'low') lowPower = true; else if (q === 'high') lowPower = false;
  await Promise.all([preload(kindsFor(courses), onProgress), loadPeopleManifest()]);

  R = new THREE.WebGLRenderer({ canvas, antialias: lowPower, powerPreference: lowPower ? 'default' : 'high-performance' });
  // sharper picture: full device resolution up to 2x on capable machines (MSAA below handles the edges)
  R.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 2));
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1;
  R.shadowMap.enabled = !lowPower; R.shadowMap.type = THREE.PCFSoftShadowMap; R.shadowMap.autoUpdate = false;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#050d1f');
  scene.fog = new THREE.Fog('#050d1f', 70, 170);
  const pm = new THREE.PMREMGenerator(R);
  envRoom = pm.fromScene(new RoomEnvironment(), .04).texture;
  scene.environment = envRoom;
  // natural daylight for daytime rooms: a South African sky (Bloubergstrand, Cape Town)
  new THREE.TextureLoader().load(`${window.SHIELD_ASSET_BASE || '/assets/'}env/blouberg_sunrise.jpg`, t => { t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; envDay = pm.fromEquirectangular(t).texture; t.dispose(); if (active) applyMood(active); });
  scene.environmentIntensity = .55;
  cam = new THREE.PerspectiveCamera(38, 1, .2, 400);  // near .2 (was .1): twice the depth precision, less flicker on phones cam.position.copy(cur.p);

  // shared light rig: a constant set of lights, moved into whichever room is open (no shader recompiles)
  rig.hemi = new THREE.HemisphereLight('#cfe0ff', '#1a2440', .9); scene.add(rig.hemi);
  rig.sun = new THREE.DirectionalLight('#ffe7c4', 1.4); rig.sun.position.set(-30, 50, 60); scene.add(rig.sun);
  rig.key = new THREE.SpotLight('#ffffff', 0, 30, .95, .7, 2); rig.key.castShadow = true;
  rig.key.shadow.mapSize.set(1024, 1024); rig.key.shadow.bias = -.002; rig.key.shadow.normalBias = .08; rig.key.shadow.radius = 3; rig.key.shadow.camera.near = 3; rig.key.shadow.camera.far = 22;
  scene.add(rig.key, rig.key.target);
  rig.practical = new THREE.PointLight('#ffd9a0', 0, 9, 1.6); scene.add(rig.practical);
  rig.alarm = new THREE.PointLight('#ff2a40', 0, 14, 1.4); scene.add(rig.alarm);

  buildWorld(courses);
  if (debugOn) installDebug();
  // crisp screens and floor maps at glancing angles: use the best texture filtering the GPU offers
  const aniso = R.capabilities.getMaxAnisotropy();
  scene.traverse(o => { const m = o.material; if (m?.map) { m.map.anisotropy = aniso; m.map.needsUpdate = true; } });

  if (!lowPower) {
    comp = new EffectComposer(R, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
    comp.addPass(new RenderPass(scene, cam));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .35, .4, 1.0); comp.addPass(bloom);
    comp.addPass(new OutputPass());
  }
  timer = new THREE.Timer(); timer.connect(document);
  const resize = () => { const w = innerWidth, h = innerHeight; cam.aspect = w / h;
    // Upright phone screens: widen the view so the room and the people in it are not cropped to a narrow slit.
    cam.fov = cam.aspect >= 1 ? 38 : Math.min(52, 2 * Math.atan(Math.tan(19 * Math.PI / 180) / Math.max(cam.aspect, .4)) * 180 / Math.PI);
    baseFov = cam.fov; liftOn = null; applyLift();
    R.setSize(w, h, false); comp?.setSize(w, h); if (mode === 'campus') showCampus(); };
  const sizer = new ResizeObserver(resize); sizer.observe(document.body); resize();
  addEventListener('pointermove', e => mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  // The page overlay (#app) sits on top of the canvas, so clicks and taps are read at the window and only
  // count when they land on the open scene: the canvas itself or an empty, see-through part of the page.
  const passThrough = el => el === canvas || el === document.body || el === document.documentElement
    || ['app', 'mapHud', 'playerRoot'].includes(el?.id) || Boolean(el?.matches?.('main.home, section.hero, section.hero > div, .player, .stage, .course > div[aria-hidden]'));
  addEventListener('click', e => {
    if (tour || !passThrough(e.target)) return;
    mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, cam);
    if (mode === 'campus' && clickCb) {
      const hit = ray.intersectObjects(pickables, false)[0], id = hit?.object.userData.courseId;
      if (id && rooms.has(id)) clickCb(id);
    } else if (mode === 'course' && propCb && glowing.size) {
      const objs = [...glowing.keys()].map(id => active.props[id]).filter(Boolean);
      const hit = ray.intersectObjects(objs, true)[0];
      if (hit) { let o = hit.object; while (o && !objs.includes(o)) o = o.parent; const id = [...glowing.keys()].find(k => active.props[k] === o); if (id) propCb(id); }
    }
  });
  R.shadowMap.needsUpdate = true;
  loop();
}

// Hub (the SOC with the holographic map) at the origin; every course scene is built once at the stage position
// and only the open one is visible.
const STAGE = new THREE.Vector3(0, 0, -260);
let hub = null;
// Rooms are built the first time they are opened (or hovered on the map), not all eighteen at start up: phones
// keep their memory and the home screen appears sooner.
function buildWorld(courses) {
  hub = buildHub(courses); scene.add(hub.group);
  pickables.push(...hub.pickables);
  for (const c of courses) {
    const r = { course: c, built: false, props: {}, npcs: [], narrator: null, panelM: null, center: STAGE.clone() };
    rooms.set(c.id, r); list.push(r);
  }
}
const maxAniso = () => R.capabilities.getMaxAnisotropy();
function ensureRoom(r) {
  if (!r || r.built) return r;
  const built = buildRoom(r.course, B, { lowPower });
  Object.assign(r, built, { built: true });
  r.center.copy(STAGE);
  r.group.position.copy(STAGE); r.group.visible = false;
  r.group.add(holoStage(B.roomW, B.roomD, r.course.accent));
  const a = maxAniso(); r.group.traverse(o => { const m = o.material; if (m?.map && !m.map.isCanvasTexture) m.map.anisotropy = Math.min(a, 8); });
  settleDepths(r.group);
  scene.add(r.group);
  return r;
}
// Phones: free the GPU copies of a room's textures when leaving it (three.js uploads them again if it is reopened).
function releaseTextures(room) {
  const seen = new Set();
  room.group?.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ['map', 'emissiveMap', 'roughnessMap', 'bumpMap', 'normalMap']) { const t = m?.[k]; if (t?.isTexture && !seen.has(t)) { seen.add(t); t.dispose(); } } });
}
let prebuild = null;
function prebuildSoon(r) { if (!r || r.built || prebuild) return; prebuild = setTimeout(() => { prebuild = null; try { ensureRoom(r); } catch (e) { console.warn('room build failed', r.course.id, e.message); } }, 60); }
export function setPinStatus(id, status) { hub?.setStatus(id, status); }
// Swap cartoon stand-ins for realistic people as each scene is opened.
// People with a set body claim it first; everyone else then gets a body nobody in the room already has.
function upgradeAll(chars) {
  const used = new Set(chars.filter(ch => ch?.person).map(ch => ch.person));
  for (const ch of chars) if (ch?.personSeed?.[3] && !ch.realistic && !ch.upgrading) used.add(ch.personSeed[3]);
  const order = [...chars.filter(ch => ch?.personSeed?.[3]), ...chars.filter(ch => ch && !ch.personSeed?.[3])];
  for (const ch of order) if (ch && !ch.realistic && !ch.upgrading && ch.personSeed) {
    ch.upgrading = true;
    const [m, seed, skin, body] = ch.personSeed;
    upgradeToPerson(ch, m, seed, skin, body, body ? null : used).then(ok => { ch.upgrading = false; if (ok) R.shadowMap.needsUpdate = true; });
  }
}

let lastDraw = 0;
function loop(now = performance.now()) {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  if (lowPower && now - lastDraw < 31) return;  // about 30 frames a second on phones
  lastDraw = now;
  timer.update(); const dt = Math.min(timer.getDelta(), .05), t = timer.getElapsed();
  applyLift();

  if (mode === 'campus' && !tw) {
    ray.setFromCamera(mouse, cam);
    const hit = ray.intersectObjects(pickables, false)[0];
    const found = hit ? rooms.get(hit.object.userData.courseId) || null : null;
    if (found !== hovered) { hovered = found; document.body.style.cursor = found ? 'pointer' : ''; hoverCb?.(found?.course.id || null); if (!lowPower) prebuildSoon(found); }
  }
  for (const r of list) {
    const focus = r === active;
    if (!r.built) continue;
    if (focus) r.panelM.emissiveIntensity += (1.4 - r.panelM.emissiveIntensity) * .1;
    const animate = focus;
    for (const ch of [r.narrator, ...r.npcs]) {
      if (!ch || !animate) continue;
      ch.mixer.update(dt);
      if (ch.walk) {
        const [a, b] = ch.walk, x = ch.group.position.x;
        if (ch.current !== ch.acts.Walk) play(ch, 'Walk');
        ch.group.position.x += ch.dir * dt * 1.1;
        ch.group.rotation.y = ch.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        if ((ch.dir > 0 && x > b) || (ch.dir < 0 && x < a)) ch.dir *= -1;
      }
    }
    const n = r.narrator;
    if (n && focus) {
      // lip sync: the character who is speaking shapes their mouth from the words being said
      const m = mouthFn ? mouthFn(dt) : { open: talkingFn() ? Math.abs(Math.sin(t * 16)) : 0, wide: .5, speaker: 'narrator' };
      const who = m.speaker || 'narrator';
      const speakerCh = who === 'narrator' ? n : r.npcs.find(c => c.speakerId === who);
      const nowMs = performance.now(), talkingNow = talkingFn();
      for (const ch of [n, ...r.npcs]) {
        if (ch.realistic) {
          const me = ch === speakerCh && talkingNow;
          faceUpdate(ch, me ? m.shape : 'X', me ? m.open : 0, dt, nowMs);
          if (staging.owns(ch)) continue;  // in a staged conversation acting.js picks the clip
          if (me && ch.acts.talk && ch.current !== ch.acts.talk && ch.current !== ch.acts.wave) play(ch, Math.random() < .5 ? 'talk' : (ch.acts.talk2 ? 'talk2' : 'talk'), { fade: .5 });
          else if (!me && (ch.current === ch.acts.talk || ch.current === ch.acts.talk2)) play(ch, 'idle', { fade: .6 });
          continue;
        }
        if (!ch.mouth) continue;
        const me = ch === speakerCh, open = me ? m.open : 0, wide = me ? m.wide : .5;
        ch.mouth.scale.set(ch.mouthScale * (1 + (wide - .5) * .9), ch.mouthScale * (.22 + open * .7), ch.mouthScale * .38);
        if (ch.head && me && talkingFn()) ch.head.rotation.x += Math.sin(t * 5.2) * .05 + open * .03;
      }
      if (n.head && !n.realistic && !staging.owns(n)) n.head.rotation.y += Math.sin(t * .8) * .12;
      if (speakerCh && speakerCh !== n && n.head && !n.realistic && !staging.owns(n)) n.head.rotation.y += .25; // the narrator looks at whoever is talking
      // a staged conversation: positions, facing, clips, head turns and nods (after the mixers, before the render)
      try { staging.tick(dt, t, who, talkingNow, nowMs); } catch (e) { console.warn('staging stopped:', e.message); staging.endAll(); }
    }
  }
  if (active) {
    rig.alarm.intensity = active.breach ? 18 + Math.sin(t * 9) * 14 : 0;
    if (active.dome) { const target = active.shield ? .22 : 0; active.dome.material.opacity += (target - active.dome.material.opacity) * .06; active.dome.visible = active.dome.material.opacity > .005; }
    active.strip.material.color.lerp(new THREE.Color(active.breach ? '#ff4a5c' : active.shield ? '#34d399' : active.course.accent), .1);
  }
  if (mode === 'campus') hub?.tick(t, hovered?.course.id);
  if (active?.tick && mode === 'course') { try { active.tick(t, dt); } catch (e) { console.warn('room tick', e.message); active.tick = null; } }
  if (now - btnCheck > 500) { btnCheck = now; exploreButton(); }
  if (glowing.size) tickGlow(t);
  if (tour) { try { tour.update(dt); } catch (e) { console.warn('tour stopped:', e.message); stopTour(); } }
  else {
  if (mode === 'course' && !tw && !reduceMotion) { cam.position.x += Math.sin(t * .23) * .0009; cam.position.y += Math.sin(t * .31) * .0006; }
  // campus: a steady, composed shot. No orbit; only a small, damped parallax that follows the pointer.
  if (mode === 'campus' && !tw) {
    const px = reduceMotion ? 0 : mouse.x * restShot.sway, py = reduceMotion ? 0 : mouse.y * restShot.sway * .45;
    // a slow film-like drift across the SOC floor (a minute or so per pass), so the room feels alive and watched over
    const tt = performance.now() / 1000, dx = reduceMotion ? 0 : Math.sin(tt * .085) * 1.7, dy = reduceMotion ? 0 : Math.sin(tt * .06 + 1) * .3, dz = reduceMotion ? 0 : Math.sin(tt * .07) * .9;
    cur.p.set(restShot.p.x + px + dx, restShot.p.y + py + dy, restShot.p.z + dz); cam.position.lerp(cur.p, .035);
    driftLook.copy(restShot.l); driftLook.x += dx * .35; cur.l.lerp(driftLook, .08);
  }
  if (tw) {
    tw.t = Math.min(1, (performance.now() - tw.start) / 1000 / tw.dur); const k = ease(tw.t);
    cam.position.lerpVectors(tw.fp, tw.tp, k); cur.l.lerpVectors(tw.fl, tw.tl, k);
    if (tw.t >= 1) { cur.p.copy(tw.tp); tw = null; }
  }
  if (shake > 0) { shake -= dt * 1.5; cam.position.x += (Math.random() - .5) * shake * .12; cam.position.y += (Math.random() - .5) * shake * .12; }
  cam.lookAt(cur.l);
  }
  if (debugOn) R.info.reset();  // count every pass of the frame (bloom, cast cams), not only the last one
  if (comp) comp.render(); else R.render(scene, cam);
  renderCastCams();
}

// ---------- cast cams ----------
// Live 3D "video tiles" of the characters, drawn into corners of the canvas while the content takes centre stage.
// The DOM places a frame over each tile (see player.js .castcam); here we render the character's face into that rect.
let castCams = [];
const pipCam = new THREE.PerspectiveCamera(24, 1, .05, 30);
export function setCastCams(list) { castCams = (list || []).filter(c => c.el); }
function characterFor(who) {
  if (!active) return null;
  if (!who || who === 'narrator') return active.narrator;
  return active.npcs.find(c => c.speakerId === who) || null;
}
export const hasCastBody = who => Boolean(characterFor(who)?.head);
function renderCastCams() {
  if (!castCams.length || !active || mode !== 'course') return;
  const dpr = R.getPixelRatio(), H = R.domElement.height / dpr;
  R.setScissorTest(true);
  for (const c of castCams) {
    const ch = characterFor(c.who); if (!ch?.head) continue;
    const r = c.el.getBoundingClientRect(); if (r.width < 8 || r.bottom < 0 || r.top > innerHeight) continue;
    const head = ch.head.getWorldPosition(new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(ch.group.getWorldQuaternion(new THREE.Quaternion()));
    pipCam.position.copy(head).addScaledVector(fwd, .82).add(new THREE.Vector3(0, .12, 0));
    pipCam.lookAt(head.x, head.y + .08, head.z);
    pipCam.aspect = r.width / r.height; pipCam.updateProjectionMatrix();
    const x = r.left, y = H - r.bottom;
    R.setViewport(x, y, r.width, r.height); R.setScissor(x, y, r.width, r.height);
    R.render(scene, pipCam);
  }
  R.setScissorTest(false);
  R.setViewport(0, 0, R.domElement.width / dpr, H);
}

// ---------- mood ----------
const campusPos = new THREE.Vector3();
const restShot = { p: new THREE.Vector3(), l: new THREE.Vector3(), sway: .3 };
const driftLook = new THREE.Vector3();
function rest(p, l, sway) { restShot.p.copy(p); restShot.l.copy(l); restShot.sway = sway; }
function applyMood(r) {
  graded = null;
  const P = r?.course.room;
  if (!r) {
    rig.key.color.set('#9fd8ff'); rig.key.intensity = 60; rig.key.position.set(0, 7.5, 3); rig.key.target.position.set(0, .8, 0);
    rig.practical.color.set('#03d9cc'); rig.practical.intensity = 6; rig.practical.position.set(0, 2.6, 0);
    rig.hemi.intensity = .35; rig.sun.intensity = .1;
    scene.environment = envRoom; R.toneMappingExposure = 1.0; scene.environmentIntensity = .3; scene.fog.near = 38; scene.fog.far = 95; if (bloom) { bloom.strength = .22; bloom.radius = .3; }
    R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; return;
  }
  const c = r.center;
  rig.key.color.set(P.key); rig.key.intensity = P.keyI * .9; rig.key.position.copy(r.anchors.key).add(c); rig.key.target.position.copy(r.anchors.target).add(c);
  rig.practical.color.set(P.practical); rig.practical.intensity = 2.5; rig.practical.position.copy(r.anchors.practical).add(c);
  rig.alarm.position.set(c.x, c.y + 2.6, c.z + 1);
  rig.hemi.intensity = .3; rig.sun.intensity = .15;
  const daylight = envDay && ['morning', 'day', 'golden'].includes(P.sky);
  scene.environment = daylight ? envDay : envRoom;
  R.toneMappingExposure = (P.exposure || 1) * .92; scene.environmentIntensity = daylight ? .55 : .32; scene.fog.near = 40; scene.fog.far = 120; if (bloom) { bloom.strength = .12; bloom.radius = .4; }
  if (r.type === 'soc') {
    // a working SOC: dimmed for the video wall, but faces, desks and the floor still read clearly
    rig.hemi.intensity = .72; rig.practical.intensity = 7; rig.key.intensity = P.keyI * 1.2;
    R.toneMappingExposure = (P.exposure || 1) * 1.06; scene.environmentIntensity = .5;
  }
  R.shadowMap.autoUpdate = !lowPower;
}

// ---------- API used by the screens ----------
export function onHover(fn) { hoverCb = fn; }
export function onPick(fn) { clickCb = fn; }

// ---------- in-room play: glowing props the learner can open, camera framing for content-first layouts ----------
const glowing = new Map(); let propCb = null;
export function onPropPick(fn) { propCb = fn; }
export function glowProps(ids = [], color = '#f5b942') {
  clearGlow();
  if (!active) return;
  for (const id of ids) {
    const p = active.props[id]; if (!p) continue;
    const box = new THREE.Box3().setFromObject(p), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const r = Math.max(.35, Math.max(size.x, size.z) * .62);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + .05, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .9, side: THREE.DoubleSide, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(c.x, box.min.y + .02, c.z);
    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.08), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    beacon.position.set(c.x, box.max.y + .35, c.z);
    scene.add(ring, beacon); glowing.set(id, { ring, beacon, done: false, base: beacon.position.y });
  }
}
export function markProp(id, state = 'done') { const g = glowing.get(id); if (!g) return; g.done = state === 'done'; const col = g.done ? '#34d399' : '#f5b942'; g.ring.material.color.set(col); g.beacon.material.color.set(col); }
export function clearGlow() { for (const g of glowing.values()) { scene.remove(g.ring, g.beacon); g.ring.geometry.dispose(); g.beacon.geometry.dispose(); } glowing.clear(); }
function tickGlow(t) { for (const g of glowing.values()) { g.beacon.position.y = g.base + Math.sin(t * 3) * .06; g.beacon.rotation.y = t * 2; g.ring.material.opacity = g.done ? .5 : .55 + Math.sin(t * 4) * .35; } }
// A wide establishing view of the room (sweep), or a prop framed in the centre behind the content (stage layouts).
export function roomWide() {
  if (!active) return; lastFocus = null; const c = active.center, narrow = innerWidth < 900;
  moveCamera(new THREE.Vector3(c.x + .3, c.y + (narrow ? 6.5 : 4.6), c.z + B.roomD / 2 + (narrow ? 8 : 5.4)), new THREE.Vector3(c.x, c.y + .5, c.z - .8), 1.2);
}
let lastFocus = null;
export function focusCenter(propId, dist = 2.6) {
  if (!active) return; const p = active.props[propId]; lastFocus = p ? propId : null;
  if (!p) return roomWide();
  const box = new THREE.Box3().setFromObject(p), w = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  if (p.userData.faces) {
    // a board, screen or cabinet on a wall: look at it square on from in front, far enough to see all of it
    const ry = p.rotation.y, dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)); // props sit straight in the (unrotated) room group
    // far enough that the whole width fits the screen, upright phones included (their view is narrow)
    const hHalf = Math.atan(Math.tan(baseFov * Math.PI / 360) * cam.aspect), fitW = Math.max(size.x, size.z) * .56 / Math.tan(hHalf) + .3;
    const d = Math.max(dist, Math.max(size.x, size.z) * 1.05 + .6, fitW), side = new THREE.Vector3(dir.z, 0, -dir.x).multiplyScalar(.25);
    moveCamera(w.clone().addScaledVector(dir, d).add(side).add(new THREE.Vector3(0, .25, 0)), w, 1.1);
    return;
  }
  // big things (a car, the speed gates) need more room than a phone on a desk
  // upright phones see a narrow slice, so step back until the whole width fits (the gate and whoever stands at it)
  const hHalf = Math.atan(Math.tan(baseFov * Math.PI / 360) * cam.aspect), fitW = Math.min(6.5, size.x * .62 / Math.tan(hHalf) + .2);
  const d = Math.max(dist, size.x * 1.1 + .35, cam.aspect < 1 ? fitW : 0);
  moveCamera(new THREE.Vector3(w.x + .35, w.y + 1.1, w.z + d), new THREE.Vector3(w.x, w.y + .2, w.z), 1.1);
}
// ---------- live in-world screens (cinema.js) ----------
// A room screen can show the lesson itself, the way a film shows the real interface on the monitor in the shot.
// mainScreen(): the biggest screen in the room that faces the camera square on. liveScreen(id, canvas): the screen
// shows the canvas (call .update() after drawing on it); .restore() puts the room's own picture back.
const screenArea = sc => { const b = new THREE.Box3().setFromObject(sc), v = b.getSize(new THREE.Vector3()), d = [v.x, v.y, v.z].sort((x, y) => y - x); return d[0] * d[1]; };
export const screenList = () => (active ? Object.entries(active.props).filter(([, p]) => p.userData.screen).map(([id, p]) => ({ id, area: +screenArea(p.userData.screen).toFixed(2), faces: Boolean(p.userData.faces), basic: Boolean(p.userData.screen.material?.isMeshBasicMaterial) })) : []);
// Film grade for episodes (cinema.js): a touch darker, screens glow. Off restores the room's own light.
let graded = null;
export function cinemaGrade(on) {
  if (on && !graded && active) {
    graded = { exp: R.toneMappingExposure, bs: bloom?.strength, bt: bloom?.threshold, hemi: rig.hemi.intensity };
    R.toneMappingExposure *= .9; rig.hemi.intensity *= .8;
    if (bloom && !lowPower) { bloom.strength = Math.max(bloom.strength, .2); bloom.threshold = .9; }
  } else if (!on && graded) {
    R.toneMappingExposure = graded.exp; rig.hemi.intensity = graded.hemi; if (bloom) { bloom.strength = graded.bs; bloom.threshold = graded.bt; }
    graded = null;
  }
}
export function mainScreen(prefer) {
  if (!active) return null;
  if (prefer && active.props[prefer]?.userData.screen) return prefer;
  let best = null, bestA = 0;
  for (const [id, p] of Object.entries(active.props)) {
    const sc = p.userData.screen; if (!sc?.geometry || !sc.material?.isMeshBasicMaterial) continue;
    const a = screenArea(sc) * (p.userData.faces ? 1.6 : 1);
    if (a > bestA) { bestA = a; best = id; }
  }
  if (bestA > .25) return best;
  // no wall display: the room's whiteboard takes the lesson instead, written up like a facilitator would
  for (const [id, p] of Object.entries(active.props)) if (p.userData.board) return id;
  return null;
}
export const surfaceKind = id => (active?.props[id]?.userData.screen ? 'screen' : active?.props[id]?.userData.board ? 'board' : null);
let liveId = null;  // the screen that shows the lesson right now
export function liveScreen(id, canvas) {
  liveId = id;
  const sc = active?.props[id]?.userData.screen || active?.props[id]?.userData.board; if (!sc?.material) return null;
  const m = sc.material, was = { map: m.map, color: m.color?.clone(), tone: m.toneMapped };
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, maxAniso());
  m.map = tex; m.color?.set('#ffffff'); if (m.isMeshBasicMaterial) m.toneMapped = false; m.needsUpdate = true;
  return {
    update() { tex.needsUpdate = true; },
    restore() { if (m.map === tex) { m.map = was.map; if (was.color) m.color.copy(was.color); m.toneMapped = was.tone; m.needsUpdate = true; } tex.dispose(); }
  };
}
// Breach meter mirrored into the room: wallscreens turn amber then red, alarm lights above 70.
export function setMeter(v) {
  if (!active) return;
  const col = v >= 70 ? '#ff4a5c' : v >= 35 ? '#ffb020' : null;
  for (const p of Object.values(active.props)) tintScreen(p, col);
  rig.alarm.intensity = v >= 70 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 18 : 0;
}
// Screens follow the breach meter. A screen with a picture on it (a dashboard, a desktop) keeps its own colours when
// all is well (userData.base); plain screens glow the usual blue.
function tintScreen(p, col) { const s = p?.userData.screen; if (s?.material?.color) s.material.color.set(col || s.userData.base || '#1e6fd9'); }
export function npcGesture(who, name = 'Wave') { const ch = active?.npcs.find(c => c.speakerId === who); if (ch && !staging.owns(ch)) play(ch, name, { once: true }); }

// ---------- conversations acted out in the room (acting.js) ----------
// stage({ whos, kind, type, focus, frame, side }): the people of a talk or call segment take their places; frame
// (default true) moves the camera onto the group. stageLine(who, text): a line starts (greeting wave, shrug, present).
// endStage(): everyone walks back to their own spot.
const staging = createStaging({ room: () => (mode === 'course' && !tour ? active : null), frame: frameGroup, reduceMotion });
// The narrator does the room's job before a game (acting.js work()): the camera follows them to it, looks over their
// shoulder, then goes in close to the screen or the thing they work on. Returns how long that takes, in ms (0: skip).
let workJob = 0, workEnds = 0;
export function workAt(propId) {
  if (!active || mode !== 'course' || tour || reduceMotion) return 0;
  let w = null; try { w = staging.work(propId); } catch (e) { console.warn('work skipped:', e.message); return 0; }
  if (!w) return 0;
  const job = ++workJob, c = active.center, prop = active.props[propId];
  const pw = prop.getWorldPosition(new THREE.Vector3()), box = new THREE.Box3().setFromObject(prop), top = box.max.y;
  const at = new THREE.Vector3(c.x + w.at.x, c.y, c.z + w.at.z);
  const dx = at.x - pw.x, dz = at.z - pw.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl;
  const narrow = innerWidth < 900;
  // over the shoulder: behind and a little to one side of them, looking down at what they work on
  const back = narrow ? 2.1 : 1.6, sideOff = narrow ? .75 : .6;
  const lookAt = new THREE.Vector3((pw.x * 2 + at.x) / 3, Math.max(top, .8) + (w.seated ? .05 : .2), (pw.z * 2 + at.z) / 3);
  const ots = () => moveCamera(new THREE.Vector3(at.x + ux * back - uz * sideOff, (w.seated ? 1.75 : 2.0) + (narrow ? .25 : 0), at.z + uz * back + ux * sideOff), lookAt, 1.1);
  // then into the screen (or whatever they work on), just before the round opens over it
  const dive = () => moveCamera(new THREE.Vector3(pw.x + ux * .55, Math.max(top, .8) + .3, pw.z + uz * .55), new THREE.Vector3(pw.x, Math.max(top, .8) + .05, pw.z), .8);
  const total = w.again ? Math.max(1600, workEnds - performance.now()) : Math.min(6800, Math.max(3600, Math.round(w.walk * 1000) + (w.seated ? 3800 : 2800)));
  workEnds = performance.now() + total;
  if (w.again) { if (total <= 1600) ots(); else setTimeout(() => { if (job === workJob) ots(); }, Math.max(0, total - 2400)); }
  else {
    // first a shot that holds both where they are and where they are going, so the walk reads
    frameGroup([w.start, w.at, w.prop], 'right');
    setTimeout(() => { if (job === workJob) ots(); }, Math.max(600, Math.round(w.walk * 1000) + (w.seated ? 600 : -200)));
  }
  setTimeout(() => { if (job === workJob) dive(); }, total - 850);
  return total;
}
export function endWork() { workJob++; try { if (staging.working()) staging.end(); } catch (e) { console.warn(e.message); } }
export function working() { return staging.working(); }
// A scene can start while the camera is still diving into the room from the map: it is held and played once the room is there.
let pendingStage = null;
export function stage(spec) {
  if (mode !== 'course' || !active || tour) { pendingStage = { spec, line: null }; return null; }
  pendingStage = null;
  try { return staging.stage(spec); } catch (e) { console.warn('staging skipped:', e.message); staging.endAll(); return null; }
}
function flushStage() {
  const ps = pendingStage; if (!ps || mode !== 'course' || !active) return;
  pendingStage = null;
  try { staging.stage(ps.spec); if (ps.line) staging.line(ps.line[0], ps.line[1]); } catch (e) { console.warn('staging skipped:', e.message); staging.endAll(); }
}
export function stageLine(who, text) { if (pendingStage) { pendingStage.line = [who, text]; return; } try { staging.line(who, text); } catch (e) { console.warn(e.message); } }
export function stageCue(who, board) { if (pendingStage) return; try { staging.cue(who, board); } catch (e) { console.warn(e.message); } }
export function stageShow(who, propId, snap = false) { if (pendingStage) return false; try { return staging.show(who, propId, snap); } catch (e) { console.warn(e.message); return false; } }
export function endStage() { pendingStage = null; try { staging.end(); } catch (e) { console.warn(e.message); staging.endAll(); } }
export const stageInfo = () => staging.info();
// A camera on a group of people (room coordinates), framed like focusNarrator and pulled back to fit them all.
function frameGroup(pts, side = 'right', opt = null) {
  if (!active || !pts.length || tour) return;
  if (opt?.shot === 'board') {
    // a person presenting at the wall screen: from the far end of the table, high enough to see over the chairs,
    // holding the presenter and the screen beside them
    const c = active.center, sp = pts[0], tb = pts[1], narrow = innerWidth < 900;
    if (liftOn) {
      // upright phones and tablets: step back square on to the wall so the whole screen and the presenter fit across
      const sx = opt.screenX ?? tb.x, lo = Math.min(sp.x - .5, sx - 1.7), hi = Math.max(sp.x + .5, sx + 1.7), mid = (lo + hi) / 2;
      const hHalf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), d = (hi - lo + .4) / 2 / Math.tan(hHalf);
      moveCamera(new THREE.Vector3(c.x + mid, c.y + 2.3, c.z + sp.z + d), new THREE.Vector3(c.x + mid, c.y + 1.35, c.z + sp.z), 1.2);
      return;
    }
    const k = narrow ? .65 : .5, midX = sp.x * k + (opt.screenX ?? tb.x) * (1 - k);  // phones: the presenter first, the screen beside them
    moveCamera(new THREE.Vector3(c.x + midX, c.y + (narrow ? 3.5 : 3.0), c.z + tb.z + (narrow ? 5.0 : 3.8)), new THREE.Vector3(c.x + midX, c.y + (narrow ? 1.45 : 1.4), c.z + sp.z + .1), 1.2);
    return;
  }
  const c = active.center, { narrow, off } = framing(side);
  const xs = pts.map(p => p.x), zs = pts.map(p => p.z);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const spread = Math.max(Math.max(...xs) - Math.min(...xs), (Math.max(...zs) - Math.min(...zs)) * .6);
  // far enough back that everyone fits across the screen, upright phones included (their view is narrow)
  const spanX = Math.max(...xs) - Math.min(...xs) + 1.3, hHalf = Math.atan(Math.tan(baseFov * Math.PI / 360) * cam.aspect);
  const d = Math.max(Math.max(4.8, 3.6 + spread * 1.15) + (narrow ? (liftOn ? .5 : 1.4) : 0), spanX / 2 / Math.tan(hHalf) + (Math.max(...zs) - mz));
  const w = new THREE.Vector3(c.x + mx, c.y, c.z + mz);
  moveCamera(new THREE.Vector3(w.x + off * .35 + .4, w.y + 1.7 + spread * .12, w.z + d), new THREE.Vector3(w.x + off * .35, w.y + 1.15 + (narrow && !liftOn ? -.55 : 0) + (liftOn ? (innerHeight < 700 ? -.35 : .2) : 0), w.z), 1.1);  // short phones: the group sits higher, clear of the card below
}

export function showCampus() {
  const from = mode;
  endTour();
  if (lowPower && active) releaseTextures(active);
  staging.endAll();
  mode = 'campus'; active = null; resetEffects(); applyMood(null);
  for (const r of list) if (r.group) r.group.visible = false;
  hub.group.visible = true; upgradeAll(hub.analysts);
  const narrow = innerWidth < 900;
  campusPos.set(0, narrow ? 9 : 5.6, narrow ? 12.5 : 12.2);
  const look = new THREE.Vector3(narrow ? 0 : -1.4, narrow ? 1.2 : 2.3, narrow ? -2 : -4.5);
  if (from === 'course') { cam.position.set(0, 2.2, 2.2); cur.l.copy(look); }
  rest(campusPos, look, .3);
  moveCamera(campusPos, look, from === 'course' ? 1.3 : 1.8);
}

// A close, high view over the holographic table, with the page overlay out of the way.
export function showMap() {
  if (mode !== 'campus') return;
  const narrow = innerWidth < 900;
  const p = new THREE.Vector3(0, narrow ? 9.5 : 7.2, narrow ? 6.5 : 4.6), l = new THREE.Vector3(0, .8, narrow ? -.6 : -.3);
  rest(p, l, .12); moveCamera(p, l, 1.4);
}

function framing(side) { const narrow = innerWidth < 900; return { narrow, off: narrow ? 0 : side === 'right' ? -2.6 : side === 'left' ? 2.6 : 0 }; }

// Entering a course: dive into its pin on the map, flash, and arrive in the holographic reconstruction.
export function showCourse(id, side = 'right') {
  const r = rooms.get(id); if (!r) return;
  endTour(); lastSide = side;
  const changed = active !== r;
  const enter = () => {
    // built here (under the warp flash on the map dive) unless hovering already built it
    try { ensureRoom(r); } catch (e) { console.warn('room build failed', id, e.message); return; }
    const prev = active;
    mode = 'course'; active = r; setTimeout(flushStage, 60);
    if (lowPower && prev && prev !== r) releaseTextures(prev); hovered = null; document.body.style.cursor = '';
    if (changed) {
      staging.endAll();
      for (const x of list) if (x.group) x.group.visible = x === r;
      upgradeAll([r.narrator, ...r.npcs]);
      hub.group.visible = false;
      resetEffects(); ensureDome(r); applyMood(r); R.shadowMap.needsUpdate = true;
      const c = r.center; cam.position.set(c.x, c.y + 7, c.z + 16); cur.l.set(c.x, c.y + 1, c.z);
    }
    const { narrow, off } = framing(side), c = r.center;
    moveCamera(new THREE.Vector3(c.x + off + .6, c.y + 2.6, c.z + B.roomD / 2 + (narrow ? 9.5 : 6.6)), new THREE.Vector3(c.x + off * .9, c.y + (narrow ? .4 : 1.3), c.z - .6), changed ? 1.6 : 1.1);
  };
  if (changed && mode === 'campus' && hub?.pins.get(id) && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const pin = hub.pins.get(id).pin.getWorldPosition(new THREE.Vector3());
    moveCamera(pin.clone().add(new THREE.Vector3(0, 1.6, 1.4)), pin.clone().add(new THREE.Vector3(0, .5, 0)), .75);
    const veil = document.getElementById('veil');
    setTimeout(() => { veil?.classList.add('warp'); }, 520);
    setTimeout(() => { enter(); }, 780);
    setTimeout(() => { veil?.classList.remove('warp'); }, 1100);
  } else enter();
}

export function focusOn(propId, side = 'left') {
  if (!active) return;
  const p = active.props[propId]; if (!p) return showCourse(active.course.id, side);
  const w = p.getWorldPosition(new THREE.Vector3()), { narrow, off } = framing(side === 'left' ? 'left' : 'right');
  const flip = side === 'left' ? 1 : -1;
  moveCamera(new THREE.Vector3(w.x + off * .7 * flip + .9, w.y + 2.4, w.z + 3.6), new THREE.Vector3(w.x + off * .55 * flip, w.y + .9 + (narrow && !liftOn ? -.9 : 0), w.z), 1.1);
}

export function focusNarrator(side = 'right', high = false) {
  if (!active?.narrator) return; lastFocus = null;
  const w = active.narrator.group.getWorldPosition(new THREE.Vector3()), { narrow, off } = framing(side);
  // high: the guide stands in the top half of an upright screen, above a card that fills the lower half
  if (high) { moveCamera(new THREE.Vector3(w.x + .4, w.y + 2.3, w.z + 7.2), new THREE.Vector3(w.x, w.y + .75, w.z), 1.1); return; }
  // upright screens: a step further back, so the narrator stands clear of the panel below them
  // squarer landscape screens (4:3 tablets): a step further back, so the guide stands clear of the captions below
  const sq = !narrow && innerHeight / innerWidth > .72 ? 1.3 : 0;
  moveCamera(new THREE.Vector3(w.x + off * .35 + .4, w.y + 1.7 + sq * .3, w.z + (liftOn ? 6.3 : 4.8) + sq), new THREE.Vector3(w.x + off * .35, w.y + 1.15 + (narrow && !liftOn ? -.55 : 0) + (liftOn ? .15 : 0), w.z), 1.1);
}

export function highlight(id) { if (mode !== 'campus') return; hovered = id ? rooms.get(id) || null : null; if (hovered && !lowPower) prebuildSoon(hovered); }
export function gesture(name = 'Wave') { if (active?.narrator) play(active.narrator, name, { once: true }); }

function ensureDome(r) {
  if (r.dome) return;
  const d = new THREE.Mesh(new THREE.SphereGeometry(4, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34d399', wireframe: true, transparent: true, opacity: 0, toneMapped: false, depthWrite: false }));
  d.scale.set(1.15, .78, .82); d.visible = false; r.group.add(d); r.dome = d;
}

export function effect(kind) {
  if (!active) return;
  if (kind === 'breach') { active.breach = 1; active.shield = 0; shake = 1; }
  if (kind === 'shield') { active.shield = 1; active.breach = 0; }
  for (const p of Object.values(active.props)) tintScreen(p, kind === 'breach' ? '#ff4a5c' : '#34d399');
}
export function resetEffects() {
  clearGlow(); if (rig.alarm) rig.alarm.intensity = 0;
  for (const r of list) { r.breach = 0; r.shield = 0; for (const p of Object.values(r.props || {})) tintScreen(p, null); }
}
// ?debug=1 in the address: window.GoleDebug for checking a build on a real GPU (draw calls, memory, bad geometry).
// Nothing is exposed and nothing extra runs without it.
const debugOn = (() => { try { return new URLSearchParams(location.search).get('debug') === '1'; } catch { return false; } })();
function installDebug() {
  R.info.autoReset = false;
  const roomOf = o => { for (let p = o; p; p = p.parent) for (const r of list) if (r.group === p) return r.course.id; return 'hub'; };
  const label = o => { const names = []; for (let p = o; p && names.length < 4; p = p.parent) names.push(p.name || p.type); return names.join(' < '); };
  window.GoleDebug = {
    scene, renderer: R, get camera() { return cam; },
    // the conversation acted out in the room now: who stands where, which clip each plays, where heads turn
    stage: () => staging.info(),
    info() {
      const bad = [];
      scene.traverse(o => {
        if (!o.isMesh || !o.geometry?.attributes?.position) return;
        const geo = o.geometry, arr = geo.attributes.position.array;
        let nan = false; for (let i = 0; i < arr.length; i++) if (!Number.isFinite(arr[i])) { nan = true; break; }
        if (nan) { bad.push({ problem: 'NaN position', mesh: label(o), room: roomOf(o), vertices: geo.attributes.position.count }); return; }
        if (!geo.boundingSphere) geo.computeBoundingSphere();
        const r = geo.boundingSphere?.radius ?? 0;
        if (r > 50) bad.push({ problem: 'radius ' + r.toFixed(1), mesh: label(o), room: roomOf(o), vertices: geo.attributes.position.count });
      });
      const i = R.info;
      return { drawCalls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length ?? null, mode, room: active?.course.id || null, touring: Boolean(tour), badMeshes: bad };
    }
  };
  console.info('GoleDebug ready: GoleDebug.info()');
}
export function debugInfo() { return { mode, cam: cam.position.toArray().map(v => +v.toFixed(2)), look: cur.l.toArray().map(v => +v.toFixed(2)), active: active?.course.id, center: active?.center.toArray(), tw: !!tw, exposure: R.toneMappingExposure, bloom: bloom ? bloom.strength : 0 }; }


// ---------- tour mode: walk the room like a property viewing, and rearrange loose furniture ----------
let tour = null, lastSide = 'right', btnCheck = 0, exploreBtn = null, tourStarting = false;
export const isTouring = () => Boolean(tour);
// Settings changed the 3D detail level. Resolution follows at once; shadows, bloom and room detail follow on the
// next load (Settings offers a reload), because they decide how the rooms were built.
export function setQuality(q) {
  if (!R || !['auto', 'low', 'high'].includes(q)) return;
  const low = q === 'low' || (q === 'auto' && autoLow);
  const ratio = Math.min(devicePixelRatio, low ? 1.25 : 2);
  try { R.setPixelRatio(ratio); comp?.setPixelRatio?.(ratio); R.setSize(innerWidth, innerHeight, false); comp?.setSize(innerWidth, innerHeight); } catch (e) { console.warn(e.message); }
}
export async function startTour({ onExit } = {}) {
  if (!active || tour || tourStarting || mode !== 'course') return false;
  tourStarting = true;
  try {
    const { createTour } = await import('./tour.js');
    if (!active) return false;
    tw = null;
    tour = createTour({ camera: cam, canvas: R.domElement, room: active, onExit: () => { stopTour(); onExit?.(); } });
    stopVoice();  // the host stays quiet while the learner walks the room
    return true;
  } catch (e) { console.warn('tour unavailable:', e.message); endTour(); return false; }
  finally { tourStarting = false; }
}
function endTour() { if (!tour) return; const t = tour; tour = null; try { t.dispose(); } catch (e) { console.warn(e.message); } document.body.classList.remove('gole-touring'); }
export function stopTour() { const was = Boolean(tour); endTour(); if (was && active) showCourse(active.course.id, lastSide); }
// A small "Explore the room" button on the course page (where the room is in view and nothing else is going on).
function exploreButton() {
  // pages that place their own explore control mark it with data-explore-room; then this floating one stays away
  const want = mode === 'course' && !tour && Boolean(document.querySelector('main.course')) && !document.querySelector('.player') && !document.querySelector('[data-explore-room]');
  if (!want) { if (exploreBtn) exploreBtn.style.display = 'none'; return; }
  if (!exploreBtn) {
    exploreBtn = document.createElement('button'); exploreBtn.type = 'button'; exploreBtn.className = 'gole-explore';
    exploreBtn.textContent = 'Explore the room';
    exploreBtn.setAttribute('aria-label', 'Explore the room in 3D: walk around and look');
    Object.assign(exploreBtn.style, { position: 'fixed', right: '16px', bottom: 'max(16px, env(safe-area-inset-bottom))', zIndex: 30, minHeight: '44px', padding: '10px 18px',
      borderRadius: '999px', border: '1px solid rgba(120,170,230,.35)', background: 'rgba(6,18,40,.85)', color: '#e8f0ff', font: '600 14px Inter, system-ui, sans-serif', cursor: 'pointer', backdropFilter: 'blur(8px)' });
    exploreBtn.onclick = () => startTour();
    document.body.appendChild(exploreBtn);
  }
  exploreBtn.style.display = '';
}

// Layout checks: where the people and the main furniture of the open room fall on the screen, in CSS pixels, so a test
// can measure how much of them the page's text covers. featured: the people taking part in the scene now (or the
// narrator), the table or desk they use, and the prop the camera is on.
export function screenTargets(focusId) {
  if (!active || mode !== 'course') return [];
  cam.updateMatrixWorld(); const out = [], W = innerWidth, H = innerHeight;
  const rectOf = box => {
    const pts = []; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const v = new THREE.Vector3(x, y, z).project(cam); if (v.z > 1) return null; pts.push(v); }
    const xs = pts.map(v => (v.x + 1) / 2 * W), ys = pts.map(v => (1 - v.y) / 2 * H);
    const r = { left: Math.max(0, Math.min(...xs)), right: Math.min(W, Math.max(...xs)), top: Math.max(0, Math.min(...ys)), bottom: Math.min(H, Math.max(...ys)) };
    return r.right - r.left > 6 && r.bottom - r.top > 6 ? r : null;
  };
  const st = staging.info(), inScene = new Set(st.people.map(p => p.who));
  const people = [['narrator', active.narrator], ...active.npcs.map(c => [c.speakerId, c])].filter(([, c]) => c?.group);
  for (const [who, ch] of people) {
    const featured = inScene.size ? inScene.has(who) : who === 'narrator';
    if (!featured) continue;
    const r = rectOf(new THREE.Box3().setFromObject(ch.group));
    out.push({ kind: 'person', who, rect: r });
  }
  // the lesson written up on the room's screen counts as what the scene is showing
  if (document.querySelector('.player.screen-on')) { const id = (liveId && active.props[liveId]) ? liveId : mainScreen(); if (id) out.push({ kind: 'screen', who: id, rect: rectOf(new THREE.Box3().setFromObject(active.props[id])) }); }
  const focus = (focusId && active.props[focusId]) || (lastFocus && active.props[lastFocus]);
  if (focus) out.push({ kind: 'prop', who: focusId, rect: rectOf(new THREE.Box3().setFromObject(focus)) });
  for (const o of active.group.children) if (/^(boardtable|desk)$/.test(o.userData?.kind || '') && inScene.size > 1) { out.push({ kind: 'table', who: o.userData.kind, rect: rectOf(new THREE.Box3().setFromObject(o)) }); break; }
  return out;
}
export const cameraMoving = () => Boolean(tw);
// Quality check (debug): pairs of room objects whose boxes run into each other, e.g. a laptop pushed into a wall screen.
export function propOverlaps() {
  if (!active) return [];
  const items = active.group.children.filter(o => o.userData?.kind && o.visible !== false).map(o => ({ o, kind: o.userData.kind, box: new THREE.Box3().setFromObject(o) }));
  const wall = k => /wallscreen|tv|display|board|poster|sign|frame|clock|whiteboard|noticeboard|kanban|flipchart|menuboard/.test(k);
  const kit = k => /laptop|monitor|mobile|phone|printer|cup|crate|rack|nocbench|router|plant|lamp|badgeprinter|keysafe|parcel|screen/.test(k);
  const out = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (!((wall(a.kind) && (kit(b.kind) || wall(b.kind))) || (wall(b.kind) && kit(a.kind)) || (/laptop|monitor/.test(a.kind) && /laptop|monitor/.test(b.kind)))) continue;
    const I = a.box.clone().intersect(b.box); if (I.isEmpty()) continue;
    const s = I.getSize(new THREE.Vector3()), vol = s.x * s.y * s.z;
    const minSide = Math.min(s.x, s.y, s.z);
    if (minSide < .02) continue;  // touching, not overlapping
    out.push({ a: a.kind, b: b.kind, at: [+I.getCenter(new THREE.Vector3()).x.toFixed(2) - active.center.x, +I.min.y.toFixed(2)].map(v => +(+v).toFixed(2)), size: [s.x, s.y, s.z].map(v => +v.toFixed(2)), vol: +vol.toFixed(4) });
  }
  return out;
}

// Round 8 check: surfaces that share a plane and overlap (two faces at the same depth flicker as the camera moves:
// "the wall starts to glitch"). Looks at box and plane shaped meshes that sit square to the room, skips people.
function depthFights(root, skip = new Set(), minArea = .004, eps = .0025) {
  const faces = [], q = new THREE.Quaternion(), v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || skip.has(o) || !o.visible || !o.geometry) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.visible === false) return;
    const m = o.material; if (!m || Array.isArray(m) || m.visible === false || m.opacity === 0) return;
    const t = o.geometry.type; if (!/^(Box|Plane)Geometry$/.test(t)) return;
    o.getWorldQuaternion(q);
    const ax = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(a => a.applyQuaternion(q));
    if (!ax.every(a => Math.max(Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)) > .9999)) return;
    const b = new THREE.Box3().setFromObject(o), s = b.getSize(v), flat = t === 'PlaneGeometry';
    for (const k of ['x', 'y', 'z']) {
      const thin = s[k] < .002; if (flat && !thin) continue;
      const o1 = ['x', 'y', 'z'].filter(x => x !== k), rect = [b.min[o1[0]], b.max[o1[0]], b.min[o1[1]], b.max[o1[1]]];
      const side = flat ? Math.sign(ax[2][k]) : 0, vol = s.x * s.y * s.z;
      if (thin || flat) faces.push({ o, k, c: (b.min[k] + b.max[k]) / 2, dir: side, rect, vol });
      else { faces.push({ o, k, c: b.min[k], dir: -1, rect, vol }); faces.push({ o, k, c: b.max[k], dir: 1, rect, vol }); }
    }
  });
  const out = [], seen = new Set();
  for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) {
    const A = faces[i], B = faces[j]; if (A.o === B.o || A.k !== B.k || Math.abs(A.c - B.c) > eps) continue;
    if (A.dir && B.dir && A.dir !== B.dir) continue;  // back to back: never both seen at once
    const ma = A.o.material, mb = B.o.material;
    if ((ma.polygonOffset ? ma.polygonOffsetUnits : 0) !== (mb.polygonOffset ? mb.polygonOffsetUnits : 0)) continue;  // one is drawn nearer on purpose
    if (!ma.map && !mb.map && ma.color && mb.color && ma.color.equals(mb.color)) continue;  // same plain colour: nobody can see it
    const w = Math.min(A.rect[1], B.rect[1]) - Math.max(A.rect[0], B.rect[0]), h = Math.min(A.rect[3], B.rect[3]) - Math.max(A.rect[2], B.rect[2]);
    if (w <= .01 || h <= .01 || w * h < minArea) continue;
    const key = [A.o.uuid, B.o.uuid].sort().join(); if (seen.has(key)) continue; seen.add(key);
    out.push({ A, B, gap: +Math.abs(A.c - B.c).toFixed(5), area: +(w * h).toFixed(3) });
  }
  return out;
}
// Every small flat picture (screen, whiteboard, print, rack front, floor marking) is drawn as if a little nearer than what
// it lies on, exact copies are dropped, and any two surfaces still sharing a depth are pulled apart: a second picture in
// the same place is drawn nearer again, and a solid box that sits flush in another is moved 3 mm out of it.
function settleDepths(group) {
  group.updateMatrixWorld(true);
  const seen = new Map(), own = new Set();
  const mine = o => { if (!own.has(o.material)) { o.material = o.material.clone(); own.add(o.material); } return o.material; };
  group.traverse(o => {
    if (!o.isMesh || o.geometry?.type !== 'PlaneGeometry' || !o.material || Array.isArray(o.material)) return;
    const { width = 1, height = 1 } = o.geometry.parameters || {}, sc = o.getWorldScale(new THREE.Vector3());
    if (width * height * Math.abs(sc.x * sc.y) > 6) return;
    const e = o.matrixWorld.elements.map(v => v.toFixed(3)).join() + `|${width}|${height}`;
    if (seen.has(e) && seen.get(e).material.map === o.material.map) { o.visible = false; return; }
    seen.set(e, o);
    const m = mine(o); m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;
  });
  for (let pass = 0; pass < 3; pass++) {
    const f = depthFights(group); if (!f.length) break;
    for (const { A, B } of f) {
      const flatA = A.o.geometry.type === 'PlaneGeometry', flatB = B.o.geometry.type === 'PlaneGeometry';
      if (flatA || flatB) { const o = flatB ? B.o : A.o, m = mine(o); m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = (m.polygonOffsetUnits || 0) - 4; continue; }
      const small = A.vol <= B.vol ? A : B, d = (small.dir || 1) * .003, wp = small.o.getWorldPosition(new THREE.Vector3());
      wp[small.k] += d; small.o.parent.worldToLocal(wp); small.o.position.copy(wp); small.o.updateMatrixWorld(true);
    }
  }
}
export function coplanarFaces() {
  if (!active) return [];
  const skip = new Set(); for (const ch of [active.narrator, ...active.npcs]) ch?.group?.traverse(o => skip.add(o));
  const name = o => { let p = o; while (p && p.parent !== active.group) p = p.parent; return (p?.userData?.kind || p?.name || o.name || o.geometry.type) + ''; };
  return depthFights(active.group, skip).map(({ A, B, gap, area }) => ({ a: name(A.o), b: name(B.o), axis: A.k, at: +A.c.toFixed(3), gap, area, A: A.o, B: B.o }));
}

// Round 9: frame a set of props (the glowing objects of a room sweep) so all of them are in view, on the side of the
// screen the panel leaves free ('right' = objects on the right, panel on the left).
export function frameProps(ids = [], side = 'right') {
  if (!active) return;
  const pts = ids.map(id => active.props[id]).filter(Boolean).map(o => ({ x: o.position.x, z: o.position.z }));
  if (!pts.length) return roomWide();
  lastFocus = null; frameGroup(pts, side);
}
// Round 9 check: where each prop sits on screen (CSS px), so a test can tell whether a panel covers it.
export function propScreenRects(ids = []) {
  if (!active) return [];
  const v = new THREE.Vector3(), W = innerWidth, H = innerHeight;
  return ids.map(id => {
    const o = active.props[id]; if (!o) return { id, missing: true };
    const b = new THREE.Box3().setFromObject(o); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      v.set(x, y, z).project(cam); if (v.z > 1) behind++;
      const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { id, x0: Math.round(x0), y0: Math.round(y0), x1: Math.round(x1), y1: Math.round(y1), behind };
  });
}
// Round 9 check: solid furniture footprints (room-local x/z), for testing that nobody walks through a desk.
export function obstacleBoxes() {
  if (!active) return [];
  const out = [], c = active.center, people = new Set();
  for (const ch of [active.narrator, ...active.npcs]) ch?.group && people.add(ch.group);
  const list = [];
  for (const o of active.group.children) {
    if (people.has(o) || !o.visible) continue;
    if (o.userData?.kind) list.push([o, String(o.userData.kind)]);
    else if (o.isGroup) for (const q of o.children) if (q.visible && !people.has(q)) list.push([q, String(q.userData?.kind || q.name || 'dressing')]);  // the room's dressing (plants, coolers, sofas)
  }
  for (const [o, k] of list) {
    if (/rug|mat|floor|decal|light|lamp-ceiling|ceiling|frieze|poster|sign|board|wallscreen|tv|clock|frame|mural|door|window|blind|plant-hang/.test(k)) continue;
    const b = new THREE.Box3().setFromObject(o);
    if (b.max.y - c.y < .35 || b.min.y - c.y > 1.5) continue;  // flat on the floor or hung high: nothing to walk into
    if (b.max.x - b.min.x > 2.8 && b.max.z - b.min.z > 2.8) continue;  // the room's own shell (walls, floor, ceiling), not furniture
    out.push({ kind: k, x0: +(b.min.x - c.x).toFixed(2), x1: +(b.max.x - c.x).toFixed(2), z0: +(b.min.z - c.z).toFixed(2), z1: +(b.max.z - c.z).toFixed(2) });
  }
  return out;
}
// Round 9: frame the glowing objects of a room sweep inside the part of the screen the game's panel leaves free
// (free = {x0, y0, x1, y1} in CSS px), so no panel, caption or button ever covers one of them.
export function framePropsInto(ids = [], free = null, dur = 1.2) {
  if (!active) return;
  const objs = ids.map(id => active.props[id]).filter(Boolean);
  if (!objs.length || !free) return frameProps(ids);
  lastFocus = null;
  const pts = [];
  for (const o of objs) { const b = new THREE.Box3().setFromObject(o); for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z)); }
  const ctr = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const W = innerWidth, H = innerHeight, tmp = cam.clone();  // keeps the phone lift (view offset)
  const look = ctr.clone(), pos = ctr.clone().add(new THREE.Vector3(.2, 2.6, 4.6));
  const v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const fw = Math.max(80, free.x1 - free.x0), fh = Math.max(80, free.y1 - free.y0);
  const bbox = () => {
    tmp.position.copy(pos); tmp.lookAt(look); tmp.updateMatrixWorld(true);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of pts) { v.copy(p).project(tmp); const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
    return { x0, y0, x1, y1 };
  };
  for (let it = 0; it < 8; it++) {
    let b = bbox();
    const s = Math.max((b.x1 - b.x0) / (fw * .86), (b.y1 - b.y0) / (fh * .86));
    if (s > 1.02 || s < .7) { const dir = pos.clone().sub(look); pos.copy(look).add(dir.multiplyScalar(THREE.MathUtils.clamp(s, .75, 2.2))); b = bbox(); }
    const d = pos.distanceTo(look), wpp = 2 * d * Math.tan(tmp.fov * Math.PI / 360) / (tmp.view?.enabled ? tmp.view.fullHeight : H);
    const dx = (free.x0 + free.x1) / 2 - (b.x0 + b.x1) / 2, dy = (free.y0 + free.y1) / 2 - (b.y0 + b.y1) / 2;
    if (Math.abs(dx) < 4 && Math.abs(dy) < 4 && s <= 1.02 && s >= .7) break;
    right.setFromMatrixColumn(tmp.matrixWorld, 0); up.setFromMatrixColumn(tmp.matrixWorld, 1);
    const shift = right.multiplyScalar(-dx * wpp).add(up.multiplyScalar(dy * wpp));
    pos.add(shift); look.add(shift);
  }
  moveCamera(pos, look, dur);
}
