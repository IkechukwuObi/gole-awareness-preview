// Round 8 content checks, run before every push. Exit code 1 on any failure.
// 1 voice gender   2 same person twice / talking to yourself   3 opening length   (+ every line has a studio recording)
// Usage: node r8-checks.mjs <repo> [spoken.json ...]
import { readFileSync, existsSync, statSync } from 'node:fs'; import { runInNewContext } from 'node:vm';
const R = (await import('node:path')).resolve(process.argv[2] || '/home/claude/gole-awareness-preview') + '/';
const s = { window: {} }; runInNewContext(readFileSync(R + 'data.js', 'utf8'), s);
const D = s.window.SHIELD_DEMO, PEOPLE = JSON.parse(readFileSync(R + 'assets/people/people.json', 'utf8'));
const { faceKey } = await import(R + 'app/faces.js');
const cast = JSON.parse(readFileSync('/home/user/tts/out/cast.json', 'utf8'));
const L = JSON.parse(readFileSync('/home/user/tts/lines.json', 'utf8')).lines;
const fail = [], note = (k, m) => fail.push(`[${k}] ${m}`);
// ---- helpers copied from the app (assets.js personFor, faces.js) ----
const lin = x => { x /= 255; return x < .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; };
const lookOf = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || '#8a5a3c'); const v = parseInt(m[1], 16); const l = .299 * lin(v >> 16 & 255) + .587 * lin(v >> 8 & 255) + .114 * lin(v & 255); return l < .17 ? 'dark' : l < .34 ? 'brown' : 'light'; };
const hashStr = t => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const personFor = (model, seed, skin, body, avoid) => { const sex = /^female/.test(model) ? 'f' : 'm', want = lookOf(skin), pool = PEOPLE.pools?.[model] || [];
  if (body && PEOPLE.people[body]?.sex === sex) return body; const rank = { dark: 0, brown: 1, light: 2 };
  const cands = Object.entries(PEOPLE.people).filter(([, p]) => p.sex === sex).map(([k, p]) => [k, Math.abs(rank[p.look || 'brown'] - rank[want]) * 2 + (pool.includes(k) ? 0 : 1) + (avoid?.has(k) ? 100 : 0)]);
  const best = Math.min(...cands.map(c => c[1])), top = cands.filter(c => c[1] === best).map(c => c[0]).sort(); return top[hashStr(seed || model) % top.length] || null; };
