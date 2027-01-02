// Realistic tool simulations for the episode player: an email client, a reception desk, a password lab, a phone's
// Wi-Fi list, a SOC terminal and a phone lock screen. Each one records raw learner actions only; scoring is the
// shared engine in shared/games.mjs, redone on the server. app/player.js calls GAME_UI[type](segment, kit), where kit
// is the player's own toolkit (stage, captions, actions dock, points). Every control is a real button or input,
// so keyboard, touch and mouse all work; animations are skipped when reduced motion is on.
import { esc, rich, ICONS, portrait } from './ui.js';
import { GAMES, GAME_LINES, triageSafe, PHONE_ACTIONS } from '../shared/games.mjs';
import { estimate, humanTime, policyChecks, BUCKETS, SPEEDS } from '../shared/crack.mjs';

export const GAME_NAMES = { case: 'Real SA case', inbox: 'Inbox', gate: 'Reception desk', crack: 'Password lab', wifi: 'Wi-Fi picker', terminal: 'Log hunt', phone: 'Phone check' };
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  flag: SVG('<path d="M5 21V4h11l-2 4 2 4H5"/>'), keep: SVG('<path d="m5 12.5 4.5 4.5L19 7"/>'), lock: SVG('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  open: SVG('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'), info: SVG('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>'),
  clip: SVG('<path d="m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7"/>'), user: SVG('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  x: SVG('<path d="M6 6l12 12M18 6 6 18"/>'), phone: SVG('<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>'),
  hotspot: SVG('<path d="M12 12v9M8.5 8.5a5 5 0 0 1 7 0M5.6 5.6a9 9 0 0 1 12.8 0"/><circle cx="12" cy="12" r="1.5"/>')
};
const bars = n => `<span class="g-bars" aria-hidden="true">${[1, 2, 3, 4].map(k => `<i class="${k <= n ? 'on' : ''}" style="height:${k * 25}%"></i>`).join('')}</span>`;
const initialsOf = s => String(s || '?').replace(/["“”]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
// Review list shared by every game: one row per item, right or wrong, with what the learner chose and why.
function reviewHTML(title, rows, good) {
  const wrong = rows.filter(r => !r.ok);
  return `<section class="review panel g-review"><div class="k">Round review</div><h2>${esc(title)}</h2>
    ${wrong.length ? '' : `<p class="good">${esc(good)}</p>`}
    <ul class="g-rv">${rows.map(r => `<li class="${r.ok ? 'ok' : r.half ? 'alt' : r.crit ? 'crit' : 'miss'}"><span class="g-mark" aria-hidden="true">${r.ok ? IC.keep : r.half ? '½' : IC.x}</span>
      <div><p class="g-rv-h">${r.head}</p><p class="dim">${r.line}</p><p>${rich(r.why)}</p></div><span class="sr-only">${r.ok ? 'Correct.' : r.half ? 'Safe, half points.' : 'Missed.'}</span></li>`).join('')}</ul></section>`;
}
function finishRound(kit, s, a, key, rows, title, good) {
  const r = GAMES[s.t].score(s, a);
  kit.stage.innerHTML = reviewHTML(title, rows, good);
  kit.stage.scrollTop = 0; kit.bump(); kit.keys(null);
  const safe = r.gate !== false;
  kit.verdict(safe ? 'ok' : 'bad'); kit.world?.effect?.(safe ? 'shield' : 'breach');
  const line = s.phr?.done || GAME_LINES[key];
  kit.say(`${rows.filter(x => x.ok).length} of ${rows.length} right. ${line}`, line);
  kit.cont();
}

// ---------------------------------------------------------------------------------------------------------------
// Inbox: Outlook-like client. Point at (or tap) the sender to reveal the real address, and at links to see where they go.
function inbox(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ picks: {}, peeks: [] }), n = s.mails.length;
  let sel = 0;
  const done = () => Object.keys(a.picks).length;
  const bodyHTML = m => {
    const links = m.links || [];
    const linkBtn = (l, j) => `<button type="button" class="ol-link" data-l="${j}">${esc(l.text)}</button>`;
    let used = new Set();
    const paras = String(m.body).split(/\n+/).map(p => `<p>${rich(p).replace(/\{link(\d)\}/g, (x, j) => { used.add(+j); return links[+j] ? linkBtn(links[+j], +j) : ''; })}</p>`).join('');
    const rest = links.map((l, j) => (used.has(j) ? '' : `<p>${linkBtn(l, j)}</p>`)).join('');
    return paras + rest;
  };
  const draw = () => {
    const m = s.mails[sel], pick = a.picks[sel];
    kit.stage.innerHTML = `<section class="g-inbox" aria-label="Email inbox">
      <div class="ol-bar"><span class="ol-app">Outlook</span><span class="ol-search" aria-hidden="true">Search</span><span class="ol-count">${done()} of ${n} handled</span></div>
      <div class="ol-body">
        <nav class="ol-list" aria-label="Messages"><div class="ol-folder">${esc(s.folder || 'Inbox')}</div>
          <ul>${s.mails.map((x, k) => `<li><button type="button" class="ol-row ${k === sel ? 'sel' : ''} ${a.picks[k] ? 'done ' + a.picks[k] : 'unread'}" data-k="${k}" ${k === sel ? 'aria-current="true"' : ''}>
            <span class="ol-from">${esc(x.from)}</span><span class="ol-time">${esc(x.time)}</span><span class="ol-subj">${esc(x.subject)}</span>
            <span class="ol-prev">${esc(String(x.body).replace(/\{link\d\}/g, '').slice(0, 80))}</span>${a.picks[k] ? `<span class="ol-tag">${a.picks[k] === 'report' ? 'Reported' : 'Kept'}</span>` : ''}</button></li>`).join('')}</ul></nav>
        <article class="ol-read" aria-labelledby="olSubj">
          <h3 id="olSubj" tabindex="-1">${esc(m.subject)}</h3>
          <div class="ol-head"><span class="ol-av" aria-hidden="true">${esc(initialsOf(m.from))}</span>
            <div><button type="button" class="ol-sender" aria-expanded="false" aria-controls="olAddr" title="Show the real address">${esc(m.from)}</button>
              <span class="ol-addr" id="olAddr" hidden>&lt;${esc(m.addr)}&gt;</span>
              <div class="ol-meta">To: you${m.cc ? ` · Cc: ${esc(m.cc)}` : ''} · ${esc(m.time)}</div></div></div>
          ${m.banner ? `<p class="ol-banner">${rich(m.banner)}</p>` : ''}
          <div class="ol-msg">${bodyHTML(m)}</div>
          ${m.attach ? `<button type="button" class="ol-att" data-att="1">${IC.clip}<span>${esc(m.attach)}</span></button>` : ''}
          <p class="ol-status" role="status" aria-live="polite">Point at the sender or a link, or tap it, to see where it really leads.</p>
          <div class="ol-acts">${pick ? `<p class="ol-picked">You ${pick === 'report' ? 'reported this as phishing' : 'kept this message'}. You can change your mind until you finish.</p>` : ''}
            <button type="button" class="btn ol-report ${pick === 'report' ? 'on' : ''}" data-a="report" aria-pressed="${pick === 'report'}" aria-keyshortcuts="R">${IC.flag} Report phishing</button>
            <button type="button" class="btn ol-keep ${pick === 'keep' ? 'on' : ''}" data-a="keep" aria-pressed="${pick === 'keep'}" aria-keyshortcuts="K">${IC.keep} Looks fine, keep</button></div>
        </article></div></section>`;
    const st = kit.stage.querySelector('.ol-status'), sender = kit.stage.querySelector('.ol-sender'), addr = kit.stage.querySelector('.ol-addr');
    const peek = what => { if (!a.peeks.includes(`${sel}:${what}`)) a.peeks.push(`${sel}:${what}`); };
    const showAddr = on => { addr.hidden = !on; sender.setAttribute('aria-expanded', on); if (on) { st.innerHTML = `Sent from <code>${esc(m.addr)}</code>`; peek('from'); } };
    sender.onmouseenter = () => showAddr(true); sender.onfocus = () => showAddr(true); sender.onclick = () => showAddr(addr.hidden);
    kit.stage.querySelectorAll('.ol-link').forEach(b => { const l = m.links[+b.dataset.l];
      const show = () => { st.innerHTML = `This link goes to <code>${esc(l.url)}</code>`; peek('l' + b.dataset.l); };
      b.onmouseenter = show; b.onfocus = show; b.onclick = () => { show(); st.insertAdjacentHTML('beforeend', ' <span class="dim">(Nothing opens in training.)</span>'); }; });
    const att = kit.stage.querySelector('.ol-att'); if (att) att.onclick = att.onfocus = () => { st.innerHTML = `Attachment: <code>${esc(m.attach)}</code>`; };
    kit.stage.querySelectorAll('.ol-row').forEach(b => b.onclick = () => { sel = +b.dataset.k; draw(); kit.stage.querySelector('#olSubj')?.focus({ preventScroll: false }); });
    kit.stage.querySelectorAll('.ol-acts .btn').forEach(b => b.onclick = () => decide(b.dataset.a));
    kit.keys(e => { const k = e.key.toLowerCase(); if (k === 'r') decide('report'); else if (k === 'k') decide('keep'); });
    kit.actions([{ label: `Finish the inbox ${ICONS.play}`, primary: done() === n, disabled: done() < n, go: finish }]);
  };
  const decide = p => {
    if (kit.early()) return;
    a.picks[sel] = p; kit.points();
    const nextOpen = s.mails.findIndex((_, k) => !a.picks[k] && k > sel), anyOpen = s.mails.findIndex((_, k) => !a.picks[k]);
    sel = nextOpen >= 0 ? nextOpen : anyOpen >= 0 ? anyOpen : sel; draw(); kit.settle();
    (done() === n ? document.querySelector('#pActions .primary') : kit.stage.querySelector('#olSubj'))?.focus({ preventScroll: true });
  };
  const finish = () => {
    const rows = s.mails.map((m, k) => { const want = m.phish ? 'report' : 'keep', ok = a.picks[k] === want;
      return { ok, crit: m.critical, head: `${esc(m.from)} <code>${esc(m.addr)}</code>: ${esc(m.subject)}`, line: `You ${a.picks[k] === 'report' ? 'reported it' : 'kept it'}. ${m.phish ? 'It was phishing.' : 'It was genuine.'}`, why: m.why }; });
    finishRound(kit, s, a, 'inboxDone', rows, `${rows.filter(r => r.ok).length} of ${n} handled correctly`, 'Clean inbox. Every message handled the right way.');
  };
  kit.say(s.say || GAME_LINES.inboxStart);
  draw();
}

// ---------------------------------------------------------------------------------------------------------------
// Gate: the reception desk. One visitor at a time against today's booking log.
const GATE = { admit: ['Sign in and print a badge', 'admit'], call: ['Call the host first', 'call'], deny: ['Refuse entry', 'deny'] };
function gate(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ picks: {} }), n = s.visitors.length;
  let pos = 0;
  const logHTML = `<aside class="gt-log" aria-label="Today's visitor log"><h3>Visitor log</h3><p class="dim">${esc(s.date || 'Today')}${s.site ? ` · ${esc(s.site)}` : ''}</p>
    <table><thead><tr><th scope="col">Time</th><th scope="col">Visitor</th><th scope="col">Company</th><th scope="col">Host</th></tr></thead>
    <tbody>${s.log.map(b => `<tr><td>${esc(b.time)}</td><td>${esc(b.name)}</td><td>${esc(b.company)}</td><td>${esc(b.host)}${b.note ? `<small>${esc(b.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table>
    <p class="gt-rule">${rich(s.rule || 'Call hosts on the number in the staff directory, never on a number the visitor gives you.')}</p></aside>`;
  const draw = () => {
    if (pos >= n) return finish();
    const v = s.visitors[pos], who = { name: v.name, skin: v.look?.skin, gender: v.look?.gender, voice: { gender: v.look?.gender } };
    // idName is "SURNAME, Names" as printed on a South African ID; without a comma the last word is the surname
    const idn = String(v.idName), cut = idn.includes(',') ? idn.indexOf(',') : idn.lastIndexOf(' ');
    const sur = idn.includes(',') ? idn.slice(0, cut).trim() : idn.slice(cut + 1), given = idn.includes(',') ? idn.slice(cut + 1).trim() : idn.slice(0, Math.max(0, cut));
    kit.stage.innerHTML = `<section class="g-gate">${logHTML}
      <div class="gt-desk"><p class="gt-q" aria-live="polite">Visitor ${pos + 1} of ${n}${v.time ? ` · arrived ${esc(v.time)}` : ''}</p>
        <article class="gt-visitor ${reduced() ? '' : 'walk'}" aria-label="Visitor">
          <div class="gt-face">${portrait(who)}</div>
          <div class="gt-says"><b>${esc(v.name)}</b><p>“${rich(v.reason)}”</p>${v.note ? `<p class="gt-note">${rich(v.note)}</p>` : ''}</div>
        </article>
        <div class="gt-docs">
          <div class="gt-id" aria-label="Identity document"><span class="gt-k">Identity document</span><div class="gt-idrow"><div class="gt-photo">${portrait(who)}</div>
            <dl><dt>Surname</dt><dd>${esc(sur)}</dd><dt>Names</dt><dd>${esc(given)}</dd><dt>Nationality</dt><dd>${esc(v.nationality || 'RSA')}</dd></dl></div></div>
          <div class="gt-badge" aria-label="Company badge"><span class="gt-co">${esc(v.company)}</span><b>${esc(v.badgeName || v.name)}</b><small>${esc(v.badge || 'Visitor')}</small>${v.badgeNote ? `<em>${esc(v.badgeNote)}</em>` : ''}</div>
          <div class="gt-host"><span class="gt-k">Here to see</span><b>${esc(v.host)}</b></div>
        </div>
        <div class="gt-acts">${Object.entries(GATE).map(([k, [label]], j) => `<button type="button" class="act gt-${k}" data-a="${k}"><span class="key">${j + 1}</span>${esc(label)}</button>`).join('')}</div>
      </div></section>`;
    kit.stage.querySelectorAll('.gt-acts .act').forEach(b => b.onclick = () => pick(b.dataset.a));
    kit.keys(e => { const k = Object.keys(GATE)[+e.key - 1]; if (k) pick(k); });
    kit.settle(); kit.stage.querySelector('.gt-acts .act')?.focus({ preventScroll: true });
  };
  const pick = k => { if (kit.early() || pos >= n) return; a.picks[pos] = k; pos++; kit.points(); draw(); };
  const finish = () => {
    const rows = s.visitors.map((v, k) => { const p = a.picks[k], ok = p === v.answer, half = Boolean(!ok && p && p !== 'admit' && v.answer !== 'admit');
      return { ok, half, crit: v.critical, head: `${esc(v.name)}, ${esc(v.company)}`, line: `You chose: ${esc(GATE[p]?.[0] || 'nothing')}. Best: ${esc(GATE[v.answer][0])}.${half ? ' Yours was safe too, for half the points.' : ''}`, why: v.why }; });
    finishRound(kit, s, a, 'gateDone', rows, `${rows.filter(r => r.ok).length} of ${n} visitors handled correctly`, 'Tight desk. Everyone who belonged got in, and nobody else did.');
  };
  kit.say(s.say || GAME_LINES.gateStart);
  kit.actions([]);
  draw();
}

