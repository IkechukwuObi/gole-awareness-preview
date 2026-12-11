// Walk-through tour of a course room, like a 3D property viewing: glowing discs on the floor glide the camera
// between viewpoints, dragging looks around (mouse or finger), tapping the floor walks there, and loose furniture
// can be dragged to rearrange it. world.js wraps every call; if anything throws, the fixed camera comes back.
import * as THREE from 'three';
import { createDrag } from './drag.js';

const EYE = 1.6;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let styled = false;
function injectStyle() {
  if (styled) return; styled = true;
  const st = document.createElement('style');
  st.textContent = `body.gole-touring #app{visibility:hidden;pointer-events:none}
body.gole-touring #veil{opacity:.35}
.gole-tour-hud{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:40;display:flex;gap:10px;align-items:center;
  background:rgba(6,18,40,.82);border:1px solid rgba(120,170,230,.3);border-radius:999px;padding:8px 8px 8px 16px;color:#e8f0ff;font:500 14px/1.3 Inter,system-ui,sans-serif;
  backdrop-filter:blur(8px);max-width:calc(100vw - 24px)}
.gole-tour-hud span{opacity:.85}
.gole-tour-hud button{font:600 14px Inter,system-ui,sans-serif;border:0;border-radius:999px;padding:10px 16px;background:#03d9cc;color:#04122a;cursor:pointer;min-height:44px}
.gole-tour-hud button:focus-visible{outline:3px solid #fff;outline-offset:2px}
@media (max-width:560px){.gole-tour-hud span{font-size:12px}}`;
  document.head.appendChild(st);
}

// Look speed: about 0.17 degrees per pixel dragged (a 400 px drag turns about 70 degrees), smoothed.
const LOOK = .003, LOOK_TOUCH = .0036, PITCH_MIN = -.5, PITCH_MAX = .42;

