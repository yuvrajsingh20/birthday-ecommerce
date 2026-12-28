/**
 * [intro] The projector starts, three numbers run through, and the screen comes towards us with the title on it.
 * It goes on by itself after 4.4 seconds; "Skip intro" does it at once.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { INK, dab } from '../posters/kit.js';
import { fitText, says, whenDrawn } from './bits.js';
import { leader, projector } from './props.js';

const NUMBERS = [3, 2, 1];
const LAMP = 350; // ms until the first number
const EACH = 500;
const CARD = LAMP + NUMBERS.length * EACH; // the screen begins to grow
const ALL = 4400;
/** The screen's size, and how far the hall has come towards us when the card takes over (film.css .sr-hall). */
const SCREEN = { w: 320, h: 224 };
const PUSH = 1.12;

/** Dust in the beam: where each speck begins, in per cent of the beam's box, and its pace. */
const DUST = [[48, 82, 5], [55, 70, 7], [44, 62, 6], [60, 54, 8], [37, 48, 7], [52, 44, 5], [68, 40, 6], [30, 32, 8], [46, 28, 6], [61, 24, 7], [76, 26, 5], [24, 18, 7], [40, 12, 6], [57, 9, 8]];

export const intro = {
  id: 'intro',
  create(f) {
    const { title, to, from } = f.gift;
    const cards = NUMBERS.map((n) => fromHTML(leader(n)));
    const name = says('h1', 'sr-title__name', title);
    const cast = says('p', 'sr-title__cast', `with ${to} and ${from}`);
    const text = h('div', { class: 'sr-title__text' }, name, cast);
    const card = h('div', { class: 'sr-title' }, h('i', { class: 'sr-title__frame' }), text);
    card.insertAdjacentHTML('afterbegin', `<svg class="sr-title__print" viewBox="0 0 390 690" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${dab(241, INK.black, [-200, 0, 790, 690], 700, (u, v) => (Math.abs(u - 0.5) ** 1.6 + Math.abs(v - 0.5) ** 2) * 1.6)}</svg>`);
    const beam = h('div', { class: 'sr-beam' }, DUST.map(([x, y, s]) => h('i', { style: { left: `${x}%`, top: `${y}%`, animationDuration: `${s}s`, animationDelay: `${-s * ((x % 7) / 7)}s` } })));
    beam.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="sr-ray" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffeec2" stop-opacity=".62"/><stop offset=".35" stop-color="#ffeec2" stop-opacity=".26"/><stop offset="1" stop-color="#ffeec2" stop-opacity=".12"/></linearGradient></defs><path d="M46.5 100L0 0H100L51 100z" fill="url(#sr-ray)"/></svg>');
    const hall = h('div', { class: 'sr-hall' }, beam, h('div', { class: 'sr-screen' }, cards), fromHTML(projector()));
    /** The card begins as large as the screen is by then, wherever the window's edges are. */
    const size = ({ h: height, side }) => {
      card.style.setProperty('--sx', String((SCREEN.w * PUSH) / (390 + 2 * side)));
      card.style.setProperty('--sy', String((SCREEN.h * PUSH) / height));
      fitText(cast, { from: 25, to: 15, height: 110 });
      fitText(name, { from: 150, to: 36, height: Math.min(400, height - 256 - cast.offsetHeight) });
      // In the middle, unless that would bring the names down to "Skip intro".
      text.style.paddingBottom = `${Math.max(40, name.offsetHeight + cast.offsetHeight + 370 - height)}px`;
    };
    const skip = h('button', { class: 'sr-skip', type: 'button', text: 'Skip intro', on: { click: f.next } });

    return {
      el: [hall, card, skip],
      enter() {
        whenDrawn(card, () => size(f.size()));
        f.sfx('light');
        cards.forEach((el, i) => f.after(LAMP + i * EACH, () => {
          for (const other of cards) other.classList.toggle('is-on', other === el);
          f.sfx('tap');
        }));
        f.after(CARD, () => { card.classList.add('is-on'); f.sfx('whoosh'); });
        f.after(CARD + 480, () => f.sfx('thud'));
        f.after(ALL, f.next);
      },
      resize: size,
      async auto(hand) { await hand.wait(ALL * 2); },
    };
  },
};