// ---------------------------------------------------------------------------------------------------------------
// Crack: guess how long each password lasts, run the rig, then build a passphrase. Typed text never leaves the page.
const WORDS = ['river', 'taxi', 'mango', 'cloud', 'lamp', 'zebra', 'kettle', 'pencil', 'garden', 'thunder', 'baobab', 'harbour', 'violin', 'pepper', 'rocket', 'copper',
  'winter', 'bicycle', 'canyon', 'lemon', 'marble', 'otter', 'puzzle', 'saddle', 'tunnel', 'velvet', 'walnut', 'yellow', 'anchor', 'blanket', 'candle', 'dolphin',
  'engine', 'feather', 'giraffe', 'hammer', 'island', 'jacket', 'ladder', 'meadow', 'needle', 'orange', 'parrot', 'quartz', 'rhino', 'spoon', 'tomato', 'umbrella'];
function crack(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ picks: {} }), n = s.probes.length, ban = s.ban || [];
  const B = Object.entries(BUCKETS);
  kit.stage.innerHTML = `<section class="g-crack panel"><div class="k">Password lab</div><h2>${esc(s.title || 'How long would it last?')}</h2>
    <p class="dim">${rich(s.scenario || `The attack: criminals have a stolen copy of a password database that was stored properly (hashed), and their rig makes about ${SPEEDS.offline.toLocaleString('en-ZA')} guesses a second.`)}</p>
    <ol class="cr-probes">${s.probes.map((p, i) => `<li class="cr-probe" data-i="${i}"><code class="cr-pw">${esc(p.pw)}</code>
      <div class="cr-opts" role="group" aria-label="How long would ${esc(p.pw)} last?">${B.map(([k, l]) => `<button type="button" class="cr-opt" data-b="${k}" aria-pressed="false">${esc(l)}</button>`).join('')}</div>
      <div class="cr-out" aria-live="polite"></div></li>`).join('')}</ol></section>`;
  kit.stage.querySelectorAll('.cr-probe').forEach(li => { const i = +li.dataset.i;
    li.querySelectorAll('.cr-opt').forEach(b => b.onclick = () => { if (li.classList.contains('ran')) return; a.picks[i] = b.dataset.b;
      li.querySelectorAll('.cr-opt').forEach(x => x.setAttribute('aria-pressed', x === b)); kit.points(); arm(); }); });
  const arm = () => kit.actions([{ label: `Run the cracking rig ${ICONS.play}`, primary: true, disabled: Object.keys(a.picks).length < n, go: run }]);
  const run = async () => {
    kit.actions([]); kit.keys(null);
    const lis = [...kit.stage.querySelectorAll('.cr-probe')];
    for (const [i, li] of lis.entries()) {
      if (!kit.live()) return;
      const p = s.probes[i], e = estimate(p.pw, { extra: ban }), ok = a.picks[i] === p.answer, out = li.querySelector('.cr-out');
      li.classList.add('ran'); li.querySelectorAll('.cr-opt').forEach(x => { x.disabled = true; if (x.dataset.b === p.answer) x.classList.add('right'); else if (x.dataset.b === a.picks[i]) x.classList.add('wrong'); });
      if (!reduced()) { out.innerHTML = '<div class="cr-run"><i></i></div><span class="cr-ticker">Trying guesses…</span>'; await new Promise(r => setTimeout(r, 650)); }
      out.innerHTML = `<p class="cr-res ${e.bucket}"><b>${e.seconds.offline < 1 ? 'Cracked instantly' : `Cracked in about ${esc(humanTime(e.seconds.offline))}`}</b> on the rig.
        Against a login page that locks after a few tries: ${esc(humanTime(e.seconds.online))}. <span class="sr-only">${ok ? 'Your guess was right.' : 'Your guess was wrong.'}</span></p>
        <ul class="cr-why">${e.reasons.slice(0, 3).map(r => `<li>${esc(r)}</li>`).join('')}</ul><p class="cr-teach">${rich(p.why)}</p>`;
    }
    kit.bump();
    const got = s.probes.filter((p, i) => a.picks[i] === p.answer).length;
    kit.verdict(got === n ? 'ok' : null);
    if (s.build) { kit.say(`${got} of ${n} right. ${s.build.say || GAME_LINES.crackBuild}`, s.build.say || GAME_LINES.crackBuild); build(); }
    else { kit.say(`${got} of ${n} right. ${s.phr?.done || GAME_LINES.crackDone}`, s.phr?.done || GAME_LINES.crackDone); kit.cont(); }
  };
  const build = () => {
    const b = s.build;
    kit.stage.querySelector('.g-crack').insertAdjacentHTML('beforeend', `<div class="cr-build"><h3>Your turn: make a passphrase</h3>
      <p class="dim">Practice only. Nothing you type is saved, scored or sent anywhere, and it is cleared when you move on. Do not type a password you really use.</p>
      <div class="cr-field"><label for="crIn">Passphrase</label><input id="crIn" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore="true" data-form-type="other">
        <button type="button" class="btn small" id="crShow" aria-pressed="false" aria-controls="crIn">Show</button><button type="button" class="btn small" id="crGen">Suggest four random words</button></div>
      <div class="cr-meter" aria-hidden="true"><i id="crBar"></i></div><p id="crTime" class="cr-time" aria-live="polite"></p>
      <ul class="cr-checks" id="crChecks"></ul></div>`);
    const inp = kit.stage.querySelector('#crIn'), show = kit.stage.querySelector('#crShow');
    const update = () => {
      const v = inp.value, e = estimate(v, { extra: ban }), checks = policyChecks(v, { min: b.min || 14, ban }), pass = checks.every(c => c.ok);
      const f = Math.min(1, Math.log10(Math.max(1, e.guesses)) / 18);
      const bar = kit.stage.querySelector('#crBar'); bar.style.width = `${Math.round(f * 100)}%`; bar.dataset.b = e.bucket;
      kit.stage.querySelector('#crTime').textContent = v ? `Estimated time to crack on the rig: ${humanTime(e.seconds.offline)}.` : '';
      kit.stage.querySelector('#crChecks').innerHTML = checks.map(c => `<li class="${c.ok ? 'ok' : ''}">${c.ok ? IC.keep : IC.x}<span>${esc(c.text)}</span><span class="sr-only">${c.ok ? 'passed' : 'not yet'}</span></li>`).join('');
      kit.actions([{ label: pass ? `It passes. Continue ${ICONS.play}` : 'Passes the policy to continue', primary: true, disabled: !pass, go: () => { inp.value = ''; kit.next(); } }]);
    };
    inp.addEventListener('input', update);
    show.onclick = () => { const on = inp.type === 'password'; inp.type = on ? 'text' : 'password'; show.setAttribute('aria-pressed', on); show.textContent = on ? 'Hide' : 'Show'; };
    kit.stage.querySelector('#crGen').onclick = () => {
      const r = new Uint32Array(4); crypto.getRandomValues(r);
      inp.value = [...r].map(x => WORDS[x % WORDS.length]).join(' '); update(); inp.focus();
    };
    update(); inp.focus({ preventScroll: false });
  };
  kit.say(s.say || GAME_LINES.crackStart);
  arm(); kit.stage.querySelector('.cr-opt')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Wifi: a phone's Wi-Fi settings at a public place. Inspect each network, mark the traps, join one.
