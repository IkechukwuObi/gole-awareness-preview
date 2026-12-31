// Pronunciation lexicon for the browser voices. Applied to the SPOKEN text only: captions keep the real spelling.
// Matching is whole word (or whole phrase) and ignores case. Longer phrases win over single words.
//
// To change a pronunciation: edit `say` and set `status` to 'owner'. Respell the word the way an English
// newsreader would read it aloud; hyphens split syllables, CAPITALS are not needed (voices ignore stress marks).
// To try a respelling live, open the browser console on any page and run:
//   GolePronounce.test('Naledi', 'Nah-leh-dee')     speaks the respelling with the current narrator voice
//   GolePronounce.set('Naledi', 'Nah-leh-dee')      uses it for the rest of this browser session
//   GolePronounce.list()                            prints every entry with its status
// Pre-rendered studio audio (if ever added) is generated from its own text and is not affected.
export const LEXICON = {
  // greetings and slang
  'Dumelang': { say: 'Doo-meh-lahng', status: 'owner' },  // owner chose Dumelang over Sawubona (11 Dec): doo-MEH-lahng
  'eish': { say: 'aysh', status: 'guess, awaiting owner' },
  'Mzansi': { say: 'Mm-zahn-zee', status: 'guess, awaiting owner' },
  'lekker': { say: 'lekker', status: 'guess, awaiting owner' },
  'braai': { say: 'bry', status: 'guess, awaiting owner' },
  'ubuntu': { say: 'oo-boon-too', status: 'guess, awaiting owner' },
  'Siyabonga': { say: 'See-yah-bong-gah', status: 'guess, awaiting owner' },
  // first names
  'Naledi': { say: 'Nah-leh-dee', status: 'guess, awaiting owner (owner said: Naledi, not Naledai)' },
  'Thandi': { say: 'Tahn-dee', status: 'guess, awaiting owner' },
  'Thandeka': { say: 'Tahn-deh-kah', status: 'guess, awaiting owner' },
  'Thabo': { say: 'Tah-boh', status: 'guess, awaiting owner' },
  'Sipho': { say: 'See-poh', status: 'guess, awaiting owner' },
  'Lerato': { say: 'Leh-rah-toh', status: 'guess, awaiting owner' },
  'Zanele': { say: 'Zah-neh-leh', status: 'guess, awaiting owner' },
  'Khaya': { say: 'Kah-yah', status: 'guess, awaiting owner' },
  'Kagiso': { say: 'Kah-hee-soh', status: 'guess, awaiting owner' },
  'Lebo': { say: 'Leh-boh', status: 'guess, awaiting owner' },
  'Kabelo': { say: 'Kah-beh-loh', status: 'guess, awaiting owner' },
  'Sello': { say: 'Seh-loh', status: 'guess, awaiting owner' },
  'Bongani': { say: 'Bon-gah-nee', status: 'guess, awaiting owner' },
  'Tumi': { say: 'Too-mee', status: 'guess, awaiting owner' },
  'Bheki': { say: 'Beh-kee', status: 'guess, awaiting owner' },
  'Sizwe': { say: 'Seez-weh', status: 'guess, awaiting owner' },
  'Neo': { say: 'Neh-oh', status: 'guess, awaiting owner' },
  'Mandla': { say: 'Mahn-dlah', status: 'guess, awaiting owner' },
  'Themba': { say: 'Tem-bah', status: 'guess, awaiting owner' },
  'Zodwa': { say: 'Zod-wah', status: 'guess, awaiting owner' },
  'Kopano': { say: 'Koh-pah-noh', status: 'guess, awaiting owner' },
  'Liezl': { say: 'Lee-zul', status: 'guess, awaiting owner' },
  'Pieter': { say: 'Pee-ter', status: 'guess, awaiting owner' },
  'Johan': { say: 'Yoh-hahn', status: 'guess, awaiting owner' },
  'Ruan': { say: 'Roo-ahn', status: 'guess, awaiting owner' },
  'Annemarie': { say: 'Ah-nuh-mah-ree', status: 'guess, awaiting owner' },
  'Dewald': { say: 'Deh-vahlt', status: 'guess, awaiting owner' },
  // surnames
  'Mokoena': { say: 'Moh-kweh-nah', status: 'guess, awaiting owner' },
  'Nkosi': { say: 'Nn-koh-see', status: 'guess, awaiting owner' },
  'Khumalo': { say: 'Koo-mah-loh', status: 'guess, awaiting owner' },
  'Molefe': { say: 'Moh-leh-feh', status: 'guess, awaiting owner' },
  'Dube': { say: 'Doo-beh', status: 'guess, awaiting owner' },
  'Mahlangu': { say: 'Mah-shlahn-goo', status: 'guess, awaiting owner' },
  'Zwane': { say: 'Zwah-neh', status: 'guess, awaiting owner' },
  'Ndlovu': { say: 'Nn-dloh-voo', status: 'guess, awaiting owner' },
  'Sithole': { say: 'See-toh-leh', status: 'guess, awaiting owner' },
  'Mabuza': { say: 'Mah-boo-zah', status: 'guess, awaiting owner' },
  'Radebe': { say: 'Rah-deh-beh', status: 'guess, awaiting owner' },
  'Dlamini': { say: 'Dlah-mee-nee', status: 'guess, awaiting owner' },
  'Sefolo': { say: 'Seh-foh-loh', status: 'guess, awaiting owner' },
  'Khoza': { say: 'Koh-zah', status: 'guess, awaiting owner' },
  'Mazibuko': { say: 'Mah-zee-boo-koh', status: 'guess, awaiting owner' },
  'Ramaphosa': { say: 'Rah-mah-poh-sah', status: 'guess, awaiting owner' },
  'Coetzee': { say: 'Koot-see-uh', status: 'guess, awaiting owner' },
  'Botha': { say: 'Boo-tah', status: 'guess, awaiting owner' },
  'Venter': { say: 'Fen-ter', status: 'guess, awaiting owner' },
  'Meyer': { say: 'May-er', status: 'guess, awaiting owner' },
  'van Wyk': { say: 'fun Vayk', status: 'guess, awaiting owner' },
  'van der Merwe': { say: 'fun der Mair-veh', status: 'guess, awaiting owner' },
  'Steyn': { say: 'Stayn', status: 'guess, awaiting owner' },
  'Visser': { say: 'Fisser', status: 'guess, awaiting owner' },
  'Naidoo': { say: 'Nye-doo', status: 'guess, awaiting owner' },
  'Pillay': { say: 'Pil-lay', status: 'guess, awaiting owner' },
  // places and organisations
  'Polokwane': { say: 'Poh-loh-kwah-neh', status: 'guess, awaiting owner' },
  'Gqeberha': { say: 'Geh-beh-ha', status: 'guess, awaiting owner (the Gq is a click; voices cannot click)' },
  'Umhlanga': { say: 'Oom-shlahn-gah', status: 'guess, awaiting owner' },
  'Tshwane': { say: 'Tshwah-neh', status: 'guess, awaiting owner' },
  'Ekurhuleni': { say: 'Eh-koo-roo-leh-nee', status: 'guess, awaiting owner' },
  'Thekwini': { say: 'Teh-kwee-nee', status: 'guess, awaiting owner' },
  'Thembisa': { say: 'Tem-bee-sah', status: 'guess, awaiting owner' },
  'Tzaneen': { say: 'Tsah-neen', status: 'guess, awaiting owner' },
  'Mpumalanga': { say: 'Mm-poo-mah-lahn-gah', status: 'guess, awaiting owner' },
  'Limpopo': { say: 'Lim-poh-poh', status: 'guess, awaiting owner' },
  'Gauteng': { say: 'How-teng', status: 'guess, awaiting owner' },
  'Bushveld': { say: 'Boosh-felt', status: 'guess, awaiting owner' },
  'Highveld': { say: 'High-felt', status: 'guess, awaiting owner' },
  'Mopani': { say: 'Moh-pah-nee', status: 'guess, awaiting owner' },
  'Khanyisa': { say: 'Kahn-yee-sah', status: 'guess, awaiting owner' },
  'Imali': { say: 'Ee-mah-lee', status: 'guess, awaiting owner' },
  'POPIA': { say: 'Poh-pee-ah', status: 'guess, awaiting owner' },
  'SASSA': { say: 'Sah-sah', status: 'guess, awaiting owner' },
  // more names, places, brands and acronyms flagged by the course QA reviews (names-A.json, names-B.json)
  'Thabiso': { say: 'Tah-bee-soh', status: 'guess, awaiting owner' },
  'Ledwaba': { say: 'Leh-dwah-bah', status: 'guess, awaiting owner' },
  'Kgosi': { say: 'Khoh-see', status: 'guess, awaiting owner' },
  'Umlazi': { say: 'Oom-lah-zee', status: 'guess, awaiting owner' },
  'Shaka': { say: 'Shah-kah', status: 'guess, awaiting owner' },
  'Aisha': { say: 'Eye-ee-sha', status: 'guess, awaiting owner' },
  'Patel': { say: 'Puh-tel', status: 'guess, awaiting owner' },
  'Chantal': { say: 'Shahn-tal', status: 'guess, awaiting owner' },
  'Ravi': { say: 'Rah-vee', status: 'guess, awaiting owner' },
  'Fatima': { say: 'Fah-tee-mah', status: 'guess, awaiting owner' },
  'Motsepe': { say: 'Moh-tseh-peh', status: 'guess, awaiting owner' },
  'Kwena': { say: 'Kweh-nah', status: 'guess, awaiting owner' },
  'Kwela': { say: 'Kweh-lah', status: 'guess, awaiting owner' },
  'Karoo': { say: 'Kuh-roo', status: 'guess, awaiting owner' },
  'Masakhane': { say: 'Mah-sah-kah-neh', status: 'guess, awaiting owner' },
  'Isibani': { say: 'Ee-see-bah-nee', status: 'guess, awaiting owner' },
  'Zenzele': { say: 'Zen-zeh-leh', status: 'guess, awaiting owner' },
  'Ilanga': { say: 'Ee-lahn-gah', status: 'guess, awaiting owner' },
  'eKhaya': { say: 'Eh-kah-yah', status: 'guess, awaiting owner' },
  'Kasi': { say: 'Kah-see', status: 'guess, awaiting owner' },
  'Rondebosch': { say: 'Ron-duh-bos', status: 'guess, awaiting owner' },
  'stokvel': { say: 'stork-fel', status: 'guess, awaiting owner' },
  'bakkie': { say: 'buck-ee', status: 'guess, awaiting owner' },
  'FICA': { say: 'Fee-kah', status: 'guess, awaiting owner' },
  'SAPS': { say: 'S A P S', status: 'guess, awaiting owner' },
  'SITA': { say: 'See-tah', status: 'guess, awaiting owner' },
  'SABRIC': { say: 'Sab-rick', status: 'guess, awaiting owner' },
  'FSCA': { say: 'F S C A', status: 'guess, awaiting owner' },
  'ESET': { say: 'Ee-set', status: 'guess, awaiting owner' },
  'TVET': { say: 'Tee-vet', status: 'guess, awaiting owner' },
  'APK': { say: 'A P K', status: 'guess, awaiting owner' },
  'SOC': { say: 'sock', status: 'guess, awaiting owner' },
  'Stats SA': { say: 'Stats S A', status: 'guess, awaiting owner' },
  'OR Tambo': { say: 'O R Tambo', status: 'guess, awaiting owner' },
  'e-toll': { say: 'ee-toll', status: 'guess, awaiting owner' },
  'eFiling': { say: 'ee-filing', status: 'guess, awaiting owner' },
  'Microsoft 365': { say: 'Microsoft three six five', status: 'guess, awaiting owner' },
  // easier names chosen 11 Dec after the owner dropped Ayanda, Nomsa and similar
  'Lesedi': { say: 'Leh-seh-dee', status: 'guess, awaiting owner' },
  'Thato': { say: 'Tah-toh', status: 'guess, awaiting owner' },
  'Dineo': { say: 'Dee-neh-oh', status: 'guess, awaiting owner' },
  'Karabo': { say: 'Kah-rah-boh', status: 'guess, awaiting owner' },
  'Masego': { say: 'Mah-seh-goh', status: 'guess, awaiting owner' },
  'Tebogo': { say: 'Teh-boh-goh', status: 'guess, awaiting owner' },
  'Lethabo': { say: 'Leh-tah-boh', status: 'guess, awaiting owner' },
  'Tumelo': { say: 'Too-meh-loh', status: 'guess, awaiting owner' },
  'Busi': { say: 'Boo-see', status: 'guess, awaiting owner' },
  'Palesa': { say: 'Pah-leh-sah', status: 'guess, awaiting owner' },
  'Musa': { say: 'Moo-sah', status: 'guess, awaiting owner' },
  'Baloyi': { say: 'Bah-loh-yee', status: 'guess, awaiting owner' },
  'Maseko': { say: 'Mah-seh-koh', status: 'guess, awaiting owner' },
  'Mabaso': { say: 'Mah-bah-soh', status: 'guess, awaiting owner' },
  'Moloi': { say: 'Moh-loy', status: 'guess, awaiting owner' },
  'Tau': { say: 'Tow', status: 'guess, awaiting owner' },
  // names added by the cast balance pass (balance.md)
  'Moodley': { say: 'Mood-lee', status: 'guess, awaiting owner' },
  'Kiran': { say: 'Kee-run', status: 'guess, awaiting owner' },
  'Sifiso': { say: 'See-fee-soh', status: 'guess, awaiting owner' },
  'Tshepo': { say: 'Tseh-poh', status: 'guess, awaiting owner' },
  'Pretorius': { say: 'Preh-toh-ree-us', status: 'guess, awaiting owner' },
  'Werner': { say: 'Vair-ner', status: 'guess, awaiting owner' },
  'Pienaar': { say: 'Pee-nahr', status: 'guess, awaiting owner' },
  'Jaco': { say: 'Yah-koh', status: 'guess, awaiting owner' },
  'Kruger': { say: 'Kroo-ger', status: 'guess, awaiting owner' }
};

