// Loads the CC0 model packs once, normalises their scale to metres, and hands out cheap instances.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const BASE = (window.SHIELD_ASSET_BASE || '/assets/');
// Native pack units → metres (measured: Kenney desk 0.384 high → 0.75 m, KayKit chair 1.26 → 0.95 m, ...)
const PACK = { k: { s: 1.95, ext: 'glb' }, kc: { s: 1.8, ext: 'glb' }, kf: { s: .75, ext: 'gltf' }, kr: { s: .75, ext: 'gltf' }, kcb: { s: 4.8, ext: 'gltf' }, characters: { s: .97, ext: 'glb' } };
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

// Demo builds ship every model as a binary .glb (textures stay as PNG beside them). Older builds wrapped the GLB
// in JSON as base64 (SHIELD_ASSETS_PACKED === true); binary files are a quarter smaller and skip a slow decode
// on phones (SHIELD_ASSETS_PACKED === 'glb').
const b64ToBytes = b64 => { const s = atob(b64), out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
async function fetchGlb(path, q = '') {
  if (window.SHIELD_ASSETS_PACKED === 'glb') {
    const r = await fetch(`${BASE}${path}.glb${q}`); if (!r.ok) throw new Error(r.status);
    return loader.parseAsync(await r.arrayBuffer(), `${BASE}${path.replace(/[^/]+$/, '')}`);
  }
  const r = await fetch(`${BASE}${path}.json${q}`); if (!r.ok) throw new Error(r.status);
  return loader.parseAsync(b64ToBytes((await r.json()).glb).buffer, `${BASE}${path.replace(/[^/]+$/, '')}`);
}
const loadPacked = (pack, name) => fetchGlb(`${pack}/${name}`);

export function keyOf(kind) { const [pack, name] = kind.split(':'); return PACK[pack] ? { pack, name } : null; }

export async function preload(kinds, onProgress = () => {}) {
  const todo = [...new Set(kinds)].filter(k => keyOf(k) && !cache.has(k));
  let done = 0;
  await Promise.all(todo.map(async k => {
    const { pack, name } = keyOf(k);
    try {
      const g = window.SHIELD_ASSETS_PACKED ? await loadPacked(pack, name) : await loader.loadAsync(`${BASE}${pack}/${name}.${PACK[pack].ext}`);
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      cache.set(k, g);
    } catch (e) { console.warn('model failed', k, e.message); cache.set(k, null); }
    onProgress(++done / todo.length);
  }));
}

// A furniture instance: scaled to metres, centred on x/z, standing on y = 0.
const fabricMats = new Map();
// fabric: recolours Kenney's red upholstery ("carpet") to the room's palette
export function prop(kind, scale = 1, { fabric } = {}) {
  const g = cache.get(kind); if (!g) return null;
  const { pack } = keyOf(kind);
  const inner = g.scene.clone(true);
  if (fabric && pack === 'k') inner.traverse(o => {
    if (!o.isMesh || !/^carpet$/.test(o.material?.name || '')) return;
    if (!fabricMats.has(fabric)) { const m = o.material.clone(); m.color.set(fabric); fabricMats.set(fabric, m); }
    o.material = fabricMats.get(fabric);
  });
  inner.scale.setScalar(PACK[pack].s * scale);
  const box = new THREE.Box3().setFromObject(inner), c = box.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const wrap = new THREE.Group(); wrap.add(inner);
  wrap.userData.size = box.getSize(new THREE.Vector3());
  return wrap;
}

const OUTFIT = { 'female-casual': ['White', 'Orange'], 'female-formal': ['LimeGreen'], 'female-suit': ['Black'], 'male-casual_2': ['White', 'LightBlue'], 'male-casual_hoodie': ['Purple'], 'male-suit': ['Suit'] };
const HAIR = ['Hair', 'Hair_Brown', 'Hair_Blond'];

// A character instance with its own skeleton, recoloured materials and an animation mixer.
export function character(model, { skin, hair, outfit, trousers } = {}) {
  const g = cache.get(`characters:${model}`); if (!g) return null;
  const inner = cloneSkinned(g.scene);
  inner.scale.setScalar(PACK.characters.s);
  const mats = new Map();
  inner.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = false;
    o.material = (Array.isArray(o.material) ? o.material : [o.material]).map(m => {
      if (!mats.has(m.name)) {
        const n = m.clone(); n.flatShading = false; n.roughness = .75; n.metalness = 0;
        if (m.name === 'Skin' && skin) n.color.set(skin);
        if (m.name === 'Skin_Darker' && skin) n.color.set(skin).multiplyScalar(.82);
        if (HAIR.includes(m.name) && hair) n.color.set(hair).multiplyScalar(m.name === 'Hair_Blond' ? 1.25 : 1);
        if (m.name === 'Eyebrows' && hair) n.color.set(hair);
        if (OUTFIT[model]?.[0] === m.name && outfit) n.color.set(outfit);
        if (OUTFIT[model]?.[1] === m.name && trousers) n.color.set(trousers);
        n.needsUpdate = true; mats.set(m.name, n);
      }
      return mats.get(m.name);
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
  const wrap = new THREE.Group(); wrap.add(inner);
  const mixer = new THREE.AnimationMixer(inner), acts = {};
  for (const clip of g.animations) acts[clip.name.replace(/^.*\|/, '')] = mixer.clipAction(clip);
  let head = null, neck = null; inner.traverse(o => { if (o.isBone && o.name === 'Head') head = o; if (o.isBone && o.name === 'Neck') neck = o; });
  const idle = acts.Idle_Neutral || acts.Idle || Object.values(acts)[0];
  idle?.play(); mixer.update(Math.random() * 2);
  return { group: wrap, mixer, acts, head, neck, idle, current: idle };
}

// ---------- realistic people (Microsoft Rocketbox, MIT) ----------
// The cartoon character is returned straight away and upgraded in place once the person's model and animations
// arrive, so scenes never wait on a download. Faces carry the 15 Oculus visemes, blinks and a smile.
let PEOPLE = null;
// Bump when a people model or people.json changes: /assets/ is cached for a day, so the query makes browsers fetch the new files.
const PEOPLE_REV = '?v=20261211b';
const peopleLoads = new Map(), animLoads = new Map();
export async function loadPeopleManifest() {
  try { const r = await fetch(`${BASE}people/people.json${PEOPLE_REV}`); if (r.ok) PEOPLE = await r.json(); } catch { /* cartoon cast only */ }
  return PEOPLE;
}
const hashStr = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
// Pick the person: same sex, closest skin tone to the character as written, preferring the model's own pool (its clothing).
const lookOf = hex => { const c = new THREE.Color(hex || '#8a5a3c'); const l = .299 * c.r + .587 * c.g + .114 * c.b; return l < .17 ? 'dark' : l < .34 ? 'brown' : 'light'; };
// body: an explicit realistic person for a character (e.g. "adult-f11"), so the 3D body can match the portrait when the
// skin heuristic cannot (Naledi and Ravi have almost the same skin hex). Used only when it exists and the sex matches.
// avoid: people already standing in the same room, so two characters never share one body (round 8: Naledi and Thandi
// looked identical in Phishing). A used body costs more than any skin or clothing mismatch, so it is picked only when
// there is no one else left of that sex.
export const personFor = (model, seed, skin, body, avoid = null) => {
  if (!PEOPLE?.people) return null;
  const sex = /^female/.test(model) ? 'f' : 'm', want = lookOf(skin), pool = PEOPLE.pools?.[model] || [];
  if (body && PEOPLE.people[body]?.sex === sex) return body;
  const rank = { dark: 0, brown: 1, light: 2 };
  const cands = Object.entries(PEOPLE.people).filter(([, p]) => p.sex === sex)
    .map(([k, p]) => [k, Math.abs(rank[p.look || 'brown'] - rank[want]) * 2 + (pool.includes(k) ? 0 : 1) + (avoid?.has(k) ? 100 : 0)]);
  const best = Math.min(...cands.map(c => c[1])), top = cands.filter(c => c[1] === best).map(c => c[0]).sort();
  return top[hashStr(seed || model) % top.length] || null;
};
async function loadAny(path, q = '') {
  if (window.SHIELD_ASSETS_PACKED) return fetchGlb(path.replace(/\.glb$/, ''), q);
  return loader.loadAsync(`${BASE}${path}${q}`);
}
function loadPerson(key) {
  if (!peopleLoads.has(key)) peopleLoads.set(key, loadAny(PEOPLE.people[key].file, PEOPLE_REV).catch(e => { console.warn('person failed', key, e.message); return null; }));
  return peopleLoads.get(key);
}
function loadAnims(sex) {
  if (!animLoads.has(sex)) animLoads.set(sex, Promise.all(Object.entries(PEOPLE.anims?.[sex] || {}).map(async ([name, path]) => {
    try { const g = await loadAny(path); const clip = g.animations[0]; if (clip) { clip.name = name; clip.tracks = clip.tracks.filter(t => !t.name.startsWith('Bip01_Footsteps')); } return clip; } catch { return null; }
  })).then(list => list.filter(Boolean)));
  return animLoads.get(sex);
}
const VISEME = { X: 'AA_VI_00_Sil', A: 'AA_VI_01_PP', B: 'AA_VI_05_KK', C: 'AA_VI_11_E', D: 'AA_VI_10_aa', E: 'AA_VI_13_O', F: 'AA_VI_14_U', G: 'AA_VI_02_FF', H: 'AA_VI_08_nn' };
export async function upgradeToPerson(ch, model, seed, skin, body, avoid = null) {
  if (!PEOPLE) return false;
  const key = personFor(model, seed, skin, body, avoid); if (!key) return false;
  avoid?.add(key);
  const [g, clips] = await Promise.all([loadPerson(key), loadAnims(PEOPLE.people[key].sex)]);
  if (!g || !clips.length) return false;
  const inner = cloneSkinned(g.scene);
  let face = null, head = null, neck = null; const faces = [];
  inner.traverse(o => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; if (o.morphTargetDictionary && o.morphTargetInfluences) { face = o; faces.push(o); } }
    if (/Bip01_Head$/.test(o.name)) head = o; if (/Bip01_Neck$/.test(o.name)) neck = o;
  });
  // swap the cartoon for the person inside the same wrapper, so every reference stays valid
  for (const c of [...ch.group.children]) ch.group.remove(c);
  ch.group.add(inner);
  ch.mixer.stopAllAction();
  const mixer = new THREE.AnimationMixer(inner), acts = {};
  for (const clip of clips) acts[clip.name] = mixer.clipAction(clip);
  acts.Idle_Neutral = acts.Idle = acts.idle; acts.Wave = acts.wave || acts.idle; acts.Walk = acts.idle;
  Object.assign(ch, { mixer, acts, head, neck, face, idle: acts.idle, current: null, realistic: true, person: key, faces, morphDict: null, mouth: null, visemeW: {}, blinkAt: performance.now() + 2000 });
  acts.idle?.play(); ch.current = acts.idle; mixer.update(Math.random() * 3);
  ch.walk = null;
  ch.onUpgrade?.(ch);
  return true;
}
// Drive the face: viseme for the current mouth shape, plus natural blinks.
// The packed models keep morph targets by number, not name: viseme AA_VI_nn is morph nn, and AK_nn is morph 14 + nn.
const morphIndex = (dict, name) => {
  if (dict[name] !== undefined) return dict[name];
  const a = name.match(/^AA_VI_(\d+)/), b = name.match(/^AK_(\d+)/);
  return a ? dict[String(+a[1])] : b ? dict[String(14 + +b[1])] : undefined;
};
export function faceUpdate(ch, shape, open, dt, now) {
  const f = ch.face; if (!f) return;
  const raw = f.morphTargetDictionary, inf = f.morphTargetInfluences, w = ch.visemeW;
  const dict = ch.morphDict || (ch.morphDict = new Proxy({}, { get: (_, n) => morphIndex(raw, String(n)) }));
  const target = shape ? VISEME[shape] : null, k = Math.min(1, dt / .06);
  for (const name of Object.values(VISEME)) {
    const i = dict[name]; if (i === undefined) continue;
    const goal = name === target ? (shape === 'X' ? 0 : Math.min(1, .45 + open * .75)) : 0;
    w[name] = (w[name] || 0) + (goal - (w[name] || 0)) * k; inf[i] = w[name];
  }
  // blink every 2 to 6 seconds, 140 ms
  const bl = now > ch.blinkAt ? Math.max(0, 1 - (now - ch.blinkAt) / 140) : 0;
  if (now > ch.blinkAt + 140) ch.blinkAt = now + 2000 + Math.random() * 4000;
  for (const n of ['AK_09_EyeBlinkLeft', 'AK_10_EyeBlinkRight']) if (dict[n] !== undefined) inf[dict[n]] = bl > 0 ? 1 - Math.abs(bl * 2 - 1) : 0;
  const sm = dict.AK_44_MouthSmileLeft, sr = dict.AK_45_MouthSmileRight;
  if (sm !== undefined) inf[sm] = .18; if (sr !== undefined) inf[sr] = .18;
  // the face is split over several meshes (skin, lashes, teeth); they share the same morph list
  for (const o of ch.faces || []) if (o !== f && o.morphTargetInfluences.length === inf.length) for (let i = 0; i < inf.length; i++) o.morphTargetInfluences[i] = inf[i];
}

export function play(ch, name, { once = false, fade = .35 } = {}) {
  const a = ch.acts[name]; if (!a || a === ch.current) return;
  a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = once; a.enabled = true;
  ch.current?.crossFadeTo(a, fade, false); a.play(); ch.current = a;
  if (once) {
    const back = e => { if (e.action !== a) return; ch.mixer.removeEventListener('finished', back); const idleName = Object.keys(ch.acts).find(k => ch.acts[k] === ch.idle); play(ch, idleName, { fade: .4 }); };
    ch.mixer.addEventListener('finished', back);
  }
}

export function kindsFor(courses) {
  const ks = new Set(['characters:female-casual', 'characters:male-casual_2']);
  const MAP = kitMap();
  for (const c of courses) {
    ks.add(`characters:${c.room?.model || 'female-casual'}`);
    for (const p of [...c.env.props, ...(c.room?.extras || [])]) {
      const k = MAP[p[0]] || p[0]; if (keyOf(k)) ks.add(k);
      if (p[0] === 'monitor') ks.add('k:computerKeyboard');
      if (p[0] === 'npc') ks.add(`characters:${p[4]?.model || 'male-casual_hoodie'}`);
    }
  }
  for (const k of ['k:wallWindow', 'kcb:streetlight', 'kcb:bush', 'kc:sedan', 'kc:taxi', 'kc:suv', 'kcb:car_hatchback', 'kcb:trafficlight_B']) ks.add(k);
  return ks;
}

// Old procedural kinds that now have a proper model.
export function kitMap() {
  return { desk: 'k:desk', monitor: 'k:computerScreen', laptop: 'k:laptop', chair: 'k:chairDesk', plant: 'k:pottedPlant', shelf: 'k:bookcaseOpen',
    sofa: 'kf:couch', table: 'k:table', lamp: 'k:lampSquareTable', bench: 'kcb:bench', parcel: 'k:cardboardBoxClosed' };
}
