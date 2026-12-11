import { stop as stopVoice } from './narrator.js';
// Real videos for every course, from news broadcasters, government cyber security agencies and security firms on YouTube.
// They play in YouTube's own privacy-enhanced player (youtube-nocookie.com), which loads only when the learner presses play.
// Nothing is downloaded or rehosted. Each video is credited to its channel and links back to YouTube.
// sa: true marks a South African story or a video about South African law.
const CISA = 'CISA, US Cybersecurity and Infrastructure Security Agency';
const GCS = 'Get Cyber Safe, Government of Canada';
const SABC = 'SABC News';

export const VIDEOS = {
  phishing: [
    { id: 'sg0kQYvTlnc', title: 'How to avoid phishing', by: CISA, note: 'The four signs that give most phishing emails away.' },
    { id: 'y-90nP6fZbY', title: "Phishing: don't take the bait", by: GCS, note: 'What to check before you click a link or open a file.' }],
  'voice-sms': [
    { id: 'ejvt81eaTKo', title: 'SIM swap fraud on the rise in SA', by: SABC, sa: true, note: 'How fraudsters take over a number and then the bank account behind it.' },
    { id: 'KmMHl8DjTFs', title: 'SIM swap fraud: how criminals hijack your phone', by: 'News24', sa: true, note: 'The warning signs when your phone suddenly loses signal.' },
    { id: 'yEIzO2S2tT4', title: 'Multi-factor authentication', by: GCS, note: 'Why a second step stops most account takeovers.' }],
  passwords: [
    { id: 'XXrbut5xRbE', title: 'How to make strong passwords', by: CISA, note: 'Long passphrases beat clever symbols.' },
    { id: 'YeUFL3GTFT0', title: 'Creating a strong password', by: GCS, note: 'One password per account, kept in a manager.' }],
  ransomware: [
    { id: 'k6Xhju4nIqM', title: 'South Africa ports paralysed by cyber attack struggle to recover', by: 'Africanews', sa: true, note: 'The 2021 Transnet attack, and what a stopped business looks like.' },
    { id: 'hpxDF1Cpx68', title: 'Malware and ransomware', by: GCS, note: 'How ransomware gets in, and the habits that keep it out.' }],
  physical: [
    { id: '88VS4SOHm70', title: 'Tailgating and piggybacking risks in the office', by: 'Cybersecurity Tutorials', note: 'The polite door hold that lets an intruder in.' },
    { id: '5GLNKHJCSkg', title: 'Understanding the insider threat', by: 'US Department of Homeland Security', note: 'Spotting the behaviour that comes before a breach from inside.' }],
  remote: [
    { id: 'Mxt7F-OUWXE', title: 'Working and networking online', by: GCS, note: 'Home Wi-Fi, shared spaces and public networks.' }],
  popia: [
    { id: 'Vl9DggyYGWk', title: 'POPI explained in less than three minutes', by: 'Polokwane Review Observer', sa: true, note: 'The Act in plain words: what counts as personal information.' },
    { id: 'WzK_nyMecns', title: 'South Africa privacy explained: your guide to POPIA', by: 'Clym', sa: true, note: 'The eight conditions and what a breach means for a company.' }],
  mobile: [
    { id: '07mhamymCFI', title: 'Secure your devices', by: GCS, note: 'Updates, screen locks and the apps you really need.' },
    { id: 'KmMHl8DjTFs', title: 'SIM swap fraud: how criminals hijack your phone', by: 'News24', sa: true, note: 'Your number is the key to your banking app.' }],
  web: [
    { id: 'zCcX6aSXcLI', title: 'How to update software', by: CISA, note: 'Most web attacks use holes that an update already fixed.' }],
  cloud: [
    { id: 'QWwaidg3AtY', title: 'How to turn on MFA', by: CISA, note: 'The single setting that protects a Microsoft 365 account most.' }],
  ai: [
    { id: 'kqYSIU70N68', title: 'Lloyds Bank logged into using an AI voice', by: 'Motherboard', note: 'A cloned voice gets past a bank voice check in minutes.' },
    { id: 'wdFJrrUL3UQ', title: 'A new wave of bank scams is hitting South Africa', by: SABC, sa: true, note: 'How scam calls are getting more convincing locally.' }],
  'social-insider': [
    { id: 'NWH8bsVf1TI', title: 'How to protect your privacy on social media', by: 'KVUE News', note: 'What a stranger learns from your public posts.' },
    { id: '5GLNKHJCSkg', title: 'Understanding the insider threat', by: 'US Department of Homeland Security', note: 'Warning signs, and why reporting them protects a colleague too.' }],
  leaders: [
    { id: 'k6Xhju4nIqM', title: 'South Africa ports paralysed by cyber attack struggle to recover', by: 'Africanews', sa: true, note: 'What a national incident costs, told from the top.' },
    { id: 'zu4f0-SyV7E', title: 'BEC, explained', by: 'Group-IB', note: 'Why executives are the name fraudsters sign with.' }],
  finance: [
    { id: 'ttAWfFrKl8M', title: 'SA banking sector facing growing fraud crisis', by: SABC, sa: true, note: 'The size of the problem South African banks report.' },
    { id: 'zu4f0-SyV7E', title: 'BEC, explained', by: 'Group-IB', note: 'The fake invoice and the changed bank details, step by step.' }],
  engineering: [
    { id: 'SSzxjr5ZjDg', title: 'Credential stuffing', by: GCS, note: 'Why one leaked password opens many systems.' }],
  sales: [
    { id: 'SZjQiTQ_MEU', title: 'Verify banking details before you pay', by: 'Lydia and Andre Vorster, eXp Realty', note: 'A deal-closing scam: new bank details arrive by email.' },
    { id: 'WzK_nyMecns', title: 'South Africa privacy explained: your guide to POPIA', by: 'Clym', sa: true, note: 'What you may and may not do with customer data.' }],
  marketing: [
    { id: 'uk0vlgQBYE8', title: 'Cyber security experts on protecting your social media', by: 'FOX Carolina News', note: 'Locking down the accounts that speak for your brand.' },
    { id: 'NWH8bsVf1TI', title: 'How to protect your privacy on social media', by: 'KVUE News', note: 'Settings that stop impersonators copying you.' }],
  incident: [
    { id: 'wdFJrrUL3UQ', title: 'A new wave of bank scams is hitting South Africa', by: SABC, sa: true, note: 'Why the first call to the bank matters most.' },
    { id: 'JlQovysQBn0', title: 'Recognise and report phishing', by: CISA, note: 'Reporting fast turns one victim into a warning for everyone.' }]
};