const faceSex = k => /(adult-f|rb-f|rb-bf|biz-f|rb-bizf|v-[a-z]*f\d)/.test(k) ? 'f' : /(adult-m|rb-m|rb-bm|biz-m|v-[a-z]*m\d)/.test(k) ? 'm' : '?';
const voiceSex = id => { const v = cast[id]?.voice || cast[id]?.mix || ''; const m = /\b(a|b)(f|m)_/.exec(JSON.stringify(cast[id] || '')); return m ? m[2] : '?'; };
const walk = (o, fn) => { if (Array.isArray(o)) { fn(o); o.forEach(v => walk(v, fn)); } else if (o && typeof o === 'object') Object.values(o).forEach(v => walk(v, fn)); };
const first = n => String(n || '').replace(/^["“]/, '').split(/[ "”,]/)[0];
let people = 0, bodies = 0, lines = 0;
for (const c of D.courses) {
  const n = c.narrator, roomModel = c.env?.model || c.room?.model || 'female-casual';
  const all = { narrator: n, ...(c.cast || {}) };
  // 1. voice gender: written gender = recorded voice = 3D body = portrait
  for (const [k, p] of Object.entries(all)) {
    people++; const g = p.voice?.gender || p.gender, id = `${c.id}:${k}`;
    const vs = voiceSex(id); if (cast[id] && vs !== g) note('voice-gender', `${id} ${p.name}: written ${g}, recorded voice ${vs}`);
    const fs = faceSex(faceKey(p)); if (fs !== g) note('voice-gender', `${id} ${p.name}: written ${g}, portrait ${faceKey(p)}`);
  }
  // bodies in the room (narrator + everyone standing in it), in the order the app assigns them
  const inRoom = [{ who: 'narrator', p: n, model: roomModel, skin: n.skin }];
  let i = 0; walk(c.env?.props || [], a => { if (a[0] === 'npc' && typeof a[1] === 'number') { const o = typeof a[4] === 'object' && a[4] ? a[4] : {}; const p = c.cast?.[o.who]; inRoom.push({ who: o.who, p, model: o.model || 'male-casual_hoodie', skin: p?.skin || ['#8a5a3c', '#5e3a24', '#c99a74', '#3e2416', '#a8724f'][i % 5] }); i++; } });
  { // round 9: people who talk face to face but have no place in the room step in as guests (room.js)
    const FACE_OFF = /call|whatsapp|voice|line\b|intercom|teams|video|interview|\bsoc\b|desk call/i, have = new Set(inRoom.map(x => x.who));
    for (const e of c.episodes || []) for (const sg of e.segments || []) { if (sg.t !== 'talk' || sg.board || FACE_OFF.test(String(sg.kind || ''))) continue;
      for (const l of sg.lines || []) if (l.who && l.who !== 'narrator' && l.who !== 'host' && !have.has(l.who) && c.cast?.[l.who]) { have.add(l.who); const p = c.cast[l.who]; inRoom.push({ who: l.who, p, model: p.model || 'female-casual', skin: p.skin, guest: true }); } }
  }
  const used = new Set(inRoom.filter(x => x.p?.body).map(x => x.p.body)), got = {};
  for (const x of [...inRoom.filter(x => x.p?.body), ...inRoom.filter(x => !x.p?.body)]) {
    bodies++; const key = personFor(x.model, x.p?.name || x.who, x.skin, x.p?.body, x.p?.body ? null : used); used.add(key);
    const g = x.p ? (x.p.voice?.gender || x.p.gender) : null, bs = /^female/.test(x.model) ? 'f' : 'm';
    if (g && g !== bs) note('voice-gender', `${c.id}:${x.who} ${x.p?.name}: written ${g}, 3D body ${x.model}`);
    (got[key] ||= []).push(`${x.who} (${x.p?.name || '?'})`);
  }
  // 2. the same person twice in one room: one body or one portrait for two people
  for (const [k, v] of Object.entries(got)) if (v.length > 1) note('same-person', `${c.id}: body ${k} used by ${v.join(' and ')}`);
  const faces = {}; for (const [k, p] of Object.entries(all)) (faces[faceKey(p)] ||= []).push(k);
  for (const [k, v] of Object.entries(faces)) if (v.length > 1) note('same-person', `${c.id}: portrait ${k} used by ${v.join(' and ')}`);
  const fn = {}; for (const [k, p] of Object.entries(all)) (fn[first(p.name)] ||= []).push(k);
  for (const [k, v] of Object.entries(fn)) if (v.length > 1) note('same-person', `${c.id}: first name ${k} shared by ${v.join(' and ')}`);
  // nobody talks to themselves: a line never addresses its own speaker by name, and a talk has two different people
  for (const e of c.episodes) e.segments.forEach((sg, si) => { if (sg.t !== 'talk') return; lines += sg.lines.length;
    const names = new Set(sg.lines.map(l => first(all[l.who]?.name))); if (names.size < 2 && sg.lines.length > 1) note('same-person', `${c.id}/${e.id}/${si}: only ${[...names]} speaks`);
    sg.lines.forEach((l, li) => { const me = first(all[l.who]?.name); if (me && new RegExp(`\\b${me}\\b\\s*[,?!.]`).test(l.text) && !new RegExp(`\\b(I'm|I am|this is|it's)\\s+${me}\\b`, 'i').test(l.text)) note('same-person', `${c.id}/${e.id}/${si}/${li}: ${me} says their own name: "${l.text.slice(0, 70)}"`); }); });
}
// 3. the opening meeting: short enough to want to watch
const intro = D.intro.episode.segments.find(x => x.t === 'talk'), words = intro.lines.reduce((t, l) => t + l.text.split(/\s+/).length, 0);
const introLines = L.filter(l => intro.lines.some(x => x.text.replace(/\*/g, '') === l.text));
const secs = introLines.reduce((t, l) => { const f = `/home/user/tts/out/audio/${l.key}.mp3`; return t + (existsSync(f) ? statSync(f).size / 5000 : 0); }, 0);  // 40 kbps mp3 = 5 kB a second
const names = intro.lines.filter(l => /\b(Pieter|Liezl|Naledi|Ravi|Themba)\b/.test(l.text)).length;
if (intro.lines.length > 8) note('intro-length', `${intro.lines.length} lines (max 8)`);
if (words > 160) note('intro-length', `${words} words (max 160)`);
if (secs > 70) note('intro-length', `${secs.toFixed(0)} s of speech (max 70)`);
if (names > intro.lines.length / 3) note('intro-length', `${names} of ${intro.lines.length} lines call someone by name (max a third)`);
// every line has a studio recording, so no phone voice (which can be the wrong gender) ever fills in
const missing = L.filter(l => !(existsSync(`/home/user/tts/out/audio/${l.key}.mp3`) && statSync(`/home/user/tts/out/audio/${l.key}.mp3`).size > 500));
for (const l of missing.slice(0, 20)) note('voice-gender', `no recording: ${l.voice} "${l.text.slice(0, 60)}"`);
// lines heard in a full play-through that had no recording (made up at run time)
let heard = 0, live = [];
for (const f of process.argv.slice(3)) { if (!existsSync(f)) continue; for (const x of JSON.parse(readFileSync(f, 'utf8'))) { heard++; if (!x.clip) live.push(x); } }
const uniq = [...new Map(live.map(x => [x.id + '|' + x.text, x])).values()];
for (const x of uniq.slice(0, 30)) note('voice-gender', `said with the phone voice (no recording): ${x.id} "${x.text.slice(0, 70)}"`);
console.log(JSON.stringify({ people, bodies, talkLines: lines, introLines: intro.lines.length, introWords: words, introSecs: +secs.toFixed(1), introNames: names, recorded: L.length - missing.length, of: L.length, heardInPlay: heard, heardNoRecording: uniq.length, failures: fail.length }));
if (fail.length) { console.log(fail.join('\n')); process.exit(1); }
