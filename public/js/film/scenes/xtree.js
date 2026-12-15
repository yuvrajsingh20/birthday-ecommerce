/**
 * Scene "xtree": the Christmas opening. One continuous shot that stands in for archery, tree and
 * balloons in the birthday film.
 *
 *   1. A dark tree made of little hearts stands in the snow. Its star waits below in a candy-cane
 *      sling: pull it back, let go, and it flies to the top (same gesture as the birthday bow).
 *   2. The star lands, the first string of lights comes on and the greeting appears.
 *   3. One ornament per reason hangs on the tree, and each is the kind that opens. Tapped, it parts in
 *      a burst of glitter, switches on its own string of lights, and a paper gift tag in its colour
 *      flies out with the reason written on it. The tags stay: they gather under the tree on phones
 *      (the tree makes room for them) and beside it on wide screens.
 *   4. The last one lights the whole tree, with every reason still there to read.
 *
 * Input: drag the star, tap it, or Enter / Space. Nobody gets stuck: it launches by itself after a
 * while. Reduced motion: no flight, no twinkle, the same story told with fades.
 *
 * Rendering: the tree is drawn once into two bitmaps (unlit, lit) that cross-fade, the lights are
 * small additive sprites, and the star, the ornaments and the cards are DOM. User text only ever
 * goes in through textContent.
 */
