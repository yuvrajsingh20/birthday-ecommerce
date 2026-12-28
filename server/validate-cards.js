/**
 * Validates what a buyer sends for one of the cards (cards.js): a new one (POST /api/gifts), and the
 * changes to one that is already paid for (POST /api/gifts/:id/card). Same rules as validate.js: text is
 * stored as typed, without control characters, and shown with textContent only.
 */
import { config } from './config.js';
import { CARD_LIMITS, CARD_PLACES, APOLOGY_REASONS, SERIES_GROUPS, SERIES_SECRETS, PERIOD_WHO, WEDDING_COLOURS, WEDDING_STYLES, isCard, isOpen } from './cards.js';
import { ValidationError, text, uploadedPhoto, takeSlot, editedPhotos, giftPin, buyerContact, clientRefOf } from './validate.js';

const object = (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ValidationError(field, 'type');
  return value;
};
const list = (value, field, max) => {
  if (!Array.isArray(value)) throw new ValidationError(field, 'type');
  if (value.length > max) throw new ValidationError(field, 'too_many');
  return value;
};
const choice = (value, field, options) => {
  if (!options.includes(value)) throw new ValidationError(field, 'unknown');
  return value;
};
/** Up to `count` texts. Empty ones are left out. */
const texts = (value, field, count, max) => list(value, field, count).map((s, i) => text(s, `${field}.${i}`, { max })).filter(Boolean);

/* ------------------------------------------------------------------ dates, links and numbers */
/** 'YYYY-MM-DD', a day that exists. '' stays '' unless it is required. */
function day(value, field, { required = false } = {}) {
  const s = value == null ? '' : value;
  if (s === '' && !required) return '';
  const m = typeof s === 'string' && /^(20\d\d)-(\d\d)-(\d\d)$/.exec(s);
  const date = m && new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (!m || date.toISOString().slice(0, 10) !== s) throw new ValidationError(field, s === '' ? 'required' : 'format');
  return s;
}

/** 'HH:MM' on a 24-hour clock, or ''. */
function clock(value, field) {
  const s = value == null ? '' : value;
  if (s !== '' && !(typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))) throw new ValidationError(field, 'format');
  return s;
}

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
 * Kept identical in public/js/core/cards.js (tests/unit/cards.test.mjs).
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
 * '' for nothing, null for something else. Kept identical in public/js/core/cards.js (same test).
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

