/**
 * Scene "xtree": the Christmas opening, following the approved lighting sequence
 * (docs/christmas-brief/references/01-tree-lighting-sequence.jpg).
 *
 *   1. A dark evergreen stands in the snow under a violet night sky. The golden star rests on its tip.
 *   2. On a tap, or after a short pause, golden sparkles gather and the star pulses.
 *   3. It detaches from the tip and rises on a smooth curve toward the upper right, with a golden trail.
 *   4. The lit tree is revealed over the dark one from the top down, section by section, through a
 *      feathered mask, while the star glows in the sky.
 *   5. Warm glow and a few sparkles; the lit tree holds briefly, then the scene ends by itself.
 *
 * Art: cut-outs of the approved 3D renders (/img/christmas/film/tree/): the dark and the lit tree share
 * one box so they register exactly, the star sprite and a strip of distant pines. Sky, star dots, snow
 * drifts, glows, the trail and the sparkles are CSS gradients and canvas.
 *
 * There is exactly one star: the dark tree ends in a plain evergreen tip and the lit one in a round bulb.
 * The star starts only once. Reduced motion keeps the same order with short fades and no travel.
 * gift.lit shows the finished lit tree with the star in the sky and stays there (an already-lit hero).
 *
 * The classic tree plays a rendered clip instead (/video/christmas/tree.mp4, through film/plate.js): its
 * first frame is the dark tree with the star on the tip, and in it the star flies off and the lights come
 * on. The scene's hint and the star's button stay above it (the button, now see-through, sits over the
 * clip's star). The drawn art above stays as the fallback when the clip is not ready in time or fails to
 * load; a clip that cannot play fades to its last frame. Reduced motion shows the two stills, no playback.
 * The snow and rose trees always use the drawn art: the clip only has the green tree.
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/xtree.js';
import { framePlate, warmFramePlate } from '../frame-plate.js';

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

const ART = '/img/christmas/film/tree';
const baseSrc = (look) => `${ART}/${look}-base.webp`;
const litSrc = (look) => `${ART}/${look}-lit.webp`;
const STAR_SRC = `${ART}/star.webp`;
const PINES_SRC = `${ART}/pines.webp`;

/**
 * The tree art (both layers): its pixel size and, as fractions of it, the leader tip and the bounds
 * of the foliage. The star path and the snow are laid out from these, on the tree's on-screen box.
 */
const TREE_ART = { w: 988, h: 1026, tipX: 0.5, tipY: 0.0546, left: 0.0567, right: 0.9555, bottom: 0.9435 };
/** The pines strip is a wide band; its bottom 15% is a misty forest floor that the snow covers. */
const PINES_ART = { w: 2800, h: 220, floor: 0.15 };
/** Share of the star sprite filled by the star itself. */
const STAR_FILL = 0.91;
const STAR_END_SCALE = 0.72;

const AUTO_START = 2200;
const PULSE_END = 700;
const LIGHTING_AT = 2700;
const END_AT = 7000;
const HOLD = 1300;
const DECODE_TIMEOUT = 1500;
/** Reduced motion: when the star reappears in the sky (sequence ms; just after its 0.2 s fade-out). */
const REDUCED_HOP = PULSE_END + 460;
/** Below the film's top bar (Back, preview badge, language and sound) on a phone. */
const CHROME_CLEAR = 64;
/** The lights come on in this many sections, top to bottom, each easing in and settling. */
const SECTIONS = 5;
/** Feather of the reveal edge, as a share of the tree box height (keep in step with xtree.css). */
const FEATHER = 16;

/** The rendered clip of the classic tree and its first and last frames (all 1280x720). */
const CLIP = '/video/christmas';
/** Changes when the clip files change, so a browser holding the earlier files for a day fetches these. */
const CLIP_VERSION = 'v=4';
const PLATE = { src: `${CLIP}/tree.mp4?${CLIP_VERSION}`, start: `${CLIP}/tree-start.webp?${CLIP_VERSION}`, end: `${CLIP}/tree-end.webp?${CLIP_VERSION}`, w: 1280, h: 720 };
/** Where the star rests in the clip's first frame, and the size of its tap target, as shares of the frame. */
const PLATE_STAR = { x: 0.5, y: 0.12, size: 0.14 };
/**
 * Share of the frame's width that holds the tree and the star's whole flight (about x 28–72%). The clip
 * covers the stage, except on a narrow portrait screen, where covering would cut both off: there it is
 * shown as wide as this part needs, as a band with feathered edges over a sky and snow fill (xtree.css).
 */
const PLATE_KEEP = 0.46;
const PLATE_WAIT = 2500;
/** When the lights come on in the clip (ms after it starts): the carol starts with them. */
const PLATE_LIGHTS = 750;
/** The lit tree holds this long after the clip ends, then the scene ends. */
const PLATE_HOLD = 3000;
/** The clip only has the green tree. */
const usesPlate = (look) => look === 'classic';

/**
 * Reduced motion: the clip's two stills, with the same shape as a video plate (film/plate.js) but no
 * video, so nothing plays and the clip is never downloaded. The last frame fades in over the first.
 */
function stillPlate(later) {
  const fill = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;';
  const still = (src) => h('img', { attrs: { src, alt: '', draggable: 'false', decoding: 'async' } });
  const first = still(PLATE.start);
  const last = still(PLATE.end);
  first.style.cssText = fill;
  last.style.cssText = `${fill}opacity:0;transition:opacity 600ms ease;`;
  const el = h('div', { class: 'xt-plate', attrs: { 'aria-hidden': 'true' } }, first, last);
  return {
    el,
    video: null,
    ready: (ms) => decoded(first, later, ms).then(() => first.naturalWidth > 0),
    play: async () => false,
    showEnd(ms = 600) {
      last.style.transitionDuration = `${Math.max(0, ms)}ms`;
      last.style.opacity = '1';
    },
    dispose() {},
  };
}

