// Admin console: overview, tracking, assignments, people, notifications, settings, audit.
import { api } from './api.js';
import { esc, toast, fmtDate, ICONS, ST_ICON } from './ui.js';

const TABS = [['overview', 'Overview'], ['tracking', 'Tracking'], ['assignments', 'Assignments'], ['users', 'People'], ['notifications', 'Reminders sent'], ['auditpack', 'Audit pack'], ['settings', 'Settings'], ['audit', 'Audit log']];
let AUD = null; const audiences = async () => (AUD ||= (await api.config()).audiences || { all: 'Everyone' });
const trackName = k => (k === 'all' ? 'General staff' : AUD?.[k] || k);
const fmtDay = d => (d ? new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const mins = s => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round(s % 3600 / 60)}m` : `${Math.round(s / 60)}m`);
const STATUS = { done: 'Done', in_progress: 'Started', not_started: 'Not started', overdue: 'Overdue', exempt: 'Exempt' };
const code = t => t.split(/[\s,]+/).filter(w => w.length > 2 && !['and', 'the'].includes(w.toLowerCase())).slice(0, 2).map(w => w[0].toUpperCase()).join('');
// Short column codes, made unique across the courses shown (two courses can share initials, e.g. Phone... and Physical security).
const codesFor = list => {
  const words = t => t.split(/[\s,:]+/).filter(w => w.length > 2 && !['and', 'the'].includes(w.toLowerCase()));
  const out = new Map(), seen = new Set();
  for (const c of list) {
    const w = words(c.title); let k = code(c.title);
    if (seen.has(k)) { const alt = [w[0] && w[0].slice(0, 2), w[1] && w[1][0]].filter(Boolean).join('').toUpperCase(); k = seen.has(alt) ? k + (w[2] ? w[2][0].toUpperCase() : String(seen.size)) : alt; }
    seen.add(k); out.set(c.id, k);
  }
  return out;
};
const DEMO = Boolean(window.SHIELD_DEMO);
async function exportCsv() {
  const d = await api.admin.exportRows(), q = csvCell;
  const head = ['Name', 'Email', 'Department', 'Assigned', 'Done', 'Overdue', 'Minutes', 'Integrity flags', ...d.courses.map(c => c.title)];
  const lines = d.rows.map(r => [r.name, r.email, r.department, r.assigned, r.done, r.overdue, Math.round(r.timeSec / 60), r.integrityFlags, ...d.courses.map(c => { const x = r.cells[c.id]; return x ? `${STATUS[x.status]} ${x.passed}/${x.of}` : ''; })].map(q).join(','));
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `gole-awareness-training-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('CSV downloaded');
}
const pill = (s, label) => `<span class="st ${s}">${ST_ICON[s] || ''}${label ?? STATUS[s]}</span>`;

export async function renderAdmin(el, tab = 'overview', me) {
  el.innerHTML = `<div class="admin">
    <h1>Training administration</h1>
    <p class="muted">Mandatory training status, reminders and people. Every change here is written to the audit log.</p>
    <div class="toolbar" role="tablist">
      ${TABS.map(([k, l]) => `<a class="btn small ${tab === k ? 'primary' : 'ghost'}" href="#admin/${k}" role="tab" aria-selected="${tab === k}">${l}</a>`).join('')}
      <span style="flex:1"></span>${DEMO ? `<button class="btn small" id="aCsv">${ICONS.download} Export CSV</button>` : `<a class="btn small" href="/api/admin/export.csv">${ICONS.download} Export CSV</a>`}
    </div>${DEMO ? '<p class="demo-banner">Demo organisation: 28 sample staff at a fictional South African company, generated in this browser. Accounts made on the sign in page join it, so you can assign them training and watch their progress here. <button class="linkbtn" id="aReset">Reset the sample data</button></p>' : ''}<div id="adminBody"><p class="muted">Loading…</p></div></div>`;
  const body = el.querySelector('#adminBody');
  el.querySelector('#aCsv')?.addEventListener('click', () => exportCsv().catch(e => toast(e.message)));
  el.querySelector('#aReset')?.addEventListener('click', async ev => {
    const b = ev.currentTarget; // two clicks, because pop up dialogs can be blocked where the demo is embedded
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Click again to reset. Changes made here are cleared; learner accounts stay.'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Reset the sample data'; }, 6000); return; }
    try { await api.admin.resetDemo(); toast('Sample data reset'); await renderAdmin(el, tab, me); } catch (e) { toast(e.message); }
  });
  const views = { overview, tracking, assignments, users, notifications, auditpack, settings, audit };
  try { await (views[tab] || overview)(body, me); } catch (e) { body.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}

