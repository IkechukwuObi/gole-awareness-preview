// Live South African security headlines for the landing page.
// Reads public RSS feeds on the server (browsers can't, because of CORS), keeps the cyber security stories,
// and returns a short list with each headline's source and link. Vercel caches the answer for 15 minutes.
const FEEDS = [
  { source: 'MyBroadband', url: 'https://mybroadband.co.za/news/category/security/feed', host: 'mybroadband.co.za' }
];
const CYBER = /\b(cyber\w*|hack(ed|er|ers|ing)?|breach(ed|es)?|ransom(ware)?|phish(ing)?|scam(s|mer|mers)?|fraud(sters?)?|malware|data leak|leak(ed)?|attack(s|ed)?|password|popia|information regulator|sim swap|vishing|smishing|spoof(ed|ing)?|identity theft|deepfake|threat|stolen data|compromis(e|ed)|exploit|vulnerab(le|ility|ilities)|security incident|cybercrime|card skimming|banking app|otp)\b/i;

const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };

function parse(xml, feed) {
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  return items.map(it => {
    const title = decode(tag(it, 'title')), link = decode(tag(it, 'link')), when = Date.parse(decode(tag(it, 'pubDate')));
    let ok = false;
    try { const u = new URL(link); ok = u.protocol === 'https:' && (u.hostname === feed.host || u.hostname.endsWith('.' + feed.host)); } catch { /* bad link */ }
    return ok && title ? { title: title.slice(0, 180), link, source: feed.source, published: Number.isFinite(when) ? new Date(when).toISOString() : null } : null;
  }).filter(Boolean);
}

async function read(feed) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(feed.url, { signal: ctl.signal, headers: { 'user-agent': 'GoleAwareness/1.0 (+news headlines)', accept: 'application/rss+xml, application/xml, text/xml' } });
    if (!r.ok) return [];
    return parse(await r.text(), feed);
  } catch { return []; } finally { clearTimeout(timer); }
}

async function handler(req, res) {
  const all = (await Promise.all(FEEDS.map(read))).flat();
  const seen = new Set();
  const items = all.filter(i => CYBER.test(i.title) && !seen.has(i.title) && seen.add(i.title))
    .sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, 8);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', items.length ? 's-maxage=900, stale-while-revalidate=3600' : 's-maxage=120');
  res.statusCode = 200;
  res.end(JSON.stringify({ items, updated: new Date().toISOString() }));
}
module.exports = handler;
module.exports.parse = parse;
module.exports.CYBER = CYBER;