/** The clip's box on the stage: cover, or a full-width band on a narrow portrait screen. */
function plateBox(W, H) {
  const s = Math.min(Math.max(W / PLATE.w, H / PLATE.h), W / (PLATE.w * PLATE_KEEP));
  const w = PLATE.w * s;
  const hh = PLATE.h * s;
  const band = hh < H - 1;
  // A band is centred. A cover that crops the frame's top and bottom (a wide or landscape screen) keeps
  // the star clear of the top bar where it can, rather than centring it up under the bar or off screen.
  const top = band ? (H - hh) * 0.5 : clamp(CHROME_CLEAR - hh * (PLATE_STAR.y - PLATE_STAR.size / 2), H - hh, 0);
  return { w, h: hh, left: (W - w) / 2, top, band };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clamp01 = (t) => clamp(t, 0, 1);
const easeInOutCubic = (t) => { const x = clamp01(t); return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2; };
const easeOutCubic = (t) => 1 - (1 - clamp01(t)) ** 3;

function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, reject);
  });
}

/** Resolves once the image is decoded (or failed), or after `ms` at the latest. */
function decoded(img, later, ms = DECODE_TIMEOUT) {
  const ready = img.decode
    ? img.decode().catch(() => {})
    : new Promise((resolve) => {
      if (img.complete) { resolve(); return; }
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', resolve, { once: true });
    });
  return Promise.race([ready, new Promise((resolve) => { later(resolve, ms); })]);
}

/** Small deterministic random source, so the sky looks the same after a resize. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where everything goes, from the stage size. All values in CSS px. */
function computeLayout(W, H, bare) {
  const landscape = W > H * 1.05;
  const aspect = TREE_ART.w / TREE_ART.h;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  // The tree is the hero of a portrait screen; in landscape its height decides. It is never shown larger
  // than its own pixels on the device (no soft upscaling): at that cap it is drawn 1:1, on whole device pixels.
  const fit = Math.min(W * 0.9, H * (landscape ? 0.5 : 0.48) * aspect, 600);
  const native = fit * dpr >= TREE_ART.w;
  const artW = native ? TREE_ART.w / dpr : fit;
  const artH = native ? TREE_ART.h / dpr : artW / aspect;
  const snap = (v) => Math.round(v * dpr) / dpr;
  const bodyW = artW * (TREE_ART.right - TREE_ART.left);
  const bodyH = artH * (TREE_ART.bottom - TREE_ART.tipY);
  const ground = H * (landscape ? 0.8 : 0.79);
  const top = snap(ground - artH * TREE_ART.bottom);
  const left = snap(W / 2 - artW / 2);
  const tip = { x: left + artW * TREE_ART.tipX, y: top + artH * TREE_ART.tipY };
  const horizon = ground - bodyH * 0.24;
  const pinesH = Math.max(bodyH * 0.36, (W / (PINES_ART.w / PINES_ART.h)) * 1.04);
  // The star covers the tip while it rests, and ends up in the upper right, clear of the top bar.
  const starBody = clamp(bodyW * 0.25, 40, 96);
  const star = starBody / STAR_FILL;
  const endR = (star * STAR_END_SCALE) / 2;
  const safeTop = (bare ? 14 : CHROME_CLEAR) + endR + 8;
  const rest = { x: tip.x, y: tip.y + starBody * 0.06, s: 1 };
  const end = {
    x: Math.min(W - endR - 16, tip.x + bodyW * (landscape ? 0.8 : 0.37)),
    y: Math.max(safeTop, Math.min(rest.y - starBody * 0.6, tip.y - bodyH * 0.58)),
    s: STAR_END_SCALE,
  };
  return { W, H, landscape, artW, artH, bodyW, bodyH, ground, top, left, tip, horizon, pinesH, star, rest, end };
}

/** The star's flight, u in [0, 1]: up from the tip with a slight bow left, then across to the upper right. */
function flight(L, u) {
  const a = L.rest;
  const b = L.end;
  const rise = a.y - b.y;
  const span = b.x - a.x;
  const c1 = { x: a.x - span * 0.16, y: a.y - rise * 0.55 };
  const c2 = { x: a.x + span * 0.32, y: b.y };
  const v = 1 - u;
  return {
    x: v * v * v * a.x + 3 * v * v * u * c1.x + 3 * v * u * u * c2.x + u * u * u * b.x,
    y: v * v * v * a.y + 3 * v * v * u * c1.y + 3 * v * u * u * c2.y + u * u * u * b.y,
  };
}

/** Star position and scale at `ms` into the sequence. */
function starAt(L, ms, reduced) {
  if (ms < PULSE_END) return { ...L.rest };
  // reduced motion: the star fades out on the tip (0.2 s) and straight back in, up in the sky
  if (reduced) return ms < REDUCED_HOP ? { ...L.rest } : { ...L.end };
  if (ms >= LIGHTING_AT) {
    const drift = Math.sin((ms - LIGHTING_AT) / 950) * 1.6;
    return { x: L.end.x, y: L.end.y + drift, s: L.end.s };
  }
  const u = easeInOutCubic((ms - PULSE_END) / (LIGHTING_AT - PULSE_END));
  const p = flight(L, u);
  return { ...p, s: 1 - (1 - L.end.s) * u };
}

/**
 * How far the lights have come down, 0..1, at `ms`: a steady sweep that eases into each of the
 * sections in turn, so the tree lights section by section and never all at once.
 */
