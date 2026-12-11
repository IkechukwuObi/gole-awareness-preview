// Course sets: what makes each room teach its own course. Topic set pieces (a mail flow wall for phishing, a call
// queue board and headset desks for the call centre, compactus archives and a shredder for POPIA, a payment run
// board for finance ...), the props the episodes click on that the old kit could not show (speed gates, a reception
// counter, a key safe, a records cabinet, a laptop bag), and what the wall screens show. All procedural and batched:
// one draw call per object and finish. Nothing here moves a game prop; set pieces only go where the floor is free.
import * as THREE from 'three';
import { VC, canvasTex, texturedPlane, mix, car, minibus, pendant as pendantLight, menuTexture, softbox as softboxLight, neonTexture, nocBench } from './interior.js';

const small = () => matchMedia('(pointer: coarse)').matches;
const memo = new Map();
// Phones get the big pictures (wall screens, posters, notice boards) at half resolution: a quarter of the memory.
function art(key, w, h, draw, half = w >= 512) {
  const s = half && small() ? .5 : 1;
  if (!memo.has(key)) memo.set(key, canvasTex(Math.round(w * s), Math.round(h * s), (x) => { if (s !== 1) x.scale(s, s); draw(x, w, h); }));
  return memo.get(key);
}
const FONT = 'Inter, Arial, sans-serif';
function fitText(x, text, maxW, size, weight = 700) { let s = size; x.font = `${weight} ${s}px ${FONT}`; while (x.measureText(text).width > maxW && s > 10) { s -= 2; x.font = `${weight} ${s}px ${FONT}`; } return s; }
function header(x, w, title, accent, bg = '#0d1d38') {
  x.fillStyle = bg; x.fillRect(0, 0, w, 64); x.fillStyle = accent; x.fillRect(0, 64, w, 4);
  x.fillStyle = '#e8f0ff'; fitText(x, title, w - 140, 34); x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(title, 24, 33);
  x.fillStyle = '#34d399'; x.beginPath(); x.arc(w - 30, 32, 9, 0, 7); x.fill(); x.textBaseline = 'alphabetic';
}
// What a wall display shows (data.js: a wallscreen's options.screen). 1024 x 576, drawn once and shared.
export function screenArt(kind, label = '', accent = '#03d9cc') {
  return art(`screen-${kind}-${label}-${accent}`, 1024, 576, (x, w, h) => {
    x.fillStyle = '#071226'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(80,140,220,.10)'; for (let i = 0; i < w; i += 48) { x.beginPath(); x.moveTo(i, 68); x.lineTo(i, h); x.stroke(); }
    const S = SCREENS[kind] || SCREENS.label; S(x, w, h, label, accent);
  });
}
const SCREENS = {
  label(x, w, h, label, accent) { header(x, w, label || 'GOLE', accent); x.fillStyle = '#e8f0ff'; fitText(x, label, w - 120, 120, 800); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, w / 2, h / 2 + 30); },
  // phishing: the mail flow funnel for today, and what staff reported
  mailflow(x, w, h, label, accent) {
    header(x, w, 'Mail flow · Mopani Agri · today', accent);
    const st = [['Received', '12 480', '#4ba6ff', 1], ['Spam blocked', '7 912', '#5b6f8f', .63], ['Malware stopped', '64', '#ff4a5c', .3], ['Held in quarantine', '311', '#ffb020', .4], ['Delivered', '4 193', '#34d399', .5]];
    st.forEach(([a, b, c, f], i) => { const y = 110 + i * 82; x.fillStyle = c; x.fillRect(40, y, 560 * f, 56); x.fillStyle = '#e8f0ff'; x.font = `700 26px ${FONT}`; x.textAlign = 'left'; x.fillText(a, 56, y + 37); x.textAlign = 'right'; x.font = `800 32px ${FONT}`; x.fillText(b, 980 - 340, y + 38); });
    x.textAlign = 'left'; x.fillStyle = '#0d1d38'; x.fillRect(690, 100, 300, 420); x.fillStyle = '#9cc4ff'; x.font = `700 24px ${FONT}`; x.fillText('Reported by staff', 710, 140);
    x.fillStyle = '#e8f0ff'; x.font = `800 96px ${FONT}`; x.fillText('23', 710, 250); x.font = `600 20px ${FONT}`; x.fillStyle = '#9fb6d8';
    ['SARS eFiling refund (fake)', 'Parcel fee R19,50 (fake)', 'Supplier bank change (fake)', 'Payslip ready (genuine)'].forEach((t, i) => { x.fillStyle = i === 3 ? '#34d399' : '#ffb020'; x.fillRect(710, 300 + i * 50, 10, 28); x.fillStyle = '#dbe6f8'; x.fillText(t, 732, 322 + i * 50); });
  },
  // call centre queue board
  queue(x, w, h, label, accent) {
    header(x, w, 'Service desk · Queue 04', accent);
    const tiles = [['Calls waiting', '7', '#ffb020'], ['Longest wait', '02:14', '#ff4a5c'], ['Agents free', '4 / 12', '#34d399'], ['Answered in 30 s', '87%', '#4ba6ff']];
    tiles.forEach(([a, b, c], i) => { const tx = 30 + (i % 2) * 492, ty = 96 + Math.floor(i / 2) * 190; x.fillStyle = '#0d1d38'; x.fillRect(tx, ty, 470, 170); x.fillStyle = '#9fb6d8'; x.font = `600 28px ${FONT}`; x.textAlign = 'left'; x.fillText(a, tx + 22, ty + 46); x.fillStyle = c; x.font = `800 84px ${FONT}`; x.fillText(b, tx + 22, ty + 140); });
    x.fillStyle = '#ffb020'; x.fillRect(0, h - 76, w, 76); x.fillStyle = '#071226'; x.font = `700 30px ${FONT}`; x.fillText('We never ask for OTPs, PINs or remote access on a call. Verify on a known number.', 24, h - 28);
  },
  // finance: the payment run and its cut off
  paymentrun(x, w, h, label, accent) {
    header(x, w, 'Payment run · 14:00 · cut off in 01:42', accent);
    x.font = `700 24px ${FONT}`; x.fillStyle = '#9cc4ff'; x.textAlign = 'left'; ['Batch', 'Suppliers', 'Value', 'Approvals'].forEach((t, i) => x.fillText(t, [30, 250, 520, 760][i], 110));
    [['Creditors A', '41', 'R 2 184 300', '2 of 2', '#34d399'], ['Creditors B', '17', 'R 940 115', '1 of 2', '#ffb020'], ['Payroll top up', '3', 'R 61 500', '2 of 2', '#34d399'], ['Bushveld Steel', '1', 'R 184 300', 'HOLD', '#ff4a5c']]
      .forEach(([a, b, c, d, col], i) => { const y = 160 + i * 70; x.fillStyle = i % 2 ? '#0b1a33' : '#0d1d38'; x.fillRect(20, y - 40, w - 40, 62); x.fillStyle = '#dbe6f8'; x.font = `600 26px ${FONT}`; x.fillText(a, 30, y); x.fillText(b, 250, y); x.fillText(c, 520, y); x.fillStyle = col; x.font = `800 26px ${FONT}`; x.fillText(d, 760, y); });
    x.fillStyle = '#ff4a5c'; x.fillRect(0, h - 76, w, 76); x.fillStyle = '#fff'; x.font = `700 28px ${FONT}`; x.fillText('Changed banking details: call back on the number in the vendor master. Two approvers.', 24, h - 28);
  },
  // sales: pipeline by stage
  pipeline(x, w, h, label, accent) {
    header(x, w, 'Pipeline · Q1 · R 48.2 m', accent);
    [['Qualified', 18.4], ['Proposal', 14.1], ['Negotiation', 9.6], ['Verbal', 4.3], ['Closed won', 1.8]].forEach(([a, v], i) => { const y = 100 + i * 82, bw = v / 18.4 * 640; x.fillStyle = mix(accent, '#1e6fd9', i / 5); x.fillRect(300, y, bw, 56); x.fillStyle = '#dbe6f8'; x.font = `600 28px ${FONT}`; x.textAlign = 'right'; x.fillText(a, 280, y + 38); x.textAlign = 'left'; x.fillStyle = '#fff'; x.font = `800 28px ${FONT}`; x.fillText(`R ${v} m`, 316, y + 38); });
    x.fillStyle = '#ffb020'; x.font = `700 24px ${FONT}`; x.fillText('New RFQ: eKhaya Metro · "compliance fee" requested · verify the buyer', 30, h - 30);
  },
  crm(x, w, h, label, accent) {
    header(x, w, 'CRM · Account notes', accent);
    x.font = `600 26px ${FONT}`; x.textAlign = 'left';
    [['Renewal call, 12 Feb', '#dbe6f8'], ['Card: 4111 **** **** 1111  (masked)', '#34d399'], ['Old note, 2023: card 5520 8812 4410 7731', '#ff4a5c'], ['ID number in notes: 8801015800085', '#ff4a5c'], ['Next step: send quote by Friday', '#dbe6f8']].forEach(([t, c], i) => { x.fillStyle = '#0d1d38'; x.fillRect(30, 96 + i * 86, w - 60, 70); x.fillStyle = c; x.fillText(t, 50, 140 + i * 86); });
  },
  // engineering: the CI pipeline and a failed secret scan
  build(x, w, h, label, accent) {
    header(x, w, 'payments-api · main · build #1842', accent);
    const st = [['Build', 'ok'], ['Unit tests', 'ok'], ['Dependency audit', 'ok'], ['Secret scan', 'fail'], ['Deploy to staging', 'wait']];
    st.forEach(([a, s], i) => { const x0 = 40 + i * 192, c = s === 'ok' ? '#34d399' : s === 'fail' ? '#ff4a5c' : '#5b6f8f'; x.fillStyle = c; x.fillRect(x0, 120, 170, 120); x.fillStyle = '#071226'; x.font = `800 22px ${FONT}`; x.textAlign = 'center'; x.fillText(a, x0 + 85, 170); x.font = `800 30px ${FONT}`; x.fillText(s === 'ok' ? 'PASS' : s === 'fail' ? 'FAIL' : '...', x0 + 85, 215); if (i < 4) { x.fillStyle = '#5b6f8f'; x.fillRect(x0 + 170, 176, 22, 8); } });
    x.textAlign = 'left'; x.font = `600 24px ${FONT}`; x.fillStyle = '#ff4a5c'; x.fillText('secret-scan: live key pattern in src/config/pay.ts:14 (sk_live_...)', 40, 310);
    x.fillStyle = '#9fb6d8'; ['Revoke and rotate first, then clean the history', 'Who can see this repo? 14 people, 2 outside contractors', 'Dependency axois 1.7.9 blocked: not the real package'].forEach((t, i) => x.fillText('•  ' + t, 40, 370 + i * 50));
  },
  // marketing: the brand's social page, with an impersonator in the replies
  social(x, w, h, label, accent) {
    header(x, w, `${label || '@ilangasa'} · 48.2k followers`, accent);
    for (let i = 0; i < 3; i++) { const x0 = 30 + i * 330; x.fillStyle = '#0d1d38'; x.fillRect(x0, 96, 310, 300); x.fillStyle = [mix(accent, '#ffffff', .3), '#f5b942', '#4ba6ff'][i]; x.fillRect(x0 + 14, 110, 282, 170); x.fillStyle = '#dbe6f8'; x.font = `600 22px ${FONT}`; x.textAlign = 'left'; x.fillText(['Black Friday is coming', 'We are hiring in Mbombela', 'Meet the team'][i], x0 + 16, 320); x.fillStyle = '#9fb6d8'; x.fillText(['1.2k likes', '864 likes', '402 likes'][i], x0 + 16, 360); }
    x.fillStyle = '#ff4a5c'; x.fillRect(30, 420, w - 60, 120); x.fillStyle = '#fff'; x.font = `700 26px ${FONT}`; x.fillText('Reply from "Ilanga Customer Care" (not us): DM your ID and card for the prize', 50, 470); x.font = `600 22px ${FONT}`; x.fillText('Report the account · warn customers · never ask for card details in DMs', 50, 512);
  },
  // AI lab: a live video call, one tile is the "CEO"
  videocall(x, w, h, label, accent) {
    x.fillStyle = '#10141c'; x.fillRect(0, 0, w, h);
    const tiles = [['Sipho Ndlovu (CEO)', '#6b4a3a'], ['Ayesha Patel', '#8a5a3c'], ['Werner Pienaar', '#e0b89a'], ['You', '#3e2416']];
    tiles.forEach(([n, skin], i) => {
      const tx = 16 + (i % 2) * 504, ty = 16 + Math.floor(i / 2) * 272, tw = 488, th = 256;
      x.fillStyle = ['#2c3a4f', '#33424f', '#2f3b33', '#3a3340'][i]; x.fillRect(tx, ty, tw, th);
      x.fillStyle = '#1b2230'; x.beginPath(); x.ellipse(tx + tw / 2, ty + th + 30, 130, 120, 0, Math.PI, 0); x.fill();
      x.fillStyle = skin; x.beginPath(); x.ellipse(tx + tw / 2, ty + 110, 54, 66, 0, 0, 7); x.fill();
      x.fillStyle = '#111'; x.beginPath(); x.ellipse(tx + tw / 2, ty + 62, 56, 30, 0, Math.PI, 0); x.fill();
      x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(tx + 10, ty + th - 44, 300, 34); x.fillStyle = '#fff'; x.font = `600 22px ${FONT}`; x.textAlign = 'left'; x.fillText(n, tx + 20, ty + th - 20);
      if (i === 0) { x.strokeStyle = accent; x.lineWidth = 6; x.strokeRect(tx + 3, ty + 3, tw - 6, th - 6); }
    });
    x.fillStyle = '#ff4a5c'; x.fillRect(w - 130, 24, 104, 36); x.fillStyle = '#fff'; x.font = `800 22px ${FONT}`; x.fillText('LIVE', w - 108, 50);
  },
  // web: search results with a sponsored fake on top
  search(x, w, h, label, accent) {
    x.fillStyle = '#f7f8fa'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 90);
    x.strokeStyle = '#c9d2de'; x.lineWidth = 3; x.strokeRect(40, 22, 700, 48); x.fillStyle = '#333'; x.font = `500 26px ${FONT}`; x.textAlign = 'left'; x.fillText('pdf converter free download', 60, 56);
    const res = [['Sponsored', 'pdf-convert-pro.top', 'Free PDF Converter: download now', '#ff4a5c'], ['', 'www.adobe.com', 'Convert PDF files online', '#1a7f37'], ['', 'smallpdf.com', 'PDF tools in your browser', '#1a7f37']];
    res.forEach(([tag, dom, title, c], i) => { const y = 140 + i * 140; if (tag) { x.fillStyle = '#fff1d6'; x.fillRect(30, y - 34, w - 60, 128); x.fillStyle = '#b06a00'; x.font = `700 20px ${FONT}`; x.fillText(tag, 50, y - 8); } x.fillStyle = c; x.font = `500 22px ${FONT}`; x.fillText(dom, 50, y + 22); x.fillStyle = '#1a0dab'; x.font = `600 30px ${FONT}`; x.fillText(title, 50, y + 62); });
  },
  // web: how to read an address
  https(x, w, h, label, accent) {
    header(x, w, 'Read the address, not the padlock', accent);
    x.fillStyle = '#ffffff'; x.fillRect(30, 130, w - 60, 90); x.font = `600 34px ${FONT}`; x.textAlign = 'left';
    const parts = [['https://', '#5b6f8f'], ['login.imali-bank.co.za', '#5b6f8f'], ['.verify-now.click', '#d6342c'], ['/secure', '#5b6f8f']]; let px = 50;
    for (const [t, c] of parts) { x.fillStyle = c; x.fillText(t, px, 188); px += x.measureText(t).width; }
    x.fillStyle = '#d6342c'; x.fillRect(50 + x.measureText('https://login.imali-bank.co.za').width, 228, x.measureText('.verify-now.click').width, 8);
    x.fillStyle = '#e8f0ff'; x.font = `600 28px ${FONT}`; ['The real site is the name just before the first single slash', 'Here that is verify-now.click, not Imali Bank', 'The padlock only means the line is encrypted'].forEach((t, i) => x.fillText('•  ' + t, 50, 320 + i * 64));
  },
  // leaders: the board pack on screen
  results(x, w, h, label, accent) {
    header(x, w, 'Q4 results · board pack · CONFIDENTIAL', accent);
    [62, 71, 68, 84].forEach((v, i) => { x.fillStyle = i === 3 ? accent : '#1e6fd9'; x.fillRect(80 + i * 150, 500 - v * 4.4, 100, v * 4.4); x.fillStyle = '#9fb6d8'; x.font = `600 22px ${FONT}`; x.textAlign = 'center'; x.fillText(['Q1', 'Q2', 'Q3', 'Q4'][i], 130 + i * 150, 535); });
    x.textAlign = 'left'; x.fillStyle = '#dbe6f8'; x.font = `600 26px ${FONT}`; ['Gross written premium +9%', 'Claims ratio 61%', 'Payments over R1m: dual approval', 'Acquisition: under NDA'].forEach((t, i) => x.fillText('•  ' + t, 680, 160 + i * 70));
  },
  // ransomware: the SIEM alerts and the depot status
  alerts(x, w, h, label, accent) {
    header(x, w, 'ALERTS · Karoo Logistics · Gqeberha depot', '#ff4a5c', '#2a0d14');
    [['23:41', 'Mass file rename on FS01 (.locked)', '#ff4a5c'], ['23:39', 'Ransom note README_RESTORE.txt on 212 shares', '#ff4a5c'], ['23:12', 'Backup job deleted: VEEAM-NIGHTLY', '#ffb020'], ['22:58', 'New admin account svc_update2', '#ffb020'], ['14:05', 'powershell -enc from browser (ClickFix)', '#ffb020'], ['11:20', 'Dispatch laptop DSP-07 isolated', '#34d399']]
      .forEach(([t, a, c], i) => { const y = 120 + i * 70; x.fillStyle = '#0d1d38'; x.fillRect(20, y - 42, w - 40, 60); x.fillStyle = c; x.fillRect(20, y - 42, 10, 60); x.fillStyle = '#9fb6d8'; x.font = `600 24px ${FONT}`; x.textAlign = 'left'; x.fillText(t, 46, y - 2); x.fillStyle = '#e8f0ff'; x.fillText(a, 140, y - 2); });
  },
  sharepoint(x, w, h, label, accent) {
    header(x, w, 'SharePoint · Isibani Engineering · Projects', accent);
    [['Tender_Durban_pricing.xlsx', 'Anyone with the link', '#ff4a5c'], ['Site_photos_Umgeni.zip', 'People in Isibani', '#34d399'], ['Client_contract_final.pdf', 'Specific people', '#34d399'], ['HR_graduate_CVs.xlsx', 'Anyone with the link', '#ff4a5c'], ['Board_minutes_Nov.docx', 'Specific people', '#34d399']]
      .forEach(([f, s, c], i) => { const y = 130 + i * 84; x.fillStyle = '#0d1d38'; x.fillRect(24, y - 48, w - 48, 70); x.fillStyle = '#dbe6f8'; x.font = `600 26px ${FONT}`; x.textAlign = 'left'; x.fillText(f, 48, y); x.fillStyle = c; x.textAlign = 'right'; x.fillText(s, w - 48, y); });
    x.textAlign = 'left';
  },
  appsign(x, w, h, label, accent) {
    x.fillStyle = '#0b3d2e'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffffff'; x.font = `800 60px ${FONT}`; x.textAlign = 'left'; x.fillText('Imali Bank app', 50, 120);
    x.font = `600 34px ${FONT}`; x.fillStyle = '#c9f0dd'; ['Only from the official app store', 'We never send an APK on WhatsApp', 'We never ask for your PIN or OTP'].forEach((t, i) => x.fillText('✓  ' + t, 50, 220 + i * 70));
    x.fillStyle = '#ffb020'; x.fillRect(0, h - 90, w, 90); x.fillStyle = '#0b3d2e'; x.font = `700 32px ${FONT}`; x.fillText('Lost signal suddenly? It may be a SIM swap. Call your network.', 40, h - 34);
  }
};
// A whiteboard's writing (data.js: a board's options.lines and options.notes), or the classic notes.
export function boardArt(label, lines, notes, accent = '#1f4fbf') {
  return art(`board-${label}-${(lines || []).join('|')}-${(notes || []).join('|')}`, 1024, 512, (x) => {
    x.fillStyle = '#fbfcfd'; x.fillRect(0, 0, 1024, 512);
    x.fillStyle = '#1a3f9a'; fitText(x, label, 900, 64); x.textAlign = 'left'; x.fillText(label, 48, 96);
    x.strokeStyle = '#1a3f9a'; x.lineWidth = 4; x.beginPath(); x.moveTo(48, 116); x.lineTo(48 + Math.min(900, x.measureText(label).width), 120); x.stroke();
    x.font = `500 30px ${FONT}`; x.fillStyle = '#2b2b2b';
    (lines || ['Check the sender, not the name', 'Verify on a known number', 'Report it: ext 4040']).forEach((l, i) => x.fillText('•  ' + l, 60, 190 + i * 52));
    (notes || ['MFA', 'Patch Fri', 'Backups?']).slice(0, 3).forEach((n, i) => { const [col, nx, ny] = [['#fff07a', 700, 170], ['#ffc4d6', 840, 200], ['#b8f0c8', 720, 320]][i]; x.save(); x.translate(nx, ny); x.rotate((i - 1) * .05); x.fillStyle = col; x.fillRect(0, 0, 130, 110); x.fillStyle = 'rgba(0,0,0,.65)'; x.font = `500 21px ${FONT}`; x.fillText(n, 12, 40); x.restore(); });
    x.strokeStyle = accent; x.lineWidth = 5; x.beginPath(); x.moveTo(520, 430); x.bezierCurveTo(580, 390, 640, 470, 690, 410); x.stroke();
  });
}