const X = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SEEN_KEY = 'gole.seen.videos';
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const markSeen = id => { try { const s = seen(); s.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* private mode */ } };
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';

// The briefing reel on a course page: a screen that stays dark until the learner picks a tape,
// and a strip of tapes underneath, one per video, each with its source and why it is worth watching.
export function watchBlock(courseId) {
  const list = VIDEOS[courseId]; if (!list?.length) return '';
  const s = seen(), local = list.filter(v => v.sa).length;
  return `<section class="reel" aria-labelledby="reelH">
    <header class="reel-h"><h2 id="reelH">See it happen for real</h2>
      <p>${list.length === 1 ? 'One short video' : `${list.length} short videos`} from ${local ? 'South African newsrooms and ' : ''}security agencies. Watch before episode one.</p></header>
    <div class="reel-screen" id="reelScreen" hidden></div>
    <ul class="reel-tapes" id="reelTapes">${list.map((v, i) => tape(v, s.has(v.id))).join('')}</ul></section>`;
}
const tape = (v, done) => `<li><button type="button" class="tape${done ? ' seen' : ''}" data-vid="${X(v.id)}" aria-label="Play ${X(v.title)}, from ${X(v.by)}${done ? ', watched' : ''}">
    <span class="tape-pic"><img src="https://i.ytimg.com/vi/${X(v.id)}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180"><span class="tape-play">${PLAY}</span>${v.sa ? '<span class="tape-sa">South Africa</span>' : ''}</span>
    <span class="tape-txt"><b>${X(v.title)}</b><span class="tape-note">${X(v.note || '')}</span><span class="tape-by">${X(v.by)}${done ? '<span class="tape-done"> · watched</span>' : ''}</span></span></button></li>`;

export function wireWatch(root, courseId) {
  const list = VIDEOS[courseId]; if (!list?.length) return;
  const screen = root.querySelector('#reelScreen'), tapes = root.querySelector('#reelTapes');
  if (!screen || !tapes) return;
  const play = id => {
    const v = list.find(x => x.id === id); if (!v) return;
    stopVoice();  // the host or a character must not talk over the video
    screen.hidden = false;
    screen.innerHTML = `<div class="reel-frame"><iframe src="https://www.youtube-nocookie.com/embed/${X(id)}?autoplay=1&playsinline=1&rel=0&cc_load_policy=1&modestbranding=1" title="${X(v.title)}"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
      <div class="reel-cap"><p><b>${X(v.title)}</b> <span>From ${X(v.by)} on YouTube.</span> <a href="https://www.youtube.com/watch?v=${X(id)}" target="_blank" rel="noopener">Open on YouTube</a></p>
      <button type="button" class="btn small" id="reelClose">Close video</button></div>`;
    tapes.querySelectorAll('.tape').forEach(b => { const on = b.dataset.vid === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    markSeen(id);
    const btn = [...tapes.querySelectorAll('.tape')].find(b => b.dataset.vid === id);
    if (btn && !btn.classList.contains('seen')) { btn.classList.add('seen'); btn.querySelector('.tape-by')?.insertAdjacentHTML('beforeend', '<span class="tape-done"> · watched</span>'); }
    screen.querySelector('#reelClose').onclick = () => { screen.hidden = true; screen.innerHTML = ''; tapes.querySelectorAll('.tape').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); }); btn?.focus(); };
    screen.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  tapes.querySelectorAll('.tape').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => play(b.dataset.vid)); });
}
