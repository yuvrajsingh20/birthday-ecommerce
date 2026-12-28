/**
 * The photos, pegged to a string (or two) in front of the window. A tap takes one down and brings it up large; a
 * second tap hangs it up again. Every one of them is in reach, whatever the height of the window.
 */
import { h, charLength, clamp, lerp } from '../../../core/dom.js';
import { photoImg } from '../../../recap/film/photo.js';
import { STAGE_W } from '../../kit/stage.js';
import { PHOTOS } from './words.js';

/**
 * Where they hang, for one to five of them: how high the first string is, how wide a print is in the lowest and in a
 * tall window, and of each print its string, its middle and how far it is turned. The flower stands in the middle (for
 * one photo: on the left), and the upper right corner belongs to the recipient's sound button.
 */
const HANGS = {
  1: { y: 74, wide: [172, 200], prints: [[0, 262, -2]] },
  2: { y: 92, wide: [128, 148], prints: [[0, 80, -2.5], [0, 310, 2]] },
  3: { y: 50, wide: [104, 110], prints: [[0, 67, -2], [0, 195, -1], [0, 323, 2]] },
  4: { y: 50, wide: [98, 120], prints: [[0, 79, 2], [0, 311, -2.5], [1, 67, -2], [1, 323, 2.5]] },
  5: { y: 50, wide: [96, 110], prints: [[0, 67, 2], [0, 195, -1], [0, 323, -2], [1, 63, -2], [1, 327, 2.5]] },
};
/** The strings run from nail to nail, just outside a phone's picture, and hang through a little. */
const NAILS = [-14, STAGE_W + 14];
const SAG = 15;
const sagAt = (x) => {
  const t = (x - NAILS[0]) / (NAILS[1] - NAILS[0]);
  return 4 * SAG * t * (1 - t);
};
/** A print: the photo with a white border, wider below. */
const highOf = (w) => Math.round((w - 10) * 1.06 + 20);
/** The second half of a double tap does not hang it up again. */
const DOUBLE_TAP = 450;
/** How long the preview holds a photo up (ms): until what is written on it can have been read. */
const held = ({ caption }) => clamp(900 + charLength(caption) * 32, 1200, 2800);

/** Shown instead of a photo that never arrives. */
const NO_PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path fill="#ddd2ef" d="M0 0h80v80H0z"/><path fill="#c3b3e0" d="M0 58l24-22 16 15 14-11 26 22v18H0z"/><circle cx="58" cy="22" r="8" fill="#f7efff"/></svg>')}`;
const describe = (photo, i) => photo.caption || `Photo ${i + 1}`;
const picture = (photo, i) => h('span', { class: 'ap-photo' }, photoImg(photo.url, { instead: NO_PHOTO, attrs: { alt: describe(photo, i) } }));

