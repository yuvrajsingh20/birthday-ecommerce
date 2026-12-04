/**
 * Scene "fireworks": light up the sky. Our own scene (it has no counterpart in the reference).
 *
 * Sequence (seconds of visible time: the scene clock stops while the tab is hidden)
 *   0       "Light up the sky ✨" and a pulsing pill "tap anywhere for fireworks" rise in over the
 *           night backdrop, with a quiet city skyline along the bottom (drawn here as inline SVG).
 *   tap     A rocket climbs from behind the rooftops (x near the tap) with a glowing trail and
 *           bursts at the tap point: peony, ring, willow or crossette, 60-110 stars in gold, pink,
 *           teal, lilac, coral and white. The burst lights up the sky around it for a moment.
 *           Sound: 'whoosh' on launch, 'pop' + 'sparkle' on each burst.
 *   idle    Without taps a rocket goes up by itself at 1.2 s, then every 1.6 s.
 *   2.6     A tap hint pulses in the sky if it has not been tapped yet.
 *   finale  After the 6th burst (+0.5 s) or at 9 s: 8 rockets burst across the sky within ~1.6 s,
 *           the last a big golden willow over the centre. Then "Happy Birthday, {name}!" scales
 *           in (cream, pink and gold glow) with a soft halo.
 *   +1.8    "One more thing 🎁". The sky stays playable (and keeps itself alive every 2.6 s)
 *           until the button is pressed; then the fireworks fade and play() resolves.
 *
 * Keyboard: Enter/Space (anywhere, or on the focused sky button) launches a firework at a random
 * spot; once the button is shown, Enter/Space anywhere presses it.
 * Reduced motion: no rockets and no moving particles. Taps and the idle timer show static
 * glowing bursts that fade in and out; the finale is three of them and a faded-in headline.
 *
 * Rendering: one DPR-aware canvas behind the text. Trails come from a translucent
 * 'destination-out' clear each frame (only over the area lit in the last half second); stars are
 * short streaks drawn with 'lighter' in saturated inks, batched by colour, width and alpha step
 * (one stroke() per batch), plus soft glow sprites on a few; willow stars draw their recent path as
 * a tapering tail. Burst areas are wiped with clearRect once they have gone dark (8-bit fading
 * leaves faint traces). Live particles are capped (CAP); trail sparks and embers are skipped near
 * the cap. The loop skips frames while the document is hidden, idles when the sky is empty and
 * stops with the scene.
 */
