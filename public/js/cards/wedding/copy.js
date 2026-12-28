/**
 * The invitation's words, defaults and checks. Nothing here touches the page: the maker, its preview and the page
 * that changes an invitation later all ask the same questions.
 *
 *   fill(draft), clean(draft), words(draft)   see kit/flow.js. clean() has the two names as well (edit.js sends them)
 *   LINES                   three lines of ours for "Meet us"
 *   CELEBRATIONS            what step 3 can add: { kind, label, days }. days: before or after the wedding, our guess
 *   newEvent(kind, card)    a celebration on the day we guess
 *   withDate(card, date)    the card with another wedding date. Celebrations still on our guess move along
 *   LACK                    { names, place, events, reply }: (draft) => what is missing or wrong there, or ''
 *   dateNote(date)          a remark about a wedding date that can stay as it is, or ''
 *   isDay(key), dayShort(key), timeShort(time), TIMES
 *
 * In a draft every celebration also has a `kind`, and `guess: true` while its date is ours. clean() leaves both out.
 */
import { CARD_LIMITS, WEDDING_COLOURS, WEDDING_STYLES, mapsLink, whatsappNumber } from '../../core/cards.js';
import { clipChars } from '../../core/dom.js';
import { LINK_DAYS } from '../../core/limits.js';
import { dayOf, timeText } from './film/gift.js';

const MAX = CARD_LIMITS.wedding;
export const NAME_MAX = 30;

export const LINES = Object.freeze([
  'You knew us one at a time. Come and meet us together.',
  'We said yes. Our families said call everyone.',
  'Ask us how we met. We each tell it differently.',
]);

export const CELEBRATIONS = Object.freeze([
  { kind: 'mehendi', label: 'Mehendi', days: -2 },
  { kind: 'haldi', label: 'Haldi', days: -1 },
  { kind: 'sangeet', label: 'Sangeet', days: -1 },
  { kind: 'engagement', label: 'Engagement', days: -1 },
  { kind: 'cocktail', label: 'Cocktail night', days: -1 },
  { kind: 'reception', label: 'Reception', days: 1 },
  { kind: 'other', label: 'Something else', days: 0 },
]);

/* ------------------------------------------------------------------ days and times */
const DAY_MS = 86400000;
const keyOf = (date) => date.toISOString().slice(0, 10);

