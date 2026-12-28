/** The recipient's side of a series card (kit/gift.js). */
import { prepare, showFilm } from '../kit/gift.js';
import { createFilm } from './film/index.js';
import { fontsIn } from './film/bits.js';
import { toGift } from './film/gift.js';

export const styles = prepare('series', ['/css/cards/series/film.css']);
// The film begins with a name in handwriting: its fonts come while the PIN is typed.
styles.then(fontsIn).catch(() => {});

export async function playCard(gift) {
  await styles;
  return showFilm({ id: 'series', label: 'A series about you', make: (host) => createFilm({ host, gift: toGift(gift), mode: 'gift' }) });
}
