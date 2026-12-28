/**
 * One scene for each message the buyer wrote. The tap answers it, and does something for the plant (recover.js): that
 * is seen first, then the film goes on. A second tap does not wait for the end of it.
 */
import { h } from '../../../core/dom.js';
import { recover } from './recover.js';
import { fitNow, fitWords, readingTime, speedFor, write } from './text.js';
import { SAY } from './words.js';

/** The second half of a double tap is not a second tap. */
const DOUBLE_TAP = 450;

export const say = (i) => (room) => ({
  id: `say-${i + 1}`,
  when: (gift) => gift.messages.length > i,
  create(f) {
    const { messages } = f.gift;
    const message = messages[i];
    const { title, ofTwo = title, go } = SAY[i];
    const line = h('p', { class: 'ap-hand cs-type', text: message });
    const said = h('div', { class: 'ap-said' }, h('h2', { class: 'ap-title', text: messages.length === 2 ? ofTwo : title }), line);
    const box = h('div', { class: 'ap-words' }, said);
    const button = h('button', { class: 'ap-go', type: 'button', text: go });
    const fit = () => fitWords(box, said);
    let writing = null;
    let tapped = false;
    let again = false;

    f.on(button, 'click', async () => {
      if (tapped) {
        if (again) f.next();
        return;
      }
      tapped = true;
      f.after(DOUBLE_TAP, () => { again = true; });
      f.sfx('tap');
      writing.all();
      button.classList.add('is-done');
      await recover(f, room, i, messages.length);
      await f.wait(150);
      f.next();
    });

    return {
      el: [box, button],
      enter() {
        fitNow(fit);
        writing = write(f, line, message, { cps: speedFor(message, 2.8), delay: 560 });
      },
      resize: fit,
      async auto(hand) {
        await writing.done;
        await hand.wait(readingTime(message) * 0.6); // it still stands there while the plant is seen to
        await hand.tap(button);
        await new Promise(() => {}); // the tap itself leads on
      },
    };
  },
});
