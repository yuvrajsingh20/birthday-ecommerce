/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence.
 *
 *   1. A dark evergreen stands in the snow under a purple night sky, with the golden star on its tip.
 *   2. The star detaches and rises toward the upper right, trailing gold.
 *   3. The tree lights section by section, from the top to the bottom.
 *   4. The fully lit tree glows, then the film continues to the Merry Christmas greeting.
 *
 * The twelve frames are crops of the approved storyboard.
 * The sequence starts by itself. A tap on the star starts it at once.
 * On the /christmas landing hero, the finished tree stays on screen. The already-lit hero
 * (gift.lit) shows the finished tree immediately.
 * Reduced motion: the frames change without long crossfades.
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/xtree.js';

register(strings);

export const TREES = {
  classic: { shades: ['#0c3d36', '#125248', '#176557', '#1c7665', '#268a74'], trunk: ['#6b4634', '#3d241c'] },
  snow: { shades: ['#52778a', '#6d93a5', '#8aafc0', '#abc8d5', '#d5e6ee'], trunk: ['#8a6a5c', '#54392f'] },
  rose: { shades: ['#6d2348', '#8a315c', '#a6406f', '#c25584', '#dc739d'], trunk: ['#7a4b5a', '#4a2638'] },
};
export const LIGHTS = {
  warm: ['#ffb347', '#ffc869', '#ff9f3f'],
  multi: ['#ff5d6c', '#ffc94f', '#4fd08a', '#59b7ff', '#ff8fd0'],
  berry: ['#ff5565', '#ffd37a', '#ff5565', '#fff0cf'],
};

const FRAME_COUNT = 12;
// Full-screen frames, prepared ahead of time from the storyboard crops so playback
// does not spend time extending the artwork while the animation is running.
const frameSrc = (i, look = 'classic') => `/img/christmas/tree/wide/${look}/frame-${String(i + 1).padStart(2, '0')}.jpg`;

/** When each frame appears, in milliseconds after the sequence starts. */
const TIMELINE = [
  [0, 0],
  [1, 700],
  [2, 1400],
  [3, 2100],
  [4, 2900],
  [5, 3500],
  [6, 4100],
  [7, 4700],
  [8, 5300],
  [9, 5900],
  [10, 6500],
  [11, 7200],
];

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, reject);
  });
}

function decodeFrame(img) {
  if (img.decode) return img.decode().catch(() => {});
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const look = TREES[gift?.tree] ? gift.tree : 'classic';
    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      img.src = frameSrc(i, look);
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = TREES[ctx.gift.tree] ? ctx.gift.tree : 'classic';
    const bare = () => stage.closest('.film')?.dataset.bare === '1';

    const makeLayer = (className, i) => h('img', {
      class: [className, i === 0 && 'is-on'],
      attrs: {
        'aria-hidden': 'true',
        src: frameSrc(i, look),
        alt: '',
        draggable: 'false',
        decoding: 'async',
        width: '2400',
        height: '1240',
      },
    });
    const frames = Array.from({ length: FRAME_COUNT }, (_, i) => makeLayer('xt-frame', i));
    const art = h('div', { class: 'xt-art' }, ...frames);
    const picture = h('div', {
      class: ['xt-picture', `is-${look}`],
      attrs: { role: 'img', 'aria-label': ctx.t('xtree.art') },
    }, art);
    const framesReady = Promise.all(frames.map((frame) => decodeFrame(frame)));
    const star = h('button', {
      class: 'xt-star xt-star--hit',
      type: 'button',
      attrs: { 'aria-label': ctx.t('xtree.starAria') },
    });
    stage.classList.add('xt-rise', 'xt-frames');
    stage.append(picture, star);
    ctx.onLang(() => {
      picture.setAttribute('aria-label', ctx.t('xtree.art'));
      star.setAttribute('aria-label', ctx.t('xtree.starAria'));
    });

    const show = (index) => {
      // Keep earlier frames underneath while the next one fades in on top.
      // Fading the outgoing frame out at the same time lets the background show
      // through and makes the change flicker.
      frames.forEach((frame, i) => frame.classList.toggle('is-on', i === index || i === index - 1));
      stage.dataset.frame = String(index + 1);
      if (index > 0) star.disabled = true;
    };

    if (ctx.gift.lit) {
      show(FRAME_COUNT - 1);
      star.disabled = true;
      stage.classList.add('is-lit');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

    let startResolve;
    const started = new Promise((r) => { startResolve = r; });
    let begun = false;
    const begin = () => {
      if (begun) return;
      begun = true;
      try { ctx.audio.unlock(); } catch { /* sound can stay locked until a gesture */ }
      startResolve();
    };
    ctx.listen(star, 'click', begin);
    const autoTimer = setTimeout(begin, reduced ? 300 : 1100);
    ctx.cleanup(() => clearTimeout(autoTimer));

    await untilAbort(Promise.all([started, framesReady]), signal);
    star.disabled = true;
    stage.classList.add('is-rising');

    if (!reduced) {
      try { ctx.audio.sfx('whoosh', { duration: 1.2 }); } catch { /* optional */ }
    }

    const timers = [];
    ctx.cleanup(() => timers.forEach(clearTimeout));
    const scale = reduced ? 0.45 : 1;
    for (const [index, at] of TIMELINE) {
      if (index === 0) continue;
      timers.push(setTimeout(() => {
        show(index);
        if (index === 4) {
          stage.classList.add('is-lighting');
          try {
            if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
          } catch { /* music is optional */ }
        }
      }, at * scale));
    }

    await ctx.sleep(TIMELINE[TIMELINE.length - 1][1] * scale + 250);
    show(FRAME_COUNT - 1);
    stage.classList.add('is-lit');
    try { ctx.audio.sfx('light'); } catch { /* optional */ }
    await ctx.sleep(reduced ? 500 : 1400);

    if (bare()) {
      // The landing-page hero keeps the finished tree. Continue opens the rest of the film.
      await ctx.continueButton({ label: () => ctx.t('xtree.next') });
    }
  },
};
