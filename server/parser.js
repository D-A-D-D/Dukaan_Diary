// Rule-based Hindi / English / Hinglish transaction extractor.
// Works fully offline; used in demo mode and as a fallback when the AI call fails.
import { localDate, addDays } from './db.js';

const DEV_DIGITS = { '०': 0, '१': 1, '२': 2, '३': 3, '४': 4, '५': 5, '६': 6, '७': 7, '८': 8, '९': 9 };

const NUM_WORDS = {
  // Roman Hindi
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6,
  saat: 7, aath: 8, ath: 8, nau: 9, das: 10, dus: 10, gyarah: 11, barah: 12, baarah: 12, pandrah: 15,
  bees: 20, bis: 20, pachees: 25, pachis: 25, tees: 30, tis: 30, chalis: 40, chaalis: 40,
  pachas: 50, pachaas: 50, saath: 60, sattar: 70, assi: 80, nabbe: 90, dedh: 1.5, dhai: 2.5, dhaai: 2.5,
  // English
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Devanagari
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8,
  'नौ': 9, 'दस': 10, 'बीस': 20, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60,
  'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'डेढ़': 1.5, 'ढाई': 2.5,
};
const MULTIPLIERS = {
  sau: 100, so: 100, hundred: 100, 'सौ': 100,
  hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, thousand: 1000, k: 1000, 'हज़ार': 1000, 'हजार': 1000,
  lakh: 100000, lac: 100000, 'लाख': 100000,
};

const KEYWORDS = {
  payment: /\b(jama|wapas|waapas|vapas|lauta\w*|chuka\w*|paid|payment|repaid|returned|received|cleared|settled|bhar diya|bhugtan)\b|जमा|वापस|लौटा|चुका|भुगतान|दे गया|दे गई|दे दिए/i,
  credit: /\b(udhaar|udhar|udhaari|udhari|credit|baaki|baki|khate|khaata|khata|le gaya|le gayi|le gaye|on credit|borrowed|owes)\b|उधार|बाकी|खाते|ले गया|ले गई|ले गए/i,
  expense: /\b(kharcha|kharch|kharche|expense|expenses|bill|kiraya|kiraaya|rent|salary|tankhwah|pagaar|bijli|kharida|kharidi|kharide|purchase|purchased|bought|spent|petrol|diesel|supplier|wholesale|maal mangaya)\b|खर्च|बिल|किराया|पगार|तनख्वाह|बिजली|खरीद|सप्लायर/i,
  sale: /\b(becha|bechi|beche|bech|bikri|bikree|sale|sales|sold|bika|biki|kamaai|kamai|galla|income|earned)\b|बेचा|बेची|बेचे|बिक्री|बिका|कमाई|गल्ला/i,
};

// Words that can sit before "ko/ne/se" but are never a customer name.
const STOP = new Set(`aaj kal parso maine humne hamne mene mai main mera meri mere hum tum aap unhone usne
  isne inhone udhaar udhar rupaye rupaiye rupay rupees rs paise paisa ka ki ke ko ne se aur and the a an
  dukaan dukan shop customer grahak saaman samaan maal bijli bill kiraya din subah shaam raat sab sabko
  wala wale wali bhai bhaiya didi uncle aunty ji sahab saab`.split(/\s+/));
const DEV_STOP = new Set(['आज', 'कल', 'मैंने', 'हमने', 'मेरा', 'उधार', 'रुपये', 'रुपए', 'पैसे', 'दुकान', 'ग्राहक', 'सामान', 'भाई', 'जी']);

const DEV_CONS = {
  'क': 'k', 'ख': 'k', 'ग': 'g', 'घ': 'g', 'च': 'c', 'छ': 'c', 'ज': 'j', 'झ': 'j', 'ट': 't', 'ठ': 't',
  'ड': 'd', 'ढ': 'd', 'ण': 'n', 'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n', 'प': 'p', 'फ': 'f',
  'ब': 'b', 'भ': 'b', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 's', 'ष': 's', 'स': 's',
  'ह': 'h', 'ज़': 'j', 'फ़': 'f', 'क़': 'k', 'ड़': 'd', 'ढ़': 'd',
};

