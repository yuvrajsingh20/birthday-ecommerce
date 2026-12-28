/** The first scene: the window in the rain, and a question. The tap starts the music and lets the first drop fall. */
import { h } from '../../../core/dom.js';
import { firstDrop } from './recover.js';
import { fitNow, fitWords, readingTime, write } from './text.js';
import { HELLO } from './words.js';

export const hello = (room) => ({
  id: 'hello',
  create(f) {
    const { to, reason } = f.gift;
    const about = HELLO.about[reason] || HELLO.about.other;
    const line = h('p', { class: 'ap-hand cs-type', text: about });
    const said = h('div', { class: 'ap-said' }, h('h2', { class: 'ap-title', text: HELLO.title(to) }), line);
    const box = h('div', { class: 'ap-words' }, said);
    const button = h('button', { class: 'ap-go', type: 'button', text: HELLO.go });
    const fit = () => fitWords(box, said);
    let writing = null;
    let tapped = false;

    f.on(button, 'click', async () => {
      f.music();
      if (tapped) return;
      tapped = true;
      f.sfx('tap');
      writing.all();
      button.classList.add('is-done');
      await firstDrop(f, room);
      f.next();
    });

    return {
      el: [box, button],
      enter() {
        fitNow(fit);
        writing = write(f, line, about, { cps: 28, delay: 620 });
      },
      resize: fit,
      async auto(hand) {
        await writing.done;
        await hand.wait(readingTime(about) * 0.6);
        await hand.tap(button);
        await new Promise(() => {}); // the drop falls first, and then the tap itself leads on
      },
    };
  },
});