const LOCK = { open: 'Open, no password', wpa2: 'WPA2, password protected', wpa3: 'WPA3, password protected', hotspot: 'Your own phone hotspot' };
function wifi(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ flags: [], pick: null }), nets = s.networks;
  let open = null;
  const draw = () => {
    kit.stage.innerHTML = `<div class="g-wifi"><aside class="wf-sign"><span class="gt-k">${esc(s.place)}</span>${s.sign ? `<p>${rich(s.sign)}</p>` : ''}</aside>
      <section class="g-phone" aria-label="Phone Wi-Fi settings"><div class="ph-status"><span>${esc(s.time || '10:24')}</span><span>5G ▮▮▮</span></div>
        <div class="wf-head"><h3>Wi-Fi</h3><span class="wf-on" aria-label="Wi-Fi is on"></span></div>
        <p class="wf-sub">Choose a network</p>
        <ul class="wf-list">${nets.map((x, j) => `<li><button type="button" class="wf-net ${a.flags.includes(j) ? 'flagged' : ''}" data-j="${j}" aria-haspopup="dialog">
          <span class="wf-ssid">${x.lock === 'hotspot' ? IC.hotspot : ''}${esc(x.ssid)}</span>${x.lock === 'open' ? '' : `<span class="wf-lock" title="${esc(LOCK[x.lock])}">${IC.lock}</span>`}${bars(x.bars)}
          <span class="sr-only">${esc(LOCK[x.lock])}, signal ${x.bars} of 4${a.flags.includes(j) ? ', marked suspicious' : ''}</span>${a.flags.includes(j) ? `<span class="wf-flag">${IC.flag}</span>` : ''}${IC.info}</button></li>`).join('')}</ul>
        ${open !== null ? sheet(open) : ''}</section></div>`;
    kit.stage.querySelectorAll('.wf-net').forEach(b => b.onclick = () => { open = +b.dataset.j; draw(); kit.stage.querySelector('.wf-sheet .wf-join')?.focus({ preventScroll: true }); });
    const sh = kit.stage.querySelector('.wf-sheet');
    if (sh) {
      sh.querySelector('.wf-back').onclick = () => { const j = open; open = null; draw(); kit.stage.querySelector(`.wf-net[data-j="${j}"]`)?.focus({ preventScroll: true }); };
      sh.querySelector('.wf-mark').onclick = () => { const j = open; a.flags = a.flags.includes(j) ? a.flags.filter(x => x !== j) : [...a.flags, j]; kit.points(); draw(); kit.stage.querySelector('.wf-sheet .wf-mark')?.focus({ preventScroll: true }); };
      sh.querySelector('.wf-join').onclick = () => { if (!kit.early()) join(open); };
      kit.keys(e => { if (e.key === 'Escape') sh.querySelector('.wf-back').click(); });
    } else kit.keys(null);
  };
  const sheet = j => { const x = nets[j], f = a.flags.includes(j);
    return `<div class="wf-sheet" role="dialog" aria-label="${esc(x.ssid)} details"><button type="button" class="linkbtn wf-back">‹ Wi-Fi</button>
      <h4>${esc(x.ssid)}</h4><dl><dt>Security</dt><dd>${esc(LOCK[x.lock])}</dd><dt>Signal</dt><dd>${['Weak', 'Fair', 'Good', 'Excellent'][x.bars - 1]}</dd>${x.detail ? `<dt>Details</dt><dd>${rich(x.detail)}</dd>` : ''}</dl>
      <div class="wf-btns"><button type="button" class="btn primary wf-join">${x.lock === 'hotspot' ? 'Use my hotspot' : 'Join this network'}</button>
      <button type="button" class="btn wf-mark" aria-pressed="${f}">${IC.flag} ${f ? 'Marked as suspicious' : 'Mark as suspicious'}</button></div></div>`; };
  const join = j => {
    a.pick = j; kit.keys(null);
    const rows = nets.map((x, k) => { const f = a.flags.includes(k);
      const ok = x.best ? k === j : x.flag ? f : !f;
      return { ok, crit: x.best || x.flag, head: `${esc(x.ssid)} <small>${esc(LOCK[x.lock])}</small>`,
        line: `${k === j ? 'You joined this one. ' : ''}${f ? 'You marked it suspicious. ' : ''}${x.best ? 'This was the safe choice.' : x.flag ? 'This was a trap.' : 'Not a trap, but not the best choice either.'}`, why: x.why }; });
    finishRound(kit, s, a, 'wifiDone', rows, nets[j].best ? `You joined ${nets[j].ssid}. Good choice.` : nets[j].flag ? `You joined ${nets[j].ssid}. That one was a trap.` : `You joined ${nets[j].ssid}. It works, but there was a safer choice.`, 'Every trap marked and the safe network joined.');
  };
  kit.say(s.say || GAME_LINES.wifiStart);
  kit.actions([]);
  draw(); kit.stage.querySelector('.wf-net')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Terminal: a SOC log hunt. A tiny shell: cat, grep, where, count, sort, head, pipes. Chips for touch screens.