/** A day the server takes: one that exists, in this century. */
export function isDay(key) {
  if (typeof key !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(key)) return false;
  const date = new Date(`${key}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && keyOf(date) === key;
}
const shift = (key, days) => (isDay(key) ? keyOf(new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS)) : '');

/** Today where the buyer is, not in London. */
function today() {
  const now = new Date();
  return keyOf(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

const inOnePiece = (text) => text.replace(/ /g, '\u00a0'); // no line ends in the middle of it
/** '2027-02-14' as 'Sun, 14 Feb 2027'. */
export function dayShort(key) {
  const day = dayOf(key);
  return day ? inOnePiece(`${day.weekday.slice(0, 3)}, ${day.day} ${day.month.slice(0, 3)} ${day.year}`) : '';
}
/** '19:30' as '7:30 pm'. */
export const timeShort = (time) => inOnePiece(timeText(time));

const isTime = (time) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
const quarters = (from, to) => Array.from({ length: (to - from) * 4 }, (_, i) => {
  const time = `${String(from + Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`;
  return { time, label: timeText(time) };
});
/** Every quarter of an hour, the hours of a wedding first. */
export const TIMES = Object.freeze([
  { label: 'Morning', times: quarters(6, 12) },
  { label: 'Afternoon', times: quarters(12, 17) },
  { label: 'Evening', times: quarters(17, 24) },
  { label: 'After midnight', times: quarters(0, 6) },
]);

export function dateNote(date) {
  if (!isDay(date)) return '';
  if (date < today()) return 'That day has passed. Is the year right?';
  if (date >= shift(today(), LINK_DAYS)) return 'The link stays open for one year and would close before then. Better to buy it closer to the day.';
  return '';
}

/* ------------------------------------------------------------------ celebrations */
const celebration = (kind) => CELEBRATIONS.find((one) => one.kind === kind);
/** An invitation from the server has names only: "Sangeet and dinner" is still the Sangeet. */
const kindOf = (name) => (CELEBRATIONS.find(({ kind }) => name.toLowerCase().includes(kind)) || { kind: 'other' }).kind;

export function newEvent(kind, { date }) {
  const { label, days } = celebration(kind);
  return { kind, guess: true, name: kind === 'other' ? '' : label, date: shift(date, days), time: '', same: true, venue: '', dress: '' };
}

export const withDate = (card, date) => ({
  ...card,
  date,
  events: card.events.map((event) => (event.guess && isDay(date) ? { ...event, date: shift(date, celebration(event.kind).days) } : event)),
});

/* ------------------------------------------------------------------ the draft */
const one = (list, value) => (list.includes(value) ? value : list[0]);

export function fill(draft) {
  const card = draft.card && typeof draft.card === 'object' ? draft.card : {};
  const text = (from, key, max) => clipChars(typeof from[key] === 'string' ? from[key] : '', max);
  const events = (Array.isArray(card.events) ? card.events : []).filter((event) => event && typeof event === 'object').slice(0, MAX.events).map((event) => {
    const name = text(event, 'name', MAX.event);
    return {
      kind: celebration(event.kind) ? event.kind : kindOf(name),
      guess: event.guess === true,
      name,
      date: isDay(event.date) ? event.date : '',
      time: isTime(event.time) ? event.time : '',
      same: event.same !== false,
      venue: text(event, 'venue', MAX.venue),
      dress: text(event, 'dress', MAX.dress),
    };
  });
  return {
    card: {
      line: text(card, 'line', MAX.line),
      date: isDay(card.date) ? card.date : '',
      time: isTime(card.time) ? card.time : '',
      venue: text(card, 'venue', MAX.venue),
      address: text(card, 'address', MAX.address),
      map: text(card, 'map', MAX.map),
      dress: text(card, 'dress', MAX.dress),
      events,
      rsvpName: text(card, 'rsvpName', MAX.contact),
      rsvpPhone: text(card, 'rsvpPhone', MAX.contact),
      colour: one(WEDDING_COLOURS, card.colour),
      style: one(WEDDING_STYLES, card.style),
    },
  };
}

/** One line, as the server keeps it: it drops tabs and line breaks, and the words beside them would run together. */
const line = (text) => String(text || '').replace(/\s+/g, ' ').trim();

export function clean(draft) {
  const { card } = fill(draft);
  return {
    recipient: line(clipChars(draft.recipient, NAME_MAX)),
    sender: line(clipChars(draft.sender, NAME_MAX)),
    letter: '',
    card: {
      ...card,
      line: line(card.line),
      venue: line(card.venue),
      address: line(card.address),
      map: mapsLink(card.map) || '',
      dress: line(card.dress),
      events: card.events.map(({ name, date, time, same, venue, dress }) => ({ name: line(name), date, time, same, venue: same ? '' : line(venue), dress: line(dress) })),
      rsvpName: line(card.rsvpName),
      rsvpPhone: whatsappNumber(card.rsvpPhone) || '',
    },
  };
}

/** For the pay sheet: '14 February 2027, Umaid Palace Lawns'. */
export function words(draft) {
  const { date, venue } = clean(draft).card;
  return [(dayOf(date) || { text: '' }).text, venue].filter(Boolean).join(', ');
}

/* ------------------------------------------------------------------ what is missing */
export const LACK = Object.freeze({
  names({ sender, recipient }) {
    const [mine, theirs] = [line(sender), line(recipient)];
    if (!mine && !theirs) return 'Both names are still missing.';
    if (!mine) return 'Your own name is still missing.';
    return theirs ? '' : 'Your partner\'s name is still missing.';
  },
  place({ card: { date, venue, map } }) {
    const [day, where] = [isDay(date), line(venue)];
    if (!day && !where) return 'The date and the venue are still missing.';
    if (!day) return 'The date is still missing.';
    if (!where) return 'The venue is still missing.';
    return mapsLink(map) === null ? 'Please look at the maps link again.' : '';
  },
  events({ card: { events } }) {
    const event = events.find(({ name, date }) => !line(name) || !isDay(date));
    if (!event) return '';
    return line(event.name) ? `${line(event.name)} still needs a date.` : 'One celebration still needs a name.';
  },
  reply: ({ card: { rsvpPhone } }) => (whatsappNumber(rsvpPhone) === null ? 'Please look at the WhatsApp number again.' : ''),
});