// ---------- props the episodes click on ----------
const glassM = () => new THREE.MeshStandardMaterial({ color: '#cfe3ee', transparent: true, opacity: .32, roughness: .05, metalness: .1, depthWrite: false });
// Speed gates at the staff entrance: three stainless cabinets, two lanes with glass wings, card readers on top.
function gate(g) {
  const vc = new VC(), glow = new VC(), L = 1.4;
  for (const x of [-1.0, 0, 1.0]) {
    vc.box(.2, .95, L, x, .475, 0, '#2a2e35', { fin: 'gloss' }).box(.22, .03, L + .02, x, .965, 0, '#c9ced6', { fin: 'gloss' });
    glow.box(.012, .02, L - .2, x + (x <= 0 ? .101 : -.101), .82, 0, '#4ba6ff');
    glow.box(.14, .006, .14, x, .983, L / 2 - .2, x === 0 ? '#34d399' : '#34d399');
  }
  vc.build(g); glow.build(g, { cast: false });
  for (const x of [-.5, .5]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.38, .75, .02), glassM()); w.position.set(x + s * .21, .62, 0); w.rotation.y = s * .0; g.add(w); }
}
// Reception counter: a high transaction ledge on the visitor side (+z), the work top behind it, a timber front.
function reception(g, o) {
  const vc = new VC(), L = o.len || 2.8;
  vc.box(L, 1.06, .32, 0, .53, .24, '#efe9df').box(L + .08, .04, .4, 0, 1.08, .25, '#2a2a2e', { fin: 'gloss' });
  vc.box(L, .04, .62, 0, .74, -.2, '#d9d0c2').box(L - .04, .72, .04, 0, .36, -.49, '#c9c0b2');
  for (let i = 0; i < Math.round(L / .2); i++) vc.box(.12, .9, .015, -L / 2 + .1 + i * .2, .5, .405, i % 2 ? '#7a5a3e' : '#8a684a');
  vc.box(L, .06, .02, 0, .1, .41, mix(o.accent || '#03d9cc', '#ffffff', .2));
  vc.build(g);
  const sign = texturedPlane(1.3, .22, art('sawubona', 512, 96, (x, w, h) => { x.fillStyle = '#efe9df'; x.fillRect(0, 0, w, h); x.fillStyle = '#16233d'; x.font = `700 50px ${FONT}`; x.textAlign = 'center'; x.fillText('Sawubona · Welcome', w / 2, 64); }), { y: .86, z: .42 });
  g.add(sign);
  g.userData.surfaceH = .75; g.userData.ledgeH = 1.1;
}
// Wall key safe: a steel cabinet with a glass door, rows of tagged keys and a keypad (passwords: the password manager).
function keysafe(g, o) {
  const vc = new VC(), glow = new VC(), y = o.y0 || 1.45;
  vc.box(.7, .9, .12, 0, y, .06, '#4a5260', { fin: 'gloss' }).box(.62, .82, .01, 0, y, .125, '#20252c');
  const cols = ['#e8b923', '#d6342c', '#2e86de', '#27ae60', '#8e44ad'];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) { const kx = -.25 + c * .1, ky = y + .3 - r * .19; vc.cyl(.006, .02, kx, ky + .03, .135, '#c9ced6', { r: [Math.PI / 2, 0, 0], seg: 6 }); vc.box(.035, .06, .01, kx, ky - .02, .136, cols[(r + c) % 5]); vc.box(.012, .05, .006, kx, ky - .07, .14, '#d8b45a', { fin: 'gloss' }); }
  vc.box(.12, .18, .03, .27, y - .18, .14, '#15171b'); glow.box(.08, .04, .005, .27, y - .12, .157, '#34d399');
  for (let k = 0; k < 9; k++) glow.box(.018, .014, .005, .245 + (k % 3) * .026, y - .17 - Math.floor(k / 3) * .024, .157, '#9fb6d8');
  vc.build(g); glow.build(g, { cast: false });
  const door = new THREE.Mesh(new THREE.BoxGeometry(.62, .82, .01), glassM()); door.position.set(0, y, .145); g.add(door);
  const plate = texturedPlane(.4, .07, art('keysafe-plate', 256, 48, (x, w, h) => { x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h); x.fillStyle = '#222'; x.font = `700 26px ${FONT}`; x.textAlign = 'center'; x.fillText('KEY SAFE · SIGN OUT', w / 2, 33); }), { y: y + .51, z: .121 });
  g.add(plate);
}
// Records cabinet: tall steel cupboard, locked, with the label holders a records office uses.
function cabinet(g, o) {
  const vc = new VC(), w = o.w || .9;
  vc.box(w, 1.95, .5, 0, .975, 0, '#d4d7dc', { fin: 'gloss' }).box(.006, 1.85, .01, 0, .98, .252, '#9aa0a8');
  for (const s of [-1, 1]) vc.box(.03, .22, .03, s * .05, 1.05, .27, '#7d848d', { fin: 'gloss' });
  vc.cyl(.018, .02, 0, 1.22, .26, '#c9a548', { r: [Math.PI / 2, 0, 0], fin: 'gloss', seg: 10 });
  vc.build(g);
  const lab = texturedPlane(w * .8, .14, art(`cab-${o.label || 'RECORDS'}`, 384, 64, (x, ww, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, ww, h); x.fillStyle = '#c0392b'; x.fillRect(0, 0, ww, 12); x.fillStyle = '#222'; x.font = `700 28px ${FONT}`; x.textAlign = 'center'; x.fillText(o.label || 'MEMBER RECORDS · A-K', ww / 2, 48); }), { y: 1.68, z: .253 });
  g.add(lab);
}
// Table tent card with the hotel or cafe Wi-Fi instructions and a QR code.
function tentcard(g) {
  const vc = new VC(); const y = .75;
  for (const s of [-1, 1]) vc.box(.16, .11, .004, 0, y + .05, s * .022, '#f4f4f0', { r: [s * .38, 0, 0] });
  vc.build(g);
  const face = texturedPlane(.15, .1, art('tent', 192, 128, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#0f2a4a'; x.fillRect(0, 0, w, 30); x.fillStyle = '#fff'; x.font = `700 20px ${FONT}`; x.fillText('Guest Wi-Fi', 10, 22); x.fillStyle = '#111'; for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) if ((i * 3 + j * 5) % 4) x.fillRect(110 + i * 9, 40 + j * 11, 8, 10); x.font = `600 15px ${FONT}`; x.fillText('Scan to join', 10, 70); }), { y: y + .05, z: .045, rx: -.38 });
  g.add(face);
}
// Laptop bag, standing up against a chair or table leg.
function bag(g) {
  const vc = new VC();
  vc.box(.42, .32, .1, 0, .17, 0, '#22252b').box(.42, .02, .102, 0, .27, 0, '#3a3e46').box(.3, .16, .012, 0, .14, .056, '#2b2f36');
  vc.add('tor', 0, [.3, .26, .3], [0, .36, 0], '#16181c', { r: [0, 0, 0] });
  vc.build(g);
}
// Cork noticeboard with pinned notices (the mobile lobby's commuter board).
function noticeboard(g, o) {
  const nb = noticeBoardFor(o.notice || 'commuter'); nb.position.set(0, 1.5, .02); g.add(nb);
}
function noticeBoardFor(kind) {
  const o = new THREE.Group();
  o.add(texturedPlane(1.5, 1.0, art(`notice-${kind}`, 768, 512, (x, w, h) => {
    x.fillStyle = '#b98b5e'; x.fillRect(0, 0, w, h);
    const note = (tx, ty, ww, hh, r, col, lines, head = '#222') => { x.save(); x.translate(tx, ty); x.rotate(r); x.fillStyle = col; x.fillRect(0, 0, ww, hh); lines.forEach((l, i) => { x.fillStyle = i ? '#333' : head; x.font = `${i ? 500 : 700} ${i ? 18 : 24}px ${FONT}`; x.fillText(l, 14, 34 + i * 26); }); x.restore(); x.fillStyle = '#c0392b'; x.beginPath(); x.arc(tx + ww / 2, ty + 8, 7, 0, 7); x.fill(); };
    if (kind === 'commuter') {
      note(24, 24, 300, 210, -.02, '#fbfbf7', ['TAXI FARES · from 1 Dec', 'Soweto - Rosebank  R28', 'Soweto - Bree  R19', 'Alex - Sandton  R16', 'Pay the driver, not the hawker'], '#c0392b');
      note(350, 30, 380, 170, .02, '#fff3a8', ['Lost signal suddenly?', 'Your SIM may have been swapped.', 'Call your network from another phone.', 'Then call your bank.']);
      note(40, 268, 320, 200, .015, '#d6f0ff', ['Imali Bank will NEVER', 'ask for your PIN or OTP,', 'or ask you to move money', 'to a "safe account".']);
      note(400, 230, 330, 240, -.03, '#ffffff', ['FREE DATA! 50 GB', 'Install FreeData Pro.apk', 'WhatsApp 063 555 0187', '(not from your network)', 'scan the QR to claim'], '#d6342c');
    } else {
      note(24, 24, 320, 220, -.02, '#fbfbf7', ['NOTICES', 'Visitors sign in at reception', 'Badges visible at all times', 'Found a device? Hand it in'], '#c0392b');
      note(370, 40, 360, 180, .02, '#fff3a8', ['Load shedding: Stage 4', 'Gates on backup power', 'Escort all contractors']);
    }
    x.strokeStyle = '#6b4a2e'; x.lineWidth = 22; x.strokeRect(0, 0, w, h);
  }), { z: .015 }));
  const vc = new VC(); vc.box(1.54, 1.04, .025, 0, 0, 0, '#6b4a2e'); vc.build(o, { cast: false });
  return o;
}
// Conference phone: the three legged puck in the middle of a boardroom table.
function confphone(g) {
  const vc = new VC(), glow = new VC(), y = .75;
  for (let i = 0; i < 3; i++) { const a = i * 2.094; vc.box(.07, .025, .2, Math.sin(a) * .1, y + .013, Math.cos(a) * .1, '#26292e', { r: [0, a, 0] }); }
  vc.cyl(.08, .04, 0, y + .02, 0, '#1b1d21', { seg: 20, fin: 'gloss' }); glow.box(.07, .004, .03, 0, y + .042, .03, '#4ba6ff');
  vc.build(g); glow.build(g, { cast: false });
}
// A car for the car park (physical: "Your car"), at real size.
function carprop(g, o) { g.add(car({ color: o.c || '#c9ccd1', style: o.style || 'sedan' })); }
function minibusprop(g) { g.add(minibus()); }
// Office shredder with a confidential waste label.
function shredder(g) {
  const vc = new VC(), glow = new VC();
  vc.box(.42, .62, .32, 0, .31, 0, '#2a2e35', { fin: 'gloss' }).box(.44, .1, .34, 0, .67, 0, '#3a3f47', { fin: 'gloss' }).box(.28, .006, .02, 0, .722, 0, '#0b0c0f');
  glow.box(.02, .02, .005, .15, .69, .171, '#34d399');
  vc.build(g); glow.build(g, { cast: false });
  g.add(texturedPlane(.3, .12, art('shred', 256, 96, (x, w, h) => { x.fillStyle = '#c0392b'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.font = `800 30px ${FONT}`; x.textAlign = 'center'; x.fillText('SHRED', w / 2, 40); x.font = `600 18px ${FONT}`; x.fillText('Personal information', w / 2, 72); }), { y: .42, z: .162 }));
}
export const KINDS = { gate, reception, keysafe, cabinet, tentcard, bag, noticeboard, confphone, car: carprop, minibus: minibusprop, shredder };

// ---------- furniture and set pieces placed from data.js (exact positions, options in slot 5) ----------
function lines(x, list, x0, y0, dy, font, col) { x.font = font; x.fillStyle = col; list.forEach((l, i) => x.fillText(l, x0, y0 + i * dy)); }
// A printed poster on a wall (options.lines, the first line is the heading; options.style picks the colours).
const POSTER = { red: ['#c0392b', '#ffffff', '#fdf3f2'], navy: ['#13306e', '#ffffff', '#f2f5fb'], teal: ['#03857c', '#ffffff', '#effaf9'], amber: ['#e8a31b', '#1b1d21', '#fff8ea'], green: ['#1e7b4a', '#ffffff', '#eef8f2'], dark: ['#1b1d21', '#ffffff', '#f4f4f4'] };
function poster(g, o) {
  const w = o.w || .7, h = o.h || 1.0, st = POSTER[o.style] || POSTER.navy, L = o.lines || ['NOTICE'];
  const t = art(`poster-${L.join('|')}-${o.style}-${w}-${h}`, 512, Math.round(512 * h / w), (x, W, H) => {
    x.fillStyle = st[2]; x.fillRect(0, 0, W, H); x.fillStyle = st[0]; x.fillRect(0, 0, W, H * .26);
    x.fillStyle = st[1]; x.textAlign = 'left'; const s = fitText(x, L[0], W - 60, 54, 800); x.fillText(L[0], 30, H * .13 + s * .36);
    x.fillStyle = '#1b1d21'; L.slice(1).forEach((l, i) => { fitText(x, l, W - 60, 34, i === 0 ? 700 : 500); x.fillText(l, 30, H * .26 + 70 + i * 58); });
    x.fillStyle = st[0]; x.fillRect(0, H - 16, W, 16);
  });
  const y = o.y0 || 1.55;
  g.add(texturedPlane(w, h, t, { y, z: .012 }));
  const vc = new VC(); vc.box(w + .04, h + .04, .015, 0, y, 0, '#1b1d21'); vc.build(g, { cast: false });
}
// Mobile shelving (compactus) full of archive boxes and files, with the hand wheels on the end panels.
function compactus(g, o) {
  const vc = new VC(), bays = o.bays || 4, bw = .95, H = 2.15, d = .6, len = bays * bw;
  for (let b = 0; b < bays; b++) {
    const x = -len / 2 + b * bw + bw / 2;
    vc.box(.04, H, d, x - bw / 2 + .02, H / 2, 0, '#c9cdd2');
    for (let s = 0; s < 5; s++) {
      const y = .12 + s * .42; vc.box(bw - .04, .02, d - .04, x, y, 0, '#b8bdc4');
      for (let k = 0; k < 5; k++) vc.box(.17, .3, d - .12, x - bw / 2 + .12 + k * .18, y + .16, .01, ['#e8dcc4', '#d9c8a8', '#2e5d8a', '#c0392b', '#e8dcc4'][(b + s + k) % 5]);
    }
    // end panel with a hand wheel for each moving bay
    vc.box(.06, H, d + .04, x + bw / 2 - .01, H / 2, 0, '#e3e6ea', { fin: 'gloss' });
    vc.add('tor', 0, [.32, .32, .32], [x + bw / 2 + .05, 1.1, 0], '#5a6068', { r: [0, Math.PI / 2, 0], fin: 'gloss' });
  }
  vc.box(len + .04, .03, .08, 0, .015, d / 2 + .1, '#8a8f96').box(len + .04, .03, .08, 0, .015, -d / 2 - .1, '#8a8f96');
  vc.build(g);
  g.add(texturedPlane(.9, .16, art('compactus-lab', 384, 64, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0392b'; x.fillRect(0, 0, 14, h); x.fillStyle = '#222'; x.font = `700 26px ${FONT}`; x.fillText('ARCHIVE · RESTRICTED', 26, 42); }), { x: len / 2 + .045, y: 1.8, z: 0, ry: Math.PI / 2 }));
}
// A long boardroom table (a surface: laptops and the conference phone stand on it at 0.75 m).
function boardtable(g, o) {
  const vc = new VC(), L = o.len || 3.6, Wd = o.wd || 1.3;
  vc.box(L, .06, Wd, 0, .72, 0, o.top || '#5a4130', { fin: 'gloss' }).box(L - .5, .66, .1, 0, .37, 0, '#2a2a2e');
  for (const s of [-1, 1]) vc.box(.12, .7, Wd - .5, s * (L / 2 - .5), .35, 0, '#2a2a2e');
  vc.box(.5, .015, .12, 0, .755, 0, '#1b1d21'); // cable port
  vc.build(g); g.userData.surfaceH = .75;
}
// A row of call centre desks: acoustic screens, monitors, headsets, desk phones (dressing, not a game prop).
function podrow(g, o) {
  const vc = new VC(), glow = new VC(), n = o.n || 3, dw = 1.4, len = n * dw, sc = o.screen || '#2e5a8a';
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + dw / 2 + i * dw;
    vc.box(dw - .04, .04, .75, x, .73, 0, '#e9e4da').box(.05, .71, .7, x - dw / 2 + .04, .355, 0, '#5a5f66');
    vc.box(.04, .5, .75, x - dw / 2 + .02, 1.0, 0, sc);                                  // side screen
    if (!o.bare) { vc.box(.42, .28, .03, x, 1.05, -.22, '#0b0c0f').box(.06, .2, .05, x, .85, -.23, '#2a2e35'); glow.box(.39, .24, .005, x, 1.05, -.203, '#7fb2ee'); }
    vc.add('tor', 0, [.16, .16, .16], [x + .35, .82, .05], '#1b1d21', { r: [Math.PI / 2, 0, 0] }); vc.box(.04, .06, .04, x + .35, .78, .05, '#1b1d21'); // headset
    if (!o.bare) vc.box(.22, .06, .18, x - .35, .79, .05, '#1a2236');                 // desk phone (bare: the game's own props stand here)
    if (o.chairs !== false) { vc.box(.5, .07, .5, x, .48, .62, '#2c3646').box(.5, .5, .06, x, .78, .86, '#2c3646').cyl(.03, .42, x, .24, .62, '#111', { seg: 6 }); }
  }
  vc.box(len, .5, .04, 0, 1.0, -.39, sc);                                                // front screen
  vc.box(.05, .71, .7, len / 2 - .04, .355, 0, '#5a5f66').box(.04, .5, .75, len / 2 - .02, 1.0, 0, sc);
  vc.build(g); glow.build(g, { cast: false });
}
// The sales team's expo stand, set up for a rehearsal: a curved pop-up wall, roller banner, demo counter.
function expostand(g, o) {
  const vc = new VC(), acc = o.accent || '#fb923c';
  const t = art(`expo-${acc}`, 1024, 512, (x, w, h) => { const gr = x.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#13306e'); gr.addColorStop(1, '#0a1838'); x.fillStyle = gr; x.fillRect(0, 0, w, h); x.fillStyle = acc; x.fillRect(0, h * .78, w, h * .06); x.fillStyle = '#fff'; x.font = `800 72px ${FONT}`; x.fillText('GOLE CLOUD', 60, 150); x.font = `600 40px ${FONT}`; x.fillText('Sovereign cloud, hosted in South Africa', 60, 220); x.font = `600 30px ${FONT}`; x.fillStyle = '#c9d8ee'; x.fillText('Gauteng Tech Expo · Sandton · Stand B12', 60, 300); });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 2.3, 24, 1, true, -.55, 1.1), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .8 }));
  wall.position.set(0, 1.15, 1.9); wall.rotation.y = Math.PI; g.add(wall);
  vc.box(1.3, .95, .55, 0, .475, .3, '#f4f4f0').box(1.34, .04, .6, 0, .97, .3, '#1b1d21', { fin: 'gloss' }).box(1.3, .14, .02, 0, .8, .58, acc);
  vc.box(.05, 2.0, .05, 1.3, 1.0, .4, '#8a8f96').box(.8, .06, .3, 1.3, .03, .4, '#5a5f66');
  vc.build(g);
  const banner = texturedPlane(.8, 1.95, art(`banner-${acc}`, 256, 640, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = acc; x.fillRect(0, 0, w, 120); x.fillStyle = '#fff'; x.font = `800 40px ${FONT}`; x.fillText('GOLE', 30, 80); x.fillStyle = '#13306e'; x.font = `700 28px ${FONT}`; ['Cloud', 'Backup', 'SOC', 'Hosted', 'in SA'].forEach((t2, i) => x.fillText(t2, 30, 220 + i * 60)); }), { x: 1.3, y: 1.0, z: .43 });
  g.add(banner);
}
// Cafe counter with an espresso machine, a cake dome and the till; the chalk menu hangs above (data adds it).
function cafecounter(g, o) {
  const vc = new VC(), glow = new VC(), L = o.len || 2.6;
  vc.box(L, 1.0, .6, 0, .5, 0, '#6b4a32').box(L + .06, .05, .66, 0, 1.025, 0, '#e9e4da', { fin: 'gloss' });
  for (let i = 0; i < 9; i++) vc.box(.02, .8, .01, -L / 2 + .15 + i * (L - .3) / 8, .5, .305, '#5a3e2a');
  vc.box(.6, .42, .45, -L / 2 + .5, 1.26, -.05, '#c9ced6', { fin: 'gloss' }).box(.5, .06, .3, -L / 2 + .5, 1.08, .05, '#2a2e35'); // espresso machine
  for (const dx of [-.12, .12]) vc.cyl(.025, .1, -L / 2 + .5 + dx, 1.12, .12, '#1b1d21', { seg: 8 });
  vc.cyl(.2, .02, .3, 1.06, 0, '#f4f4f0', { seg: 20 }); const dome = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glassM()); dome.position.set(.3, 1.06, 0); g.add(dome);
  vc.cyl(.09, .05, .3, 1.1, 0, '#c98b4e', { seg: 12 });
  vc.box(.3, .22, .25, L / 2 - .35, 1.16, 0, '#1b1d21'); glow.box(.2, .1, .005, L / 2 - .35, 1.2, .126, '#4ba6ff');
  for (let i = 0; i < 4; i++) vc.cyl(.04, .1, -.3 + i * .1, 1.1, -.15, ['#fff', '#2e86de', '#fff', '#007749'][i], { seg: 10 });
  vc.build(g); glow.build(g, { cast: false });
}
// A soundproof phone booth (the collaboration hub): glass front, felt walls, a stool and a shelf.
function booth(g) {
  const vc = new VC();
  vc.box(1.1, 2.3, 1.1, 0, 1.15, 0, '#3c414b').box(1.0, 2.2, 1.0, 0, 1.15, .02, '#7a8b5b');
  vc.box(1.12, .06, 1.12, 0, 2.3, 0, '#1c1f24', { fin: 'gloss' }).box(.8, .03, .3, 0, 1.05, -.32, '#c8a46a').cyl(.18, .04, 0, .65, .1, '#2a2e35', { seg: 16 }).cyl(.025, .65, 0, .32, .1, '#1c1f24', { seg: 8 });
  vc.build(g);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.15), glassM()); front.position.set(0, 1.15, .56); g.add(front);
  for (const s of [-1, 1]) { const f = new VC(); f.box(.05, 2.2, .05, s * .53, 1.15, .56, '#1c1f24', { fin: 'gloss' }); f.build(g, { cast: false }); }
}
// A camera on a tripod and a ring light: the marketing shoot, or the team photo for LinkedIn.
function tripod(g, o) {
  const vc = new VC(), glow = new VC();
  for (let i = 0; i < 3; i++) { const a = i * 2.094; vc.cyl(.012, 1.45, Math.sin(a) * .28, .7, Math.cos(a) * .28, '#1b1d21', { r: [Math.cos(a) * .38, 0, -Math.sin(a) * .38], seg: 5 }); }
  vc.cyl(.02, .3, 0, 1.5, 0, '#1b1d21', { seg: 6 }).box(.16, .11, .1, 0, 1.68, 0, '#16181c').cyl(.04, .09, 0, 1.68, .09, '#0b0c0f', { r: [Math.PI / 2, 0, 0], seg: 14 });
  if (o.ring !== false) { vc.cyl(.015, 1.6, .7, .8, -.1, '#1b1d21', { seg: 5 }); glow.add('tor', 0, [.5, .5, 2.2], [.7, 1.7, -.1], '#fff6e8', { r: [Math.PI / 2, 0, 0] }); }
  vc.build(g); glow.build(g, { cast: false });
}
// Two lift doors with call buttons and a floor indicator (the lobby).
function liftdoors(g) {
  const vc = new VC(), glow = new VC();
  for (const x of [-.75, .75]) {
    vc.box(1.3, 2.4, .06, x, 1.2, .03, '#8a8f96', { fin: 'gloss' }).box(1.1, 2.2, .02, x, 1.12, .065, '#b8bec5', { fin: 'gloss' }).box(.01, 2.2, .025, x, 1.12, .07, '#6b7078');
    glow.box(.3, .1, .01, x, 2.52, .07, '#ffb020');
  }
  vc.box(.1, .22, .03, 0, 1.15, .07, '#2a2e35'); glow.box(.04, .04, .01, 0, 1.2, .09, '#4ba6ff').box(.04, .04, .01, 0, 1.1, .09, '#4ba6ff');
  vc.build(g); glow.build(g, { cast: false });
}
// Archive boxes on a trolley, a courier box on top (POPIA: the courier box).
function trolley(g) {
  const vc = new VC();
  vc.box(.9, .04, .55, 0, .2, 0, '#5a6068').box(.04, .8, .5, -.44, .6, 0, '#5a6068', { fin: 'gloss' });
  for (const [x, z] of [[-.38, -.22], [.38, -.22], [-.38, .22], [.38, .22]]) vc.cyl(.05, .04, x, .05, z, '#16171a', { r: [0, 0, Math.PI / 2], seg: 10 });
  for (const [x, y] of [[-.18, .38], [.22, .38], [.02, .7]]) vc.box(.38, .3, .32, x, y, 0, '#d9c8a8');
  vc.build(g);
}
// Lever arch files on a low shelf (finance), labelled by year.
function files(g, o) {
  const vc = new VC(), n = o.n || 14;
  vc.box(1.6, .9, .4, 0, .45, 0, '#e9e4da').box(1.6, .02, .4, 0, .45, 0, '#cfc8bb');
  for (let i = 0; i < n; i++) { const x = -.74 + i * .106; vc.box(.08, .32, .28, x, .64, .02, ['#1f4fbf', '#c0392b', '#1e7b4a', '#e8a31b'][i % 4]).box(.05, .08, .005, x, .66, .162, '#f4f4f0'); }
  for (let i = 0; i < n; i++) { const x = -.74 + i * .106; vc.box(.08, .32, .28, x, .2, .02, ['#5a6068', '#1f4fbf', '#5a6068'][i % 3]); }
  vc.build(g);
}
// A leaver's desk: a box of belongings, a farewell card and balloons (social-insider: Ruan's last week).
function leaver(g) {
  const vc = new VC();
  vc.box(.45, .3, .35, 0, .9, 0, '#c79a5a').box(.46, .02, .36, 0, 1.05, 0, '#e8d3a8');
  vc.box(.08, .2, .06, -.1, 1.1, 0, '#2e5d8a').box(.18, .12, .02, .1, 1.08, .05, '#7a5a3e').cyl(.04, .1, .25, .8, .2, '#ffffff', { seg: 10 });
  vc.box(.16, .2, .005, -.35, .85, .15, '#f5b942', { r: [0, .3, -.1] });
  for (const [x, z, c, h] of [[.3, -.15, '#d6342c', 1.75], [.36, -.05, '#f5b942', 1.6], [.24, -.02, '#03d9cc', 1.68]]) { vc.cyl(.003, h - .8, x, (h + .8) / 2, z, '#eeeeee', { seg: 3 }); vc.sph(.13, .16, .13, x, h + .1, z, c, { fin: 'gloss', seg: 14 }); }
  vc.build(g);
}
// Flip chart on an easel (the incident war room), with the containment steps written on it.
function flipchart(g, o) {
  const vc = new VC();
  for (const [x, z, r] of [[-.3, .1, -.12], [.3, .1, .12]]) vc.cyl(.015, 1.9, x, .95, z, '#5a6068', { r: [0, 0, r], seg: 6 });
  vc.cyl(.015, 1.8, 0, .9, -.3, '#5a6068', { r: [-.2, 0, 0], seg: 6 }).box(.75, .05, .06, 0, .95, .14, '#5a6068');
  vc.build(g);
  const L = o.lines || ['CONTAIN', '1 Isolate the laptop', '2 Call the SOC', '3 Keep the evidence', '4 Do not pay'];
  g.add(texturedPlane(.7, .9, art(`flip-${L.join('|')}`, 320, 410, (x, w, h) => { x.fillStyle = '#fbfbf7'; x.fillRect(0, 0, w, h); x.fillStyle = '#c0392b'; x.font = `800 40px ${FONT}`; x.fillText(L[0], 20, 56); lines(x, L.slice(1), 20, 120, 52, `600 26px ${FONT}`, '#1a3f9a'); }), { y: 1.45, z: .17, rx: -.06 }));
}
// A crate of Limpopo citrus (the farm company's produce, on a side cabinet).
function crate(g) {
  const vc = new VC();
  vc.box(.5, .24, .34, 0, .12, 0, '#b4844e');
  for (let i = 0; i < 12; i++) vc.sph(.05, .05, .05, -.18 + (i % 4) * .12, .25 + Math.floor(i / 8) * .03, -.1 + Math.floor(i / 4) % 3 * .1, i % 5 ? '#f39c12' : '#7bab3a', { seg: 8 });
  vc.build(g);
}
// Pizza boxes from a long night (the war room's side table).
function pizza(g) {
  const vc = new VC();
  for (let i = 0; i < 3; i++) vc.box(.4, .045, .4, (i % 2) * .04, .77 + i * .046, (i % 2) * .03, i === 2 ? '#e8d3a8' : '#d9c8a8');
  vc.cyl(.04, .1, .3, .8, .15, '#d6342c', { seg: 10 }).cyl(.04, .12, .38, .81, .05, '#1b1d21', { seg: 10 });
  vc.build(g);
}
// Hard hats and a rolled site plan on a shelf (Masakhane Construction).
function hardhats(g) {
  const vc = new VC();
  vc.box(1.2, .03, .35, 0, 1.2, 0, '#c8a46a').box(1.2, .03, .35, 0, .7, 0, '#c8a46a');
  for (let i = 0; i < 4; i++) { vc.add('hemi', 0, [.26, .2, .3], [-.42 + i * .28, 1.215, 0], ['#f5b942', '#ffffff', '#f5b942', '#e67e22'][i], { fin: 'gloss' }); vc.box(.3, .015, .34, -.42 + i * .28, 1.22, 0, ['#f5b942', '#ffffff', '#f5b942', '#e67e22'][i]); }
  for (let i = 0; i < 3; i++) vc.cyl(.04, .7, -.3 + i * .12, .76, 0, '#e8eef8', { r: [0, 0, Math.PI / 2], seg: 10 });
  vc.box(.04, 1.2, .35, -.6, .6, 0, '#8a684a').box(.04, 1.2, .35, .6, .6, 0, '#8a684a');
  vc.build(g);
}
// A container ship model on a plinth (Zenzele Freight, East London port).
function shipmodel(g) {
  const vc = new VC();
  vc.box(.5, 1.0, .5, 0, .5, 0, '#efe9df').box(.9, .1, .22, 0, 1.06, 0, '#1f3f8a').box(.86, .05, .2, 0, 1.13, 0, '#c0392b');
  for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) vc.box(.1, .06, .08, -.32 + i * .11, 1.19 + k * .065, (k % 2 ? .04 : -.04), ['#d6342c', '#2e86de', '#f5b942', '#1e7b4a'][(i + k) % 4]);
  vc.box(.1, .2, .16, .38, 1.25, 0, '#f4f4f0');
  vc.build(g);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.0, .45, .32), glassM()); glass.position.set(0, 1.28, 0); g.add(glass);
}
// The remote room's dividing wall between the home office and the cafe: plaster on the home side, tiles and a
// cafe window band on the other, open towards the front so the camera sees both.
function divider(g, o) {
  const vc = new VC(), len = o.len || 3.2, H = 3.4;
  vc.box(.16, H, len, 0, H / 2, 0, o.home || '#e8dccb');
  vc.box(.012, 1.1, len, .086, .55, 0, '#cfd6d8').box(.012, .06, len, .087, 1.12, 0, '#3e7f75');
  vc.build(g);
}
// A floor finish laid over part of the room (the cafe's tiles beside the home office's timber).
function floorpatch(g, o) {
  const w = o.w || 4, d = o.d || 7;
  const t = art(`fp-${o.c || 'cafe'}`, 256, 256, (x, W, H) => { x.fillStyle = o.c || '#d9d4cb'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, H); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(W, i * 64); x.stroke(); } for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2) { x.fillStyle = 'rgba(40,60,70,.12)'; x.fillRect(i * 64 + 2, k * 64 + 2, 60, 60); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 1.2, d / 1.2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, roughness: .35 })); m.rotation.x = -Math.PI / 2; m.position.y = .004; m.receiveShadow = true; g.add(m);
}
// A wall clock (call centre, finance), CCTV dome (lobby, server), a visitor badge printer on a counter.
function clock(g, o) { const vc = new VC(); vc.cyl(.17, .04, 0, o.y0 || 2.5, .02, '#f4f4f4', { r: [Math.PI / 2, 0, 0], seg: 24 }).add('tor', 0, [.36, .36, .36], [0, o.y0 || 2.5, .03], '#1b1d21', { r: [0, 0, 0] }).box(.01, .12, .005, 0, (o.y0 || 2.5) + .05, .045, '#111').box(.08, .01, .005, .03, o.y0 || 2.5, .045, '#111'); vc.build(g, { cast: false }); }
function cctv(g) { const vc = new VC(); vc.cyl(.08, .03, 0, 3.385, 0, '#f2f2f2', { seg: 16 }).add('hemi', 0, [.13, .1, .13], [0, 3.37, 0], '#111316', { r: [Math.PI, 0, 0], fin: 'gloss' }); vc.build(g, { cast: false }); }
function badgeprinter(g, o) { const vc = new VC(), y = o.y0 ?? 1.1; vc.box(.18, .14, .22, 0, y + .07, 0, '#e9edf2', { fin: 'gloss' }).box(.1, .004, .06, 0, y + .142, .08, '#ffffff').box(.06, .03, .01, 0, y + .1, .111, '#1b1d21'); vc.build(g); }
// A sign-in kiosk for visitors (a tablet on a pedestal).
function kiosk(g) { const vc = new VC(), glow = new VC(); vc.cyl(.2, .03, 0, .015, 0, '#2a2e35', { seg: 18 }).cyl(.035, 1.05, 0, .55, 0, '#8a8f96', { fin: 'gloss', seg: 8 }).box(.32, .24, .03, 0, 1.13, .02, '#1b1d21', { r: [-.5, 0, 0] }); glow.box(.28, .2, .005, 0, 1.135, .04, '#9cc2ff', { r: [-.5, 0, 0] }); vc.build(g); glow.build(g, { cast: false }); }
// Credenza with water glasses and a jug (boardroom, executive suite).
function credenza(g, o) {
  const vc = new VC(), L = o.len || 2.0;
  vc.box(L, .75, .5, 0, .375, 0, o.c || '#3a2c22').box(L + .02, .03, .52, 0, .765, 0, '#1b1d21', { fin: 'gloss' });
  for (let i = 0; i < 4; i++) vc.box(.004, .6, .01, -L / 2 + (i + 1) * L / 5, .38, .252, '#5a4130');
  vc.cyl(.06, .26, -L / 2 + .3, .91, 0, '#cfe3e8', { fin: 'gloss', seg: 14 });
  for (let i = 0; i < 4; i++) vc.cyl(.035, .1, -L / 2 + .5 + i * .1, .83, .08, '#d9ecf2', { fin: 'gloss', seg: 10 });
  vc.build(g);
}
// Bean bag (developer pod), in the course colour.
function beanbag(g, o) { const vc = new VC(); vc.sph(.42, .3, .42, 0, .28, 0, o.c || '#3a6e8a', { seg: 16 }).sph(.3, .2, .2, 0, .5, -.22, o.c || '#3a6e8a', { seg: 14 }); vc.build(g); }
// Mobile kanban board on wheels with sticky note columns (engineering: SPRINT 42).
function kanban(g, o) {
  const vc = new VC();
  vc.box(1.8, 1.1, .04, 0, 1.45, 0, '#fbfcfd').box(1.86, 1.16, .03, 0, 1.45, -.01, '#b9c0c8');
  for (const s of [-1, 1]) { vc.box(.04, 1.9, .04, s * .9, .95, -.02, '#8a8f96').box(.04, .04, .5, s * .9, .05, 0, '#5a6068'); }
  const cols = ['#fff07a', '#ffc4d6', '#b8f0c8', '#a8d8ff'];
  for (let c = 0; c < 4; c++) { vc.box(.003, .95, .005, -.45 + c * .45 + .225, 1.42, .022, '#c9d2de'); for (let k = 0; k < 4 - (c === 3 ? 1 : 0); k++) vc.box(.12, .12, .005, -.78 + c * .45 + (k % 2) * .16, 1.75 - Math.floor(k / 2) * .18 - (k % 3) * .02, .025, cols[(c + k) % 4]); }
  vc.build(g);
  g.add(texturedPlane(1.0, .1, art(`kanban-${o.label || 'SPRINT 42'}`, 512, 52, (x, w, h) => { x.fillStyle = '#fbfcfd'; x.fillRect(0, 0, w, h); x.fillStyle = '#1a3f9a'; x.font = `700 30px ${FONT}`; x.fillText(`${o.label || 'SPRINT 42'}  ·  To do · Doing · Review · Done`, 10, 36); }), { y: 1.93, z: .025 }));
}
Object.assign(KINDS, { poster, compactus, boardtable, podrow, expostand, cafecounter, booth, tripod, liftdoors, trolley, files, leaver, flipchart, crate, pizza, hardhats, shipmodel, divider, floorpatch, clock, cctv, badgeprinter, kiosk, credenza, beanbag, kanban });

