/**
 * Scene "archery": the opening moment of the gift film.
 *
 * A glossy heart floats in a dawn sky and a little bow waits lower-left with an arrow nocked and
 * already aimed at it. Pull the string back (drag away from the heart) and let go: the arrow flies,
 * the heart squashes and pops, a magenta flood grows out of it and turns into a letterboxed
 * "Happy Birthday" title card, which blooms into white-gold light before the player crossfades on.
 * The film's music starts with the shot.
 *
 * Input: drag on the bow (touch / mouse / pen), a tap on the heart, or Enter / Space, which draw
 * and shoot automatically. Reduced motion skips the flight and builds the title card with fades.
 *
 * All art (heart, bow, arrow, swash) is inline SVG drawn for this scene. No user text is shown here.
 */
import { h, fromHTML, clamp, vibrate, prefersReducedMotion, animate, abortError, easeOutCubic, easeInOutCubic } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/archery.js';

register(strings);

/* ------------------------------------------------------------------ bow geometry (SVG units)
   1 unit = 1 CSS px when the bow is drawn at its largest size (--ar-bow-size = BOW_UNITS px). */
const BOW_UNITS = 184;   // tip-to-tip height of the bow art
const BRACE = 32;        // grip to string at rest
const LIMB = 84;         // grip to string loop, measured along the bow
const ARROW = 151;       // nock notch to arrowhead point
const FULL_DRAW = 110;   // the furthest the string can be pulled
const FIRE_AT = 0.35;    // share of a full draw needed to shoot
const AIM_SWING = 0.6;   // how far (radians) a sideways drag may swing the aim

/* ------------------------------------------------------------------ timeline after release (ms) */
const TL = {
  music: 260,
  flight: 420,
  chime: 130,      // after impact
  inhale: 700,     // the heart swells a little…
  flood: 880,      // …then pops into the flood
  floodDur: 700,
  card: 1580,
  wish: 1660,
  happy: 1800,
  stagger: 180,
  swash: 2420,
  sub: 2660,
  bloom: 4900,
  bloomDur: 500,
};
const TL_REDUCED = {
  music: 260,
  hit: 160,
  chime: 140,
  card: 650,
  bars: 1150,
  wish: 1250,
  words: 1420,
  swash: 1700,
  sub: 1880,
  bloom: 4350,
  bloomDur: 520,
};

const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';
const EASE_SOFT = 'cubic-bezier(0.16, 1, 0.3, 1)';

let instances = 0;

/* ------------------------------------------------------------------ small maths */
const DEG = 180 / Math.PI;
const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
};
const cubicAt = (a, b, c, d, t) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
const quadAt = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
const quadSlope = (a, c, b, t) => 2 * (1 - t) * (c - a) + 2 * t * (b - c);
const fmt = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
const rand = (a, b) => a + Math.random() * (b - a);
/** Bowstring settling after a release or a short pull: overshoots, then rings out. */
const springOut = (t) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(19 * t));
const snapOut = (t) => (t >= 1 ? 1 : 1 - Math.exp(-13 * t) * Math.cos(30 * t));

/* ------------------------------------------------------------------ art (trusted markup, no user data) */

/** Plump heart, 200 x 186 box, point at the bottom. */
const HEART_D = 'M100 180C80 164 13 124 9 74C6 37 31 12 61 12C80 12 93 23 100 38C107 23 120 12 139 12C169 12 194 37 191 74C187 124 120 164 100 180Z';

/** Heart-shaped arrowhead, point at (0,0) facing +x, lobes towards the shaft. */
const HEAD_D = 'M0 0C-3 3-8 9-13 9C-17 9-19.5 6-19.5 3.4C-19.5 1.6-18.4 .4-17 0C-18.4-.4-19.5-1.6-19.5-3.4C-19.5-6-17-9-13-9C-8-9-3-3 0 0Z';

/** Gold underline: a long brush stroke that ties a small heart knot in the middle. */
const SWASH_D = 'M14 46C72 40 150 44 214 52C201 43 190 33 192 23C194 13 210 12 216 24C222 12 238 13 240 23C242 33 231 43 214 52C284 45 366 40 428 36';

function goldDefs(id) {
  return `<linearGradient id="${id}-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff0b8"/><stop offset="0.5" stop-color="#f7c457"/><stop offset="1" stop-color="#cf8a1d"/>
    </linearGradient>`;
}

function arrowDefs(id) {
  return `<linearGradient id="${id}-shaft" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f6d2a6"/><stop offset="0.45" stop-color="#bf7b43"/><stop offset="1" stop-color="#6c3719"/>
    </linearGradient>
    <linearGradient id="${id}-fa" x1="1" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#ffd0e0"/><stop offset="0.5" stop-color="#ff74a3"/><stop offset="1" stop-color="#e23f7e"/>
    </linearGradient>
    <linearGradient id="${id}-fb" x1="1" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7a1bf"/><stop offset="0.5" stop-color="#e4508a"/><stop offset="1" stop-color="#b9235f"/>
    </linearGradient>`;
}

/**
 * The arrow, point at (0,0) facing +x, nock notch at (-151, 0). Without its head (the arrow left
 * in the heart) the shaft runs on to the point, where it disappears into a small dimple.
 */
