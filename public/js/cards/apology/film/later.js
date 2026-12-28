/** "Not yet", taken for what it is. Nothing moves here but the flower, and there is a way back. */
import { h } from '../../../core/dom.js';
import { fitNow, fitWords } from './text.js';
import { LATER } from './words.js';

export const later = () => ({
  id: 'later',
  create(f) {
    const said = h('div', { class: 'ap-said' }, h('h2', { class: 'ap-title', text: LATER.title }), h('p', { class: 'ap-plain', text: LATER.line(f.gift.from) }));
    const box = h('div', { class: 'ap-words' }, said);
    const button = h('button', { class: 'ap-go', type: 'button', text: LATER.go });
    const fit = () => fitWords(box, said);
    f.on(button, 'click', () => { f.sfx('tap'); f.go('ask', 'back'); });
    return {
      el: [box, button],
      enter: () => fitNow(fit),
      resize: fit,
      async auto(hand) { // only when somebody has come here by hand in the preview
        await hand.wait(3500);
        await hand.tap(button);
      },
    };
  },
});
