/**
 * The end of Side A: the tape stands still in the middle and turns over with the scrolling. Its front is
 * the tape of the opening, its back says how the year ended. The words above change when it stands on edge.
 * With reduced motion it doesn't turn: the other side fades in.
 */
import { h, clamp } from '../../../core/dom.js';
import { createTape } from './tape.js';

/** Pixels to scroll for the whole turn (also --run in flip.css). */
const RUN = 640;
/** From here on it is Side B, and a little later the hint is no longer needed. */
const TURNED = 0.5;
const HINT_OFF = 0.53;
/** The tape leans back a little all the time. */
const LEAN = 8;

const SIDES = [
  { side: 'A', label: 'Our 2026', kicker: 'End of Side A', line: 'That was Side A.', then: 'Keep going, it flips.' },
  { side: 'B', label: 'How we ended', kicker: 'Side B', line: 'Side B:', then: 'how we end 2026.' },
];

const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2);

export default {
  id: 'flip',
  create(f) {
    const { pictures, moments } = f.gift;
    // Side A runs the photos of Side A, Side B the three memories, as far as there are any.
    const memories = pictures.filter((photo) => moments.some((moment) => moment.photo === photo));
    const others = pictures.filter((photo) => !memories.includes(photo));
    const films = [[...others, ...memories], [...memories, ...others]];

    const words = SIDES.map(({ kicker, line, then }) => h('div', {},
      h('span', { class: 'mx-kicker', text: kicker }),
      h('h2', { class: 'mx-h is-mid' }, line, h('br'), h('i', { text: then }))));
    const turn = h('div', { class: 'mx-flip-turn' },
      SIDES.map(({ side, label }, i) => h('div', { class: 'mx-flip-face' }, createTape({ side, label, pictures: films[i], filled: true }).el)));
    const hint = h('p', { class: 'mx-sub mx-flip-hint', text: 'Scroll to turn the tape over' });
    const el = h('section', { class: 'mx-part mx-pinned mx-flip' },
      h('div', { class: 'mx-pin' }, words, h('div', { class: 'mx-flip-tape' }, turn), hint));

    let shown = -1;
    function show(p) {
      if (p === shown) return;
      shown = p;
      const back = p >= TURNED;
      words[0].hidden = back;
      words[1].hidden = !back;
      turn.classList.toggle('is-back', back);
      hint.classList.toggle('is-off', p >= HINT_OFF);
      if (!f.reduced) turn.style.transform = `rotateY(${(180 * ease(p)).toFixed(2)}deg) rotateX(${LEAN}deg)`;
    }
    show(0);

    return {
      el,
      sky: 'dusk',
      scroll({ y, H, top }) {
        // Its reels stand still while nobody sees them.
        el.classList.toggle('is-near', y + H > top && y < top + H + RUN);
        show(clamp((y - top) / RUN, 0, 1));
      },
    };
  },
};
