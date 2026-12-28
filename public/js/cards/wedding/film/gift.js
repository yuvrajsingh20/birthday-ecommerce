/**
 * What the invitation shows, from a maker's draft or from the server's answer: every text is ready to be drawn.
 *
 *   names, letters   both as they were typed, the buyer first; the first letter of each
 *   line             the couple's own line for "Meet us", or ''
 *   day, time        dayOf() and '7:30 pm' or ''
 *   venue, address, dress
 *   map              where "Open the map" leads: their own link, or a search for the place
 *   events           [{ name, day, time, venue, dress }] in the order they happen; same venue as the wedding: its name
 *   reply            who guests answer: { name, number (as people write it), link (WhatsApp, with a message) } or null
 *   couple           their photo { url, w, h } or null
 *   colour, style    ids of COLOURS and of the styles (styles.js)
 */
import { giftData } from '../../kit/gift.js';
import { letters } from '../../kit/letters.js';
import { phoneText } from '../../../core/cards.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** '2027-02-14' as { key, weekday: 'Sunday', day: 14, month: 'February', year: 2027, text: '14 February 2027' }, or null. */
export function dayOf(key) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(key || '');
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const [day, month, year] = [date.getUTCDate(), MONTHS[date.getUTCMonth()], date.getUTCFullYear()];
  if (day !== Number(m[3]) || date.getUTCMonth() !== Number(m[2]) - 1) return null;
  return { key, weekday: DAYS[date.getUTCDay()], day, month, year, text: `${day} ${month} ${year}` };
}

/** '19:30' as '7:30 pm', '19:00' as '7 pm'. */
export function timeText(time) {
  const m = /^(\d\d):(\d\d)$/.exec(time || '');
  if (!m) return '';
  const hour = Number(m[1]);
  return `${hour % 12 || 12}${m[2] === '00' ? '' : `:${m[2]}`} ${hour < 12 ? 'am' : 'pm'}`;
}

const place = (...parts) => parts.filter(Boolean).join(', ');

function replyOf({ rsvpName = '', rsvpPhone = '' }, names, day) {
  const [name, digits] = [rsvpName.trim(), rsvpPhone.replace(/\D/g, '')];
  if (!name && !digits) return null;
  const text = `Hi${name ? ` ${name}` : ''}, thank you for inviting us to ${names.join(' & ')}'s wedding${day ? ` on ${day.text}` : ''}. Count us in! Our names: `;
  return { name, number: phoneText(rsvpPhone), link: digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : '' };
}

export function toGift(src) {
  const { sender, recipient, card, photos } = giftData(src);
  const text = (key) => String(card[key] || '').trim();
  const names = [sender, recipient];
  const day = dayOf(card.date);
  const venue = text('venue');
  const events = (card.events || [])
    .map((e) => ({ name: String(e.name || '').trim(), day: dayOf(e.date), hour: e.time || '', time: timeText(e.time), venue: e.same === false ? String(e.venue || '').trim() : venue, dress: String(e.dress || '').trim() }))
    .filter((e) => e.name)
    .map((e, i) => ({ e, i, at: `${e.day ? e.day.key : '9999'} ${e.hour || '99'}` }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.i - b.i))
    .map(({ e: { hour, ...event } }) => event);
  return {
    names,
    letters: names.map((name) => (letters(name)[0] || '').toUpperCase()),
    line: text('line'),
    day,
    time: timeText(card.time),
    venue,
    address: text('address'),
    dress: text('dress'),
    map: text('map') || (venue ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place(venue, text('address')))}` : ''),
    events,
    reply: replyOf(card, names, day),
    couple: (photos.couple || [])[0] || null,
    colour: card.colour,
    style: card.style,
  };
}
