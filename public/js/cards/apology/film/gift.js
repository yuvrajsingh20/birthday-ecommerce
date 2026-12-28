/** What the film reads, from a maker's draft or from the server's answer (kit/gift.js giftData). */
import { giftData } from '../../kit/gift.js';

export function toGift(src) {
  const { to, from, letter, card, photos } = giftData(src);
  // as the server keeps them, so that a preview shows what will arrive
  const messages = (card.messages || []).map((text) => String(text || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { to, from, messages, note: letter.replace(/\n{3,}/g, '\n\n'), photos: photos.photo || [], reason: card.reason };
}
