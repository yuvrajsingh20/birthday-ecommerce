/** The recipient's side of a period card (kit/gift.js). */
import { prepare, showFilm } from '../kit/gift.js';
import { createFilm } from './film/index.js';
import { toGift } from './film/gift.js';

export const styles = prepare('period', ['/css/cards/period/film.css']);

export async function playCard(gift) {
  await styles;
  return showFilm({ id: 'period', label: 'A little care for you', make: (host) => createFilm({ host, gift: toGift(gift), mode: 'gift' }) });
}
