// Live South African security headlines for the landing page.
// Reads public RSS feeds on the server (browsers can't, because of CORS), keeps the cyber security stories,
// and returns a short list with each headline's source and link. Vercel caches the answer for 15 minutes.
// MyBroadband first. Bing News and Google News searches for South African cyber security stories backs it up, because news sites
// sometimes turn away requests from cloud servers; those headlines carry their own publisher's name.
//
// Hardening (release checklist 6.2): the feed list is fixed in code and nothing from the request is used to build
// an address, so this is not an open proxy. Each feed read has a 6 s timeout and a 1.5 MB cap, only https feeds
// and https links are kept, every text field is stripped of markup and control characters and length capped,
// and only GET and HEAD are answered.
const FEEDS = [
  { source: 'MyBroadband', url: 'https://mybroadband.co.za/news/category/security/feed', host: 'mybroadband.co.za' },
  { source: 'Google News', url: 'https://news.google.com/rss/search?q=%22South+Africa%22+(cyber+OR+hackers+OR+ransomware+OR+%22data+breach%22)+when:14d&hl=en-ZA&gl=ZA&ceid=ZA:en', host: 'news.google.com', publisherInTitle: true },
  { source: 'Bing News', url: 'https://www.bing.com/news/search?q=%22South+Africa%22+cyber+attack+OR+hackers+OR+ransomware+OR+%22data+breach%22&format=rss&cc=ZA', host: 'bing.com', publisherInTitle: true, unwrap: true }
];
const CYBER = /\b(cyber\w*|hack(ed|er|ers|ing)?|breach(ed|es)?|ransom(ware)?|phish(ing)?|scam(s|mer|mers)?|fraud(sters?)?|malware|data leak|leak(ed)?|attack(s|ed)?|password|popia|information regulator|sim swap|vishing|smishing|spoof(ed|ing)?|identity theft|deepfake|threat|stolen data|compromis(e|ed)|exploit|vulnerab(le|ility|ilities)|security incident|cybercrime|card skimming|banking app|otp)\b/i;

const TIMEOUT_MS = 6000;
const MAX_FEED_BYTES = 1.5 * 1024 * 1024;
const MAX_ITEMS_PER_FEED = 60;

// A numeric character reference outside Unicode would throw; keep it out instead.
const cp = n => (Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '');
const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&#(\d{1,7});/g, (_, n) => cp(+n))
  .replace(/&#x([0-9a-f]{1,6});/gi, (_, n) => cp(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/<[^>]*>/g, '')  // markup that was entity encoded in the feed
  .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, ' ')  // control and direction override characters
  .replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };
const onHost = (u, host) => u.hostname === host || u.hostname.endsWith('.' + host);
const cleanLink = u => (u.protocol === 'https:' && !u.username && !u.password && u.href.length <= 600 ? u.href : null);

function parse(xml, feed) {
  const items = (String(xml).match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, MAX_ITEMS_PER_FEED);
  return items.map(it => {
    let title = decode(tag(it, 'title')), source = feed.source;
    let link = decode(tag(it, 'link'));
    const when = Date.parse(decode(tag(it, 'pubDate')));
    if (feed.publisherInTitle) {
      const pub = decode(tag(it, 'source') || tag(it, 'News:Source'));
      if (pub) { source = pub.slice(0, 60); if (title.endsWith(' - ' + pub)) title = title.slice(0, -(pub.length + 3)); }
    }
    let ok = false;
    try {
      const u = new URL(link);
      if (feed.unwrap) {
        // Bing wraps each story in a click-tracking address; link straight to the publisher's https page instead.
        const real = new URL(u.searchParams.get('url') || '');
        link = onHost(u, feed.host) ? cleanLink(real) : null;
      } else link = onHost(u, feed.host) ? cleanLink(u) : null;
      ok = Boolean(link);
    } catch { /* bad link */ }
    return ok && title ? { title: title.slice(0, 180), link, source, published: Number.isFinite(when) ? new Date(when).toISOString() : null } : null;
  }).filter(Boolean);
}

// Read at most max bytes of a response body, then stop the download.
async function readCapped(r, max) {
  const len = Number(r.headers.get('content-length'));
  if (Number.isFinite(len) && len > max) throw new Error('too large');
  if (!r.body || !r.body.getReader) { const t = await r.text(); if (t.length > max) throw new Error('too large'); return t; }
  const reader = r.body.getReader(), chunks = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch { /* ignore */ } throw new Error('too large'); }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8');
}

const status = {};
let lastGood = null;
async function read(feed) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(feed.url, { signal: ctl.signal, redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (compatible; GoleAwareness/1.0)', accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5' } });
    status[feed.source] = r.status;
    if (!r.ok) return [];
    // A redirect must land on https, on the feed's own site.
    try { const fin = new URL(r.url || feed.url); if (fin.protocol !== 'https:' || !onHost(fin, feed.host)) { status[feed.source] = 'redirected away'; return []; } } catch { return []; }
    const items = parse(await readCapped(r, MAX_FEED_BYTES), feed);
    status[feed.source] = `${r.status}, ${items.length} items`;
    return items;
  } catch (e) { status[feed.source] = e.name === 'AbortError' ? 'timeout' : e.message === 'too large' ? 'too large' : 'error'; return []; } finally { clearTimeout(timer); }
}

async function handler(req, res) {
  res.setHeader('x-content-type-options', 'nosniff');
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405; res.setHeader('allow', 'GET, HEAD'); res.setHeader('content-type', 'application/json; charset=utf-8');
    return res.end(JSON.stringify({ error: 'method not allowed' }));
  }
  let items = [];
  try {
    const lists = await Promise.all(FEEDS.map(read));
    // Prefer MyBroadband; the backup feeds only fill the list up to 8.
    const backup = [...lists[2], ...lists[1]];
    const all = [...lists[0], ...backup.slice(0, Math.max(0, 8 - lists[0].length))];
    const seen = new Set();
    items = all.filter(i => CYBER.test(i.title) && !seen.has(i.title) && seen.add(i.title))
      .sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, 8);
  } catch { items = []; }
  // A feed can refuse a request now and then. A warm server keeps its last good list for up to a day.
  if (items.length) lastGood = { items, at: Date.now() };
  else if (lastGood && Date.now() - lastGood.at < 864e5) items = lastGood.items;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', items.length ? 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600' : 's-maxage=30');
  res.statusCode = 200;
  res.end(req.method === 'HEAD' ? '' : JSON.stringify({ items, updated: new Date().toISOString(), feeds: status }));
}
module.exports = handler;
module.exports.parse = parse;
module.exports.CYBER = CYBER;
module.exports.decode = decode;
