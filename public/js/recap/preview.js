/**
 * The preview: the recap plays itself in a phone on a full dark page. The button under it opens the
 * shop's pay sheet, the same checkout birthday uses, with no empty page in between.
 *
 *   createPreview({ root, config, film, onBack, onUnlock })
 *     config   the answer of /api/config (price)
 *     film({ host, playerLayer })  makes the film: { play(), pause(), destroy() }. A video player may lie
 *              in playerLayer, over the dark area
 *   returns { el, play(), pause(), busy(on), error(text), destroy() }
 */
import { h, fromHTML } from '../core/dom.js';
import { BACK } from './ready.js';

export function createPreview({ root, config, film: makeFilm, onBack, onUnlock }) {
  const amount = Number(config && config.price && config.price.amount) || 149;
  const screen = h('div', { class: 'rk-pv__screen' });
  const back = h('button', { class: 'rk-pv__back', type: 'button', attrs: { 'aria-label': 'Back to editing' }, on: { click: () => onBack() } }, fromHTML(BACK));
  const next = h('button', { class: 'rk-btn rk-pv__next', type: 'button' }, h('span', { text: `Pay ₹${amount} & get the link →` }));
  const problem = h('p', { class: 'rk-pv__error', attrs: { role: 'alert' } });
  // The song's player is at least 200 px (YouTube's rule), wider than a small phone's screen: it may use the
  // dark area, except where the back button is.
  const player = h('div', { class: 'rk-pv__player' });
  const dark = h('div', { class: 'rk-pv__dark' },
    h('div', { class: 'rk-pv__room' }, h('div', { class: 'rk-pv__phone' }, screen)),
    player,
    back,
    next,
    problem);

  const el = h('main', { class: 'rk rk-pv', attrs: { 'aria-label': 'Preview', tabindex: '-1' } }, dark);
  root.appendChild(el);

  const film = makeFilm({ host: screen, playerLayer: player });
  let working = false;
  next.addEventListener('click', () => { if (!working) onUnlock(); });
  el.focus({ preventScroll: true });

  return {
    el,
    play: () => film.play(),
    /** Also stops the song: the pay sheet opens over the page, and nothing may cover a playing video. */
    pause() {
      film.pause();
      const stop = player.querySelector('.rf-yt__close');
      if (stop) stop.click();
    },
    /** Not `disabled`: the button keeps its focus, so closing the pay sheet can give it back. */
    busy(on) {
      working = Boolean(on);
      next.classList.toggle('is-busy', working);
      next.setAttribute('aria-busy', String(working));
      next.setAttribute('aria-disabled', String(working));
      if (!working) next.focus({ preventScroll: true });
    },
    error(text) { problem.textContent = text || ''; },
    destroy() {
      film.destroy();
      el.remove();
    },
  };
}
