/** Forgiven: the flower opens all the way, the sun is in the window, the birds sit side by side. */
import { h, charLength } from '../../../core/dom.js';
import { fitNow, fitWords } from './text.js';
import { THANKS } from './words.js';

export const thanks = (room) => ({
  id: 'thanks',
  create(f) {
    const { to, from } = f.gift;
    const said = h('div', { class: 'ap-said' },
      h('h2', { class: 'ap-title', text: THANKS.title(to) }), h('p', { class: 'ap-hand', text: THANKS.line }), h('p', { class: 'ap-hand ap-signed is-on', text: from }));
    const box = h('div', { class: 'ap-words' }, said);
    // Not a link: Google Analytics reads where links lead, and there is a name in this one (builder/share.js).
    const tell = h('button', { class: ['ap-go', charLength(from) > 14 && 'is-long'], type: 'button', text: THANKS.tell(from) });
    const again = h('button', { class: 'ap-quiet', type: 'button', text: THANKS.again });
    const fit = () => fitWords(box, said);

    f.on(tell, 'click', () => { if (!f.preview) window.open(`https://wa.me/?text=${encodeURIComponent(THANKS.message(from))}`, '_blank', 'noopener'); }); // a preview sends nothing
    f.on(again, 'click', () => { f.sfx('paper'); f.again(); });

    return {
      el: h('div', { class: 'ap-end' }, box, h('div', { class: 'ap-ends' }, tell, again)),
      enter() {
        fitNow(fit);
        room.birds.near(1);
        f.after(500, () => f.sfx('chime'));
        f.after(1500, () => room.birds.happy(true));
      },
      resize: fit,
      async auto(hand) {
        await hand.wait(4200);
        f.again(); // "later" is only for a hand
      },
    };
  },
});