// Session overrides from the console helper, kept in this tab only.
const OVERRIDES = {};
try { Object.assign(OVERRIDES, JSON.parse(sessionStorage.getItem('gs-lexicon') || '{}')); } catch { /* storage unavailable */ }

let rx = null, index = null;
function build() {
  index = new Map();
  for (const [k, v] of Object.entries(LEXICON)) index.set(k.toLowerCase(), v.say);
  for (const [k, v] of Object.entries(OVERRIDES)) index.set(k.toLowerCase(), v);
  const keys = [...index.keys()].sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
  rx = keys.length ? new RegExp(`\\b(?:${keys.join('|')})\\b`, 'gi') : null;  // no lookbehind: older iPhones (Safari before 16.4) reject it
}

// One substitution pass: replaces every match of rx with fn(match, ...groups) and keeps a map back to the input.
function subst(text, rx, fn) {
  const map = []; let out = '', last = 0;
  text.replace(rx, (...a) => {
    const m = a[0], i = a.at(-2), say = fn(...a);
    if (say == null || say === m) return m;
    out += text.slice(last, i);
    map.push([out.length, i, say.length, m.length]);
    out += say; last = i + m.length;
    return m;
  });
  if (!map.length) return { text, toSource: k => k };
  out += text.slice(last);
  const toSource = k => {
    let delta = 0;
    for (const [o, s, ol, sl] of map) {
      if (k < o) break;
      if (k < o + ol) return s;
      delta = s + sl - (o + ol);
    }
    return k + delta;
  };
  return { text: out, toSource };
}