export const photos = () => ({
  id: 'photos',
  when: (gift) => gift.photos.length > 0,
  create(f) {
    const { photos: all } = f.gift;
    const hang = HANGS[all.length];
    const strings = h('div', { class: 'ap-strings', attrs: { 'aria-hidden': 'true' } });
    const prints = all.map((photo, i) => {
      const paper = h('span', { class: 'ap-print-paper' }, picture(photo, i));
      return h('button', { class: 'ap-print', type: 'button', attrs: { 'aria-label': `Take down: ${describe(photo, i)}` }, on: { click: () => takeDown(i) } },
        h('span', { class: 'ap-print-sway' }, paper), h('i', { class: 'ap-peg' }));
    });
    const words = h('div', { class: 'ap-words' }, h('div', { class: 'ap-said' },
      h('h2', { class: 'ap-title', text: all.length > 1 ? PHOTOS.title : PHOTOS.titleOne }), h('p', { class: 'ap-small', text: all.length > 1 ? PHOTOS.hint : PHOTOS.hintOne })));
    const button = h('button', { class: 'ap-go', type: 'button', text: PHOTOS.go });
    const wall = h('div', { class: 'ap-wall' }, strings, prints, words, button);
    const top = h('div'); // for a large print, over everything
    let large = null; // { el, size }
    let tapped = false;

    /** Taller windows get larger prints, and the strings hang further apart. */
    function layOut() {
      const extra = f.size().h - 690;
      const tall = clamp(extra / 155, 0, 1);
      const width = lerp(...hang.wide, tall);
      const ys = [hang.y + extra * 0.1];
      ys.push(ys[0] + highOf(width) + lerp(18, 30, tall));
      const used = ys.slice(0, hang.prints.some(([string]) => string === 1) ? 2 : 1);
      strings.innerHTML = used.map((y) => `<svg style="top:${y}px" viewBox="0 0 ${STAGE_W} 40"><path d="M${NAILS[0]} 0Q${STAGE_W / 2} ${SAG * 2} ${NAILS[1]} 0"/><circle cx="${NAILS[0]}" cy="0" r="4"/><circle cx="${NAILS[1]}" cy="0" r="4"/></svg>`).join(''); // our own drawing
      hang.prints.forEach(([string, x, turn], i) => {
        const { style } = prints[i];
        style.left = `${x - width / 2}px`;
        style.top = `${ys[string] + sagAt(x) - 5}px`;
        style.width = `${width}px`;
        style.height = `${highOf(width)}px`;
        style.setProperty('--turn', `${turn}deg`);
        style.setProperty('--i', i); // they come one after the other, and do not sway in step (film.css)
      });
    }

    function takeDown(i) {
      if (large) return;
      const photo = all[i];
      const print = prints[i];
      const paper = print.querySelector('.ap-print-paper');
      const frame = picture(photo, i);
      const caption = photo.caption ? h('span', { class: 'ap-big-caption', text: photo.caption }) : null;
      const big = h('span', { class: 'ap-big' }, frame, caption);
      const el = h('button', { class: 'ap-large', type: 'button', attrs: { 'aria-label': `Hang it up again: ${describe(photo, i)}` } }, h('i', { class: 'ap-dim' }), big, h('span', { class: 'ap-large-hint', text: PHOTOS.back }));
      const small = paper.querySelector('img');
      const shape = (photo.w || small.naturalWidth || 1) / (photo.h || small.naturalHeight || 1);
      /** As large as it can be in its own shape. */
      const size = () => {
        const wide = Math.min(310, (f.size().h - (caption ? 290 : 230)) * shape);
        Object.assign(frame.style, { width: `${wide}px`, height: `${wide / shape}px` });
        if (caption) caption.style.maxWidth = `${Math.max(wide, 180)}px`;
      };
      size();
      large = { el, size };
      top.append(el);
      wall.inert = true;
      wall.classList.add('is-behind');
      f.sfx('paper');

      /**
       * From the string to the front, or back. On the string all prints have one shape: on the way the paper changes from
       * one to the other, and the photo in it is cut, never squeezed. What undoes the squeezing does not run evenly:
       * therefore in steps.
       */
      function fly(back, duration, easing) {
        const [from, to] = [f.place(paper), f.place(big)];
        const [x, y] = [paper.offsetWidth / big.offsetWidth, paper.offsetHeight / big.offsetHeight];
        const way = [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) rotate(${hang.prints[i][2]}deg) scale(${x}, ${y})` }, { transform: 'none' }];
        const cut = Array.from({ length: 13 }, (_, k) => {
          const [w, tall] = [lerp(x, 1, k / 12), lerp(y, 1, k / 12)];
          return { transform: `scale(${Math.max(1, tall / w)}, ${Math.max(1, w / tall)})` };
        });
        if (back) for (const steps of [way, cut]) steps.reverse();
        const options = { duration: f.reduced ? 1 : duration, easing, fill: 'forwards' };
        frame.firstChild.animate(cut, options);
        return big.animate(way, options);
      }
      fly(false, 460, 'cubic-bezier(.2,.9,.25,1.04)');
      print.classList.add('is-down');
      if (!f.preview) el.focus({ preventScroll: true });
      f.on(el, 'click', close);
      f.on(el, 'keydown', (e) => { if (e.key === 'Escape') close(); });

      let ready = false;
      f.after(DOUBLE_TAP, () => { ready = true; });
      function close() {
        if (!ready) return;
        ready = false;
        el.classList.add('is-closing');
        wall.classList.remove('is-behind');
        f.sfx('paper');
        fly(true, 345, 'cubic-bezier(.5,0,.4,1)').onfinish = () => {
          const focused = el.contains(document.activeElement);
          print.classList.remove('is-down');
          wall.inert = false;
          el.remove();
          large = null;
          if (focused) print.focus({ preventScroll: true });
          f.sfx('tap');
        };
      }
    }

    f.on(button, 'click', () => {
      if (tapped) return;
      tapped = true;
      f.sfx('tap');
      f.next();
    });

    return {
      el: [wall, top],
      enter() {
        layOut();
        f.sfx('paper');
      },
      resize() {
        layOut();
        if (large) large.size();
      },
      async auto(hand) {
        await hand.wait(1100);
        for (const i of [0, all.length - 1].slice(0, all.length)) {
          await hand.tap(prints[i]);
          await hand.wait(held(all[i]));
          await hand.tap(() => large && large.el);
          await hand.wait(300);
        }
        await hand.tap(button);
      },
    };
  },
});
