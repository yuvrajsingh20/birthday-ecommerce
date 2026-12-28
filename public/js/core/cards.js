/**
 * The four cards, as the browser knows them: an apology, a series of the two of them, a period card and a
 * wedding invitation. Each is an occasion of its own (occasion.js), and this file has what every page needs
 * to know about it. What each one looks like is in js/cards/<id>/.
 *
 * LIMITS, PLACES and the lists of choices are the server's (server/cards.js), which checks them again.
 * mapsLink() and whatsappNumber() are the server's too (server/validate-cards.js).
 * tests/unit/cards.test.mjs keeps them the same.
 */

/** What the series card is sold as. The server has it too (SERIES_NAME), and so has public/series.html. */
export const SERIES_NAME = 'Wishflix';

/**
 * name      what the shop calls it
 * create    its maker
 * product   the id for Meta and Google (server/cards.js product.id)
 * open      it opens without a PIN, for anyone who has the link
 * theme     the colour of Razorpay's window
 */
export const CARDS = Object.freeze({
  apology: { name: 'Apology card', create: '/apology-card/make', product: 'apology-card', open: false, theme: '#6d3fc0' },
  series: { name: `${SERIES_NAME} card`, create: '/wishflix/make', product: 'series-card', open: false, theme: '#c4122f' },
  period: { name: 'Period card', create: '/period-card/make', product: 'period-card', open: false, theme: '#c8254f' },
  wedding: { name: 'Wedding invitation', create: '/wedding-invitation/make', product: 'wedding-invitation', open: true, theme: '#7d1530' },
});
export const CARD_IDS = Object.freeze(Object.keys(CARDS));

/** The longest texts (in characters, as people count them) and how many of each there can be. */
export const CARD_LIMITS = Object.freeze({
  apology: { messages: 3, message: 90, letter: 400 },
  series: { relation: 24, title: 20, tagline: 90, note: 120, reasons: 5, reason: 90, closing: 50, signoff: 60, quiz: 8, question: 80, options: 4, option: 30, answer: 90 },
  period: { opening: 48, prizes: 3, prize: 50, letter: 200 },
  wedding: { line: 90, venue: 60, address: 120, map: 600, dress: 40, events: 6, event: 40, contact: 40 },
});

/** Where each photo is shown (its `slot`), and how many fit there. */
export const CARD_PLACES = Object.freeze({
  apology: { photo: 5 },
  series: { cover: 1, still: 4, r1: 1, r2: 1, r3: 1, r4: 1, r5: 1 },
  period: { photo: 4 },
  wedding: { couple: 1 },
});
export const photosMax = (id) => Object.values(CARD_PLACES[id]).reduce((a, b) => a + b, 0);

/** What a buyer can choose. */
export const APOLOGY_REASONS = Object.freeze(['words', 'fight', 'absent', 'promise', 'forgot', 'other']);
export const SERIES_GROUPS = Object.freeze(['partner', 'family', 'friends']);
export const SERIES_SECRETS = 4;
export const PERIOD_WHO = Object.freeze(['partner', 'friends', 'sync', 'first']);
export const WEDDING_COLOURS = Object.freeze(['maroon', 'pink', 'saffron', 'peacock', 'lotus']);
export const WEDDING_STYLES = Object.freeze(['palace', 'jhoola']);
/** Behind the link of an invitation: the poster and the video instead of the film (js/cards/wedding/files/page.js). */
export const WEDDING_FILES = '#files';

/** Hosts a guest may be sent to for the way there, and the paths that are maps on them. */
const MAPS = [
  [/^maps\.app\.goo\.gl$/, /^\/./],
  [/^goo\.gl$/, /^\/maps\/./],
  [/^(?:www\.)?google\.(?:com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})$/, /^\/maps(?:\/|$)/],
  [/^maps\.google\.(?:com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})$/, /^\/(?:$|maps(?:\/|$))/], // not /url, which forwards to any site
  [/^maps\.apple\.com$/, /^\//],
  [/^maps\.apple$/, /^\/./],
];

/** Marks nobody sees that some apps copy along with a text: they would become part of the link. */
const UNSEEN = /[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** What people write around a link is no part of it: brackets, quotation marks, the full stop behind it. */
const [BEFORE, BEHIND] = ['(<["\'“‘', '.,;:!?)]>"\'”’…'];
function bare(word) {
  let [from, to] = [0, word.length];
  while (from < to && BEFORE.includes(word[from])) from += 1;
  while (to > from && BEHIND.includes(word[to - 1])) to -= 1;
  return word.slice(from, to);
}

/**
 * The Google (or Apple) Maps link in what was pasted: the maps app shares the place's name, a line break and
 * the link. '' for nothing, null when there is no maps link in it: guests are never sent anywhere else.
 */
export function mapsLink(raw) {
  const s = String(raw == null ? '' : raw).replace(UNSEEN, '').trim();
  if (!s) return '';
  for (const word of s.split(/\s+/).map(bare)) {
    let url;
    try { url = new URL(/^https?:\/\//i.test(word) ? word : `https://${word}`); } catch { continue; }
    if (url.username || url.password || url.port) continue;
    if (!MAPS.some(([host, path]) => host.test(url.hostname) && path.test(url.pathname))) continue;
    url.protocol = 'https:';
    url.hostname = url.hostname.replace(/^((?:www\.|maps\.)?google)\..+$/, '$1.com'); // not every name of that form is Google's
    return url.href;
  }
  return null;
}

/**
 * A phone number WhatsApp can open: '+' and digits. Without a country code it is an Indian mobile number.
 * '' for nothing, null for something else.
 */
export function whatsappNumber(raw) {
  const s = String(raw == null ? '' : raw).replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966)).replace(/\p{Cf}/gu, '').replace(/\p{Pd}/gu, '-').trim();
  if (!s) return '';
  if (/[^\d\s()+.-]/.test(s)) return null;
  const abroad = /^(?:\+|00)/.test(s);
  let digits = s.replace(/\D/g, '');
  if (s.startsWith('00')) digits = digits.slice(2);
  if (!abroad) {
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length === 10) digits = `91${digits}`;
  }
  if (digits.startsWith('91')) return /^91[6-9]\d{9}$/.test(digits) ? `+${digits}` : null;
  return abroad && /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

/** '+919876543210' as people write it: '+91 98765 43210'. */
export function phoneText(number) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(number || '');
  return m ? `+91 ${m[1]} ${m[2]}` : String(number || '');
}
