// Drag and drop of loose furniture inside a room (tour mode only). Objects slide on a horizontal plane at their
// own height, stay inside the room, and game hotspots are never in the list (room.js keeps them fixed).
// three.js DragControls was considered, but it drags on a plane facing the camera, which lifts furniture off the
// floor; a floor plane is what a room planner needs, and it is a few lines.
import * as THREE from 'three';

export function createDrag({ camera, room }) {
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const list = (room.draggables || []).filter(o => o?.parent && !(o.userData.surface && o.position.y > .1)); // desk-top pieces stay put
  const { W = 10, D = 7 } = room.bounds || {};
  let held = null, grab = new THREE.Vector3(), baseY = 0;
  const top = o => { while (o && !list.includes(o)) o = o.parent; return o; };
  function pick(ndc) {
    if (!list.length) return null;
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(list, true)[0];
    return h ? top(h.object) : null;
  }
  return {
    count: list.length,
    hover: ndc => Boolean(pick(ndc)),
    // returns true when a piece of furniture was grabbed
    start(ndc) {
      const o = pick(ndc); if (!o) return false;
      held = o; baseY = o.position.y;
      const wp = o.getWorldPosition(new THREE.Vector3());
      plane.set(new THREE.Vector3(0, 1, 0), -wp.y);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) { held = null; return false; }
      grab.copy(wp).sub(hit);
      o.position.y = baseY + .04;
      return true;
    },
    move(ndc) {
      if (!held) return;
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      const wp = hit.add(grab), local = held.parent.worldToLocal(wp.clone());
      held.position.x = THREE.MathUtils.clamp(local.x, -W / 2 + .3, W / 2 - .3);
      held.position.z = THREE.MathUtils.clamp(local.z, -D / 2 + .3, D / 2 - .3);
    },
    end() { if (held) held.position.y = baseY; const was = Boolean(held); held = null; return was; },
    get active() { return Boolean(held); }
  };
}
