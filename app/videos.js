// Real short videos for each course, from public YouTube channels run by government cyber security agencies.
// They play in YouTube's own privacy-enhanced player (youtube-nocookie.com), which loads only when the learner presses play.
// Nothing is downloaded or rehosted. Courses with no good public match keep their captioned clip only.
const CISA = 'CISA (US Cybersecurity and Infrastructure Security Agency)';
const GCS = 'Get Cyber Safe (Communications Security Establishment Canada)';

export const VIDEOS = {
  phishing: [{ id: 'sg0kQYvTlnc', title: 'How to avoid phishing', by: CISA }, { id: 'y-90nP6fZbY', title: "Phishing: don't take the bait", by: GCS }],
  'voice-sms': [{ id: 'yEIzO2S2tT4', title: 'Multi-factor authentication', by: GCS }],
  passwords: [{ id: 'XXrbut5xRbE', title: 'How to make strong passwords', by: CISA }, { id: 'YeUFL3GTFT0', title: 'Creating a strong password', by: GCS }],
  ransomware: [{ id: 'hpxDF1Cpx68', title: 'Malware and ransomware', by: GCS }],
  remote: [{ id: 'Mxt7F-OUWXE', title: 'Working and networking online', by: GCS }],
  mobile: [{ id: '07mhamymCFI', title: 'Secure your devices', by: GCS }],
  web: [{ id: 'zCcX6aSXcLI', title: 'How to update software', by: CISA }],
  cloud: [{ id: 'QWwaidg3AtY', title: 'How to turn on MFA', by: CISA }],
  engineering: [{ id: 'SSzxjr5ZjDg', title: 'Credential stuffing', by: GCS }],
  incident: [{ id: 'JlQovysQBn0', title: 'Recognise and report phishing', by: CISA }]
};

const X = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PLAY = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="rgba(6,18,42,.78)" stroke="#e9f1ff" stroke-width="2"/><path d="M19 15.5v17l14-8.5z" fill="#e9f1ff"/></svg>';

// The watch block on a course page: one large player, and any other videos as smaller choices beside it.
export function watchBlock(courseId) {
  const list = VIDEOS[courseId]; if (!list?.length) return '';
  return `<section class="watchv" aria-labelledby="watchvH"><h2 id="watchvH">Watch first</h2>
    <div class="vid-main" id="vidMain">${thumb(list[0], 0)}</div>
    <p class="vid-credit" id="vidCredit">${credit(list[0])}</p>
    ${list.length > 1 ? `<div class="vid-more" id="vidMore">${list.slice(1).map(v => thumb(v, 1)).join('')}</div>` : ''}</section>`;
}
const thumb = (v, i) => `<button type="button" class="vid-face ${i ? 'alt' : ''}" data-vid="${X(v.id)}" aria-label="Play the video ${X(v.title)}, from ${X(v.by)}">
      <img src="https://i.ytimg.com/vi/${X(v.id)}/hqdefault.jpg" alt="" loading="lazy" width="480" height="360">${PLAY}<span class="vid-t">${X(v.title)}</span></button>`;
const credit = v => `From ${X(v.by)} on YouTube. <a href="https://www.youtube.com/watch?v=${X(v.id)}" target="_blank" rel="noopener">Open on YouTube</a>`;

export function wireWatch(root, courseId) {
  const list = VIDEOS[courseId]; if (!list?.length) return;
  const main = root.querySelector('#vidMain'), cred = root.querySelector('#vidCredit');
  const play = id => {
    const v = list.find(x => x.id === id);
    main.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${X(id)}?autoplay=1&rel=0&cc_load_policy=1&modestbranding=1" title="${X(v.title)}"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    cred.innerHTML = credit(v);
    const more = root.querySelector('#vidMore');
    if (more) { more.innerHTML = list.filter(x => x.id !== id).map(x => thumb(x, 1)).join(''); wire(more); }
  };
  const wire = el => el.querySelectorAll('.vid-face').forEach(b => b.addEventListener('click', () => play(b.dataset.vid)));
  wire(root.querySelector('.watchv') || root);
}
