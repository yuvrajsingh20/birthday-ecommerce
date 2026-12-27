/**
 * What is behind the tape's window: a wall of the year's photos, with REMEMBER and the neon year in front.
 *
 *   createWall(f, { onLeave })   f as in ./index.js; onLeave is called when the wall fades away
 *   returns { el, start(), resize({ W }) }. Afterwards it takes itself out of the document
 *
 * The wall bends away from us on all sides, and its rows drift, left and right in turn. A row is a piece of a
 * ring around an axis far behind it: only the rows turn, and the browser does that without this script, so a
 * busy phone doesn't stutter.
 */
import { h } from '../../../core/dom.js';
import { photoImg } from '../../film/photo.js';
import { HEART_PRINTS } from '../../film/samples.js';
import { YEAR } from '../copy.js';

/* The timeline, in ms from start(). */
const LETTERS = { at: 300, each: 120 };
const DIGITS = { at: 1900, each: 200 };
const SLIDE_AT = 4150;
const LEAVE_AT = 5150;
const GONE_AT = 5750;

/* The photos, in stage pixels from the middle of the stage, along the bend. They are 116×152 (opening.css). */
const PITCH = { x: 125.5, y: 160 };
const ROWS = 8;
/** Every second row hangs half a photo further right, and each one a little further left than the last. */
const FIRST = -13;
const STEP = -9;
/** How far a row drifts until the wall is gone. */
const DRIFT = 46.5 * (GONE_AT / 1000);
/** The radius of the bend. On a wide stage it is wider, so that the wall still reaches both sides. */
const BEND = { x: 600, y: 840 };
const NARROW = 390;
/** Photos further out than this share of the stage's width can't be seen. */
const REACH = 0.76;

export function createWall(f, { onLeave }) {
  const { reel } = f.gift;
  const photos = h('div', { class: 'mx-wall-photos', attrs: { 'aria-hidden': 'true' } });
  const letters = Array.from('REMEMBER', (letter) => h('span', { text: letter }));
  // Twice each: out of focus, and sharp.
  const digits = Array.from(String(YEAR), (digit) => h('span', { class: 'mx-wall-digit' }, h('i', { text: digit }), h('b', { text: digit })));
  const words = h('div', { class: 'mx-wall-words', attrs: { role: 'img', 'aria-label': `Remember ${YEAR}` } },
    h('p', { class: 'mx-wall-year' }, digits),
    h('p', { class: 'mx-wall-word' }, letters));
  const el = h('div', { class: 'mx-wall' },
    photos,
    h('i', { class: 'mx-wall-leak' }), h('i', { class: 'mx-wall-leak is-right' }),
    h('i', { class: 'mx-wall-shade' }),
    words);

  let width = 0; // of the stage the photos are hung for
  let rows = []; // { el, way }: a row and the two ends of its way
  let drifts = []; // their animations

  function photo(n) {
    const i = n % reel.length;
    return photoImg(reel[i].url, { attrs: { class: 'mx-wall-photo', decoding: 'async' }, instead: HEART_PRINTS[i % HEART_PRINTS.length].url });
  }

  function hang() {
    const bend = BEND.x * (width / NARROW);
    const reach = width * REACH;
    rows = Array.from({ length: ROWS }, (_, row) => {
      const y = (row - (ROWS - 1) / 2) * PITCH.y;
      const start = FIRST + STEP * row + (row % 2 ? PITCH.x / 2 : 0);
      const drift = row % 2 ? DRIFT : -DRIFT;
      // The photos that come into sight on the way.
      const from = Math.ceil((-reach - Math.max(drift, 0) - start) / PITCH.x);
      const to = Math.floor((reach - Math.min(drift, 0) - start) / PITCH.x);
      // Each row begins somewhere else in the reel: the same photo should not hang next to itself.
      const first = Math.round(row * reel.length * 0.382);
      const line = Array.from({ length: to - from + 1 }, (__, i) => {
        const img = photo(first + i);
        img.style.transform = `rotateY(${(start + (from + i) * PITCH.x) / bend}rad) translateZ(${bend}px) rotateX(${-y / BEND.y}rad)`;
        return img;
      });
      const way = [0, drift / bend].map((turn) => ({ transform: `translate3d(0, ${y}px, ${-bend - (y * y) / (2 * BEND.y)}px) rotateY(${turn}rad)` }));
      return { el: h('div', { class: 'mx-wall-row', style: way[0] }, line), way };
    });
    photos.replaceChildren(...rows.map((row) => row.el));
  }

  /** at: how long they have been drifting already. */
  function drift(at) {
    if (f.reduced) return;
    drifts = rows.map((row) => row.el.animate(row.way, { duration: GONE_AT, fill: 'both' }));
    for (const animation of drifts) animation.currentTime = at;
  }

  return {
    el,
    start() {
      el.classList.add('is-on');
      drift(0);
      letters.forEach((letter, i) => f.after(LETTERS.at + i * LETTERS.each, () => letter.classList.add('is-on')));
      digits.forEach((digit, i) => f.after(DIGITS.at + i * DIGITS.each, () => digit.classList.add('is-on')));
      f.after(SLIDE_AT, () => el.classList.add('is-up'));
      f.after(LEAVE_AT, () => { el.classList.add('is-over'); onLeave(); });
      f.after(GONE_AT, () => el.remove());
    },
    resize({ W }) {
      if (W === width) return;
      width = W;
      const at = drifts.length ? drifts[0].currentTime : null;
      hang();
      if (at !== null) drift(at);
    },
  };
}
