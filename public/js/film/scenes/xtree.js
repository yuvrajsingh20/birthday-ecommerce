/**
 * Scene "xtree": the Christmas opening. One continuous shot that stands in for archery + tree in
 * the birthday film (reasons arrive later, with Santa at the cake).
 *
 *   1. A dark tree made of little hearts stands in the snow. Its star waits below in a candy-cane
 *      sling: pull it back, let go, and it flies to the top (same gesture as the birthday bow).
 *   2. The star lands, a letterboxed "Merry Christmas" title card blooms (same layout as the
 *      birthday archery card), then the whole tree lights up.
 *
 * Input: drag the star, tap it, or Enter / Space. Nobody gets stuck: it launches by itself after a
 * while. Reduced motion: no flight, no twinkle, the same story told with fades.
 *
 * Rendering: the tree is drawn once into two bitmaps (unlit, lit) that cross-fade, the lights are
 * small additive sprites, and the star and cards are DOM. User text only ever goes in through
 * textContent.
 */
import { h, fromHTML, clamp, lerp, easeOutCubic, easeInOutCubic, animate, vibrate, prefersReducedMotion, charLength, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/xtree.js';

register(strings);

const TAU = Math.PI * 2;

/* ------------------------------------------------------------------ looks the sender can pick */
export const TREES = {
  classic: { shades: ['#0d4a35', '#125f40', '#1a7a4f', '#279463', '#41b27b'], dust: '#eafaf0', ink: '#03150f', trunk: ['#7a4b3a', '#4a2a24'] },
  snow: { shades: ['#6f95ad', '#8fb2c5', '#b0cddb', '#d0e4ec', '#eff8fb'], dust: '#ffffff', ink: '#122436', trunk: ['#8a6a5c', '#54392f'] },
  rose: { shades: ['#a02c5b', '#c03f73', '#dd5a8d', '#f07fa8', '#ffa9c5'], dust: '#fff0f5', ink: '#300a1e', trunk: ['#7a4b5a', '#4a2638'] },
};
export const LIGHTS = {
  warm: ['#ffb347', '#ffc869', '#ff9f3f'],
  multi: ['#ff5d6c', '#ffc94f', '#4fd08a', '#59b7ff', '#ff8fd0'],
  berry: ['#ff5565', '#ffd37a', '#ff5565', '#fff0cf'],
};
/** The tree never gets smaller than this under the greeting. */
const TREE_MIN = 150;
/** Clear space around the tree in its bitmaps (tree height = 1). */
const PAD = 0.07;

/* ------------------------------------------------------------------ geometry (tree height = 1) */
const TIERS = [
  { a: 0.0, b: 0.31, w: 0.15 },
  { a: 0.17, b: 0.54, w: 0.24 },
  { a: 0.37, b: 0.78, w: 0.325 },
  { a: 0.58, b: 1.0, w: 0.405 },
];
const HALF_W = 0.405;
const ARC = 0.034;                 // the skirts curve like the rim of a cone seen from a little above
const ROW = 0.047;
const COL = 0.056;
const HEART = 0.083;

/** Strings of lights, top to bottom: height of the middle, half width, tilt. */
const STRINGS = [
  { y: 0.165, w: 0.088, tilt: 0.014 },
  { y: 0.31, w: 0.152, tilt: -0.02 },
  { y: 0.45, w: 0.2, tilt: 0.024 },
  { y: 0.605, w: 0.262, tilt: -0.028 },
  { y: 0.755, w: 0.315, tilt: 0.03 },
  { y: 0.925, w: 0.384, tilt: -0.03 },
];
const tierHalf = (t, v) => t.w * (0.1 + 0.9 * Math.pow(clamp(v, 0, 1), 0.92));
const stringAt = (s, u) => ({ x: s.w * u, y: s.y + s.tilt * u + 0.04 * (1 - u * u) * (0.6 + s.w) });

/* ------------------------------------------------------------------ small helpers */
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
const rgba = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;

/** Small deterministic PRNG, so the tree is the same on every device and replay. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function canvasOf(w, hh) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(hh));
  return cv;
}

/** The film's heart outline, centred on (x, y), `w` wide. */
function heartPath(c, x, y, w) {
  const s = w / 2;
  const t = y - 0.05 * s;
  c.beginPath();
  c.moveTo(x, t - 0.4 * s);
  c.bezierCurveTo(x + 0.16 * s, t - 0.86 * s, x + 0.82 * s, t - 0.94 * s, x + 0.98 * s, t - 0.42 * s);
  c.bezierCurveTo(x + 1.1 * s, t + 0.02 * s, x + 0.56 * s, t + 0.46 * s, x, t + 0.95 * s);
  c.bezierCurveTo(x - 0.56 * s, t + 0.46 * s, x - 1.1 * s, t + 0.02 * s, x - 0.98 * s, t - 0.42 * s);
  c.bezierCurveTo(x - 0.82 * s, t - 0.94 * s, x - 0.16 * s, t - 0.86 * s, x, t - 0.4 * s);
  c.closePath();
}

const BODY = 0.72;
function heartSprite(base, ink, px) {
  const cv = canvasOf(px, px);
  const c = cv.getContext('2d');
  const w = px * BODY;
  const m = px / 2;
  const light = mix(base, '#ffffff', 0.5);
  const deep = mix(base, ink, 0.42);
  c.save();
  c.shadowColor = rgba(ink, 0.55);
  c.shadowBlur = px * 0.08;
  c.shadowOffsetY = px * 0.045;
  heartPath(c, m, m, w);
  c.fillStyle = deep;
  c.fill();
  c.restore();
  const g = c.createRadialGradient(m - w * 0.2, m - w * 0.22, w * 0.03, m, m + w * 0.04, w * 0.72);
  g.addColorStop(0, light);
  g.addColorStop(0.42, base);
  g.addColorStop(1, deep);
  heartPath(c, m, m, w);
  c.fillStyle = g;
  c.fill();
  c.save();
  heartPath(c, m, m, w);
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath();
  c.ellipse(m - w * 0.24, m - w * 0.21, w * 0.11, w * 0.055, -0.7, 0, TAU);
  c.fill();
  c.restore();
  return cv;
}

function glowSprite(hex, px) {
  const cv = canvasOf(px, px);
  const c = cv.getContext('2d');
  const r = px / 2;
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, rgba(mix(hex, '#ffffff', 0.72), 1));
  g.addColorStop(0.09, rgba(mix(hex, '#ffffff', 0.4), 0.98));
  g.addColorStop(0.17, rgba(hex, 0.8));
  g.addColorStop(0.38, rgba(hex, 0.3));
  g.addColorStop(0.7, rgba(hex, 0.07));
  g.addColorStop(1, rgba(hex, 0));
  c.fillStyle = g;
  c.fillRect(0, 0, px, px);
  return cv;
}