function arrowArt(id, head = true) {
  return `<g class="archery__arrow-art">
    ${head ? '' : `<ellipse cx="0" cy="0" rx="7.5" ry="6" fill="url(#${id}-dimple)"/>`}
    <rect x="-150" y="-1.6" width="${head ? 132 : 148}" height="3.2" rx="1.6" fill="url(#${id}-shaft)"/>
    <rect x="-116" y="-2.15" width="3" height="4.3" rx="1" fill="url(#${id}-gold)"/>
    <path d="M-124 -1.5C-129 -3.4-137 -8.6-144.5-10.6C-147.6-11.4-150-9.6-150-7.2L-150 -1.5Z" fill="url(#${id}-fa)"/>
    <path d="M-124 1.5C-129 3.4-137 8.6-144.5 10.6C-147.6 11.4-150 9.6-150 7.2L-150 1.5Z" fill="url(#${id}-fb)"/>
    <path d="M-131 -2.6l-4.6-4.4M-138 -2.4l-4.4-5.6M-144.6 -2.2l-2.6-6M-131 2.6l-4.6 4.4M-138 2.4l-4.4 5.6M-144.6 2.2l-2.6 6" stroke="#fff" stroke-opacity="0.5" stroke-width="0.6" stroke-linecap="round" fill="none"/>
    <rect x="-153" y="-2.4" width="6" height="4.8" rx="2" fill="#40200f"/>
    ${head ? `<rect x="-21.2" y="-2.3" width="4.6" height="4.6" rx="1" fill="#5a2d16"/>
    <path d="${HEAD_D}" fill="url(#${id}-gold)" stroke="#b5720f" stroke-width="0.5"/>
    <path d="M-16 -6.2C-13.4-7.6-9.8-7-7-4.6" stroke="#fffbe8" stroke-opacity="0.9" stroke-width="1.2" stroke-linecap="round" fill="none"/>` : ''}
  </g>`;
}

function heartMarkup(id) {
  return `<svg class="archery__heart-svg" viewBox="0 0 200 186" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="${id}-hb" cx="0.34" cy="0.27" r="0.92">
      <stop offset="0" stop-color="#ffb3cd"/><stop offset="0.34" stop-color="#ff6e9f"/><stop offset="0.7" stop-color="#e5307a"/><stop offset="1" stop-color="#b3155a"/>
    </radialGradient>
    <radialGradient id="${id}-hs" cx="0.4" cy="0.33" r="0.76">
      <stop offset="0.58" stop-color="#6e0031" stop-opacity="0"/><stop offset="1" stop-color="#6e0031" stop-opacity="0.36"/>
    </radialGradient>
    <linearGradient id="${id}-hr" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0.55" stop-color="#ffd6e5" stop-opacity="0"/><stop offset="1" stop-color="#ffd6e5" stop-opacity="0.42"/>
    </linearGradient>
    <radialGradient id="${id}-hg" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="0.6" stop-color="#fff" stop-opacity="0.85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-hw" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="${id}-hc"><path d="${HEART_D}"/></clipPath>
  </defs>
  <path d="${HEART_D}" fill="url(#${id}-hb)"/>
  <g clip-path="url(#${id}-hc)">
    <path d="${HEART_D}" fill="url(#${id}-hs)"/>
    <ellipse cx="86" cy="52" rx="78" ry="42" fill="url(#${id}-hw)" opacity="0.55"/>
    <path d="${HEART_D}" fill="none" stroke="url(#${id}-hr)" stroke-width="12"/>
  </g>
  <ellipse cx="50" cy="46" rx="18" ry="10.5" transform="rotate(-38 50 46)" fill="url(#${id}-hg)"/>
  <circle cx="73" cy="29" r="3.6" fill="#fff" opacity="0.8"/>
</svg>`;
}

function bowMarkup(id) {
  return `<svg class="archery__bow-svg" viewBox="-220 -220 440 440" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-wood" gradientUnits="userSpaceOnUse" x1="-50" y1="0" x2="16" y2="0">
      <stop offset="0" stop-color="#4a230f"/><stop offset="0.42" stop-color="#8b4c22"/><stop offset="0.8" stop-color="#c98948"/><stop offset="1" stop-color="#7a3f1b"/>
    </linearGradient>
    <linearGradient id="${id}-grip" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#5b1029"/><stop offset="0.55" stop-color="#a62c58"/><stop offset="1" stop-color="#6d1535"/>
    </linearGradient>
    ${goldDefs(id)}
    ${arrowDefs(id)}
  </defs>
  <g class="archery__rig">
    <path class="archery__limbs" fill="url(#${id}-wood)"/>
    <path class="archery__limbs-hi" fill="none" stroke="#f8d4a2" stroke-opacity="0.6" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="-5.6" y="-17" width="11.2" height="34" rx="4.4" fill="url(#${id}-grip)"/>
    <path d="M-5 -10.5l10-3.4M-5 -4.5l10-3.4M-5 1.5l10-3.4M-5 7.5l10-3.4M-5 13.5l10-3.4" stroke="#ffd3e2" stroke-opacity="0.4" stroke-width="0.9" fill="none"/>
    <rect x="-6.3" y="-19.6" width="12.6" height="3.2" rx="1.3" fill="url(#${id}-gold)"/>
    <rect x="-6.3" y="16.4" width="12.6" height="3.2" rx="1.3" fill="url(#${id}-gold)"/>
    <line class="archery__aim" x1="0" y1="0" x2="0" y2="0" stroke="#c4466f" stroke-width="1.7" stroke-linecap="round" stroke-dasharray="0.1 7.5" opacity="0"/>
    <g class="archery__nocked">${arrowArt(id)}</g>
    <polyline class="archery__string" fill="none" stroke="#6b3f33" stroke-opacity="0.85" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="archery__loop" r="2.3" fill="url(#${id}-gold)"/>
    <circle class="archery__loop" r="2.3" fill="url(#${id}-gold)"/>
  </g>
</svg>`;
}

/**
 * Arrow on its own: the flying one (with a speed trail), or the one stuck in the heart (head
 * buried, drawn over the heart so it reads from any angle the shot came from).
 */
function loneArrowMarkup(id, flying) {
  const x0 = flying ? -290 : -158;
  return `<svg class="archery__arrow-svg" viewBox="${x0} -16 ${4 - x0} 32" aria-hidden="true" focusable="false" data-x0="${x0}">
  <defs>${goldDefs(id)}${arrowDefs(id)}${flying ? `<linearGradient id="${id}-tr" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffa9c7" stop-opacity="0"/><stop offset="1" stop-color="#ffa9c7" stop-opacity="0.6"/>
    </linearGradient>` : `<radialGradient id="${id}-dimple" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#6e0832" stop-opacity="0.62"/><stop offset="0.55" stop-color="#9c1450" stop-opacity="0.26"/><stop offset="1" stop-color="#9c1450" stop-opacity="0"/>
    </radialGradient>`}</defs>
  ${flying ? `<rect class="archery__trail" x="-290" y="-1.1" width="138" height="2.2" rx="1.1" fill="url(#${id}-tr)"/>` : ''}
  ${arrowArt(id, flying)}
</svg>`;
}