/** Consonant skeleton so "रमेश" and "Ramesh" can be matched without a full transliterator. */
export function skeleton(word) {
  let s = '';
  for (const ch of String(word).normalize('NFC')) {
    if (DEV_CONS[ch]) s += DEV_CONS[ch];
    else if (/[a-z]/i.test(ch)) s += ch.toLowerCase();
  }
  return s
    .replace(/sh/g, 's').replace(/ch/g, 'c').replace(/kh/g, 'k').replace(/gh/g, 'g').replace(/th/g, 't')
    .replace(/dh/g, 'd').replace(/bh/g, 'b').replace(/ph/g, 'f').replace(/w/g, 'v').replace(/z/g, 'j')
    .replace(/q/g, 'k').replace(/x/g, 'ks').replace(/[aeiouh]/g, '').replace(/(.)\1+/g, '$1');
}

function normalizeDigits(text) {
  return text.replace(/[०-९]/g, (d) => DEV_DIGITS[d]);
}

function tokenize(text) {
  return text.toLowerCase().replace(/[₹]/g, ' ₹ ').replace(/[^\p{L}\p{M}\p{N}.,\-₹ ]/gu, ' ').split(/\s+/).filter(Boolean);
}

/** Extract the transaction amount from text (digits, "2 hazaar", "paanch sau", "₹1,200", "2k"). */
export function extractAmount(text) {
  const t = normalizeDigits(text);
  const toks = tokenize(t);
  const candidates = [];
  for (let i = 0; i < toks.length; i++) {
    let tok = toks[i].replace(/^₹/, '');
    const m = tok.match(/^(\d[\d,]*(?:\.\d+)?)(k)?$/);
    if (m) {
      let v = parseFloat(m[1].replace(/,/g, ''));
      if (m[2]) v *= 1000;
      let j = i + 1;
      while (j < toks.length && MULTIPLIERS[toks[j]]) { v *= MULTIPLIERS[toks[j]]; j++; }
      candidates.push({ v, i, money: isMoneyContext(toks, i, j) });
      i = j - 1;
      continue;
    }
    if (NUM_WORDS[tok] !== undefined || MULTIPLIERS[tok]) {
      // Walk a run of number words: "do hazaar paanch sau" => 2500
      let total = 0, cur = 0, j = i, used = false;
      while (j < toks.length && (NUM_WORDS[toks[j]] !== undefined || MULTIPLIERS[toks[j]] || toks[j] === 'and' || toks[j] === 'aur')) {
        const w = toks[j];
        if (w === 'and' || w === 'aur') {
          if (!(NUM_WORDS[toks[j + 1]] !== undefined) || !used) break;
        } else if (MULTIPLIERS[w]) {
          if (w === 'k' || w === 'so') { if (!used) break; }
          const mult = MULTIPLIERS[w];
          if (mult >= 1000) { total += (cur || 1) * mult; cur = 0; } else { cur = (cur || 1) * mult; }
          used = true;
        } else { cur += NUM_WORDS[w]; used = true; }
        j++;
      }
      const v = total + cur;
      // A lone "do"/"ek" is usually a verb/article, not an amount — require money context or a multiplier.
      const hasMult = toks.slice(i, j).some((w) => MULTIPLIERS[w]);
      if (used && v > 0 && (hasMult || isMoneyContext(toks, i, j))) candidates.push({ v, i, money: true });
      if (j > i) i = j - 1;
    }
  }
  if (!candidates.length) return null;
  const best = candidates.find((c) => c.money) || candidates.reduce((a, b) => (b.v > a.v ? b : a));
  return Math.round(best.v * 100) / 100;
}

function isMoneyContext(toks, start, end) {
  const cur = /^(₹|rs\.?|rupay\w*|rupaye|rupaiye|rupees?|rupe|inr|paise|रुपय\S*|रुपए|रुपये|रु)$/;
  const after = [toks[end], toks[end + 1]].filter(Boolean);
  if (toks[start - 1] && cur.test(toks[start - 1])) return true;
  return after.some((w) => cur.test(w) || /^(ka|ki|ke|का|की|के)$/.test(w));
}