import { h, fromHTML, clamp, lerp, easeOutCubic, easeInOutCubic, animate, vibrate, prefersReducedMotion, charLength, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/xtree.js';

register(strings);

const TAU = Math.PI * 2;
const DEVANAGARI = /[ऀ-ॿ]/;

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
/** pink, teal, lilac, coral, gold: the balloon colours of the birthday film */
const BALLS = ['#f472b6', '#2dd4bf', '#a78bfa', '#fb7a5a', '#f6c65b'];
/** The same colours as card: each reason is written on a tag that matches the ornament it was in. */
const PAPER = ['#ffc4dd', '#aeeadd', '#d9cdff', '#ffc9b3', '#fbe3a2'];
/** How each tag happens to lie (degrees, px), in the order they arrive. The last is the closing line's. */
const LIE = [[-1.2, 3], [0.8, 10], [-0.6, 0], [1.1, 12], [-0.8, 4], [0.6, 8]];
/** Each ornament rings one step higher than the one before. */
const STEPS = [1, 1.122, 1.26, 1.498, 1.682];
/** The tree never gets smaller than this to make room for the tags. */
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
/** One ornament per string but the first: where its hook sits (x, y), clear of the hem and of each other. */
const HOOKS = [[0.036, 0.318], [-0.098, 0.452], [0.122, 0.566], [-0.172, 0.706], [0.098, 0.812]];
const hangU = (slot) => clamp(HOOKS[slot - 1][0] / STRINGS[slot].w, -1, 1);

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

/** A glass ball in two halves, like the ones people hide a note in. The seam shows that it opens. */
function ballArt(id, base) {
  const half = (which) => `<g clip-path="url(#${id}-${which})">
      <circle cx="32" cy="46" r="29.500" fill="url(#${id}-b)"/>
      <circle class="xt-ball__lit" cx="32" cy="46" r="29.500" fill="url(#${id}-l)"/>
      ${which === 'u' ? '<ellipse cx="21.500" cy="33" rx="7" ry="4.600" transform="rotate(-38 21.500 33)" fill="#fff" opacity="0.82"/>' : '<path d="M55 55a25 25 0 01-15 15" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="2.600" stroke-linecap="round"/>'}
    </g>`;
  return fromHTML(`<svg class="xt-ball__art" viewBox="0 0 64 78" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${id}-b" cx="0.36" cy="0.3" r="0.82"><stop offset="0" stop-color="${mix(base, '#ffffff', 0.72)}"/><stop offset="0.28" stop-color="${mix(base, '#ffffff', 0.2)}"/><stop offset="0.62" stop-color="${base}"/><stop offset="1" stop-color="${mix(base, '#2a0a26', 0.55)}"/></radialGradient>
      <radialGradient id="${id}-l" cx="0.5" cy="0.55" r="0.62"><stop offset="0" stop-color="#fffdf2"/><stop offset="0.42" stop-color="${mix(base, '#fff3c4', 0.55)}"/><stop offset="1" stop-color="${base}"/></radialGradient>
      <linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9781d"/><stop offset="0.45" stop-color="#ffe6a3"/><stop offset="1" stop-color="#b9781d"/></linearGradient>
      <clipPath id="${id}-u"><path d="M0 14H64V46Q32 53 0 46z"/></clipPath>
      <clipPath id="${id}-d"><path d="M0 45.500Q32 52.500 64 45.500V78H0z"/></clipPath>
    </defs>
    <g class="xt-ball__low">
      <ellipse class="xt-ball__inside" cx="32" cy="46.500" rx="29" ry="6.500" fill="#fff6d2"/>
      ${half('d')}
    </g>
    <g class="xt-ball__up">
      <path d="M32 1.500a5 5 0 015 5c0 2.600-2.200 4.200-5 4.200" fill="none" stroke="#f3c766" stroke-width="2"/>
      <rect x="24.500" y="9.500" width="15" height="8" rx="2" fill="url(#${id}-g)"/>
      ${half('u')}
      <path d="M2.600 46Q32 53 61.400 46" fill="none" stroke="${mix(base, '#2a0a26', 0.5)}" stroke-opacity="0.55" stroke-width="1.500"/>
    </g>
    <path class="xt-ball__heart" d="M32 62C27 58 17 51 17 42.500 17 36.500 21.300 33 25.800 33c2.800 0 5 1.500 6.200 4 1.200-2.500 3.400-4 6.200-4 4.500 0 8.800 3.500 8.800 9.500C47 51 37 58 32 62z"/>
  </svg>`);
}

/** Red and white baker's twine, knotted through the hole of a tag. */
function twineArt() {
  const d = 'M34 13C27 6 15 1 7 5 1 8 3 17 10 18 19 19.500 28 17 34 13';
  return fromHTML(`<svg class="xt-tag__twine" viewBox="0 0 38 24" aria-hidden="true" focusable="false"><path d="${d}" stroke="#fff6ea"/><path d="${d}" stroke="#c62f43" stroke-dasharray="3.200 3"/></svg>`);
}

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

const T = { idleHint: 4200, auto: 4800, flight: 780, settle: 420, sub: 2300, tag: 170, fly: 660, rattle: 1700, outro: 1900, cta: 3300, rehint: 6500 };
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
    const reasons = ctx.gift.reasons.slice(0, BALLS.length);
    const total = reasons.length;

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
    const tags = h('ul', { class: 'xt-tags', attrs: { role: 'list' } });
    const panel = h('div', { class: 'xt-panel', attrs: { 'aria-live': 'polite' } }, card, tags);

    const balls = reasons.map((text, i) => {
      const art = ballArt(`${uid}-${i}`, BALLS[i]);
      const btn = h('button', { class: 'xt-ball', type: 'button' }, h('span', { class: 'xt-ball__halo' }), h('span', { class: 'xt-ball__swing' }, art));
      btn.style.setProperty('--c', BALLS[i]);
      btn.style.setProperty('--dl', `${-i * 0.7}s`);
      btn.inert = true;
      return { i, text, btn, art, open: false, tag: null, pitch: 1, pressed: 0 };
    });
    // With fewer than five reasons the ornaments spread out and share the strings between them.
    const slots = { 1: [3], 2: [2, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] }[total] || [];
    balls.forEach((b, i) => { b.slot = slots[i]; });
    const ownerOf = (si) => {
      let best = -1;
      let d = Infinity;
      balls.forEach((b, i) => { const dd = Math.abs(b.slot - si); if (dd < d) { d = dd; best = i; } });
      return best;
    };
    const firstStrings = total ? [0] : [0, 1, 2, 3, 4, 5];

    stage.append(halo, pines, hills, pool, rays, canvas, sling, band, ...balls.map((b) => b.btn), star, intro, hint, panel);

    /* ---------------------------------------------------------------- text */
    const name = ctx.names.toFirst;
    const len = charLength(name);
    cardTitle.dataset.len = !name ? 'm' : len <= 9 ? 's' : len <= 16 ? 'm' : 'l';
    let hintKey = 'xtree.hint';
    let outroEl = null;
    let opened = 0;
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
      cardSub.textContent = total ? t('xtree.sub', { n: total, from: ctx.names.fromFirst }) : t('xtree.subNone');
      canvas.setAttribute('aria-label', t('xtree.art'));
      for (const b of balls) b.btn.setAttribute('aria-label', t(b.open ? 'xtree.ballOpenAria' : 'xtree.ballAria', { n: b.i + 1 }));
      if (outroEl) outroEl.textContent = t('xtree.outro', { n: total });
    };
    render();

    /* ---------------------------------------------------------------- layout */
    const c = canvas.getContext('2d');
    const g = { W: 0, H: 0, dpr: 1, k: 1, ox: 0, oy: 0, side: false, rest: { x: 0, y: 0 }, top: { x: 0, y: 0 }, postL: { x: 0, y: 0 }, postR: { x: 0, y: 0 } };
    let baked = null;
    let sprites = null;
    let spriteKey = '';
    let given = 0;                  // tags hung so far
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

    /** Height the greeting and the tags need. They get smaller, then scroll, before the tree gets tiny. */
    function panelRoom() {
      panel.classList.remove('is-dense', 'is-scroll');
      if (!given && !withButton) return 0;                // only the greeting: the usual room is enough
      const foot = (parseFloat(getComputedStyle(hint).bottom) || 22) + (withButton && !g.side ? 64 : 0);
      const max = g.side ? g.H - 124 : g.H - g.topY - TREE_MIN * 1.095 - 8 - foot;
      if (panel.offsetHeight > max) panel.classList.add('is-dense');
      if (panel.offsetHeight > max) {
        panel.classList.add('is-scroll');
        panel.style.setProperty('--xt-panel-max', `${Math.max(90, Math.floor(max))}px`);
        panel.scrollTop = panel.scrollHeight;
      }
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
      set('--xt-ball', clamp(k * 0.105, 30, 58));
      for (const b of balls) {
        const [hx, hy] = HOOKS[b.slot - 1];
        b.x = ox + hx * k;
        b.y = oy + hy * k;
        b.btn.style.left = `${b.x.toFixed(1)}px`;
        b.btn.style.top = `${b.y.toFixed(1)}px`;
      }
      placeStar();
    }

    /** The tags have grown: the tree eases a little smaller, as the bouquet does in the birthday film. */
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
    const warm = () => { try { ctx.audio.unlock(); const p = ctx.audio.preload('theme'); if (p && p.catch) p.catch(() => {}); } catch { /* sound is a bonus */ } };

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
      // The carol is a two-minute file: fetch it while the ornaments are opened, so it starts on cue.
      later(() => ctx.audio.preload('carol'), ms + 1240);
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
      if (state === 'idle') { e.preventDefault(); autoLaunch(); return; }
      const next = balls.find((b) => !b.open && !b.btn.inert);
      if (state === 'landed' && next) { e.preventDefault(); open(next, 'key'); }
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
      for (const b of balls) { b.open = true; b.btn.classList.add('is-ready', 'is-open'); }
      for (const b of m.bulbs) b.at = reduced ? 0 : clock + b.si * 0.07 + Math.abs(b.u) * 0.25;
      card.classList.add('is-in');
      cardSub.textContent = t('xtree.litSub', { from: ctx.names.fromFirst });
      ctx.onLang(() => { cardSub.textContent = t('xtree.litSub', { from: ctx.names.fromFirst }); });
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
    levelTo = total ? 0.26 : 1;
    stage.style.setProperty('--xt-lit', total ? '0.26' : '1');
    later(() => lightStrings(firstStrings, 0), reduced ? 0 : 160);
    await ctx.sleep(reduced ? 200 : T.settle);
    card.classList.add('is-in');
    for (const b of balls) { b.btn.inert = false; b.btn.classList.add('is-ready'); }

    if (!total) {
      // No reasons were written: the star alone lights the whole tree, so this is the song's moment.
      ctx.audio.playMusic('carol', { fade: 0.4, then: 'theme' });
      await ctx.sleep(2200);
      withButton = true;
      makeRoom();
      await ctx.continueButton({ label: () => t('xtree.next') });
      return;
    }

    /* ---------------------------------------------------------------- one ornament: one tag, one string of lights */
    let resolveAll;
    const allOpen = new Promise((r) => { resolveAll = r; });
    let hintTimer = 0;
    const armTapHint = (ms) => {
      cancel(hintTimer);
      hintTimer = later(() => {
        const b = balls.find((x) => !x.open);
        if (b && !ringOff) ringOff = ctx.gestureHint(b.btn, 'tap');
      }, ms);
    };
    armTapHint(T.sub + 1400);

    /** Until the last one is open, they take turns to rattle: there is something inside. */
    let turn = 0;
    const rattle = () => {
      const shut = balls.filter((b) => !b.open);
      if (!shut.length || reduced) return;
      shake(shut[turn++ % shut.length], 1);
      later(rattle, T.rattle);
    };
    later(rattle, 1300);

    function shake(b, size) {
      const r = (deg) => ({ transform: `rotate(${deg * size}deg)` });
      animate(b.art, [r(0), r(-13), r(11), r(-9), r(6), r(-3), r(0)], { duration: 520, easing: 'ease-in-out', fill: 'none' });
    }

    /** The two halves part, light spills out, and they close again. */
    function part(b) {
      const [up, low, inside] = ['up', 'low', 'inside'].map((k) => b.art.querySelector(`.xt-ball__${k}`));
      const opts = { duration: 700, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)', fill: 'none' };
      const hold = (transform) => [{ transform: 'none' }, { transform, offset: 0.18 }, { transform, offset: 0.6, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }, { transform: 'none', offset: 0.86 }, { transform: 'none' }];
      animate(up, hold('translate(-3px, -5px) rotate(-16deg)'), opts);
      animate(low, hold('translate(2px, 15px) rotate(11deg)'), opts);
      animate(inside, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.7 }, { opacity: 0, offset: 0.86 }, { opacity: 0 }], opts);
    }

    function open(b, via) {
      if (b.btn.inert) return;
      if (b.open) { ringAgain(b); return; }
      b.open = true;
      if (quiet) { quiet = false; warm(); startMusic(); }
      const n = ++opened;
      cancel(hintTimer);
      clearRing();
      if (n < total) armTapHint(T.rehint);
      b.btn.classList.add('is-open');
      b.btn.setAttribute('aria-label', t('xtree.ballOpenAria', { n: b.i + 1 }));
      b.btn.setAttribute('aria-pressed', 'true');
      b.pitch = STEPS[n - 1];
      const sr = stage.getBoundingClientRect();
      const at = { x: sr.left + b.x, y: sr.top + b.y + g.k * 0.06 };
      ctx.fx.confetti({ x: at.x, y: at.y, count: 26, power: 340, spread: 330, angle: -90, gravity: 780, shapes: ['circle', 'rect', 'circle'], colors: [BALLS[b.i], PAPER[b.i], '#ffdf8e'] });
      ctx.audio.sfx('pop', { pitch: 1.1 * b.pitch });
      ctx.audio.sfx('jingle', { pitch: b.pitch });
      vibrate(14);
      if (!reduced) part(b);
      lightStrings(STRINGS.map((_, si) => si).filter((si) => si > 0 && ownerOf(si) === b.i), hangU(b.slot));
      // the last third of the glow is kept for the moment the whole tree comes on
      levelTo = 0.26 + 0.36 * (n / total);
      stage.style.setProperty('--xt-lit', (0.26 + 0.3 * (n / total)).toFixed(2));
      // the instruction has done its job: the greeting moves up and leaves the room to the tags
      if (n === 1) animate(card, [{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'linear' });
      later(() => {
        const tag = addTag(b.text, PAPER[b.i]);
        b.tag = tag;
        flyIn(tag, b.x, b.y + g.k * 0.06);
      }, reduced ? 0 : T.tag);
      if (via === 'key') {
        const next = balls.find((x) => !x.open);
        if (next) next.btn.focus({ preventScroll: true });
      }
      if (n === total) resolveAll();
    }

    /** An open ornament rings again and lifts its tag, so any of the words can be found a second time. */
    function ringAgain(b) {
      ctx.audio.sfx('jingle', { pitch: b.pitch });
      vibrate(8);
      if (reduced || !b.tag) return;
      shake(b, 0.8);
      animate(b.tag, [{ transform: `rotate(${b.tag.lie}deg)` }, { transform: 'translateY(-5px) rotate(0deg) scale(1.05)', offset: 0.35 }, { transform: `rotate(${b.tag.lie}deg)` }], { duration: 480, fill: 'none' });
    }

    /** Add a tag at the end of the others. It is in its final place at once; flyIn() brings it there. */
    function addTag(text, paper, cls = '') {
      const [lie, dx] = LIE[given % LIE.length];
      const label = h('span', { class: ['xt-tag__text', DEVANAGARI.test(text) && 'is-deva'], text });
      const tag = h('li', { class: ['xt-tag', cls] }, h('span', { class: 'xt-tag__card' }, label), twineArt());
      tag.lie = lie;
      tag.style.setProperty('--lie', `${lie}deg`);
      tag.style.setProperty('--dx', `${dx}px`);
      if (paper) tag.style.setProperty('--paper', paper);
      const was = panel.offsetHeight;
      if (!given) {
        for (const a of card.getAnimations()) a.cancel();
        card.style.cssText = 'opacity: 1; transition: none';
        card.classList.add('is-small');
        animate(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 420, fill: 'none' });
      }
      given++;
      tags.append(tag);
      makeRoom();
      // beside the tree the pile stays centred: it glides up instead of jumping
      if (g.side && !reduced) animate(panel, [{ transform: `translateY(calc(-50% + ${((panel.offsetHeight - was) / 2).toFixed(1)}px))` }, { transform: 'translateY(-50%)' }], { duration: 520, fill: 'none' });
      return tag;
    }

    /** Bring a tag from (x, y) on the stage to its place: up and over, growing, then a small wobble. */
    function flyIn(tag, x, y) {
      if (reduced || panel.classList.contains('is-scroll')) {
        animate(tag, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, essential: true, fill: 'none' });
        return;
      }
      const sr = stage.getBoundingClientRect();
      const r = tag.getBoundingClientRect();
      const dx = sr.left + x - (r.left + r.width / 2);
      const dy = sr.top + y - (r.top + r.height / 2);
      const N = 22;
      const LAND = 0.72;
      const frames = Array.from({ length: N + 1 }, (_, i) => {
        const p = i / N;
        const e = easeInOutCubic(Math.min(1, p / LAND));
        const left = 1 - e;
        const after = Math.max(0, (p - LAND) / (1 - LAND));
        const wobble = after ? Math.sin(after * Math.PI * 2) * 2.4 * (1 - after) : 0;
        const size = lerp(0.1, 1, e) + 0.07 * Math.sin(Math.PI * e);
        return {
          opacity: Math.min(1, p * 9),
          transform: `translate(${(dx * left).toFixed(1)}px, ${(dy * left - 46 * Math.sin(Math.PI * e)).toFixed(1)}px) rotate(${(tag.lie + left * (dx > 0 ? 30 : -30) + wobble).toFixed(2)}deg) scale(${size.toFixed(3)})`,
        };
      });
      animate(tag, frames, { duration: T.fly, easing: 'linear', fill: 'none' });
      later(() => ctx.audio.sfx('paper'), T.fly * LAND - 60);
    }

    for (const b of balls) {
      // Open on press for mouse and touch (it feels instant); click covers keyboards and screen readers.
      ctx.listen(b.btn, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        b.pressed = performance.now();
        open(b, 'pointer');
      });
      ctx.listen(b.btn, 'click', (e) => { if (performance.now() - b.pressed > 800) open(b, e.detail === 0 ? 'key' : 'pointer'); });
    }

    await untilAbort(allOpen, signal);
    cancel(hintTimer);
    await ctx.sleep(T.outro);

    /* ---------------------------------------------------------------- the whole tree */
    stage.classList.add('is-blazing');
    levelTo = 1;
    stage.style.setProperty('--xt-lit', '1');
    ctx.audio.sfx('success');
    ctx.audio.playMusic('carol', { fade: 0.4, then: 'theme' });
    if (!reduced) {
      tween(1500, (p) => { wave = lerp(-0.15, 1.2, easeOutCubic(p)); }).then(() => { wave = -1; });
      const sr = stage.getBoundingClientRect();
      ctx.fx.sparkles({ x: sr.left + g.ox, y: sr.top + g.oy + g.k * 0.45, count: 30, radius: g.k * 0.42 });
    }
    withButton = true;
    const closing = addTag(t('xtree.outro', { n: total }), null, 'is-last');
    outroEl = closing.querySelector('.xt-tag__text');
    flyIn(closing, g.top.x, g.top.y);
    await ctx.sleep(T.cta - T.outro);
    await ctx.continueButton({ label: () => t('xtree.next') });
  },
};
