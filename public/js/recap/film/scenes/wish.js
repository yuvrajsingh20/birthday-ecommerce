/**
 * Scene "wish", the last one. The heart that the surprises filled waits in the middle, glowing. A tap
 * brings up a warm light, the heart shrinks to the foot of the page and the three wishes rise out of it
 * one after the other, each held up by one of the shop's cats. The small heart keeps beating, and a tap
 * on it sends the wishes up again.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { YEAR, NEXT_YEAR } from '../../copy.js';
import { heartArt, heartGlow } from '../heart.js';

/** ms after the tap: the first wish leaves once the heart is down. A second tap has no such wait. */
const FIRST = 1700;
const AGAIN = 300;
const STEP = 1100;

/** Not cat 4: its hat says "Happy birthday". */
const CATS = ['/img/cats/cat-1.webp', '/img/cats/cat-2.webp', '/img/cats/cat-3.webp'];

const HEART = '<svg viewBox="0 0 12 11" aria-hidden="true" focusable="false"><path d="M6 10.7C2.5 8.3.3 6.1.3 3.6.3 1.7 1.7.4 3.3.4 4.4.4 5.4 1 6 2.1 6.6 1 7.6.4 8.7.4c1.6 0 3 1.3 3 3.2 0 2.5-2.2 4.7-5.7 7.1z"/></svg>';
const STAR = '<svg viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M6 0c.8 3.7 2.3 5.2 6 6-3.7.8-5.2 2.3-6 6-.8-3.7-2.3-5.2-6-6 3.7-.8 5.2-2.3 6-6z"/></svg>';
/** Laid over the top edge of a card, toes down. Its colours are in scene-wish.css, one set per cat. */
const PAW = `<svg class="rf-wish-paw" viewBox="0 0 26 30" aria-hidden="true" focusable="false">
  <path class="rf-wish-fur" d="M13 1.6C6.3 1.6 2 6.1 2 12.9c0 4.6.5 8.8 2 11.6 1.2 2.2 3.4 2.9 5.4 2.2.9 1.1 2.1 1.7 3.6 1.7s2.7-.6 3.6-1.7c2 .7 4.2 0 5.4-2.2 1.5-2.8 2-7 2-11.6 0-6.8-4.3-11.3-11-11.3z"/>
  <path class="rf-wish-toes" d="M9.4 26.5v-5.2M16.6 26.5v-5.2"/>
</svg>`;

/** The writing gets smaller step by step: a wish until it fits its card, the names until they fit one line. */
const WISH_SIZES = [23.75, 22.25, 20.75, 19.25, 17.75, 16.25, 14.75];
const WISH_HEIGHT = 62;
const NAME_SIZES = [20, 18, 16, 14, 12, 10];

function shrink(el, sizes, fits) {
  return sizes.some((size) => {
    el.style.fontSize = `${size}px`;
    return fits();
  });
}

function fitWish(el) {
  // Hindi vowel signs stand above and below the line, so its lines need more room.
  if (/[\u0900-\u097F]/.test(el.textContent)) el.style.lineHeight = '1.35';
  const fits = () => el.scrollWidth <= el.clientWidth && el.offsetHeight <= WISH_HEIGHT;
  el.style.overflowWrap = '';
  if (shrink(el, WISH_SIZES, fits)) return;
  // One word longer than the card: once it may break, it needn't be so small.
  el.style.overflowWrap = 'anywhere';
  shrink(el, WISH_SIZES, fits);
}

export default {
  id: 'wish',
  create(f) {
    const { sender, recipient, wishes } = f.gift;
    const texts = wishes.map((text) => h('span', { class: 'rf-wish-text', text }));
    const cards = texts.map((text, i) => h('li', { class: 'rf-wish-card' },
      h('span', { class: 'rf-wish-hold' },
        h('span', { class: 'rf-wish-cat' }, h('img', { attrs: { src: CATS[i], alt: '', draggable: 'false' } })),
        h('span', { class: 'rf-wish-note' }, text, fromHTML(PAW), fromHTML(PAW)))));
    const heart = h('button', { class: 'rf-heart rf-wish-heart', type: 'button', attrs: { 'aria-label': 'Hold the heart' } },
      h('span', { class: 'rf-wish-beat' }, fromHTML(heartGlow()), fromHTML(heartArt())));
    const names = h('p', { class: 'rf-wish-names', text: `${sender} & ${recipient}` });
    const el = h('div', { class: 'rf-wish-box' },
      f.head({ eyebrow: `Our ${YEAR}`, title: ['I made a ', { em: 'wish' }], sub: `Three wishes for our ${NEXT_YEAR}`, className: 'rf-wish-ask' }),
      h('header', { class: 'rf-head rf-wish-head' },
        h('h2', { class: 'rf-title' }, 'Here\'s to ', h('em', { text: NEXT_YEAR })),
        h('p', { class: 'rf-sub', text: 'My wishes for us' })),
      h('span', { class: 'rf-wish-sparks' }, Array.from({ length: 6 }, () => fromHTML(HEART))),
      h('ol', { class: 'rf-wish-cards', attrs: { 'aria-label': `Our wishes for ${NEXT_YEAR}` } }, cards),
      heart,
      h('span', { class: 'rf-wish-rising' }, [STAR, HEART, STAR, HEART].map(fromHTML)),
      h('p', { class: 'rf-wish-hint', text: 'Tap the heart to open them' }),
      names);

    let film = null; // set once the heart was tapped
    let landed = false;
    let waiting = [];
    const rise = (first) => {
      waiting.forEach((cancel) => cancel());
      cards.forEach((card) => card.classList.remove('is-up'));
      waiting = cards.map((card, i) => f.after(first + i * STEP, () => {
        card.classList.add('is-up');
        f.sfx('pop');
        if (i === cards.length - 1) {
          names.classList.add('is-in');
          // Long enough to read the three wishes, then the preview is over.
          if (f.preview) f.after(1800, () => f.ended());
        }
      }));
    };
    const open = () => {
      if (film) return;
      film = el.closest('.rf');
      film.classList.add('is-lit'); // the light is a look, behind the stage
      el.classList.add('is-wished');
      heart.setAttribute('aria-label', 'Pop the hopes out again');
      f.sfx('chime');
      f.after(FIRST, () => { landed = true; });
      rise(FIRST);
    };
    heart.addEventListener('click', () => {
      if (!film) { open(); return; }
      if (!landed) return; // a double tap
      f.sfx('heartbeat');
      rise(AGAIN);
    });

    const fit = () => {
      texts.forEach(fitWish);
      shrink(names, NAME_SIZES, () => names.scrollWidth <= names.clientWidth);
    };
    f.after(0, () => { fit(); document.fonts.ready.then(() => { if (el.isConnected) fit(); }); });

    return {
      el,
      auto: [[3000, open]],
      destroy() { if (film) film.classList.remove('is-lit'); },
    };
  },
};
