/** "The wedding day": when, where, what to wear, and in the link the way there and the way to answer. */
import { row } from './column.js';
import { TITLES, dateRow, divider, dress, heading } from './parts.js';
import { TYPE, text } from './type.js';

const BUTTON = 48;
const BETWEEN = 12;

/** Real buttons belong into the link; the video and the poster write out whom to answer. */
export const buttonsOf = ({ gift, as }) => (as !== 'link' ? [] : [
  gift.map && { id: 'map', label: 'Open the map', href: gift.map },
  gift.reply && gift.reply.link && { id: 'reply', label: 'Reply on WhatsApp', href: gift.reply.link },
].filter(Boolean));

export const replyLine = ({ reply }) => (reply ? `Reply to ${[reply.name, reply.number].filter(Boolean).join(', ')}` : '');

/** The same as a block. A number that doesn't fit beside the name stands in the next line, in one piece. */
export function replyPiece(gift, how) {
  const { reply } = gift;
  const wide = text(replyLine(gift), { ...how, max: Infinity });
  if (!wide) return null;
  const two = wide.w > how.max && reply.name && reply.number;
  return text(two ? `Reply to ${reply.name}\n${reply.number}` : replyLine(gift), { ...how, lines: two ? 2 : 1 });
}

export function dayRows(env) {
  const { gift, ink, box } = env;
  const max = box.w;
  const buttons = buttonsOf(env);
  const answered = buttons.some(({ id }) => id === 'reply');
  return (k) => [
    heading(TITLES.day, env, k),
    divider(env, 13 * k),
    row(text(gift.day ? gift.day.weekday : '', { face: TYPE.italic, size: 27 * k, colour: ink.text }), 25 * k),
    gift.day && dateRow(gift.day, 18 * k, { ...env, size: 96 * k }),
    row(text(gift.time, { size: 27 * k, colour: ink.text }), 24 * k),
    row(text(gift.venue, { size: 30 * k, colour: ink.title, max, lines: 3, leading: 1.08 }), 36 * k),
    row(text(gift.address, { size: 18.5 * k, colour: ink.soft, max: max * 0.98, lines: 4, leading: 1.2 }), 14 * k),
    row(dress(gift.dress, env, { size: 20 * k, max, colour: ink.text }), 20 * k),
    row(answered ? null : replyPiece(gift, { size: 19.5 * k, colour: ink.text, max, leading: 1.2 }), 22 * k),
    buttons.length ? { gap: 26 * k, h: BUTTON, pieces: () => buttons.map((button, i) => place(button, i, buttons.length, box)) } : null,
  ];
}

/** Side by side, or one alone in the middle. They are no pictures: the link puts real buttons there (spots). */
function place(button, i, n, box) {
  const both = Math.min(box.w, 306) - BETWEEN;
  const w = n < 2 ? 190 : both * (button.id === 'map' ? 0.43 : 0.57); // as their words are long
  const x = n < 2 ? (box.w - w) / 2 : (box.w - both - BETWEEN) / 2 + (i ? both * 0.43 + BETWEEN : 0);
  return { w, h: BUTTON, x, y: 0, after: i, spot: button };
}

export const readDay = (gift) => [
  gift.day ? `${gift.day.weekday}, ${gift.day.text}` : '', gift.time, gift.venue, gift.address, gift.dress && `Dress code: ${gift.dress}`, replyLine(gift),
].filter(Boolean);
