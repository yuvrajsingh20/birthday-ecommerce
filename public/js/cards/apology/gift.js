/** The recipient's side of an apology card (kit/gift.js). */
import { prepare, showFilm } from '../kit/gift.js';
import { createFilm } from './film/index.js';
import { toGift } from './film/gift.js';

export const styles = prepare('apology', ['/css/cards/apology/film.css']);

export async function playCard(gift) {
  await styles;
  return showFilm({ id: 'apology', label: 'A card for you', make: (host) => createFilm({ host, gift: toGift(gift), mode: 'gift' }) });
}
