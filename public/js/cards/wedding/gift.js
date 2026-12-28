/**
 * The recipient's side of a wedding card (kit/gift.js). With #files after the link it is the page of files/page.js.
 * Many guests open the link on a slow line: the film is fetched next to its stylesheets, and nothing that only the
 * other page needs.
 */
import { WEDDING_FILES } from '../../core/cards.js';
import { loadStyles, prepare, showFilm } from '../kit/gift.js';
import { toGift } from './film/gift.js';

const files = location.hash === WEDDING_FILES;
const page = files ? import('./files/page.js') : import('./film/index.js');
page.catch(() => {}); // playCard() waits for it, and says so
export const styles = prepare('wedding', ['/css/cards/wedding/film.css']);
window.addEventListener('hashchange', () => location.reload()); // from the one to the other in the same tab

export async function playCard(gift) {
  const [{ createFilm, showFiles }] = await Promise.all([page, styles]);
  if (!files) return showFilm({ id: 'wedding', label: 'A wedding invitation', make: (host) => createFilm({ host, gift: toGift(gift), mode: 'gift' }) });
  await loadStyles(['/css/recap/maker.css', '/css/cards/maker.css', '/css/cards/wedding/maker.css']);
  const root = document.getElementById('app');
  document.body.className = 'page-recap page-card page-wedding'; // it looks like the maker (public/wedding.html), not like a gift
  root.className = '';
  return showFiles({ root, gift: toGift(gift) });
}