// ---------- overview ----------
async function overview(body) {
  const d = await api.admin.overview();
  body.innerHTML = `<div class="kpis">
      <div class="kpi panel"><span class="label">Compliance</span><b>${d.compliance ?? '–'}${d.compliance != null ? '%' : ''}</b><span>of ${d.assigned} assigned courses complete</span></div>
      <div class="kpi panel" style="${d.overdue ? 'border-color:rgba(255,74,92,.5)' : ''}"><b>${d.overdue}</b><span>Overdue courses across ${d.overduePeople} ${d.overduePeople === 1 ? 'person' : 'people'}</span></div>
      <div class="kpi panel"><b>${d.flaggedAttempts}</b><span>Attempts flagged as rushed or distracted (30 days)</span></div>
      <div class="kpi panel"><b>${d.users}</b><span>Active people · ${d.fullyTrained} completed the full suite</span></div>
    </div>
    ${d.assigned ? '' : '<p class="panel box">Nothing is mandatory yet. <a href="#admin/assignments">Create an assignment</a> to set due dates and start reminders.</p>'}
    <div class="grid2" style="margin-top:14px">
      <section class="box panel"><h2>Completion by course</h2><div class="bars">
        ${d.perCourse.map(c => `<div class="bar" style="--acc:${esc(c.accent)}"><span title="${esc(c.title)}">${esc(c.title)}</span><div><i style="width:${c.rate}%"></i></div><span>${c.rate}%</span></div>`).join('')}
      </div></section>
      <div style="display:grid;gap:14px;align-content:start">
        <section class="box panel"><h2>Departments, lowest first</h2>${d.perDepartment.length ? `<div class="table-wrap"><table><thead><tr><th>Department</th><th class="num">People</th><th class="num">Completion</th></tr></thead><tbody>
          ${d.perDepartment.map(x => `<tr><td><a href="#admin/tracking" data-dept="${esc(x.department)}">${esc(x.department)}</a></td><td class="num">${x.users}</td><td class="num">${x.completion}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No people yet.</p>'}</section>
        <section class="box panel"><h2>Weak spots</h2><p class="dim" style="margin-top:-6px;font-size:13px">Simulations where people most often chose the unsafe response (last 180 days, 3 or more attempts).</p>
          ${d.weakSpots.length ? `<div class="table-wrap"><table><thead><tr><th>Episode</th><th class="num">Attempts</th><th class="num">Unsafe</th></tr></thead><tbody>
          ${d.weakSpots.map(w => `<tr><td>${esc(w.episode)}<div class="dim" style="font-size:12px">${esc(w.course)}</div></td><td class="num">${w.attempts}</td><td class="num">${w.wrongRate}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Not enough attempts yet.</p>'}</section>
      </div></div>`;
  body.querySelectorAll('[data-dept]').forEach(a => a.onclick = () => { sessionStorage.setItem('gs-dept', a.dataset.dept); });
  // Demo build: the product analytics kept in this browser (localStorage "gs-events"). Anonymous, never sent anywhere.
  // On Gole's cloud the same numbers would come from the server for the whole organisation, so this stays demo only.
  if (DEMO) {
    try {
      const [{ renderEngagement }, { h }] = await Promise.all([import('./analytics.js'), import('./dom.js')]);
      const box = h('div', { class: 'pr-eng' });
      const sec = h('section', { class: 'panel box', style: 'margin-top:14px', 'aria-labelledby': 'aEngT' },
        h('h2', { id: 'aEngT' }, 'Engagement on this device'),
        h('p', { class: 'dim', style: 'margin-top:-6px;font-size:13px' }, 'Local, anonymous product analytics from this browser: episodes started and finished, scores, where people left part way, voices and the welcome tour. No names or emails, and nothing leaves this browser.'),
        box);
      renderEngagement(box, h);
      if (body.isConnected) body.append(sec);
    } catch (e) { console.warn('engagement panel unavailable:', e.message); }
  }
}

// ---------- tracking matrix ----------
async function tracking(body) {
  let dept = ''; try { dept = sessionStorage.getItem('gs-dept') || ''; sessionStorage.removeItem('gs-dept'); } catch { /* ignore */ }
  const d = await api.admin.tracking(dept);
  const used = d.courses.filter(c => d.rows.some(r => r.cells[c.id]));
  const cc = codesFor(used);
  body.innerHTML = `<div class="toolbar">
      <select id="tDept" aria-label="Department" style="min-height:42px;border-radius:999px;padding:0 14px;border:1px solid var(--line-2);background:var(--navy-2)"><option value="">All departments</option>${d.departments.map(x => `<option ${x === dept ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
      <input type="search" id="tq" placeholder="Search people" aria-label="Search people">
      <label class="check" style="margin:0"><input type="checkbox" id="tLate"> Only people with overdue courses</label>
      <span style="flex:1"></span><button class="btn small" id="tRun">Send due reminders now</button></div>
    <div class="legend" style="margin-bottom:10px">${Object.keys(STATUS).map(k => pill(k)).join('')}<span class="st in_progress">${ST_ICON.in_progress}1/3<span class="flag">${ST_ICON.flag}</span></span> flag = last attempt was rushed</div>
    <div class="codes">${used.map(c => `<span><b>${esc(cc.get(c.id))}</b>${esc(c.title)}</span>`).join('')}</div>
    ${used.length ? `<div class="box panel table-wrap"><table class="matrix"><thead><tr><th>Person</th>${used.map(c => `<th class="c" title="${esc(c.title)}" style="--acc:${esc(c.accent)}"><span>${esc(cc.get(c.id))}</span></th>`).join('')}<th class="num">Done</th><th class="num">Time</th><th class="num">Flags</th><th></th></tr></thead><tbody id="tRows"></tbody></table></div>`
      : '<p class="panel box">No assignments yet, so there is nothing to track. <a href="#admin/assignments">Create one</a>.</p>'}
    <dialog class="wide" id="pDetail"></dialog>`;
  const draw = () => {
    const f = body.querySelector('#tq').value.toLowerCase(), late = body.querySelector('#tLate').checked;
    const rows = d.rows.filter(r => r.assigned && (!f || `${r.name} ${r.email}`.toLowerCase().includes(f)) && (!late || r.overdue));
    const tb = body.querySelector('#tRows'); if (!tb) return;
    tb.innerHTML = rows.map(r => `<tr data-id="${esc(r.id)}"><td><button class="linkish open">${esc(r.name || r.email)}</button><div class="dim" style="font-size:12px">${esc(r.department)}</div></td>
      ${used.map(c => { const x = r.cells[c.id]; if (!x) return '<td class="cell dim">·</td>';
        const label = x.status === 'done' ? 'Done' : x.status === 'exempt' ? 'Exempt' : `${x.passed}/${x.of}`;
        return `<td class="cell"><span class="st ${x.status}" title="${esc(c.title)}: ${STATUS[x.status]}${x.due ? `, due ${fmtDay(x.due)}` : ''}${x.time ? `, ${mins(x.time)}` : ''}${x.rushed ? ', last attempt rushed' : ''}">${ST_ICON[x.status] || ''}${label}${x.rushed ? `<span class="flag">${ST_ICON.flag}</span>` : ''}</span></td>`; }).join('')}
      <td class="num">${r.done}/${r.assigned}${r.overdue ? `<div class="flagtxt" style="color:#ff9aa6">${r.overdue} overdue</div>` : ''}</td><td class="num">${mins(r.timeSec)}</td>
      <td class="num">${r.integrityFlags ? `<span class="flagtxt">${r.integrityFlags}</span>` : '0'}</td>
      <td><button class="btn small ghost remind" ${r.done === r.assigned ? 'disabled' : ''}>Remind</button></td></tr>`).join('') || `<tr><td colspan="${used.length + 5}" class="muted">Nobody matches.</td></tr>`;
  };
  if (used.length) draw();
  body.querySelector('#tq').oninput = draw; body.querySelector('#tLate').onchange = draw;
  body.querySelector('#tDept').onchange = async e => { try { sessionStorage.setItem('gs-dept', e.target.value); } catch { /* ignore */ } try { await tracking(body); } catch (x) { toast(x.message); } };
  body.querySelector('#tRun').onclick = async () => { try { const r = await api.admin.runEngine(); toast(`Engine ran: ${r.reminders?.sent ?? 0} reminder${r.reminders?.sent === 1 ? '' : 's'} sent, ${r.completed} completions recorded`); } catch (e) { toast(e.message); } };
  body.querySelector('#tRows')?.addEventListener('click', async e => {
    const id = e.target.closest('tr')?.dataset.id; if (!id) return;
    if (e.target.matches('.remind')) { try { const r = await api.admin.remind(id); toast(r.sent ? `Reminder ${r.status === 'logged' ? 'logged (email not configured)' : 'sent'}` : r.reason); } catch (x) { toast(x.message); } }
    if (e.target.matches('.open')) personDetail(body.querySelector('#pDetail'), id, () => tracking(body).catch(x => toast(x.message))).catch(x => { const dl = body.querySelector('#pDetail'); dl.innerHTML = `<p class="err">${esc(x.message)}</p><button class="btn" type="button">Close</button>`; dl.querySelector('button').onclick = () => dl.close(); });
  });
}

async function personDetail(dlg, id, onChange) {
  dlg.innerHTML = '<p class="muted">Loading…</p>'; dlg.showModal();
  const d = await api.admin.detail(id);
  const u = d.user;
  dlg.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;align-items:start"><div><h2 style="margin:0">${esc(u.name || u.email)}</h2>
      <p class="muted" style="margin:4px 0 0">${esc(u.email)} · ${esc(u.department)}${u.job_title ? ` · ${esc(u.job_title)}` : ''}${u.manager_email ? ` · manager ${esc(u.manager_email)}` : ''} · last sign in ${esc(fmtDate(u.last_login_at))}</p></div>
      <button class="icon-btn" id="dClose" aria-label="Close">${ICONS.close}</button></div>
    <h3 style="margin:18px 0 8px;font-size:15px">Assigned courses</h3>
    <div class="table-wrap"><table><thead><tr><th>Course</th><th>Assignment</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${d.assignments.map(a => { const late = !a.completed_at && !a.exempt && new Date(a.due_at) < new Date();
        return `<tr data-ua="${esc(a.id)}"><td>${esc(a.course || a.course_id)}${a.cycle > 1 ? ` <span class="chip">Refresher ${a.cycle}</span>` : ''}</td><td>${esc(a.name)}</td>
        <td><input type="date" class="due" value="${new Date(a.due_at).toISOString().slice(0, 10)}" aria-label="Due date" style="min-height:34px;border-radius:8px;border:1px solid var(--line-2);background:var(--navy-2);padding:2px 8px"></td>
        <td>${a.completed_at ? `<span class="st done">Done ${fmtDay(a.completed_at)}</span>` : a.exempt ? '<span class="st exempt">Exempt</span>' : late ? '<span class="st overdue">Overdue</span>' : '<span class="st not_started">Open</span>'}</td>
        <td>${a.completed_at ? '' : `<button class="btn small ghost ex">${a.exempt ? 'Remove exemption' : 'Exempt'}</button>`}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Nothing assigned.</td></tr>'}
    </tbody></table></div>
    <h3 style="margin:18px 0 8px;font-size:15px">Attempts</h3>
    <div class="table-wrap"><table><thead><tr><th>When</th><th>Episode</th><th class="num">Score</th><th class="num">Time</th><th>Result</th></tr></thead><tbody>
      ${d.attempts.map(a => `<tr><td style="white-space:nowrap;font-size:13px">${esc(fmtDate(a.created_at))}</td><td>${esc(a.episode || a.episode_id)}<div class="dim" style="font-size:12px">${esc(a.course || a.course_id)}</div></td>
        <td class="num">${a.score}/${a.max ?? ''}</td><td class="num">${mins(a.active_sec)} <span class="dim">of ${mins(a.duration_sec)}</span></td>
        <td>${a.passed && a.counted ? '<span class="st done">Passed</span>' : a.passed && !a.counted ? '<span class="st overdue">Not counted</span>' : '<span class="st not_started">Not passed</span>'}
          ${a.integrity !== 'ok' ? `<div class="flagtxt">${esc(a.integrity === 'rushed' ? 'Rushed' : 'Distracted')}: ${esc((a.integrity_reasons || []).join('; '))}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No attempts yet.</td></tr>'}
    </tbody></table></div>
    <h3 style="margin:18px 0 8px;font-size:15px">Reminders</h3>
    <div class="table-wrap"><table><tbody>${d.notifications.map(n => `<tr><td style="font-size:13px;white-space:nowrap">${esc(fmtDate(n.created_at))}</td><td>${esc(n.subject)}</td><td>${esc(n.channel)}</td><td>${esc(n.status)}${n.error ? `<div class="flagtxt">${esc(n.error)}</div>` : ''}</td></tr>`).join('') || '<tr><td class="muted">None yet.</td></tr>'}</tbody></table></div>
    <div class="actions" style="justify-content:flex-end;margin-top:16px"><button class="btn primary" id="dRemind">Send reminder now</button></div>`;
  dlg.querySelector('#dClose').onclick = () => dlg.close();
  dlg.querySelector('#dRemind').onclick = async () => { try { const r = await api.admin.remind(id); toast(r.sent ? 'Reminder sent' : r.reason); } catch (e) { toast(e.message); } };
  dlg.querySelectorAll('tr[data-ua]').forEach(tr => {
    const ua = tr.dataset.ua, row = d.assignments.find(a => String(a.id) === ua);
    tr.querySelector('.due').onchange = async e => { try { await api.admin.updateRow(ua, { dueAt: e.target.value + 'T17:00:00+02:00' }); toast('Due date changed'); onChange?.(); } catch (x) { toast(x.message); } };
    tr.querySelector('.ex')?.addEventListener('click', async () => { try { await api.admin.updateRow(ua, { exempt: !row.exempt }); dlg.close(); toast(row.exempt ? 'Exemption removed' : 'Exempted'); onChange?.(); } catch (x) { toast(x.message); } });
  });
}

// ---------- assignments ----------
async function assignments(body) {
  const [{ assignments: list }, track] = await Promise.all([api.admin.assignments(), api.admin.tracking(), audiences()]);
  const courses = track.courses, title = new Map(courses.map(c => [c.id, c.title]));
  const target = a => ({ all: 'Everyone', department: `Department: ${a.target_value}`, user: `Person: ${a.target_value}`, new_joiners: 'New joiners from now on', track: `Role track: ${trackName(a.target_value)}` }[a.target_type]);
  body.innerHTML = `<div class="toolbar"><span class="muted" style="font-size:14px">Assignments make courses mandatory, set due dates and drive reminders.</span><span style="flex:1"></span><button class="btn small primary" id="aNew">New assignment</button></div>
    <div class="box panel table-wrap"><table><thead><tr><th>Assignment</th><th>For</th><th>Courses</th><th class="num">Due within</th><th>Repeats</th><th class="num">Complete</th><th class="num">Overdue</th><th></th></tr></thead><tbody>
      ${list.map(a => `<tr data-id="${esc(a.id)}" style="${a.active ? '' : 'opacity:.55'}"><td><b>${esc(a.name)}</b><div class="dim" style="font-size:12px">Created ${esc(fmtDay(a.created_at))}</div></td><td>${esc(target(a))}</td>
        <td style="font-size:13px">${a.course_ids.map(c => esc(title.get(c) || c)).join('<br>')}</td><td class="num">${a.due_days} days</td><td>${a.recurring_months ? `Every ${a.recurring_months} months` : 'Once'}</td>
        <td class="num">${a.rows ? Math.round(a.done / a.rows * 100) : 0}%<div class="dim" style="font-size:12px">${a.done}/${a.rows}</div></td><td class="num">${a.overdue ? `<span style="color:#ff9aa6">${a.overdue}</span>` : 0}</td>
        <td><button class="btn small ghost tog">${a.active ? 'Pause' : 'Resume'}</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted">No assignments yet. Most organisations start with one annual assignment of the core courses for everyone.</td></tr>'}
    </tbody></table></div>
    <dialog id="aDlg"><form id="aForm"><h2>New assignment</h2>
      <div class="field"><label for="aName">Name</label><input id="aName" required placeholder="2027 annual security awareness"></div>
      <div class="field"><label>Courses</label></div>
      <div class="courses-pick">${courses.map(c => `<label><input type="checkbox" value="${esc(c.id)}"> ${esc(c.title)}</label>`).join('')}</div>
      <div class="field"><label for="aFor">Who must do it</label><select id="aFor"><option value="all">Everyone</option><option value="department">One department</option><option value="user">One person</option><option value="new_joiners">New joiners from now on</option><option value="track">A role track (finance, sales, engineers…)</option></select></div>
      <div class="field" id="aTrackWrap" hidden><label for="aTrack">Role track</label><select id="aTrack">${Object.keys(AUD).filter(k => k !== 'all').map(k => `<option value="${k}">${esc(AUD[k])}</option>`).join('')}</select></div>
      <div class="field" id="aValWrap" hidden><label for="aVal">Department or email</label><input id="aVal" list="aDepts"><datalist id="aDepts">${track.departments.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="field"><label for="aDue">Due within (days of being assigned)</label><input id="aDue" type="number" min="1" max="365" value="30"></div>
      <div class="field"><label for="aRec">Repeat as a refresher</label><select id="aRec"><option value="">No</option><option value="12">Every 12 months</option><option value="6">Every 6 months</option><option value="3">Every 3 months</option></select></div>
      <div class="err" id="aErr"></div>
      <div class="actions" style="justify-content:flex-end"><button type="button" class="btn ghost" id="aCancel">Cancel</button><button class="btn primary">Create and assign</button></div></form></dialog>`;
  const dlg = body.querySelector('#aDlg');
  body.querySelector('#aNew').onclick = () => dlg.showModal();
  body.querySelector('#aCancel').onclick = () => dlg.close();
  body.querySelector('#aFor').onchange = e => { body.querySelector('#aValWrap').hidden = !['department', 'user'].includes(e.target.value); body.querySelector('#aTrackWrap').hidden = e.target.value !== 'track';
    // picking a track pre-ticks the courses built for it
    if (e.target.value === 'track') body.querySelector('#aTrack').dispatchEvent(new Event('change')); };
  body.querySelector('#aTrack').onchange = e => body.querySelectorAll('.courses-pick input').forEach(cb => { const c = courses.find(x => x.id === cb.value); cb.checked = !!c?.audiences?.includes(e.target.value); });
  body.querySelector('#aForm').onsubmit = async e => {
    e.preventDefault();
    const v = id => body.querySelector(id).value.trim();
    try {
      const r = await api.admin.createAssignment({ name: v('#aName'), courseIds: [...body.querySelectorAll('.courses-pick input:checked')].map(i => i.value),
        targetType: v('#aFor'), targetValue: v('#aFor') === 'track' ? v('#aTrack') : v('#aVal'), dueDays: v('#aDue'), recurringMonths: v('#aRec') || null });
      dlg.close(); toast(`Assigned: ${r.created} course assignments created. Reminders start automatically.`); await assignments(body);
    } catch (x) { body.querySelector('#aErr').textContent = x.message; }
  };
  body.querySelectorAll('.tog').forEach(b => b.onclick = async () => {
    const id = b.closest('tr').dataset.id, a = list.find(x => x.id === id);
    try { await api.admin.toggleAssignment(id, !a.active); await assignments(body); } catch (x) { toast(x.message); }
  });
}

// ---------- people ----------
async function users(body, me) {
  const [{ users: list, totalEpisodes }] = await Promise.all([api.admin.users(), audiences()]);
  body.innerHTML = `<div class="toolbar"><input type="search" id="uq" placeholder="Search name, email or department" aria-label="Search people">
      <span style="flex:1"></span><button class="btn small" id="uImp">Import CSV</button><button class="btn small primary" id="uAdd">Add person</button></div>
    <div class="box panel table-wrap"><table><thead><tr><th>Person</th><th>Department</th><th>Learning track</th><th>Manager</th><th>Role</th><th class="num">Progress</th><th style="white-space:nowrap">Last sign in</th><th></th></tr></thead><tbody id="uRows"></tbody></table></div>
    <dialog id="uDlg"><form id="uForm"><h2>Add a person</h2>
      <div class="field"><label for="fEmail">Work email</label><input id="fEmail" type="email" required autocomplete="off"></div>
      <div class="field"><label for="fName">Full name</label><input id="fName" required></div>
      <div class="field"><label for="fDept">Department</label><input id="fDept" placeholder="Finance"></div>
      <div class="field"><label for="fMgr">Manager's email (receives overdue escalations)</label><input id="fMgr" type="email"></div>
      <div class="field"><label for="fRole">Role</label><select id="fRole"><option value="learner">Learner</option><option value="admin">Administrator</option></select></div>
      <div class="err" id="fErr"></div>
      <div class="actions" style="justify-content:flex-end"><button type="button" class="btn ghost" id="fCancel">Cancel</button><button class="btn primary">Add person</button></div></form></dialog>
    <dialog id="iDlg"><h2>Import people</h2><p class="muted" style="font-size:14px">Paste CSV with a header row. Columns: <code>email,name,department,manager_email,job_title,role,track</code>. Track is optional (exec, manager, finance, engineer, sales, presales, marketing, hr, frontline); without it the track is worked out from the job title. Existing people are updated, nobody is deleted. Matching assignments apply straight away.</p>
      <input type="file" id="iFile" accept=".csv,text/csv" style="margin-bottom:10px">
      <textarea id="iCsv" placeholder="email,name,department,manager_email&#10;thandi@gole.africa,Thandi Mokoena,Finance,lerato@gole.africa"></textarea>
      <div class="err" id="iErr"></div>
      <div class="actions" style="justify-content:flex-end"><button class="btn ghost" id="iCancel">Cancel</button><button class="btn primary" id="iGo">Import</button></div></dialog>
    <dialog id="pDlg"><h2>Temporary password</h2><p class="muted">Share this securely, for example in person or by phone. It is shown once. They will be asked to change it at first sign in.</p>
      <div class="secret" id="pSecret"></div><div class="actions" style="justify-content:flex-end"><button class="btn" id="pCopy">Copy</button><button class="btn primary" id="pClose">Done</button></div></dialog>`;
  const rows = body.querySelector('#uRows');
  const inp = 'min-height:36px;padding:4px 10px;border-radius:8px;border:1px solid var(--line-2);background:var(--navy-2)';
  const draw = (filter = '') => {
    const f = filter.toLowerCase();
    rows.innerHTML = list.filter(u => !f || `${u.name} ${u.email} ${u.department}`.toLowerCase().includes(f)).map(u => `<tr data-id="${esc(u.id)}">
      <td><b>${esc(u.name || u.email)}</b>${u.active ? '' : ' <span class="chip">Inactive</span>'}${u.sso ? ' <span class="chip acc">Microsoft</span>' : ''}<div class="dim" style="font-size:13px">${esc(u.email)}</div></td>
      <td><input class="dept" value="${esc(u.department)}" aria-label="Department for ${esc(u.email)}" style="${inp};width:110px"></td>
      <td><select class="trk" aria-label="Learning track for ${esc(u.email)}" style="${inp};width:140px">${Object.keys(AUD).map(k => `<option value="${k}" ${k === u.track ? 'selected' : ''}>${esc(trackName(k))}${k === u.track && !u.track_set ? ' (auto)' : ''}</option>`).join('')}</select></td>
      <td><input class="mgr" type="email" value="${esc(u.manager_email || '')}" placeholder="manager@" aria-label="Manager for ${esc(u.email)}" style="${inp};width:150px"></td>
      <td><select class="role" aria-label="Role for ${esc(u.email)}" ${u.id === me.id ? 'disabled' : ''}><option value="learner" ${u.role === 'learner' ? 'selected' : ''}>Learner</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option></select></td>
      <td class="num">${Math.round(u.passed / totalEpisodes * 100)}%<div class="dim" style="font-size:12px">${u.passed}/${totalEpisodes}</div></td>
      <td style="font-size:13px;white-space:nowrap">${esc(fmtDate(u.last_login_at))}</td>
      <td style="white-space:nowrap">${u.sso ? '' : '<button class="btn small ghost reset">Reset password</button>'} ${u.id === me.id ? '' : `<button class="btn small ${u.active ? 'danger-quiet' : ''} toggle">${u.active ? 'Deactivate' : 'Reactivate'}</button>`}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Nobody matches.</td></tr>';
  };
  draw();
  body.querySelector('#uq').oninput = e => draw(e.target.value);
  const secret = pw => { body.querySelector('#pSecret').textContent = pw; body.querySelector('#pDlg').showModal(); };
  body.querySelector('#pClose').onclick = () => body.querySelector('#pDlg').close();
  body.querySelector('#pCopy').onclick = () => navigator.clipboard?.writeText(body.querySelector('#pSecret').textContent).then(() => toast('Copied'), () => toast('Select the text to copy it'));
  const patch = async (id, p, msg) => { try { await api.admin.updateUser(id, p); Object.assign(list.find(u => u.id === id), p); toast(msg); } catch (e) { toast(e.message); } draw(body.querySelector('#uq').value); };
  rows.addEventListener('change', e => {
    const id = e.target.closest('tr')?.dataset.id; if (!id) return;
    if (e.target.matches('.role')) patch(id, { role: e.target.value }, 'Role updated');
    if (e.target.matches('.dept')) patch(id, { department: e.target.value.trim() || 'Unassigned' }, 'Department updated');
    if (e.target.matches('.mgr')) patch(id, { manager_email: e.target.value.trim() }, 'Manager updated');
    if (e.target.matches('.trk')) patch(id, { track: e.target.value, track_set: e.target.value }, 'Learning track updated');
  });
  rows.addEventListener('click', async e => {
    const id = e.target.closest('tr')?.dataset.id; if (!id) return;
    const u = list.find(x => x.id === id);
    if (e.target.matches('.toggle')) patch(id, { active: !u.active }, u.active ? 'Deactivated and signed out' : 'Reactivated');
    if (e.target.matches('.reset')) { try { secret((await api.admin.resetPassword(id)).tempPassword); } catch (err) { toast(err.message); } }
  });
  const dlg = body.querySelector('#uDlg');
  body.querySelector('#uAdd').onclick = () => { body.querySelector('#uForm').reset(); body.querySelector('#fErr').textContent = ''; dlg.showModal(); };
  body.querySelector('#fCancel').onclick = () => dlg.close();
  body.querySelector('#uForm').onsubmit = async e => {
    e.preventDefault();
    const v = id => body.querySelector(id).value.trim();
    try {
      const r = await api.admin.createUser({ email: v('#fEmail'), name: v('#fName'), department: v('#fDept'), role: v('#fRole'), manager_email: v('#fMgr') });
      dlg.close(); await users(body, me);
      if (r.tempPassword) secret(r.tempPassword); else toast('Added. They sign in with Microsoft.');
    } catch (err) { body.querySelector('#fErr').textContent = err.message; }
  };
  const idlg = body.querySelector('#iDlg');
  body.querySelector('#uImp').onclick = () => idlg.showModal();
  body.querySelector('#iCancel').onclick = () => idlg.close();
  body.querySelector('#iFile').onchange = async e => { const f = e.target.files[0]; if (f) { try { body.querySelector('#iCsv').value = await f.text(); } catch (x) { body.querySelector('#iErr').textContent = 'That file could not be read.'; } } };
  body.querySelector('#iGo').onclick = async () => {
    try {
      const r = await api.admin.importUsers(body.querySelector('#iCsv').value);
      idlg.close(); toast(`Imported: ${r.created} added, ${r.updated} updated${r.errors.length ? `, ${r.errors.length} rows skipped` : ''}. Imported people sign in with Microsoft, or reset their password here.`);
      await users(body, me);
    } catch (x) { body.querySelector('#iErr').textContent = x.message; }
  };
}

// ---------- notifications ----------
async function notifications(body) {
  const d = await api.admin.notifications();
  const kind = k => ({ assigned: 'New assignment', reminder: 'Reminder', due_today: 'Due today', overdue: 'Overdue', escalation: 'Manager escalation', digest: 'Teams digest', manual: 'Manual reminder' }[k] || k);
  body.innerHTML = `${d.emailEnabled ? '' : d.demo ? '<p class="panel box" style="border-color:rgba(255,176,32,.5)">In the demo build reminders are recorded here but no email is sent. On Gole’s cloud they go out by email, and a daily digest can go to Teams.</p>' : '<p class="panel box" style="border-color:rgba(255,176,32,.5)">Email is not configured, so reminders are recorded here but not delivered. Set <code>SMTP_URL</code> and <code>SMTP_FROM</code> in <code>.env</code> and restart. See the README.</p>'}
    <div class="box panel table-wrap" style="margin-top:12px"><table><thead><tr><th>When</th><th>Type</th><th>To</th><th>Subject</th><th>Status</th></tr></thead><tbody>
    ${d.notifications.map(n => `<tr><td style="white-space:nowrap;font-size:13px">${esc(fmtDate(n.created_at))}</td><td>${esc(kind(n.kind))}</td><td>${esc(n.name || n.to_address || '')}<div class="dim" style="font-size:12px">${esc(n.to_address || '')}</div></td>
      <td>${esc(n.subject)}</td><td>${n.status === 'sent' ? '<span class="st done">Sent</span>' : n.status === 'failed' ? `<span class="st overdue">Failed</span><div class="flagtxt">${esc(n.error || '')}</div>` : `<span class="st not_started">${esc(n.status === 'logged' ? 'Logged only' : n.status)}</span>`}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No reminders yet.</td></tr>'}
    </tbody></table></div>`;
}

// ---------- settings ----------
async function settings(body) {
  const { settings: s, emailEnabled, teamsEnabled, demo } = await api.admin.settings();
  const r = s.reminders;
  body.innerHTML = `<div class="grid2">
    <form class="box panel" id="sForm"><h2>Reminders and escalation</h2>
      <label class="check"><input type="checkbox" id="sOnAssign" ${r.onAssign ? 'checked' : ''}> Email people as soon as a course is assigned</label>
      <div class="field"><label for="sBefore">Remind this many days before the due date (comma separated)</label><input id="sBefore" value="${r.beforeDays.join(', ')}"></div>
      <label class="check"><input type="checkbox" id="sDue" ${r.dueDay ? 'checked' : ''}> Remind on the due date</label>
      <div class="field"><label for="sEvery">When overdue, remind every N days</label><input id="sEvery" type="number" min="1" max="30" value="${r.overdueEveryDays}"></div>
      <div class="field"><label for="sEsc">Escalate to the manager after this many days overdue (comma separated)</label><input id="sEsc" value="${r.escalateAfterDays.join(', ')}"></div>
      <h2 style="margin-top:20px">Sending hours</h2>
      <label class="check"><input type="checkbox" id="sQuiet" ${s.quietHours.enabled ? 'checked' : ''}> Only send during working hours (South African time)</label>
      <div style="display:flex;gap:10px"><div class="field" style="flex:1"><label for="sStart">From hour</label><input id="sStart" type="number" min="0" max="23" value="${s.quietHours.start}"></div>
        <div class="field" style="flex:1"><label for="sEnd">Until hour</label><input id="sEnd" type="number" min="1" max="24" value="${s.quietHours.end}"></div></div>
      <label class="check"><input type="checkbox" id="sWk" ${s.quietHours.weekdaysOnly ? 'checked' : ''}> Weekdays only</label>
      <h2 style="margin-top:20px">Integrity</h2>
      <label class="check"><input type="checkbox" id="sInt" ${s.enforceIntegrity ? 'checked' : ''}> Do not count rushed attempts towards completion</label>
      <p class="dim" style="font-size:13px;margin-top:-4px">An attempt is rushed when it is finished far faster than the content can be read, steps are skipped instantly, or a simulation is answered without being inspected. Flagged attempts always show in Tracking.</p>
      <h2 style="margin-top:20px">Teams digest</h2>
      <label class="check"><input type="checkbox" id="sDig" ${s.digest.enabled ? 'checked' : ''}> Post a daily status by department to Teams</label>
      <div class="field"><label for="sDigH">At hour</label><input id="sDigH" type="number" min="0" max="23" value="${s.digest.hour}"></div>
      <div class="err" id="sErr"></div><button class="btn primary">Save settings</button></form>
    <div style="display:grid;gap:14px;align-content:start">
      <section class="box panel"><h2>Delivery channels</h2>
        <p>Email: ${emailEnabled ? '<span class="st done">Configured</span>' : '<span class="st overdue">Not configured</span>'}</p>
        <p>Teams digest: ${teamsEnabled ? '<span class="st done">Configured</span>' : '<span class="st not_started">Not configured</span>'}</p>
        <p class="dim" style="font-size:13px">${demo ? 'The demo build sends nothing. On Gole’s cloud, email and Teams are connected during setup, and their secrets are kept out of the database.' : 'Channels are set in <code>.env</code> (<code>SMTP_URL</code>, <code>SMTP_FROM</code>, <code>TEAMS_WEBHOOK_URL</code>) so secrets never sit in the database.'}</p>
        <button class="btn small" id="sTest" ${emailEnabled ? '' : 'disabled'}>Send me a test email</button></section>
      <section class="box panel"><h2>Schedule preview</h2><p class="muted" style="font-size:14px" id="sPrev"></p></section></div></div>`;
  const nums = v => v.split(',').map(x => parseInt(x, 10)).filter(n => n > 0);
  const preview = () => {
    const b = nums(body.querySelector('#sBefore').value).sort((x, y) => y - x), e = nums(body.querySelector('#sEsc').value).sort((x, y) => x - y);
    body.querySelector('#sPrev').textContent = `For a course due in 30 days: ${body.querySelector('#sOnAssign').checked ? 'an email on assignment, ' : ''}${b.length ? `reminders ${b.map(n => `${n} day${n > 1 ? 's' : ''}`).join(', ')} before, ` : ''}${body.querySelector('#sDue').checked ? 'one on the day, ' : ''}then every ${body.querySelector('#sEvery').value} days while overdue${e.length ? `, with the manager copied at ${e.map(n => `${n}`).join(' and ')} days overdue` : ''}.`;
  };
  body.querySelector('#sForm').addEventListener('input', preview); preview();
  body.querySelector('#sForm').onsubmit = async ev => {
    ev.preventDefault();
    const g = id => body.querySelector(id);
    try {
      await api.admin.saveSettings({ reminders: { onAssign: g('#sOnAssign').checked, beforeDays: nums(g('#sBefore').value), dueDay: g('#sDue').checked, overdueEveryDays: g('#sEvery').value, escalateAfterDays: nums(g('#sEsc').value) },
        quietHours: { enabled: g('#sQuiet').checked, start: g('#sStart').value, end: g('#sEnd').value, weekdaysOnly: g('#sWk').checked }, enforceIntegrity: g('#sInt').checked, digest: { enabled: g('#sDig').checked, hour: g('#sDigH').value } });
      toast('Settings saved');
    } catch (x) { g('#sErr').textContent = x.message; }
  };
  body.querySelector('#sTest').onclick = async () => { try { await api.admin.testEmail(); toast('Test email sent to you'); } catch (x) { toast(x.message); } };
}

// ---------- audit ----------
async function audit(body) {
  const { events } = await api.admin.audit();
  const label = a => a.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  body.innerHTML = `<div class="box panel table-wrap"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Target</th><th>IP</th></tr></thead><tbody>
    ${events.map(e => `<tr><td style="white-space:nowrap;font-size:13px">${esc(fmtDate(e.at))}</td><td>${esc(e.actor || 'System')}</td><td>${esc(label(e.action))}</td><td class="mono" style="font-size:12px">${esc(e.target || '')}</td><td style="font-size:13px">${esc(e.ip || '')}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nothing logged yet.</td></tr>'}
  </tbody></table></div>`;
}

// ---------- audit pack ----------
// Evidence for auditors: per person training records mapped to the controls they support, and a risk score per
// department built from completion, overdue work, unsafe answers and integrity flags. Careful wording: these
// records support evidence for the controls; they do not by themselves make an organisation compliant.
const CONTROLS = [
  { id: 'POPIA s19', name: 'POPIA section 19: security safeguards', need: 'Take reasonable organisational measures to keep personal information secure, including making sure staff know how to handle it.', evidence: 'Assigned courses with due dates, completion per person, and the POPIA course results.' },
  { id: 'ISO 27001 A.6.3', name: 'ISO/IEC 27001:2022 Annex A 6.3: awareness, education and training', need: 'Staff receive appropriate awareness, education and training, with regular updates relevant to their job.', evidence: 'Annual recurring assignment, role tracks, completion and attempt history.' },
  { id: 'NIST AT-2', name: 'NIST SP 800-53 Rev. 5 AT-2: literacy training and awareness', need: 'Security literacy training for all users, including social engineering and insider threat.', evidence: 'Phishing, phone and SMS, social engineering and insider courses, with scores per episode.' },
  { id: 'NIST AT-3', name: 'NIST SP 800-53 Rev. 5 AT-3: role-based training', need: 'Training matched to roles and responsibilities.', evidence: 'Role tracks (finance, executives, engineers, sales and others) and the courses each role was assigned.' },
  { id: 'NIST AT-4', name: 'NIST SP 800-53 Rev. 5 AT-4: training records', need: 'Document and keep individual training records.', evidence: 'This export: one line per attempt with date, score, pass, integrity check and pre-test outcome.' }
];
const controlsFor = c => ['POPIA s19', 'ISO 27001 A.6.3', 'NIST AT-2', ...(c && !c.audiences.includes('all') ? ['NIST AT-3'] : []), 'NIST AT-4'].join('; ');
const band = r => (r >= 50 ? ['High', 'overdue'] : r >= 25 ? ['Medium', 'in_progress'] : ['Low', 'done']);

async function gatherPack() {
  const t = await api.admin.tracking('');
  const byCourse = new Map(t.courses.map(c => [c.id, c]));
  const people = [];
  for (const r of t.rows) {
    let attempts = [];
    try { attempts = (await api.admin.detail(r.id, { all: true })).attempts || []; } catch { /* keep going */ }
    people.push({ ...r, attempts });
  }
  const depts = new Map();
  for (const p of people) {
    const d = depts.get(p.department || 'Unassigned') || { department: p.department || 'Unassigned', people: 0, assigned: 0, done: 0, overdue: 0, att: 0, unsafe: 0, flags: 0, tested: 0 };
    d.people++; d.assigned += p.assigned; d.done += p.done; d.overdue += p.overdue; d.flags += p.integrityFlags || 0;
    for (const a of p.attempts) { if (a.pretest) { d.tested += a.passed ? 1 : 0; continue; } if (a.counted === false) continue; d.att++; if (!a.passed) d.unsafe++; }
    depts.set(d.department, d);
  }
  const risk = [...depts.values()].map(d => {
    const completion = d.assigned ? d.done / d.assigned * 100 : 100, overdue = d.assigned ? d.overdue / d.assigned * 100 : 0, fail = d.att ? d.unsafe / d.att * 100 : 0, flags = Math.min(100, d.flags / Math.max(1, d.people) * 50);
    const score = Math.round(.4 * (100 - completion) + .25 * overdue + .25 * fail + .1 * flags);
    return { ...d, completion: Math.round(completion), overduePct: Math.round(overdue), failPct: Math.round(fail), score };
  }).sort((a, b) => b.score - a.score);
  return { t, byCourse, people, risk, at: new Date() };
}
// CSV cell. Text typed by people (names, emails, departments) that starts with = + - @ or a tab could run as a formula
// when the export is opened in Excel, so it gets a leading apostrophe. Numbers are left as they are.
function csvCell(v) { let s = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }
const q = csvCell;
function saveCsv(rows, name) {
  const url = URL.createObjectURL(new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function recordsCsv(P) {
  const rows = [['Name', 'Email', 'Department', 'Course', 'Episode', 'Date and time (SAST)', 'Score', 'Out of', 'Passed', 'Counted', 'Integrity check', 'Type', 'Controls supported']];
  for (const p of P.people) for (const a of p.attempts.slice().reverse()) {
    rows.push([p.name, p.email, p.department, a.course || P.byCourse.get(a.course_id)?.title, a.episode || a.episode_id, new Date(a.created_at).toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' }), a.score, a.max, a.passed ? 'Yes' : 'No', a.counted === false ? 'No' : 'Yes', a.integrity || 'ok', a.pretest ? 'Pre-test' : 'Episode', controlsFor(P.byCourse.get(a.course_id))]);
  }
  saveCsv(rows, `gole-audit-records-${P.at.toISOString().slice(0, 10)}.csv`);
}
function summaryCsv(P) {
  const rows = [['Name', 'Email', 'Department', 'Course', 'Status', 'Episodes passed', 'Episodes', 'Due', 'Minutes active', 'Controls supported']];
  for (const p of P.people) for (const [cid, x] of Object.entries(p.cells)) rows.push([p.name, p.email, p.department, P.byCourse.get(cid)?.title || cid, STATUS[x.status], x.passed, x.of, fmtDay(x.due), Math.round((x.time || 0) / 60), controlsFor(P.byCourse.get(cid))]);
  saveCsv(rows, `gole-audit-completion-${P.at.toISOString().slice(0, 10)}.csv`);
}
function reportHtml(P) {
  const total = P.people.reduce((n, p) => n + p.assigned, 0), done = P.people.reduce((n, p) => n + p.done, 0);
  return `<!doctype html><html lang="en-ZA"><head><meta charset="utf-8"><title>Security awareness audit pack · ${fmtDay(P.at)}</title><style>
body{font:13px/1.5 Inter,Arial,sans-serif;color:#0b1a33;margin:32px}h1{font:700 24px Sora,Arial,sans-serif;margin:0}h2{font:700 16px Sora,Arial,sans-serif;margin:26px 0 8px;border-bottom:2px solid #00756e;padding-bottom:4px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #c7d3e3;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eaf0f7}.num{text-align:right}.muted{color:#5a6e8c}.High{color:#a61b2e;font-weight:700}.Medium{color:#7a4f00;font-weight:700}.Low{color:#11703f;font-weight:700}
@media print{body{margin:12mm}h2{break-after:avoid}tr{break-inside:avoid}}</style></head><body>
<p class="muted">Gole Awareness · audit pack</p><h1>Security awareness training evidence</h1><p class="muted">Generated ${esc(P.at.toLocaleString('en-ZA', { timeZone: 'Africa/Johannesburg' }))} SAST · ${P.people.length} active people · ${done} of ${total} assigned courses complete (${total ? Math.round(done / total * 100) : 0}%).</p>
<h2>Controls this evidence supports</h2><table><tr><th>Control</th><th>What it asks for</th><th>Evidence in this pack</th></tr>${CONTROLS.map(c => `<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.need)}</td><td>${esc(c.evidence)}</td></tr>`).join('')}</table>
<p class="muted">These records support evidence for the controls above. They do not by themselves show that an organisation is compliant; auditors also look at policy, process and technical controls.</p>
<h2>Department risk score</h2><table><tr><th>Department</th><th class="num">People</th><th class="num">Completion</th><th class="num">Overdue</th><th class="num">Unsafe answers</th><th class="num">Integrity flags</th><th class="num">Risk score</th></tr>
${P.risk.map(d => `<tr><td>${esc(d.department)}</td><td class="num">${d.people}</td><td class="num">${d.completion}%</td><td class="num">${d.overduePct}%</td><td class="num">${d.failPct}%</td><td class="num">${d.flags}</td><td class="num"><span class="${band(d.score)[0]}">${d.score} ${band(d.score)[0]}</span></td></tr>`).join('')}</table>
<p class="muted">Risk score, 0 to 100, higher is riskier: 40% incomplete assigned training, 25% overdue share, 25% attempts that ended in an unsafe result, 10% integrity flags per person (rushed or distracted). 50 and above is high, 25 to 49 medium.</p>
<h2>Per person summary</h2><table><tr><th>Name</th><th>Department</th><th class="num">Assigned</th><th class="num">Done</th><th class="num">Overdue</th><th class="num">Attempts</th><th class="num">Tested out</th><th class="num">Flags</th></tr>
${P.people.map(p => `<tr><td>${esc(p.name)}<div class="muted">${esc(p.email)}</div></td><td>${esc(p.department)}</td><td class="num">${p.assigned}</td><td class="num">${p.done}</td><td class="num">${p.overdue}</td><td class="num">${p.attempts.filter(a => !a.pretest).length}</td><td class="num">${p.attempts.filter(a => a.pretest && a.passed).length}</td><td class="num">${p.integrityFlags || 0}</td></tr>`).join('')}</table>
<p class="muted">Full per attempt records are in the CSV export from the same screen.</p></body></html>`;
}
async function auditpack(body) {
  body.innerHTML = '<p class="muted">Building the pack from every person’s records…</p>';
  const P = await gatherPack();
  const top = Math.max(1, ...P.risk.map(d => d.score));
  body.innerHTML = `<section class="box panel"><h2>Audit pack</h2><p class="muted">Training evidence for auditors and the information officer, mapped to POPIA, ISO 27001 and NIST SP 800-53. Built from ${P.people.length} people and ${P.people.reduce((n, p) => n + p.attempts.length, 0)} recorded attempts.</p>
      <div class="toolbar"><button class="btn small primary" id="apRec">${ICONS.download} Per person records (CSV)</button><button class="btn small" id="apSum">${ICONS.download} Completion summary (CSV)</button><button class="btn small" id="apRep">Printable report</button></div></section>
    <div class="grid2" style="margin-top:14px">
      <section class="box panel"><h2>Department risk score</h2><p class="dim" style="margin-top:-6px;font-size:13px">0 to 100, higher is riskier. Built from incomplete and overdue training, unsafe answers and integrity flags.</p>
        <div class="table-wrap"><table><thead><tr><th>Department</th><th class="num">Completion</th><th class="num">Unsafe</th><th>Risk</th></tr></thead><tbody>
        ${P.risk.map(d => `<tr><td>${esc(d.department)}<div class="dim" style="font-size:12px">${d.people} people · ${d.overduePct}% overdue · ${d.flags} flags</div></td><td class="num">${d.completion}%</td><td class="num">${d.failPct}%</td>
          <td><div class="riskbar"><i style="width:${Math.round(d.score / top * 100)}%" class="${band(d.score)[1]}"></i></div>${pill(band(d.score)[1], `${d.score} ${band(d.score)[0]}`)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="box panel"><h2>Controls supported</h2><div class="table-wrap"><table><thead><tr><th>Control</th><th>Evidence</th></tr></thead><tbody>
        ${CONTROLS.map(c => `<tr><td><b>${esc(c.id)}</b><div class="dim" style="font-size:12px">${esc(c.name.split(': ')[1] || c.name)}</div></td><td>${esc(c.evidence)}</td></tr>`).join('')}</tbody></table></div>
        <p class="dim" style="font-size:12px">These records support evidence for the controls; they do not on their own make the organisation compliant.</p></section></div>`;
  body.querySelector('#apRec').onclick = () => { recordsCsv(P); toast('Records downloaded'); };
  body.querySelector('#apSum').onclick = () => { summaryCsv(P); toast('Summary downloaded'); };
  body.querySelector('#apRep').onclick = () => { const w = open('', '_blank'); if (!w) return toast('Allow pop-ups to open the report.'); w.document.write(reportHtml(P)); w.document.close(); setTimeout(() => w.print(), 500); };
}
