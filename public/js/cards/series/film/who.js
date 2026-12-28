/**
 * [who] "Who's watching?" Two seats, one each. The ticket was for seat 1: it folds down and comes forward, and the
 * hall goes dark. The other one shakes its head.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { letters } from '../../kit/stage.js';
import { INK } from '../posters/kit.js';
import { fitText, says, whenDrawn } from './bits.js';
import { seat } from './props.js';

export const who = {
  id: 'who',
  create(f) {
    const { to, from } = f.gift;
    const guest = (name, number, colours, onClick) => {
      const label = says('span', 'sr-guest__name', name);
      const el = h('button', { class: ['sr-guest', `is-${number}`], type: 'button', attrs: { 'aria-label': `${name}, seat ${number}` }, on: { click: onClick } },
        h('span', { class: 'sr-guest__tile' }, fromHTML(seat({ ...colours, plate: number })), says('b', 'sr-guest__letter', letters(name)[0].toUpperCase())),
        h('span', { class: 'sr-guest__label' }, label));
      return { el, label };
    };
    const right = guest(to, 1, { ground: INK.marigold, dots: INK.tomato }, choose);
    const wrong = guest(from, 2, { ground: INK.teal, dots: INK.night }, refuse);
    const line = says('p', 'sr-who__line', 'Your ticket says seat 1.');
    line.setAttribute('role', 'status');
    const hall = h('div', { class: 'sr-foyer' }, h('h2', { class: 'sr-who__ask', text: 'Who’s watching?' }), h('div', { class: 'sr-guests' }, right.el, wrong.el), line, h('i', { class: 'sr-rows' }));
    let seated = false;

    const say = (text) => {
      line.textContent = text;
      line.classList.toggle('is-hindi', /[\u0900-\u097f]/.test(text));
    };
    function refuse() {
      if (seated) return;
      f.sfx('twang');
      say(`${from} sits here. Yours is seat 1.`);
      wrong.el.animate([0, -5, 5, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x / 3}deg)` })), { duration: f.reduced ? 1 : 520, easing: 'ease-out' });
    }
    function choose() {
      if (seated) return;
      seated = true;
      f.music(); // the first tap may have been a drag, which some browsers don't count
      f.sfx('tap');
      say('Enjoy the show.');
      hall.classList.add('is-seated');
      f.after(f.reduced ? 0 : 340, () => f.sfx('thud'));
      f.after(1500, f.next);
    }

    return {
      el: hall,
      enter() {
        whenDrawn(hall, () => { for (const { label } of [right, wrong]) fitText(label, { from: 32, to: 13, height: 40 }); });
      },
      async auto(hand) {
        await hand.wait(1000);
        await hand.tap(wrong.el);
        await hand.wait(1200);
        await hand.tap(right.el);
        await hand.wait(4000);
      },
    };
  },
};
