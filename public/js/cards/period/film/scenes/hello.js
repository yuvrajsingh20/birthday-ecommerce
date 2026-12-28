/** 2. The opening line: a sticker for every word, slapped on one after the other, and a name badge. */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle } from '../bottle.js';
import { fit, land, pop, stickers, wayOn } from '../ui.js';

const TILT = [-2.5, 1.8, -1.2, 2.4, -1.8, 1.4];

export default {
  id: 'hello',
  create(f) {
    const { opening, to } = f.gift;
    const line = h('p', { class: 'pc-words pc-hello__line', attrs: { 'aria-hidden': 'true' } }, stickers(opening));
    const words = [...line.children];
    const name = h('span', { text: to });
    const badge = h('div', { class: 'pc-badge' }, h('p', { class: 'pc-badge__top', text: 'Hello, my name is' }), h('p', { class: 'pc-badge__name' }, name));
    const peek = h('div', { class: 'pc-hello__peek', attrs: { hidden: true } }, fromHTML(bottle('waving')));
    const go = wayOn(f, { label: 'What did you pack?' });
    go.el.style.visibility = 'hidden';

    const beat = Math.min(270, 1900 / words.length); // a long line lands faster
    const landed = f.reduced ? 100 : 350 + words.length * beat;

    return {
      el: [h('div', { class: 'pc-page pc-page--hello' }, h('h2', { class: 'sr-only', text: opening }), line, badge, go.el), peek],
      enter() {
        const { h: high } = f.size();
        fit(name, [40, 35, 30, 26, 22, 19, 17, 15], 58);
        fit(line, [60, 54, 48, 43, 38, 34, 30, 27], high < 760 ? 232 : 300, words);
        words.forEach((word, i) => {
          land(word, { turn: TILT[i % TILT.length], delay: 350 + i * beat, from: 'translate(8px, 52px) scale(1.3)' }); // never over the line above
          if (!f.reduced) f.after(350 + i * beat + 240, () => f.sfx('thud'));
        });
        land(badge, { turn: -3, delay: landed + 160, from: 'translateY(64px) scale(1.5)', ms: 520 }); // from below too: the last words stay free
        f.after(landed + 420, () => f.sfx('paper'));
        f.after(landed + 900, () => {
          go.el.style.visibility = '';
          pop(go.el);
          peek.hidden = false;
          f.sfx('pop');
        });
      },
      async auto(hand) {
        await hand.wait(landed + 2700);
        await hand.tap(go.el);
      },
    };
  },
};
