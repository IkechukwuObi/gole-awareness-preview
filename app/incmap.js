// The incident map on the home page: an accurate map of South Africa with one marker per course incident.
// Desktop: every incident gets a callout label in the margins, joined to its marker by a leader line.
// Phone: markers only, spread apart where they crowd (Gauteng), and a tap shows the incident in the panel beside it.
import { ZA, project } from './zamap.js';

const SEV = { 1: '#ff4a5c', 2: '#ff8a4a', 3: '#f5b942', 4: '#03d9cc' };
const SEVWORD = { 1: 'critical', 2: 'high', 3: 'medium', 4: 'low' };
const X = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PAD = 290; // room for callouts either side on wide screens

// Push markers apart so none overlap, keeping each as near its true place as possible.
function spread(pts, min) {
  const p = pts.map(o => ({ ...o, dx: o.x, dy: o.y }));
  for (let it = 0; it < 120; it++) {
    let moved = false;
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const a = p[i], b = p[j]; let vx = b.dx - a.dx, vy = b.dy - a.dy, d = Math.hypot(vx, vy);
      if (d >= min) continue;
      if (d < .01) { vx = Math.cos(i + j); vy = Math.sin(i + j); d = 1; }
      const push = (min - d) / 2 + .2; a.dx -= vx / d * push; a.dy -= vy / d * push; b.dx += vx / d * push; b.dy += vy / d * push; moved = true;
    }
    if (!moved) break;
  }
  return p;
}

// Lay callouts out down one side, never closer than gap, then swap label slots until no two leader lines cross.
function stack(list, top, bottom, gap, ex) {
  list.sort((a, b) => a.y - b.y);
  const ys = list.map(o => Math.min(Math.max(o.y, top), bottom));
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
  const over = ys.length ? ys[ys.length - 1] - bottom : 0;
  if (over > 0) { ys[ys.length - 1] -= over; for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - gap); }
  list.forEach((o, i) => { o.ly = Math.max(top, ys[i]); });
  const cross = (a, b) => { // segments a.(x,y)->(ex,a.ly) and b.(x,y)->(ex,b.ly)
    const d = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    const d1 = d(a.x, a.y, ex, a.ly, b.x, b.y), d2 = d(a.x, a.y, ex, a.ly, ex, b.ly), d3 = d(b.x, b.y, ex, b.ly, a.x, a.y), d4 = d(b.x, b.y, ex, b.ly, ex, a.ly);
    return d1 * d2 < 0 && d3 * d4 < 0;
  };
  for (let pass = 0; pass < 40; pass++) {
    let swapped = false;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++)
      if (cross(list[i], list[j])) { const t = list[i].ly; list[i].ly = list[j].ly; list[j].ly = t; swapped = true; }
    if (!swapped) break;
  }
}

const provinces = () => Object.entries(ZA.prov).map(([n, p]) => `<path class="im-prov" data-prov="${X(n)}" d="${p.d}"/>`).join('');
const provLabels = () => Object.entries(ZA.prov).filter(([n]) => n !== 'Gauteng').map(([n, p]) => {
  const [x, y] = p.c, nudge = { 'North West': [-20, 18], Mpumalanga: [22, 34], Limpopo: [0, -44], 'Northern Cape': [0, 60] }[n] || [0, 0];
  return `<text class="im-plabel" x="${x + nudge[0]}" y="${y + nudge[1]}">${X(n)}</text>`;
}).join('');

function marker(o, mobile) {
  const col = SEV[o.sev], r = mobile ? 20 : 11, open = !o.resolved;
  const pulse = open && o.sev === 1 ? `<circle class="im-pulse" r="${r}" fill="none" stroke="${col}"/>` : '';
  const body = o.resolved
    ? `<circle class="im-dot" r="${r}" fill="#0c2244" stroke="#5be08f" stroke-width="${mobile ? 4 : 3}"/><path d="M${-r * .45},0l${r * .3},${r * .32}l${r * .6},${-r * .62}" fill="none" stroke="#5be08f" stroke-width="${mobile ? 4 : 3}" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<circle class="im-dot" r="${r}" fill="${col}" stroke="#06122a" stroke-width="${mobile ? 4 : 3}"/>`;
  const tether = Math.hypot(o.dx - o.x, o.dy - o.y) > 6 ? `<line class="im-tether" x1="${o.x - o.dx}" y1="${o.y - o.dy}" x2="0" y2="0"/><circle class="im-true" cx="${o.x - o.dx}" cy="${o.y - o.dy}" r="4"/>` : '';
  return `<g class="im-mk ${open ? 'open' : 'done'}" data-id="${X(o.id)}" transform="translate(${o.dx} ${o.dy})" tabindex="0" role="button"
    aria-label="${X(`${o.title}, ${SEVWORD[o.sev]}${o.resolved ? ', resolved' : ''}, in ${o.city}`)}">${tether}<circle class="im-sel" r="${r + 9}" fill="none" stroke="#e9f1ff"/>${pulse}${body}<circle r="${r + 14}" fill="transparent"/></g>`;
}