/* ------------------------------------------------------------------ the tree, as data (built once) */
let MODEL = null;
function model() {
  if (MODEL) return MODEL;
  const rnd = seeded(0x2512c0de);
  const hearts = [];
  for (let ti = TIERS.length - 1; ti >= 0; ti--) {       // lower skirts first: upper ones lie over them
    const t = TIERS[ti];
    const rows = Math.round((t.b - t.a) / ROW);
    for (let r = rows; r >= 0; r--) {                    // and inside a skirt, from the hem upwards
      const v = r / rows;
      const hw = tierHalf(t, v);
      const n = Math.max(1, Math.round((hw * 2) / COL));
      const order = Array.from({ length: n + 1 }, (_, i) => i).sort((p, q) => Math.abs(q - n / 2) - Math.abs(p - n / 2));
      for (const i of order) {
        const u = n ? (i / n) * 2 - 1 : 0;
        const shift = r % 2 ? (u > -1 && u < 1 ? COL * 0.5 : 0) : 0;
        const x = clamp(u * hw + shift, -hw, hw) + (rnd() - 0.5) * 0.013;
        const e = hw ? x / hw : 0;
        const hem = r === rows;
        const y = t.a + (t.b - t.a) * v - ARC * e * e * (0.4 + v) + (rnd() - 0.5) * 0.012 + (hem ? 0.004 : 0);
        // lit from above and the front: the hem and the middle catch light, the top of each skirt
        // sits in the shadow of the one above, and the flanks fall away
        const lit = 0.14 + 0.72 * Math.pow(v, 1.25) - 0.3 * Math.abs(e) * (1 - v * 0.6) + (rnd() - 0.5) * 0.3 + (ti === 0 ? 0.1 : 0);
        hearts.push({
          x, y,
          s: HEART * (hem ? 1.04 : 0.95) * (0.86 + rnd() * 0.28) * (ti === 0 ? 0.84 : 1),
          rot: clamp(e, -1, 1) * -0.5 + (rnd() - 0.5) * 0.36,
          k: clamp(Math.round(lit * 4.2), 0, 4),
          dust: Math.abs(e) < 0.86 && rnd() < (hem ? 0.16 : 0.035),
        });
      }
    }
  }
  const bulbs = [];
  STRINGS.forEach((s, si) => {
    const n = Math.max(4, Math.round((s.w * 2) / 0.057));
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * 2 - 1;
      const p = stringAt(s, u);
      bulbs.push({ si, i, n, u, x: p.x, y: p.y + 0.006, ph: rnd() * TAU, sp: 1.1 + rnd() * 1.7, on: 0, at: Infinity });
    }
  });
  MODEL = { hearts, bulbs };
  return MODEL;
}

/* ------------------------------------------------------------------ art (trusted markup, no user data) */
const STAR_D = 'M50 4.5c2.6 0 4.6 1.7 5.8 4.3l10 21.3 23.2 3.2c6.2.9 8.2 6.9 3.8 11.2L76 60.900l4.100 23.200c1 6.100-4.300 9.900-9.800 7L50 80.200 29.700 91.100c-5.500 2.900-10.800-.9-9.800-7L24 60.900 7.200 44.500C2.800 40.200 4.800 34.200 11 33.300l23.200-3.200 10-21.300c1.200-2.600 3.200-4.300 5.800-4.300z';

function starArt(id) {
  return fromHTML(`<svg class="xt-star__art" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-s" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fffbe2"/><stop offset="0.4" stop-color="#ffd968"/><stop offset="1" stop-color="#f09a25"/>
      </linearGradient>
      <clipPath id="${id}-c"><path d="${STAR_D}"/></clipPath>
    </defs>
    <path d="${STAR_D}" fill="url(#${id}-s)"/>
    <g clip-path="url(#${id}-c)">
      <path d="M50 4.500V52L89 33z" fill="#fff" opacity="0.3"/><path d="M50 52l26 9 4 34z" fill="#d97a12" opacity="0.22"/>
      <path d="M50 52L24 61l-4 34 30-15z" fill="#d97a12" opacity="0.28"/><path d="M50 52L11 33l13 28z" fill="#fff" opacity="0.16"/>
    </g>
    <path d="${STAR_D}" fill="none" stroke="#fff6cf" stroke-opacity="0.8" stroke-width="1.6"/>
  </svg>`);
}

/** A candy cane planted in the snow, hook towards the middle. */
function caneArt(id, flip) {
  const d = 'M12 104V30c0-12 7-20 16.500-20S45 17 45 27v4';
  return fromHTML(`<svg class="xt-cane${flip ? ' is-right' : ''}" viewBox="0 0 58 104" aria-hidden="true" focusable="false">
    <defs><mask id="${id}"><path d="${d}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"/></mask></defs>
    <path d="${d}" fill="none" stroke="#fff8f4" stroke-width="13" stroke-linecap="round"/>
    <g mask="url(#${id})" stroke="#e23b54" stroke-width="7.500"><path d="M-8 104L34 78M-8 82L34 56M-8 60L34 34M-6 40L30 14M10 22L30-4M26 26L46-2M34 40L64 16"/></g>
    <path d="M8.600 102V30c0-9.500 4.500-16 11-18.600" fill="none" stroke="#fff" stroke-opacity="0.75" stroke-width="2.200" stroke-linecap="round"/>
  </svg>`);
}