// A bistro table (0.75 m high, 0.8 m across): cafe tables that a laptop can stand on.
function bistro(g) { const vc = new VC(); vc.cyl(.4, .03, 0, .735, 0, '#b08a5e', { seg: 28 }).cyl(.402, .012, 0, .716, 0, '#3a2c1e', { seg: 28 }).cyl(.03, .7, 0, .37, 0, '#1c1f24', { fin: 'gloss', seg: 10 }).cyl(.26, .02, 0, .01, 0, '#1c1f24', { fin: 'gloss', seg: 24 }); vc.build(g); g.userData.surfaceH = .75; }
function pendant(g, o) { g.add(pendantLight(o.y0 || 2.2)); }
// The cafe's chalk menu, on a wall.
function menuboard(g, o) { g.add(texturedPlane(.66, .88, menuTexture(), { y: o.y0 || 1.9, z: .012 })); const vc = new VC(); vc.box(.7, .92, .02, 0, o.y0 || 1.9, 0, '#6b4a2e'); vc.build(g, { cast: false }); }
// A conference camera bar above a display (the AI lab's video call setup).
function cambar(g, o) { const vc = new VC(), glow = new VC(), y = o.y0 || 2.82; vc.box(.7, .08, .07, 0, y, .04, '#16181c', { fin: 'gloss' }).cyl(.025, .02, 0, y, .08, '#0b0c0f', { r: [Math.PI / 2, 0, 0], seg: 12 }); glow.box(.01, .01, .005, .08, y + .01, .077, '#ff4a5c'); vc.build(g); glow.build(g, { cast: false }); }
Object.assign(KINDS, { bistro, pendant, menuboard, cambar });
// Studio lights and the neon line (marketing), placed from data.
function softbox(g) { g.add(softboxLight()); }
function neon(g, o) { g.add(texturedPlane(1.6, .4, neonTexture(o.accent || '#f472b6'), { y: o.y0 || 2.3, z: .02, basic: true, transparent: true })); }
Object.assign(KINDS, { softbox, neon });
// An operator bench along a wall (the war room's analyst seat under the alerts screen).
function nocbench(g, o) { g.add(nocBench(o.len || 2.4)); g.userData.surfaceH = .75; }
Object.assign(KINDS, { nocbench });
// Kinds that stand against a wall (room.js reserves that stretch of wall so no glass runs behind them).
export const WALL_KINDS = { neon: 1.7, menuboard: .8, poster: .8, compactus: 4, liftdoors: 3, files: 1.7, keysafe: .8, noticeboard: 1.6, cabinet: 1, credenza: 2.1, hardhats: 1.3, clock: .4, cafecounter: 2.7, kanban: 0 };