function callouts(items) {
  // West of the Free State goes left, the rest right; if one side gets too full, its outermost markers move across.
  const L = [], R = [], max = Math.floor((ZA.H - 50) / 62) + 1;
  [...items].sort((a, b) => a.x - b.x).forEach(o => (o.x < 570 ? L : R).push(o));
  while (R.length > max) L.push(R.shift());
  while (L.length > max) R.unshift(L.pop());
  const gap = 62;
  stack(L, 30, ZA.H - 20, gap, -36); stack(R, 30, ZA.H - 20, gap, ZA.W + 36);
  const one = (o, side) => {
    const lx = side === 'L' ? -PAD + 8 : ZA.W + PAD - 8, ex = side === 'L' ? -36 : ZA.W + 36, anchor = side === 'L' ? 'start' : 'end';
    const tx = side === 'L' ? lx + 16 : lx - 16, col = SEV[o.sev];
    const sub = `${o.city}, ${o.resolved ? 'resolved' : SEVWORD[o.sev]}${o.late ? ', overdue' : ''}`;
    return `<g class="im-co ${o.resolved ? 'done' : 'open'}" data-id="${X(o.id)}">
      <path class="im-lead" d="M${o.x},${o.y} L${ex},${o.ly} L${side === 'L' ? lx + 250 : lx - 250},${o.ly}"/>
      <rect class="im-cohit" x="${side === 'L' ? lx : lx - 262}" y="${o.ly - 32}" width="262" height="54" rx="8"/>
      <rect x="${side === 'L' ? lx : lx - 6}" y="${o.ly - 24}" width="6" height="40" rx="3" fill="${o.resolved ? '#5be08f' : col}"/>
      <text class="im-cot" x="${tx}" y="${o.ly - 4}" text-anchor="${anchor}">${X(o.short)}</text>
      <text class="im-cos" x="${tx}" y="${o.ly + 16}" text-anchor="${anchor}">${X(sub)}</text></g>`;
  };
  return L.map(o => one(o, 'L')).join('') + R.map(o => one(o, 'R')).join('');
}

// items: [{ id, title, short, lonlat:[lon,lat], city, sev, resolved, late }]
export function renderIncidentMap(el, items, { onSelect, onHover } = {}) {
  const mq = matchMedia('(max-width: 900px)');
  const pts = items.map(o => { const [x, y] = project(o.lonlat); return { ...o, x, y }; });
  let selected = null;
  const draw = () => {
    const mobile = mq.matches, sp = spread(pts, mobile ? 46 : 27);
    const vb = mobile ? `-10 -10 ${ZA.W + 20} ${ZA.H + 20}` : `${-PAD} -10 ${ZA.W + PAD * 2} ${ZA.H + 20}`;
    el.innerHTML = `<svg class="im ${mobile ? 'im-mobile' : 'im-wide'}" viewBox="${vb}" role="group" aria-label="Map of South Africa with ${items.length} incidents">
      <defs><filter id="imGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter></defs>
      <text class="im-ocean" x="${ZA.W - 40}" y="${ZA.H - 40}" text-anchor="end">Indian Ocean</text>
      <path class="im-coastglow" d="${ZA.sa}" filter="url(#imGlow)"/>
      <path class="im-land" d="${ZA.sa}${ZA.lesotho}" fill-rule="evenodd"/>
      <g class="im-provs">${provinces()}</g>
      <path class="im-dist" d="${ZA.districts}"/>
      <path class="im-coast" d="${ZA.sa}"/><path class="im-les" d="${ZA.lesotho}"/>
      ${provLabels()}
      ${mobile ? '' : `<g class="im-cos-g">${callouts(sp.map(o => ({ ...o, x: o.dx, y: o.dy })))}</g>`}
      <g class="im-mks">${sp.slice().sort((a, b) => b.sev - a.sev || b.resolved - a.resolved).map(o => marker(o, mobile)).join('')}</g></svg>`;
    wire();
    if (selected) mark(selected);
  };
  const mark = id => {
    el.querySelectorAll('[data-id]').forEach(n => n.classList.toggle('sel', n.dataset.id === id));
    const prov = items.find(o => o.id === id)?.province;
    el.querySelectorAll('.im-prov').forEach(n => n.classList.toggle('hot', n.dataset.prov === prov));
  };
  const hover = id => { el.querySelectorAll('[data-id]').forEach(n => n.classList.toggle('hov', !!id && n.dataset.id === id)); onHover?.(id); };
  function wire() {
    el.querySelectorAll('.im-mk, .im-co').forEach(n => {
      const id = n.dataset.id;
      n.addEventListener('mouseenter', () => hover(id)); n.addEventListener('mouseleave', () => hover(null));
      n.addEventListener('focus', () => hover(id)); n.addEventListener('blur', () => hover(null));
      n.addEventListener('click', () => select(id, true));
      n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id, true); } });
    });
  }
  function select(id, user) { selected = id; mark(id); onSelect?.(id, user); }
  mq.addEventListener('change', draw);
  draw();
  return { select: id => select(id, false), hover, dispose: () => mq.removeEventListener('change', draw) };
}
