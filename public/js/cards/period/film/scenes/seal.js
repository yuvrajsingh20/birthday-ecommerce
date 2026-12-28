/** 1. The envelope. The bottle looks over it, and the seal wants to be held: it swells, cracks and pops. */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle } from '../bottle.js';
import { ENVELOPE, GRIP, ICONS, SEAL } from '../art.js';
import { fit, nod } from '../ui.js';

const HOLD_MS = 1500;
const CRACKS = [0.3, 0.55, 0.78]; // how far the seal is held when each of them shows

export default {
  id: 'seal',
  create(f) {
    const friend = h('div', { class: 'pc-mail__bottle' }, fromHTML(bottle('smiling')));
    const name = h('span', { text: `for ${f.gift.to}` });
    const card = h('p', { class: 'pc-mail__card' }, name);
    const flap = h('div', { class: 'pc-mail__flap' }, fromHTML(ENVELOPE.flap));
    const grips = [1, 2].map(() => h('i', { class: 'pc-mail__grip' }, fromHTML(GRIP)));
    const seal = h('button', { class: 'pc-mail__seal', type: 'button', attrs: { 'aria-label': 'Press and hold the seal to open the envelope' } }, fromHTML(SEAL));
    const cracks = [...seal.querySelectorAll('.pc-crack')];
    const hint = h('p', { class: 'pc-mail__hint', text: 'Press and hold the seal', attrs: { role: 'status' } });
    const mail = h('div', { class: 'pc-mail' },
      friend,
      h('div', { class: 'pc-mail__back' }, fromHTML(ENVELOPE.back)),
      card,
      h('div', { class: 'pc-mail__pocket' }, fromHTML(ENVELOPE.pocket)),
      flap, grips, seal);

    /** The bottle jumps for joy, the flap flies open and the card comes out. */
    function open() {
      hint.textContent = '';
      f.sfx('pop');
      f.burst(seal, { n: 11, make: () => ICONS.shard, spread: 130, rise: 90, fall: 300 });
      seal.classList.add('is-gone');
      mail.classList.add('is-open');
      f.after(90, () => f.sfx('paper'));
      f.after(230, () => {
        friend.replaceChildren(fromHTML(bottle('cheerful')));
        nod(friend.firstChild);
        f.sfx('chime');
      });
      f.after(1700, () => f.next());
    }

    f.hold(seal, {
      ms: HOLD_MS,
      onStart() {
        f.music();
        f.sfx('heartbeat');
        seal.classList.add('is-held');
        hint.textContent = 'Keep holding';
      },
      onProgress(p) {
        const shake = f.reduced ? 0 : Math.sin(p * 90) * 4 * p;
        seal.firstChild.style.transform = `scale(${1 + p * 0.3}) rotate(${shake}deg)`;
        cracks.forEach((crack, i) => {
          const shows = p >= CRACKS[i];
          if (shows && crack.style.opacity !== '1') f.sfx('tap');
          crack.style.opacity = shows ? '1' : '0';
        });
      },
      onCancel() {
        seal.classList.remove('is-held');
        hint.textContent = 'Nearly. Press it and hold on';
      },
      onDone: open,
    });
    // A finger counts as a tap only when it is lifted: before that a phone plays no sound.
    f.on(seal, 'pointerup', () => f.music());

    return {
      el: h('div', { class: 'pc-page pc-page--seal' }, mail, hint),
      enter() {
        fit(name, [32, 28, 25, 22, 19, 16, 14, 11, 10], 46); // at 11 px, 30 letters in one word are one line
        if (f.size().h > 770) mail.classList.add('is-large');
      },
      async auto(hand) {
        await hand.wait(1100);
        await hand.hold(seal, HOLD_MS + 120);
        await hand.wait(4000); // it goes on by itself
      },
    };
  },
};
