/**
 * Scene "xgreet": the approved maroon Merry Christmas greeting, re-composed for any screen.
 *
 * Every decoration is the approved 3D artwork itself (public/img/christmas/greeting-reference.png),
 * cut into layers with real alpha and kept in public/img/christmas/film/greet/:
 *   corner-tl / corner-tr   evergreen branches, warm lights, red berries, gold baubles and snowflakes
 *   title-en                the ivory 3D "Merry Christmas" lettering with the Santa hat and its shadow
 *   hat                     the Santa hat alone (set on the Hindi lettering)
 *   divider                 two champagne-gold curves and the small gold tree
 *   grove-l / grove-r       the small lit trees with the dark pines behind them
 *   hills / hills-portrait  the snow hills (the portrait band joins the left and right halves of
 *                           the original at two matching crests, so trees and pines keep their places)
 * Only the sky (burgundy gradient, glow, vignette), the light twinkles and a little snow are CSS.
 *
 * The greeting fades and gently scales in, holds about three seconds, then the gold "Keep going"
 * button continues to the cake. Hindi shows "क्रिसमस मुबारक हो" as dimensional ivory lettering in
 * Mukta with the same hat; switching language swaps the lettering at once.
 */
import { h, animate, prefersReducedMotion } from '../../core/dom.js';
import { register } from '../../core/i18n.js';

register({
  en: {
    'xgreet.line1': 'Merry',
    'xgreet.line2': 'Christmas',
    'xgreet.aria': 'Merry Christmas',
    'xgreet.next': 'Keep going ✨',
  },
  hi: {
    'xgreet.line1': 'क्रिसमस',
    'xgreet.line2': 'मुबारक हो',
    'xgreet.aria': 'क्रिसमस मुबारक हो',
    'xgreet.next': 'आगे चलिए ✨',
  },
});

const DIR = '/img/christmas/film/greet/';
/** Layer files and their pixel sizes (width/height attributes keep the layout stable while loading). */
const ART = {
  cornerL: { src: 'corner-tl.webp', w: 758, h: 602 },
  cornerR: { src: 'corner-tr.webp', w: 718, h: 598 },
  title: { src: 'title-en.webp', w: 1244, h: 552 },
  hat: { src: 'hat.webp', w: 312, h: 245 },
  divider: { src: 'divider.webp', w: 934, h: 124 },
  groveL: { src: 'grove-l.webp', w: 598, h: 515 },
  groveR: { src: 'grove-r.webp', w: 568, h: 488 },
  hills: { src: 'hills.webp', w: 2560, h: 230 },
  hillsTall: { src: 'hills-portrait.webp', w: 1248, h: 230 },
};
/** Narrow screens use the portrait hills band (keep in sync with xgreet.css). */
const PORTRAIT = '(max-aspect-ratio: 3/4)';

/** Light bulbs in each layer (percent of the layer box) that get a soft warm twinkle. */
const TWINKLES = {
  cornerL: [[9.2, 36.9], [23.8, 22.8]],
  cornerR: [[47.4, 22.6], [81.9, 16.7], [76.3, 49.8]],
  groveL: [[28.2, 41.7], [43.5, 66.5], [9.2, 71.2], [25, 74], [52.4, 90.8]],
  groveR: [[64.2, 37.7], [58.1, 51.6], [81.7, 44.1], [79.2, 73], [49.8, 83.4]],
};

const SNOWFLAKES = 14;
const DECODE_WAIT = 1500;

const url = (name) => DIR + ART[name].src;
const hillsName = () => (typeof matchMedia === 'function' && matchMedia(PORTRAIT).matches ? 'hillsTall' : 'hills');

/** Images warmed by preload(), kept referenced so the browser keeps them decoded. */
const warmed = new Map();

function decodeImage(img) {
  if (img.complete && img.naturalWidth > 0) return img.decode ? img.decode().catch(() => {}) : Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      img.removeEventListener('load', done);
      img.removeEventListener('error', done);
      resolve();
    };
    img.addEventListener('load', done);
    img.addEventListener('error', done);
  }).then(() => (img.decode && img.naturalWidth > 0 ? img.decode().catch(() => {}) : undefined));
}