import { h, fromHTML, animate, clamp, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/fireworks.js';

register(strings);

const TAU = Math.PI * 2;

/** The show palette (gold, pink, teal, lilac, coral, white) + two internal tones (rocket trail, willow
 *  ember), as seen in glows and in the light each burst throws on the sky. */
const COLORS = ['#ffcb57', '#ff67ab', '#33e0cb', '#b394ff', '#ff8759', '#fff3e2', '#ffd9a6', '#ffa847'];
/** The same hues, more saturated, for the additive streaks: where light piles up ('lighter') it gets
 *  brighter and hotter but keeps its colour instead of bleaching to white. */
const INK = ['#ffae2b', '#ff3d8f', '#12d6be', '#8f55ff', '#ff6633', '#fff0d8', '#ffbf73', '#ff8f24'];
const GOLD = 0;
const PINK = 1;
const TEAL = 2;
const LILAC = 3;
const CORAL = 4;
const WHITE = 5;
const TRAIL = 6;
const EMBER = 7;
const SHOW = [GOLD, PINK, TEAL, LILAC, CORAL, WHITE];
/** Second colours that sit well with each show colour (inner shell, ring pistil, crossette split). */
const PAIR = [[PINK, WHITE, CORAL], [GOLD, LILAC, WHITE], [WHITE, LILAC, GOLD], [PINK, TEAL, WHITE], [GOLD, TEAL, WHITE], [GOLD, PINK, TEAL]];

const PEONY = 0;
const RING = 1;
const WILLOW = 2;
const CROSSETTE = 3;
const TYPE_WEIGHTS = [0.36, 0.25, 0.15, 0.24];
const POP_PITCH = [0.66, 0.76, 0.56, 0.82]; // lower = deeper boom

const K_PLAIN = 0;
const K_WILLOW = 1; // long drooping tail + a few falling embers
const K_CROSS = 2;  // splits in four when it dies
const TAIL = 12;    // willow tail: recent positions kept per star...
const TAIL_DT = 0.065; // ...one every this many seconds
/** Tail bands, newest first: [from, to] in history points, alpha. Redrawn faintly every frame, the
 *  fading canvas turns them into a steady glow that tapers off behind the star. */
const TAIL_BANDS = [[0, 4, 0.12], [4, 8, 0.065], [8, 11, 0.032]];

const WIDTHS = [1.2, 1.9, 2.7];
const STEPS = 6;            // alpha steps per draw batch
const CAP = 900;            // live particles (soft); spawn() refuses past HARD
const HARD = CAP + 100;
const FADE = 0.17;          // share of the trails cleared per 60 Hz frame
const NB = COLORS.length * WIDTHS.length * (STEPS + 1);

const T = {
  firstAuto: 1.2,  // idle: first rocket by itself
  autoEvery: 1.6,  // idle: then every
  autoAfter: 2.6,  // after the headline
  hint: 2.6,       // tap hint if the sky has not been tapped
  bursts: 6,       // bursts before the finale...
  beat: 0.5,       // ...plus a beat to let the 6th bloom
  finaleAt: 9,     // or at the latest
  gap: 0.23,       // between finale bursts (8 bursts in 1.61 s)
  firstGap: 0.6,   // finale start -> first finale burst
  cta: 1.8,        // headline -> button
  minTap: 0.03,    // between two launches from taps (two fingers at once both count)
  minKey: 0.14,    // between two launches from the keyboard (a held key repeats)
  rmFirst: 0.5,    // reduced motion: static bursts by themselves...
  rmEvery: 1.1,
  rmFinaleAt: 3.6, // ...and the finale
};

/* ------------------------------------------------------------------ small helpers */

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rand = (a, b) => a + Math.random() * (b - a);

/** Tiny seeded generator (xorshift) so the skyline keeps its character across re-layouts. */
function seeded(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/** Resolve with `p`, or reject with an AbortError as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); });
  });
}

/** Soft round glow per colour (white-hot centre), drawn once and reused as a sprite. */
let SPRITES = null;
function sprites() {
  if (SPRITES) return SPRITES;
  SPRITES = COLORS.map((hex) => {
    const s = 64;
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const g = c.getContext('2d');
    const [r, gr, b] = rgb(hex);
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.14, `rgba(${r},${gr},${b},0.95)`);
    grd.addColorStop(0.4, `rgba(${r},${gr},${b},0.3)`);
    grd.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
    return c;
  });
  return SPRITES;
}

/* ------------------------------------------------------------------ skyline (our own art, generated) */

/**
 * A city silhouette `w` x `ht` px: a taller, softer back row and a darker front row with rooftop
 * water tanks, small domes, a few trees and warm lit windows (a handful of them blink).
 */
function cityArt(w, ht, seed, uid) {
  const rnd = seeded(seed);
  const rr = (a, b) => a + rnd() * (b - a);
  const kw = clamp(w / 1100, 0.62, 1); // slimmer blocks on narrow screens
  const f = (v) => Math.round(v * 10) / 10;
  const rect = (x, y, rw, rh) => `M${f(x)} ${f(y)}h${f(rw)}v${f(rh)}h${f(-rw)}z`;
  let back = '';
  let backWin = '';
  let front = '';
  let frontWin = '';
  let blink = '';
  let blinks = 0;

  // back row: taller blocks, some with a setback and a mast
  for (let x = -rr(0, 24); x < w;) {
    const tower = rnd() < 0.12;
    const bw = (tower ? rr(18, 30) : rr(26, 72)) * kw;
    const bh = ht * (tower ? rr(0.8, 0.9) : rr(0.44, 0.76));
    const top = ht - bh;
    back += rect(x, top, bw, bh + 1);
    if (tower) back += rect(x + bw / 2 - 0.8, top - ht * 0.08, 1.6, ht * 0.08 + 0.5);
    else if (rnd() < 0.3) {
      const sw = bw * rr(0.38, 0.6);
      const sx = x + (bw - sw) / 2;
      const sh = ht * rr(0.05, 0.09);
      back += rect(sx, top - sh, sw, sh + 0.5);
      if (rnd() < 0.55) back += rect(sx + sw / 2 - 0.8, top - sh - ht * rr(0.05, 0.1), 1.6, ht * 0.1 + 0.5);
    }
    for (let wy = top + 7; wy < ht - 8; wy += 8.5) {
      for (let wx = x + 5; wx < x + bw - 6; wx += 7) if (rnd() < 0.075) backWin += rect(wx, wy, 2.4, 3.2);
    }
    x += bw + (rnd() < 0.22 ? rr(3, 12) : -rr(0, 5));
  }

  // front row: lower and darker, with rooftop details
  for (let x = -rr(0, 16); x < w;) {
    if (rnd() < 0.13) {
      // a pair of round trees
      const r1 = rr(6, 11);
      const cx = x + r1 + 1;
      const cy = ht - r1 * rr(1.1, 1.6);
      front += `M${f(cx - r1)} ${f(cy)}a${f(r1)} ${f(r1)} 0 1 0 ${f(2 * r1)} 0a${f(r1)} ${f(r1)} 0 1 0 ${f(-2 * r1)} 0z`;
      front += rect(cx - 1, cy, 2, ht - cy + 1);
      const r2 = r1 * rr(0.6, 0.85);
      const cx2 = cx + r1 + r2 * 0.6;
      const cy2 = ht - r2 * rr(1.1, 1.4);
      front += `M${f(cx2 - r2)} ${f(cy2)}a${f(r2)} ${f(r2)} 0 1 0 ${f(2 * r2)} 0a${f(r2)} ${f(r2)} 0 1 0 ${f(-2 * r2)} 0z`;
      front += rect(cx2 - 1, cy2, 2, ht - cy2 + 1);
      x = cx2 + r2 + rr(1, 4);
      continue;
    }
    const bw = rr(22, 60) * kw;
    const bh = ht * rr(0.18, 0.46);
    const top = ht - bh;
    front += rect(x, top, bw, bh + 1);
    const deco = rnd();
    if (deco < 0.24 && bw > 24) {
      // water tank on two legs
      const tw = rr(9, 13);
      const th = rr(6, 8);
      const tx = x + rr(3, bw - tw - 3);
      const legs = rr(3, 5);
      front += rect(tx, top - legs - th, tw, th);
      front += rect(tx + 1.5, top - legs - 0.5, 1.4, legs + 1);
      front += rect(tx + tw - 2.9, top - legs - 0.5, 1.4, legs + 1);
    } else if (deco < 0.36) {
      // small dome with a finial
      const r = Math.min(bw * rr(0.2, 0.3), ht * 0.12);
      const cx = x + bw / 2;
      front += `M${f(cx - r)} ${f(top + 0.5)}a${f(r)} ${f(r * 1.1)} 0 0 1 ${f(2 * r)} 0z`;
      front += rect(cx - 0.7, top - r * 1.1 - 4, 1.4, 5);
    } else if (deco < 0.56) {
      // parapet step
      const pw = bw * rr(0.3, 0.5);
      front += rect(rnd() < 0.5 ? x : x + bw - pw, top - ht * rr(0.04, 0.08), pw, ht * 0.08 + 0.5);
    }
    for (let wy = top + 6; wy < ht - 7; wy += 9) {
      for (let wx = x + 5; wx < x + bw - 6; wx += 7.5) {
        if (rnd() >= 0.17) continue;
        if (blinks < 7 && rnd() < 0.09) {
          blinks++;
          blink += `<rect class="fw-tw" x="${f(wx)}" y="${f(wy)}" width="2.6" height="3.4" style="animation-duration:${f(rr(4.5, 9))}s;animation-delay:${f(-rr(0, 9))}s"/>`;
        } else {
          frontWin += rect(wx, wy, 2.6, 3.4);
        }
      }
    }
    x += bw + (rnd() < 0.3 ? rr(2, 9) : 0);
  }

  return `<svg viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${uid}-b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#2c1335"/>
        <stop offset="1" stop-color="#1c0a22"/>
      </linearGradient>
      <linearGradient id="${uid}-f" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#170819"/>
        <stop offset="1" stop-color="#0e0410"/>
      </linearGradient>
    </defs>
    <path d="${back}" fill="url(#${uid}-b)"/>
    <path d="${backWin}" fill="#ffcf91" opacity="0.3"/>
    <path d="${front}" fill="url(#${uid}-f)"/>
    <path d="${frontWin}" fill="#ffd28e" opacity="0.82"/>
    <g fill="#ffd28e" opacity="0.82">${blink}</g>
  </svg>`;
}

/* ------------------------------------------------------------------ the sky (particles on a canvas) */

function createSky(canvas, { reduced, onLaunch, onBurst }) {
  const g = canvas.getContext('2d');
  const glow = sprites();
  let W = 1;
  let H = 1;
  let dpr = 1;
  let R0 = 150;   // typical burst radius for this stage
  let dens = 1;   // fewer stars on small screens
  const parts = [];
  const pool = [];
  const rockets = [];
  const statics = [];
  const flashes = [];
  const scratch = {};
  // draw batches (counting sort into one buffer; no per-frame allocation)
  const segs = new Float32Array(HARD * 4);
  const counts = new Int32Array(NB);
  const starts = new Int32Array(NB);
  const fills = new Int32Array(NB);
  let idle = 0;   // frames drawn with an empty sky; -1 once fully cleared
  // 8-bit 'destination-out' never takes the last 1-2 alpha levels to zero, so faint traces would
  // linger. Each burst / rocket column registers its box; once its light has faded and no live
  // star is near, the box is wiped with clearRect.
  const dirty = [];
  let time = 0;
  let sweepIn = 0.3;
  // Only the part of the sky that held light in the last BOX_N frames is faded each frame (older
  // traces are down to the last 1-2 levels by then, which the sweeps wipe). Saves fill on phones.
  const BOX_N = 30;
  const boxes = new Float32Array(BOX_N * 4).fill(-1);
  let boxAt = 0;
  let bx0 = 0;
  let by0 = 0;
  let bx1 = 0;
  let by1 = 0;
  const grow = (x, y, m) => {
    if (x - m < bx0) bx0 = x - m;
    if (x + m > bx1) bx1 = x + m;
    if (y - m < by0) by0 = y - m;
    if (y + m > by1) by1 = y + m;
  };
  let lastType = -1;
  let lastCol = -1;
  let shots = 0;

  function resize(w, h) {
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (Math.abs(w - W) < 0.5 && Math.abs(h - H) < 0.5 && d === dpr) return;
    W = Math.max(1, w);
    H = Math.max(1, h);
    dpr = d;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.lineCap = 'round';
    R0 = clamp(Math.min(W * 0.3, H * 0.25), 92, 215);
    dens = W < 560 ? 0.76 : 1;
    idle = 0;
    dirty.length = 0; // the canvas starts blank again
    boxes.fill(-1);
  }

  function nextType() {
    shots++;
    if (shots === 1) { lastType = PEONY; return PEONY; } // open with a crowd-pleaser
    let type = lastType;
    for (let i = 0; i < 6 && type === lastType; i++) {
      let r = Math.random();
      type = 0;
      while (type < TYPE_WEIGHTS.length - 1 && r >= TYPE_WEIGHTS[type]) { r -= TYPE_WEIGHTS[type]; type++; }
    }
    lastType = type;
    return type;
  }

  function nextCol() {
    let c = lastCol;
    while (c === lastCol) c = SHOW[(Math.random() * SHOW.length) | 0];
    lastCol = c;
    return c;
  }

  function spawn(x, y, vx, vy, col, ttl, drag, grav, wi) {
    if (parts.length >= HARD) return scratch;
    const p = pool.pop() || {};
    p.x = x; p.y = y; p.x1 = x; p.y1 = y;
    p.vx = vx; p.vy = vy;
    p.col = col; p.wi = wi;
    p.age = 0; p.ttl = ttl;
    p.drag = drag; p.grav = grav;
    p.kind = K_PLAIN; p.a0 = 1; p.hold = 0.5;
    p.flick = 0; p.crackle = false; p.glow = false; // flick: share of life after which it twinkles
    p.emit = 0; p.c2 = col; p.swap = 0; p.sp = 0; p.bi = -1;
    parts.push(p);
    return p;
  }

  /* ---- burst shapes ---- */

  /** Point on a sphere seen from the front: a shell that looks round and deep. */
  function sphere(out) {
    const z = Math.random() * 2 - 1;
    const a = Math.random() * TAU;
    const s = Math.sqrt(1 - z * z);
    out[0] = Math.cos(a) * s;
    out[1] = Math.sin(a) * s;
  }
  const dir = [0, 0];

  function peony(x, y, R, c1, c2, n, variant) {
    const k = 1.9;
    const v0 = R * k;
    const grav = R * 0.5;
    const inner = Math.round(n * 0.26);
    const shift = variant === 2; // stars that turn to the second colour mid-flight
    for (let i = 0; i < n; i++) {
      const core = i < inner;
      sphere(dir);
      const sp = v0 * (core ? 0.5 : 1) * rand(0.93, 1.02);
      const p = spawn(x, y, dir[0] * sp, dir[1] * sp, core && !shift ? c2 : c1, rand(1.45, 1.95) * (core ? 0.84 : 1), k, grav, core ? 1 : (Math.random() < 0.5 ? 2 : 1));
      p.hold = 0.55;
      if (core) continue;
      if (shift) { p.c2 = c2; p.swap = p.ttl * rand(0.42, 0.52); }
      if (variant === 1) { p.flick = 0.4; p.crackle = Math.random() < 0.3; }
      if (Math.random() < 0.3) p.glow = true;
    }
  }

  function ring(x, y, R, c1, c2, n) {
    const k = 1.8;
    const v0 = R * k * 0.96;
    const grav = R * 0.5;
    const tilt = rand(0.34, 1);
    const rot = rand(0, Math.PI);
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const pistil = Math.round(n * 0.18);
    const m = n - pistil;
    const off = rand(0, TAU);
    for (let i = 0; i < m; i++) {
      const a = off + (i / m) * TAU;
      const ux = Math.cos(a);
      const uy = Math.sin(a) * tilt;
      const sp = v0 * rand(0.98, 1.02);
      const p = spawn(x, y, (ux * cr - uy * sr) * sp, (ux * sr + uy * cr) * sp, c1, rand(1.35, 1.7), k, grav, 2);
      p.hold = 0.6;
      if (i % 4 === 0) p.glow = true;
    }
    for (let i = 0; i < pistil; i++) {
      const a = Math.random() * TAU;
      const sp = v0 * rand(0.1, 0.3);
      const p = spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, c2, rand(0.9, 1.3), 2.4, grav, 1);
      p.flick = 0.3;
    }
  }

  function willow(x, y, R, n) {
    const k = 2.5;
    const v0 = R * k * 0.92;
    const grav = R * 0.8;
    for (let i = 0; i < n; i++) {
      sphere(dir);
      const sp = v0 * rand(0.9, 1.02);
      const p = spawn(x, y, dir[0] * sp, dir[1] * sp, GOLD, rand(2.8, 3.6), k, grav, 1);
      p.kind = K_WILLOW;
      if (!p.hist) p.hist = new Float32Array(TAIL * 2);
      p.hn = 0;
      p.hp = 0;
      p.ht = 0;
      p.emit = rand(0.15, 0.4);
      p.hold = 0.45;
      p.flick = Math.random() < 0.6 ? 0.62 : 0;
      if (Math.random() < 0.2) p.glow = true;
    }
  }

  function crossette(x, y, R, c1, c2, n) {
    const k = 1.3;
    const v0 = R * k * 0.82;
    const grav = R * 0.45;
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU + rand(-0.08, 0.08);
      const sp = v0 * rand(0.9, 1.05);
      const p = spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, c1, rand(0.55, 0.72), k, grav, 2);
      p.kind = K_CROSS;
      p.c2 = c2;
      p.hold = 0.86;
      p.glow = true;
      p.sp = R * 0.8;
    }
  }

  function split(p) {
    const a = Math.atan2(p.vy, p.vx) + Math.PI / 4;
    for (let j = 0; j < 4; j++) {
      const b = a + (j * Math.PI) / 2;
      const c = spawn(p.x, p.y, Math.cos(b) * p.sp + p.vx * 0.3, Math.sin(b) * p.sp + p.vy * 0.3, p.c2, rand(0.6, 0.9), 2.1, p.grav, 1);
      c.flick = 0.3;
      c.hold = 0.4;
    }
    flashes.push({ x: p.x, y: p.y, r: 9, col: p.c2 });
  }

  function crackle(p) {
    for (let j = 0; j < 2; j++) {
      const a = Math.random() * TAU;
      const sp = rand(20, 60);
      const c = spawn(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp, WHITE, rand(0.1, 0.2), 3, 0, 0);
      c.hold = 0.2;
    }
  }

  function markDirty(x0, y0, x1, y1, after) {
    dirty.push({ x0, y0, x1, y1, at: time + after });
  }

  /** Is any live light close enough to `d` that wiping it could cut a trail? Young stars are fast
   *  and drag long trails (a willow's tail remembers ~0.8 s), so they count from further away. */
  function nearLife(d) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const m = p.age < 0.5 || (p.kind === K_WILLOW && p.age < 1.3) ? 170 : 72;
      if (p.x > d.x0 - m && p.x < d.x1 + m && p.y > d.y0 - m && p.y < d.y1 + m) return true;
    }
    for (const r of rockets) if (r.x > d.x0 - 72 && r.x < d.x1 + 72) return true;
    return false;
  }

  function sweep() {
    for (let i = dirty.length - 1; i >= 0; i--) {
      const d = dirty[i];
      if (time < d.at) continue;
      if (nearLife(d)) { d.at = time + 0.4; continue; }
      g.clearRect(d.x0, d.y0, d.x1 - d.x0, d.y1 - d.y0);
      dirty.splice(i, 1);
    }
  }

  function explode(x, y, type, c1, scale) {
    const R = R0 * scale * rand(0.88, 1.1);
    const c2 = PAIR[c1][(Math.random() * 3) | 0];
    const room = Math.max(36, CAP - parts.length);
    const count = (lo, hi, min) => Math.min(room, Math.max(min, Math.round(rand(lo, hi) * dens)));
    if (type === PEONY) peony(x, y, R, c1, c2, count(86, 110, 60), Math.random() < 0.35 ? 1 : (Math.random() < 0.45 ? 2 : 0));
    else if (type === RING) ring(x, y, R, c1, c2, count(72, 92, 60));
    else if (type === WILLOW) willow(x, y, R * 1.05, count(60, 72, 60));
    else crossette(x, y, R, c1, c2, count(14, 18, 12));
    const col = type === WILLOW ? GOLD : c1;
    flashes.push({ x, y, r: R * 0.3, col });
    const reach = type === CROSSETTE ? 1.6 : 1.35;
    markDirty(x - R * reach, y - R * reach, x + R * reach, y + R * (type === WILLOW ? 3.1 : 2.1), type === WILLOW ? 5.6 : 3.3);
    idle = 0;
    onBurst(type, x, y, col, R);
  }

  /* ---- reduced motion: static bursts that fade in and out, nothing moves ---- */

  function staticBurst(x, y, c1) {
    const R = R0 * rand(0.72, 0.9);
    const c2 = PAIR[c1][(Math.random() * 3) | 0];
    const n = Math.round(34 * (dens < 1 ? 0.85 : 1));
    const rays = [];
    const off = rand(0, TAU);
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU + rand(-0.05, 0.05);
      const outer = i % 3 === 2 ? R * rand(0.42, 0.58) : R * rand(0.74, 1);
      const droop = (outer / R) * (outer / R) * R * 0.07;
      rays.push({
        x0: x + Math.cos(a) * R * 0.14,
        y0: y + Math.sin(a) * R * 0.14,
        x1: x + Math.cos(a) * outer,
        y1: y + Math.sin(a) * outer + droop,
        col: i % 3 === 2 ? c2 : c1,
      });
    }
    statics.push({ x, y, R, c1, c2, rays, age: 0, ttl: 2.6 });
    idle = 0;
    onBurst(PEONY, x, y, c1, R);
  }

  function drawStatics(dt) {
    if (!statics.length) {
      if (idle !== -1) { g.clearRect(0, 0, W, H); idle = -1; }
      return;
    }
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let i = statics.length - 1; i >= 0; i--) {
      const s = statics[i];
      s.age += dt;
      if (s.age >= s.ttl) { statics.splice(i, 1); continue; }
      const out = (s.age - 0.9) / (s.ttl - 0.9);
      const a = s.age < 0.35 ? s.age / 0.35 : (out <= 0 ? 1 : 1 - out * out * (3 - 2 * out));
      for (const col of [s.c1, s.c2]) {
        g.globalAlpha = a * 0.55;
        g.strokeStyle = INK[col];
        g.lineWidth = col === s.c1 ? 1.5 : 1.2;
        g.beginPath();
        for (const r of s.rays) if (r.col === col) { g.moveTo(r.x0, r.y0); g.lineTo(r.x1, r.y1); }
        g.stroke();
      }
      g.globalAlpha = a * 0.95;
      for (const r of s.rays) g.drawImage(glow[r.col], r.x1 - 5.5, r.y1 - 5.5, 11, 11);
      g.globalAlpha = a * 0.55;
      g.drawImage(glow[s.c1], s.x - s.R * 0.32, s.y - s.R * 0.32, s.R * 0.64, s.R * 0.64);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  /* ---- rockets ---- */

  function launch(tx, ty, o = {}) {
    const col = o.col == null ? nextCol() : o.col;
    if (reduced) { staticBurst(tx, ty, col); return; }
    const x0 = clamp(tx + rand(-0.5, 0.5) * Math.min(120, W * 0.12), W * 0.04, W * 0.96);
    const y0 = H + 10;
    const dur = o.dur || clamp(0.38 + ((y0 - ty) / H) * 0.62, 0.5, 1);
    rockets.push({
      x0, y0, tx, ty, dur,
      x: x0, y: y0, x1: x0, y1: y0, x2: x0, y2: y0,
      t: 0, acc: 0,
      wob: rand(-7, 7), wf: rand(7, 13),
      type: o.type == null ? nextType() : o.type,
      col,
      scale: o.scale || 1,
    });
    markDirty(Math.min(x0, tx) - 36, ty - 36, Math.max(x0, tx) + 36, H + 10, dur + 1.4);
    idle = 0;
    onLaunch(dur);
  }

  /* ---- frame ---- */

  function step(dt) {
    if (reduced) { drawStatics(dt); return; }
    time += dt;

    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const e = 1 - Math.pow(1 - k, 2.3); // fast off the ground, slowing to the apex
      r.x2 = r.x1; r.y2 = r.y1; r.x1 = r.x; r.y1 = r.y;
      r.x = r.x0 + (r.tx - r.x0) * e + Math.sin(r.t * r.wf) * r.wob * (1 - k);
      r.y = r.y0 + (r.ty - r.y0) * e;
      r.acc += dt * 80;
      while (r.acc >= 1) {
        r.acc -= 1;
        if (parts.length >= CAP * 0.9) continue;
        const u = Math.random();
        const p = spawn(r.x1 + (r.x - r.x1) * u + rand(-1.5, 1.5), r.y1 + (r.y - r.y1) * u + rand(0, 3),
          rand(-24, 24), rand(20, 90), TRAIL, rand(0.28, 0.6), 2.4, 140, 0);
        p.hold = 0.15;
        p.a0 = 0.9;
        p.flick = Math.random() < 0.3 ? 0.2 : 0;
      }
      if (k >= 1) {
        rockets.splice(i, 1);
        explode(r.tx, r.ty, r.type, r.col, r.scale);
      }
    }

    const n0 = parts.length;
    for (let i = n0 - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age >= p.ttl) {
        if (p.kind === K_CROSS) split(p);
        else if (p.crackle && parts.length < CAP) crackle(p);
        const last = parts.pop();
        if (last !== p) parts[i] = last;
        pool.push(p);
        continue;
      }
      const d = Math.exp(-p.drag * dt);
      p.vx *= d;
      p.vy = p.vy * d + p.grav * dt;
      p.x1 = p.x; p.y1 = p.y;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.swap && p.age >= p.swap) { p.col = p.c2; p.swap = 0; }
      if (p.kind === K_WILLOW) {
        p.ht -= dt;
        if (p.ht <= 0) {
          p.ht = TAIL_DT;
          p.hist[p.hp * 2] = p.x;
          p.hist[p.hp * 2 + 1] = p.y;
          p.hp = (p.hp + 1) % TAIL;
          if (p.hn < TAIL) p.hn++;
        }
        p.emit -= dt;
        if (p.emit <= 0) {
          p.emit = rand(0.2, 0.4);
          if (parts.length < CAP * 0.85) {
            const e = spawn(p.x, p.y, p.vx * 0.05 + rand(-6, 6), p.vy * 0.05 + rand(0, 12), EMBER, rand(0.5, 0.85), 2.6, p.grav * 0.35, 0);
            e.hold = 0.15;
            e.a0 = 0.5;
            e.flick = 0.3;
          }
        }
      }
    }
    draw(dt);
    if (dirty.length && (sweepIn -= dt) <= 0) {
      sweepIn = 0.25;
      sweep();
    }
  }

  /** Willow tails: the star's recent path in three fading bands (full and fading stars apart). */
  function drawTails() {
    let any = false;
    for (let i = 0; i < parts.length && !any; i++) any = parts[i].kind === K_WILLOW && parts[i].hn > 1;
    if (!any) return;
    g.strokeStyle = INK[EMBER];
    g.lineWidth = 1.3;
    for (let fading = 0; fading < 2; fading++) {
      for (const [from, to, alpha] of TAIL_BANDS) {
        g.globalAlpha = fading ? alpha * 0.45 : alpha;
        g.beginPath();
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          if (p.kind !== K_WILLOW || p.hn < 2) continue;
          const life = p.age / p.ttl;
          if (life > 0.94 || (life > 0.72) !== !!fading) continue;
          const last = Math.min(to, p.hn - 1);
          if (last <= from) continue;
          if (from === 0) g.moveTo(p.x, p.y);
          for (let k = from; k <= last; k++) {
            const j = (p.hp - 1 - k + TAIL * 2) % TAIL;
            const hx = p.hist[j * 2];
            const hy = p.hist[j * 2 + 1];
            if (k === from && from !== 0) g.moveTo(hx, hy);
            else g.lineTo(hx, hy);
            grow(hx, hy, 4);
          }
        }
        g.stroke();
      }
    }
  }

  function draw(dt) {
    const alive = parts.length || rockets.length || flashes.length;
    if (!alive) {
      if (idle === -1) return;
      if (++idle > 75) {
        // the trails have faded: wipe the last faint traces and rest until the next rocket
        g.clearRect(0, 0, W, H);
        dirty.length = 0;
        boxes.fill(-1);
        idle = -1;
        return;
      }
    } else idle = 0;

    // fade what is already there (keeps trails), then add light on top
    let fx0 = W;
    let fy0 = H;
    let fx1 = 0;
    let fy1 = 0;
    for (let i = 0; i < BOX_N * 4; i += 4) {
      if (boxes[i] < 0 && boxes[i + 2] < 0) continue;
      if (boxes[i] < fx0) fx0 = boxes[i];
      if (boxes[i + 1] < fy0) fy0 = boxes[i + 1];
      if (boxes[i + 2] > fx1) fx1 = boxes[i + 2];
      if (boxes[i + 3] > fy1) fy1 = boxes[i + 3];
    }
    if (fx1 > fx0 && fy1 > fy0) {
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 1 - Math.pow(1 - FADE, dt * 60);
      g.fillStyle = '#000';
      g.fillRect(fx0, fy0, fx1 - fx0, fy1 - fy0);
    }
    g.globalCompositeOperation = 'lighter';
    bx0 = W;
    by0 = H;
    bx1 = 0;
    by1 = 0;

    drawTails();

    // pass 1: alpha (with flicker) and batch of each star
    counts.fill(0);
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const life = p.age / p.ttl;
      let a = life <= p.hold ? 1 : 1 - Math.pow((life - p.hold) / (1 - p.hold), 1.5);
      if (p.flick && life > p.flick && Math.random() < 0.4) a *= 0.2;
      const s = Math.round(a * p.a0 * STEPS);
      if (s <= 0) { p.bi = -1; continue; }
      p.bi = (p.col * WIDTHS.length + p.wi) * (STEPS + 1) + s;
      counts[p.bi]++;
      grow(p.x, p.y, 12);
      grow(p.x1, p.y1, 12);
    }
    let acc = 0;
    for (let b = 0; b < NB; b++) { starts[b] = acc; fills[b] = acc; acc += counts[b]; }
    // pass 2: this frame's stretch of each star's path (the fading canvas keeps the rest)
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.bi < 0) continue;
      const o = fills[p.bi]++ * 4;
      segs[o] = p.x1; segs[o + 1] = p.y1; segs[o + 2] = p.x; segs[o + 3] = p.y;
    }
    for (let b = 0; b < NB; b++) {
      if (!counts[b]) continue;
      const s = b % (STEPS + 1);
      const cw = (b - s) / (STEPS + 1);
      const wi = cw % WIDTHS.length;
      g.globalAlpha = s / STEPS;
      g.strokeStyle = INK[(cw - wi) / WIDTHS.length];
      g.lineWidth = WIDTHS[wi];
      g.beginPath();
      for (let o = starts[b] * 4, end = (starts[b] + counts[b]) * 4; o < end; o += 4) {
        g.moveTo(segs[o], segs[o + 1]);
        g.lineTo(segs[o + 2], segs[o + 3]);
      }
      g.stroke();
    }
    // soft glows on a few bright stars
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.glow || p.bi < 0) continue;
      const a = (p.bi % (STEPS + 1)) / STEPS;
      if (a < 0.34) continue;
      const r = 3.5 + WIDTHS[p.wi] * 2.4;
      g.globalAlpha = a * 0.6;
      g.drawImage(glow[p.col], p.x - r, p.y - r, r * 2, r * 2);
    }
    // rockets: a hot streak and a glowing head
    if (rockets.length) {
      g.globalAlpha = 1;
      g.strokeStyle = INK[TRAIL];
      g.lineWidth = 2.6;
      g.beginPath();
      for (const r of rockets) { g.moveTo(r.x2, r.y2); g.lineTo(r.x, r.y); }
      g.stroke();
      g.globalAlpha = 0.95;
      for (const r of rockets) {
        g.drawImage(glow[TRAIL], r.x - 9, r.y - 9, 18, 18);
        grow(r.x, r.y, 12);
        grow(r.x2, r.y2, 12);
      }
    }
    // burst flashes
    for (const fl of flashes) {
      g.globalAlpha = 0.9;
      g.drawImage(glow[WHITE], fl.x - fl.r, fl.y - fl.r, fl.r * 2, fl.r * 2);
      g.globalAlpha = 0.4;
      g.drawImage(glow[fl.col], fl.x - fl.r * 2.2, fl.y - fl.r * 2.2, fl.r * 4.4, fl.r * 4.4);
      grow(fl.x, fl.y, fl.r * 2.2 + 2);
    }
    flashes.length = 0;
    // remember where light went this frame
    const o = boxAt * 4;
    if (bx1 > bx0) {
      boxes[o] = Math.max(0, bx0);
      boxes[o + 1] = Math.max(0, by0);
      boxes[o + 2] = Math.min(W, bx1);
      boxes[o + 3] = Math.min(H, by1);
    } else boxes.fill(-1, o, o + 4);
    boxAt = (boxAt + 1) % BOX_N;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  return { resize, launch, step };
}