function lightingAt(ms, reduced) {
  const p = clamp01((ms - LIGHTING_AT) / (END_AT - LIGHTING_AT));
  const x = p * SECTIONS;
  const k = reduced ? 1 : 0.72;
  return clamp01((x - (k * Math.sin(2 * Math.PI * x)) / (2 * Math.PI)) / SECTIONS);
}

/** A soft four-point glint, drawn once and reused for every sparkle. */
function makeGlint() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const core = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  core.addColorStop(0, 'rgba(255, 251, 232, 1)');
  core.addColorStop(0.12, 'rgba(255, 233, 176, 0.92)');
  core.addColorStop(0.34, 'rgba(232, 184, 91, 0.26)');
  core.addColorStop(1, 'rgba(232, 184, 91, 0)');
  g.fillStyle = core;
  g.fillRect(0, 0, 64, 64);
  for (const horizontal of [true, false]) {
    const ray = horizontal ? g.createLinearGradient(0, 0, 64, 0) : g.createLinearGradient(0, 0, 0, 64);
    ray.addColorStop(0, 'rgba(255, 236, 180, 0)');
    ray.addColorStop(0.5, 'rgba(255, 247, 220, 0.9)');
    ray.addColorStop(1, 'rgba(255, 236, 180, 0)');
    g.fillStyle = ray;
    if (horizontal) g.fillRect(0, 30.5, 64, 3);
    else g.fillRect(30.5, 0, 3, 64);
  }
  return c;
}

/**
 * Crisp star dots in the sky above the snow (y < Hs), drawn once per size. The canvas covers the whole
 * stage like the sky gradient behind it; no dot is drawn under the film's top bar (y < clearTop).
 */
function paintSky(canvas, W, H, Hs, clearTop) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(W * dpr));
  const hh = Math.max(1, Math.round(H * dpr));
  canvas.width = w;
  canvas.height = hh;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const rnd = seeded(20261225);
  const n = Math.round(clamp((W * Hs) / 2100, 50, 260));
  const tints = ['255, 255, 255', '255, 236, 226', '255, 240, 214'];
  for (let i = 0; i < n; i += 1) {
    const x = rnd() * W;
    const y = rnd() ** 1.3 * Hs;
    const big = rnd() < 0.08;
    const r = big ? 0.85 + rnd() * 0.55 : 0.32 + rnd() * 0.42;
    // thin out toward the horizon, and fade in below the top bar instead of stopping at a line
    const fade = (1 - (y / Hs) * 0.6) * clamp01((y - clearTop) / 28);
    const a = (big ? 0.7 + rnd() * 0.3 : 0.28 + rnd() * 0.5) * fade;
    const tint = tints[Math.floor(rnd() * tints.length)];
    if (a < 0.02) continue;
    if (big) {
      const halo = c.createRadialGradient(x, y, 0, x, y, r * 4.5);
      halo.addColorStop(0, `rgba(${tint}, ${(a * 0.35).toFixed(3)})`);
      halo.addColorStop(1, `rgba(${tint}, 0)`);
      c.fillStyle = halo;
      c.fillRect(x - r * 4.5, y - r * 4.5, r * 9, r * 9);
    }
    c.fillStyle = `rgba(${tint}, ${a.toFixed(3)})`;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
}

/**
 * Rolling snow drifts, back to front. `at`: crest line below the horizon; `bumps`: [x, width, height]
 * mounds on it; `wave`: a gentle undulation; `colors`: crest to foot; `rim`: moonlight on the crest.
 * Heights are shares of the snow field (horizon to bottom), x and widths shares of the width.
 */
const DRIFTS = [
  { at: 0, bumps: [[0.1, 0.22, 0.07], [0.52, 0.3, 0.035], [0.9, 0.2, 0.08]], wave: 0.006, colors: [[214, 160, 172], [176, 120, 134], [140, 88, 104], [112, 64, 82]], rim: 0.4 },
  { at: 0.22, bumps: [[0.02, 0.24, 0.12], [0.6, 0.2, 0.035], [1.02, 0.22, 0.1]], wave: 0.007, colors: [[190, 134, 148], [156, 100, 116], [124, 74, 92], [100, 52, 70]], rim: 0.3 },
  // the nearer drifts rise into broad mounds, one each side, so no crest runs straight across the screen
  { at: 0.54, bumps: [[0.86, 0.24, 0.17], [0.3, 0.15, 0.04]], wave: 0.008, colors: [[156, 100, 116], [124, 74, 92], [100, 52, 70], [78, 36, 54]], rim: 0.22 },
  { at: 0.84, bumps: [[0.1, 0.28, 0.2], [0.64, 0.14, 0.045]], wave: 0.008, colors: [[126, 76, 94], [100, 52, 70], [78, 36, 54], [60, 24, 40]], rim: 0.16 },
];

function crest(d, W, x, y0, Hs) {
  // a wide, shallow field (landscape) gets taller drifts, so they still read as drifts
  const k = clamp(W / Hs / 1.6, 1, 2.6);
  let lift = 0;
  for (const [c, w, a] of d.bumps) lift += a * Math.exp(-((((x / W) - c) / w) ** 2));
  return y0 + Hs * (d.at - k * (lift + d.wave * Math.sin((x / W) * 5.3 + d.at * 7)));
}

