// Live South African security headlines for the landing page.
// Reads public RSS feeds on the server (browsers can't, because of CORS), keeps the cyber security stories,
// and returns a short list with each headline's source and link. Vercel caches the answer for 15 minutes.
// MyBroadband first. Google News search for South African cyber security stories backs it up, because news sites
// sometimes turn away requests from cloud servers; those headlines carry their own publisher's name.
const FEEDS = [
  { source: 'MyBroadband', url: 'https://mybroadband.co.za/news/category/security/feed', host: 'mybroadband.co.za' },
  { source: 'Google News', url: 'https://news.google.com/rss/search?q=%22South+Africa%22+(cyber+OR+hackers+OR+ransomware+OR+%22data+breach%22)+when:14d&hl=en-ZA&gl=ZA&ceid=ZA:en', host: 'news.google.com', publisherInTitle: true }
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
    let title = decode(tag(it, 'title')), source = feed.source;
    const link = decode(tag(it, 'link')), when = Date.parse(decode(tag(it, 'pubDate')));
    if (feed.publisherInTitle) {
      const pub = decode(tag(it, 'source'));
      if (pub) { source = pub.slice(0, 60); if (title.endsWith(' - ' + pub)) title = title.slice(0, -(pub.length + 3)); }
    }
    let ok = false;
    try { const u = new URL(link); ok = u.protocol === 'https:' && (u.hostname === feed.host || u.hostname.endsWith('.' + feed.host)); } catch { /* bad link */ }
    return ok && title ? { title: title.slice(0, 180), link, source, published: Number.isFinite(when) ? new Date(when).toISOString() : null } : null;
  }).filter(Boolean);
}

const status = {};
async function read(feed) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(feed.url, { signal: ctl.signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; GoleAwareness/1.0; +https://gole-awareness-preview.vercel.app)', accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5' } });
    status[feed.source] = r.status;
    if (!r.ok) return [];
    const items = parse(await r.text(), feed);
    status[feed.source] = `${r.status}, ${items.length} items`;
    return items;
  } catch (e) { status[feed.source] = e.name === 'AbortError' ? 'timeout' : 'error'; return []; } finally { clearTimeout(timer); }
}

async function handler(req, res) {
  const lists = await Promise.all(FEEDS.map(read));
  // Prefer MyBroadband; take up to 4 from the backup feed only to fill the list.
  const all = [...lists[0], ...(lists[0].length >= 5 ? [] : lists.slice(1).flat().slice(0, 4 + Math.max(0, 5 - lists[0].length)))];
  const seen = new Set();
  const items = all.filter(i => CYBER.test(i.title) && !seen.has(i.title) && seen.add(i.title))
    .sort((a, b) => (b.published || '').localeCompare(a.published || '')).slice(0, 8);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', items.length ? 's-maxage=900, stale-while-revalidate=3600' : 's-maxage=120');
  res.statusCode = 200;
  res.end(JSON.stringify({ items, updated: new Date().toISOString(), feeds: status }));
}
module.exports = handler;
module.exports.parse = parse;
module.exports.CYBER = CYBER;