function terminal(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ answers: {}, cmds: 0 }), cols = s.cols, hist = [];
  let hp = 0;
  const chips = s.chips || [`cat ${s.file}`, 'grep fail', `count ${cols.includes('ip') ? 'ip' : cols[1]}`, ...(cols.includes('country') ? ['where country!=ZA'] : []), 'help'];
  kit.stage.innerHTML = `<section class="g-term"><div class="tm-win"><div class="tm-bar"><span class="dots3"><i></i><i></i><i></i></span><b>${esc(s.host)}</b><span>${esc(s.title || s.file)}</span></div>
      <div class="tm-out" id="tmOut" role="log" aria-live="polite" aria-label="Terminal output" tabindex="0"></div>
      <form class="tm-in" id="tmForm"><label for="tmIn" class="tm-ps">${esc(s.host)}:~$</label><input id="tmIn" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" aria-describedby="tmHelp"></form>
      <div class="tm-chips" aria-label="Quick commands" id="tmHelp">${chips.map(c => `<button type="button" class="tm-chip" data-c="${esc(c)}"><code>${esc(c)}</code></button>`).join('')}</div></div>
    <aside class="tm-ask panel" aria-label="Your findings"><div class="k">Findings</div>${s.asks.map((q, i) => `<fieldset class="tm-q" data-i="${i}"><legend>${rich(q.q)}</legend>
      ${q.options.map((o, k) => `<button type="button" class="choice tm-o" data-k="${k}" aria-pressed="false"><span class="key">${'ABCD'[k]}</span><span>${rich(o)}</span><span class="tag"></span></button>`).join('')}<div class="tm-why"></div></fieldset>`).join('')}</aside></section>`;
  const out = kit.stage.querySelector('#tmOut'), inp = kit.stage.querySelector('#tmIn');
  const pad = (v, w) => String(v).padEnd(w);
  const table = rows => { if (!rows.length) return '(no matching lines)';
    const w = cols.map((c, k) => Math.max(c.length, ...rows.map(r => String(r[k]).length)));
    return [cols.map((c, k) => pad(c.toUpperCase(), w[k])).join('  '), ...rows.map(r => r.map((v, k) => pad(v, w[k])).join('  '))].join('\n') + `\n(${rows.length} line${rows.length === 1 ? '' : 's'})`; };
  const col = name => cols.indexOf(String(name || '').toLowerCase());
  const HELP = [`cat ${s.file}            show every line`, 'grep TEXT              keep lines containing TEXT (grep -v drops them)', 'where COL=VALUE        keep lines where a column matches (also != and ~ for contains)',
    'count COL              count lines per value of a column', 'sort COL / head N      order or shorten the result', 'a | b                  pipe one into the next, e.g. grep fail | count ip', 'clear                  clear the screen', `columns: ${cols.join(', ')}`].join('\n');
  function exec(line) {
    const parts = line.split('|').map(x => x.trim()).filter(Boolean);
    let rows = null, text = null;
    for (const [n, p] of parts.entries()) {
      const [cmd, ...args] = p.split(/\s+/), arg = args.join(' ');
      if (cmd === 'help') return HELP;
      if (cmd === 'clear') { out.innerHTML = ''; return null; }
      if (cmd === 'cat' || cmd === 'tail' || cmd === 'less') { if (n) return `${cmd}: use it first in a pipe`; if (arg && arg !== s.file) return `${cmd}: ${arg}: No such file. Try: cat ${s.file}`; rows = s.rows.slice(); continue; }
      if (rows === null) rows = s.rows.slice();  // grep and the rest read the log when nothing comes before them
      if (text !== null) return `${cmd}: count gives a summary; put it last in the pipe`;
      if (cmd === 'grep') { const inv = args[0] === '-v', needle = (inv ? args.slice(1) : args).filter(x => x !== '-i').join(' ').replace(/^["']|["']$/g, '').toLowerCase();
        if (!needle) return 'grep: what should I look for? e.g. grep fail';
        rows = rows.filter(r => r.join(' ').toLowerCase().includes(needle) !== inv); continue; }
      if (cmd === 'where') { const m = arg.match(/^(\w+)\s*(!=|=|~)\s*(.+)$/); if (!m || col(m[1]) < 0) return `where: try where ${cols[1]}=VALUE. Columns: ${cols.join(', ')}`;
        const k = col(m[1]), v = m[3].replace(/^["']|["']$/g, '').toLowerCase();
        rows = rows.filter(r => { const x = String(r[k]).toLowerCase(); return m[2] === '=' ? x === v : m[2] === '!=' ? x !== v : x.includes(v); }); continue; }
      if (cmd === 'count') { const k = col(args[0]); if (k < 0) return `count: which column? ${cols.join(', ')}`;
        const m = new Map(); for (const r of rows) m.set(r[k], (m.get(r[k]) || 0) + 1);
        const list = [...m].sort((x, y) => y[1] - x[1]); const w = Math.max(...list.map(x => String(x[0]).length), cols[k].length);
        text = [`${pad(cols[k].toUpperCase(), w)}  LINES`, ...list.map(([v, c]) => `${pad(v, w)}  ${c}`)].join('\n'); continue; }
      if (cmd === 'sort') { const k = col(args[0]); if (k < 0) return `sort: which column? ${cols.join(', ')}`; rows = rows.slice().sort((x, y) => String(x[k]).localeCompare(String(y[k]), 'en', { numeric: true })); continue; }
      if (cmd === 'head') { rows = rows.slice(0, Math.max(1, Math.min(50, parseInt(args[0], 10) || 10))); continue; }
      return `${cmd}: command not found. Type help.`;
    }
    return text ?? table(rows || []);
  }
  const run = line => {
    line = line.trim(); if (!line) return;
    hist.push(line); hp = hist.length; a.cmds++;
    out.insertAdjacentHTML('beforeend', `<div class="tm-line"><span class="tm-ps">${esc(s.host)}:~$</span> ${esc(line)}</div>`);
    const r = exec(line);
    if (r !== null) out.insertAdjacentHTML('beforeend', `<pre class="tm-res">${esc(r)}</pre>`);
    out.scrollTop = out.scrollHeight;
  };
  kit.stage.querySelector('#tmForm').onsubmit = e => { e.preventDefault(); run(inp.value); inp.value = ''; };
  inp.addEventListener('keydown', e => { if (e.key === 'ArrowUp' && hp > 0) { hp--; inp.value = hist[hp]; e.preventDefault(); } else if (e.key === 'ArrowDown') { hp = Math.min(hist.length, hp + 1); inp.value = hist[hp] || ''; e.preventDefault(); } });
  kit.stage.querySelectorAll('.tm-chip').forEach(b => b.onclick = () => { run(b.dataset.c); });
  kit.stage.querySelectorAll('.tm-q').forEach(fs => { const i = +fs.dataset.i;
    fs.querySelectorAll('.tm-o').forEach(b => b.onclick = () => { if (fs.classList.contains('locked')) return; a.answers[i] = +b.dataset.k; fs.querySelectorAll('.tm-o').forEach(x => { x.setAttribute('aria-pressed', x === b); x.classList.toggle('picked', x === b); }); arm(); }); });
  const arm = () => kit.actions([{ label: `Submit findings ${ICONS.play}`, primary: true, disabled: Object.keys(a.answers).length < s.asks.length, go: submit }]);
  const submit = () => {
    kit.keys(null);
    kit.stage.querySelectorAll('.tm-q').forEach(fs => { const i = +fs.dataset.i, q = s.asks[i]; fs.classList.add('locked');
      fs.querySelectorAll('.tm-o').forEach(b => { b.disabled = true; const k = +b.dataset.k; if (k === q.answer) { b.classList.add('right'); b.querySelector('.tag').textContent = 'Correct'; } else if (k === a.answers[i]) { b.classList.add('wrong'); b.querySelector('.tag').textContent = 'Not this'; } });
      fs.querySelector('.tm-why').innerHTML = `<p class="why">${rich(q.why)}</p>`; });
    const r = GAMES.terminal.score(s, a), got = s.asks.filter((q, i) => a.answers[i] === q.answer).length;
    kit.bump(); kit.verdict(r.gate === false ? 'bad' : 'ok'); kit.world?.effect?.(r.gate === false ? 'breach' : 'shield');
    kit.say(`${got} of ${s.asks.length} findings right. ${s.phr?.done || GAME_LINES.terminalDone}`, s.phr?.done || GAME_LINES.terminalDone);
    kit.stage.querySelector('.tm-ask')?.scrollIntoView?.({ block: 'nearest' });
    kit.cont();
  };
  run(s.start || `cat ${s.file}`);
  kit.say(s.say || GAME_LINES.terminalStart);
  arm();
}

// ---------------------------------------------------------------------------------------------------------------
// Phone: lock screen notifications. Open one, look at the sender and the link, decide.
const APP = { sms: 'Messages', whatsapp: 'WhatsApp', bank: 'Bank app', mail: 'Outlook', auth: 'Authenticator', call: 'Phone' };
const PHONE_LABEL = { trust: 'Fine, carry on', verify: 'Check another way', report: 'Report it', delete: 'Delete it' };
function phone(s, kit) {
  kit.defaultCast(); kit.enterWork(s.focus, 3);
  const a = kit.answer({ picks: {} }), acts = s.actions || PHONE_ACTIONS, n = s.notes.length;
  let open = null;
  const lock = () => {
    open = null;
    kit.stage.innerHTML = `<section class="g-phone ph-lock" aria-label="Phone lock screen"><div class="ph-status"><span>${esc(s.carrier || 'MTN')}</span><span>5G ▮▮▮ 78%</span></div>
      <div class="ph-clock" aria-hidden="true">${esc(s.time || '07:42')}</div><div class="ph-date">${esc(s.date || '')}</div>
      <p class="ph-hint">${Object.keys(a.picks).length} of ${n} handled. Tap a notification to open it.</p>
      <ul class="ph-notes">${s.notes.map((x, k) => `<li><button type="button" class="ph-note app-${esc(x.app)} ${a.picks[k] ? 'done' : ''}" data-k="${k}">
        <span class="ph-app"><i class="ph-ic" aria-hidden="true"></i>${esc(x.appName || APP[x.app])}<span class="ph-t">${esc(x.time)}</span></span>
        <b>${esc(x.from)}</b><span class="ph-txt">${esc(x.title ? x.title + ': ' : '')}${esc(x.text)}</span>${a.picks[k] ? `<span class="ph-tag">${esc(PHONE_LABEL[a.picks[k]])}</span>` : ''}</button></li>`).join('')}</ul></section>`;
    kit.stage.querySelectorAll('.ph-note').forEach(b => b.onclick = () => view(+b.dataset.k));
    kit.keys(null);
    const done = Object.keys(a.picks).length === n;
    kit.actions([{ label: `Done with my phone ${ICONS.play}`, primary: done, disabled: !done, go: finish }]);
  };
  const view = k => {
    open = k; const x = s.notes[k];
    const link = x.link ? `<button type="button" class="ph-link">${esc(x.linkText || x.link)}</button>` : '';
    kit.stage.innerHTML = `<section class="g-phone ph-app-view app-${esc(x.app)}" aria-label="${esc(x.appName || APP[x.app])}"><div class="ph-status"><span>${esc(s.time || '07:42')}</span><span>5G ▮▮▮</span></div>
      <div class="ph-bar"><button type="button" class="ph-back" aria-label="Back to the lock screen">‹</button><div><b>${esc(x.from)}</b><small>${esc(x.sub || (x.unknown ? 'Not in your contacts' : x.appName || APP[x.app]))}</small></div></div>
      ${x.unknown && x.app === 'whatsapp' ? '<p class="ph-warn">This number is not in your contacts.</p>' : ''}
      <div class="ph-thread">${(x.thread || []).map(m => `<p class="ph-b ${m.me ? 'me' : ''}">${rich(m.text)}</p>`).join('')}<p class="ph-b">${x.title ? `<b>${esc(x.title)}</b><br>` : ''}${rich(x.text)}${link ? `<br>${link}` : ''}</p></div>
      <p class="ph-status-line" role="status" aria-live="polite">${x.link ? 'Long press, or tap, the link to see where it goes.' : ''}</p>
      <div class="ph-acts">${acts.map((ac, j) => `<button type="button" class="act act-${ac} ${a.picks[k] === ac ? 'on' : ''}" data-a="${ac}" aria-pressed="${a.picks[k] === ac}"><span class="key">${j + 1}</span>${esc(PHONE_LABEL[ac])}</button>`).join('')}</div></section>`;
    const st = kit.stage.querySelector('.ph-status-line');
    const pl = kit.stage.querySelector('.ph-link'); if (pl) pl.onclick = pl.onfocus = pl.onmouseenter = () => { st.innerHTML = `Opens <code>${esc(x.link)}</code>`; };
    kit.stage.querySelector('.ph-back').onclick = () => { lock(); kit.stage.querySelector(`.ph-note[data-k="${k}"]`)?.focus({ preventScroll: true }); };
    kit.stage.querySelectorAll('.ph-acts .act').forEach(b => b.onclick = () => pick(b.dataset.a));
    kit.keys(e => { const ac = acts[+e.key - 1]; if (ac) pick(ac); else if (e.key === 'Backspace') kit.stage.querySelector('.ph-back')?.click(); });
    kit.actions([]); kit.settle();
    kit.stage.querySelector('.ph-back')?.focus({ preventScroll: true });
  };
  const pick = ac => {
    if (kit.early() || open === null) return;
    const k = open; a.picks[k] = ac; kit.points(); lock();
    const nx = s.notes.findIndex((_, j) => !a.picks[j]);
    (nx >= 0 ? kit.stage.querySelector(`.ph-note[data-k="${nx}"]`) : document.querySelector('#pActions .primary'))?.focus({ preventScroll: true });
  };
  const finish = () => {
    const rows = s.notes.map((x, k) => { const p = a.picks[k], ok = p === x.answer, half = !ok && acts.includes(p) && triageSafe(x, p);
      return { ok, half, crit: x.critical, head: `<span class="ch">${esc(x.appName || APP[x.app])}</span> ${esc(x.from)}`, line: `You chose: ${esc(PHONE_LABEL[p] || 'nothing')}. Best: ${esc(PHONE_LABEL[x.answer])}.${half ? ' Yours was safe too, for half the points.' : ''}`,
        why: x.why + (x.inside ? ` ${x.inside}` : '') }; });
    finishRound(kit, s, a, 'phoneDone', rows, `${rows.filter(r => r.ok).length} of ${n} handled the best way`, 'Every notification handled the right way.');
  };
  kit.say(s.say || GAME_LINES.phoneStart);
  lock(); kit.stage.querySelector('.ph-note')?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------------------------------------------
// Case file: a real, publicly reported South African incident. Open each part of the file, then pick the habit that
// would have stopped it. The original report is linked at the end, so every claim can be checked.
function caseFile(s, kit) {
  kit.defaultCast(); kit.world?.focusNarrator?.('right');
  const a = kit.answer({ opened: [], pick: null, tries: 1 }), facts = s.facts;
  let asked = false;
  kit.screen?.({ kicker: `Real South African case · ${s.outlet}, ${s.date}`, title: s.headline, items: facts.map(f => f.label).concat('Where would you have stopped it?') });
  const tiles = () => facts.map((f, j) => { const o = a.opened.includes(j);
    return `<li><button type="button" class="cf-tile ${o ? 'open' : ''}" data-j="${j}" aria-expanded="${o}"><span class="cf-n">${j + 1}</span>
      <span class="cf-l">${esc(f.label)}</span>${o ? `<span class="cf-t">${rich(f.text)}</span>` : '<span class="cf-hint">Tap to open</span>'}</button></li>`; }).join('');
  kit.stage.innerHTML = `<section class="g-case panel" aria-label="Real South African case">
    <header class="cf-head"><span class="cf-badge">Real South African case</span><span class="cf-meta">${esc(s.outlet)} · ${esc(s.date)}${s.place ? ` · ${esc(s.place)}` : ''}</span></header>
    <h2 class="cf-h">${rich(s.headline)}</h2><ol class="cf-tiles">${tiles()}</ol><div class="cf-q" hidden></div></section>`;
  const list = kit.stage.querySelector('.cf-tiles'), q = kit.stage.querySelector('.cf-q');
  const bind = () => list.querySelectorAll('.cf-tile').forEach(b => b.onclick = () => {
    const j = +b.dataset.j; if (kit.early() || a.opened.includes(j)) return;
    a.opened = [...a.opened, j]; list.innerHTML = tiles(); bind(); kit.points();
    list.querySelector(`.cf-tile[data-j="${j}"]`)?.focus({ preventScroll: true });
    kit.say(facts[j].text);
    if (a.opened.length === facts.length) ask();
  });
  bind();
  const ask = () => {
    if (asked) return; asked = true;
    q.hidden = false; kit.actions([]);
    q.innerHTML = `<h3>${rich(s.ask)}</h3><div class="cf-opts">${s.choices.map((c, k) => `<button type="button" class="choice" data-k="${k}"><span class="key">${'ABC'[k]}</span><span>${rich(c.text)}</span><span class="tag"></span></button>`).join('')}</div><div class="cf-why"></div>`;
    const opts = [...q.querySelectorAll('.choice')], why = q.querySelector('.cf-why');
    kit.keys(e => { const k = 'abc'.indexOf(e.key.toLowerCase()); if (k >= 0 && opts[k] && !opts[k].disabled) opts[k].click(); });
    opts.forEach(b => b.onclick = () => {
      if (kit.early() || b.disabled) return;
      const k = +b.dataset.k, c = s.choices[k]; a.pick = k;
      if (!c.ok && a.tries === 1 && kit.retry !== false) {
        a.tries = 2; b.disabled = true; b.classList.add('wrong'); b.querySelector('.tag').textContent = 'Not this one';
        why.innerHTML = `<div class="why retry"><b>Not quite.</b> ${rich(c.outcome)} Have another look, for half the points.</div>`;
        kit.verdict('bad'); kit.say(c.outcome); return;
      }
      kit.keys(null); opts.forEach(x => { x.disabled = true; if (s.choices[+x.dataset.k].ok) { x.classList.add('right'); x.querySelector('.tag').textContent = 'Would have stopped it'; } else if (x === b) x.classList.add('wrong'); });
      const right = s.choices.find(x => x.ok);
      why.innerHTML = `<div class="why">${c.ok ? '' : '<b>Not quite.</b> '}${rich(c.ok ? c.outcome : right.outcome)}</div>
        <p class="cf-src">Source: <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.outlet)}, ${esc(s.date)}</a></p>`;
      kit.bump(); kit.verdict(c.ok ? 'ok' : 'bad'); kit.world?.effect?.(c.ok ? 'shield' : 'breach');
      kit.screen?.({ kicker: `Real South African case · The lesson`, title: s.headline, items: [right.text] });
      kit.say(c.ok ? c.outcome : right.outcome); kit.cont();
      why.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    });
    kit.say(s.ask);
    q.scrollIntoView?.({ block: 'nearest' }); opts[0].focus({ preventScroll: true });
  };
  kit.actions([{ label: 'Open every part', go: () => { const left = facts.map((_, j) => j).filter(j => !a.opened.includes(j)); a.opened = facts.map((_, j) => j); list.innerHTML = tiles(); bind(); kit.points(); ask(); kit.actions([]); } }]);
  kit.say(s.say);
  list.querySelector('.cf-tile')?.focus({ preventScroll: true });
}

export const GAME_UI = { case: caseFile, inbox, gate, crack, wifi, terminal, phone };