export function detectType(text) {
  const t = text.toLowerCase();
  const has = (k) => KEYWORDS[k].test(t);
  // "udhaar wapas kiya" = repayment, so payment beats credit.
  if (has('payment')) return { type: 'payment', confident: true };
  // "Ramesh ne 500 diye" (someone gave us money) vs "Ramesh ko 500 ka saaman diya" (we gave on credit)
  if (has('credit')) return { type: 'credit', confident: true };
  if (has('expense')) return { type: 'expense', confident: true };
  if (has('sale')) return { type: 'sale', confident: true };
  if (/\b\p{L}+\s+(ne|ने)\b.*\b(diye|diya|di|दिए|दिया|दी)\b|ने.*(दिए|दिया)/u.test(t)) return { type: 'payment', confident: false };
  if (/\b\p{L}+\s+(ko|को)\b|\s+को\s+/u.test(t) && /(diye|diya|diyа|दिए|दिया|de diya)/u.test(t)) return { type: 'credit', confident: false };
  return { type: 'sale', confident: false };
}

function titleCase(s) {
  return s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

/** Find the customer name in the text and match it to known customers when possible. */
export function extractCustomer(text, customers = []) {
  const original = normalizeDigits(text).replace(/[,.!?]/g, ' ');
  const words = original.split(/\s+/).filter(Boolean);
  const lower = words.map((w) => w.toLowerCase());
  let name = null;

  // 1) Direct match against existing customers (first name or full name anywhere in the sentence)
  const matched = matchKnown(words, customers);
  if (matched) return { name: matched.name, customerId: matched.id, isNew: false };

  // 2) Hinglish / Hindi particle patterns:  "<Name> ko / ne / se / ka / ki / ke / ji"
  const particles = new Set(['ko', 'ne', 'se', 'ka', 'ki', 'ke', 'ji', 'को', 'ने', 'से', 'का', 'की', 'के', 'जी', 'wale', 'wali', 'वाले']);
  for (let i = 1; i < words.length; i++) {
    if (!particles.has(lower[i])) continue;
    let j = i - 1;
    if (lower[j] === 'ji' || lower[j] === 'जी' || lower[j] === 'bhai' || lower[j] === 'didi') j--;
    if (j < 0) continue;
    const w = words[j];
    if (isNameCandidate(w)) {
      const parts = [w];
      if (j - 1 >= 0 && isNameCandidate(words[j - 1]) && /^\p{Lu}/u.test(words[j - 1]) && /^\p{Lu}/u.test(w)) parts.unshift(words[j - 1]);
      name = parts.join(' ');
      break;
    }
  }
  // 3) English: "to Ramesh", "from Ramesh", "Ramesh paid", "Ramesh took"
  if (!name) {
    const m = original.match(/\b(?:to|from|by|for)\s+(\p{L}+(?:\s+\p{Lu}\p{L}+)?)/u) ||
      original.match(/^(\p{L}+(?:\s+\p{Lu}\p{L}+)?)\s+(?:paid|took|bought|gave|returned|owes|cleared)\b/iu);
    if (m && isNameCandidate(m[1].split(' ')[0])) name = m[1];
  }
  // 4) Sentence starts with the name: "Vikas 2 kilo cheeni le gaya"
  if (!name && isNameCandidate(words[0]) && !/^(sold|paid|received|gave|bought|took)$/i.test(words[0])) {
    name = words[0];
    if (isNameCandidate(words[1]) && /^\p{Lu}/u.test(words[1]) && /^\p{Lu}/u.test(words[0])) name += ' ' + words[1];
  }
  if (!name) return null;
  if (/^[a-z\s]+$/i.test(name)) name = titleCase(name.toLowerCase());
  const again = matchKnown(name.split(' '), customers);
  if (again) return { name: again.name, customerId: again.id, isNew: false };
  return { name, customerId: null, isNew: true };
}

function isNameCandidate(w) {
  if (!w) return false;
  const l = w.toLowerCase();
  if (STOP.has(l) || DEV_STOP.has(w)) return false;
  if (NUM_WORDS[l] !== undefined || MULTIPLIERS[l] || /\d/.test(w)) return false;
  for (const re of Object.values(KEYWORDS)) if (re.test(l)) return false;
  return /^\p{L}[\p{L}\p{M}]+$/u.test(w);
}

function matchKnown(words, customers) {
  if (!customers.length) return null;
  const cand = words.filter(isNameCandidate);
  let best = null;
  for (const c of customers) {
    const cParts = c.name.split(/\s+/);
    const cSkel = cParts.map(skeleton);
    for (let i = 0; i < cand.length; i++) {
      const w = cand[i];
      const ws = skeleton(w);
      if (ws.length < 2) continue;
      // Full-name match scores higher than first-name only
      const firstHit = w.toLowerCase() === cParts[0].toLowerCase() || ws === cSkel[0];
      if (!firstHit) continue;
      let score = 1;
      if (cParts[1] && cand[i + 1] && (cand[i + 1].toLowerCase() === cParts[1].toLowerCase() || skeleton(cand[i + 1]) === cSkel[1])) score = 2;
      if (!best || score > best.score) best = { ...c, score };
    }
  }
  return best;
}

export function detectDate(text) {
  const t = text.toLowerCase();
  const today = localDate();
  if (/\b(parso|parson)\b|परसों/.test(t)) return addDays(today, -2);
  if (/\b(kal|yesterday|kल)\b|कल/.test(t)) return addDays(today, -1);
  return today;
}

function makeDescription(text, type) {
  let d = text.trim().replace(/\s+/g, ' ');
  if (d.length > 140) d = d.slice(0, 137) + '…';
  if (!d) d = { sale: 'Bikri', expense: 'Kharcha', credit: 'Udhaar', payment: 'Udhaar wapas' }[type];
  return d.charAt(0).toUpperCase() + d.slice(1);
}

function parseOne(text, customers) {
  const amount = extractAmount(text);
  const { type, confident } = detectType(text);
  const cust = type === 'credit' || type === 'payment' || /\b(ko|ne|se)\b|को|ने|से/.test(text.toLowerCase())
    ? extractCustomer(text, customers) : null;
  return {
    type,
    amount,
    customerName: type === 'credit' || type === 'payment' ? cust?.name || null : null,
    customerId: type === 'credit' || type === 'payment' ? cust?.customerId || null : null,
    description: makeDescription(text, type),
    date: detectDate(text),
    _typeConfident: confident,
    _hasCustomer: !!cust,
    _cust: cust,
  };
}

/**
 * Parse an utterance into one or more transactions.
 * "Ramesh ko 500 udhaar aur Sunita ne 200 jama kiye" => two transactions.
 */
export function parseTranscript(text, customers = []) {
  const clean = String(text || '').trim();
  if (!clean) return { transactions: [], engine: 'rules' };
  const parts = clean.split(/\s*(?:,|;|\baur\b|\band\b|\bphir\b|और|फिर)\s*/i).filter(Boolean);
  let txs = parts.map((p) => parseOne(p, customers));
  const withAmount = txs.filter((t) => t.amount);
  if (withAmount.length <= 1) {
    txs = [parseOne(clean, customers)];
  } else {
    // Merge parts without amounts into neighbours; inherit missing type/customer from neighbours.
    txs = txs.filter((t) => t.amount);
    for (let i = 0; i < txs.length; i++) {
      const t = txs[i];
      if (!t._typeConfident) {
        const n = txs.slice(i + 1).find((x) => x._typeConfident) || txs.slice(0, i).reverse().find((x) => x._typeConfident);
        if (n) t.type = n.type;
      }
    }
    for (let i = 0; i < txs.length; i++) {
      const t = txs[i];
      if ((t.type === 'credit' || t.type === 'payment') && !t.customerName) {
        const prev = txs.slice(0, i).reverse().find((x) => x._cust) || txs.slice(i + 1).find((x) => x._cust);
        if (prev) { t.customerName = prev._cust.name; t.customerId = prev._cust.customerId; }
      }
    }
  }
  return {
    engine: 'rules',
    transactions: txs.map(({ _typeConfident, _hasCustomer, _cust, ...t }) => ({
      ...t,
      confidence: _typeConfident && t.amount ? 'high' : t.amount ? 'medium' : 'low',
    })),
  };
}
