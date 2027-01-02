// Conversations acted out in the 3D room. When an episode plays a talk or call segment, the people in it take their
// places: the two (or more) people in a face to face conversation stand facing each other at a natural distance, the
// one speaking talks with their hands, the others listen and nod now and then, and every head turns to whoever is
// speaking. Someone on a call to a person who is not in the room holds a phone to their ear (or faces their screen on a
// Teams or video call); the remote caller is never walked into the office. A visitor walks in from the door. When the
// segment ends, everybody goes back to their own spot and stands easy.
//
// Uses only the clips every realistic person already has (idle, talk, talk2, listen, wave, shrug, present, phone), so
// nothing extra is downloaded. The cartoon stand-ins (Idle, Walk, Wave only) still turn, face and walk; 3D off means
// none of this runs (the player only calls it through world?.).
import * as THREE from 'three';

const PHONE_KIND = /call|whatsapp|voice|line\b|intercom|desk|teams|video|interview|\bsoc\b/i;
const SCREEN_KIND = /teams|video|interview/i;
const BRIEF_KIND = /case|brief|worked example|stand-?up/i;
const WALK_KIND = /walk-?\s?in|reception/i;
const SHOULDER_KIND = /shoulder/i;
const INTERCOM_KIND = /intercom/i;
const GREET = /^\W*(hi|hello|hey|howzit|dumelang|sawubona|molo|aweh|hallo|morning|good (morning|afternoon|evening|day)|welcome)\b/i;
const UNSURE = /\b(i don[’']?t know|not sure|no idea|i[’']?m unsure|eish|i can[’']?t remember|who knows)\b/i;
const WALKER = /visit|courier|contract|guest|technician|delivery/i;
const MAX_GLIDE = 2.0;   // metres walked in view; anyone further away steps in from just out of shot
const SPEED = 1.3;       // metres a second

const lerpAngle = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const UP = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();
const bones = new WeakMap();  // bone -> the pose before and after this frame's head turn

export function createStaging({ room, frame, reduceMotion = false }) {
  let S = null;            // the conversation on stage now
  let returning = [];      // people walking back to their own spots after one ended

  const posOf = ch => ({ x: ch.group.position.x, z: ch.group.position.z });
  // the clip a person is playing, by name (realistic people alias idle as Idle and Idle_Neutral: report the plain name)
  const clipName = ch => { const ks = Object.keys(ch.acts || {}).filter(k => ch.acts[k] === ch.current); return ks.find(k => /^[a-z]/.test(k)) || ks[0] || null; };
  // the action to play for a wanted clip, with the cartoon fallbacks (Idle_Neutral, Walk, Wave)
  function action(ch, name) {
    const a = ch.acts || {};
    if (name === 'Walk') return ch.realistic ? a.idle : a.Walk || ch.idle;
    if (name === 'wave') return a.wave || a.Wave || null;
    return a[name] || (['shrug', 'present'].includes(name) ? null : ch.idle);
  }
  function cross(ch, a, fade = .4, once = false) {
    if (!a) return false;
    if (a === ch.current && !once) return true;
    if (a === ch.current) { a.reset(); return true; }
    a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveTimeScale(1); a.setEffectiveWeight(1);
    if (ch.current) ch.current.crossFadeTo(a, fade, false);
    a.play(); ch.current = a;
    return true;
  }
  function shot(p, name, now) {
    if (!p.ch.acts || p.glide) return;
    const a = action(p.ch, name); if (!a || a === p.ch.idle) return;
    cross(p.ch, a, .3, true);
    p.shotEnd = now + Math.min(a.getClip().duration || 2, 4) * 1000;
  }

  // ---------- where people stand ----------
  // free floor, ignoring the blocks that stand for the people taking part (their own spots) and the camera lane
  function freeAt(r, x, z, ignore, w = .5) {
    const { W, D } = r.bounds || { W: 10, D: 7 };
    if (Math.abs(x) > W / 2 - .45 || z < -D / 2 + .45 || z > D / 2 - .3) return false;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - w / 2, z1 = z + w / 2;
    return !(r.space?.boxes || []).some(b => {
      if (b.soft) return false;
      // a person's own spot never blocks them; furniture they stand beside only lets them step off it (round 9:
      // ignoring the whole desk let people walk straight through it)
      if (ignore.some(pt => pt.x > b[0] && pt.x < b[1] && pt.z > b[2] && pt.z < b[3] && (b.person || Math.hypot(pt.x - x, pt.z - z) < .6))) return false;
      return x0 < b[1] && x1 > b[0] && z0 < b[3] && z1 > b[2];
    });
  }
  // grid search round the furniture (20 cm cells), then cut corners wherever the straight line is clear
  function findPath(r, a, b, ignore) {
    const { W, D } = r.bounds || { W: 10, D: 7 }, C = .2, nx = Math.ceil(W / C), nz = Math.ceil(D / C);
    const cell = (x, z) => [Math.round((x + W / 2) / C), Math.round((z + D / 2) / C)], pt = (i, j) => ({ x: i * C - W / 2, z: j * C - D / 2 });
    const [si, sj] = cell(a.x, a.z), [gi, gj] = cell(b.x, b.z), key = (i, j) => i * 1000 + j;
    const ok = new Map(), free = (i, j) => { const k = key(i, j); if (!ok.has(k)) { const q = pt(i, j); ok.set(k, (i === gi && j === gj) || (i === si && j === sj) || freeAt(r, q.x, q.z, ignore, .36)); } return ok.get(k); };
    const open = [[0, si, sj]], g = new Map([[key(si, sj), 0]]), prev = new Map();
    let found = false, n = 0;
    while (open.length && n++ < 4000) {
      open.sort((x, y) => x[0] - y[0]); const [, i, j] = open.shift();
      if (i === gi && j === gj) { found = true; break; }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const a2 = i + di, b2 = j + dj; if (a2 < 0 || b2 < 0 || a2 > nx || b2 > nz || !free(a2, b2)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;  // no squeezing diagonally past a corner
        const c = g.get(key(i, j)) + Math.hypot(di, dj), k2 = key(a2, b2);
        if (c < (g.get(k2) ?? 1e9)) { g.set(k2, c); prev.set(k2, [i, j]); open.push([c + Math.hypot(gi - a2, gj - b2), a2, b2]); }
      }
    }
    if (!found) return null;
    const raw = []; for (let c = [gi, gj]; c; c = prev.get(key(c[0], c[1]))) raw.unshift(pt(c[0], c[1]));
    raw[0] = { x: a.x, z: a.z }; raw[raw.length - 1] = { x: b.x, z: b.z };
    const out = []; let at = raw[0], k = 0;
    while (k < raw.length - 1) { let far = k + 1; for (let m = raw.length - 1; m > k + 1; m--) if (clearPath(r, at, raw[m], ignore)) { far = m; break; } at = raw[far]; out.push(at); k = far; }
    return out;
  }
  function clearPath(r, a, b, ignore) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / .2);
    for (let i = 1; i <= n; i++) { const k = i / n; if (!freeAt(r, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, ignore, .36)) return false; }
    return true;
  }
  // A spot about a conversation's distance from the anchor, on the side the mover comes from, kept off the camera's
  // line to the anchor and clear of furniture and other people.
  function spotNear(r, anchor, mover, others, ignore, radii = [1.3, 1.55, 1.1, 1.8]) {
    const from = posOf(mover), toward = Math.atan2(from.x - anchor.x, from.z - anchor.z);
    let best = null;
    for (const rad of radii) for (let i = 0; i < 16; i++) {
      const ang = i / 16 * Math.PI * 2, x = anchor.x + Math.sin(ang) * rad, z = anchor.z + Math.cos(ang) * rad;
      if (!freeAt(r, x, z, ignore)) continue;
      if (others.some(o => Math.hypot(o.x - x, o.z - z) < .75)) continue;
      let score = Math.abs(wrap(ang - toward)) * .5 + Math.abs(rad - 1.3) * .6 + Math.hypot(x - from.x, z - from.z) * .08;
      if (z > anchor.z + .9) score += .9;            // in front of the anchor: would hide them from the camera
      if (z < anchor.z - 1.1) score += .5;           // far behind: faces turn away from the camera
      if (z < anchor.z + .3) score += Math.max(0, .9 - Math.abs(x - anchor.x)) * 1.4; // hidden behind the anchor
      if (!best || score < best.score) best = { x, z, score };
    }
    return best;
  }
  // Plan a move: walk the last two metres in view; from further away, step in from a point two metres out.
  function planMove(r, p, goal, ignore, from = posOf(p.ch)) {
    const d = Math.hypot(goal.x - from.x, goal.z - from.z);
    if (d < .12) return;
    if (reduceMotion) { p.snapTo = goal; return; }
    // round 9: no straight line through furniture: a short way round it when the direct line is blocked
    if (!clearPath(r, from, goal, ignore)) {
      const path = findPath(r, from, goal, ignore);
      if (path) {
        let len = 0; const pts = [from, ...path];
        for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        if (len <= MAX_GLIDE * 1.6) { walkPath(p, path); return; }
        // a long way round: step in from along the route, a walk's distance out, as anyone far away does
        let acc = 0, k = pts.length - 1;
        while (k > 0 && acc + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z) <= MAX_GLIDE) { acc += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].z - pts[k - 1].z); k--; }
        const st = pts[k]; p.ch.group.position.set(st.x, p.ch.group.position.y, st.z); walkPath(p, pts.slice(k + 1)); return;
      }
    }
    let start = from;
    if (d > MAX_GLIDE || !clearPath(r, from, goal, ignore)) {
      start = null;
      const dirs = [Math.atan2(from.x - goal.x, from.z - goal.z), Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI * .75, -Math.PI * .75];
      out: for (const ang of dirs) for (const len of [MAX_GLIDE, 1.5, 1.0]) {
        const s = { x: goal.x + Math.sin(ang) * len, z: goal.z + Math.cos(ang) * len };
        if (freeAt(r, s.x, s.z, ignore) && clearPath(r, s, goal, ignore)) { start = s; break out; }
      }
      if (!start) { p.snapTo = goal; return; }
    }
    p.glide = { a: start, b: goal, t: 0, dur: Math.max(.5, Math.hypot(goal.x - start.x, goal.z - start.z) / SPEED) };
    if (start !== from) p.ch.group.position.set(start.x, p.ch.group.position.y, start.z);
  }

  // ---------- staging a conversation ----------
  function stage(spec = {}) {
    end();
    const r = room(); if (!r?.group) return null;
    const whos = [...new Set((spec.whos || []).filter(Boolean))];
    const find = w => (w === 'narrator' ? r.narrator : r.npcs.find(c => c.speakerId === w)) || null;
    const kind = String(spec.kind || '');
    const local = whos.filter(w => find(w)).map(w => ({ who: w, ch: find(w) }));
    const remote = whos.filter(w => w !== 'narrator' && w !== 'host' && !find(w));
    const npcs = local.filter(x => x.who !== 'narrator');
    const narratorParty = whos.includes('narrator') && Boolean(r.narrator);
    let mode = spec.board ? 'meeting' : 'person';
    // a call segment is always a call with someone outside the room: the learner takes it
    if (mode === 'meeting') { /* a meeting round a table: set below */ }
    else if (INTERCOM_KIND.test(kind) && npcs.length) mode = 'intercom';
    else if (PHONE_KIND.test(kind) && (remote.length || spec.type === 'call')) mode = 'remote';
    else if (WALK_KIND.test(kind) && npcs.length) mode = 'walkin';
    else if (BRIEF_KIND.test(kind)) mode = 'brief';
    else if (SHOULDER_KIND.test(kind) && npcs.length) mode = 'shoulder';
    const focusObj = spec.focus ? r.props?.[spec.focus] : null;
    const focusPt = focusObj ? { x: focusObj.position.x, z: focusObj.position.z } : null;
    S = { r, spec, kind, mode, people: new Map(), remote, focusPt, speaker: null, started: performance.now(), lines: {} };
    const mk = (ch, who, role) => {
      if (!ch || S.people.has(ch)) return null;
      returning = returning.filter(o => o.ch !== ch);
      ch._home ||= { x: ch.group.position.x, y: ch.group.position.y, z: ch.group.position.z, ry: ch.group.rotation.y };
      if (ch.walk) { ch._walk = ch.walk; ch.walk = null; ch.group.position.set(ch._home.x, ch.group.position.y, ch._home.z); }
      if (ch.guest) ch.group.visible = true;  // waiting out of sight until their conversation (room.js)
      const p = { ch, who, role, face: null, talkName: 'talk', switchAt: 0, nodAt: performance.now() + 1500 + Math.random() * 2500, nodT: -1, shotEnd: 0, glide: null, snapTo: null };
      S.people.set(ch, p); return p;
    };
    const screenNear = pt => {
      let best = null, bd = 1.9;
      for (const o of r.group.children) {
        if (!o.userData?.screen && !(o.userData?.faces && /screen|tv|monitor/i.test(o.name || ''))) continue;
        const d = Math.hypot(o.position.x - pt.x, o.position.z - pt.z); if (d < bd) { bd = d; best = { x: o.position.x, z: o.position.z }; }
      }
      return best;
    };
    const ignore = [...local.map(x => x.ch._home || posOf(x.ch)), ...local.map(x => posOf(x.ch))];
    const others = [r.narrator, ...r.npcs].filter(c => c && !local.some(x => x.ch === c)).map(posOf);
    const goals = [];
    const settle = (p, goal, from) => { if (goal) { planMove(r, p, goal, ignore, from); goals.push(goal); others.push(goal); } else goals.push(posOf(p.ch)); };

    if (mode === 'meeting') {
      // everyone keeps their place round the table and faces its middle; whoever speaks walks up to the screen (line())
      const tb = spec.board.table || { x: 0, z: 0 };
      for (const { who, ch } of local) { const p = mk(ch, who, 'party'); if (p) { p.face = tb; p.seat = posOf(ch); goals.push(posOf(ch)); } }
      // the host comes to the table to chair the meeting
      const host = spec.board.host && [...S.people.values()].find(o => o.who === 'narrator');
      if (host) { host.snapTo = { ...spec.board.host }; host.seat = spec.board.host; goals.push(spec.board.host); }
      S.board = spec.board; S.presenter = null;
    } else if (mode === 'remote' || mode === 'intercom') {
      // the local people stay where they are: on the phone at their desk, at their screen, or at the gate's intercom
      for (const { who, ch } of npcs) {
        const home = posOf(ch);
        let role = INTERCOM_KIND.test(kind) ? 'intercom' : 'phone', face = null;
        if (role === 'intercom') face = focusPt;
        else if (SCREEN_KIND.test(kind)) { const sc = screenNear(home); if (sc) { role = 'screen'; face = sc; } }
        const p = mk(ch, who, role); if (p) { p.face = face; goals.push(home); }
      }
      if (r.narrator) {
        const p = mk(r.narrator, 'narrator', narratorParty ? 'party' : 'observer');
        const phones = npcs.map(x => posOf(x.ch));
        if (p) { p.watch = phones.length ? phones : null; if (!phones.length && focusPt) p.face = focusPt; if (phones.length && Math.hypot(phones[0].x - r.narrator.group.position.x, phones[0].z - r.narrator.group.position.z) < 5.5) goals.push(posOf(r.narrator)); }
      }
    } else if (mode === 'shoulder') {
      // the worker stays at their screen; the narrator comes to stand at their shoulder and looks at the same screen
      const w = npcs[0], wp = posOf(w.ch), sc = screenNear(wp);
      const pw = mk(w.ch, w.who, 'worker'); if (pw) { pw.face = sc; goals.push(wp); }
      for (const x of npcs.slice(1)) { const p = mk(x.ch, x.who, 'party'); if (p) goals.push(posOf(x.ch)); }
      if (r.narrator) {
        const pn = mk(r.narrator, 'narrator', narratorParty ? 'party' : 'observer');
        const d = Math.hypot(wp.x - r.narrator.group.position.x, wp.z - r.narrator.group.position.z);
        const goal = d > 1.6 ? spotNear(r, wp, r.narrator, others, ignore, [.85, 1.05, 1.3]) : null;
        if (pn) { pn.face = sc || wp; settle(pn, goal); }
      }
    } else {
      // face to face (person, case briefing, walk-in): one person anchors the scene, the others come to them
      let walker = null;
      if (mode === 'walkin') walker = npcs.find(x => WALKER.test(x.who) || WALKER.test(x.ch.personSeed?.[1] || '')) || (npcs.length === 1 ? npcs[0] : npcs[npcs.length - 1]);
      const hosts = npcs.filter(x => x !== walker);
      const anchor = mode === 'walkin' && hosts.length ? hosts[0] : narratorParty ? { who: 'narrator', ch: r.narrator } : npcs[0] || (r.narrator ? { who: 'narrator', ch: r.narrator } : null);
      if (!anchor) { S = null; return null; }
      const ap = posOf(anchor.ch);
      const roleOf = who => (mode === 'brief' ? (who === 'narrator' ? 'presenter' : 'audience') : 'party');
      const pa = mk(anchor.ch, anchor.who, roleOf(anchor.who)); goals.push(ap);
      // the narrator watches a walk-in at reception from where they stand
      if (narratorParty && anchor.who !== 'narrator' && r.narrator) { const pn = mk(r.narrator, 'narrator', 'party'); if (pn) goals.push(posOf(r.narrator)); }
      const movers = npcs.filter(x => x !== anchor && x !== walker);
      if (walker) movers.push(walker);
      for (const m of movers) {
        const p = mk(m.ch, m.who, roleOf(m.who)); if (!p) continue;
        const cur = posOf(m.ch), d = Math.hypot(cur.x - ap.x, cur.z - ap.z);
        if (m === walker && !reduceMotion) {
          // the visitor comes in from the door when there is a clear way, otherwise steps in from just out of shot
          const goal = spotNear(r, ap, m.ch, others, ignore) || cur;
          const door = (r.group.children.find(o => o.userData?.entry === 'door') || null);
          const dp = door ? { x: door.position.x + Math.sin(door.rotation.y) * .7, z: door.position.z + Math.cos(door.rotation.y) * .7 } : null;
          const from = dp && Math.hypot(dp.x - goal.x, dp.z - goal.z) <= 2.6 && clearPath(r, dp, goal, ignore) ? dp : cur;
          if (from === dp) { m.ch.group.position.set(dp.x, m.ch.group.position.y, dp.z); p.glide = { a: dp, b: goal, t: 0, dur: Math.min(1.8, Math.max(.6, Math.hypot(goal.x - dp.x, goal.z - dp.z) / SPEED)) }; goals.push(goal); others.push(goal); }
          else settle(p, goal, cur);
        } else if (d > 2.0 || d < .9 || m.ch.guest) settle(p, spotNear(r, ap, m.ch, others, ignore));  // a visitor always steps up into the group
        else goals.push(cur);
      }
      if (pa) pa.anchor = true;
      // round 9: anyone else in the room turns to watch the conversation instead of standing with their back to it
      const mid = goals.length ? { x: goals.reduce((a, g) => a + g.x, 0) / goals.length, z: goals.reduce((a, g) => a + g.z, 0) / goals.length } : null;
      if (mid) for (const ch of [r.narrator, ...r.npcs]) {
        if (!ch || S.people.has(ch) || ch.guest || !ch.group.visible) continue;
        const at = posOf(ch); if (Math.hypot(at.x - mid.x, at.z - mid.z) > 7) continue;
        const po = mk(ch, ch === r.narrator ? 'narrator' : ch.speakerId || 'extra', 'observer'); if (po) po.face = mid;
      }
    }
    // where everyone looks: their partner (two people) or the middle of the group
    const ps = [...S.people.values()];
    const goalOf = p => p.snapTo || p.glide?.b || posOf(p.ch);
    for (const p of ps) {
      if (p.face || p.watch || p.role === 'phone') continue;
      const rest = ps.filter(o => o !== p && o.role !== 'observer');
      if (!rest.length) continue;
      const pts = rest.map(goalOf);
      p.face = { x: pts.reduce((s, o) => s + o.x, 0) / pts.length, z: pts.reduce((s, o) => s + o.z, 0) / pts.length };
    }
    for (const p of ps) if (p.snapTo) { p.ch.group.position.set(p.snapTo.x, p.ch.group.position.y, p.snapTo.z); p.snapTo = null; }
    if (spec.frame !== false && frame && goals.length) frame(mode === 'meeting' ? [...goals, spec.board.table || goals[0]] : goals, spec.side);
    if (reduceMotion) for (const p of ps) { const y = targetYaw(p); if (y !== null) p.ch.group.rotation.y = y; }
    return info();
  }

  // the way a person's body faces: toward who they talk to, turned a little toward the camera so faces read
  function targetYaw(p) {
    const me = posOf(p.ch), home = p.ch._home;
    if (p.role === 'work') return p.workYaw ?? null;
    if (p.role === 'phone') return THREE.MathUtils.clamp(lerpAngle(home ? home.ry : p.ch.group.rotation.y, 0, .35), -1.75, 1.75);
    let pt = p.face;
    if (!pt && p.watch?.length) pt = p.watch[0];
    if (!pt) return null;
    if (Math.hypot(pt.x - me.x, pt.z - me.z) < .2) return null;
    const y = yawTo(me, pt);
    if (p.role === 'screen' && p.showing) return THREE.MathUtils.clamp(lerpAngle(y, 0, .5), -1.6, 1.6);  // round 9: showing something, half turned to the room, never a back to the camera
    if (p.role === 'screen' || p.role === 'worker' || p.role === 'intercom') return y;
    if (p.role === 'board') return THREE.MathUtils.clamp(lerpAngle(y, 0, .55), -1.75, 1.75);  // presenting: open to the room and the camera
    if (S?.mode === 'meeting') return THREE.MathUtils.clamp(lerpAngle(y, 0, .1), -2.45, 2.45);  // round a table: turn to the speaker
    return THREE.MathUtils.clamp(lerpAngle(y, 0, .22), -1.75, 1.75);  // never a back to the camera
  }

  // a walk along waypoints (round the chairs to the screen and back); the last point is where they stop
  function walkPath(p, pts) {
    const a = posOf(p.ch), legs = [];
    let from = a;
    for (const b of pts) { const d = Math.hypot(b.x - from.x, b.z - from.z); if (d > .08) legs.push({ a: from, b, t: 0, dur: Math.max(.3, d / (SPEED * 1.25)) }); from = b; }
    if (!legs.length) return;
    if (reduceMotion) { const end = pts[pts.length - 1]; p.ch.group.position.set(end.x, p.ch.group.position.y, end.z); return; }
    p.glide = legs.shift(); p.legs = legs;
  }
  // the next meeting line: whether its speaker has a slide to put up (only they walk to the screen)
  function cue(who, board) { if (S) S.cue = { who, board: Boolean(board) }; }
  function meetingLine(who) {
    const b = S.board, p = [...S.people.values()].find(o => o.who === who);
    const prev = S.presenter;
    const seated = b.walk === false;  // round 8: in the opening meeting nobody walks to the screen; the slide comes up while they talk from their seat
    if (p && (seated || (S.cue && S.cue.who === who && !S.cue.board))) {
      // a reply from the table: the last presenter goes back to their seat, the speaker talks from where they are
      if (prev) { const via = prev.via || []; prev.role = 'party'; prev.face = b.table; walkPath(prev, [...via].reverse().concat([prev.seat])); S.presenter = null; }
      S.prevSpeaker = S.lastSpeaker;
      p.role = 'party'; p.face = S.lastSpeaker && S.lastSpeaker !== p ? (S.lastSpeaker.seat || posOf(S.lastSpeaker.ch)) : b.table;
      for (const o of S.people.values()) if (o !== p && o.role !== 'board') o.face = p.seat || posOf(p.ch);
      S.lastSpeaker = p;
      // seated: one steady wide shot of the whole table and the screen, so everyone (and who looks at whom) stays in view;
      // an upright phone is too narrow for that (everyone comes out tiny), so it shows the speaker and the person they answer
      const upright = typeof innerWidth === 'number' && innerWidth < 700 && innerHeight > innerWidth;
      const pair = [p.seat || posOf(p.ch), b.table];  // the speaker from their side of the table (the others sit too far apart for a phone)
      if (frame) frame(seated ? (upright ? pair : [...[...S.people.values()].map(o => o.seat || posOf(o.ch)), b.table, ...(b.spot ? [b.spot] : [])]) : [p.seat || posOf(p.ch), b.table], S.spec.side);
      return null;
    }
    if (prev && prev !== p) {
      // the one who just spoke goes back to their place, round the end of the table
      const via = prev.via || [];
      prev.role = 'party'; prev.face = b.table; walkPath(prev, [...via].reverse().concat([prev.seat]));
      S.presenter = null;
    }
    if (!p || !b.spot || who === 'narrator') {
      if (p) { const at = p.seat || posOf(p.ch); for (const o of S.people.values()) if (o !== p && o.role !== 'board') o.face = at; p.face = S.lastSpeaker && S.lastSpeaker !== p ? (S.lastSpeaker.seat || posOf(S.lastSpeaker.ch)) : b.table; S.lastSpeaker = p; }
      const upright = typeof innerWidth === 'number' && innerWidth < 700 && innerHeight > innerWidth;
      if (frame) frame(upright && b.walk === false && p ? [p.seat || posOf(p.ch), b.table] : [...[...S.people.values()].map(o => o.seat || posOf(o.ch)), b.table, ...(b.walk === false && b.spot ? [b.spot] : [])], S.spec.side); return null;
    }
    if (S.presenter === p) return p;
    // up to the screen on their own side of it, round the end of the table, so nobody walks through the chairs
    const seat = p.seat, left = seat.x < (b.table?.x || 0);
    const spot = { x: left ? b.spot.x - 1.25 : b.spot.x + 2.65, z: b.spot.z - .05 };
    const corner = { x: seat.x + (left ? .15 : -.15), z: spot.z + .3 };
    p.via = [corner]; p.role = 'board'; p.face = b.table;
    walkPath(p, [corner, spot]);
    for (const o of S.people.values()) if (o !== p) o.face = spot;
    S.presenter = p; S.lastSpeaker = p;
    if (frame) frame([spot, b.table], S.spec.side, { shot: 'board', screenX: b.screenX ?? (b.spot.x + .7) });
    return p;
  }
  function line(who, text) {
    if (!S) return;
    const now = performance.now();
    { const sp = [...S.people.values()].find(o => o.who === who); if (sp) sp.lastSpoke = now; }
    S.lines[who] = (S.lines[who] || 0) + 1;
    if (S.mode === 'meeting') {
      const pm = meetingLine(who);
      if (pm) { pm.talkName = 'present'; pm.switchAt = now + 1e9; }
      const pn = [...S.people.values()].find(o => o.who === who);
      if (pn && !pm && S.lines[who] === 1 && GREET.test(String(text || ''))) shot(pn, 'wave', now);
      return;
    }
    const p = [...S.people.values()].find(o => o.who === who);
    if (p && S.mode !== 'meeting' && !S.showing && (S.mode === 'person' || S.mode === 'walkin' || S.mode === 'brief')) {
      const talkers = [...S.people.values()].filter(o => o.role !== 'observer' && o.role !== 'phone' && o.role !== 'screen');
      if (talkers.length >= 3 && talkers.includes(p)) {
        const at = p.glide?.b || posOf(p.ch);
        for (const o of talkers) if (o !== p) o.face = at;
        const prev = S.lastSpeaker && S.lastSpeaker !== p && talkers.includes(S.lastSpeaker) ? S.lastSpeaker : talkers.find(o => o !== p);
        if (prev) p.face = prev.glide?.b || posOf(prev.ch);
      }
      S.lastSpeaker = p;
    }
    if (p) {
      if (p.role === 'phone') return;
      p.talkName = Math.random() < .5 ? 'talk' : 'talk2'; p.switchAt = now + 3500 + Math.random() * 3000;
      if (S.lines[who] === 1 && GREET.test(String(text || ''))) shot(p, 'wave', now);
      else if (UNSURE.test(String(text || '')) && p.ch.realistic) shot(p, 'shrug', now);
      else if (p.role === 'presenter') shot(p, 'present', now);
    } else if (S.mode === 'brief') {
      // a quoted person from the case file speaks: the presenter shows the file while their words are heard
      const pres = [...S.people.values()].find(o => o.role === 'presenter');
      if (pres && pres.ch.realistic && now > pres.shotEnd) shot(pres, 'present', now);
    }
  }

  // "Let me show you": the speaker and the person they are talking to walk over together to the screen, desk or board
  // the line is about, stand side by side facing it, and the camera follows them there.
  function show(who, propId, snap = false) {
    if (!S || S.mode === 'meeting' || S.mode === 'work') return false;
    const r = S.r, prop = r?.props?.[propId]; if (!prop) return false;
    const pp = { x: prop.position.x, z: prop.position.z };
    const ppl = [...S.people.values()].filter(o => o.role !== 'phone' && o.role !== 'intercom' && o.ch?.group);
    const me = ppl.find(o => o.who === who); if (!me) return false;
    // the speaker and the last person they spoke with walk over; anyone else in the conversation turns to look at it
    // from where they stand and stays in the shot (round 9: nobody talks from off screen, nobody crowds the screen)
    const others = ppl.filter(o => o !== me && o.role !== 'observer').sort((a, b) => (b.lastSpoke || 0) - (a.lastSpoke || 0));
    const moved = [me, ...others.slice(0, 1)], stay = others.slice(1), taken = [], ignore = [pp];
    for (const o of stay) { o.face = pp; o.watch = null; }
    const rest = r.npcs.filter(c => !moved.some(m => m.ch === c)).map(posOf);
    for (const m of moved) {
      const spot = spotNear(r, pp, m.ch, [...rest, ...taken], [...ignore, posOf(m.ch)], [.9, 1.05, 1.2, .8, 1.4, 1.65, 1.9, 2.2]);
      if (!spot) { m.face = pp; m.watch = null; continue; }  // no room beside it: they turn to look at it from where they are
      taken.push(spot); m.role = 'screen'; m.showing = true; m.face = pp; m.watch = null; m.seat = spot;
      planMove(r, m, spot, [...ignore, posOf(m.ch)]);
      if (snap) { m.glide = null; m.snapTo = spot; }
      if (m.snapTo) { m.ch.group.position.set(m.snapTo.x, m.ch.group.position.y, m.snapTo.z); m.snapTo = null; }
    }
    if (!taken.length) return false;
    S.showing = propId;
    if (frame) frame([...taken, pp, ...stay.map(o => posOf(o.ch))], S.spec.side);
    return true;
  }

  // ---------- the narrator at work ----------
  // Before a game the narrator does the room's job: walks to the desk, sits and types at the laptop; works at the server
  // rack; picks up the phone; goes to the files or the front desk; points at the board. The camera then goes into it.
  const WORK = [
    [/rack|nocbench|router|cloudprop|cambar/, 'rack'], [/^mobile$/, 'mobile'], [/deskphone|confphone/, 'phone'],
    [/board|wallscreen|kanban|flipchart|noticeboard|menuboard|expostand/, 'board'], [/compactus|cabinet|files|shredder|keysafe|trolley|badgeprinter/, 'files'],
    [/reception|gate|door|kiosk|parcel|car/, 'counter']
  ];
  function work(focusId) {
    const r = room(), n = r?.narrator, prop = r?.props?.[focusId];
    if (!n || !prop) return null;
    if (S?.mode === 'work' && S.focusId === focusId) return { again: true, seated: S.seated, prop: { x: prop.position.x, z: prop.position.z }, at: posOf(n), walk: 0 };
    end();
    const kind = String(prop.userData.kind || prop.name || '');
    const verb = (WORK.find(([re]) => re.test(kind)) || [null, 'desk'])[1];
    const pp = { x: prop.position.x, z: prop.position.z };
    S = { r, spec: {}, kind: 'work', mode: 'work', people: new Map(), remote: [], focusPt: pp, speaker: null, started: performance.now(), lines: {}, focusId };
    returning = returning.filter(o => o.ch !== n);
    n._home ||= { x: n.group.position.x, y: n.group.position.y, z: n.group.position.z, ry: n.group.rotation.y };
    const p = { ch: n, who: 'narrator', role: 'work', face: pp, talkName: 'talk', switchAt: 0, nodAt: 1e15, nodT: -1, shotEnd: 0, glide: null, snapTo: null };
    S.people.set(n, p);
    const others = r.npcs.map(posOf), ignore = [n._home, posOf(n), pp];
    let goal = null, pose = verb === 'mobile' || verb === 'phone' ? 'phone' : verb === 'counter' ? 'listen' : 'present', seated = false;
    if (verb === 'desk' || verb === 'mobile' || verb === 'phone') {
      // the chair at that desk, if nobody is in it: sit facing the desk
      const chair = (r.placed || []).filter(o => /chair/i.test(o.kind) && Math.hypot(o.x - pp.x, o.z - pp.z) < 1.35 && !others.some(q => Math.hypot(q.x - o.x, q.z - o.z) < .55))
        .sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
      if (chair && n.realistic && n.acts?.sit) {
        const d = Math.hypot(pp.x - chair.x, pp.z - chair.z) || 1;
        goal = { x: chair.x + (pp.x - chair.x) / d * .1, z: chair.z + (pp.z - chair.z) / d * .1 };
        seated = true; pose = 'sit';
      }
    }
    if (!goal) goal = spotNear(r, pp, n, others, ignore, [.7, .85, 1.0, 1.2]) || { x: pp.x, z: pp.z + .9 };
    p.pose = pose; p.workYaw = yawTo(goal, pp);
    // walk in; a seat is reached from just behind it, so nobody walks through the chair
    const from = posOf(n), d = Math.hypot(goal.x - from.x, goal.z - from.z);
    if (seated) {
      const back = { x: goal.x + (goal.x - pp.x) / Math.hypot(goal.x - pp.x, goal.z - pp.z || 1) * .55, z: goal.z + (goal.z - pp.z) / (Math.hypot(goal.x - pp.x, goal.z - pp.z) || 1) * .55 };
      // round 9: the way to the back of the chair goes round the furniture (planMove), not straight through a desk
      const leg = { a: back, b: goal, t: 0, dur: Math.max(.3, Math.hypot(goal.x - back.x, goal.z - back.z) / (SPEED * 1.25)) };
      p.seatAt = goal;
      if (reduceMotion) { p.glide = null; p.legs = null; }
      else {
        planMove(r, p, back, ignore);
        if (p.snapTo) { n.group.position.set(p.snapTo.x, n.group.position.y, p.snapTo.z); p.snapTo = null; p.glide = leg; p.legs = []; }
        else if (p.glide) p.legs = [leg];
        else { n.group.position.set(back.x, n.group.position.y, back.z); p.glide = leg; p.legs = []; }
      }
    } else if (d > .1) planMove(r, p, goal, ignore);
    if (p.snapTo) { n.group.position.set(p.snapTo.x, n.group.position.y, p.snapTo.z); p.snapTo = null; }
    if (reduceMotion) { n.group.position.set(goal.x, n.group.position.y, goal.z); n.group.rotation.y = p.workYaw; }
    let walk = 0; if (p.glide) { walk = p.glide.dur * (1 - p.glide.t); for (const l of p.legs || []) walk += l.dur; }
    return { verb, seated, prop: pp, at: goal, walk, start: posOf(n) };
  }
  const working = () => (S?.mode === 'work' ? S.focusId : null);

  function end(snap = false) {
    if (!S) return;
    const r = S.r;
    for (const p of S.people.values()) {
      const home = p.ch._home;
      p.glide = null; p.legs = null; p.seatAt = null; p.shotEnd = 0; p.role = 'return'; p.face = null; p.watch = null;
      if (!home) continue;
      if (p.ch.guest) { place(p.ch); p.ch.group.visible = false; continue; }  // a visitor leaves once they have spoken
      const d = Math.hypot(home.x - p.ch.group.position.x, home.z - p.ch.group.position.z);
      if (snap || reduceMotion || d > MAX_GLIDE + .3 || r !== room()) { place(p.ch); continue; }
      if (d > .1) {
        // round 9: the walk back goes round the furniture too
        const from = posOf(p.ch), to = { x: home.x, z: home.z }, ig = [from, to];
        const path = clearPath(r, from, to, ig) ? null : findPath(r, from, to, ig);
        if (path && path.length > 1) walkPath(p, path); else p.glide = { a: from, b: to, t: 0, dur: Math.max(.5, d / SPEED) };
      }
      returning.push(p);
    }
    S = null;
  }
  function place(ch) {
    const h = ch._home; if (!h) return;
    ch.group.position.set(h.x, h.y || 0, h.z); ch.group.rotation.y = h.ry;
    if (ch._walk) { ch.walk = ch._walk; ch._walk = null; }
    if (ch.acts) cross(ch, ch.idle, .5);
    restoreBone(ch.neck); restoreBone(ch.head);
    ch._home = null;
  }
  function endAll() { end(true); for (const p of returning) place(p.ch); returning = []; }

  const owns = ch => Boolean(ch && ((S && S.people.has(ch)) || returning.some(p => p.ch === ch)));

  // ---------- every frame ----------
  function tick(dt, t, speakerWho, talking, now = performance.now()) {
    const all = [...(S ? S.people.values() : []), ...returning];
    if (!all.length) return;
    const speaking = talking ? speakerWho || 'narrator' : null;
    if (S) S.speaker = speaking;
    const speakerP = S && speaking ? [...S.people.values()].find(p => p.who === speaking) : null;
    const remoteSpeaking = Boolean(speaking && S && !speakerP && S.remote.includes(speaking));
    for (const p of all) {
      const ch = p.ch, g = ch.group;
      // walking
      if (p.glide) {
        const gl = p.glide; gl.t = Math.min(1, gl.t + dt / gl.dur);
        const k = gl.t < .5 ? 2 * gl.t * gl.t : 1 - Math.pow(-2 * gl.t + 2, 2) / 2;
        const x = gl.a.x + (gl.b.x - gl.a.x) * k, z = gl.a.z + (gl.b.z - gl.a.z) * k;
        const y0 = ch._home?.y || 0;
        g.position.set(x, y0 + (ch.realistic ? Math.abs(Math.sin(gl.t * gl.dur * Math.PI * 1.9)) * .012 : 0), z);
        g.rotation.y = lerpAngle(g.rotation.y, yawTo(gl.a, gl.b), Math.min(1, dt * 10));
        cross(ch, action(ch, 'Walk'), .25);
        if (gl.t >= 1) { p.glide = p.legs?.length ? p.legs.shift() : null; g.position.y = y0; if (!p.glide && p.seatAt) { g.position.set(p.seatAt.x, y0, p.seatAt.z); g.rotation.y = p.workYaw ?? g.rotation.y; } }
        continue;
      }
      if (p.role === 'work') {
        if (p.workYaw != null) g.rotation.y = lerpAngle(g.rotation.y, p.workYaw, Math.min(1, dt * 6));
        if (ch.acts) { const a = action(ch, p.pose) || ch.idle, fresh = a !== ch.current; cross(ch, a, .5); if (fresh && p.pose === 'sit') a.time = .9; }  // straight into sitting down
        continue;
      }
      if (p.role === 'return') {
        const h = ch._home;
        if (h) g.rotation.y = lerpAngle(g.rotation.y, h.ry, Math.min(1, dt * 5));
        if (!h || Math.abs(wrap(g.rotation.y - h.ry)) < .03) { place(ch); returning = returning.filter(o => o !== p); }
        else if (ch.acts && ch.current !== ch.idle) cross(ch, ch.idle, .5);
        continue;
      }
      // turning to face
      const ty = targetYaw(p);
      if (ty !== null) g.rotation.y = lerpAngle(g.rotation.y, ty, Math.min(1, dt * 4));
      // the clip: talk while speaking, listen otherwise, the phone to the ear on a call
      if (ch.acts && now > p.shotEnd - 250) {
        const me = speaking === p.who;
        if (me && now > p.switchAt) { p.talkName = p.talkName === 'talk' ? 'talk2' : 'talk'; p.switchAt = now + 3500 + Math.random() * 3500; }
        let want = me ? p.talkName : 'listen';
        if (p.role === 'phone') want = 'phone';
        if (p.role === 'observer' && !me) want = 'listen';
        const a = action(ch, want) || ch.idle;
        cross(ch, a, me ? .45 : .6);
      }
      // nods while listening
      if (speaking && speaking !== p.who && p.nodT < 0 && now > p.nodAt) { p.nodT = 0; p.nodAt = now + 2600 + Math.random() * 3200; }
    }
    // heads turn to whoever is speaking
    if (!S) return;
    for (const p of S.people.values()) {
      if (p.glide || p.role === 'work') { look(p, 0, dt, 0); continue; }
      const me = posOf(p.ch);
      let target = null;
      if (speakerP && speakerP !== p) target = posOf(speakerP.ch);
      else if (p.role === 'observer' || p.role === 'party') target = p.watch?.[0] || null;
      if (remoteSpeaking && p.role === 'phone') target = null;
      let yaw = 0;
      if (target) yaw = THREE.MathUtils.clamp(wrap(yawTo(me, target) - p.ch.group.rotation.y), -1.05, 1.05);
      let nod = 0;
      if (p.nodT >= 0) { p.nodT += dt; nod = Math.sin(Math.min(1, p.nodT / .7) * Math.PI * 2) * .1 * (p.nodT < .7 ? 1 : 0); if (p.nodT >= .7) p.nodT = -1; }
      look(p, yaw, dt, nod);
    }
    for (const p of returning) look(p, 0, dt, 0);
  }
  // Turn the neck and head toward a bearing (body relative yaw), with an optional nod, on top of the animation.
  function look(p, yaw, dt, nod) {
    const ch = p.ch;
    p.lookYaw = (p.lookYaw || 0) + (yaw - (p.lookYaw || 0)) * Math.min(1, dt * 5);
    if (Math.abs(p.lookYaw) < .005 && !nod) { p.lookYaw = 0; restoreBone(ch.neck); restoreBone(ch.head); return; }
    const fwdYaw = ch.group.rotation.y + p.lookYaw;
    turnBone(ch.neck, UP, p.lookYaw * .4);
    turnBone(ch.head, UP, p.lookYaw * .6, nod ? _v.set(Math.cos(fwdYaw), 0, -Math.sin(fwdYaw)) : null, nod);
  }
  // The mixer only writes a bone when its animated value changes (a held pose, a clamped one shot), so the turn added
  // last frame is taken off first whenever the mixer left the bone alone; otherwise turns would add up.
  function turnBone(bone, axisWorld, angle, axis2, angle2) {
    if (!bone?.parent) return;
    let st = bones.get(bone);
    if (st && bone.quaternion.equals(st.after)) bone.quaternion.copy(st.base);
    if (!st) bones.set(bone, st = { base: new THREE.Quaternion(), after: new THREE.Quaternion() });
    st.base.copy(bone.quaternion);
    bone.parent.getWorldQuaternion(_q).invert();
    if (angle) bone.quaternion.premultiply(_q2.setFromAxisAngle(_a.copy(axisWorld).applyQuaternion(_q).normalize(), angle));
    if (axis2 && angle2) bone.quaternion.premultiply(_q2.setFromAxisAngle(_a.copy(axis2).applyQuaternion(_q).normalize(), angle2));
    st.after.copy(bone.quaternion);
  }
  function restoreBone(bone) {
    const st = bone && bones.get(bone); if (!st) return;
    if (bone.quaternion.equals(st.after)) bone.quaternion.copy(st.base);
    bones.delete(bone);
  }

  function info() {
    const r = room();
    const round = v => Math.round(v * 100) / 100;
    const row = p => ({ who: p.who, role: p.role, clip: clipName(p.ch) || (p.ch.current === p.ch.idle ? 'idle' : null), at: [round(p.ch.group.position.x), round(p.ch.group.position.z)],
      home: p.ch._home ? [round(p.ch._home.x), round(p.ch._home.z)] : null, facingDeg: Math.round(p.ch.group.rotation.y * 180 / Math.PI), headTurnDeg: Math.round((p.lookYaw || 0) * 180 / Math.PI),
      walking: Boolean(p.glide), realistic: Boolean(p.ch.realistic), faceAt: p.face ? [round(p.face.x), round(p.face.z)] : null, seatAt: p.seatAt ? [round(p.seatAt.x), round(p.seatAt.z)] : null });
    return { room: r?.course?.id || null, active: Boolean(S), kind: S?.kind || null, mode: S?.mode || null, speaker: S?.speaker || null, talking: S?.lastSpeaker?.who || null, remote: S?.remote || [],
      people: S ? [...S.people.values()].map(row) : [], returning: returning.map(row) };
  }

  return { stage, line, show, cue, end, endAll, tick, owns, info, work, working };
}
