/**
 * The buttons of the link, made like parts of the card: plates of cloth and paper with a gold line, a round one of brass.
 *
 *   createKeys({ onTap })          onTap('skip' | 'knock' | 'back' | 'next')
 *     returns {
 *       el
 *       show({ kind, back, next, knock, spots, wait })
 *         kind    '' (none), 'opening' (skip it), 'knock' (it is over), 'page', or 'last' (the last page)
 *         back, next, knock   the names of the pages they lead to
 *         spots   the page's own buttons (movie.js spots); wait: ms until the others may come
 *       press(on)       the preview's own finger is on the button that goes on
 *     }
 * Their colours are the film's (film.css), so they need nothing when it changes.
 */
import { h, fromHTML } from '../../../../core/dom.js';

const GO_MS = 300;
let plates = 0;

/** A plate with its corners cut out, w x h. */
function plate(w, height) {
  const id = `wd-plate-${(plates += 1)}`;
  const edge = (i, r) => `M${i + r} ${i}H${w - i - r}A${r} ${r} 0 0 0 ${w - i} ${i + r}V${height - i - r}A${r} ${r} 0 0 0 ${w - i - r} ${height - i}H${i + r}A${r} ${r} 0 0 0 ${i} ${height - i - r}V${i + r}A${r} ${r} 0 0 0 ${i + r} ${i}z`;
  return fromHTML(`<svg class="wd-plate" xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop class="is-light" offset="0"/><stop class="is-mid" offset=".12"/><stop class="is-dark" offset="1"/></linearGradient></defs>`
    + `<path class="wd-plate__shade" d="${edge(1, 8)}" transform="translate(0 3)"/><path class="wd-plate__shade" d="${edge(1, 8)}" transform="translate(0 1.5)"/><path fill="url(#${id})" d="${edge(0.8, 8)}"/>`
    + `<path class="wd-plate__line" d="${edge(1.3, 8)}"/><path class="wd-plate__line is-fine" d="${edge(4.6, 7)}"/></svg>`);
}

const BRASS = '<svg class="wd-brass" xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true"><circle class="wd-plate__shade" cx="24" cy="26.6" r="23"/><circle class="wd-brass__rim" cx="24" cy="24" r="23.2"/><circle class="wd-brass__disc" cx="24" cy="24" r="21.6"/>'
  + '<path class="wd-brass__light" d="M5.2 22.5A18.9 18.9 0 0 1 22.5 5.2A17.6 17.6 0 0 0 5.2 22.5z"/><circle class="wd-brass__ring" cx="24" cy="24" r="17.4"/><path class="wd-brass__sign" d="M27.4 16.4L19.6 24l7.8 7.6"/></svg>';

/**
 * The map is a link. WhatsApp is a button: a link would give its address to Google Analytics, and there is a phone number
 * in it and three names (builder/share.js does the same).
 */
export const wayOut = ({ id, href }, how, ...inside) => (id === 'reply'
  ? h('button', { ...how, type: 'button', on: { click: () => window.open(href, '_blank', 'noopener') } }, ...inside)
  : h('a', { ...how, attrs: { href, target: '_blank', rel: 'noopener' } }, ...inside));

export function createKeys({ onTap }) {
  const button = (name, w, height, label, art = plate(w, height)) => h('button', { class: `wd-key is-${name}`, type: 'button', style: { width: `${w}px`, height: `${height}px` }, on: { click: () => onTap(name) } }, art, label);
  const words = () => h('span', { class: 'wd-key__label' });
  const skip = button('skip', 118, 44, h('span', { class: 'wd-key__label', text: 'Skip intro' }));
  const knock = button('knock', 206, 48, words());
  const back = button('back', 48, 48, null, fromHTML(BRASS));
  const next = button('next', 180, 48, words());
  const own = h('div', { class: 'wd-spots' });
  const el = h('div', { class: 'wd-units wd-keys' }, own, h('div', { class: 'wd-row' }, back, next), skip, knock);

  let last = '';
  const set = (key, on, wait) => {
    key.style.setProperty('--wait', `${on ? wait : 0}ms`);
    key.classList.toggle('is-on', on);
  };

  function show({ kind, back: before = '', next: after = '', knock: door = '', spots = [], wait = 0 }) {
    const page = kind === 'page' || kind === 'last';
    const had = el.contains(document.activeElement) ? document.activeElement : null;
    set(skip, kind === 'opening', wait);
    set(knock, kind === 'knock', wait);
    set(back, page, wait);
    set(next, page, wait);
    if (door) knock.lastChild.textContent = door;
    if (page) {
      back.setAttribute('aria-label', `Back: ${before}`);
      next.classList.toggle('is-paper', kind === 'last');
      const label = kind === 'last' ? 'Watch again' : after;
      if (label !== last) {
        next.lastChild.replaceChildren(...(kind === 'last' ? [label] : [h('i', { text: 'Next:' }), ` ${label}`]));
        if (next.lastChild.animate) next.lastChild.animate([{ opacity: 0.45 }, { opacity: 1 }], { duration: GO_MS, easing: 'ease' });
      }
      last = label;
    }
    for (const old of [...own.children]) {
      old.classList.remove('is-on');
      old.inert = true;
      setTimeout(() => old.remove(), GO_MS);
    }
    for (const { id, x, y, w, h: high, label, href, at } of spots) {
      const spot = wayOut({ id, href }, { class: `wd-key is-${id}`, style: { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${high}px` } }, plate(w, high), h('span', { class: 'wd-key__label', text: label }));
      own.append(spot);
      void spot.offsetWidth; // so that it comes in, and isn't just there
      set(spot, true, at);
    }
    // The button that was tapped has gone: the keyboard goes on from the one that has come.
    if (had && !had.classList.contains('is-on')) (el.closest('.wd') || el).focus({ preventScroll: true });
  }

  return {
    el,
    show,
    press(on) { for (const key of [knock, next]) key.classList.toggle('is-down', on && key.classList.contains('is-on')); },
  };
}
