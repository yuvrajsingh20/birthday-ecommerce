/**
 * The envelope on the sill, beside the plant. Its seal bears the first letter of the recipient's name. A tap breaks
 * it: the wax cracks, the two pieces drop on the sill, the flap opens, the sheet comes up. What it says stands below
 * the sill, where nothing of all that gets.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { letters } from '../../kit/stage.js';
import { ENVELOPE } from './words.js';

/* 236 x 156. The flap's tip is at (118, 96), and the seal sits on it. */
const BACK = '<svg class="ap-env-back" viewBox="0 0 236 156"><path class="is-lining" d="M3 0H233Q236 0 236 3V153Q236 156 233 156H3Q0 156 0 153V3Q0 0 3 0Z"/></svg>';
const FRONT = `<svg class="ap-env-front" viewBox="0 0 236 156">
  <path class="is-side" d="M0 0L112 86V156H3Q0 156 0 153Z"/>
  <path class="is-side is-right" d="M236 0L124 86V156H233Q236 156 236 153Z"/>
  <path class="is-fold" d="M1.500 154.500L108 70Q118 62 128 70L234.500 154.500Q233.500 156 232 156H4Q2.500 156 1.500 154.500Z"/>
  <path class="is-front" d="M1 155L108 73.500Q118 66 128 73.500L235 155Q234 156 232 156H4Q2 156 1 155Z"/>
</svg>`;
const FLAP = `<svg class="ap-env-flap" viewBox="0 0 236 100">
  <path class="is-under" d="M0 1L107 95Q118 104 129 95L236 1V0H0Z"/>
  <path class="is-flap" d="M0 0L107 92Q118 101 129 92L236 0Z"/>
</svg>`;
/** The inside of the flap, once it stands up: the envelope is lined with printed paper. */
const SPRIGS = [[118, 46], [92, 66], [144, 66], [66, 88], [118, 84], [170, 88]];
const LINING = `<svg class="ap-env-open" viewBox="0 0 236 100">
  <path class="is-flap" d="M0 100L107 8Q118 -1 129 8L236 100Z"/>
  <path class="is-lining" d="M14 100L110 17Q118 10.500 126 17L222 100Z"/>
  ${SPRIGS.map(([x, y]) => `<path class="is-sprig" transform="translate(${x} ${y}) scale(.72)" d="M0 0V-15M0 -3Q-8 -4 -9 -13Q-1 -11 0 -3ZM0 -3Q8 -4 9 -13Q1 -11 0 -3ZM-4.500 -24Q-2.500 -23 0 -26Q2.500 -23 4.500 -24Q6 -15 0 -14Q-6 -15 -4.500 -24Z"/>`).join('')}
</svg>`;
const WAX = `<svg viewBox="-34 -34 68 68">
  <path class="is-edge" d="M2 -28C11 -30 17 -24 23 -19C29 -14 31 -6 29.500 2C28.500 9 30 15 23.500 21.500C17 28 9 28.500 1 30C-8 31.500 -15 28 -21.500 22.500C-28 17 -29.500 10 -30 1.500C-30.500 -7 -27 -13 -22 -19.500C-16.500 -26.500 -8 -26 2 -28Z"/>
  <path class="is-wax" d="M2 -29.500C11 -31.500 17 -25.500 23 -20.500C29 -15.500 31 -7.500 29.500 .5C28.500 7.500 30 13.500 23.500 20C17 26.500 9 27 1 28.500C-8 30 -15 26.500 -21.500 21C-28 15.500 -29.500 8.500 -30 0C-30.500 -8.500 -27 -14.500 -22 -21C-16.500 -28 -8 -27.500 2 -29.500Z"/>
  <path class="is-lit" d="M2 -29.500C-8 -27.500 -16.500 -28 -22 -21C-27 -14.500 -30.500 -8.500 -30 0C-29.700 5.500 -28.900 10.200 -26.500 14.300C-27.500 5 -26 -6 -18.500 -14.500C-11 -23 1 -25 12 -24C17 -23.500 21.500 -21 25 -18.700C18.500 -24.500 12 -31.800 2 -29.500Z"/>
  <circle class="is-pressed" r="20.500" cy="-.5"/><path class="is-rim" d="M-14.500 14A20.500 20.500 0 0 0 20.500 -.500"/>
</svg>`;

