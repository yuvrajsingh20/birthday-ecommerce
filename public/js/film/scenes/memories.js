/**
 * Scene "memories": a walk down memory lane.
 *
 * A string of warm fairy lights sags gently across the screen and the gift's photos (1-8) hang
 * from it as polaroids, each held by a little wooden clothespin. The photos form a carousel on
 * the wire: the current one hangs in the middle at full size; its neighbours hang further along
 * the wire, smaller and dimmer, and everything slides along the wire as the viewer moves. With
 * 3+ photos the carousel loops (neighbours on both sides, endless auto-advance); with 2 it stops
 * at the ends.
 *
 * Sequence: title and subtitle rise in; the wire fades in and the bulbs switch on in a ripple
 * from the middle (~0.3 s); the polaroids drop onto the wire one by one (from ~0.56 s), swing,
 * settle, and their photos "develop". Every 4.5 s (down to 3.2 s with 6-8 photos, so the button is
 * not held back for long) the next photo slides into the middle until the viewer swipes/drags,
 * clicks a side photo or a dot, uses the arrow keys or the wheel; after that it only moves when
 * asked. Once every photo has been in the middle, "Keep going ✨" appears 1.1 s later under the
 * dots and ends the scene. One photo: no dots, no auto-advance, the button appears after 2.5 s.
 * Safety net: if the viewer stops the slideshow and then idles, a swipe hint shows after 5 s and
 * the button after 15 s, so nobody gets stuck.
 *
 * Motion: one rAF loop, running only while something moves, drives the carousel position with a
 * spring and a small pendulum per polaroid that is excited by the acceleration of its hanging
 * point, so photos swing as they slide and settle by themselves. The idle sway, bulb twinkle and
 * photo developing are CSS. Reduced motion: no swinging, sway, twinkle or drop; moves are
 * instant with a short cross-fade (dragging still follows the finger).
 *
 * User text (captions) is only ever inserted with textContent.
 */
