/** 8. The last line writes itself, large and white on crimson, with the sender's name under it. The bottle waves. */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle } from '../bottle.js';
import { fit, land, pop, wayOn } from '../ui.js';

export default {
  id: 'bye',
  create(f) {
    const { from, texts } = f.gift;
    const line = h('h2', { class: 'pc-bye__line', text: texts.bye });
    const name = h('p', { class: 'pc-bye__from' }, h('span', { text: from }));
    const friend = h('div', { class: 'pc-bye__bottle' }, fromHTML(bottle('waving')));
    const once = wayOn(f, { label: 'Once more', go: () => f.again() });
    let said = false;

    return {
      el: h('div', { class: 'pc-page pc-page--bye' }, line, name, friend, once.el),
      async enter() {
        fit(line, [46, 44, 42, 40, 38], 160);
        fit(name.firstChild, [28, 25, 22, 19, 17, 15, 14], 38);
        name.style.visibility = 'hidden';
        once.el.style.visibility = 'hidden';
        land(friend, { delay: 200, from: 'translateY(90px)', ms: 520 });
        f.after(420, () => f.sfx('pop'));
        await f.type(line, texts.bye, { cps: 18, delay: 650, caret: false });
        name.style.visibility = '';
        land(name, { turn: -3, from: 'scale(1.8)', ms: 420 });
        f.after(180, () => f.sfx('thud'));
        await f.wait(800);
        f.sfx('chime');
        said = true;
        once.el.style.visibility = '';
        pop(once.el);
      },
      async auto(hand) {
        while (!said) await hand.wait(100); // then the stage rests on the last picture
      },
    };
  },
};