// Numbers as South Africans write them: a space between thousands ("R500 000", "18 000") and R for rand. Voices read
// "18 000" as two numbers and "R" as the letter, so amounts become "500000 rand" and grouped numbers lose the space.
// Phone numbers ("0860 555 123") are left alone. "Windows+R" becomes "Windows plus R".
const AMOUNT = /\bR ?(\d{1,3}(?:[ ,]\d{3})+|\d+)(?:[.,](\d{1,2}))?(?: (million|billion|thousand))?(?![\d])/g;
const GROUPED = /\b\d{1,3}(?: \d{3})+\b/g;
const PLUS = /\b([A-Za-z]{1,8})\+([A-Za-z0-9])\b/g, BRANDPLUS = /(^|\s)\+([A-Z]{2,})\b/g;  // "+MORE" is said "plus more"
// Web addresses and email addresses: voices spell "https colon slash slash" or skip the dots. Speak them as people do:
// "phishing at sars dot gov dot za", "microsoft dot com slash devicelogin". A query string (?...) is left out, and a
// full stop at the end of a sentence stays.
const WEB = /\b(?:https?:\/\/)?((?:[a-z0-9][a-z0-9._-]*@)?(?:[a-z0-9-]+\.)+[a-z]{2,})((?:\/[^\s]*[^\s.,;:!?)"'’”])?\/?)/gi;
function web(text) {
  return subst(text, WEB, (m, host, path) => {
    const [user, domain] = host.includes('@') ? host.split('@') : [null, host];
    const said = domain.split('.').join(' dot ') + String(path || '').split(/[?#]/)[0].split('/').filter(Boolean).map(x => ` slash ${x}`).join('');
    return user ? `${user} at ${said}` : said;
  });
}
function numbers(text0) {
  const w = web(text0), text = w.text;
  const a = subst(text, AMOUNT, (m, n, f, big) => {
    const whole = n.replace(/[ ,]/g, '');
    if (big) return `${whole}${f ? '.' + f : ''} ${big} rand`;
    return `${whole} rand${f && +f ? ` ${+f} cents` : ''}`;
  });
  // left alone: phone numbers (a digit group before or after) and reference codes ("SP 448 120")
  const b = subst(a.text, GROUPED, (m, i, str) => ((str[i - 1] === ' ' && /\d/.test(str[i - 2] || '')) || /^ \d/.test(str.slice(i + m.length, i + m.length + 2)) || /\b[A-Z]{1,4} $/.test(str.slice(Math.max(0, i - 5), i)) ? null : m.replace(/ /g, '')));
  const c = subst(b.text, PLUS, (m, x, y) => `${x} plus ${y}`);
  const d = subst(c.text, BRANDPLUS, (m, sp, x) => `${sp}plus ${x.toLowerCase()}`);
  return { text: d.text, toSource: k => w.toSource(a.toSource(b.toSource(c.toSource(d.toSource(k))))) };
}

// Returns the text to speak and a function that maps a character index in that text back to the original text,
// so lip sync and caption progress still follow the caption the learner reads.
export function respell(text) {
  if (!rx) build();
  const n = numbers(text);
  if (!rx) return n;
  const w = subst(n.text, rx, m => index.get(m.toLowerCase().replace(/\s+/g, ' ')));
  return { text: w.text, toSource: k => n.toSource(w.toSource(k)) };
}

export function setPronunciation(word, say) {
  OVERRIDES[word] = say; build();
  try { sessionStorage.setItem('gs-lexicon', JSON.stringify(OVERRIDES)); } catch { /* ignore */ }
}
export const listPronunciations = () => Object.entries(LEXICON).map(([word, v]) => ({ word, say: OVERRIDES[word] || v.say, status: OVERRIDES[word] ? 'session override' : v.status }));