/** The snow field behind the tree, drawn once per size: soft drifts, rim light and a little glitter. */
function paintSnow(canvas, W, H, horizon) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const Hs = Math.max(24, H - horizon);
  const pad = Hs * 0.16 * clamp(W / Hs / 1.6, 1, 2.6) + 6; // the farthest crests rise a little above the horizon
  const top = horizon - pad;
  const ch = H - top;
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(ch * dpr));
  canvas.style.top = `${top.toFixed(1)}px`;
  canvas.style.height = `${ch.toFixed(1)}px`;
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, ch);
  const y0 = pad; // horizon in canvas space
  const step = Math.max(2, W / 160);
  const rnd = seeded(1712);
  DRIFTS.forEach((d, i) => {
    const pts = [];
    for (let x = -step; x <= W + step; x += step) pts.push([x, crest(d, W, x, y0, Hs)]);
    const minY = Math.min(...pts.map((q) => q[1]));
    const depth = Hs * (i === 0 ? 1.1 : 0.62);
    const g = c.createLinearGradient(0, minY, 0, minY + depth);
    const [a, b, e, f] = d.colors;
    g.addColorStop(0, `rgb(${a})`);
    g.addColorStop(0.1, `rgb(${b})`);
    g.addColorStop(0.45, `rgb(${e})`);
    g.addColorStop(1, `rgb(${f})`);
    c.beginPath();
    c.moveTo(pts[0][0], ch + 2);
    for (const [x, y] of pts) c.lineTo(x, y);
    c.lineTo(pts[pts.length - 1][0], ch + 2);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    // moonlit rim along the crest: brightest on the tops of the mounds, gone where the crest is low
    const lows = pts.map((q) => q[1]);
    const maxY = Math.max(...lows);
    const rim = c.createLinearGradient(0, 0, W, 0);
    for (let k = 0; k <= 16; k += 1) {
      const y = crest(d, W, (W * k) / 16, y0, Hs);
      const lift = maxY - minY > 0.5 ? (maxY - y) / (maxY - minY) : 1;
      rim.addColorStop(k / 16, `rgba(255, 232, 226, ${(d.rim * (0.08 + 0.92 * lift * lift)).toFixed(3)})`);
    }
    c.save();
    c.beginPath();
    pts.forEach(([x, y], k) => (k ? c.lineTo(x, y + 0.6) : c.moveTo(x, y + 0.6)));
    c.strokeStyle = rim;
    c.lineWidth = 1.2;
    c.shadowColor = `rgba(255, 214, 206, ${(d.rim * 0.8).toFixed(3)})`;
    c.shadowBlur = 3 * dpr;
    c.stroke();
    c.restore();
    // glitter close under the crest
    const n = Math.round((W / 390) * (26 - i * 4));
    for (let k = 0; k < n; k += 1) {
      const x = rnd() * W;
      const y = crest(d, W, x, y0, Hs) + rnd() ** 2 * Hs * 0.16 + 1.5;
      const r = 0.35 + rnd() * 0.5;
      c.fillStyle = `rgba(255, 244, 236, ${(0.25 + rnd() * 0.5).toFixed(2)})`;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  });
  // fine grain, so the snow reads as a surface rather than a flat fill
  const grains = Math.round((W * Hs) / 90);
  for (let k = 0; k < grains; k += 1) {
    const x = rnd() * W;
    const y = y0 + rnd() * Hs;
    c.fillStyle = rnd() < 0.5 ? 'rgba(255, 248, 244, 0.05)' : 'rgba(38, 6, 17, 0.06)';
    c.fillRect(x, y, 0.8, 0.8);
  }
}

/** A drift of snow in front of the lowest branches, so the tree stands in the snow, not on it. */
function paintMound(canvas, w, hgt) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(hgt * dpr));
  const c = canvas.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, w, hgt);
  const pts = [];
  const step = Math.max(1.5, w / 140);
  for (let x = 0; x <= w + step; x += step) {
    const t = (x - w / 2) / (w * 0.3);
    const bump = Math.exp(-(t ** 2));
    // a rounded drift with a couple of soft lumps along its crest, never a straight line
    pts.push([x, hgt * (0.64 - 0.44 * bump - 0.035 * Math.sin((x / w) * 21) * bump - 0.02 * Math.sin((x / w) * 47 + 1.3) * bump)]);
  }
  const g = c.createLinearGradient(0, hgt * 0.18, 0, hgt);
  g.addColorStop(0, 'rgb(196, 142, 156)');
  g.addColorStop(0.16, 'rgb(162, 108, 124)');
  g.addColorStop(0.55, 'rgb(134, 84, 100)');
  g.addColorStop(1, 'rgb(122, 74, 90)');
  c.beginPath();
  c.moveTo(0, hgt + 2);
  for (const [x, y] of pts) c.lineTo(x, y);
  c.lineTo(w, hgt + 2);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.save();
  c.beginPath();
  pts.forEach(([x, y], k) => (k ? c.lineTo(x, y + 0.6) : c.moveTo(x, y + 0.6)));
  c.strokeStyle = 'rgba(255, 234, 228, 0.42)';
  c.lineWidth = 1;
  c.shadowColor = 'rgba(255, 214, 206, 0.5)';
  c.shadowBlur = 5;
  c.stroke();
  c.restore();
  // fade both ends and the bottom into the snow behind
  c.globalCompositeOperation = 'destination-in';
  const fx = c.createLinearGradient(0, 0, w, 0);
  fx.addColorStop(0, 'rgba(0, 0, 0, 0)');
  fx.addColorStop(0.2, 'rgba(0, 0, 0, 1)');
  fx.addColorStop(0.8, 'rgba(0, 0, 0, 1)');
  fx.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = fx;
  c.fillRect(0, 0, w, hgt);
  const fy = c.createLinearGradient(0, 0, 0, hgt);
  fy.addColorStop(0, 'rgba(0, 0, 0, 1)');
  fy.addColorStop(0.7, 'rgba(0, 0, 0, 1)');
  fy.addColorStop(1, 'rgba(0, 0, 0, 0)');
  c.fillStyle = fy;
  c.fillRect(0, 0, w, hgt);
  c.globalCompositeOperation = 'source-over';
}