/* ------------------------------------------------------------------ scene */

export default {
  id: 'fireworks',
  backdrop: 'night',
  chrome: 'dark',

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const name = ctx.names.toFirst;
    const uid = `fw${Math.random().toString(36).slice(2, 8)}`;
    const seed = (Math.random() * 0x7fffffff) | 1;

    if (!ctx.audio.currentMusic()) ctx.audio.playMusic('theme');

    /* ---- DOM ---- */
    const lights = [0, 1, 2].map(() => h('div', { class: 'fw-light', attrs: { 'aria-hidden': 'true' } }));
    const canvas = h('canvas', { class: 'fw-canvas', attrs: { 'aria-hidden': 'true' } });
    const city = h('div', { class: 'fw-city', attrs: { 'aria-hidden': 'true' } });
    const skyBtn = h('button', { class: 'fw-sky', type: 'button' });
    const anchor = h('span', { class: 'fw-anchor', attrs: { 'aria-hidden': 'true' } });
    const title = h('h2', { class: 'scene-title fw-title' });
    const subText = h('span', { class: 'fw-sub-text' });
    const sub = h('p', { class: 'scene-sub fw-sub' }, h('span', { class: 'fw-dot', attrs: { 'aria-hidden': 'true' } }), subText);
    const head = h('header', { class: 'fw-head' }, title, sub);
    const lineA = h('span', { class: 'fw-line fw-line--a' });
    const lineB = h('span', { class: 'fw-line fw-line--b' });
    const headline = h('h2', { class: 'fw-headline' }, lineA, lineB);
    const halo = h('div', { class: 'fw-halo', attrs: { 'aria-hidden': 'true' } });
    const float = h('div', { class: 'fw-float' }, halo, headline);
    const hero = h('div', { class: 'fw-hero', hidden: true }, float);
    stage.append(...lights, canvas, city, skyBtn, anchor, head, hero);

    /* ---- headline: the greeting, then the name on its own line (user text via textContent) ---- */
    function renderHeadline() {
      if (!name) {
        lineA.hidden = true;
        lineB.textContent = t('fireworks.headlineAnon');
        return;
      }
      const tpl = String(t('fireworks.headline'));
      const at = tpl.indexOf('{name}');
      const before = at < 0 ? tpl : tpl.slice(0, at).trim();
      const after = at < 0 ? '' : tpl.slice(at + '{name}'.length).trim();
      lineA.textContent = before;
      lineA.hidden = !before;
      lineB.replaceChildren(h('span', { class: 'fw-name', text: name }), after);
    }

    /**
     * Shrink a line that would overflow (long names) instead of letting it spill or break. A few
     * passes, because the display face has an optical-size axis: smaller text is set wider.
     */
    function fitHeadline() {
      if (hero.hidden) return;
      const avail = headline.clientWidth;
      if (!avail) return;
      for (const el of [lineB, lineA]) {
        el.style.fontSize = '';
        el.style.whiteSpace = 'nowrap';
        let fs = parseFloat(getComputedStyle(el).fontSize) || 16;
        for (let pass = 0; pass < 4 && fs > 18; pass++) {
          const need = el.scrollWidth;
          if (need <= avail) break;
          fs = Math.max(18, Math.floor(fs * (avail / need) * 0.98));
          el.style.fontSize = `${fs}px`;
        }
        el.style.whiteSpace = '';
      }
      // keep the name the biggest thing on screen
      const fa = parseFloat(getComputedStyle(lineA).fontSize) || 0;
      const fb = parseFloat(getComputedStyle(lineB).fontSize) || 0;
      if (!lineA.hidden && fb && fa > fb * 0.66) lineA.style.fontSize = `${Math.max(16, Math.floor(fb * 0.66))}px`;
    }

    function render() {
      title.textContent = t('fireworks.title');
      subText.textContent = t('fireworks.sub');
      skyBtn.setAttribute('aria-label', t('fireworks.skyAria'));
      if (!hero.hidden) { renderHeadline(); fitHeadline(); }
    }
    render();
    ctx.onLang(render);

    /* ---- clock: visible time, advanced by the frame loop ---- */
    let clock = 0;
    const tasks = [];
    const at = (delay, fn) => { tasks.push({ due: clock + delay, fn }); };
    const wait = (sec) => new Promise((resolve, reject) => {
      if (signal.aborted) { reject(abortError()); return; }
      const onAbort = () => reject(abortError());
      signal.addEventListener('abort', onAbort, { once: true });
      at(sec, () => { signal.removeEventListener('abort', onAbort); resolve(); });
    });

    /* ---- state ---- */
    let phase = 'play'; // play -> finale -> after -> done
    let tapped = false;
    let lastVia = 'pointer';
    let lastUser = -1;
    let bursts = 0;
    let nextAuto = reduced ? T.rmFirst : T.firstAuto;
    let side = Math.random() < 0.5 ? -1 : 1;
    let W = 1;
    let H = 1;
    const topY = () => Math.max(96, H * 0.12);

    /* ---- the sky lights up around each burst (three soft glows, reused round-robin) ---- */
    let li = 0;
    function lightUp(x, y, col, R) {
      const el = lights[li++ % lights.length];
      const [r, gr, b] = rgb(COLORS[col]);
      const rad = Math.round(R * 2.7);
      el.style.width = `${rad * 2}px`;
      el.style.height = `${rad * 2}px`;
      el.style.transform = `translate(${Math.round(x - rad)}px, ${Math.round(y - rad)}px)`;
      el.style.background = `radial-gradient(closest-side, rgba(${r},${gr},${b},0.24), rgba(${r},${gr},${b},0.08) 45%, rgba(${r},${gr},${b},0) 100%)`;
      for (const a of el.getAnimations()) a.cancel();
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 1600 : 1300, easing: 'cubic-bezier(0.25, 0.6, 0.3, 1)' });
    }

    function onBurst(type, x, y, col, R) {
      bursts++;
      lightUp(x, y, col, R);
      ctx.audio.sfx('pop', { pitch: POP_PITCH[type] });
      ctx.audio.sfx('sparkle');
      if (phase === 'play' && bursts === T.bursts) at(T.beat, startFinale);
    }

    const sky = createSky(canvas, {
      reduced,
      onLaunch: (dur) => ctx.audio.sfx('whoosh', { duration: clamp(dur * 0.85, 0.35, 0.9) }),
      onBurst,
    });

    /* ---- layout ---- */
    let cityKey = '';
    function layout() {
      W = stage.clientWidth || window.innerWidth;
      H = stage.clientHeight || window.innerHeight;
      sky.resize(W, H);
      const cw = Math.round(city.clientWidth);
      const ch = Math.round(city.clientHeight);
      const key = `${cw}x${ch}`;
      if (cw > 0 && ch > 0 && key !== cityKey) {
        cityKey = key;
        city.replaceChildren(fromHTML(cityArt(cw, ch, seed, uid)));
      }
      fitHeadline();
    }
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(stage);
    ctx.cleanup(() => ro.disconnect());

    /* ---- launching ---- */
    /** A spot for a rocket nobody aimed: alternating sides, below the title, above the middle,
     *  and far enough from the edges that the burst is not cut in half on a phone. */
    function randomTarget(spread) {
      side = -side;
      const m = clamp(W * 0.2, 60, 160);
      if (spread === 'sides') {
        const tp = topY();
        return [clamp(W * (0.5 + side * rand(0.24, 0.42)), m * 0.8, W - m * 0.8), tp + Math.random() * Math.max(24, H * 0.34 - tp)];
      }
      const tp = Math.max(topY(), H * 0.2);
      return [clamp(W * (0.5 + side * rand(0.02, 0.34)), m, W - m), tp + Math.random() * Math.max(30, H * 0.46 - tp)];
    }

    function autoLaunch() {
      const [x, y] = randomTarget(phase === 'after' ? 'sides' : 'centre');
      sky.launch(x, y);
      nextAuto = clock + (reduced ? T.rmEvery : (phase === 'after' ? T.autoAfter : T.autoEvery));
    }

    let hintOff = null;
    const clearHint = () => { if (hintOff) { hintOff(); hintOff = null; } };
    ctx.cleanup(clearHint);

    function userLaunch(x, y, via) {
      if (phase === 'done') return;
      if (lastUser >= 0 && clock - lastUser < (via === 'key' ? T.minKey : T.minTap)) return;
      lastUser = clock;
      lastVia = via;
      if (!tapped) { tapped = true; clearHint(); }
      sky.launch(clamp(x, 16, W - 16), clamp(y, topY(), H * 0.8));
      nextAuto = clock + (reduced ? T.rmEvery : (phase === 'after' ? T.autoAfter : T.autoEvery));
    }

    function keyLaunch() {
      const [x, y] = randomTarget(phase === 'after' ? 'sides' : 'centre');
      userLaunch(x, y, 'key');
    }

    ctx.listen(skyBtn, 'pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      ctx.audio.unlock();
      const r = stage.getBoundingClientRect();
      userLaunch(e.clientX - r.left, e.clientY - r.top, 'pointer');
    });
    // keyboard / assistive tech activation of the focused sky button (pointer taps are handled above)
    ctx.listen(skyBtn, 'click', (e) => {
      if (e.detail !== 0) return;
      ctx.audio.unlock();
      keyLaunch();
    });
    // Enter / Space anywhere else: launch, or press the button once it is there
    ctx.listen(document, 'keydown', (e) => {
      if (e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      ctx.audio.unlock();
      const cta = stage.querySelector('.film-cta');
      if (cta && !cta.disabled) { cta.click(); return; }
      keyLaunch();
    });

    /* ---- frame loop ---- */
    let raf = 0;
    let last = 0;
    let running = true;
    function frame(now) {
      if (!running || signal.aborted) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; } // skip hidden frames; no catch-up burst later
      if (!last) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (dt <= 0) return;
      clock += dt;
      for (let i = 0; i < tasks.length; i++) {
        if (tasks[i].due > clock) continue;
        const task = tasks.splice(i, 1)[0];
        i--;
        task.fn();
      }
      if ((phase === 'play' || phase === 'after') && clock >= nextAuto) autoLaunch();
      sky.step(dt);
    }
    raf = requestAnimationFrame(frame);
    ctx.cleanup(() => { running = false; cancelAnimationFrame(raf); });

    /* ---- teaching the tap ---- */
    at(T.hint, () => {
      if (!tapped && phase === 'play' && !hintOff) hintOff = ctx.gestureHint(anchor, 'tap');
    });

    /* ---- the finale ---- */
    let go;
    const finaleReady = new Promise((resolve) => { go = resolve; });
    function startFinale() {
      if (phase !== 'play') return;
      phase = 'finale';
      go();
    }
    at(reduced ? T.rmFinaleAt : T.finaleAt, startFinale);

    function hideHead() {
      animate(head, [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(-8px)' },
      ], { duration: 480, easing: 'ease-in' }).then(() => { if (!signal.aborted) head.style.visibility = 'hidden'; });
    }

    /** Height band (from the top limit) where the finale bursts: deeper on tall portrait screens. */
    const finaleSpan = () => Math.max(60, H * (H > W * 1.4 ? 0.56 : 0.46) - topY());

    /** 8 rockets that burst across the sky within ~1.6 s; the last one, a golden willow, crowns the centre. */
    function planFinale() {
      const tp = topY();
      const span = finaleSpan();
      const plan = [
        [0.22, 0.42, PEONY, PINK],
        [0.79, 0.2, RING, TEAL],
        [0.41, 0.04, CROSSETTE, GOLD],
        [0.63, 0.6, PEONY, LILAC],
        [0.1, 0.14, RING, CORAL],
        [0.9, 0.52, PEONY, WHITE],
        [0.3, 0.78, CROSSETTE, PINK],
        [0.5, 0.3, WILLOW, GOLD],
      ];
      let lastAt = 0;
      plan.forEach(([fx, fy, type, col], i) => {
        const crown = i === plan.length - 1;
        const burstAt = T.firstGap + i * T.gap;
        const dur = crown ? 0.62 : rand(0.5, 0.64);
        const jx = crown ? 0 : rand(-0.025, 0.025) * W;
        const jy = crown ? 0 : rand(-0.04, 0.04) * span;
        at(burstAt - dur, () => sky.launch(W * fx + jx, tp + span * fy + jy, { type, col, dur, scale: crown ? 1.3 : rand(0.92, 1.08) }));
        lastAt = burstAt;
      });
      return lastAt;
    }

    function showHeadline() {
      renderHeadline();
      hero.hidden = false;
      fitHeadline();
      ctx.audio.sfx('success');
      if (reduced) {
        animate(hero, [{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-out', essential: true });
        return;
      }
      animate(headline, [
        { opacity: 0, transform: 'scale(0.6)' },
        { opacity: 1, transform: 'scale(1.06)', offset: 0.55 },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 1150, easing: 'cubic-bezier(0.22, 0.8, 0.3, 1)' }).then(() => {
        if (!signal.aborted) float.classList.add('is-floating');
      });
      animate(halo, [
        { opacity: 0, transform: 'scale(0.5)' },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 1500 }).then(() => {
        if (!signal.aborted) halo.classList.add('is-breathing');
      });
    }

    await untilAbort(finaleReady, signal);
    clearHint();
    hideHead();
    if (reduced) {
      const tp = topY();
      const span = finaleSpan();
      [[0.2, 0.4, PINK], [0.8, 0.3, TEAL], [0.5, 0.14, GOLD]].forEach(([fx, fy, col], i) => {
        at(i * 0.22, () => sky.launch(W * fx, tp + span * fy, { col }));
      });
      await wait(0.75);
    } else {
      await wait(planFinale() + 0.06);
    }
    showHeadline();

    await wait(T.cta);
    phase = 'after';
    nextAuto = clock + 1.4;
    const pressed = ctx.continueButton({ label: () => t('fireworks.next') }); // follows language changes
    const cta = stage.querySelector('.film-cta');
    if (cta && (lastVia === 'key' || document.activeElement === skyBtn)) cta.focus({ preventScroll: true });
    await pressed;

    // let the sky dissolve while it is still alive, then hand over
    phase = 'done';
    animate(canvas, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' });
    await ctx.sleep(reduced ? 0 : 340);
  },
};
