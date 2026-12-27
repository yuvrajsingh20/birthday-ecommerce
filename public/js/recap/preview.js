/**
 * The preview: the recap plays itself in a phone on a dark page, over the price and the button that
 * opens the shop's pay sheet. It fills the visible height and doesn't scroll: the phone takes what the
 * rest leaves, up to 620 px. Each maker's main.js gives it its own film and words.
 *
 *   createPreview({ root, config, sign, ready, film, onBack, onUnlock })
 *     config   the answer of /api/config (price, linkExpiryDays)
 *     sign     the emoji of this recap
 *     ready    the heading: "Tara's 2026 recap is ready"
 *     film({ host, playerLayer })  makes the film: { play(), pause(), destroy() }. A video player may lie
 *              in playerLayer, over the dark area
 *   returns { el, play(), pause(), busy(on), error(text), destroy() }
 */
import { h, fromHTML } from '../core/dom.js';
import { linkLife, LINK_DAYS } from '../core/limits.js';
import { BACK } from './ready.js';

/** Two prints: the front one develops its picture, then a plus asks for more (moved in preview.css). */
const PHOTO_ICON = `<svg class="rk-pv__ico" viewBox="0 0 24 24" aria-hidden="true">
  <g class="rk-pv__ico-back"><rect x="3.2" y="4" width="13" height="13" rx="2.2" fill="#fff" stroke="#7fc79b" stroke-width="1.1"/></g>
  <g class="rk-pv__ico-front">
    <rect x="5.6" y="5.6" width="14" height="14" rx="2.4" fill="#fff" stroke="#2f9e62" stroke-width="1.1"/>
    <rect x="7.6" y="7.6" width="10" height="7.8" rx="1.1" fill="#cfeeda"/>
    <circle class="rk-pv__ico-sun" cx="14.9" cy="10.2" r="1.35" fill="#f6b73c"/>
    <path d="M7.6 14.3l2.9-3.2 2.3 2.4 1.5-1.4 3.3 3v.3h-10z" fill="#2f9e62"/>
  </g>
  <g class="rk-pv__ico-plus"><circle cx="18.6" cy="18.4" r="4" fill="#1a8a4a" stroke="#e4f4ea" stroke-width="1.1"/><path d="M18.6 16.6v3.6M16.8 18.4h3.6" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/></g>
</svg>`;

/** The regular price only when the owner has set a real, higher one (config.price.mrp). */
function priceRow({ amount, mrp } = {}) {
  const now = Number(amount) || 0;
  const was = Number(mrp) || 0;
  const less = was > now && now > 0;
  return h('p', { class: 'rk-pv__price' },
    less ? h('s', { class: 'rk-pv__was', text: `₹${was}` }) : null,
    h('span', { class: 'rk-pv__now', text: `₹${now}` }),
    less ? h('span', { class: 'rk-pv__save', text: `Save ${Math.round((1 - now / was) * 100)}% 🎉` }) : null);
}

export function createPreview({ root, config, sign, ready, film: makeFilm, onBack, onUnlock }) {
  const screen = h('div', { class: 'rk-pv__screen' });
  const back = h('button', { class: 'rk-pv__back', type: 'button', attrs: { 'aria-label': 'Back to editing' }, on: { click: () => onBack() } }, fromHTML(BACK));
  // The song's player is at least 200 px (YouTube's rule), wider than a small phone's screen: it may use the
  // dark area, except where the back button is.
  const player = h('div', { class: 'rk-pv__player' });
  const dark = h('div', { class: 'rk-pv__dark' },
    h('div', { class: 'rk-pv__room' }, h('div', { class: 'rk-pv__phone' }, screen)),
    player,
    back);

  const go = h('button', { class: 'rk-btn rk-pv__go', type: 'button' }, h('span', { text: `${sign} Unlock your private link →` }));
  const problem = h('p', { class: 'rk-pv__error', attrs: { role: 'alert' } });
  // "1 year" stays on one line where the small line has to wrap.
  const life = linkLife(config.linkExpiryDays || LINK_DAYS).replace(' ', '\u00a0');

  const el = h('main', { class: 'rk rk-pv', attrs: { 'aria-label': 'Preview', tabindex: '-1' } },
    dark,
    h('p', { class: 'rk-pv__band' }, fromHTML(PHOTO_ICON), 'Add or edit photos after payment'),
    h('div', { class: 'rk-pv__pay' },
      h('h1', { class: 'rk-pv__ready', text: `${sign} ${ready}` }),
      priceRow(config.price),
      go,
      problem,
      h('p', { class: 'rk-pv__small', text: `🔒 Secure payment · ⚡ Instant access · Link stays open for ${life}` })));
  root.appendChild(el);

  const film = makeFilm({ host: screen, playerLayer: player });

  let working = false;
  go.addEventListener('click', () => { if (!working) onUnlock(); });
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
      go.classList.toggle('is-busy', working);
      go.setAttribute('aria-busy', String(working));
      go.setAttribute('aria-disabled', String(working));
    },
    error(text) { problem.textContent = text || ''; },
    destroy() {
      film.destroy();
      el.remove();
    },
  };
}
