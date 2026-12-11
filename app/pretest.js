// Pre-test: about five minutes, two questions from each episode not yet passed. Get every question for an
// episode right and you test out of it; anything missed stays on your list to play. No hints until the end.
import { esc, rich, ICONS, toast } from './ui.js';

const LIMIT = 300; // seconds
export function pretestPlan(c, progress) {
  const items = [];
  for (const e of c.episodes) {
    if (progress.get(`${c.id}/${e.id}`)?.passed) continue;
    const qs = e.segments.filter(s => s.t === 'quiz');
    qs.slice(0, 2).forEach((q, i) => items.push({ e, i, q }));
  }
  return items;
}

export function openPretest(c, { progress, api, onDone }) {
  const items = pretestPlan(c, progress);
  if (!items.length) return toast('Nothing to test out of: you have passed every episode.');
  const eps = [...new Set(items.map(x => x.e))];
  const d = document.createElement('dialog'); d.className = 'kit-dlg panel pretest';
  d.innerHTML = `<button class="icon-btn kit-x" aria-label="Close">${ICONS.close}</button><div id="ptBody"></div>`;
  document.body.appendChild(d); d.showModal();
  const body = d.querySelector('#ptBody'), answers = new Array(items.length).fill(-1);
  let pos = 0, t0 = 0, timer = null, finished = false;
  const close = () => d.close();
  d.querySelector('.kit-x').onclick = close;
  // number keys pick an answer, like the labels on the buttons say
  const onKey = e => { const b = body.querySelectorAll('.lv-opts .btn')[+e.key - 1]; if (b && !e.repeat && !e.metaKey && !e.ctrlKey) b.click(); };
  d.addEventListener('keydown', onKey);
  d.addEventListener('close', () => { if (timer) clearInterval(timer); timer = null; d.remove(); });

  body.innerHTML = `<span class="k">Pre-test · about 5 minutes</span><h2>Already know ${esc(c.title)}?</h2>
    <p>${items.length} questions from the ${eps.length} episode${eps.length > 1 ? 's' : ''} you have not passed yet. Get every question for an episode right and you skip it. Anything you miss stays on your list.</p>
    <ul class="pt-rules"><li>You have five minutes in total.</li><li>No hints until the end, like a real test.</li><li>Your organisation sees that you tested out, and of which episodes.</li></ul>
    <div class="clip-acts"><button class="btn primary" id="ptGo">Start the pre-test ${ICONS.play}</button><button class="btn ghost" id="ptNo">Not now</button></div>`;
  body.querySelector('#ptNo').onclick = close;
  body.querySelector('#ptGo').onclick = () => { t0 = Date.now(); timer = setInterval(clock, 250); show(); };
  body.querySelector('#ptGo').focus();

  function clock() {
    const left = Math.max(0, LIMIT - (Date.now() - t0) / 1000), el = d.querySelector('#ptClock');
    if (el) { el.textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`; el.classList.toggle('late', left < 60); }
    if (left <= 0) submit();
  }
  function show() {
    const it = items[pos];
    body.innerHTML = `<div class="pt-top"><span class="k">Question ${pos + 1} of ${items.length} · ${esc(it.e.title)}</span><b id="ptClock" class="pt-clock">5:00</b></div>
      <div class="tbar"><i style="width:${pos / items.length * 100}%"></i></div><h2>${rich(it.q.q)}</h2>
      <div class="lv-opts">${it.q.options.map((o, k) => `<button class="btn ${answers[pos] === k ? 'chosen' : ''}" data-k="${k}"><span class="key">${k + 1}</span>${rich(o)}</button>`).join('')}</div>
      <div class="clip-acts">${pos ? `<button class="btn ghost" id="ptBack">${ICONS.back} Back</button>` : ''}<span style="flex:1"></span><button class="btn primary" id="ptNext" ${answers[pos] < 0 ? 'disabled' : ''}>${pos === items.length - 1 ? 'Finish' : 'Next'} ${ICONS.play}</button></div>`;
    clock();
    body.querySelectorAll('.lv-opts .btn').forEach(b => b.onclick = () => { answers[pos] = +b.dataset.k; body.querySelectorAll('.lv-opts .btn').forEach(x => x.classList.toggle('chosen', x === b)); body.querySelector('#ptNext').disabled = false; });
    body.querySelector('#ptBack')?.addEventListener('click', () => { pos--; show(); });
    body.querySelector('#ptNext').onclick = () => { if (pos === items.length - 1) submit(); else { pos++; show(); } };
  }
  async function submit() {
    if (finished || !d.isConnected) return; finished = true; clearInterval(timer); timer = null;
    const active = Math.round((Date.now() - t0) / 1000);
    const results = eps.map(e => { const mine = items.map((x, n) => ({ x, n })).filter(({ x }) => x.e === e); return { episodeId: e.id, asked: mine.map(({ x }) => x.i), answers: mine.map(({ n }) => answers[n]), activeSec: Math.round(active / eps.length) }; });
    body.innerHTML = '<p class="dim">Marking…</p>';
    try {
      const { results: out } = await api.testOut(c.id, results), skipped = out.filter(r => r.passed);
      body.innerHTML = `<span class="k">Pre-test result</span><h2>${skipped.length ? `You tested out of ${skipped.length} episode${skipped.length > 1 ? 's' : ''}` : 'Play the episodes to learn this one'}</h2>
        <ul class="pt-res">${out.map(r => { const e = eps.find(x => x.id === r.episodeId); return `<li class="${r.passed ? 'ok' : ''}">${r.passed ? ICONS.check : '•'}<div><b>${esc(e.title)}</b><span>${r.right} of ${r.of} right · ${r.passed ? 'skipped, marked as passed' : 'still on your list'}</span></div></li>`; }).join('')}</ul>
        <details class="pt-review"><summary>See the answers</summary>${items.map((it, n) => `<div class="${answers[n] === it.q.answer ? 'ok' : 'bad'}"><p><b>${rich(it.q.q)}</b></p><p>Your answer: ${answers[n] < 0 ? 'none' : rich(it.q.options[answers[n]])}. Right answer: ${rich(it.q.options[it.q.answer])}.</p><p class="dim">${rich(it.q.why || '')}</p></div>`).join('')}</details>
        <div class="clip-acts"><button class="btn primary" id="ptDone">Back to the course</button></div>`;
      body.querySelector('#ptDone').onclick = close;
      await onDone?.();
    } catch (e) { body.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }
}
