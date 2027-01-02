// Gole Live: a three round quiz show hosted by Lesedi, built from the course content.
// Round 1 Real or Fake, round 2 Beat the Clock, round 3 Final Call (wager your points on one question).
// The host also opens each course with a short spoken intro. Scores here are for fun only.
import { esc, rich, portrait, setMouth, ICONS, toast, lower } from './ui.js';
import { speak, stop, enterScene, isTalking, mouth } from './narrator.js';
import { HOST, saveLive, extras } from './gamify.js';

const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const KIND = { mail: 'Email', sms: 'SMS', chat: 'WhatsApp', call: 'Phone call', web: 'Web page', desk: 'On screen', scene: 'In the room', item: 'Evidence', qr: 'QR code' };

// Animate the mouth of every host portrait inside root while the host is speaking. Returns a stop function.
export function animateHost(root) {
  let alive = true, last = performance.now();
  const loop = now => {
    if (!alive) return;
    const m = mouth(Math.min(.1, (now - last) / 1000)); last = now;
    const me = isTalking() && m.speaker === 'host';
    root.querySelectorAll('.host-face').forEach(f => {
      f.classList.toggle('talking', me);
      setMouth(f.querySelector('.pface'), me ? m.open : 0);
    });
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return () => { alive = false; };
}
export const hostSay = text => speak(text, HOST.voice, 'host');

export function hostIntroText(c) {
  if (c.phrases?.hostIntro) return c.phrases.hostIntro;  // round 10: each course opens in its own words
  const mins = c.episodes.reduce((n, e) => n + (e.minutes || 6), 0), lead = c.narrator;
  return `Dumelang, I'm ${HOST.name.split(' ')[0]}, your host. This is ${c.title}. ${c.tagline} Your lead on this case is ${lead.name}, ${lower(lead.role)}. ${c.episodes.length} short episodes, about ${mins} minutes in all. Ready? Let's go.`;
}
// The strip on each course page: the host opens the course.
export function hostStrip(c) {
  return `<div class="host-strip panel" id="hostStrip"><div class="host-face">${portrait(HOST)}</div>
    <div class="hs-text"><span class="k">${esc(HOST.name)} · ${esc(HOST.role)}</span><p id="hostLine">${esc(hostIntroText(c))}</p></div>
    <button class="icon-btn" id="hostPlay" aria-label="Play the host's intro" title="Play the intro">${ICONS.play}</button></div>`;
}
export function wireHostStrip(root, c) {
  const btn = root.querySelector('#hostPlay'); if (!btn) return () => {};
  const halt = animateHost(root);
  btn.onclick = () => hostSay(hostIntroText(c));
  // the first time someone opens a course in this browser session, the host introduces it
  const k = 'gs-host-intro:' + c.id;
  let intro = null;  // cleared on leaving, so the intro never starts on the next page
  try { if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); intro = setTimeout(() => { if (root.isConnected !== false && btn.isConnected) hostSay(hostIntroText(c)); }, 900); } } catch { /* ignore */ }
  return () => { clearTimeout(intro); halt(); };
}

// Round 1 shows one message from a spot the fake pair, so it needs a one message title: "Two SMSes from Imali Bank" becomes "SMS from Imali Bank".
const PLURAL = /^(alerts|emails|orders|proofs|pages|requests|extensions|notices|invoices|posts|ins|screens|messages|prompts|logins|confirmations|SMSes)$/;
export function oneTitle(t) {
  if (!/^Two\s/i.test(t || '')) return t || '';
  const words = t.replace(/^Two\s+/i, '').replace(/,\s*two\b.*$/i, '').split(' ');
  const i = words.findIndex(w => PLURAL.test(w));
  if (i >= 0) words[i] = words[i] === 'SMSes' ? 'SMS' : words[i].slice(0, -1);
  const out = words.join(' ');
  return out.charAt(0).toUpperCase() + out.slice(1);
}
// A side that only makes sense next to its pair (data: live false), or is too thin to judge alone, stays out of the show.
const standsAlone = d => d.live !== false && (d.items || []).map(x => x.text || '').join(' ').length >= 60;

