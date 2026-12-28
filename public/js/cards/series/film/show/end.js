/** The end: between two drapes, the closing line, the last words on paper, and credits that roll once. */
import { h } from '../../../../core/dom.js';
import { fitText, picture, says, tape } from '../bits.js';

const ROLL = 3400; // ms

export function end(f, { again }) {
  const { to, from, closing, signoff, stills } = f.gift;
  const line = says('h2', 'sr-end__line', closing || 'The end');
  const credits = [
    ['Written by', from],
    ['Leading part', to],
    ['Catering', 'Whoever was nearer the kitchen'],
    ['Stunts', 'Crossing the road, twice'],
    ['Thanks to', 'Rain, traffic and bad network'],
  ];
  const people = credits.map(([, who]) => says('dd', '', who));
  const roll = h('dl', { class: 'sr-credits__roll' }, credits.map(([part], i) => h('div', {}, h('dt', { text: part }), people[i])));
  const name = says('p', 'sr-paper__name', from);
  const el = h('section', { class: 'sr-end' },
    h('i', { class: 'sr-drape' }), h('i', { class: 'sr-drape is-right' }), h('i', { class: 'sr-valance' }),
    says('p', 'sr-end__by', `A story by ${from}, for ${to}`),
    line,
    h('i', { class: 'sr-end__rule' }),
    signoff && h('div', { class: 'sr-paper is-small' }, tape(), says('p', 'sr-paper__text', signoff), name),
    stills.length > 0 && h('div', { class: 'sr-stills' }, stills.map((photo, i) => h('div', { class: 'sr-still' }, picture({ photo }, `Photo ${i + 1} of the two of you`)))),
    h('div', { class: 'sr-credits' }, roll),
    h('button', { class: 'sr-btn', type: 'button', text: 'Back to the top', on: { click: again } }));

  return {
    el,
    fit() {
      fitText(line, { from: 74, to: 30, height: 190 });
      fitText(name, { from: 25, to: 13, height: 80 });
      for (const who of people) fitText(who, { from: 15, to: 10, height: 60 });
    },
    seen() {
      el.classList.add('is-seen');
      if (!f.reduced) roll.animate([{ transform: 'translateY(136px)' }, { transform: 'none' }], { duration: ROLL, easing: 'linear', fill: 'backwards' });
    },
    stop: () => el.offsetTop,
    async auto(hand) {
      await hand.wait(1000);
      await hand.scroll(el.parentElement, () => el.offsetTop + el.offsetHeight - f.size().h, { speed: 90 }); // only where it is higher than the stage
      await hand.wait(ROLL - 1500);
    },
  };
}
