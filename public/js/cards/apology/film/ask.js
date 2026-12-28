/**
 * The question. Two birds sit on the sill, some way apart, and a bead on a string says how close they are: one bird
 * hops over to the other, and the flower opens with it. "Not yet" steps aside twice, with a word each time, and then
 * it is taken for what it is: a no is always possible here.
 */
import { h, lerp } from '../../../core/dom.js';
import { ASK } from './words.js';

const START = 12;
/** The flower is only half open here. The rest comes with the answer. */
const HALF = 0.55;
/** Where "Not yet" steps to: to the left, to the right. */
const ASIDE = [-92, 92];

const PETALS = ['214,84,126', '234,119,154', '247,178,194', '196,66,112'];
const petal = (i) => `<svg viewBox="-12 -12 24 24"><path fill="rgb(${PETALS[i % PETALS.length]})" d="M0 11C-9 5 -9 -6 -2 -11C-1 -9 0 -8 1 -8.500C2 -9.500 2 -10.500 3 -11C9 -5 8 6 0 11Z"/></svg>`;

const saidOf = (v) => (v < 30 ? 'Still far apart' : v < 70 ? 'Closer' : v < 95 ? 'Nearly there' : 'Side by side');

export function ask(room) {
  let refused = 0; // it stays the third time once it has been that far
  let bead = START; // where they left it, for when they come back from "later"
  return {
    id: 'ask',
    create(f) {
      const input = h('input', { class: 'ap-slider', type: 'range', attrs: { min: 0, max: 100, step: 1, 'aria-labelledby': 'ap-near', 'aria-valuetext': saidOf(bead) } });
      const yes = h('button', { class: 'ap-go', type: 'button', text: ASK.yes });
      const no = h('button', { class: 'ap-no', type: 'button', text: ASK.no });
      const answer = h('p', { class: 'ap-small ap-answer', attrs: { role: 'status' } });
      let open = 0;
      let done = false;
      input.value = String(bead);
      room.birds.happy(false);
      room.birds.put(bead / 100);

      f.on(input, 'input', () => {
        bead = Number(input.value);
        input.setAttribute('aria-valuetext', saidOf(bead));
        room.birds.near(bead / 100);
      });
      f.frame((t, dt) => { // the flower follows, a little later
        const goal = ((Number(input.value) - START) / (100 - START)) * HALF;
        const to = Math.max(0, lerp(open, goal, 1 - Math.exp(-dt / 160)));
        if (Math.abs(to - open) < 0.0005) return;
        open = to;
        room.set({ open });
      });

      f.on(yes, 'click', () => {
        if (done) return;
        done = true;
        bead = START; // for whoever reads it again
        f.sfx('success');
        f.burst(yes, { n: 16, make: petal, spread: 170, rise: 300, fall: -60, ms: 2300, spin: 260 });
        room.birds.near(1);
        f.after(260, f.next);
      });

      f.on(no, 'click', () => {
        if (done) return;
        if (refused >= ASIDE.length) {
          done = true;
          f.sfx('tap');
          f.go('later');
          return;
        }
        const from = refused ? ASIDE[refused - 1] : 0;
        const x = ASIDE[refused];
        answer.textContent = ASK.answers[refused];
        refused += 1;
        f.sfx('swoosh');
        no.style.transform = `translateX(${x}px)`;
        if (!f.reduced) no.animate([0, 0.25, 0.5, 0.75, 1].map((p) => ({ transform: `translate(${lerp(from, x, p)}px, ${-24 * p * (1 - p)}px)` })), { duration: 360, easing: 'cubic-bezier(.3,0,.3,1)' });
      });

      return {
        el: h('div', { class: 'ap-question' },
          h('h2', { class: 'ap-title', text: ASK.title }),
          h('div', { class: 'ap-near' }, h('label', { class: 'ap-near-label', text: ASK.slider, attrs: { id: 'ap-near' } }), input, h('p', { class: 'ap-small', text: ASK.hint })),
          yes, h('div', { class: 'ap-no-row' }, no), answer),
        async auto(hand) {
          await hand.wait(1100);
          await hand.slide(input, 80, 1800);
          await hand.wait(500);
          await hand.tap(yes);
          await new Promise(() => {}); // the answer leads on
        },
      };
    },
  };
}