// ---------- the show ----------
function pool(courses, track) {
  const mine = courses.filter(c => c.audiences.includes('all') || c.audiences.includes(track));
  const fakes = [], quiz = [];
  for (const c of mine) for (const e of c.episodes) for (const s of e.segments) {
    if (s.t === 'spotfake' && s.left && s.right) for (const side of ['left', 'right']) if (standsAlone(s[side])) fakes.push({ c, s, d: s[side], real: Boolean(s[side].real) });
    if (s.t === 'quiz' && s.options?.length) quiz.push({ c, q: s });
  }
  // balance real and fake so guessing "fake" every time does not win
  const real = shuffle(fakes.filter(f => f.real)), fake = shuffle(fakes.filter(f => !f.real));
  const r1 = shuffle([...real.slice(0, 2), ...fake.slice(0, 2)]);
  const qs = shuffle(quiz), used = new Set();
  const take = n => { const out = []; for (const x of qs) { if (out.length >= n) break; if (used.has(x.q)) continue; used.add(x.q); out.push(x); } return out; };
  return { r1, r2: take(5), r3: take(1)[0] };
}

export function renderLive(app, { user, courses, onExit }) {
  stop();
  let P = pool(courses, user.track || 'all');
  let score = 0, tick = null, keys = null;
  app.innerHTML = `<main class="live"><div class="live-stage">
    <header class="live-top"><a class="btn small ghost" href="#home" id="lvExit">${ICONS.back} Leave the show</a><div class="live-logo"><i class="onair"></i>GOLE <b>LIVE</b></div>
      <div class="live-score" aria-live="polite"><span>Score</span><b id="lvScore">0</b></div></header>
    <div class="live-body"><aside class="live-host"><div class="host-face xl">${portrait(HOST)}</div><b>${esc(HOST.name)}</b><span>${esc(HOST.role)}</span>
      <p class="host-cap" id="lvCap"></p></aside>
      <section class="live-main panel" id="lvMain"></section></div></div></main>`;
  const $ = id => app.querySelector('#' + id), halt = animateHost(app);
  // A double click on Go, Next or a wager must not also answer the question that appears under the pointer.
  let shownAt = 0;
  const main = html => { $('lvMain').innerHTML = html; shownAt = performance.now(); };
  const early = () => performance.now() - shownAt < 320;
  const say = t => { $('lvCap').textContent = t; return hostSay(t); };
  const setScore = v => { score = Math.max(0, Math.round(v)); $('lvScore').textContent = score.toLocaleString('en-ZA'); };
  const clear = () => { if (tick) { clearInterval(tick); tick = null; } if (keys) { removeEventListener('keydown', keys); keys = null; } };
  const onKeys = fn => { if (keys) removeEventListener('keydown', keys); keys = fn; addEventListener('keydown', keys); };

  function intro() {
    const best = extras(user.email).live.best || 0;
    main(`<div class="lv-card"><span class="k">Tonight's show</span><h1>Three rounds. One champion.</h1>
      <ol class="rounds"><li><b>Real or Fake</b><span>Four messages. Call each one.</span></li><li><b>Beat the Clock</b><span>Five questions, twelve seconds each. Faster answers score more.</span></li>
      <li><b>Final Call</b><span>One last question. Wager your points on it.</span></li></ol>
      ${best ? `<p class="dim">Your best so far: <b>${best.toLocaleString('en-ZA')}</b> points.</p>` : ''}
      <button class="btn primary" id="lvGo">Start the show ${ICONS.play}</button></div>`);
    say(`Welcome to Gole Live, where South Africa's sharpest staff test their instincts. I'm ${HOST.name.split(' ')[0]}. Three rounds tonight. Let's see what you've got.`);
    $('lvGo').onclick = () => { if (!early()) round1(0); }; $('lvGo').focus();
  }

  function banner(n, name, line, then) {
    main(`<div class="lv-card banner"><span class="k">Round ${n} of 3</span><h1>${esc(name)}</h1><p>${esc(line)}</p><button class="btn primary" id="lvNext">Go ${ICONS.play}</button></div>`);
    enterScene(); say(`Round ${n}. ${name}. ${line}`); $('lvNext').onclick = () => { if (!early()) then(); }; $('lvNext').focus();
  }

  function round1(i) {
    if (i === 0 && !P.r1.length) return round2(0);
    if (i === 0) return banner(1, 'Real or Fake', 'Four messages landed tonight. Is each one genuine, or a lure?', () => r1Item(0));
    r1Item(i);
  }
  function r1Item(i) {
    clear();
    if (i >= P.r1.length) return round2(0);
    const it = P.r1[i], d = it.d;
    main(`<div class="lv-q"><span class="k">Real or Fake · ${i + 1} of ${P.r1.length} · ${esc(it.c.title)}</span>
      <article class="lv-art"><header><span class="ch">${esc(KIND[it.s.kind] || 'Message')}</span><b>${rich(d.liveTitle || oneTitle(it.s.title))}</b>${d.meta ? `<small>${rich(d.meta)}</small>` : ''}</header>
        <div class="lv-items">${(d.items || []).map(x => `<p>${x.label ? `<b>${esc(x.label)}:</b> ` : ''}${rich(x.text || '')}</p>`).join('')}</div></article>
      <div class="lv-acts"><button class="btn" data-v="real"><span class="key">1</span> Real</button><button class="btn" data-v="fake"><span class="key">2</span> Fake</button></div><div id="lvWhy"></div></div>`);
    say(i === 0 ? 'Here is the first one. Real, or fake?' : ['Next one. What do you think?', 'Look closely at this one.', 'Last one in this round.'][Math.min(2, i - 1)]);
    let answered = false;
    const answer = v => {
      if (answered || early()) return; answered = true;
      clear(); const ok = (v === 'real') === it.real;
      if (ok) setScore(score + 100);
      $('lvMain').querySelectorAll('.lv-acts .btn').forEach(b => { b.disabled = true; if ((b.dataset.v === 'real') === it.real) b.classList.add('right'); else if (b.dataset.v === v) b.classList.add('wrong'); });
      const tell = (d.items || []).find(x => x.flag);
      const why = it.real ? 'This one is genuine. Nothing in it asks you to rush, pay or sign in from a link.' : tell?.why || 'This one is a lure.';
      $('lvWhy').innerHTML = `<div class="lv-why ${ok ? 'ok' : 'bad'}"><b>${ok ? 'Correct, plus 100.' : 'Not this time.'}</b> ${rich(why)}</div><button class="btn primary" id="lvNext">Next ${ICONS.play}</button>`;
      say((ok ? 'Correct! ' : 'Ooh, not this time. ') + why.replace(/`/g, ''));
      shownAt = performance.now(); $('lvNext').onclick = () => { if (!early()) r1Item(i + 1); }; $('lvNext').focus();
    };
    $('lvMain').querySelectorAll('.lv-acts .btn').forEach(b => b.onclick = () => answer(b.dataset.v));
    onKeys(e => { if (e.key === '1') answer('real'); if (e.key === '2') answer('fake'); });
  }

  function round2(i) {
    if (i === 0) return banner(2, 'Beat the Clock', 'Five questions. Twelve seconds each. The faster you answer, the more you score.', () => r2Item(0));
    r2Item(i);
  }
  function r2Item(i) {
    clear();
    if (i >= P.r2.length) return round3();
    const { c, q } = P.r2[i], LIMIT = 12, t0 = Date.now();
    main(`<div class="lv-q"><span class="k">Beat the Clock · ${i + 1} of ${P.r2.length} · ${esc(c.title)}</span>
      <div class="lv-clock"><i id="lvBar"></i><b id="lvSec">${LIMIT}</b></div><h2>${rich(q.q)}</h2>
      <div class="lv-opts">${q.options.map((o, k) => `<button class="btn" data-k="${k}"><span class="key">${k + 1}</span>${rich(o)}</button>`).join('')}</div><div id="lvWhy"></div></div>`);
    say(q.q.replace(/`/g, ''));
    let done = false;
    const answer = k => {
      if (done || (k !== -1 && early())) return; done = true; clear(); stop();
      const left = Math.max(0, LIMIT - (Date.now() - t0) / 1000), ok = k === q.answer, gain = ok ? 50 + Math.round(left * 10) : 0;
      if (ok) setScore(score + gain);
      $('lvMain').querySelectorAll('.lv-opts .btn').forEach(b => { b.disabled = true; if (+b.dataset.k === q.answer) b.classList.add('right'); else if (+b.dataset.k === k) b.classList.add('wrong'); });
      $('lvWhy').innerHTML = `<div class="lv-why ${ok ? 'ok' : 'bad'}"><b>${k === -1 ? 'Time is up.' : ok ? `Correct, plus ${gain}.` : 'Not quite.'}</b> ${rich(q.why || '')}</div><button class="btn primary" id="lvNext">Next ${ICONS.play}</button>`;
      $('lvCap').textContent = ok ? 'Yes! Quick hands.' : k === -1 ? 'Time! The clock waits for no one.' : 'Not quite. Read the why.';
      shownAt = performance.now(); $('lvNext').onclick = () => { if (!early()) r2Item(i + 1); }; $('lvNext').focus();
    };
    tick = setInterval(() => {
      const f = Math.min(1, (Date.now() - t0) / (LIMIT * 1000)), bar = $('lvBar'), sec = $('lvSec');
      if (bar) { bar.style.width = `${(1 - f) * 100}%`; bar.classList.toggle('late', f > .66); } if (sec) sec.textContent = Math.ceil(LIMIT * (1 - f));
      if (f >= 1) answer(-1);
    }, 100);
    $('lvMain').querySelectorAll('.lv-opts .btn').forEach(b => b.onclick = () => answer(+b.dataset.k));
    onKeys(e => { const k = +e.key - 1; if (k >= 0 && k < q.options.length) answer(k); });
  }

  function round3() {
    clear();
    if (!P.r3) return finale();
    const { c, q } = P.r3, opts = [0, .5, 1];
    main(`<div class="lv-card banner"><span class="k">Round 3 of 3</span><h1>Final Call</h1><p>One question from <b>${esc(c.title)}</b>. How much of your ${score.toLocaleString('en-ZA')} points will you wager?</p>
      <div class="lv-wager">${opts.map(o => `<button class="btn ${o === .5 ? 'primary' : ''}" data-w="${o}">${o === 0 ? 'Play it safe (0)' : o === 1 ? `All in (${score.toLocaleString('en-ZA')})` : `Half (${Math.round(score / 2).toLocaleString('en-ZA')})`}</button>`).join('')}</div></div>`);
    say(`Final Call. You have ${score} points. How much will you risk on the last question?`);
    $('lvMain').querySelectorAll('.lv-wager .btn').forEach(b => b.onclick = () => { if (!early()) ask(Math.round(score * +b.dataset.w)); });
    function ask(wager) {
      main(`<div class="lv-q"><span class="k">Final Call · wager ${wager.toLocaleString('en-ZA')} · ${esc(c.title)}</span><h2>${rich(q.q)}</h2>
        <div class="lv-opts">${q.options.map((o, k) => `<button class="btn" data-k="${k}"><span class="key">${k + 1}</span>${rich(o)}</button>`).join('')}</div><div id="lvWhy"></div></div>`);
      say(q.q.replace(/`/g, ''));
      let done = false;
      const answer = k => {
        if (done || early()) return; done = true; clear(); stop();
        const ok = k === q.answer; setScore(score + (ok ? wager : -wager));
        $('lvMain').querySelectorAll('.lv-opts .btn').forEach(b => { b.disabled = true; if (+b.dataset.k === q.answer) b.classList.add('right'); else if (+b.dataset.k === k) b.classList.add('wrong'); });
        $('lvWhy').innerHTML = `<div class="lv-why ${ok ? 'ok' : 'bad'}"><b>${ok ? `Correct, plus ${wager.toLocaleString('en-ZA')}.` : `Wrong, minus ${wager.toLocaleString('en-ZA')}.`}</b> ${rich(q.why || '')}</div><button class="btn primary" id="lvNext">See the final score ${ICONS.play}</button>`;
        $('lvCap').textContent = ok ? 'What a finish!' : 'So close. That is why we practise.';
        shownAt = performance.now(); $('lvNext').onclick = () => { if (!early()) finale(); }; $('lvNext').focus();
      };
      $('lvMain').querySelectorAll('.lv-opts .btn').forEach(b => b.onclick = () => answer(+b.dataset.k));
      onKeys(e => { const k = +e.key - 1; if (k >= 0 && k < q.options.length) answer(k); });
    }
  }

  function finale() {
    clear();
    const before = extras(user.email).live.best || 0, best = saveLive(user.email, score);
    main(`<div class="lv-card banner end"><span class="k">That's the show</span><h1>${score.toLocaleString('en-ZA')} points</h1>
      <p>${best ? (before ? `A new personal best, up from ${before.toLocaleString('en-ZA')}.` : 'Your first Gole Live score is on the board.') : `Your best is still ${before.toLocaleString('en-ZA')}.`} Your best Gole Live score counts towards your points and your team.</p>
      <div class="lv-wager"><button class="btn primary" id="lvAgain">Play again ${ICONS.replay}</button><a class="btn" href="#trophies">See my badges and team</a><a class="btn ghost" href="#home">Back to the queue</a></div></div>`);
    say(best ? `${score} points, a new personal best! Thanks for playing Gole Live. Stay sharp out there.` : `${score} points tonight. Thanks for playing Gole Live. Stay sharp out there.`);
    $('lvAgain').onclick = () => { P = pool(courses, user.track || 'all'); setScore(0); intro(); };
    if (!best && score === 0) toast('Tip: the field notes in each episode hold the answers.');
  }

  function cleanup() { clear(); halt(); stop(); }
  intro();
  return cleanup;
}
