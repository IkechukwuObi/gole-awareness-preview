// Cloudflare Worker port of api/news.js (Vercel). Same feeds, same hardening; answers GET/HEAD /api/news only.
// Live South African security headlines for the landing page.
// Reads public RSS feeds on the server (browsers can't, because of CORS), keeps the cyber security stories,
// and returns a short list with each headline's source and link. Cloudflare's edge cache keeps the answer for 15 minutes.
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
  const all = new Uint8Array(size); let o = 0; for (const c of chunks) { all.set(c, o); o += c.byteLength; }
  return new TextDecoder('utf-8').decode(all);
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


async function news(request, ctx) {
  const json = (body, status, extra = {}) => new Response(request.method === 'HEAD' ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...extra } });
  if (request.method !== 'GET' && request.method !== 'HEAD') return json({ error: 'method not allowed' }, 405, { allow: 'GET, HEAD' });
  const cache = caches.default, key = new Request(new URL('/api/news', request.url).toString(), { method: 'GET' });
  const hit = await cache.match(key); if (hit) return request.method === 'HEAD' ? new Response(null, hit) : hit;
  let items = [];
  try {
    const lists = await Promise.all(FEEDS.map(read));
    const backup = [...lists[2], ...lists[1]];
    const all = [...lists[0], ...backup.slice(0, Math.max(0, 8 - lists[0].length))];
    const seen = new Set();
    items = all.filter(i => CYBER.test(i.title) && !seen.has(i.title) && seen.add(i.title))
      .sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, 8);
  } catch { items = []; }
  if (items.length) lastGood = { items, at: Date.now() };
  else if (lastGood && Date.now() - lastGood.at < 864e5) items = lastGood.items;
  const res = new Response(JSON.stringify({ items, updated: new Date().toISOString(), feeds: status }), { status: 200, headers: {
    'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff',
    'cache-control': items.length ? 'public, max-age=300, s-maxage=900, stale-while-revalidate=3600' : 'public, max-age=30, s-maxage=30' } });
  ctx.waitUntil(cache.put(key, res.clone()));
  return request.method === 'HEAD' ? new Response(null, res) : res;
}

export { parse, CYBER, decode };
import { accounts, verify } from './accounts.mjs';

// Security headers on every answer, the Worker's own and the static files', in case the _headers file is not applied
// to a response (it covers the static files; the API answers come from here).
const BASE_HEADERS = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin', 'cross-origin-opener-policy': 'same-origin'
};
function secure(res, api) {
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(BASE_HEADERS)) if (!h.has(k)) h.set(k, v);
  if (api) { h.set('content-security-policy', "default-src 'none'; frame-ancestors 'none'"); if (!h.has('cache-control')) h.set('cache-control', 'no-store'); }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    let res;
    if (url.pathname === '/api/news') res = await news(request, ctx);
    else if (url.pathname.startsWith('/api/verify/') && request.method === 'GET') res = await verify(env, decodeURIComponent(url.pathname.slice(12)));
    else if (url.pathname.startsWith('/api/')) res = await accounts(request, env, url.pathname);
    else res = await env.ASSETS.fetch(request);
    return secure(res, url.pathname.startsWith('/api/'));
  }
};