export function createTour({ camera, canvas, room, onExit }) {
  injectStyle();
  const g = room.group, { W = 10, D = 7 } = room.bounds || {};
  // rooms are stage sets, open on the camera side: close that side with a front wall while touring
  room.closeFront?.();
  const toWorld = (x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z));
  // clearance against everything placed in the room (furniture, people, dressing); the reserved camera corridor of
  // the course framing is not furniture, so it does not count here
  const boxes = (room.space?.boxes || []).filter(b => !b.soft);
  const clear = (x, z, r) => Math.abs(x) < W / 2 - r && Math.abs(z) < D / 2 - r && !boxes.some(b => x + r > b[0] && x - r < b[1] && z + r > b[2] && z - r < b[3]);
  // viewpoints: just inside the door, both front corners, the middle, both sides, and by the window looking out;
  // each one moved to the nearest spot with at least 0.65 m of clear space around the camera
  const cands = [
    { p: [0, D / 2 - 1.0], look: [0, 1.3, -D / 2] }, { p: [-W / 2 + 1.2, D / 2 - 1.1], look: [1.5, 1.2, -1.8] },
    { p: [W / 2 - 1.2, D / 2 - 1.1], look: [-1.5, 1.2, -1.8] }, { p: [0, .3], look: [0, 1.4, -D / 2] },
    { p: [-W / 2 + 1.3, -.4], look: [W / 2, 1.3, -.4] }, { p: [W / 2 - 1.3, -.4], look: [-W / 2, 1.3, -.4] },
    { p: [-1.6, -D / 2 + 1.6], look: [-1.6, 1.6, -D / 2 - 3] }, { p: [1.6, -D / 2 + 1.6], look: [1.6, 1.6, -D / 2 - 3] }
  ];
  const ring = [[0, 0]];
  for (let rr = .25; rr <= 1.6; rr += .25) for (let k = 0; k < 12; k++) ring.push([Math.cos(k * Math.PI / 6) * rr, Math.sin(k * Math.PI / 6) * rr]);
  const spots = [];
  for (const need of [.65, .5]) {
    for (const c of cands) {
      const [cx, cz] = c.p;
      const hit = ring.find(([dx, dz]) => clear(cx + dx, cz + dz, need));
      if (!hit) continue;
      const x = cx + hit[0], z = cz + hit[1];
      if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 1.1)) continue;
      spots.push({ x, z, look: c.look });
    }
    if (spots.length >= 3) break;
  }
  if (!spots.length) spots.push({ x: 0, z: D / 2 - .8, look: [0, 1.3, -D / 2] });
  // floor discs
  const discs = new THREE.Group(); g.add(discs);
  const ringM = new THREE.MeshBasicMaterial({ color: '#03d9cc', transparent: true, opacity: .85, depthWrite: false, toneMapped: false });
  const fillM = new THREE.MeshBasicMaterial({ color: '#03d9cc', transparent: true, opacity: .18, depthWrite: false, toneMapped: false });
  const ringG = new THREE.RingGeometry(.26, .32, 40), fillG = new THREE.CircleGeometry(.26, 40);
  for (const s of spots) {
    const d = new THREE.Group();
    const r = new THREE.Mesh(ringG, ringM), f = new THREE.Mesh(fillG, fillM);
    r.rotation.x = f.rotation.x = -Math.PI / 2; d.add(r, f); d.position.set(s.x, .025, s.z); d.userData.spot = s; discs.add(d);
  }
  // camera state
  const pos = camera.position.clone();
  let yaw = 0, pitch = -.05, tYaw = 0, tPitch = -.05; // tYaw/tPitch: where the drag wants to look; yaw/pitch ease towards it
  const aim = (look, from) => { const v = toWorld(...look).sub(from); yaw = Math.atan2(-v.x, -v.z); pitch = THREE.MathUtils.clamp(Math.atan2(v.y, Math.hypot(v.x, v.z)), PITCH_MIN, PITCH_MAX); };
  let glide = null;
  function goTo(x, z, look) {
    const to = toWorld(x, EYE, z), from = camera.position.clone();
    const y0 = yaw, p0 = pitch; if (look) aim(look, to); const y1 = yaw, p1 = pitch; yaw = y0; pitch = p0;
    let dy = y1 - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    glide = { from, to, y0, dy, p0, p1, t: 0, dur: reduce ? .01 : Math.min(1.4, .5 + from.distanceTo(to) * .12) };
  }
  // start at the doorway
  const first = spots[0]; pos.copy(toWorld(first.x, EYE, first.z)); aim(first.look, pos);
  goTo(first.x, first.z, first.look); glide.from.copy(camera.position); tYaw = yaw; tPitch = pitch;

  // input
  const drag = createDrag({ camera, room });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let down = null, lastMove = 0;
  const setNdc = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const prevTouch = canvas.style.touchAction; canvas.style.touchAction = 'none';
  function onDown(e) {
    if (e.button !== undefined && e.button > 0) return;
    setNdc(e); down = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: tYaw, pitch: tPitch, moved: false, dragging: drag.start(ndc) };
    if (down.dragging) canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    setNdc(e);
    if (!down) { const now = performance.now(); if (now - lastMove > 120) { lastMove = now; canvas.style.cursor = drag.hover(ndc) ? 'grab' : 'default'; } return; }
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 6) down.moved = true;
    if (down.dragging) { drag.move(ndc); return; }
    const k = e.pointerType === 'touch' ? LOOK_TOUCH : LOOK;
    if (glide) { glide = null; tYaw = yaw; tPitch = pitch; down.yaw = yaw - dx * k; down.pitch = pitch - dy * k * .8; } // a drag takes over from a glide where it is
    tYaw = down.yaw + dx * k; tPitch = THREE.MathUtils.clamp(down.pitch + dy * k * .8, PITCH_MIN, PITCH_MAX);
  }
  function onUp(e) {
    if (!down) return;
    const wasDrag = down.dragging, click = !down.moved && performance.now() - down.t < 450;
    drag.end(); canvas.style.cursor = 'default'; down = null;
    if (wasDrag || !click) return;
    setNdc(e); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(discs.children, true)[0];
    if (hit) { let o = hit.object; while (o && !o.userData.spot) o = o.parent; if (o) { const s = o.userData.spot; goTo(s.x, s.z, s.look); return; } }
    // tap the floor to walk there (inside the room, not into furniture)
    floor.constant = -g.getWorldPosition(new THREE.Vector3()).y;
    const p = new THREE.Vector3(); if (!ray.ray.intersectPlane(floor, p)) return;
    const l = g.worldToLocal(p);
    // walk there, or as close as there is room for the camera
    const spot = ring.slice(0, 25).map(([dx, dz]) => [l.x + dx, l.z + dz]).find(([x, z]) => clear(x, z, .45));
    if (spot) goTo(spot[0], spot[1], null);
  }
  const keys = new Set();
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'].includes(e.key)) { e.preventDefault(); if (e.type === 'keydown') keys.add(e.key); else keys.delete(e.key); }
  }
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointercancel', onUp);
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  // HUD
  document.body.classList.add('gole-touring');
  const hud = document.createElement('div'); hud.className = 'gole-tour-hud'; hud.setAttribute('role', 'region'); hud.setAttribute('aria-label', 'Room tour');
  hud.innerHTML = `<span>${matchMedia('(pointer: coarse)').matches ? 'Drag to look · tap a circle or the floor to move' : 'Drag to look · click a circle or the floor to move · arrow keys walk'}${drag.count ? ' · drag plants and chairs to move them' : ''}</span><button type="button">Exit tour</button>`;
  hud.querySelector('button').onclick = () => onExit?.();
  document.body.appendChild(hud); hud.querySelector('button').focus({ preventScroll: true });

  const tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), fwd = new THREE.Vector3();
  let t = 0;
  return {
    update(dt) {
      t += dt;
      if (glide) {
        glide.t = Math.min(1, glide.t + dt / glide.dur); const k = glide.t < .5 ? 2 * glide.t * glide.t : 1 - Math.pow(-2 * glide.t + 2, 2) / 2;
        pos.lerpVectors(glide.from, glide.to, k); yaw = glide.y0 + glide.dy * k; pitch = glide.p0 + (glide.p1 - glide.p0) * k;
        tYaw = yaw; tPitch = pitch;
        if (glide.t >= 1) glide = null;
      } else {
        const f = reduce ? 1 : 1 - Math.exp(-dt * 14);
        yaw += (tYaw - yaw) * f; pitch += (tPitch - pitch) * f;
      }
      if (keys.size) {
        const turn = (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('d') ? 1 : 0);
        const walk = (keys.has('ArrowUp') || keys.has('w') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('s') ? 1 : 0);
        tYaw += turn * dt * 1.4;
        fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        const next = pos.clone().addScaledVector(fwd, walk * dt * 1.4), l = g.worldToLocal(next.clone());
        if (clear(l.x, l.z, .35)) pos.copy(next);
      }
      camera.position.copy(pos);
      if (!reduce && !glide) camera.position.y += Math.sin(t * 1.3) * .004;
      camera.quaternion.setFromEuler(tmpE.set(pitch, yaw, 0, 'YXZ'));
      for (const d of discs.children) d.children[0].scale.setScalar(1 + Math.sin(t * 3) * .06);
    },
    dispose() {
      canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerup', onUp); canvas.removeEventListener('pointercancel', onUp);
      removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
      drag.end(); g.remove(discs); ringG.dispose(); fillG.dispose(); ringM.dispose(); fillM.dispose();
      hud.remove(); document.body.classList.remove('gole-touring'); canvas.style.touchAction = prevTouch; canvas.style.cursor = '';
      room.openFront?.();
    }
  };
}
