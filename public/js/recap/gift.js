/**
 * The recipient's side of a yearly recap (/g/<id>): the film on the whole screen, tapped through by
 * hand. public/js/gift.js loads this file for recaps only, asks for the PIN, then calls playRecap().
 */
import { h } from '../core/dom.js';
import * as audio from '../core/audio.js';
import { createFilm, loadFilmCss } from './film/index.js';
import { recapGift } from './film/gift.js';

/** Resolves when the film's stylesheets are in. Asked for at once: the lock screen uses them too. */
export const styles = loadFilmCss(['/css/recap/gift.css']);

/** gift: the server's answer to the right PIN. */
export async function playRecap(gift) {
  await styles;
  const host = h('main', { class: 'rk rk-gift', attrs: { 'aria-label': 'Yearly recap' } });
  document.documentElement.classList.add('film-open');
  document.body.appendChild(host);
  const film = createFilm({ host, gift: recapGift(gift), mode: 'gift' });
  audio.mountMuteButton(host);
  film.el.querySelector('.rf-scene').focus({ preventScroll: true });
  return film;
}
