/**
 * The letter: it writes itself on the sheet, and the plant stands beside it. However long it is, writing takes no more
 * than ten seconds, and a tap on the sheet or on the button shows all of it at once. One of very many short lines is
 * there at once, on a sheet that scrolls.
 */
import { h, charLength } from '../../../core/dom.js';
import { fitNow, fitWords, speedFor, write } from './text.js';
import { NOTE } from './words.js';

const SECONDS = 7.5;
const AT_MOST = 9500;
/** The least there is to a sheet of paper (px). */
const SHORT = 330;

export const note = (room) => ({
  id: 'note',
  create(f) {
    const { to, from, note: text } = f.gift;
    const line = h('p', { class: 'cs-type', text });
    const signed = h('p', { class: 'ap-signed', text: from });
    const letter = h('div', { class: 'ap-letter' }, h('p', { text: NOTE.hi(to) }), line, signed);
    const sheet = h('div', { class: 'ap-sheet' }, letter);
    const button = h('button', { class: 'ap-go', type: 'button', text: NOTE.all });
    /** As large as it can be written on the whole sheet; a short letter gets a shorter sheet. */
    const fit = () => {
      sheet.style.height = '';
      letter.style.minHeight = '';
      sheet.classList.toggle('is-long', !fitWords(sheet, letter, { most: 1.36, least: 0.5 }));
      sheet.style.height = `${Math.min(sheet.offsetHeight, Math.max(SHORT, letter.offsetHeight + 34))}px`;
      letter.style.minHeight = '100%'; // it is ruled down to its foot
    };
    /** It comes out of the envelope, and grows as it comes nearer. */
    const unfold = () => {
      const [a, b] = [f.place(sheet, { x: 0, y: 0 }), f.place(sheet, { x: 1, y: 1 })];
      const from = room.sheet || { x: 153, y: 260, w: 210, h: 142 };
      sheet.animate([{ transform: `translate(${from.x - a.x}px, ${from.y - a.y}px) scale(${from.w / (b.x - a.x)}, ${from.h / (b.y - a.y)})` }, { transform: 'none' }], { duration: 800, easing: 'cubic-bezier(.35,0,.2,1)' });
    };
    let writing = null;
    let written = false;
    let tapped = false;

    f.on(sheet, 'click', () => writing.all());
    f.on(button, 'click', () => {
      if (tapped) return;
      if (!written) { writing.all(); return; }
      tapped = true;
      f.sfx('tap');
      f.next();
    });

    return {
      el: [sheet, button],
      async enter() {
        fitNow(fit);
        if (!f.reduced) unfold();
        f.sfx('paper');
        writing = write(f, line, text, { cps: speedFor(text, SECONDS, 40), delay: 720 });
        f.after(sheet.classList.contains('is-long') ? 700 : AT_MOST, writing.all);
        await writing.done;
        signed.classList.add('is-on');
        await f.wait(500); // a double tap on "show" does not leave the letter
        written = true;
        button.textContent = NOTE.go;
      },
      resize: fit,
      async auto(hand) {
        await writing.done;
        const rest = Math.max(2000, charLength(text) * 18); // it is written faster than anybody reads
        await hand.wait(rest);
        if (sheet.classList.contains('is-long')) {
          await hand.scroll(sheet, Infinity);
          await hand.wait(rest);
        }
        await hand.tap(button);
      },
    };
  },
});