function swashMarkup(id) {
  return `<svg class="archery__swash" viewBox="0 0 442 70" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-sw" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffe7a6"/><stop offset="0.5" stop-color="#ffcb52"/><stop offset="1" stop-color="#f4a63a"/>
    </linearGradient>
  </defs>
  <path class="archery__swash-path" d="${SWASH_D}" pathLength="1" fill="none" stroke="url(#${id}-sw)" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}

/* ------------------------------------------------------------------ bow limb outline */

/**
 * One limb as a tapered, filled outline. sign = -1 for the upper limb, +1 for the lower one.
 * `flex` (units) bends the tips back and in as the string is drawn.
 */
function limbShape(sign, flex) {
  const tx = -BRACE - 0.13 * flex;
  const ty = sign * (LIMB - 0.075 * flex);
  const p0 = [0, sign * 10];
  const p1 = [10 - 0.03 * flex, sign * 40];
  const p2 = [-7 - 0.08 * flex, ty - sign * 14];
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pts.push([cubicAt(p0[0], p1[0], p2[0], tx, t), cubicAt(p0[1], p1[1], p2[1], ty, t)]);
  }
  // recurve: carry on a little past the string loop, then flick forward
  const ex = tx - p2[0];
  const ey = ty - p2[1];
  const el = Math.hypot(ex, ey) || 1;
  const c = [tx + (ex / el) * 7, ty + (ey / el) * 7];
  const e = [c[0] + 6.5, c[1] + sign * 2.5];
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    pts.push([quadAt(tx, c[0], e[0], t), quadAt(ty, c[1], e[1], t)]);
  }
  const n = pts.length;
  const front = [];
  const back = [];
  const shine = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let nx = -(b[1] - a[1]);
    let ny = b[0] - a[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l; ny /= l;
    if (sign > 0) { nx = -nx; ny = -ny; }   // keep the normal on the bow's front (+x) side
    const w = i <= 14 ? 4.6 - (i / 14) * 2.6 : 2 - ((i - 14) / 5) * 1.1;
    front.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    back.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    if (i >= 2 && i <= 13) shine.push([pts[i][0] + nx * w * 0.42, pts[i][1] + ny * w * 0.42]);
  }
  back.reverse();
  return {
    outline: `M${front.map(fmt).join('L')}L${back.map(fmt).join('L')}Z`,
    shine: `M${shine.map(fmt).join('L')}`,
    loop: [tx, ty],
  };
}

/* ------------------------------------------------------------------ frame ticker */

/**
 * One rAF loop for everything that moves frame by frame. Tweens resolve true when finished and
 * false when cancelled; on abort the loop stops and nothing else runs.
 */
function createTicker(signal) {
  const jobs = new Set();
  const once = new Set();
  let raf = 0;
  const loop = (now) => {
    raf = 0;
    if (signal.aborted) return;
    for (const job of [...jobs]) if (!job(now)) jobs.delete(job);
    const fns = [...once];
    once.clear();
    for (const fn of fns) fn(now);
    if (jobs.size || once.size) raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && !signal.aborted) raf = requestAnimationFrame(loop); };
  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    jobs.clear();
    once.clear();
  };
  signal.addEventListener('abort', stop, { once: true });
  return {
    request(fn) { once.add(fn); kick(); },
    tween(duration, onUpdate) {
      let done = null;
      let t0 = -1;
      const promise = new Promise((resolve) => { done = resolve; });
      const job = (now) => {
        if (t0 < 0) t0 = now;
        const k = duration > 0 ? Math.min(1, (now - t0) / duration) : 1;
        onUpdate(k);
        if (k >= 1) { done(true); return false; }
        return true;
      };
      jobs.add(job);
      kick();
      promise.cancel = () => { if (jobs.delete(job)) done(false); };
      return promise;
    },
    stop,
  };
}

/** Resolve with `promise`, or reject with an AbortError as soon as the scene is torn down. */
function guarded(promise, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); },
      (err) => { signal.removeEventListener('abort', onAbort); reject(err); });
  });
}

/* ------------------------------------------------------------------ the scene */

export default {
  id: 'archery',
  backdrop: 'dawn',
  chrome: 'light',

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const uid = `archery${++instances}`;
    const ticker = createTicker(signal);
    ctx.cleanup(ticker.stop);
    const guard = (p) => guarded(p, signal);
    const timers = new Set();
    const later = (ms, fn) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return () => { clearTimeout(id); timers.delete(id); };
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---------------------------------------------------------------- build */
    const world = h('div', { class: 'archery__world' });
    const motes = h('div', { class: 'archery__motes', attrs: { 'aria-hidden': 'true' } });
    for (let i = 0; i < 11; i++) {
      const size = rand(4, 11);
      const mote = h('span', { class: ['archery__mote', i % 3 === 0 && 'is-gold'] });
      mote.style.left = `${rand(4, 96).toFixed(1)}%`;
      mote.style.top = `${rand(12, 94).toFixed(1)}%`;
      mote.style.width = `${size.toFixed(1)}px`;
      mote.style.height = `${size.toFixed(1)}px`;
      mote.style.setProperty('--dx', `${rand(-34, 34).toFixed(0)}px`);
      mote.style.setProperty('--dy', `${(-rand(40, 130)).toFixed(0)}px`);
      mote.style.setProperty('--dur', `${rand(7, 14).toFixed(1)}s`);
      mote.style.setProperty('--delay', `${(-rand(0, 8)).toFixed(1)}s`);
      mote.style.setProperty('--o1', rand(0.25, 0.5).toFixed(2));
      mote.style.setProperty('--o2', rand(0.55, 0.9).toFixed(2));
      motes.appendChild(mote);
    }
    const glow = h('div', { class: 'archery__glow', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'archery__glow-core' }));

    const heartSvg = fromHTML(heartMarkup(`${uid}h`));
    const stuckSvg = fromHTML(loneArrowMarkup(`${uid}s`, false));
    const stuckWobble = h('span', { class: 'archery__stuck-wobble' }, stuckSvg);
    const stuck = h('span', { class: 'archery__stuck', attrs: { 'aria-hidden': 'true' } }, stuckWobble);
    const squash = h('span', { class: 'archery__heart-squash' }, heartSvg, stuck);
    const bob = h('span', { class: 'archery__heart-bob' }, squash);
    const heartIn = h('span', { class: 'archery__heart-in' }, bob);
    const heartBtn = h('button', { class: 'archery__heart', type: 'button', attrs: { tabindex: '-1' } }, heartIn);
    const pulse = h('div', { class: 'archery__pulse', attrs: { 'aria-hidden': 'true' } });

    const bowSvg = fromHTML(bowMarkup(`${uid}b`));
    const bowIn = h('span', { class: 'archery__bow-in' }, h('span', { class: 'archery__bow-shadow' }), bowSvg);
    const bowBtn = h('button', { class: 'archery__bow', type: 'button' }, bowIn);
    const ruler = h('span', { class: 'archery__ruler', attrs: { 'aria-hidden': 'true' } });
    const anchor = h('span', { class: 'archery__anchor', attrs: { 'aria-hidden': 'true' } });

    const flightSvg = fromHTML(loneArrowMarkup(`${uid}f`, true));
    const flight = h('div', { class: 'archery__flight', attrs: { 'aria-hidden': 'true' } }, flightSvg);
    const trail = flightSvg.querySelector('.archery__trail');

    const eyebrow = h('p', { class: 'archery__eyebrow' });
    const hint = h('p', { class: 'archery__hint' });
    world.append(motes, glow, bowBtn, flight, heartBtn, pulse, eyebrow, hint, ruler, anchor);

    const wish = h('p', { class: 'archery__wish' });
    const word1 = h('span', { class: 'archery__word' });
    const word2 = h('span', { class: 'archery__word' });
    const title = h('h2', { class: 'archery__title' },
      h('span', { class: 'archery__line' }, word1),
      h('span', { class: 'archery__line' }, word2));
    const swash = fromHTML(swashMarkup(`${uid}w`));
    const swashPath = swash.querySelector('.archery__swash-path');
    const sub = h('p', { class: 'archery__sub' });
    const cardBg = h('div', { class: 'archery__card-bg', attrs: { 'aria-hidden': 'true' } },
      h('div', { class: 'archery__card-grid' }),
      h('div', { class: 'archery__card-blob is-a' }),
      h('div', { class: 'archery__card-blob is-b' }));
    const content = h('div', { class: 'archery__card-content' }, wish, title, swash, sub);
    const card = h('div', { class: 'archery__card' }, cardBg, content);
    const wave = h('div', { class: 'archery__wave', attrs: { 'aria-hidden': 'true' } });
    const barTop = h('div', { class: 'archery__bar is-top', attrs: { 'aria-hidden': 'true' } });
    const barBottom = h('div', { class: 'archery__bar is-bottom', attrs: { 'aria-hidden': 'true' } });
    const bloom = h('div', { class: 'archery__bloom', attrs: { 'aria-hidden': 'true' } });
    stage.append(world, card, wave, barTop, barBottom, bloom);

    /* ---------------------------------------------------------------- text */
    let hintKey = 'archery.hint';
    const renderText = () => {
      eyebrow.textContent = ctx.t('archery.eyebrow');
      hint.textContent = ctx.t(hintKey);
      bowBtn.setAttribute('aria-label', ctx.t('archery.bowAria'));
      heartBtn.setAttribute('aria-label', ctx.t('archery.heartAria'));
      wish.textContent = ctx.t('archery.wish');
      word1.textContent = ctx.t('archery.happy');
      word2.textContent = ctx.t('archery.birthday');
      sub.textContent = ctx.t('archery.sub');
    };
    renderText();

    /** Keep the giant title inside the frame: shrink it if a line is too wide or the block too tall. */
    const fitTitle = () => {
      title.style.setProperty('--ar-fit', '1');
      const availW = content.clientWidth - 44;
      const widest = Math.max(word1.offsetWidth, word2.offsetWidth);
      let fit = widest > availW && widest > 0 ? availW / widest : 1;
      title.style.setProperty('--ar-fit', fit.toFixed(3));
      const room = barRoom();
      const used = sub.offsetTop + sub.offsetHeight - wish.offsetTop;
      if (used > room && title.offsetHeight > 0) {
        fit *= Math.max(0.55, 1 - (used - room) / title.offsetHeight);
        title.style.setProperty('--ar-fit', fit.toFixed(3));
      }
    };
    const barRoom = () => content.clientHeight - 2 * barTop.offsetHeight - 24;
    ctx.onLang(() => { renderText(); fitTitle(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!signal.aborted) fitTitle(); });

    /* ---------------------------------------------------------------- geometry + drawing */
    const rig = bowSvg.querySelector('.archery__rig');
    const limbsPath = bowSvg.querySelector('.archery__limbs');
    const limbsShine = bowSvg.querySelector('.archery__limbs-hi');
    const loops = bowSvg.querySelectorAll('.archery__loop');
    const bowString = bowSvg.querySelector('.archery__string');
    const nocked = bowSvg.querySelector('.archery__nocked');
    const aimLine = bowSvg.querySelector('.archery__aim');

    const geo = { s: 1, gx: 0, gy: 0, hx: 0, hy: 0, nx: 0, ny: 0, base: 0, maxPx: FULL_DRAW };
    const pose = { pull: 0, aim: 0, kick: 0, arrow: true };

    const sizeLoneArrow = (svg) => {
      const x0 = Number(svg.dataset.x0);
      svg.style.width = `${((4 - x0) * geo.s).toFixed(2)}px`;
      svg.style.height = `${(32 * geo.s).toFixed(2)}px`;
      svg.style.left = `${(x0 * geo.s).toFixed(2)}px`;
      svg.style.top = `${(-16 * geo.s).toFixed(2)}px`;
    };

    function measure() {
      geo.s = (ruler.offsetWidth || BOW_UNITS) / BOW_UNITS;
      geo.gx = bowBtn.offsetLeft;
      geo.gy = bowBtn.offsetTop;
      geo.hx = heartBtn.offsetLeft;
      geo.hy = heartBtn.offsetTop - heartBtn.offsetHeight * 0.04;
      geo.base = Math.atan2(geo.hy - geo.gy, geo.hx - geo.gx);
      geo.maxPx = FULL_DRAW * geo.s;
      geo.nx = geo.gx - Math.cos(geo.base) * BRACE * geo.s;
      geo.ny = geo.gy - Math.sin(geo.base) * BRACE * geo.s;
      anchor.style.left = `${geo.nx.toFixed(1)}px`;
      anchor.style.top = `${geo.ny.toFixed(1)}px`;
      sizeLoneArrow(flightSvg);
      sizeLoneArrow(stuckSvg);
    }

    function render() {
      const p = pose.pull;
      const flex = Math.max(0, p);
      const top = limbShape(-1, flex);
      const bottom = limbShape(1, flex);
      limbsPath.setAttribute('d', top.outline + bottom.outline);
      limbsShine.setAttribute('d', top.shine + bottom.shine);
      loops[0].setAttribute('cx', top.loop[0].toFixed(1));
      loops[0].setAttribute('cy', top.loop[1].toFixed(1));
      loops[1].setAttribute('cx', bottom.loop[0].toFixed(1));
      loops[1].setAttribute('cy', bottom.loop[1].toFixed(1));
      bowString.setAttribute('points', `${fmt(top.loop)} ${(-BRACE - p).toFixed(1)} 0 ${fmt(bottom.loop)}`);
      nocked.setAttribute('transform', `translate(${(ARROW - BRACE - p).toFixed(1)} 0)`);
      nocked.style.visibility = pose.arrow ? '' : 'hidden';
      // a dotted aim guide grows out of the arrowhead as the string is drawn; the heart's glow swells
      const draw = clamp(p / FULL_DRAW, 0, 1);
      const tip = ARROW - BRACE - p + 9;
      aimLine.setAttribute('x1', tip.toFixed(1));
      aimLine.setAttribute('x2', (tip + 40 + 150 * draw).toFixed(1));
      aimLine.setAttribute('opacity', (pose.arrow ? 0.6 * draw : 0).toFixed(3));
      glow.style.scale = (1 + 0.14 * draw).toFixed(3);
      rig.setAttribute('transform', `rotate(${(pose.aim * DEG).toFixed(2)}) translate(${pose.kick.toFixed(2)} 0)`);
    }

    measure();
    pose.aim = geo.base;
    render();

    /* ---------------------------------------------------------------- interaction */
    let state = 'idle';        // idle -> pulling | auto -> released
    let drag = null;
    let atFull = false;
    let spring = null;
    let resolveShot = null;
    const shotPromise = new Promise((resolve) => { resolveShot = resolve; });

    let removeGesture = null;
    let cancelIdle = null;
    let cancelHintReset = null;
    const dismissGesture = () => { if (removeGesture) { removeGesture(); removeGesture = null; } };
    const armIdle = (ms = 4000) => {
      if (cancelIdle) cancelIdle();
      cancelIdle = later(ms, () => {
        cancelIdle = null;
        if (state !== 'idle') return;
        if (!removeGesture) {
          removeGesture = ctx.gestureHint(anchor, 'drag');
          // the shared ring drags down-left; turn it so it pulls straight away from the heart
          const ring = stage.lastElementChild;
          if (ring && ring.classList.contains('film-gesture')) ring.style.rotate = `${(geo.base * DEG + 180 - 139).toFixed(1)}deg`;
        }
        // Still untouched a little later: draw and shoot by itself so nobody gets stuck on the first screen.
        cancelIdle = later(3500, () => { cancelIdle = null; if (state === 'idle') autoShoot(); });
      });
    };
    ctx.cleanup(dismissGesture);

    // the latest request always wins; each swap fades out from wherever the hint currently is
    let hintToken = 0;
    let hintWant = hintKey;
    const swapHint = (key) => {
      const token = ++hintToken;
      hintWant = key;
      animate(hint, [{ opacity: getComputedStyle(hint).opacity }, { opacity: 0 }], { duration: 140, easing: 'ease-in' }).then(() => {
        if (token !== hintToken || state === 'released') return;
        hintKey = key;
        hint.textContent = ctx.t(key);
        animate(hint, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
        if (key === 'archery.further' && !reduced) {
          animate(hint, [
            { transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
            { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' },
          ], { duration: 460, easing: 'ease-out' });
        }
      });
    };
    const showFurther = () => {
      swapHint('archery.further');
      if (cancelHintReset) cancelHintReset();
      cancelHintReset = later(2600, () => { cancelHintReset = null; if (state === 'idle' && hintWant !== 'archery.hint') swapHint('archery.hint'); });
    };

    const warmAudio = () => {
      try {
        ctx.audio.unlock();
        const p = ctx.audio.preload('theme');
        if (p && p.catch) p.catch(() => {});
      } catch { /* sound is a bonus */ }
    };

    const springBack = () => {
      const p0 = pose.pull;
      const a0 = pose.aim;
      if (Math.abs(p0) < 0.5 && Math.abs(angleDiff(a0, geo.base)) < 0.002) {
        pose.pull = 0; pose.aim = geo.base; render();
        return;
      }
      const tw = ticker.tween(reduced ? 220 : 680, (k) => {
        const e = reduced ? easeOutCubic(k) : springOut(k);
        pose.pull = Math.max(-10, p0 * (1 - e));
        pose.aim = a0 + angleDiff(geo.base, a0) * easeOutCubic(k);
        render();
      });
      spring = tw;
      tw.then(() => { if (spring === tw) spring = null; });
    };

    const release = () => {
      if (state === 'released') return;
      state = 'released';
      drag = null;
      stage.classList.remove('is-pulling');
      if (cancelIdle) { cancelIdle(); cancelIdle = null; }
      if (cancelHintReset) { cancelHintReset(); cancelHintReset = null; }
      dismissGesture();
      resolveShot({ pull: pose.pull, aim: pose.aim });
    };

    const autoShoot = async () => {
      if (state !== 'idle') return;
      state = 'auto';
      warmAudio();
      if (spring) { spring.cancel(); spring = null; }
      if (cancelIdle) { cancelIdle(); cancelIdle = null; }
      dismissGesture();
      if (reduced) {
        pose.pull = FULL_DRAW; pose.aim = geo.base; render();
        release();
        return;
      }
      const p0 = Math.max(0, pose.pull);
      const a0 = pose.aim;
      try {
        await guard(ticker.tween(560, (k) => {
          const e = easeInOutCubic(k);
          pose.pull = p0 + (FULL_DRAW - p0) * e;
          pose.aim = a0 + angleDiff(geo.base, a0) * e;
          render();
        }));
        vibrate(8);
        await ctx.sleep(150);
      } catch { return; }
      release();
    };

    let worldRect = null;
    const local = (e) => ({ x: e.clientX - worldRect.left, y: e.clientY - worldRect.top });

    ctx.listen(bowBtn, 'pointerdown', (e) => {
      if (state !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      warmAudio();
      try { bowBtn.setPointerCapture(e.pointerId); } catch { /* synthetic or already gone */ }
      if (spring) { spring.cancel(); spring = null; }
      if (cancelIdle) { cancelIdle(); cancelIdle = null; }
      dismissGesture();
      worldRect = world.getBoundingClientRect();
      const at = local(e);
      drag = { id: e.pointerId, x0: at.x, y0: at.y, pull0: Math.max(0, pose.pull) * geo.s };
      state = 'pulling';
      atFull = false;
      stage.classList.add('is-pulling');
      if (hintWant !== 'archery.hint') swapHint('archery.hint');
    });

    ctx.listen(bowBtn, 'pointermove', (e) => {
      if (state !== 'pulling' || !drag || e.pointerId !== drag.id) return;
      const at = local(e);
      const dx = at.x - drag.x0;
      const dy = at.y - drag.y0;
      const cos = Math.cos(geo.base);
      const sin = Math.sin(geo.base);
      const pullPx = clamp(drag.pull0 - (dx * cos + dy * sin), 0, geo.maxPx);
      // aim from where the nock "is" (under the finger) towards the heart
      const vx = geo.nx - cos * drag.pull0 + dx;
      const vy = geo.ny - sin * drag.pull0 + dy;
      const ahead = (geo.hx - vx) * cos + (geo.hy - vy) * sin;
      if (ahead > 40) {
        const dev = angleDiff(Math.atan2(geo.hy - vy, geo.hx - vx), geo.base);
        pose.aim = geo.base + clamp(dev, -AIM_SWING, AIM_SWING);
      }
      pose.pull = pullPx / geo.s;
      if (pullPx >= geo.maxPx - 0.5) {
        if (!atFull) { atFull = true; vibrate(8); }
      } else if (pullPx < geo.maxPx * 0.9) atFull = false;
      ticker.request(render);
    });

    const endDrag = (e, cancelled) => {
      if (state !== 'pulling' || !drag || e.pointerId !== drag.id) return;
      if (!cancelled && pose.pull >= FULL_DRAW * FIRE_AT) { release(); return; }
      drag = null;
      state = 'idle';
      stage.classList.remove('is-pulling');
      springBack();
      if (!cancelled) showFurther();
      armIdle();
    };
    ctx.listen(bowBtn, 'pointerup', (e) => endDrag(e, false));
    ctx.listen(bowBtn, 'pointercancel', (e) => endDrag(e, true));
    ctx.listen(bowBtn, 'lostpointercapture', (e) => endDrag(e, true));
    ctx.listen(bowBtn, 'contextmenu', (e) => e.preventDefault());
    // keyboard and assistive-tech activation arrive as clicks without a pointer (detail 0)
    ctx.listen(bowBtn, 'click', (e) => { if (e.detail === 0) autoShoot(); });
    ctx.listen(heartBtn, 'click', () => autoShoot());
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      const active = document.activeElement;
      if (active === bowBtn || active === heartBtn) return;             // their click handles it
      if (active && active !== document.body && !stage.contains(active)) return;   // e.g. the mute button
      e.preventDefault();
      autoShoot();
    });

    ctx.listen(window, 'resize', () => {
      measure();
      if (state === 'idle') { pose.aim = geo.base; render(); }
      fitTitle();
    });

    /* ---------------------------------------------------------------- intro */
    if (ctx.audio.isUnlocked && ctx.audio.isUnlocked()) warmAudio();
    animate(motes, [{ opacity: 0 }, { opacity: 1 }], { duration: 1600, delay: 200, easing: 'ease-out' });
    animate(heartIn, [{ opacity: 0, transform: 'translateY(26px) scale(0.88)' }, { opacity: 1, transform: 'none' }], { duration: 950, delay: 100, easing: EASE_SOFT });
    animate(glow, [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: 1200, delay: 180, easing: EASE_OUT });
    animate(bowIn, [{ opacity: 0, transform: 'scale(0.82) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 820, delay: 300, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    animate(eyebrow, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: 420, easing: EASE_OUT });
    animate(hint, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 780, easing: EASE_OUT });
    armIdle(4000);

    /* ---------------------------------------------------------------- the shot */
    const shot = await guard(shotPromise);
    if (reduced) await playReduced(shot);
    else await playFull(shot);

    /* ================================================================ helpers for the shot */

    function startMusic() {
      try {
        const p = ctx.audio.playMusic('theme');
        if (p && p.catch) p.catch(() => {});
      } catch { /* ignore */ }
    }

    function heartTarget() {
      const r = heartSvg.getBoundingClientRect();
      const wr = world.getBoundingClientRect();
      return { x: r.left - wr.left + r.width * 0.5, y: r.top - wr.top + r.height * 0.46, w: r.width, h: r.height, wr };
    }

    function fadeOutIntroText() {
      hintToken++;   // drop any hint swap still in flight
      for (const el of [eyebrow, hint]) animate(el, [{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 260, easing: 'ease-out', essential: true });
    }

    /** Put the arrow in the heart (inside the squash layer, over the heart art) with its buried tip at x,y. */
    function lodgeArrow(x, y, angle, wr) {
      const sr = squash.getBoundingClientRect();
      stuck.style.left = `${(x - (sr.left - wr.left)).toFixed(1)}px`;
      stuck.style.top = `${(y - (sr.top - wr.top)).toFixed(1)}px`;
      stuck.style.transform = `rotate(${angle.toFixed(4)}rad)`;
      stuck.style.visibility = 'visible';
    }

    function burst(to) {
      const vx = to.wr.left + to.x;
      const vy = to.wr.top + to.y;
      // light pinks and gold stay luminous over the magenta card and the dark letterbox alike
      ctx.fx.hearts({ x: vx, y: vy, count: 12, colors: ['#ff8fb4', '#ffb8cf', '#ffd47e', '#ff79a6'] });
      ctx.fx.sparkles({ x: vx, y: vy, count: 18, radius: Math.max(80, to.w * 0.75) });
    }

    function snapString(p0) {
      return ticker.tween(480, (k) => {
        pose.pull = Math.max(-12, p0 * (1 - snapOut(k)));
        pose.kick = 5 * Math.sin(Math.PI * Math.min(1, k / 0.4)) * (1 - k);
        render();
      });
    }

    function fly(from, to) {
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      // the curve leaves along the bow's aim and homes in on the heart's centre, lifted a touch for an arc
      const lift = Math.min(56, Math.abs(dx) * 0.12 + 6);
      const cx = from.x + Math.cos(from.angle) * dist * 0.5;
      const cy = from.y + Math.sin(from.angle) * dist * 0.5 - lift;
      const ex = to.x;
      const ey = to.y;
      const end = { x: ex, y: ey, angle: from.angle };
      flight.style.transform = `translate(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px) rotate(${from.angle.toFixed(4)}rad)`;
      if (trail) trail.style.opacity = '0';
      flight.style.visibility = 'visible';
      const tw = ticker.tween(TL.flight, (k) => {
        const u = 0.25 * k + 0.75 * k * k;
        const x = quadAt(from.x, cx, ex, u);
        const y = quadAt(from.y, cy, ey, u);
        let ang = Math.atan2(quadSlope(from.y, cy, ey, u), quadSlope(from.x, cx, ex, u));
        if (k < 0.25) ang = from.angle + angleDiff(ang, from.angle) * easeOutCubic(k / 0.25);
        const stretch = 1 + 0.16 * Math.sin(Math.PI * k);
        flight.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${ang.toFixed(4)}rad) scaleX(${stretch.toFixed(3)})`;
        if (trail) trail.style.opacity = (0.75 * Math.sin(Math.PI * Math.min(1, k * 1.12))).toFixed(3);
        end.x = x; end.y = y; end.angle = ang;
      });
      return tw.then(() => end);
    }

    function impact(to, end) {
      flight.style.visibility = 'hidden';
      lodgeArrow(end.x, end.y, end.angle, to.wr);
      ctx.audio.sfx('thud');
      later(TL.chime, () => ctx.audio.sfx('chime'));
      burst(to);
      animate(squash, [
        { transform: 'scale(1, 1)' },
        { transform: 'scale(1.17, 0.85)', offset: 0.14 },
        { transform: 'scale(0.9, 1.12)', offset: 0.38 },
        { transform: 'scale(1.07, 0.96)', offset: 0.62 },
        { transform: 'scale(0.98, 1.02)', offset: 0.82 },
        { transform: 'scale(1, 1)' },
      ], { duration: 540, easing: 'ease-out' });
      animate(stuckWobble, [
        { transform: 'rotate(0deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(-3.4deg)' },
        { transform: 'rotate(2.4deg)' }, { transform: 'rotate(-1.4deg)' }, { transform: 'rotate(0deg)' },
      ], { duration: 420, easing: 'ease-out' });
      pulse.style.left = `${to.x.toFixed(1)}px`;
      pulse.style.top = `${to.y.toFixed(1)}px`;
      animate(pulse, [{ opacity: 0.95, transform: 'scale(0.35)' }, { opacity: 0, transform: 'scale(2.5)' }], { duration: 680, easing: EASE_OUT });
      animate(glow, [{ transform: 'scale(1)' }, { transform: 'scale(1.28)', offset: 0.3 }, { transform: 'scale(1.12)' }], { duration: 700, easing: 'ease-out' });
      animate(world, [
        { transform: 'translate(0, 0)' },
        { transform: 'translate(-6px, 4px)', offset: 0.15 },
        { transform: 'translate(5px, -4px)', offset: 0.35 },
        { transform: 'translate(-3px, 2px)', offset: 0.6 },
        { transform: 'translate(2px, -1px)', offset: 0.8 },
        { transform: 'translate(0, 0)' },
      ], { duration: 360, easing: 'linear' });
    }

    /** The heart (and the arrow in it) bursts: a last swell, then gone, as the flood rings out of it. */
    function popHeart() {
      animate(heartIn, [
        { transform: 'scale(1.1)', opacity: 1 },
        { transform: 'scale(1.2)', opacity: 1, offset: 0.4 },
        { transform: 'scale(1.3)', opacity: 0 },
      ], { duration: 200, easing: 'ease-out' });
      animate(glow, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    }

    /** The flood: a clip-path circle opening out of the heart, with a soft light ring riding its edge.
        Both are set from the same frame so the ring never drifts off the edge. */
    function startFlood(to) {
      fitTitle();
      const W = stage.clientWidth;
      const H = stage.clientHeight;
      const R = Math.hypot(Math.max(to.x, W - to.x), Math.max(to.y, H - to.y)) + 24;
      const at = `at ${to.x.toFixed(1)}px ${to.y.toFixed(1)}px`;
      card.style.clipPath = `circle(0px ${at})`;
      card.style.visibility = 'visible';
      card.classList.add('is-on');
      wave.style.left = `${to.x.toFixed(1)}px`;
      wave.style.top = `${to.y.toFixed(1)}px`;
      const ringR = wave.offsetWidth / 2 || 200;
      return ticker.tween(TL.floodDur, (k) => {
        const e = easeInOutCubic(k);
        card.style.clipPath = `circle(${(R * e).toFixed(1)}px ${at})`;
        wave.style.transform = `scale(${Math.max(0.001, (R * e) / ringR).toFixed(4)})`;
        // the light rim is brightest while the disc is small (the burst), then thins out
        wave.style.opacity = (clamp(k / 0.05, 0, 1) * (1 - 0.82 * e)).toFixed(3);
      }).then((done) => {
        if (!done) return;
        card.style.clipPath = 'none';
        wave.style.opacity = '0';
      });
    }

    function barsIn() {
      ctx.setChrome('dark');
      barTop.style.visibility = 'visible';
      barBottom.style.visibility = 'visible';
      animate(barTop, [{ transform: 'translateY(-101%)' }, { transform: 'translateY(0)' }], { duration: 600, easing: EASE_OUT });
      animate(barBottom, [{ transform: 'translateY(101%)' }, { transform: 'translateY(0)' }], { duration: 600, easing: EASE_OUT });
    }

    function barsOut() {
      animate(barTop, [{ transform: 'translateY(0)' }, { transform: 'translateY(-101%)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)' });
      animate(barBottom, [{ transform: 'translateY(0)' }, { transform: 'translateY(101%)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 0.75, 0.2)' });
    }

    function fadeUp(el, duration = 600) {
      return animate(el, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration, easing: EASE_OUT });
    }

    function wordIn(el) {
      return animate(el, [
        { opacity: 0, transform: 'translateY(0.36em) scale(0.96)', filter: 'blur(14px)' },
        { opacity: 1, transform: 'none', filter: 'blur(0px)' },
      ], { duration: 780, easing: EASE_SOFT }).then(() => { el.style.filter = ''; });
    }

    function bloomScale() {
      // the bloom is opaque out to about half of its 120px radius
      return Math.hypot(stage.clientWidth / 2, stage.clientHeight / 2) / 58 + 0.6;
    }

    /* ================================================================ full motion */
    async function playFull({ pull }) {
      const t0 = performance.now();
      const at = (ms) => ctx.sleep(Math.max(0, t0 + ms - performance.now()));
      ctx.audio.sfx('twang');
      later(TL.music, startMusic);
      fadeOutIntroText();
      bob.style.animationPlayState = 'paused';

      const ca = Math.cos(pose.aim);
      const sa = Math.sin(pose.aim);
      const tipLocal = (ARROW - BRACE - pull) * geo.s;
      const from = { x: geo.gx + ca * tipLocal, y: geo.gy + sa * tipLocal, angle: pose.aim };
      const to = heartTarget();
      pose.arrow = false;
      render();
      snapString(pull);
      const end = await guard(fly(from, to));

      impact(to, end);
      await at(TL.inhale);
      animate(heartIn, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }], { duration: TL.flood - TL.inhale, easing: 'ease-in' });
      await at(TL.flood);
      popHeart();
      await guard(startFlood(to));
      card.style.clipPath = 'none';
      world.style.visibility = 'hidden';

      await at(TL.card);
      barsIn();
      animate(cardBg, [{ transform: 'scale(1)' }, { transform: 'scale(1.06) translate(-0.8%, -0.6%)' }], { duration: 4200, easing: 'linear' });
      await at(TL.wish);
      fadeUp(wish, 560);
      await at(TL.happy);
      wordIn(word1);
      await at(TL.happy + TL.stagger);
      wordIn(word2);
      await at(TL.swash);
      swashPath.style.opacity = '1';
      animate(swashPath, [{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }], { duration: 700, easing: 'cubic-bezier(0.55, 0.05, 0.3, 1)' });
      await at(TL.sub);
      fadeUp(sub, 640);

      await at(TL.bloom);
      barsOut();
      animate(bloom, [{ opacity: 0.35, transform: 'scale(0.05)' }, { opacity: 1, transform: `scale(${bloomScale().toFixed(2)})` }], { duration: TL.bloomDur, easing: 'cubic-bezier(0.42, 0.02, 0.7, 0.4)' });
      await at(TL.bloom + 200);
      ctx.setChrome('light');
      await at(TL.bloom + TL.bloomDur + 60);
    }

    /* ================================================================ reduced motion */
    async function playReduced() {
      const t0 = performance.now();
      const at = (ms) => ctx.sleep(Math.max(0, t0 + ms - performance.now()));
      const fade = (el, from, to, duration = 420) => animate(el, [{ opacity: from }, { opacity: to }], { duration, easing: 'ease-out', essential: true });
      ctx.audio.sfx('twang');
      later(TL_REDUCED.music, startMusic);
      fadeOutIntroText();
      pose.arrow = false;
      pose.pull = 0;
      render();

      await at(TL_REDUCED.hit);
      const to = heartTarget();
      lodgeArrow(to.x, to.y, geo.base, to.wr);
      fade(stuck, 0, 1, 240);
      ctx.audio.sfx('thud');
      later(TL_REDUCED.chime, () => ctx.audio.sfx('chime'));
      burst(to);

      await at(TL_REDUCED.card);
      fitTitle();
      card.style.visibility = 'visible';
      await guard(fade(card, 0, 1, 520));
      world.style.visibility = 'hidden';

      await at(TL_REDUCED.bars);
      ctx.setChrome('dark');
      for (const bar of [barTop, barBottom]) { bar.style.transform = 'none'; bar.style.visibility = 'visible'; fade(bar, 0, 1, 400); }
      await at(TL_REDUCED.wish);
      fade(wish, 0, 1, 450);
      await at(TL_REDUCED.words);
      fade(word1, 0, 1, 450);
      fade(word2, 0, 1, 450);
      await at(TL_REDUCED.swash);
      swashPath.style.strokeDashoffset = '0';
      swashPath.style.opacity = '1';
      fade(swash, 0, 1, 450);
      await at(TL_REDUCED.sub);
      fade(sub, 0, 1, 450);

      await at(TL_REDUCED.bloom);
      for (const bar of [barTop, barBottom]) fade(bar, 1, 0, 360);
      bloom.style.transform = `scale(${bloomScale().toFixed(2)})`;
      fade(bloom, 0, 1, TL_REDUCED.bloomDur);
      await at(TL_REDUCED.bloom + 200);
      ctx.setChrome('light');
      await at(TL_REDUCED.bloom + TL_REDUCED.bloomDur + 60);
    }
  },
};