function lookOf(gift) {
  return gift && TREES[gift.tree] ? gift.tree : 'classic';
}

export default {
  id: 'xtree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift) {
    const look = lookOf(gift);
    const stills = [];
    if (usesPlate(look)) {
      // the clip downloads while the earlier screens show; an already-lit tree only needs its last frame
      if (gift && gift.lit) stills.push(PLATE.end);
      else {
        // reduced motion shows the two stills only: the clip itself is never fetched
        if (!prefersReducedMotion()) warmFramePlate(PLATE.src);
        stills.push(PLATE.start, PLATE.end);
      }
    }
    for (const src of [...stills, baseSrc(look), litSrc(look), STAR_SRC, PINES_SRC]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      if (img.decode) img.decode().catch(() => {});
    }
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const look = lookOf(ctx.gift);
    const lit = Boolean(ctx.gift.lit);
    const bare = stage.closest('.film')?.dataset.bare === '1';
    const speed = reduced ? 0.45 : 1;
    // The film's song: playing already when the tap that opened the film started it (then nothing
    // changes). After "Watch again", which stopped it a moment ago, it comes back from 0:00 with the tree.
    if (!lit) { try { if (!ctx.audio.currentMusic()) ctx.audio.restartMusic(); } catch { /* music is optional */ } }

    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, ms);
      timers.add(id);
      return id;
    };
    let raf = 0;
    ctx.cleanup(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const id of timers) clearTimeout(id);
      timers.clear();
    });

    const img = (cls, src, w, hgt) => h('img', {
      class: cls,
      attrs: { src, alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true', width: String(w), height: String(hgt) },
    });
    const base = img('xt-tree__img xt-tree__base', baseSrc(look), TREE_ART.w, TREE_ART.h);
    const litLayer = img(['xt-tree__img', 'xt-tree__lit', lit && 'is-on'], litSrc(look), TREE_ART.w, TREE_ART.h);
    const pines = img('xt-pines', PINES_SRC, PINES_ART.w, PINES_ART.h);
    const starArt = img('xt-star__art', STAR_SRC, 268, 268);
    const div = (cls) => h('div', { class: cls, attrs: { 'aria-hidden': 'true' } });

    const canvas = (cls) => h('canvas', { class: cls, attrs: { 'aria-hidden': 'true' } });
    const sky = canvas('xt-sky');
    const snow = canvas('xt-snow');
    const mound = canvas('xt-tree__mound');
    const tree = h('div', { class: 'xt-tree', attrs: { 'aria-hidden': 'true' } },
      div('xt-tree__pool'),
      div('xt-tree__shadow'),
      div('xt-tree__halo'),
      base,
      litLayer,
      div('xt-tree__flare'),
      mound,
      div('xt-tree__mound-glow'));
    const skyGlints = Array.from({ length: 5 }, () => div('xt-twinkle'));
    const picture = h('div', {
      class: ['xt-picture', `is-${look}`],
      attrs: { role: 'img', 'aria-label': ctx.t('xtree.art') },
    }, sky, ...skyGlints, div('xt-haze'), pines, snow, tree);

    // The star: a button while it waits on the tree, a plain light in the sky of an already-lit tree.
    const star = lit
      ? h('span', { class: 'xt-star is-sky', attrs: { 'aria-hidden': 'true' } })
      : h('button', { class: 'xt-star', type: 'button', attrs: { 'aria-label': ctx.t('xtree.starAria') } });
    const deco = (cls) => h('span', { class: cls, attrs: { 'aria-hidden': 'true' } });
    star.append(deco('xt-star__glow'), deco('xt-star__rays'), starArt,
      deco('xt-star__spark is-a'), deco('xt-star__spark is-b'), deco('xt-star__spark is-c'));
    const trail = h('canvas', { class: 'xt-trail', attrs: { 'aria-hidden': 'true' } });
    const hint = h('p', { class: 'xt-hint' });

    // The classic tree's clip (an already-lit one: its last frame), behind everything else. The drawn
    // art is built as well, as the fallback: it shows when the clip is not ready in time.
    // Reduced motion gets the clip's first and last frames instead (no video at all).
    const plateFor = () => (reduced
      ? stillPlate(later)
      : framePlate({ src: PLATE.src, poster: PLATE.start, end: PLATE.end, cls: 'xt-plate', fps: 120 }));
    const clip = usesPlate(look) && !lit ? plateFor() : null;
    const litStill = usesPlate(look) && lit
      ? h('img', { class: 'xt-plate', attrs: { src: PLATE.end, alt: '', draggable: 'false', decoding: 'async', 'aria-hidden': 'true' } })
      : null;
    let plateEl = clip ? clip.el : litStill;
    let plateOn = false; // set once the clip (or the still) is ready; then the drawn art stays hidden
    if (clip) ctx.cleanup(() => clip.dispose());

    stage.classList.add('xt-rise', `is-${look}`);
    if (reduced) stage.classList.add('is-reduced');
    if (plateEl) stage.append(plateEl);
    if (lit) stage.append(picture, star);
    else stage.append(picture, trail, star, hint);

    const paintCopy = () => {
      picture.setAttribute('aria-label', ctx.t(lit || stage.classList.contains('is-lit') ? 'xtree.artLit' : 'xtree.art'));
      if (!lit) star.setAttribute('aria-label', ctx.t('xtree.starAria'));
      hint.textContent = ctx.t('xtree.hint');
    };
    paintCopy();
    ctx.onLang(paintCopy);

    /* ------------------------------------------------------------ layout */
    let L = computeLayout(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight), bare);
    let starState = lit ? { ...L.end } : { ...L.rest };

    let starSize = '';
    const placeStar = (p) => {
      starState = p;
      const s = L.star;
      const size = `${s.toFixed(1)}px`;
      if (size !== starSize) {
        starSize = size;
        star.style.width = size;
        star.style.height = size;
      }
      star.style.transform = `translate(${(p.x - s / 2).toFixed(2)}px, ${(p.y - s / 2).toFixed(2)}px) scale(${p.s.toFixed(4)})`;
    };

    const px = (v) => `${v.toFixed(1)}px`;
    const applyLayout = () => {
      const W = Math.max(1, stage.clientWidth);
      const H = Math.max(1, stage.clientHeight);
      L = computeLayout(W, H, bare);
      stage.style.setProperty('--xt-horizon', px(L.horizon));
      // exact values, so the tree lands on whole device pixels (1:1 when shown at its native size)
      const exact = (v) => `${+v.toFixed(4)}px`;
      Object.assign(tree.style, { left: exact(L.left), top: exact(L.top), width: exact(L.artW), height: exact(L.artH) });
      Object.assign(pines.style, { top: px(L.horizon - L.pinesH * (1 - PINES_ART.floor * 0.55)), height: px(L.pinesH) });
      paintSky(sky, W, H, Math.min(H, L.horizon + 8), bare ? 0 : CHROME_CLEAR - 14);
      const spots = seeded(77);
      skyGlints.forEach((el, i) => {
        // spread over the sky, away from the top bar and the tree
        const side = i % 2 ? 1 : -1;
        const x = W / 2 + side * (L.bodyW * 0.32 + spots() * (W / 2 - L.bodyW * 0.32 - 12));
        const y = CHROME_CLEAR + 10 + spots() * Math.max(10, L.tip.y - CHROME_CLEAR - 30);
        el.style.left = px(x);
        el.style.top = px(y);
        el.style.animationDelay = `${(i * 0.9 + spots() * 0.6).toFixed(2)}s`;
      });
      paintSnow(snow, W, H, L.horizon);
      // the mound canvas is 140% x 20% of the tree box (xtree.css)
      paintMound(mound, L.artW * 1.4, L.artH * 0.2);
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const tw = Math.max(1, Math.round(W * dpr));
      const th = Math.max(1, Math.round(H * dpr));
      if (trail.width !== tw || trail.height !== th) {
        trail.width = tw;
        trail.height = th;
      }
      if (plateEl) {
        const B = plateBox(W, H);
        Object.assign(plateEl.style, { left: px(B.left), top: px(B.top), width: px(B.w), height: px(B.h) });
        stage.classList.toggle('is-band', B.band);
        stage.style.setProperty('--xt-plate-mid', px(B.top + B.h / 2));
      }
    };
    applyLayout();
    placeStar(lit ? { ...L.end } : { ...L.rest });

    /** With the clip, the (see-through) star button sits over the star in the clip's first frame. */
    const placePlateStar = () => {
      const B = plateBox(L.W, L.H);
      const s = Math.max(56, B.h * PLATE_STAR.size);
      starSize = '';
      star.style.width = `${s.toFixed(1)}px`;
      star.style.height = `${s.toFixed(1)}px`;
      star.style.transform = `translate(${(B.left + B.w * PLATE_STAR.x - s / 2).toFixed(2)}px, ${(B.top + B.h * PLATE_STAR.y - s / 2).toFixed(2)}px)`;
    };

    // Show the art once it is decoded, so nothing ever appears as an empty box.
    const art = [base, litLayer, pines, starArt];
    const ready = Promise.all(art.map((el) => decoded(el, later)));

    if (lit) {
      stage.classList.add('is-lit', 'is-started');
      litLayer.style.setProperty('--xt-reveal', '130%');
      const ro = new ResizeObserver(() => { applyLayout(); placeStar({ ...L.end }); });
      ro.observe(stage);
      ctx.cleanup(() => ro.disconnect());
      await untilAbort(Promise.all([ready, litStill && decoded(litStill, later, PLATE_WAIT)]), signal);
      if (litStill && litStill.naturalWidth > 0) {
        plateOn = true;
        stage.classList.add('has-plate');
      } else if (litStill) {
        litStill.remove();
        plateEl = null;
        stage.classList.remove('is-band');
      }
      stage.classList.add('is-ready');
      await untilAbort(new Promise(() => {}), signal);
      return;
    }

    /* ------------------------------------------------------------ start */
    let started = false;
    let sequenceAt = -1; // ms into the sequence while it runs, so a resize can re-place the star
    let resolveStart;
    const startGate = new Promise((resolve) => { resolveStart = resolve; });

    const ro = new ResizeObserver(() => {
      applyLayout();
      if (plateOn) placePlateStar();
      else placeStar(sequenceAt < 0 ? { ...L.rest } : starAt(L, sequenceAt, reduced));
    });
    ro.observe(stage);
    ctx.cleanup(() => ro.disconnect());

    const begin = ({ gesture = false } = {}) => {
      if (started || signal.aborted) return;
      started = true;
      if (gesture) {
        try { ctx.audio.unlock(); } catch { /* sound can stay locked */ }
      }
      // The film's one song: usually already playing from the tap that opened the film (then this does
      // nothing). Otherwise it starts here, inside the star's tap; without a tap it waits for one.
      try { ctx.audio.playMusic('theme'); } catch { /* music is optional */ }
      star.disabled = true;
      stage.classList.add('is-started');
      resolveStart();
    };

    ctx.listen(star, 'click', (e) => {
      e.stopPropagation();
      begin({ gesture: true });
    });
    ctx.listen(stage, 'click', (e) => {
      if (e.target instanceof Element && e.target.closest('.film-cta, .film-chrome')) return;
      begin({ gesture: true });
    });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]') && e.target !== star) return;
      e.preventDefault();
      begin({ gesture: true });
    });

    // The clip is used when its first frame can show in time; otherwise it goes and the art stays.
    const [, clipReady] = await untilAbort(Promise.all([ready, clip ? clip.ready(PLATE_WAIT) : false]), signal);
    if (clipReady) {
      plateOn = true;
      stage.classList.add('has-plate');
      placePlateStar();
    } else if (clip) {
      clip.dispose();
      clip.el.remove();
      plateEl = null;
      stage.classList.remove('is-band');
    }
    stage.classList.add('is-ready');
    later(() => begin(), reduced ? 700 : AUTO_START);

    await untilAbort(startGate, signal);
    if (signal.aborted) throw abortError();

    if (plateOn) {
      /* ---------------------------------------------------------- the clip */
      // The star's flight and the lights are in the clip. The carol starts as the lights come on.
      const sleep = (ms) => untilAbort(new Promise((resolve) => { later(resolve, ms); }), signal);
      let lightsOn = false;
      const lightUp = () => {
        if (lightsOn) return;
        lightsOn = true;
        stage.classList.add('is-lighting');
        try {
          if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
        } catch { /* music is optional */ }
      };
      let played = false;
      if (reduced) {
        await sleep(LIGHTING_AT * speed);
      } else {
        clip.video.addEventListener('playing', () => later(lightUp, PLATE_LIGHTS), { once: true, signal });
        played = await untilAbort(clip.play(), signal);
      }
      if (!played) {
        // reduced motion, or a clip that could not play: its last frame fades in over the first
        lightUp();
        clip.showEnd(500);
        await sleep(500);
      }
      lightUp();
      stage.classList.add('is-lit');
      paintCopy();
      await sleep(PLATE_HOLD * speed);
      // The last frame stays up as a still while the next scene fades in over this one: the clip itself
      // is let go when the scene ends.
      clip.showEnd(0);
      return;
    }

    /* ------------------------------------------------------------ the sequence */
    stage.classList.add('is-pulsing');
    const glint = makeGlint();
    const tctx = trail.getContext('2d');
    const rnd = seeded(1225);
    const particles = [];
    const twinkles = [];
    let lastEmit = 0;
    let lastTwinkle = 0;
    let lightingStarted = false;
    let litDone = false;

    const drawGlint = (x, y, size, alpha) => {
      if (!glint || alpha <= 0.01 || size <= 0.5) return;
      tctx.globalAlpha = clamp01(alpha);
      tctx.drawImage(glint, x - size / 2, y - size / 2, size, size);
    };

    /** Golden sparkles, the trail and the final glints, all on one canvas. */
    const drawEffects = (ms, p) => {
      if (!tctx) return;
      const W = L.W;
      const H = L.H;
      const dpr = trail.width / W;
      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      tctx.clearRect(0, 0, W, H);
      if (reduced) return;
      tctx.save();
      tctx.globalCompositeOperation = 'lighter';
      const starPx = L.star * p.s;

      // 2. Sparkles gather around the star while it pulses, and stay with it as it lifts off.
      if (ms < PULSE_END + 900) {
        const gather = ms < PULSE_END ? easeOutCubic(ms / PULSE_END) : 1 - clamp01((ms - PULSE_END) / 900);
        for (let i = 0; i < 9; i += 1) {
          const a = i * 2.399 + ms / 900;
          const r = starPx * (1.15 - 0.55 * easeOutCubic(ms / PULSE_END)) * (0.75 + (i % 3) * 0.18);
          const tw = 0.45 + 0.55 * Math.abs(Math.sin(ms / 140 + i * 1.7));
          drawGlint(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.9, (7 + (i % 3) * 3) * tw, 0.85 * gather * tw);
        }
      }

      // 3–4. A tapered golden trail behind the star, shrinking into it once it has arrived.
      if (ms > PULSE_END && ms < LIGHTING_AT + 800) {
        const fade = ms < LIGHTING_AT ? 1 : 1 - clamp01((ms - LIGHTING_AT) / 800);
        const pts = [];
        const n = 36;
        for (let i = 0; i <= n; i += 1) {
          const t = Math.max(PULSE_END, ms - i * 26);
          pts.push(starAt(L, Math.min(t, LIGHTING_AT), false));
        }
        tctx.lineCap = 'round';
        tctx.lineJoin = 'round';
        const unit = L.star / 90;
        for (const pass of [{ w: 18, a: 0.1, c: '232, 184, 91' }, { w: 7, a: 0.32, c: '255, 204, 110' }, { w: 2.4, a: 0.92, c: '255, 246, 218' }]) {
          for (let i = 0; i < n; i += 1) {
            const k = 1 - i / n;
            const a0 = pts[i];
            const a1 = pts[i + 1];
            if (Math.abs(a0.x - a1.x) + Math.abs(a0.y - a1.y) < 0.05) continue;
            tctx.globalAlpha = pass.a * fade * k ** 1.4;
            tctx.strokeStyle = `rgb(${pass.c})`;
            tctx.lineWidth = Math.max(0.6, pass.w * (0.22 + 0.78 * k) * unit);
            tctx.beginPath();
            tctx.moveTo(a0.x, a0.y);
            tctx.lineTo(a1.x, a1.y);
            tctx.stroke();
          }
        }
        // golden dust shed along the way: a few dots, and now and then a glint
        if (ms < LIGHTING_AT && ms - lastEmit > 32) {
          lastEmit = ms;
          particles.push({ x: p.x + (rnd() - 0.5) * starPx * 0.35, y: p.y + (rnd() - 0.3) * starPx * 0.3, vx: (rnd() - 0.5) * 0.014, vy: 0.006 + rnd() * 0.02, born: ms, life: 700 + rnd() * 700, r: 0.6 + rnd() * 1.1, glint: rnd() < 0.28 && ms > PULSE_END + 400 });
        }
      }
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const q = particles[i];
        const age = ms - q.born;
        if (age > q.life) { particles.splice(i, 1); continue; }
        const k = 1 - age / q.life;
        const x = q.x + q.vx * age;
        const y = q.y + q.vy * age;
        if (q.glint) {
          drawGlint(x, y, (5 + q.r * 4) * (0.6 + 0.4 * Math.abs(Math.sin(age / 90))), 0.9 * k);
          continue;
        }
        tctx.globalAlpha = 0.85 * k;
        tctx.fillStyle = 'rgb(255, 222, 140)';
        tctx.beginPath();
        tctx.arc(x, y, q.r * (0.5 + 0.5 * k), 0, Math.PI * 2);
        tctx.fill();
      }

      // 5–10. A glint or two where the lights are coming on.
      // None on the peak itself, where the star stood: only one star-like light at a time.
      const front = lightingAt(ms, false);
      if (ms >= LIGHTING_AT && ms < END_AT && front > 0.12 && ms - lastTwinkle > 210) {
        lastTwinkle = ms;
        const y = L.top + L.artH * (TREE_ART.tipY + (TREE_ART.bottom - TREE_ART.tipY) * front);
        const half = (L.bodyW / 2) * clamp01((y - L.tip.y) / L.bodyH) * 0.85;
        twinkles.push({ x: L.tip.x + (rnd() * 2 - 1) * half, y: y - rnd() * L.bodyH * 0.04, born: ms, life: 700, size: 9 + rnd() * 6 });
      }
      // 11. Restrained sparkle around the finished tree and the star.
      if (ms >= END_AT - 300 && ms - lastTwinkle > 190 && twinkles.length < 9) {
        lastTwinkle = ms;
        const yy = rnd();
        const y = L.tip.y + L.bodyH * (0.14 + 0.8 * yy);
        const half = (L.bodyW / 2) * (0.14 + 0.8 * yy) * 0.92;
        twinkles.push({ x: L.tip.x + (rnd() * 2 - 1) * half, y, born: ms, life: 900 + rnd() * 500, size: 9 + rnd() * 8 });
      }
      for (let i = twinkles.length - 1; i >= 0; i -= 1) {
        const q = twinkles[i];
        const age = ms - q.born;
        if (age > q.life) { twinkles.splice(i, 1); continue; }
        const k = Math.sin(Math.PI * (age / q.life));
        drawGlint(q.x, q.y, q.size * (0.6 + 0.4 * k), 0.9 * k);
      }
      if (ms >= LIGHTING_AT) {
        // the star keeps a couple of slow glints of its own
        for (let i = 0; i < 2; i += 1) {
          const k = Math.abs(Math.sin(ms / 620 + i * 1.9));
          const a = ms / 2600 + i * Math.PI;
          drawGlint(p.x + Math.cos(a) * starPx * 0.78, p.y + Math.sin(a) * starPx * 0.62, 6 + 5 * k, 0.7 * k);
        }
      }
      tctx.restore();
    };

    const startedAt = performance.now();
    await untilAbort(new Promise((resolve) => {
      const tick = (now) => {
        const ms = (now - startedAt) / speed;
        sequenceAt = ms;
        const p = starAt(L, ms, reduced);
        placeStar(p);

        if (ms >= PULSE_END) stage.classList.add('is-flying');
        if (reduced && ms >= REDUCED_HOP) stage.classList.add('is-arrived');

        if (ms >= LIGHTING_AT && !lightingStarted) {
          lightingStarted = true;
          stage.classList.add('is-lighting');
          litLayer.classList.add('is-on');
          // Snowman plays as the tree lights, then the music-box theme returns.
          try {
            if (ctx.audio.isUnlocked()) ctx.audio.playMusic('carol', { fade: 0.85, then: 'theme', level: 1 });
          } catch { /* music is optional */ }
        }
        if (ms >= LIGHTING_AT && !litDone) {
          const front = lightingAt(ms, reduced);
          const start = TREE_ART.tipY * 100 - 2;
          const end = TREE_ART.bottom * 100 + FEATHER + 3;
          litLayer.style.setProperty('--xt-reveal', `${(start + front * (end - start)).toFixed(2)}%`);
          stage.style.setProperty('--xt-glow', front.toFixed(3));
        }

        drawEffects(ms, p);
        stage.dataset.time = String(Math.round(ms));

        if (ms >= END_AT && !litDone) {
          litDone = true;
          stage.classList.add('is-lit');
          litLayer.style.setProperty('--xt-reveal', '130%');
          stage.style.setProperty('--xt-glow', '1');
          paintCopy();
        }
        if (ms >= END_AT + HOLD) {
          raf = 0;
          resolve();
          return;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }), signal);

    // The star stays glowing in the sky while the scene fades out.
    placeStar(starState);
    if (tctx) tctx.clearRect(0, 0, trail.width, trail.height);
  },
};