import { h, fromHTML, animate, clamp, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { MAX_PHOTOS } from '../../core/limits.js';
import strings from '../../i18n/scenes/memories.js';

register(strings);

const DEVANAGARI = /[ऀ-ॿ]/;

/** Timings in ms. */
const T = {
  bulbs: 300,        // the first bulbs switch on
  bulbStep: 60,      // ripple outwards, per bulb
  drop: 560,         // the first polaroid drops onto the wire
  dropStep: 120,     // between polaroids
  dropDur: 950,
  develop: 260,      // a photo starts developing this long after its polaroid drops
  auto: 4500,        // auto-advance period: a whole round takes about autoRound,
  autoMin: 3200,     // but each photo stays at least this long (time to read a caption)
  autoRound: 18000,
  ctaAfterAll: 1100, // the last unseen photo reaches the middle -> continue button
  ctaSingle: 2500,   // one photo -> continue button
  hint: 2400,        // after the polaroids land, before the first swipe hint
  hintShow: 3200,    // how long a hint stays up
  idleHint: 5000,    // after the viewer stopped the slideshow: idle before a reminder
  idleCta: 15000,    // ...and before the button appears anyway
  wheelGap: 220,     // quiet time that ends one wheel / trackpad gesture
};

/** Polaroid proportions: multiples of its width w, or of the clothespin length L. */
const G = {
  maxW: 330,     // px
  minW: 132,     // px
  pad: 0.052,    // white border at the sides and top, x w
  pin: 0.165,    // clothespin length L, x w
  wireAt: 0.6,   // the wire crosses the pin this far down it, x L
  frameAt: 0.72, // the frame's top edge sits this far down the pin, x L
  below: 26,     // px kept under the frame for its shadow and swing
};
/** Scale by distance from the middle slot; neighbours are spaced edge to edge plus GAP (x w). */
const SCALE = [1, 0.8, 0.66, 0.58, 0.54, 0.5];
const GAP = 0.05;

const SPRING = { k: 85, c: 17 };                          // carousel position, photos
const PEND = { w0: 6.2, zeta: 0.2, k: 0.035, max: 9 };    // polaroid swing, degrees

/** Warm bulb tints: glass core, glass edge, glass rim, glow. */
const BULBS = [
  ['#fffbe9', '#ffd47e', '#e9a23f', 'rgba(255, 205, 120, 0.62)'],
  ['#fff6e2', '#ffc27a', '#e58e45', 'rgba(255, 184, 112, 0.6)'],
  ['#fffdf0', '#ffe2a0', '#efb458', 'rgba(255, 224, 150, 0.6)'],
  ['#fff3e6', '#ffbb8c', '#eb8d5c', 'rgba(255, 176, 132, 0.58)'],
];

const CHRISTMAS_BULBS = [
  ['#fff2f2', '#ff7b86', '#d9304a', 'rgba(255, 96, 112, 0.62)'],
  ['#fffbe9', '#ffd47e', '#e9a23f', 'rgba(255, 205, 120, 0.62)'],
  ['#f0fff6', '#7fe0a8', '#2f9e62', 'rgba(92, 214, 146, 0.58)'],
  ['#eef8ff', '#86c9ff', '#3b86d6', 'rgba(104, 184, 255, 0.58)'],
  ['#fff0fa', '#ff9fd6', '#d8559f', 'rgba(255, 140, 206, 0.58)'],
];

/** Seeded 0..1 noise, so tilts, sways and bulbs look the same on every visit. */
function rnd(k) {
  const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/* ------------------------------------------------------------------ preload */

const warmed = new Map();

function warm(url) {
  if (!url || warmed.has(url)) return;
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  warmed.set(url, img); // keep a reference so the request is not dropped
  if (warmed.size > 12) warmed.delete(warmed.keys().next().value);
}

function loadFonts(photos) {
  try {
    if (!document.fonts || !document.fonts.load) return;
    document.fonts.load('500 16px "Shantell Sans"').catch(() => {});
    if (photos.some((p) => DEVANAGARI.test(p.caption))) document.fonts.load('400 16px Kalam', 'अ').catch(() => {});
  } catch { /* best effort */ }
}

/* ------------------------------------------------------------------ art (our own, no user data) */

function defsArt(id) {
  return fromHTML(`<svg class="mm-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
    <linearGradient id="${id}-wl" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#f7dfb2"/><stop offset="1" stop-color="#dcac6b"/>
    </linearGradient>
    <linearGradient id="${id}-wr" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#d8a565"/><stop offset="1" stop-color="#b0773d"/>
    </linearGradient>
    <linearGradient id="${id}-mt" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f8f9fb"/><stop offset="0.45" stop-color="#bcc2ca"/><stop offset="1" stop-color="#727983"/>
    </linearGradient>
    <linearGradient id="${id}-hp" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffb7cb"/><stop offset="1" stop-color="#f2668f"/>
    </linearGradient>
  </defs></svg>`);
}

/** A small wooden clothespin, seen from the front: handles up, jaws down, spring across. */
function pinArt(id) {
  return fromHTML(`<svg class="mm-pin" viewBox="0 0 20 60" aria-hidden="true" focusable="false">
    <path d="M9.6 1.4H4.4C2.7 1.4 1.5 2.7 1.6 4.4l.8 28.4c.1 2.1.5 3.6 1 5.4l2.2 18.1c.2 1.5 1.2 2.4 2.5 2.4h1.5z" fill="url(#${id}-wl)"/>
    <path d="M10.4 1.4h5.2c1.7 0 2.9 1.3 2.8 3l-.8 28.4c-.1 2.1-.5 3.6-1 5.4l-2.2 18.1c-.2 1.5-1.2 2.4-2.5 2.4h-1.5z" fill="url(#${id}-wr)"/>
    <path d="M10 1.8v56.6" stroke="#6e4524" stroke-opacity=".5" stroke-width=".9"/>
    <path d="M10 33.6c1.5 1.5 1.5 3.6 0 5.1-1.5-1.5-1.5-3.6 0-5.1z" fill="#5a3518" fill-opacity=".7"/>
    <path d="M4.7 6.6c.5 7.4-.3 14.5.4 22.3M15.2 8.4c-.4 6.8.3 13.3-.3 19.7M6.4 41c.3 3.4.9 7.2 1.5 10.6" fill="none" stroke="#9a6534" stroke-opacity=".26" stroke-width=".6" stroke-linecap="round"/>
    <rect x=".7" y="19.6" width="18.6" height="6.8" rx="2.3" fill="url(#${id}-mt)"/>
    <path d="M4 20.3v5.4M7.3 20.3v5.4M10.6 20.3v5.4M13.9 20.3v5.4M16.9 20.5v5" stroke="#4d535b" stroke-opacity=".34" stroke-width=".7"/>
    <path d="M2.3 20.7h15.4" stroke="#ffffff" stroke-opacity=".75" stroke-width=".7" stroke-linecap="round"/>
  </svg>`);
}

/** Soft pink stand-in for a photo that could not load. */
function heartArt(id) {
  return fromHTML(`<span class="mm-ph"><svg class="mm-ph__heart" viewBox="0 0 48 44" aria-hidden="true" focusable="false">
    <path d="M24 41.5C10.6 32.6 3 24.8 3 15.7 3 9.3 8 4.4 14.2 4.4c4.1 0 7.5 2.1 9.8 5.6 2.3-3.5 5.7-5.6 9.8-5.6C40 4.4 45 9.3 45 15.7c0 9.1-7.6 16.9-21 25.8z" fill="url(#${id}-hp)"/>
    <ellipse cx="14.6" cy="13.6" rx="4.4" ry="2.8" transform="rotate(-36 14.6 13.6)" fill="#ffffff" fill-opacity=".55"/>
  </svg></span>`);
}

/* ------------------------------------------------------------------ helpers */

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

/** Interpolate a table indexed by distance (0, 1, 2, ...). */
function byDistance(table, a) {
  const k = Math.min(Math.floor(a), table.length - 2);
  const f = Math.min(1, a - k);
  return table[k] + (table[k + 1] - table[k]) * f;
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'memories',
  backdrop: 'night',
  chrome: 'dark',

  shouldPlay(gift) {
    return gift.photos.length > 0;
  },

  preload(gift) {
    const photos = gift.photos.slice(0, MAX_PHOTOS);
    for (const p of photos) warm(p.url);
    loadFonts(photos);
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const photos = ctx.gift.photos.slice(0, MAX_PHOTOS);
    const n = photos.length;
    if (!n) return;
    const reduced = prefersReducedMotion();
    const loop = n >= 3;
    const uid = `mm${Math.random().toString(36).slice(2, 8)}`;
    const started = performance.now();
    loadFonts(photos);

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, Math.max(0, ms));
      timers.add(id);
      return id;
    };
    const cancel = (id) => { if (id) { clearTimeout(id); timers.delete(id); } };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---- DOM ---- */
    const title = h('h2', { class: 'scene-title mm-title' });
    const sub = h('p', { class: 'scene-sub mm-sub' });
    const head = h('header', { class: 'mm-head' }, title, sub);

    const wireGlow = h('path', { svg: true, class: 'mm-wire__glow' });
    const wireA = h('path', { svg: true, class: 'mm-wire__a' });
    const wireB = h('path', { svg: true, class: 'mm-wire__b' });
    const wire = h('svg', { svg: true, class: 'mm-wire', attrs: { 'aria-hidden': 'true', focusable: 'false' } }, wireGlow, wireA, wireB);
    const bulbLayer = h('div', { class: 'mm-bulbs', attrs: { 'aria-hidden': 'true' } });
    const pool = h('div', { class: 'mm-pool', attrs: { 'aria-hidden': 'true' } });
    const track = h('div', { class: 'mm-track' });
    const reel = h('div', { class: 'mm-reel', attrs: { role: 'region' } }, defsArt(uid), pool, wire, bulbLayer, track);

    const units = photos.map((p, i) => {
      const img = h('img', { class: 'mm-img', attrs: { alt: '', draggable: 'false', decoding: 'async' } });
      const photo = h('div', { class: 'mm-photo' },
        img,
        h('span', { class: 'mm-dev', attrs: { 'aria-hidden': 'true' } }),
        h('span', { class: 'mm-gloss', attrs: { 'aria-hidden': 'true' } }));
      const deva = DEVANAGARI.test(p.caption);
      const capText = p.caption ? h('span', { class: 'mm-cap__text', text: p.caption }) : null;
      const cap = capText
        ? h('figcaption', { class: ['mm-cap', deva && 'is-deva'] }, capText)
        : h('div', { class: 'mm-cap is-empty', attrs: { 'aria-hidden': 'true' } });
      const frame = h('figure', { class: 'mm-frame' }, photo, cap, h('span', { class: 'mm-shade', attrs: { 'aria-hidden': 'true' } }));
      const body = h('div', { class: 'mm-body' }, frame, pinArt(uid));
      const sway = h('div', { class: 'mm-sway' }, body);
      sway.style.animationDuration = `${(4.4 + rnd(i + 7) * 1.4).toFixed(2)}s`;
      sway.style.animationDelay = `${(-rnd(i + 13) * 4).toFixed(2)}s`;
      const drop = h('div', { class: 'mm-drop' }, sway);
      const el = h('div', { class: 'mm-unit', attrs: { role: 'group' } }, drop);
      track.appendChild(el);
      return {
        i, el, drop, photo, img, capText, deva, note: null,
        tilt: (i % 2 ? 1 : -1) * (1.3 + rnd(i + 1) * 2.7), // fixed per photo, within -4..4 deg
        th: 0, thv: 0, px: null, vx: 0, pvx: 0,             // swing state
        revealAt: 0, loaded: false, failed: false,
        key: '', d: -1, o: '', z: -1,                       // last painted values
      };
    });

    const dotsWrap = n > 1 ? h('div', { class: 'mm-dots', attrs: { role: 'group' } }) : null;
    const dots = dotsWrap ? units.map(() => {
      const b = h('button', { class: 'mm-dot', type: 'button' }, h('span', { class: 'mm-dot__pip', attrs: { 'aria-hidden': 'true' } }));
      dotsWrap.appendChild(b);
      return b;
    }) : [];
    const slot = h('div', { class: 'mm-cta-slot', attrs: { 'aria-hidden': 'true' } });
    const col = h('div', { class: 'mm-col' }, head, reel, dotsWrap, slot);
    // a few soft, out-of-focus warm lights drifting far behind the string
    const bokeh = h('div', { class: 'mm-bokeh', attrs: { 'aria-hidden': 'true' } });
    for (let k = 0; k < 7; k++) {
      const s = h('span');
      s.style.setProperty('--x', `${(6 + ((k + rnd(k + 41) * 0.8) / 7) * 88).toFixed(1)}%`);
      s.style.setProperty('--y', `${(10 + rnd(k + 23) * 80).toFixed(1)}%`);
      s.style.setProperty('--s', `${Math.round(34 + rnd(k + 71) * 70)}px`);
      s.style.setProperty('--c', k % 3 === 1 ? 'rgba(255, 150, 170, 0.5)' : 'rgba(255, 196, 120, 0.5)');
      s.style.setProperty('--dx', `${Math.round((rnd(k + 5) - 0.5) * 60)}px`);
      s.style.setProperty('--dy', `${Math.round(-20 - rnd(k + 9) * 40)}px`);
      s.style.setProperty('--d', `${(9 + rnd(k + 13) * 7).toFixed(1)}s`);
      s.style.setProperty('--dl', `${(-rnd(k + 17) * 9).toFixed(1)}s`);
      bokeh.appendChild(s);
    }
    const root = h('div', { class: ['mm-root', n === 1 && 'is-single'] }, bokeh, col);
    stage.appendChild(root);

    /* ---- strings (re-rendered on language change) ---- */
    const renderText = () => {
      title.textContent = t('memories.title');
      sub.textContent = t('memories.sub', { n });
      reel.setAttribute('aria-label', t('memories.reelAria'));
      reel.setAttribute('aria-roledescription', t('memories.reelRole'));
      for (const u of units) {
        u.el.setAttribute('aria-roledescription', t('memories.slideRole'));
        u.el.setAttribute('aria-label', t('memories.slideAria', { n: u.i + 1, total: n }));
        if (u.note) u.note.textContent = t('memories.missing');
      }
      if (dotsWrap) dotsWrap.setAttribute('aria-label', t('memories.dotsAria'));
      dots.forEach((b, i) => b.setAttribute('aria-label', t('memories.dotAria', { n: i + 1 })));
      // (the continue button relabels itself: it gets its label as a function, see the end)
    };
    renderText();
    ctx.onLang(renderText);

    /* ---- photos: load, develop, or fall back to a soft placeholder ---- */
    const showLoaded = (u) => {
      if (u.failed || signal.aborted) return;
      u.photo.classList.add('is-loaded');
    };
    const markLoaded = (u) => {
      if (u.loaded || u.failed) return;
      u.loaded = true;
      const decoded = u.img.decode ? u.img.decode().catch(() => {}) : Promise.resolve();
      decoded.then(() => {
        if (signal.aborted) return;
        const wait = u.revealAt - (performance.now() - started);
        if (wait > 0) later(() => showLoaded(u), wait);
        else showLoaded(u);
      });
    };
    const markFailed = (u) => {
      if (u.failed) return;
      u.failed = true;
      u.photo.classList.remove('is-loaded');
      u.photo.classList.add('is-failed');
      u.img.remove();
      const ph = heartArt(uid);
      u.note = h('span', { class: 'sr-only', text: t('memories.missing') });
      ph.appendChild(u.note);
      u.photo.prepend(ph);
    };
    units.forEach((u) => {
      ctx.listen(u.img, 'load', () => (u.img.naturalWidth > 0 ? markLoaded(u) : markFailed(u)));
      ctx.listen(u.img, 'error', () => markFailed(u));
      u.img.src = photos[u.i].url;
      if (u.img.complete && u.img.naturalWidth > 0) markLoaded(u);
    });

    /* ---- carousel state ----
       `target` and `pos` count photos along the wire. Without looping they stay in 0..n-1; with
       looping they run on freely and the photo in the middle is target mod n. */
    let target = 0;   // where the carousel is heading (an integer)
    let pos = 0;      // where it is now (fractional while moving)
    let vel = 0;      // photos per second
    let drag = null;
    let dragPos = 0;
    let done = false;
    let lastVia = 'pointer';
    const seen = new Set();
    let ctaQueued = false;
    let ctaShown = false;
    let resolveReady;
    const ready = new Promise((r) => { resolveReady = r; });

    const mod = (a) => ((a % n) + n) % n;
    const current = () => (loop ? mod(target) : target);
    /** Signed distance of photo i from position p, wrapped into (-n/2, n/2] when looping. */
    const relOf = (i, p) => {
      let r = i - p;
      if (loop) {
        r = mod(r);
        if (r > n / 2) r -= n;
      }
      return r;
    };

    /* ---- geometry ---- */
    let W = 0;           // reel width (the whole screen)
    let w = 240;         // polaroid width at full size
    let top = 40;        // wire height at the screen edges
    let sag = 20;        // how far the wire droops in the middle
    let spacing = 200;   // middle -> first neighbour, px (drag maths)
    let cum = [0];       // cumulative offsets by distance
    let bulbs = [];
    let lit = false;

    const wireY = (x) => {
      const u = clamp((x + 0.04 * W) / (1.08 * W || 1), 0, 1);
      return top + 4 * sag * u * (1 - u);
    };

    let compact = false; // very short, wide screens (a phone held sideways): tighter fit

    function dims(ww) {
      const L = clamp(ww * G.pin, compact ? 22 : 26, 54);
      const fs = clamp(ww * 0.056, compact ? 11 : 12, 17);
      const pad = Math.round(ww * G.pad);
      const capH = Math.round(Math.max(ww * 0.2, fs * 1.45 * 2 + (compact ? 6 : 12)));
      const frameH = pad + (ww - 2 * pad) + capH;
      const wireTop = L * G.wireAt + (compact ? 4 : 10);
      const reelH = Math.ceil(wireTop + sag + L * (G.frameAt - G.wireAt) + frameH + (compact ? 12 : G.below));
      return { L, fs, pad, capH, frameH, wireTop, reelH };
    }

    function drawWire(reelH) {
      wire.setAttribute('width', String(W));
      wire.setAttribute('height', String(reelH));
      wire.setAttribute('viewBox', `0 0 ${W} ${reelH}`);
      const x0 = -0.04 * W;
      const x1 = 1.04 * W;
      wireGlow.setAttribute('d', `M${x0.toFixed(1)} ${top.toFixed(1)}Q${(W / 2).toFixed(1)} ${(top + 2 * sag).toFixed(1)} ${x1.toFixed(1)} ${top.toFixed(1)}`);
      // two thin strands twisted around each other
      const k = (Math.PI * 2) / 46;
      let a = '';
      let b = '';
      for (let x = Math.floor(x0); x <= x1 + 4; x += 4) {
        const y = wireY(x);
        const s = Math.sin(x * k) * 1.2;
        a += `${a ? 'L' : 'M'}${x} ${(y + s).toFixed(2)}`;
        b += `${b ? 'L' : 'M'}${x} ${(y - s).toFixed(2)}`;
      }
      wireA.setAttribute('d', a);
      wireB.setAttribute('d', b);
    }

    function placeBulbs() {
      const count = clamp(Math.round(W / 100), 9, 15);
      if (bulbs.length !== count) {
        bulbLayer.replaceChildren();
        bulbs = Array.from({ length: count }, (_, k) => {
          const tints = ctx.gift.occasion === 'christmas' ? CHRISTMAS_BULBS : BULBS;
          const [core, edge, rim, glow] = tints[k % tints.length];
          const el = h('span', { class: ['mm-bulb', lit && 'is-on'] },
            h('span', { class: 'mm-bulb__glow' }),
            h('span', { class: 'mm-bulb__cap' }),
            h('span', { class: 'mm-bulb__glass' }));
          el.style.setProperty('--core', core);
          el.style.setProperty('--edge', edge);
          el.style.setProperty('--rim', rim);
          el.style.setProperty('--glow', glow);
          el.style.setProperty('--d', `${(1.7 + rnd(k + 31) * 1.9).toFixed(2)}s`);
          el.style.setProperty('--dl', `${(-rnd(k + 57) * 3.2).toFixed(2)}s`);
          bulbLayer.appendChild(el);
          return { el, k };
        });
      }
      const size = clamp(W / 1100, 0.92, 1.3);
      for (const { el, k } of bulbs) {
        const x = ((k + 0.5 + (rnd(k + 3) - 0.5) * 0.36) / count) * W;
        const tilt = (rnd(k + 91) - 0.5) * 30;
        el.style.transform = `translate(${x.toFixed(1)}px, ${wireY(x).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg) scale(${size.toFixed(3)})`;
      }
    }

    function lightUp() {
      ctx.audio.sfx('light');
      const mid = (bulbs.length - 1) / 2;
      let last = 0;
      for (const b of bulbs) {
        const ms = Math.round(Math.abs(b.k - mid)) * T.bulbStep;
        last = Math.max(last, ms);
        later(() => b.el.classList.add('is-on'), ms);
      }
      later(() => { lit = true; for (const b of bulbs) b.el.classList.add('is-on'); }, last + 20);
    }

    /** Fit each caption into two lines, stepping its size down for long ones. */
    function fitCaptions(fs) {
      for (const u of units) {
        if (!u.capText) continue;
        const el = u.capText;
        const lh = u.deva ? 1.5 : 1.3;
        let size = fs * (u.deva ? 0.96 : 1);
        const min = size * 0.7;
        el.classList.add('is-measuring');
        for (let k = 0; k < 10; k++) {
          el.style.fontSize = `${size.toFixed(2)}px`;
          if (el.offsetHeight <= size * lh * 2 + 1.5 || size <= min) break;
          size = Math.max(min, size * 0.93);
        }
        el.classList.remove('is-measuring');
      }
    }

    /** The continue button sits right under the dots when it fits, else at its usual place. */
    function placeCta() {
      const sr = stage.getBoundingClientRect();
      const r = slot.getBoundingClientRect();
      const y = r.top - sr.top + 14;
      const fits = !compact && y + 56 <= sr.height - 8;
      stage.classList.toggle('mm-cta-inline', fits);
      stage.style.setProperty('--mm-cta-y', `${y.toFixed(1)}px`);
    }

    function setCompact(on) {
      compact = on;
      root.classList.toggle('is-compact', on);
      stage.classList.toggle('mm-cta-corner', on);
    }

    /** The widest polaroid whose column fits the screen height. */
    function fitWidth() {
      const cs = getComputedStyle(root);
      const availH = root.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
      sag = compact ? clamp(W * 0.012, 6, 12) : clamp(W * 0.022, 10, 32);
      const fixed = head.offsetHeight + (dotsWrap ? dotsWrap.offsetHeight : 0) + slot.offsetHeight;
      // on phones the neighbours need room to peek in; a lone photo can be bigger
      let ww = Math.min(G.maxW, W * (W >= 600 ? 0.46 : n === 1 ? 0.78 : 0.64));
      const min = compact ? 96 : G.minW;
      while (ww > min && dims(ww).reelH > availH - fixed) ww -= 2;
      return Math.round(Math.max(min, ww));
    }

    function layout() {
      W = root.clientWidth;
      if (!W) return;
      setCompact(false);
      w = fitWidth();
      // Too short for the usual column (e.g. a phone held sideways): no slot under the dots,
      // tighter spacing, and the continue button tucks into the bottom-right corner.
      if (w < 150 && W > root.clientHeight * 1.2) {
        setCompact(true);
        w = fitWidth();
      }
      const m = dims(w);
      top = m.wireTop;
      reel.style.setProperty('--mm-w', `${w}px`);
      reel.style.setProperty('--mm-pad', `${m.pad}px`);
      reel.style.setProperty('--mm-cap-h', `${m.capH}px`);
      reel.style.setProperty('--mm-fs', `${m.fs.toFixed(2)}px`);
      reel.style.setProperty('--mm-pin-l', `${m.L.toFixed(2)}px`);
      reel.style.setProperty('--mm-pool-y', `${(top + sag + m.L * (G.frameAt - G.wireAt) + m.frameH * 0.42).toFixed(1)}px`);
      reel.style.height = `${m.reelH}px`;
      cum = [0];
      for (let j = 1; j < SCALE.length; j++) cum.push(cum[j - 1] + ((SCALE[j - 1] + SCALE[j]) / 2 + GAP) * w);
      spacing = cum[1];
      drawWire(m.reelH);
      placeBulbs();
      fitCaptions(m.fs);
      placeCta();
      for (const u of units) u.px = null; // positions jumped: no swing from a resize
    }

    function offsetFor(r) {
      const a = Math.min(Math.abs(r), cum.length - 1.001);
      const k = Math.floor(a);
      const d = cum[k] + (cum[k + 1] - cum[k]) * (a - k);
      return r < 0 ? -d : d;
    }

    /** Far photos fade out; when looping, also the one crossing over to the other side. */
    function visibility(a) {
      let op = 1 - clamp((a - 2.35) / 0.8, 0, 1);
      if (loop) op = Math.min(op, clamp((n / 2 - a) / 0.5, 0, 1));
      return op;
    }

    /* ---- painting + the motion loop ---- */
    function paint() {
      if (!W) return;
      const cx = W / 2;
      for (const u of units) {
        const r = relOf(u.i, pos);
        const a = Math.abs(r);
        const X = cx + offsetFor(r);
        const s = byDistance(SCALE, a);
        const key = `translate3d(${X.toFixed(2)}px,${wireY(X).toFixed(2)}px,0) scale(${s.toFixed(4)}) rotate(${(u.tilt + u.th).toFixed(3)}deg)`;
        if (key !== u.key) { u.key = key; u.el.style.transform = key; }
        const d = Math.min(3, Math.round(a));
        if (d !== u.d) { u.d = d; u.el.dataset.d = String(d); }
        const z = 60 - Math.round(a * 10);
        if (z !== u.z) { u.z = z; u.el.style.zIndex = String(z); }
        const op = visibility(a);
        const o = op.toFixed(3);
        if (o !== u.o) {
          u.o = o;
          u.el.style.opacity = o;
          u.el.style.visibility = op < 0.01 ? 'hidden' : '';
        }
      }
    }

    function step(dt) {
      let moving = false;
      if (drag && drag.moved) {
        pos = dragPos;
        moving = true;
      } else if (pos !== target || vel !== 0) {
        const acc = SPRING.k * (target - pos) - SPRING.c * vel;
        vel += acc * dt;
        pos += vel * dt;
        if (Math.abs(target - pos) < 0.0006 && Math.abs(vel) < 0.002) { pos = target; vel = 0; }
        else moving = true;
      }
      let swinging = false;
      if (!reduced) {
        const cx = W / 2;
        for (const u of units) {
          // a pendulum hanging from a moving point: it lags behind when the point accelerates
          const X = cx + offsetFor(relOf(u.i, pos));
          if (u.px == null || Math.abs(X - u.px) > W * 0.4) { u.px = X; u.vx = 0; u.pvx = 0; } // wrapped round
          const vx = (X - u.px) / dt;
          u.px = X;
          u.vx += (vx - u.vx) * Math.min(1, dt * 18);
          const ax = clamp((u.vx - u.pvx) / dt, -9000, 9000);
          u.pvx = u.vx;
          const acc = -PEND.w0 * PEND.w0 * u.th - 2 * PEND.zeta * PEND.w0 * u.thv + PEND.k * ax;
          u.thv += acc * dt;
          u.th += u.thv * dt;
          if (u.th > PEND.max) { u.th = PEND.max; u.thv = Math.min(0, u.thv); }
          if (u.th < -PEND.max) { u.th = -PEND.max; u.thv = Math.max(0, u.thv); }
          if (Math.abs(u.th) > 0.03 || Math.abs(u.thv) > 0.1 || Math.abs(u.vx) > 1) swinging = true;
        }
        if (!swinging && !moving) for (const u of units) { u.th = 0; u.thv = 0; u.vx = 0; u.pvx = 0; }
      }
      return moving || swinging;
    }

    let raf = 0;
    let lastFrame = 0;
    function frame(now) {
      raf = 0;
      if (signal.aborted) return;
      const dt = clamp((now - lastFrame) / 1000, 1 / 240, 1 / 30);
      lastFrame = now;
      const busy = step(dt);
      paint();
      if (busy) raf = requestAnimationFrame(frame);
    }
    function wake() {
      if (raf || signal.aborted) return;
      lastFrame = performance.now();
      raf = requestAnimationFrame(frame);
    }
    ctx.cleanup(() => { cancelAnimationFrame(raf); raf = 0; });

    /* ---- seen photos, dots, the button ---- */
    function syncDots(shine = true) {
      const c = current();
      // the photo arriving in the middle catches the light once (CSS sheen)
      if (shine) for (const u of units) u.el.classList.toggle('is-active', u.i === c);
      dots.forEach((b, i) => {
        if (i === c) b.setAttribute('aria-current', 'true');
        else b.removeAttribute('aria-current');
        b.classList.toggle('is-seen', seen.has(i));
      });
    }

    function openCta() {
      if (ctaShown || done) return;
      ctaShown = true;
      clearHint();
      cancel(idleHintTimer);
      cancel(idleCtaTimer);
      resolveReady();
    }

    function markSeen(i) {
      if (seen.has(i)) return;
      seen.add(i);
      if (seen.size === n && !ctaQueued) {
        ctaQueued = true;
        cancel(idleHintTimer);
        cancel(idleCtaTimer);
        later(openCta, n === 1 ? T.ctaSingle : T.ctaAfterAll);
      }
    }

    /* ---- hints ---- */
    let hintOff = null;
    let hintTimer = 0;
    function clearHint() {
      cancel(hintTimer);
      hintTimer = 0;
      if (hintOff) { hintOff(); hintOff = null; }
    }
    function showHint() {
      if (hintOff || ctaShown || done || n < 2) return;
      hintOff = ctx.gestureHint(units[current()].photo, 'drag');
      hintTimer = later(clearHint, T.hintShow);
    }
    ctx.cleanup(clearHint);

    /* ---- auto-advance, stopped for good by the viewer's first move ---- */
    let autoOn = n > 1;
    const autoMs = clamp(T.autoRound / (n - 1), T.autoMin, T.auto);
    let autoTimer = 0;
    let idleHintTimer = 0;
    let idleCtaTimer = 0;
    function scheduleAuto() {
      cancel(autoTimer);
      if (autoOn) autoTimer = later(autoTick, autoMs);
    }
    function autoTick() {
      if (!autoOn || done) return;
      if (!document.hidden && !drag) moveTo(loop ? target + 1 : (target + 1) % n, 'auto');
      scheduleAuto();
    }
    function interact() {
      if (autoOn) { autoOn = false; cancel(autoTimer); }
      clearHint();
      cancel(idleHintTimer);
      cancel(idleCtaTimer);
      if (ctaQueued || ctaShown || n < 2) return;
      idleHintTimer = later(showHint, T.idleHint);
      idleCtaTimer = later(openCta, T.idleCta);
    }

    /* ---- moving ---- */
    function crossfade() {
      animate(track, [{ opacity: 0.3 }, { opacity: 1 }], { duration: 280, easing: 'ease-out', fill: 'none', essential: true });
    }

    /** Head for carousel position p (an integer; clamped to the ends unless looping). */
    function moveTo(p, via) {
      if (done) return;
      const user = via !== 'auto';
      if (user) {
        lastVia = via === 'key' ? 'key' : 'pointer';
        interact();
      }
      const next = loop ? p : clamp(p, 0, n - 1);
      if (next === target) {
        // asked to go past an end: lean that way and spring back
        if (user && p !== next && !reduced) vel += Math.sign(p - next) * 1.3;
        wake();
        return;
      }
      target = next;
      if (reduced) { pos = target; vel = 0; crossfade(); }
      if (!user) clearHint(); // the ring would sit over a photo that is sliding away
      markSeen(current());
      syncDots();
      if (user) ctx.audio.sfx('swoosh');
      wake();
    }

    /** Bring photo i to the middle, the short way round when looping. */
    function goTo(i, via) {
      if (!loop) { moveTo(i, via); return; }
      let d = i - current();
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      moveTo(target + d, via);
    }

    function nextUnseen() {
      const c = current();
      for (let k = 1; k <= n; k++) {
        const j = (c + k) % n;
        if (!seen.has(j)) return j;
      }
      return (c + 1) % n;
    }

    /** A touch on the photo in the middle makes it swing a little. */
    function jiggle(u) {
      if (reduced) return;
      u.thv += (rnd(performance.now()) < 0.5 ? -1 : 1) * 44;
      ctx.audio.sfx('paper');
      wake();
    }

    /* ---- pointer: drag / swipe / flick, tap a side photo ---- */
    const soft = (x) => (0.5 * x) / (1 + x);
    /**
     * One swipe moves one photo, however long or hard it is, so none is skipped (two at a time would
     * never reach half of an even number). Past the next photo the wire resists, as it does at its ends.
     */
    const rubber = (p) => {
      const { from, start } = drag;
      const lo = Math.min(from, loop ? start - 1 : Math.max(0, start - 1));
      const hi = Math.max(from, loop ? start + 1 : Math.min(n - 1, start + 1));
      if (p < lo) return lo - soft(lo - p);
      if (p > hi) return hi + soft(p - hi);
      return p;
    };

    ctx.listen(reel, 'pointerdown', (e) => {
      if (done || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      drag = {
        id: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        from: pos,
        start: target,
        moved: false,
        unit: e.target instanceof Element ? e.target.closest('.mm-unit') : null,
        samples: [[e.timeStamp, e.clientX]],
      };
      if (e.pointerType === 'mouse') e.preventDefault(); // no text selection or image ghost
    });

    ctx.listen(reel, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.moved) {
        if (Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.2) { drag = null; return; } // vertical: not ours
        if (Math.abs(dx) < 7) return;
        drag.moved = true;
        try { reel.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        reel.classList.add('is-dragging');
        interact();
        lastVia = 'pointer';
      }
      if (e.cancelable) e.preventDefault();
      drag.samples.push([e.timeStamp, e.clientX]);
      if (drag.samples.length > 12) drag.samples.shift();
      dragPos = rubber(drag.from - dx / spacing);
      wake();
    });

    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      reel.classList.remove('is-dragging');
      if (!d.moved) {
        if (e.type !== 'pointerup') return;
        const u = d.unit && units.find((x) => x.el === d.unit);
        if (!u) return;
        lastVia = 'pointer';
        const r = Math.round(relOf(u.i, target));
        if (r) moveTo(target + r, 'tap');
        else { interact(); jiggle(u); } // touching the photo in view: let it stay there
        return;
      }
      const released = e.type === 'pointerup';
      const dx = e.clientX - d.x0;
      const recent = d.samples.filter(([ts]) => e.timeStamp - ts <= 110);
      const v = released && recent.length
        ? (e.clientX - recent[0][1]) / Math.max(16, e.timeStamp - recent[0][0])
        : 0; // px per ms, + = moving right
      pos = dragPos;
      vel = reduced ? 0 : clamp((-v * 1000) / spacing, -7, 7);
      if (n > 1) {
        let next = d.start;
        const flick = Math.abs(v) >= 0.35;
        if (!released) next = Math.round(dragPos);
        else if (Math.abs(dx) >= 40 || flick) next -= Math.sign(flick ? v : dx);
        moveTo(next, 'drag');
      }
      if (reduced) { pos = target; vel = 0; paint(); }
      wake();
    };
    ctx.listen(reel, 'pointerup', endDrag);
    ctx.listen(reel, 'pointercancel', endDrag);
    // Only our own capture ending counts (touch starts with an implicit capture on the child
    // under the finger, and that one is released, bubbling up here, when the reel takes over).
    ctx.listen(reel, 'lostpointercapture', (e) => {
      if (e.target === reel && drag && drag.moved && e.pointerId === drag.id) endDrag(e);
    });

    /* ---- wheel / trackpad: one step per gesture ---- */
    let wheelAcc = 0;
    let wheelLocked = false;
    let wheelTimer = 0;
    ctx.listen(reel, 'wheel', (e) => {
      if (done || n < 2) return;
      const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      cancel(wheelTimer);
      wheelTimer = later(() => { wheelLocked = false; wheelAcc = 0; }, T.wheelGap);
      if (wheelLocked) return;
      wheelAcc += e.deltaMode === 1 ? delta * 16 : delta;
      if (Math.abs(wheelAcc) >= 36) {
        wheelLocked = true;
        moveTo(target + Math.sign(wheelAcc), 'wheel');
        wheelAcc = 0;
      }
    }, { passive: false });

    /* ---- dots + keyboard ---- */
    dots.forEach((b, i) => ctx.listen(b, 'click', (e) => goTo(i, e.detail === 0 ? 'key' : 'dot')));

    ctx.listen(document, 'keydown', (e) => {
      if (done || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target instanceof Element ? e.target : null;
      const control = el && el.closest('button, a, input, textarea, select, [contenteditable="true"]');
      const onDot = !!(control && control.classList.contains('mm-dot'));
      const k = e.key;
      if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'Home' || k === 'End') {
        if ((control && !onDot) || n < 2) return;
        e.preventDefault();
        if (k === 'Home') goTo(0, 'key');
        else if (k === 'End') goTo(n - 1, 'key');
        else moveTo(target + (k === 'ArrowRight' ? 1 : -1), 'key');
        if (onDot) dots[current()].focus({ preventScroll: true });
        return;
      }
      if ((k === 'Enter' || k === ' ') && !control) {
        e.preventDefault();
        if (e.repeat) return;
        lastVia = 'key';
        if (ctaShown) {
          const cta = stage.querySelector('.film-cta');
          if (cta && !cta.disabled) cta.click();
        } else if (n > 1) goTo(nextUnseen(), 'key');
        else jiggle(units[0]);
      }
    });

    /* ---- layout now and whenever the screen, fonts or language change ---- */
    layout();
    paint();
    // Re-layout at most once per frame, outside the observer callback (no observer loops).
    let layoutRaf = 0;
    const relayout = () => {
      if (layoutRaf || signal.aborted) return;
      layoutRaf = requestAnimationFrame(() => {
        layoutRaf = 0;
        if (!signal.aborted) { layout(); paint(); }
      });
    };
    const ro = new ResizeObserver(relayout);
    ro.observe(root);
    ro.observe(head);
    ctx.cleanup(() => { ro.disconnect(); cancelAnimationFrame(layoutRaf); layoutRaf = 0; });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout).catch(() => {});

    /* ---- entrance ---- */
    markSeen(0);
    syncDots(false);
    if (reduced) {
      lit = true;
      for (const b of bulbs) b.el.classList.add('is-on');
    } else {
      later(lightUp, T.bulbs);
    }
    const order = units.slice().sort((a, b) => Math.abs(relOf(a.i, 0)) - Math.abs(relOf(b.i, 0)) || relOf(b.i, 0) - relOf(a.i, 0));
    order.forEach((u, k) => {
      const at = reduced ? 0 : T.drop + k * T.dropStep;
      u.revealAt = at + (reduced ? 0 : T.develop);
      if (reduced) return;
      animate(u.drop, [
        { transform: 'translateY(-72px)', opacity: 0 },
        { transform: 'translateY(-38px)', opacity: 1, offset: 0.22 },
        { transform: 'translateY(7px)', opacity: 1, offset: 0.58 },
        { transform: 'translateY(-2px)', opacity: 1, offset: 0.8 },
        { transform: 'translateY(0)', opacity: 1 },
      ], { duration: T.dropDur, delay: at, easing: 'cubic-bezier(0.33, 0.8, 0.4, 1)', fill: 'both' })
        .then((a) => { if (a) a.cancel(); }); // it ends at rest: let go of the held end state
      later(() => {
        u.thv = (u.i % 2 ? -1 : 1) * (22 + rnd(u.i + 5) * 12); // lands with a little swing
        wake();
        if (k === 0) ctx.audio.sfx('paper');
      }, at + T.dropDur * 0.5);
    });
    const landed = reduced ? 0 : T.drop + (n - 1) * T.dropStep + T.dropDur;
    // the first photo catches the light once it has developed
    later(() => { if (current() === 0 && !units[0].el.classList.contains('is-active')) syncDots(); }, units[0].revealAt + 1500);

    if (n > 1) {
      later(scheduleAuto, landed - T.dropDur * 0.6);
      later(() => { if (autoOn) showHint(); }, landed + T.hint - T.dropDur);
    }

    /* ---- the end ---- */
    await untilAbort(ready, signal);
    ctx.audio.sfx('sparkle');
    const pressed = ctx.continueButton({ label: () => t('memories.next') });
    if (lastVia === 'key') {
      const cta = stage.querySelector('.film-cta');
      if (cta) cta.focus({ preventScroll: true });
    }
    await pressed;
    done = true;
    autoOn = false;
    clearHint();
  },
};