const FALL = 57;
/** One half: it gives a little, comes off, drops on the sill, and bounces once. */
const drop = (dx, turn) => [
  { transform: 'none', easing: 'ease-out' },
  { transform: `translate(${dx * 0.12}px, 0) rotate(${turn * 0.05}deg)`, offset: 0.14, easing: 'ease-in' },
  { transform: `translate(${dx * 0.2}px, -2px) rotate(${turn * 0.12}deg)`, offset: 0.36, easing: 'cubic-bezier(.5,0,1,.8)' },
  { transform: `translate(${dx * 0.85}px, ${FALL}px) rotate(${turn}deg)`, offset: 0.74, easing: 'ease-out' },
  { transform: `translate(${dx * 0.95}px, ${FALL - 7}px) rotate(${turn * 1.04}deg)`, offset: 0.86, easing: 'ease-in' },
  { transform: `translate(${dx}px, ${FALL}px) rotate(${turn * 1.06}deg)` },
];

export const envelope = (room) => ({
  id: 'envelope',
  create(f) {
    const letter = (letters(f.gift.to)[0] || '').toLocaleUpperCase();
    const half = (side) => h('span', { class: `ap-wax is-${side}` }, fromHTML(WAX), h('b', { text: letter }));
    const [left, right] = [half('left'), half('right')];
    const seal = h('button', { class: 'ap-seal', type: 'button', attrs: { 'aria-label': ENVELOPE.go } }, left, right);
    const [flap, lining] = [fromHTML(FLAP), fromHTML(LINING)];
    const lines = h('i');
    const sheet = h('i', { class: 'ap-env-sheet' }, lines);
    const env = h('div', { class: 'ap-env' }, h('i', { class: 'ap-env-shadow' }), fromHTML(BACK), lining, sheet, fromHTML(FRONT), flap, seal);
    const words = h('div', { class: 'ap-words' }, h('h2', { class: 'ap-title', text: ENVELOPE.title }));
    const button = h('button', { class: 'ap-go', type: 'button', text: ENVELOPE.go });
    const move = (node, steps, duration, easing = 'ease') => { node.animate(steps, { duration: f.reduced ? 1 : duration, easing, fill: 'forwards' }); return f.wait(f.reduced ? 60 : duration); };
    let broken = false;

    async function open() {
      if (broken) return;
      broken = true;
      button.classList.add('is-done');
      f.sfx('pop');
      seal.classList.add('is-broken');
      move(right, drop(30, 82), 900);
      f.after(f.reduced ? 0 : 640, () => f.sfx('tap'));
      f.after(f.reduced ? 0 : 720, () => f.sfx('tap'));
      await move(left, drop(-34, -74), 840);

      f.sfx('paper');
      await move(flap, [{ transform: 'none' }, { transform: 'scaleY(.02)' }], 200, 'cubic-bezier(.5,0,1,.7)');
      flap.style.visibility = 'hidden';
      lining.style.visibility = 'visible';
      await move(lining, [{ transform: 'scaleY(.02)' }, { transform: 'scaleY(1.05)', offset: 0.7 }, { transform: 'none' }], 320, 'ease-out');

      f.sfx('paper');
      move(lines, [{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], 700, 'linear');
      await move(sheet, [{ transform: 'none' }, { transform: 'translateY(4px)', offset: 0.12 }, { transform: 'translateY(-149px)' }], 700, 'cubic-bezier(.4,0,.4,1)'); // all the way out of the pocket
      const [a, b] = [f.place(sheet, { x: 0, y: 0 }), f.place(sheet, { x: 1, y: 1 })];
      room.sheet = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y }; // from there it goes on, still blank (note.js)
      f.next();
      if (!f.reduced) sheet.style.visibility = 'hidden'; // there is only the one
    }
    f.on(seal, 'click', open);
    f.on(button, 'click', open);

    return {
      el: [env, words, button],
      async auto(hand) {
        await hand.wait(1200);
        await hand.tap(seal);
        await new Promise(() => {}); // the sheet leads on
      },
    };
  },
});