/** Gold underline with a snowflake knot in the middle (same beat as the birthday heart swash). */
function snowSwashMarkup(id) {
  return `<svg class="xt-swash" viewBox="0 0 442 70" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-sw" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffe7a6"/><stop offset="0.5" stop-color="#ffcb52"/><stop offset="1" stop-color="#f4a63a"/>
    </linearGradient>
  </defs>
  <path class="xt-swash-path" d="M14 46C72 40 150 44 200 50M242 50C284 45 366 40 428 36" pathLength="1" fill="none" stroke="url(#${id}-sw)" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
  <g class="xt-swash-flake" transform="translate(221 38)" fill="none" stroke="url(#${id}-sw)" stroke-width="3.2" stroke-linecap="round">
    <path d="M0-14V14M-12.1-7L12.1 7M-12.1 7L12.1-7"/>
    <path d="M0-7.5l2.4 2.4M0-7.5l-2.4 2.4M0 7.5l2.4-2.4M0 7.5l-2.4-2.4M-6.5-3.8l3.2.2M-6.5 3.8l3.2-.2M6.5-3.8l-3.2.2M6.5 3.8l-3.2-.2"/>
  </g>
</svg>`;
}

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

const T = {
  idleHint: 4200, auto: 4800, flight: 780, settle: 420,
  card: 380, wish: 720, merry: 900, stagger: 220, swash: 1280, sub: 1680, hold: 2400, bloom: 2800, bloomDur: 720,
};
const PULL = { max: 96, fire: 0.32 };

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'xtree',
  backdrop: 'night',
  chrome: 'dark',

  preload() {
    const build = () => model();
    if (typeof requestIdleCallback === 'function') requestIdleCallback(build, { timeout: 2000 });
    else setTimeout(build, 800);
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const m = model();
    for (const b of m.bulbs) { b.on = 0; b.at = Infinity; }
    const reduced = prefersReducedMotion();
    const uid = `xt${Math.random().toString(36).slice(2, 8)}`;
    const look = TREES[ctx.gift.tree] || TREES.classic;
    const lightSet = LIGHTS[ctx.gift.lights] || LIGHTS.warm;

    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    const cancel = (id) => { clearTimeout(id); timers.delete(id); };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---------------------------------------------------------------- DOM */
    const halo = h('div', { class: 'xt-halo', attrs: { 'aria-hidden': 'true' } });
    const pines = fromHTML(`<svg class="xt-pines" viewBox="0 0 800 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">${[[24, 62], [72, 88], [116, 54], [168, 74], [612, 80], [664, 58], [706, 94], [762, 66], [246, 44], [556, 46]].map(([x, s]) => `<path d="M${x} ${120 - s}l${s * 0.2} ${s * 0.34}h-${s * 0.1}l${s * 0.17} ${s * 0.32}h-${s * 0.1}l${s * 0.16} ${s * 0.34}h-${s * 0.66}l${s * 0.16} -${s * 0.34}h-${s * 0.1}l${s * 0.17} -${s * 0.32}h-${s * 0.1}z"/>`).join('')}</svg>`);
    const hills = fromHTML(`<svg class="xt-hills" viewBox="0 0 800 400" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="${uid}-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f76a8"/><stop offset="1" stop-color="#5a4174"/></linearGradient>
        <linearGradient id="${uid}-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9def2"/><stop offset="0.3" stop-color="#bda7d0"/><stop offset="1" stop-color="#6d5189"/></linearGradient>
      </defs>
      <path d="M0 34C120 2 250 4 390 26S660 44 800 12V400H0z" fill="url(#${uid}-h1)"/>
      <path d="M0 62C150 34 300 30 420 40S680 66 800 44V400H0z" fill="url(#${uid}-h2)"/>
    </svg>`);
    const pool = h('div', { class: 'xt-pool', attrs: { 'aria-hidden': 'true' } });
    const canvas = h('canvas', { class: 'xt-canvas', attrs: { role: 'img' } });
    const rays = h('div', { class: 'xt-rays', attrs: { 'aria-hidden': 'true' } });

    const band = fromHTML('<svg class="xt-band" aria-hidden="true" focusable="false"><path class="xt-band__aim"/><path class="xt-band__back"/></svg>');
    const aimPath = band.querySelector('.xt-band__aim');
    const bandPath = band.querySelector('.xt-band__back');
    const caneL = caneArt(`${uid}-cl`, false);
    const caneR = caneArt(`${uid}-cr`, true);
    const sling = h('div', { class: 'xt-sling', attrs: { 'aria-hidden': 'true' } }, caneL, caneR);
    const star = h('button', { class: 'xt-star', type: 'button' }, h('span', { class: 'xt-star__glow' }), h('span', { class: 'xt-star__spin' }, starArt(uid)));

    const eyebrow = h('p', { class: 'xt-eyebrow' });
    const wait = h('h2', { class: 'xt-wait' });
    const intro = h('div', { class: 'xt-intro' }, eyebrow, wait);
    const hint = h('p', { class: 'xt-hint' });

    const cardEyebrow = h('p', { class: 'xt-card__eyebrow' });
    const greet = h('span', { class: 'xt-card__greet' });
    const nameEl = h('span', { class: 'xt-card__name' });
    const cardTitle = h('h2', { class: 'xt-card__title' }, greet, nameEl);
    const cardSub = h('p', { class: 'xt-card__sub' });
    const card = h('div', { class: 'xt-card' }, cardEyebrow, cardTitle, cardSub);
    const panel = h('div', { class: 'xt-panel', attrs: { 'aria-live': 'polite' } }, card);

    const wish = h('p', { class: 'xt-title__wish' });
    const word1 = h('span', { class: 'xt-title__word' });
    const word2 = h('span', { class: 'xt-title__word' });
    const titleEl = h('h2', { class: 'xt-title__title' },
      h('span', { class: 'xt-title__line' }, word1),
      h('span', { class: 'xt-title__line' }, word2));
    const swash = fromHTML(snowSwashMarkup(`${uid}w`));
    const swashPath = swash.querySelector('.xt-swash-path');
    const swashFlake = swash.querySelector('.xt-swash-flake');
    const titleSub = h('p', { class: 'xt-title__sub' });
    const titleBg = h('div', { class: 'xt-title__bg', attrs: { 'aria-hidden': 'true' } },
      h('div', { class: 'xt-title__grid' }),
      h('div', { class: 'xt-title__blob is-a' }),
      h('div', { class: 'xt-title__blob is-b' }));
    const titleContent = h('div', { class: 'xt-title__content' }, wish, titleEl, swash, titleSub);
    const titleCard = h('div', { class: 'xt-title' }, titleBg, titleContent);
    const titleBarTop = h('div', { class: 'xt-title__bar is-top', attrs: { 'aria-hidden': 'true' } });
    const titleBarBottom = h('div', { class: 'xt-title__bar is-bottom', attrs: { 'aria-hidden': 'true' } });
    const titleBloom = h('div', { class: 'xt-title__bloom', attrs: { 'aria-hidden': 'true' } });

    stage.append(halo, pines, hills, pool, rays, canvas, sling, band, star, intro, hint, panel, titleCard, titleBarTop, titleBarBottom, titleBloom);

    /* ---------------------------------------------------------------- text */
    const name = ctx.names.toFirst;
    const len = charLength(name);
    cardTitle.dataset.len = !name ? 'm' : len <= 9 ? 's' : len <= 16 ? 'm' : 'l';
    let hintKey = 'xtree.hint';
    const render = () => {
      eyebrow.textContent = t('xtree.eyebrow');
      wait.textContent = t('xtree.wait');
      hint.textContent = t(hintKey);
      star.setAttribute('aria-label', t('xtree.starAria'));
      cardEyebrow.textContent = t('xtree.cardEyebrow');
      if (name) {
        const tpl = String(t('xtree.title'));
        const at = tpl.indexOf('{name}');
        greet.textContent = at >= 0 ? tpl.slice(0, at) : tpl;
        nameEl.textContent = name + (at >= 0 ? tpl.slice(at + 6) : '');
      } else {
        greet.textContent = '';
        nameEl.textContent = t('xtree.titleNoName');
      }
      cardSub.textContent = t('xtree.litSub', { from: ctx.names.fromFirst });
      wish.textContent = t('xtree.wish');
      word1.textContent = t('xtree.merry');
      word2.textContent = t('xtree.christmas');
      titleSub.textContent = t('xtree.sub');
      canvas.setAttribute('aria-label', t('xtree.art'));
    };
    render();

    /* ---------------------------------------------------------------- layout */
    const c = canvas.getContext('2d');
    const g = { W: 0, H: 0, dpr: 1, k: 1, ox: 0, oy: 0, side: false, rest: { x: 0, y: 0 }, top: { x: 0, y: 0 }, postL: { x: 0, y: 0 }, postR: { x: 0, y: 0 } };
    let baked = null;
    let sprites = null;
    let spriteKey = '';
    let withButton = false;         // the continue button is on screen, or about to be

    function bake() {
      const w = (HALF_W * 2 + PAD * 2) * g.k * g.dpr;
      const hh = (1.15 + PAD) * g.k * g.dpr;
      const s = g.k * g.dpr;
      const px = clamp(Math.ceil((HEART * 1.25 * s) / BODY), 18, 190);
      const key = `${px}`;
      if (spriteKey !== key) {
        spriteKey = key;
        const bulbPx = clamp(Math.round(0.15 * s), 26, 150);
        sprites = {
          hearts: look.shades.map((col) => heartSprite(col, look.ink, px)),
          dust: heartSprite(look.dust, look.ink, px),
          glows: lightSet.map((col) => glowSprite(col, bulbPx)),
        };
      }
      const lit = canvasOf(w, hh);
      const q = lit.getContext('2d');
      const ox = (HALF_W + PAD) * s;
      const oy = PAD * s;
      // trunk
      const tg = q.createLinearGradient(ox - 0.045 * s, 0, ox + 0.045 * s, 0);
      tg.addColorStop(0, look.trunk[0]);
      tg.addColorStop(1, look.trunk[1]);
      q.fillStyle = tg;
      q.beginPath();
      q.moveTo(ox - 0.034 * s, oy + 0.93 * s);
      q.lineTo(ox - 0.046 * s, oy + 1.075 * s);
      q.quadraticCurveTo(ox, oy + 1.095 * s, ox + 0.046 * s, oy + 1.075 * s);
      q.lineTo(ox + 0.034 * s, oy + 0.93 * s);
      q.fill();
      // a solid body under the hearts, so no sky shows through
      q.fillStyle = mix(look.shades[0], look.ink, 0.35);
      for (let i = TIERS.length - 1; i >= 0; i--) {
        const tr = TIERS[i];
        q.beginPath();
        q.moveTo(ox, oy + (tr.a + 0.02) * s);
        for (let v = 0; v <= 1.001; v += 0.1) q.lineTo(ox + tierHalf(tr, v) * 0.93 * s, oy + (tr.a + (tr.b - tr.a) * v - ARC * 0.9 * (0.4 + v)) * s);
        q.quadraticCurveTo(ox, oy + (tr.b + 0.022) * s, ox - tierHalf(tr, 1) * 0.93 * s, oy + (tr.b - ARC * 1.26) * s);
        for (let v = 1; v >= -0.001; v -= 0.1) q.lineTo(ox - tierHalf(tr, v) * 0.93 * s, oy + (tr.a + (tr.b - tr.a) * v - ARC * 0.9 * (0.4 + v)) * s);
        q.fill();
      }
      for (const ht of m.hearts) {
        const box = (ht.s * s) / BODY;
        const cs = Math.cos(ht.rot);
        const sn = Math.sin(ht.rot);
        q.setTransform(cs, sn, -sn, cs, ox + ht.x * s, oy + ht.y * s);
        q.drawImage(sprites.hearts[ht.k], -box / 2, -box / 2, box, box);
        if (ht.dust) { const d2 = box * 0.5; q.drawImage(sprites.dust, -d2 / 2, -d2 * 0.62, d2, d2); }
      }
      q.setTransform(1, 0, 0, 1, 0, 0);
      // the same tree before the lights: moonlit, not black, so it is worth looking at from the start
      const dark = canvasOf(w, hh);
      const d = dark.getContext('2d');
      d.drawImage(lit, 0, 0);
      d.globalCompositeOperation = 'source-atop';
      const dg = d.createLinearGradient(0, 0, w, hh);
      dg.addColorStop(0, 'rgba(38, 22, 66, 0.5)');
      dg.addColorStop(1, 'rgba(22, 9, 34, 0.76)');
      d.fillStyle = dg;
      d.fillRect(0, 0, w, hh);
      baked = { lit, dark };
    }

    const set = (k, v) => stage.style.setProperty(k, `${v.toFixed(1)}px`);

    /** Height the greeting needs under the tree. */
    function panelRoom() {
      if (!withButton && !card.classList.contains('is-in')) return 0;
      const foot = (parseFloat(getComputedStyle(hint).bottom) || 22) + (withButton && !g.side ? 64 : 0);
      return g.side ? 0 : panel.offsetHeight + 8 + foot;
    }

    /** How tall the tree can be, and where its tip goes, with `room` px kept for what lies under it. */
    function treeSize(room) {
      const { W, H, topY } = g;
      // short screens (small phones, the tree on the landing page) get a compact greeting and no heading
      const below = g.side ? clamp(H * 0.26, 158, 220) : H < 720 ? clamp(H * 0.3, 146, 210) : clamp(H * 0.325, 206, 300);
      const k = Math.max(TREE_MIN, Math.min(H - topY - below, (W - 34) / (HALF_W * 2 + 0.075), 640, room ? (H - topY - room) / 1.095 : Infinity));
      return { k, oy: topY + Math.max(0, (H - topY - Math.max(below, room + 0.095 * k) - k) * 0.55) };
    }

    /** Put everything that belongs to the tree where the tree is now. */
    function place() {
      const { k, ox, oy } = g;
      g.ground = oy + 1.045 * k;
      g.top = { x: ox, y: oy - 0.012 * k };
      set('--xt-top', g.top.y);
      set('--xt-mid', oy + k * 0.5);
      set('--xt-k', k);
      set('--xt-ground', g.ground);
      set('--xt-star', clamp(k * 0.15, 40, 78));
      placeStar();
    }

    let fits = 0;
    function makeRoom() {
      const run = ++fits;
      const to = treeSize(panelRoom());
      const was = { k: g.k, oy: g.oy };
      if (Math.abs(to.k - was.k) + Math.abs(to.oy - was.oy) < 1) return;
      tween(reduced ? 0 : 560, (p) => {
        if (run !== fits) return;
        const e = easeInOutCubic(p);
        g.k = lerp(was.k, to.k, e);
        g.oy = lerp(was.oy, to.oy, e);
        place();
      });
    }

    function layout() {
      g.W = Math.max(1, stage.clientWidth);
      g.H = Math.max(1, stage.clientHeight);
      g.dpr = Math.min(2, window.devicePixelRatio || 1);
      const { W, H } = g;
      // on the /christmas page (bare) the tree stays in the middle: the page's own words are around it
      const bare = stage.closest('.film')?.dataset.bare === '1';
      g.side = !bare && W / H >= 1.15 && W >= 640;
      stage.dataset.layout = g.side ? 'side' : 'stack';
      g.topY = (bare ? 18 : 62) + clamp(H * 0.045, 24, 46);
      stage.classList.toggle('is-short', !g.side && H < 720);
      g.ox = g.side ? Math.round(W * 0.62) : Math.round(W / 2);
      set('--xt-x', g.ox);
      fits++; // a resize wins over a change of size that is still running
      Object.assign(g, treeSize(panelRoom()));
      place();
      const { ground } = g;
      const room = H - ground;
      const words = intro.offsetHeight || 54;
      const tight = g.side || room < words + 172;
      stage.classList.toggle('is-tight', tight);
      const slingY = tight ? ground + Math.max(52, room * (g.side ? 0.35 : 0.38)) : ground + 22 + words + Math.max(50, (room - words - 22) * 0.3);
      g.rest = { x: g.ox, y: slingY };
      const gap = clamp(W * 0.15, 50, 74);
      g.postL = { x: g.ox - gap, y: slingY - 20 };
      g.postR = { x: g.ox + gap, y: slingY - 20 };
      set('--xt-sling', slingY);
      set('--xt-gap', gap);
      canvas.width = Math.round(W * g.dpr);
      canvas.height = Math.round(H * g.dpr);
      bake();
      placeStar();
      drawBand();
    }

    /* ---------------------------------------------------------------- star + sling */
    let state = 'idle';             // idle -> pulling | auto -> flying -> landed
    const off = { x: 0, y: 0 };
    let drag = null;

    function placeStar(x, y, rot = 0, scale = 1) {
      if (state === 'landed') { x = g.top.x; y = g.top.y; } else if (x === undefined) { x = g.rest.x + off.x; y = g.rest.y + off.y; }
      star.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(3)}rad) scale(${scale.toFixed(3)})`;
    }
    function drawBand() {
      const x = g.rest.x + off.x;
      const y = g.rest.y + off.y + 4;
      const live = state === 'idle' || state === 'pulling' || state === 'auto';
      bandPath.setAttribute('d', live ? `M${g.postL.x} ${g.postL.y}Q${(g.postL.x + x) / 2 - 4} ${(g.postL.y + y) / 2 + 7} ${x - 11} ${y + 8}Q${x} ${y + 17} ${x + 11} ${y + 8}Q${(g.postR.x + x) / 2 + 4} ${(g.postR.y + y) / 2 + 7} ${g.postR.x} ${g.postR.y}` : `M${g.postL.x} ${g.postL.y}Q${g.rest.x} ${g.rest.y + 8} ${g.postR.x} ${g.postR.y}`);
      const p = clamp(Math.hypot(off.x, off.y) / PULL.max, 0, 1);
      const bend = -off.x * 0.5;
      aimPath.setAttribute('d', `M${x.toFixed(1)} ${(y - 34).toFixed(1)}Q${(g.ox + bend).toFixed(1)} ${((y + g.top.y) / 2).toFixed(1)} ${g.top.x} ${(g.top.y + 30).toFixed(1)}`);
      aimPath.style.opacity = live ? (0.16 + 0.64 * p).toFixed(2) : '0';
    }

    let raf = 0;
    let running = true;
    let last = 0;
    let clock = 0;
    let level = 0;
    let levelTo = 0;
    let wave = -1;
    const tweens = new Set();
    function tween(ms, fn) {
      return new Promise((resolve) => {
        const t0 = performance.now();
        const job = (now) => {
          const p = ms > 0 ? clamp((now - t0) / ms, 0, 1) : 1;
          fn(p);
          if (p >= 1) { tweens.delete(job); resolve(); }
        };
        tweens.add(job);
      });
    }

    /* ---------------------------------------------------------------- drawing */
    function draw(dt) {
      const { dpr, W, H } = g;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      if (!baked) return;
      level += (levelTo - level) * (reduced ? 1 : Math.min(1, dt * 2.6));
      // scaled to the tree's size now: it can change without every heart being drawn again
      const box = [g.ox - (HALF_W + PAD) * g.k, g.oy - PAD * g.k, (HALF_W + PAD) * 2 * g.k, (1.15 + PAD) * g.k];
      c.globalAlpha = 1;
      c.drawImage(baked.dark, ...box);
      if (level > 0.004) {
        c.globalAlpha = clamp(level, 0, 1);
        c.drawImage(baked.lit, ...box);
      }
      // the wires
      c.lineWidth = Math.max(1, g.k * 0.0032);
      STRINGS.forEach((s) => {
        c.globalAlpha = 0.5;
        c.strokeStyle = '#1c120f';
        c.beginPath();
        for (let i = 0; i <= 16; i++) {
          const p = stringAt(s, (i / 16) * 2 - 1);
          const x = g.ox + p.x * g.k;
          const y = g.oy + p.y * g.k;
          if (i) c.lineTo(x, y); else c.moveTo(x, y);
        }
        c.stroke();
      });
      // the bulbs: little dark beads until their string comes on
      const r = Math.max(1.7, g.k * 0.0072);
      for (const b of m.bulbs) {
        const x = g.ox + b.x * g.k;
        const y = g.oy + b.y * g.k;
        const target = clock >= b.at ? 1 : 0;
        b.on += (target - b.on) * (reduced ? 1 : Math.min(1, dt * 12));
        if (b.on < 0.98) {
          c.globalAlpha = 0.75 * (1 - b.on);
          c.fillStyle = '#8d7a9c';
          c.beginPath();
          c.arc(x, y, r, 0, TAU);
          c.fill();
        }
      }
      for (const b of m.bulbs) {
        if (b.on < 0.02) continue;
        const x = g.ox + b.x * g.k;
        const y = g.oy + b.y * g.k;
        let tw = reduced ? 0.9 : 0.78 + 0.22 * Math.sin(b.ph + clock * b.sp);
        if (wave >= 0) tw += 0.75 * Math.exp(-Math.pow((b.y - wave) / 0.09, 2));
        const img = sprites.glows[(b.i + b.si * 2) % sprites.glows.length];
        const size = g.k * 0.126 * (0.84 + 0.26 * tw);
        c.globalCompositeOperation = 'source-over';
        c.globalAlpha = clamp(b.on * (0.5 + 0.5 * tw), 0, 1);
        c.drawImage(img, x - size / 2, y - size / 2, size, size);
        c.globalCompositeOperation = 'lighter';
        c.globalAlpha = clamp(b.on * tw * 0.26, 0, 1);
        c.drawImage(img, x - size * 0.8, y - size * 0.8, size * 1.6, size * 1.6);
      }
      c.globalCompositeOperation = 'source-over';
      for (const b of m.bulbs) {
        if (b.on < 0.02) continue;
        c.globalAlpha = b.on;
        c.fillStyle = '#fffaf0';
        c.beginPath();
        c.arc(g.ox + b.x * g.k, g.oy + b.y * g.k, r * 0.82, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    function frame(now) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt;
      for (const job of [...tweens]) job(now);
      if (needLayout) { needLayout = false; layout(); }
      draw(dt);
    }
    let needLayout = false;
    layout();
    const ro = new ResizeObserver(() => { if (stage.clientWidth !== g.W || stage.clientHeight !== g.H) needLayout = true; });
    ro.observe(stage);
    ctx.cleanup(() => { running = false; cancelAnimationFrame(raf); ro.disconnect(); tweens.clear(); });
    ctx.onLang(render);
    raf = requestAnimationFrame(frame);

    /** Switch strings on: each runs outwards from `fromU`, with a rising run of notes. */
    function lightStrings(list, fromU = 0) {
      let k = 0;
      for (const si of list) {
        const mine = m.bulbs.filter((b) => b.si === si);
        const base = clock + k * 0.16;
        for (const b of mine) b.at = reduced ? clock : base + Math.abs(b.u - fromU) * 0.62;
        k++;
      }
      if (reduced) return;
      const notes = Math.min(9, 4 + list.length * 2);
      for (let i = 0; i < notes; i++) later(() => ctx.audio.sfx('tap'), 60 + i * 85);
    }

    /* ---------------------------------------------------------------- pull, aim, let go */
    let resolveLaunch;
    const launched = new Promise((r) => { resolveLaunch = r; });
    /** On the /christmas page the tree is part of a page, not the whole film. */
    const bare = () => stage.closest('.film')?.dataset.bare === '1';
    let quiet = false; // it launched by itself there, before anyone asked for sound
    let ringOff = null;
    let idleTimer = 0;
    const clearRing = () => { if (ringOff) { ringOff(); ringOff = null; } };
    const anchor = h('span', { class: 'xt-anchor', attrs: { 'aria-hidden': 'true' } });
    stage.appendChild(anchor);
    const armIdle = (ms = T.idleHint) => {
      cancel(idleTimer);
      idleTimer = later(() => {
        if (state !== 'idle') return;
        if (!ringOff) ringOff = ctx.gestureHint(anchor, 'drag');
        // still untouched a little later: it launches by itself, so nobody is stuck on the first screen
        idleTimer = later(() => { if (state === 'idle') autoLaunch({ byItself: true }); }, T.auto);
      }, ms);
    };
    ctx.cleanup(clearRing);

    const swapHint = (key) => {
      hintKey = key;
      animate(hint, [{ opacity: 1 }, { opacity: 0 }], { duration: 130 }).then(() => {
        if (signal.aborted || state === 'flying' || state === 'landed') return;
        hint.textContent = t(key);
        animate(hint, [{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      });
    };
    const warm = () => {
      try {
        ctx.audio.unlock();
        const theme = ctx.audio.preload('theme');
        if (theme && theme.catch) theme.catch(() => {});
        // Decode Snowman early so the bloom cue never waits on the network.
        const carol = ctx.audio.preload('carol');
        if (carol && carol.catch) carol.catch(() => {});
      } catch { /* sound is a bonus */ }
    };

    function springBack() {
      const a = { x: off.x, y: off.y };
      tween(reduced ? 160 : 620, (p) => {
        if (state !== 'idle') return;
        const e = reduced ? p : p >= 1 ? 1 : 1 - Math.exp(-6 * p) * Math.cos(17 * p);
        off.x = a.x * (1 - e);
        off.y = a.y * (1 - e);
        placeStar();
        drawBand();
      });
    }

    async function autoLaunch({ byItself = false } = {}) {
      if (state !== 'idle') return;
      state = 'auto';
      // Someone typing a name on /christmas must not have music start on them: it waits for a touch.
      quiet = byItself && bare() && !ctx.audio.isUnlocked();
      if (!quiet) warm();
      cancel(idleTimer);
      clearRing();
      if (!reduced) {
        const a = { x: off.x, y: off.y };
        await tween(520, (p) => {
          const e = easeInOutCubic(p);
          off.x = a.x * (1 - e);
          off.y = lerp(a.y, PULL.max * 0.86, e);
          placeStar();
          drawBand();
        });
        if (signal.aborted) return;
        await new Promise((r) => later(r, 120));
      }
      launch();
    }

    function startMusic(ms = 0) {
      later(() => ctx.audio.playMusic('theme'), ms);
      later(() => { const p = ctx.audio.preload('carol'); if (p && p.catch) p.catch(() => {}); }, ms + 200);
    }

    async function launch() {
      state = 'flying';
      cancel(idleTimer);
      clearRing();
      stage.classList.remove('is-pulling');
      stage.classList.add('is-launched');
      const from = { x: g.rest.x + off.x, y: g.rest.y + off.y };
      const side = -off.x;
      ctx.audio.sfx('twang');
      vibrate(12);
      drawBand();
      if (!quiet) startMusic(260);
      if (!reduced) {
        let sparkAt = 0;
        await tween(T.flight, (p) => {
          const e = 0.35 * p + 0.65 * p * p * (3 - 2 * p);
          const cx = g.ox + side * 1.6;
          const cy = lerp(from.y, g.top.y, 0.72);
          const x = (1 - e) * (1 - e) * from.x + 2 * (1 - e) * e * cx + e * e * g.top.x;
          const y = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * cy + e * e * g.top.y;
          placeStar(x, y, p * TAU * 1.0, 1 + 0.28 * Math.sin(Math.PI * p));
          if (p - sparkAt > 0.085) {
            sparkAt = p;
            const sr = stage.getBoundingClientRect();
            ctx.fx.sparkles({ x: sr.left + x, y: sr.top + y, count: 4, radius: 18 });
          }
        });
        if (signal.aborted) return;
      }
      state = 'landed';
      placeStar();
      star.tabIndex = -1;
      star.blur(); // launched from the keyboard: don't leave the focus on something hidden
      star.setAttribute('aria-hidden', 'true');
      resolveLaunch();
    }

    ctx.listen(star, 'pointerdown', (e) => {
      if (state !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      warm();
      try { star.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      cancel(idleTimer);
      clearRing();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
      state = 'pulling';
      stage.classList.add('is-pulling');
    });
    ctx.listen(star, 'pointermove', (e) => {
      if (state !== 'pulling' || !drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      const d = Math.hypot(dx, dy) || 1;
      const max = Math.min(PULL.max, g.H - g.rest.y - 34);
      const soft = max * (1 - Math.exp(-d / (max * 0.72)));      // gets heavier the further it goes
      const was = Math.hypot(off.x, off.y);
      off.x = clamp((dx / d) * soft, -max * 0.7, max * 0.7);
      off.y = clamp((dy / d) * soft, -10, max);
      if (was < max * 0.8 && Math.hypot(off.x, off.y) >= max * 0.8) vibrate(8);
      placeStar();
      drawBand();
    });
    const end = (e, cancelled) => {
      if (state !== 'pulling' || !drag || e.pointerId !== drag.id) return;
      const tapped = drag.moved < 7;
      drag = null;
      warm();
      stage.classList.remove('is-pulling');
      state = 'idle';
      if (!cancelled && tapped) { autoLaunch(); return; }
      if (!cancelled && off.y >= Math.max(20, Math.min(PULL.max, g.H - g.rest.y - 34) * PULL.fire)) { launch(); return; }
      springBack();
      if (!cancelled) swapHint('xtree.further');
      armIdle();
    };
    ctx.listen(star, 'pointerup', (e) => end(e, false));
    ctx.listen(star, 'pointercancel', (e) => end(e, true));
    ctx.listen(star, 'contextmenu', (e) => e.preventDefault());
    ctx.listen(star, 'click', (e) => { if (e.detail === 0) autoLaunch(); });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
      if (bare()) return; // a page around it: Space scrolls that
      if (state === 'idle') { e.preventDefault(); autoLaunch(); }
    });

    /* ---------------------------------------------------------------- lit: the finished tree, at once */
    if (ctx.gift.lit) {
      state = 'landed';
      placeStar();
      drawBand();
      star.inert = true;
      stage.classList.add('is-launched', 'is-landed', 'is-blazing', 'is-lit');
      stage.style.setProperty('--xt-lit', '1');
      level = reduced ? 1 : 0.45;
      levelTo = 1;
      for (const b of m.bulbs) b.at = reduced ? 0 : clock + b.si * 0.07 + Math.abs(b.u) * 0.25;
      card.classList.add('is-in');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

    /* ---------------------------------------------------------------- entrance */
    animate(intro, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay: 250, fill: 'both' });
    animate(hint, [{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 700, fill: 'both' });
    armIdle();

    await untilAbort(launched, signal);

    /* ---------------------------------------------------------------- the star lands */
    const sr0 = stage.getBoundingClientRect();
    ctx.audio.sfx('thud');
    later(() => ctx.audio.sfx('chime', { notes: 4, spread: 0.08 }), 90);
    ctx.fx.sparkles({ x: sr0.left + g.top.x, y: sr0.top + g.top.y, count: 22, radius: 90 });
    vibrate([14, 40, 10]);
    stage.classList.add('is-landed');
    if (!reduced) {
      const spin = star.querySelector('.xt-star__spin');
      animate(spin, [{ transform: 'scale(1.5)' }, { transform: 'scale(0.86)', offset: 0.4 }, { transform: 'scale(1.08)', offset: 0.7 }, { transform: 'none' }], { duration: 560, easing: 'ease-out' });
    }
    await ctx.sleep(reduced ? 200 : T.settle);

    /* ---------------------------------------------------------------- letterboxed Merry Christmas */
    const fitTitle = () => {
      titleEl.style.setProperty('--xt-fit', '1');
      const availW = titleContent.clientWidth - 44;
      const widest = Math.max(word1.offsetWidth, word2.offsetWidth);
      let fit = widest > availW ? Math.max(0.55, availW / widest) : 1;
      titleEl.style.setProperty('--xt-fit', fit.toFixed(3));
      const room = titleContent.clientHeight - 48;
      const used = titleSub.offsetTop + titleSub.offsetHeight - wish.offsetTop;
      if (used > room && titleEl.offsetHeight > 0) {
        fit *= Math.max(0.55, 1 - (used - room) / titleEl.offsetHeight);
        titleEl.style.setProperty('--xt-fit', fit.toFixed(3));
      }
    };
    const fadeUp = (el, duration = 560) => animate(el, [
      { opacity: 0, transform: 'translateY(14px)' },
      { opacity: 1, transform: 'none' },
    ], { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    const wordIn = (el) => animate(el, [
      { opacity: 0, transform: 'translateY(18px) scale(0.92)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
    const barsIn = () => {
      for (const bar of [titleBarTop, titleBarBottom]) {
        bar.style.visibility = 'visible';
        animate(bar, [{ transform: bar.classList.contains('is-top') ? 'translateY(-101%)' : 'translateY(101%)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      }
    };
    const barsOut = () => {
      for (const bar of [titleBarTop, titleBarBottom]) {
        animate(bar, [{ transform: 'none' }, { transform: bar.classList.contains('is-top') ? 'translateY(-101%)' : 'translateY(101%)' }], { duration: 420, easing: 'ease-in', fill: 'both' });
      }
    };
    const bloomScale = () => {
      const r = stage.getBoundingClientRect();
      return Math.max(r.width, r.height) / 100;
    };

    fitTitle();
    titleCard.classList.add('is-on');
    titleCard.style.visibility = 'visible';
    // Snowman: swell under the cream wipe, then lock in with the lights (retry if the early cue missed).
    const CAROL_CREST_MS = 1650;
    const LIGHTS_AT = T.bloom + T.bloomDur;
    const playSnowman = (fade = 0.85) => {
      try { ctx.audio.unlock(); } catch { /* bonus */ }
      return ctx.audio.playMusic('carol', { fade, then: 'theme', level: 1 });
    };
    if (reduced) {
      animate(titleCard, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, essential: true, fill: 'both' });
      ctx.setChrome('dark');
      for (const bar of [titleBarTop, titleBarBottom]) { bar.style.transform = 'none'; bar.style.visibility = 'visible'; }
      wish.style.opacity = word1.style.opacity = word2.style.opacity = titleSub.style.opacity = '1';
      swashPath.style.strokeDashoffset = '0';
      swashPath.style.opacity = '1';
      if (swashFlake) swashFlake.style.opacity = '1';
      const afterHold = 200 + T.bloomDur;
      await ctx.sleep(Math.max(0, 900 - Math.max(0, CAROL_CREST_MS - afterHold)));
      playSnowman(0.85);
      await ctx.sleep(Math.max(0, CAROL_CREST_MS - afterHold));
      barsOut();
      animate(titleBloom, [{ opacity: 0.35, transform: 'scale(0.05)' }, { opacity: 1, transform: `scale(${bloomScale().toFixed(2)})` }], { duration: T.bloomDur, easing: 'cubic-bezier(0.42, 0.02, 0.7, 0.4)', fill: 'both' });
      await ctx.sleep(200);
      ctx.setChrome('light');
      await ctx.sleep(T.bloomDur);
    } else {
      const t0 = performance.now();
      const at = (ms) => ctx.sleep(Math.max(0, t0 + ms - performance.now()));
      ctx.setChrome('dark');
      barsIn();
      animate(titleBg, [{ transform: 'scale(1)' }, { transform: 'scale(1.06) translate(-0.8%, -0.6%)' }], { duration: 4200, easing: 'linear' });
      await at(T.wish);
      fadeUp(wish, 560);
      await at(T.merry);
      wordIn(word1);
      await at(T.merry + T.stagger);
      wordIn(word2);
      await at(T.swash);
      swashPath.style.opacity = '1';
      animate(swashPath, [{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }], { duration: 700, easing: 'cubic-bezier(0.55, 0.05, 0.3, 1)' });
      if (swashFlake) animate(swashFlake, [{ opacity: 0 }, { opacity: 1 }], { duration: 480, delay: 280, fill: 'both' });
      await at(T.sub);
      fadeUp(titleSub, 640);
      await at(LIGHTS_AT - CAROL_CREST_MS);
      playSnowman(0.85);
      await at(T.hold);
      barsOut();
      animate(titleBloom, [{ opacity: 0.35, transform: 'scale(0.05)' }, { opacity: 1, transform: `scale(${bloomScale().toFixed(2)})` }], { duration: T.bloomDur, easing: 'cubic-bezier(0.42, 0.02, 0.7, 0.4)', fill: 'both' });
      await at(T.bloom + 200);
      ctx.setChrome('light');
      await at(LIGHTS_AT);
    }
    titleCard.style.visibility = 'hidden';
    titleCard.classList.remove('is-on');
    for (const bar of [titleBarTop, titleBarBottom]) bar.style.visibility = 'hidden';
    // fill:'both' keeps the bloom at opacity 1 and wins over style.opacity — cancel it or the
    // cream wipe stays forever and covers the lit tree + "Keep going".
    try { titleBloom.getAnimations().forEach((a) => a.cancel()); } catch { /* ignore */ }
    titleBloom.style.opacity = '0';
    titleBloom.style.visibility = 'hidden';
    ctx.setChrome('dark');

    /* ---------------------------------------------------------------- the whole tree lights */
    stage.classList.add('is-blazing');
    levelTo = 1;
    stage.style.setProperty('--xt-lit', '1');
    lightStrings([0, 1, 2, 3, 4, 5], 0);
    // Soft sparkle under Snowman — a bright success arpeggio would step on the vocal.
    ctx.audio.sfx('light');
    later(() => ctx.audio.sfx('chime', { notes: 3, spread: 0.09 }), 90);
    // Guarantee Snowman is in under the lights (no-op if the early swell already started it).
    if (ctx.audio.currentMusic() !== 'carol') playSnowman(0.4);
    if (!reduced) {
      tween(1500, (p) => { wave = lerp(-0.15, 1.2, easeOutCubic(p)); }).then(() => { wave = -1; });
      const sr = stage.getBoundingClientRect();
      ctx.fx.sparkles({ x: sr.left + g.ox, y: sr.top + g.oy + g.k * 0.45, count: 30, radius: g.k * 0.42 });
    }
    card.classList.add('is-in');
    withButton = true;
    makeRoom();
    // Let the opening phrase land before the continue control.
    await ctx.sleep(reduced ? 700 : 2400);
    await ctx.continueButton({ label: () => t('xtree.next') });
  },
};