function warm(names) {
  for (const name of names) {
    if (warmed.has(name)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = 'low'; // the scene on screen keeps first call on the network
    img.src = url(name);
    warmed.set(name, img);
    if (img.decode) img.decode().catch(() => {});
  }
}

/** Resolve when every promise settles or after `ms`, whichever is first; the timer dies with the scene. */
function settleWithin(promises, ms, ctx) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    ctx.cleanup(() => clearTimeout(timer));
    Promise.all(promises).then(() => { clearTimeout(timer); resolve(); });
  });
}

function art(name, cls) {
  const a = ART[name];
  return h('img', {
    class: cls,
    attrs: { src: url(name), alt: '', 'aria-hidden': 'true', draggable: 'false', decoding: 'async', width: String(a.w), height: String(a.h) },
  });
}

function twinkles(name) {
  return (TWINKLES[name] || []).map(([x, y], i) => {
    const s = h('span', { class: 'xg-twinkle', attrs: { 'aria-hidden': 'true' } });
    s.style.setProperty('--x', `${x}%`);
    s.style.setProperty('--y', `${y}%`);
    s.style.setProperty('--tw-delay', `${(-((i * 7 + name.length * 3) % 11) * 0.37).toFixed(2)}s`);
    s.style.setProperty('--tw-dur', `${(2.6 + ((i * 5 + name.length) % 7) * 0.35).toFixed(2)}s`);
    return s;
  });
}

