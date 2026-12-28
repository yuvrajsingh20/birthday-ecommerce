/** The reasons: prints with a wide paper margin, as they hung in a cinema's lobby, side by side. */
import { h, fromHTML } from '../../../../core/dom.js';
import { reasonsTitle } from '../../words/index.js';
import { picture, says } from '../bits.js';

const NUMERAL = (n) => `<svg class="sr-print__n" viewBox="0 0 84 124" aria-hidden="true"><text x="8" y="116" font-size="150" font-family="'League Gothic', 'Arial Narrow', sans-serif" fill="#7d1b2a" stroke="#f8efdb" stroke-width="9" stroke-linejoin="round" paint-order="stroke">${n}</text></svg>`;
const ARROW = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 4l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function reasons(f) {
  const { group, reasons: list, to } = f.gift;
  const texts = list.map(({ text }) => says('p', 'sr-print__text', text));
  const prints = list.map((reason, i) => h('li', { class: 'sr-print' },
    h('div', { class: 'sr-print__pic' }, picture(reason, `${to}, photo ${i + 1}`), fromHTML(NUMERAL(i + 1))),
    texts[i]));
  const rail = h('ol', { class: 'sr-rail', attrs: { tabindex: list.length > 1 ? '0' : null, 'aria-label': reasonsTitle(group, list.length) } }, prints);
  const room = () => prints[0].offsetLeft; // the first print's place: every other one comes to it
  const at = () => Math.round(rail.scrollLeft / (prints[Math.min(1, prints.length - 1)].offsetLeft - room() || 1));
  const turn = (step) => { rail.scrollTo({ left: prints[Math.max(0, Math.min(prints.length - 1, at() + step))].offsetLeft - room(), behavior: f.reduced ? 'auto' : 'smooth' }); };
  // A mouse can't swipe.
  const button = (name, step) => h('button', { class: ['sr-turn', step < 0 && 'is-back'], type: 'button', attrs: { 'aria-label': name }, on: { click: () => { f.sfx('paper'); turn(step); } } }, fromHTML(ARROW));
  const turns = list.length > 1 ? h('div', { class: 'sr-turns' }, button('Previous reason', -1), button('Next reason', 1)) : null;
  const el = h('section', { class: 'sr-reasons' }, h('div', { class: 'sr-reasons__head' }, h('h2', { text: reasonsTitle(group, list.length) }), turns), rail);

  return {
    el,
    fit() {
      rail.style.removeProperty('--text');
      rail.style.setProperty('--text', `${Math.max(...texts.map((text) => text.offsetHeight))}px`);
    },
    stop: () => el.offsetTop,
    async auto(hand) {
      await hand.wait(700);
      rail.classList.add('is-played'); // snapping would fight the hand
      for (const [i, print] of prints.entries()) {
        if (i) await hand.scroll(rail, () => print.offsetLeft - room(), { across: true, speed: 560 });
        await hand.wait(520 + list[i].text.length * 15);
      }
      rail.classList.remove('is-played');
    },
  };
}
