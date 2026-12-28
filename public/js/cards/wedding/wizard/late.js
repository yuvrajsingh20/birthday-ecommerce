/**
 * The film and its drawings are the largest part of the page, and the first steps don't need them. They are fetched
 * once the first step is on the screen, or at the latest when the preview opens.
 *
 *   loadFilm()     a promise for { createFilm, STYLES: { id: style } } (film/index.js, film/styles.js)
 *   fetchEarly()   starts it as soon as the page has nothing else to do
 */
import { WEDDING_STYLES } from '../../../core/cards.js';
import { loadStyle } from '../film/styles.js';

export async function loadFilm() {
  const [{ createFilm }, styles] = await Promise.all([import('../film/index.js'), Promise.all(WEDDING_STYLES.map(loadStyle)), import('../film/movie.js')]);
  return { createFilm, STYLES: Object.fromEntries(styles.map((style) => [style.id, style])) };
}

export function fetchEarly() {
  const start = () => { loadFilm().catch(() => {}); }; // the preview tries again, and says so if it fails
  if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 2500 });
  else setTimeout(start, 600);
}