export default {
  id: 'xgreet',
  backdrop: 'none',
  chrome: 'dark',

  /** Called while the tree scene plays: let its own plates start first, then warm every layer. */
  preload(gift, ctx) {
    const go = () => warm(['title', 'cornerL', 'cornerR', 'divider', 'groveL', 'groveR', hillsName(), 'hat']);
    if (!ctx || typeof ctx.cleanup !== 'function') { go(); return; }
    const timer = setTimeout(go, 1200);
    ctx.cleanup(() => clearTimeout(timer));
  },

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    stage.classList.toggle('is-reduced', reduced);

    // ---- decorations (all decorative: hidden from assistive technology)
    const cornerL = h('div', { class: 'xg-corner xg-corner--l', attrs: { 'aria-hidden': 'true' } },
      h('div', { class: 'xg-corner__sway' }, art('cornerL', 'xg-corner__img'), twinkles('cornerL')));
    const cornerR = h('div', { class: 'xg-corner xg-corner--r', attrs: { 'aria-hidden': 'true' } },
      h('div', { class: 'xg-corner__sway' }, art('cornerR', 'xg-corner__img'), twinkles('cornerR')));

    const hillsImg = art('hills', 'xg-hills__img');
    const hills = h('picture', { class: 'xg-hills' },
      h('source', { attrs: { media: PORTRAIT, srcset: url('hillsTall'), width: String(ART.hillsTall.w), height: String(ART.hillsTall.h) } }),
      hillsImg);
    const ground = h('div', { class: 'xg-ground', attrs: { 'aria-hidden': 'true' } },
      h('div', { class: 'xg-grove xg-grove--l' }, art('groveL', 'xg-grove__img'), twinkles('groveL')),
      h('div', { class: 'xg-grove xg-grove--r' }, art('groveR', 'xg-grove__img'), twinkles('groveR')),
      hills);

    const snow = h('div', { class: 'xg-snow', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < SNOWFLAKES; i++) {
      const flake = h('span', { class: 'xg-flake' });
      flake.style.setProperty('--x', `${(i * 41 + 7) % 100}%`);
      flake.style.setProperty('--y', `${(i * 23 + 11) % 86}%`);
      flake.style.setProperty('--d', `${(9 + ((i * 13) % 50) / 10).toFixed(1)}s`);
      flake.style.setProperty('--delay', `${(-((i * 29) % 110) / 10).toFixed(1)}s`);
      flake.style.setProperty('--fs', `${(1.6 + (i % 3) * 0.7).toFixed(1)}px`);
      flake.style.setProperty('--drift', `${((i % 5) - 2) * 9}px`);
      snow.append(flake);
    }

    // ---- the greeting: approved 3D lettering (EN) or dimensional Mukta lettering (HI)
    const titleEn = art('title', 'xg-title__en');
    // Each Hindi line: the extruded body, a lit face on top (same words), and on line 1 the hat.
    const words = [0, 1].map(() => ({ body: h('span', { class: 'xg-hi__text' }), face: h('span', { class: 'xg-hi__face' }) }));
    const hat = art('hat', 'xg-hi__hat');
    const hiLine1 = h('span', { class: 'xg-hi__line xg-hi__line--1' }, words[0].body, words[0].face, hat);
    const hiLine2 = h('span', { class: 'xg-hi__line xg-hi__line--2' }, words[1].body, words[1].face);
    const titleHi = h('p', { class: 'xg-hi', attrs: { 'aria-hidden': 'true' } }, hiLine1, hiLine2);
    const title = h('div', { class: 'xg-title' }, titleEn, titleHi);
    const divider = art('divider', 'xg-divider');
    const content = h('div', { class: 'xg-content', attrs: { role: 'img' } }, title, divider);

    stage.append(snow, ground, cornerL, cornerR, content);

    const render = () => {
      const hi = ctx.lang() === 'hi';
      stage.classList.toggle('is-hi', hi);
      // English uses the artwork's lettering; the Hindi spans stay empty (no font fetched for them).
      ['xgreet.line1', 'xgreet.line2'].forEach((key, i) => {
        const text = hi ? ctx.t(key) : '';
        words[i].body.textContent = text;
        words[i].face.textContent = text;
      });
      content.setAttribute('aria-label', ctx.t('xgreet.aria'));
    };
    // Fit the Hindi lines (and the hat's overhang) inside the lettering box, width and height.
    // Layout sizes (offsetWidth/Height) ignore the scale-in transform.
    const fit = () => {
      if (ctx.signal.aborted) return;
      const boxW = title.offsetWidth;
      const boxH = title.offsetHeight;
      if (!boxW || !boxH) return;
      titleHi.style.removeProperty('--hi-size');
      const base = parseFloat(getComputedStyle(titleHi).fontSize) || 0;
      const line1 = Math.max(words[0].body.offsetWidth, hat.offsetLeft + hat.offsetWidth) - Math.min(0, hat.offsetLeft);
      const widest = Math.max(line1, words[1].body.offsetWidth);
      const tall = hiLine1.offsetHeight + hiLine2.offsetHeight + Math.max(0, -hat.offsetTop);
      const ratio = Math.min(1, (boxW * 0.94) / Math.max(1, widest), (boxH * 1.1) / Math.max(1, tall));
      if (base && ratio < 1) titleHi.style.setProperty('--hi-size', `${Math.floor(base * ratio)}px`);
    };
    render();
    fit();
    ctx.onLang(() => { render(); fit(); });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => fit());
      ro.observe(title);
      ctx.cleanup(() => ro.disconnect());
    } else {
      ctx.listen(window, 'resize', fit);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit).catch(() => {});
    // Mukta's Devanagari face may arrive only after a switch to Hindi: fit again once it lands.
    if (document.fonts && typeof document.fonts.addEventListener === 'function') ctx.listen(document.fonts, 'loadingdone', fit);

    // ---- reveal once the artwork is decoded (never an empty box), at most DECODE_WAIT later
    const imgs = [...stage.querySelectorAll('img')];
    await settleWithin(imgs.map(decodeImage), DECODE_WAIT, ctx);
    if (ctx.signal.aborted) return;

    stage.classList.add('is-in');
    if (!reduced) {
      const ease = 'cubic-bezier(0.22, 1, 0.36, 1)';
      animate(ground, [{ opacity: 0, transform: 'translate3d(-50%, 18px, 0)' }, { opacity: 1, transform: 'translate3d(-50%, 0, 0)' }], { duration: 1200, easing: ease, fill: 'both' });
      // Sideways only: the clusters hang just below the top controls and never pass under them.
      animate(cornerL, [{ opacity: 0, transform: 'translate3d(-18px, 0, 0)' }, { opacity: 1, transform: 'none' }], { duration: 1200, delay: 120, easing: ease, fill: 'both' });
      animate(cornerR, [{ opacity: 0, transform: 'translate3d(18px, 0, 0)' }, { opacity: 1, transform: 'none' }], { duration: 1200, delay: 200, easing: ease, fill: 'both' });
      animate(content, [
        { opacity: 0, transform: 'translate3d(-50%, -50%, 0) translateY(14px) scale(0.94)' },
        { opacity: 1, transform: 'translate3d(-50%, -50%, 0)' },
      ], { duration: 1000, delay: 260, easing: ease, fill: 'both' });
    }

    await ctx.sleep(reduced ? 1200 : 3000);
    await ctx.continueButton({ label: () => ctx.t('xgreet.next') });
  },
};
