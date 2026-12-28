/**
 * 4. Four instant pictures under four stickers. A tap peels a sticker off (peel.js). What is under it is a photo with the
 * buyer's caption, or the bottle and ours.
 */
import { h, fromHTML, clamp } from '../../../../core/dom.js';
import { photoImg } from '../../../../recap/film/photo.js';
import { bottle } from '../bottle.js';
import { createPeel } from '../peel.js';
import { fit, land, wayOn } from '../ui.js';

const TILT = [-2.2, 1.6, 1.8, -1.6];
const PRINT_W = 164;
const EDGE = 7; // of the white paper round the sticker, with the outline
const printH = ({ h: stage }) => clamp(Math.floor((stage - 336) / 2), 182, 212);
const tear = (p) => p * p; // slowly at the corner, then all at once: the sheet flies on with that speed
const INSTEAD = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 80"><path fill="#ffc6d3" d="M0 0h100v80H0z"/><path fill="#ff9db5" d="M50 62C32 48 28 40 28 33c0-7 5-11 11-11 5 0 9 3 11 7 2-4 6-7 11-7 6 0 11 4 11 11 0 7-4 15-22 29z"/></svg>')}`;

/** The bottle, and for two of them its friend beside it. */
function drawing(state, two) {
  const both = [bottle(state), ...(two ? [bottle(state, { palette: 'mint' })] : [])];
  return h('div', { class: ['pc-print__drawn', two && 'is-two'] }, both.map((one) => fromHTML(one)));
}

export default {
  id: 'pictures',
  create(f) {
    const { title, pictures, texts } = f.gift;
    const go = wayOn(f, { later: 'Show me later', label: f.gift.prizes.length ? 'Now for the prizes' : 'Something warm, please' });
    const high = printH(f.size());
    let left = pictures.length;

    const prints = pictures.map(({ url, caption, drawn }, i) => {
      const words = h('p', { class: 'pc-print__words', text: caption });
      const picture = url ? photoImg(url, { attrs: { alt: caption || `Photo ${i + 1}` }, instead: INSTEAD }) : drawing(drawn, texts.pictures.two);
      const paper = h('div', { class: 'pc-print__paper', attrs: { 'aria-hidden': 'true' } }, h('div', { class: ['pc-print__shot', `is-${i + 1}`] }, picture), words);
      const peel = createPeel({ w: PRINT_W - EDGE * 2, h: high - EDGE * 2, face: h('div', { class: `pc-cover is-${i + 1}` }, h('b', { text: String(i + 1) })) });
      const el = h('button', { class: 'pc-print', type: 'button', style: { height: `${high}px`, transform: `rotate(${TILT[i]}deg)` }, attrs: { 'aria-label': `Peel off sticker ${i + 1}` }, on: { click: () => off(i) } }, paper, peel.el);
      return { el, paper, words, peel, off: false };
    });

    const all = h('div', { class: 'pc-prints' }, prints.map(({ el }) => el));

    async function off(i) {
      const print = prints[i];
      if (print.off) return;
      print.off = true;
      left -= 1;
      f.sfx('paper');
      print.el.classList.add('is-off');
      print.paper.removeAttribute('aria-hidden');
      print.el.setAttribute('aria-label', pictures[i].caption || `Picture ${i + 1}`);
      f.after(300, () => f.sfx('swoosh'));
      if (!left) f.after(700, () => { f.sfx('chime'); go.ready(); });
      await f.tween(520, (p) => print.peel.to(p * 0.86), { easing: tear });
      print.peel.el.classList.add('is-gone');
      f.after(360, () => print.peel.el.remove());
    }

    return {
      el: h('div', { class: 'pc-page pc-page--pictures' }, h('h2', { class: 'pc-title', text: title }), all, go.el),
      enter() {
        prints.forEach(({ el, words }, i) => {
          fit(words, [15, 14, 13, 12, 11, 10, 9, 8], (size) => (size > 12 ? 46 : 60)); // rather a lower picture than smaller letters
          land(el, { turn: TILT[i], delay: 120 + i * 90, from: 'translateY(40px) scale(0.9)', ms: 420 });
        });
      },
      resize(size) { all.style.zoom = Math.min(1, printH(size) / high); }, // the phone was turned; the stickers are cut already
      async auto(hand) {
        await hand.wait(1100);
        for (const print of prints) {
          await hand.tap(print.el);
          await hand.wait(620);
        }
        await hand.wait(1500);
        await hand.tap(go.el);
      },
    };
  },
};
