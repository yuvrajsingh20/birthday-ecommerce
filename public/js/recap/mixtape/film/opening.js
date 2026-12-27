/**
 * The opening: three lines appear over a swaying tape. The tape begins to play, the camera goes into its
 * window, and behind it is the wall of photos (wall.js), which becomes the heart (heart.js).
 *
 * In the preview the tape starts by itself. For the recipient it sways until it is tapped, which it can be
 * from the first moment; from then on both see the same.
 */
import { h } from '../../../core/dom.js';
import { YEAR } from '../copy.js';
import { createTape, WINDOW } from './tape.js';
import { createWall } from './wall.js';
import { createHeart } from './heart.js';

const LINES = [
  { at: 910, text: `Before ${YEAR} ends…` },
  { at: 1870, text: 'I want to look back for a moment.' },
  { at: 2830, text: 'At the year we had.' },
];
/** When the recipient is asked to tap the tape, and when it starts by itself in the preview. */
const INVITE_AT = 3600;
const PLAY_AT = 4110;

/* The timeline from there on, in ms. */
const STRAIGHT = { takes: 900, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' };
const PUSH = { at: 1090, takes: 1700, scale: 16, easing: 'cubic-bezier(0.55, 0, 0.75, 0.3)' };
const FADE = { at: 2420, takes: 450 }; // the tape is so close by then that only the window is left of it
const WALL_AT = 2890;

const EDGES = ['left', 'right', 'top', 'bottom'];

export default {
  id: 'opening',
  create(f) {
    const heart = createHeart(f, { onDone: () => f.opened() });
    const wall = createWall(f, { onLeave: () => heart.start() });
    const tape = createTape({ side: 'A', label: `Our ${YEAR}`, pictures: f.gift.reel });

    const lines = LINES.map(({ text }) => h('p', { class: 'mx-opening-line', text }));
    const key = h('button', { class: 'mx-opening-key', type: 'button', attrs: { 'aria-label': 'Play your mixtape' }, on: { click: tap } });
    const turn = h('div', { class: 'mx-opening-turn' },
      h('i', { class: 'mx-opening-glow' }),
      EDGES.map((side) => h('i', { class: ['mx-opening-edge', `is-${side}`] })),
      h('div', { class: 'mx-opening-front' }, tape.el));
    // The middle of its window: the camera goes in there, and the ring pulses on it.
    const [left, top] = [WINDOW.x + WINDOW.w / 2, WINDOW.y + WINDOW.h / 2].map((part) => `${part * 100}%`);
    const push = h('div', { class: 'mx-opening-push', style: { transformOrigin: `${left} ${top}` }, attrs: { 'aria-hidden': 'true' } },
      turn,
      f.preview ? null : h('i', { class: 'mx-opening-ring', style: { left, top } }));
    const scene = h('section', { class: 'mx-opening-scene', attrs: { 'aria-label': 'Start' } },
      h('div', { class: 'mx-opening-lines' }, lines),
      key,
      push,
      f.preview ? null : h('p', { class: 'mx-sub mx-opening-hint', text: 'Tap the tape to play' }));

    let played = false;
    let waiting = []; // timers that playing makes needless

    function tap() {
      if (played) return;
      if (!f.preview) {
        f.music();
        f.sfx('tap');
      }
      f.after(0, play); // not at once: a paused preview stays paused
    }

    function play() {
      if (played) return;
      played = true;
      for (const stop of waiting) stop();
      // The button goes, the keyboard stays in the film.
      if (document.activeElement === key) key.closest('.mx-scroll').focus({ preventScroll: true });
      key.disabled = true;
      scene.classList.add('is-played');
      tape.fast(true);
      if (!f.reduced) {
        const { transform } = getComputedStyle(turn);
        turn.classList.add('is-straight');
        turn.animate([{ transform }, { transform: 'none' }], { duration: STRAIGHT.takes, easing: STRAIGHT.easing });
      }
      f.after(PUSH.at, goIn);
      f.after(FADE.at, () => push.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE.takes, easing: 'ease-in-out', fill: 'forwards' }));
      f.after(WALL_AT, () => { scene.remove(); wall.start(); });
    }

    function goIn() {
      f.sky('rose');
      if (f.reduced) return;
      if (!f.preview) f.sfx('whoosh');
      push.classList.add('is-near');
      push.animate([{ transform: 'none' }, { transform: `scale(${PUSH.scale})` }], { duration: PUSH.takes, easing: PUSH.easing, fill: 'forwards' });
    }

    return {
      el: h('div', { class: 'mx-opening' }, wall.el, scene, heart.el),
      start() {
        waiting = LINES.map(({ at }, i) => f.after(at, () => lines[i].classList.add('is-on')));
        waiting.push(f.preview ? f.after(PLAY_AT, play) : f.after(INVITE_AT, () => scene.classList.add('is-inviting')));
      },
      skip() {
        for (const stop of waiting) stop();
        scene.remove();
        wall.el.remove();
        f.sky('rose');
        heart.skip();
        f.opened();
      },
      resize: (size) => wall.resize(size),
      destroy: () => heart.destroy(),
    };
  },
};
