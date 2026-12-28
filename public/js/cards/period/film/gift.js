/**
 * What the film reads, from a maker's draft or from the server's answer (kit/gift.js giftData).
 *
 *   toGift(src) returns { to, from, who, texts, opening, prizes, note, title, pictures }
 *     to, from   the whole names: the maker asks what they call each other, and half of "Meri Jaan" is another word
 *     texts      what the film says by itself for this `who` (texts.js)
 *     pictures   four of { url, caption } or { drawn, caption }: the buyer's photos first, our drawings for the rest
 */
import { giftData } from '../../kit/gift.js';
import { TEXTS } from './texts.js';

const PICTURES = 4;
const MIXED = 'Four pictures for a slow day'; // some photos, some drawings
const NOTE_LINES = 6;

/** A note with many line breaks still fits its paper: the last lines run on in one. */
function noteLines(text) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return [...lines.slice(0, NOTE_LINES - 1), lines.slice(NOTE_LINES - 1).join(' ')].filter(Boolean).join('\n');
}

export function toGift(src) {
  const { recipient: to, sender: from, letter, card, photos } = giftData(src);
  const who = TEXTS[card.who] ? card.who : 'friends';
  const texts = TEXTS[who];
  const shots = (photos.photo || []).slice(0, PICTURES);
  const { title, shots: allShots, drawn } = texts.pictures;
  return {
    to,
    from,
    who,
    texts,
    opening: String(card.opening || '').trim() || texts.opening,
    prizes: (card.prizes || []).filter(Boolean),
    note: noteLines(letter || texts.note),
    title: !shots.length ? title : shots.length === PICTURES ? allShots : MIXED,
    pictures: drawn.map(([state, caption], i) => (shots[i] ? { url: shots[i].url, caption: shots[i].caption } : { drawn: state, caption })),
  };
}