/* ------------------------------------------------------------------ what is in each card */
const CONTENT = {
  apology(body, L) {
    const card = object(body.card, 'card');
    return {
      letter: text(body.letter, 'letter', { max: L.letter, required: true, multiline: true }),
      card: {
        reason: choice(card.reason, 'card.reason', APOLOGY_REASONS),
        messages: texts(card.messages, 'card.messages', L.messages, L.message),
      },
    };
  },

  series(body, L) {
    const card = object(body.card, 'card');
    const group = choice(card.group, 'card.group', SERIES_GROUPS);
    const reasons = texts(card.reasons, 'card.reasons', L.reasons, L.reason);
    if (!reasons.length) throw new ValidationError('card.reasons', 'required');
    const quiz = list(card.quiz == null ? [] : card.quiz, 'card.quiz', L.quiz).map((item, i) => {
      const at = `card.quiz.${i}`;
      const { q, options, right, note } = object(item, at);
      const all = list(options, `${at}.options`, L.options).map((o, n) => text(o, `${at}.options.${n}`, { max: L.option }));
      if (!Number.isInteger(right) || !all[right]) throw new ValidationError(`${at}.right`, 'required');
      const filled = all.filter(Boolean);
      if (filled.length < 2) throw new ValidationError(`${at}.options`, 'required');
      return {
        q: text(q, `${at}.q`, { max: L.question, required: true }),
        options: filled,
        right: all.slice(0, right).filter(Boolean).length, // the empty ones before it are gone
        note: text(note, `${at}.note`, { max: L.answer }),
      };
    });
    return {
      letter: '',
      card: {
        group,
        relation: text(card.relation, 'card.relation', { max: L.relation }),
        title: text(card.title, 'card.title', { max: L.title, required: true }),
        tagline: text(card.tagline, 'card.tagline', { max: L.tagline }),
        note: text(card.note, 'card.note', { max: L.note }),
        reasons,
        closing: text(card.closing, 'card.closing', { max: L.closing }),
        signoff: text(card.signoff, 'card.signoff', { max: L.signoff }),
        // Which of our film titles make up the hidden sentence. The titles are the film's own.
        secret: choice(card.secret, 'card.secret', Array.from({ length: SERIES_SECRETS }, (_, n) => `${group}-${n + 1}`)),
        quiz,
      },
    };
  },

  period(body, L) {
    const card = object(body.card, 'card');
    const prizes = texts(card.prizes, 'card.prizes', L.prizes, L.prize);
    if (!prizes.length) throw new ValidationError('card.prizes', 'required');
    return {
      letter: text(body.letter, 'letter', { max: L.letter, multiline: true }),
      card: {
        who: choice(card.who, 'card.who', PERIOD_WHO),
        opening: text(card.opening, 'card.opening', { max: L.opening }),
        prizes,
      },
    };
  },

  wedding(body, L) {
    const card = object(body.card, 'card');
    const map = mapsLink(card.map);
    if (map === null) throw new ValidationError('card.map', 'format');
    if (map.length > L.map) throw new ValidationError('card.map', 'too_long');
    const phone = whatsappNumber(card.rsvpPhone);
    if (phone === null) throw new ValidationError('card.rsvpPhone', 'format');
    const events = list(card.events == null ? [] : card.events, 'card.events', L.events).map((item, i) => {
      const at = `card.events.${i}`;
      const event = object(item, at);
      const same = event.same !== false;
      return {
        name: text(event.name, `${at}.name`, { max: L.event, required: true }),
        date: day(event.date, `${at}.date`, { required: true }),
        time: clock(event.time, `${at}.time`),
        same, // at the wedding's venue
        venue: same ? '' : text(event.venue, `${at}.venue`, { max: L.venue }),
        dress: text(event.dress, `${at}.dress`, { max: L.dress }),
      };
    });
    return {
      letter: '',
      card: {
        line: text(card.line, 'card.line', { max: L.line }),
        date: day(card.date, 'card.date', { required: true }),
        time: clock(card.time, 'card.time'),
        venue: text(card.venue, 'card.venue', { max: L.venue, required: true }),
        address: text(card.address, 'card.address', { max: L.address }),
        map,
        dress: text(card.dress, 'card.dress', { max: L.dress }),
        events,
        rsvpName: text(card.rsvpName, 'card.rsvpName', { max: L.contact }),
        rsvpPhone: phone,
        colour: choice(card.colour, 'card.colour', WEDDING_COLOURS),
        style: choice(card.style, 'card.style', WEDDING_STYLES),
      },
    };
  },
};

/** The two names and everything the buyer wrote. */
function content(id, body) {
  const max = config.limits.nameMax;
  return {
    recipient: text(body.recipient, 'recipient', { max, required: true }),
    sender: text(body.sender, 'sender', { max, required: true }),
    ...CONTENT[id](body, CARD_LIMITS[id]),
  };
}

const places = (id) => new Map(Object.entries(CARD_PLACES[id]));

/** A new card, in the same shape as validateGiftPayload(). An invitation that opens without a PIN has none. */
export function validateCardPayload(body) {
  if (!isCard(body)) throw new ValidationError('occasion', 'unknown');
  const id = body.occasion;
  const written = content(id, body);
  const free = places(id);
  const photos = (Array.isArray(body.photos) ? body.photos : []).map((p, i) => ({ ...uploadedPhoto(p, i), slot: takeSlot(free, p.slot, i) }));
  return {
    content: { recipient: written.recipient, sender: written.sender, age: null, cake: 'card', reasons: [], letter: written.letter, card: written.card },
    photos,
    ...(isOpen(body) ? { pin: '', pinLength: 0, hint: '' } : giftPin(body)),
    lang: body.lang === 'hi' ? 'hi' : 'en',
    contact: buyerContact(body),
    clientRef: clientRefOf(body),
    occasion: id,
  };
}

/**
 * What a buyer can change in a card that is paid for: the photos, and in an invitation everything, because
 * a date or a venue can change. The answer is put over the gift's content.
 */
export function validateCardEdit(gift, body) {
  if (!body || typeof body !== 'object') throw new ValidationError('body', 'type');
  const id = gift.occasion;
  const written = isOpen(gift) ? content(id, body) : {};
  return { ...written, photos: editedPhotos(body, gift.content.photos, places(id), { captions: true }) };
}
