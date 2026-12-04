/**
 * Scene "tree": the "it's your day" moment.
 *
 * A canvas tree grows up from the bottom of the screen and spreads its branches into a
 * heart-shaped crown, then blossoms into a couple of hundred glossy little hearts. Some hearts
 * let go and drift down on a light breeze for as long as the scene stays up, while a frosted
 * card rises in with the birthday wish.
 *
 * Timeline (seconds from play()):
 *   0.15  trunk starts            1.0  limbs fork into the crown      2.6  last twig is out
 *   1.45  first hearts open       2.0  wish card rises in             2.7  hearts start to drift
 *   4.05  full bloom              6.05 "tap anywhere" (2 s of full bloom), then play() resolves
 * A tap or Enter/Space before that fast-forwards to full bloom and brings the hint in sooner.
 * Reduced motion: the finished tree is drawn at once and nothing falls.
 *
 * Rendering: one DPR-aware canvas. Whatever has finished animating (back hearts, branches,
 * front hearts) is baked into three offscreen layers over the crown, so each frame only draws
 * the pieces still moving; at full bloom the layers merge and later frames are a single blit
 * plus the drifting hearts. Heart sprites are pre-rendered once per colour. The light behind
 * the tree (sun, rays, ground haze) is CSS, positioned from the crown's layout.
 */
import { h, clamp, lerp, easeOutCubic, easeInOutCubic, easeOutBack, prefersReducedMotion, charLength, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/tree.js';

register(strings);

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

/* ------------------------------------------------------------------ timeline (seconds) */
const TL = {
  trunk: 0.15,     // trunk starts to grow
  trunkDur: 0.85,  // ...and reaches the fork
  grown: 2.6,      // last twig is out
  bloom0: 1.45,    // first heart opens
  bloom1: 3.5,     // last heart starts to open
  pop: 0.55,       // one heart opening
  card: 2.0,       // wish card rises in
  fall: 2.7,       // hearts begin to drift off
  hold: 2.0,       // full bloom stays this long before "tap anywhere"
};
TL.full = TL.bloom1 + TL.pop;

/* ------------------------------------------------------------------ the heart-shaped crown
 * Tree space: x to the right, y DOWN, in crown units. The crown is the implicit heart
 * (u² + v² − 1)³ − u²·v³ ≤ 0 with u = x / XS and v = −y, so it spans y ∈ [−1.236, 1].
 */
const XS = 1.16;                         // horizontal stretch: a slightly wider, softer heart
const CROWN_TOP = -1.236;
const CROWN_BOTTOM = 1;
const CROWN_H = CROWN_BOTTOM - CROWN_TOP;
const CROWN_HALF_W = 1.1381 * XS;
const ASPECT = (2 * CROWN_HALF_W) / CROWN_H;
const MID_Y = (CROWN_TOP + CROWN_BOTTOM) / 2;
const FORK_Y = 0.2;                      // where the trunk splits into limbs
const TROPISM_Y = -0.25;                 // branches lean away from this point to fill the crown

function crownF(x, y) {
  const u = x / XS;
  const v = -y;
  const a = u * u + v * v - 1;
  return a * a * a - u * u * v * v * v;
}

/** Inside the crown scaled by `s` about its middle? */
function inCrown(x, y, s = 1) {
  return crownF(x / s, (y - MID_Y) / s + MID_Y) <= 0;
}

/* ------------------------------------------------------------------ palette */
const BLOSSOMS = [
  { base: '#ff7aa8', light: '#ffd9e6', deep: '#e0457e' }, // pink
  { base: '#ff9bb5', light: '#ffe9ef', deep: '#ec6890' }, // rose
  { base: '#ffb38a', light: '#ffeadb', deep: '#ec8556' }, // peach
  { base: '#ffcd6b', light: '#fff5d6', deep: '#efa23a' }, // gold
];
const COLOR_WEIGHTS = [0.34, 0.27, 0.2, 0.19];
const BARK_DARK = '#5a3346';
const BARK_LIGHT = '#7a4b5a';
const CREAM = '#fff6ee';

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

/** Small deterministic PRNG (xorshift32), so the tree is the same on every device and replay. */
function seeded(seed) {
  let s = seed >>> 0 || 0x9e3779b9;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/* ------------------------------------------------------------------ model (built once) */
function makeBranch(sx, sy, ex, ey, w0, w1, depth, t0, dur, bend) {
  const dx = ex - sx;
  const dy = ey - sy;
  const len = Math.hypot(dx, dy) || 1e-6;
  return {
    sx, sy, ex, ey,
    cx: (sx + ex) / 2 - (dy / len) * bend,
    cy: (sy + ey) / 2 + (dx / len) * bend,
    w0, w1, depth, t0, dur, len,
    seg: depth <= 0 ? 18 : depth <= 2 ? 10 : depth <= 4 ? 6 : 4,
  };
}

let MODEL = null;
const model = () => MODEL || (MODEL = buildModel());

function buildModel() {
  const rnd = seeded(0x5eed7ee);
  const half = [];   // the left half of the crown; mirrored below for the right
  const halfTips = [];
  const MAX_DEPTH = 7;
  const MIN_W = 0.0072;
  const SHRINK = 0.9; // twigs stop just inside the outline so the hearts cover their tips
  const INNER = { x: 0, y: -0.45 }; // branches near the edge turn towards this point

  const fits = (sx, sy, a, L) => {
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    return inCrown(sx + dx * L, sy + dy * L, SHRINK) && inCrown(sx + dx * L * 0.55, sy + dy * L * 0.55, SHRINK);
  };

  /** One branch and, recursively, its children. Near the outline a branch bends back inside,
   *  so the twigs trace the heart instead of stopping dead at it. */
  function grow(sx, sy, ang, len, w0, depth, t0) {
    const toInner = Math.atan2(INNER.x - sx, -(INNER.y - sy));
    const turn = Math.sign(wrapAngle(toInner - ang)) || 1;
    let a = ang;
    let L = len;
    let edge = false;
    let clipped = false;
    if (!fits(sx, sy, a, L)) {
      edge = true;
      let found = false;
      for (const deg of [11, 22, 34, 46]) {
        if (fits(sx, sy, ang + turn * deg * DEG, L)) { a = ang + turn * deg * DEG; found = true; break; }
      }
      if (!found) {
        a = ang + turn * 22 * DEG;
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          if (fits(sx, sy, a, L * mid)) lo = mid; else hi = mid;
        }
        if (lo < 0.3) return false;
        L *= lo;
        clipped = true;
      }
    }
    const ex = sx + Math.sin(a) * L;
    const ey = sy - Math.cos(a) * L;
    const w1 = Math.max(MIN_W, w0 * 0.74);
    const dur = 0.14 + L * 0.62;
    const b = makeBranch(sx, sy, ex, ey, w0, w1, depth, t0, dur, (rnd() - 0.5) * 0.2 * L - (edge ? turn * 0.06 * L : 0));
    half.push(b);
    let kids = 0;
    if (!clipped && depth < MAX_DEPTH - (edge ? 1 : 0) && L > (edge ? 0.08 : 0.06)) {
      const tc = t0 + dur * 0.8;
      const out = Math.atan2(ex, -(ey - TROPISM_Y));
      const lean = wrapAngle(out - a) * 0.18;
      const spreadL = (18 + rnd() * 14) * DEG;
      const spreadR = (18 + rnd() * 14) * DEG;
      const kidsAngles = [a + lean - spreadL, a + lean + spreadR];
      if (depth <= 2 && rnd() < 0.3) kidsAngles.splice(1, 0, a + lean + (rnd() - 0.5) * 8 * DEG);
      else if (depth >= 4 && rnd() < 0.38) kidsAngles.splice(rnd() < 0.5 ? 0 : 1, 1); // thinner outer twigs
      kidsAngles.forEach((ka, i) => {
        const ratio = 0.72 + rnd() * 0.08;
        if (grow(ex, ey, ka, L * ratio * (kidsAngles.length === 3 && i === 1 ? 0.86 : 1), w1, depth + 1, tc + i * 0.035)) kids++;
      });
    }
    if (!kids) halfTips.push(b);
    return true;
  }

  const limbStart = TL.trunk + TL.trunkDur * 0.88;
  // the left limb, and the left arm of the short centre limb
  grow(0, FORK_Y, -38 * DEG, 0.6, 0.052, 1, limbStart);
  const centre = makeBranch(0, FORK_Y, 0, FORK_Y - 0.36, 0.044, 0.034, 1, limbStart + 0.05, 0.14 + 0.36 * 0.62, 0.012);
  grow(centre.ex, centre.ey, -21 * DEG, 0.36, 0.034, 2, limbStart + 0.05 + centre.dur * 0.8);

  // Mirror the half for the right side, turned a touch about the fork so the crown is balanced
  // without looking stamped.
  const tilt = 2.4 * DEG;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const mirrorPt = (x, y) => {
    const mx = -x;
    const my = y - FORK_Y;
    return [mx * ct - my * st, FORK_Y + mx * st + my * ct];
  };
  const mirrored = new Map();
  for (const b of half) {
    const twin = { ...b };
    [twin.sx, twin.sy] = mirrorPt(b.sx, b.sy);
    [twin.cx, twin.cy] = mirrorPt(b.cx, b.cy);
    [twin.ex, twin.ey] = mirrorPt(b.ex, b.ey);
    twin.t0 = b.t0 + 0.04;
    mirrored.set(b, twin);
  }
  const branches = [centre];
  for (const b of half) branches.push(b, mirrored.get(b));
  const tips = [];
  for (const b of halfTips) tips.push(b, mirrored.get(b));

  // Fit the whole crown into the planned growth window.
  let end = 0;
  for (const b of branches) end = Math.max(end, b.t0 + b.dur);
  const fit = (TL.grown - limbStart) / (end - limbStart);
  for (const b of branches) {
    b.t0 = limbStart + (b.t0 - limbStart) * fit;
    b.dur *= fit;
  }

  // ---- blossoms: a ring that draws the heart outline, then an even fill inside it
  const N = 230;
  const S0 = 0.19;
  const pickColor = () => {
    let r = rnd();
    let i = 0;
    while (i < COLOR_WEIGHTS.length - 1 && (r -= COLOR_WEIGHTS[i]) > 0) i++;
    return i;
  };
  const hearts = [];
  const sizeFactor = (back) => {
    const r = rnd();
    if (back) return 0.74 + rnd() * 0.28;
    if (r < 0.16) return 0.6 + rnd() * 0.2;   // a few small buds
    if (r < 0.86) return 0.86 + rnd() * 0.3;
    return 1.22 + rnd() * 0.22;               // and a few big, showy ones
  };
  const addHeart = (x, y) => {
    const back = rnd() < 0.3;
    hearts.push({
      x, y, ax: x, ay: y, t0: 0, raw: 0,
      s: S0 * sizeFactor(back),
      ci: pickColor(),
      back,
      rot: clamp(x / CROWN_HALF_W, -1, 1) * 0.32 + (rnd() - 0.5) * 0.5,
    });
  };
  const RING = Math.round(N * 0.24);
  for (let i = 0; i < RING; i++) {
    const a = ((i + 0.5 + (rnd() - 0.5) * 0.5) / RING) * TAU;
    const dx = Math.sin(a);
    const dy = -Math.cos(a);
    let lo = 0;
    let hi = 2.4;
    for (let j = 0; j < 18; j++) {
      const mid = (lo + hi) / 2;
      if (inCrown(dx * mid, MID_Y + dy * mid, 0.95)) lo = mid; else hi = mid;
    }
    const r = lo * (0.965 - rnd() * 0.05);
    addHeart(dx * r, MID_Y + dy * r);
  }
  while (hearts.length < N) {
    let bx = 0;
    let by = 0;
    let bestD = -1;
    for (let c = 0; c < 7; c++) {
      let x;
      let y;
      do {
        x = (rnd() * 2 - 1) * CROWN_HALF_W;
        y = CROWN_TOP + rnd() * CROWN_H;
      } while (!inCrown(x, y, 0.92));
      let d = Infinity;
      for (const o of hearts) {
        const dd = (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y);
        if (dd < d) d = dd;
      }
      if (d > bestD) { bestD = d; bx = x; by = y; }
    }
    addHeart(bx, by);
  }

  // Hearts open from the middle of the crown outwards, each sprouting from its nearest twig.
  let far = 0;
  for (const ht of hearts) far = Math.max(far, Math.hypot(ht.x, ht.y - FORK_Y * 0.4));
  let lo = Infinity;
  let hi = -Infinity;
  for (const ht of hearts) {
    let best = null;
    let bd = Infinity;
    for (const b of tips) {
      const d = (b.ex - ht.x) * (b.ex - ht.x) + (b.ey - ht.y) * (b.ey - ht.y);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) {
      const d = Math.sqrt(bd) || 1;
      const f = Math.min(0.85, 0.16 / d);
      ht.ax = ht.x + (best.ex - ht.x) * f;
      ht.ay = ht.y + (best.ey - ht.y) * f;
    }
    ht.raw = Math.hypot(ht.x, ht.y - FORK_Y * 0.4) / far + rnd() * 0.32;
    lo = Math.min(lo, ht.raw);
    hi = Math.max(hi, ht.raw);
  }
  for (const ht of hearts) ht.t0 = TL.bloom0 + ((ht.raw - lo) / (hi - lo || 1)) * (TL.bloom1 - TL.bloom0);

  // Drawn in the order they open, so baking finished hearts one by one gives the same picture
  // as drawing the whole crown at once.
  hearts.forEach((ht, i) => { ht.id = i; });
  const byBloom = (a, b) => a.t0 - b.t0;
  const back = hearts.filter((ht) => ht.back).sort(byBloom);
  const front = hearts.filter((ht) => !ht.back).sort(byBloom);

  // Half-width of the crown per row, for keeping it clear of the wish card.
  const rows = [];
  for (let i = 0; i <= 48; i++) {
    const y = CROWN_TOP + (i / 48) * CROWN_H;
    let hw = 0;
    for (let x = 0; x <= CROWN_HALF_W + 0.01; x += 0.01) if (inCrown(x, y)) hw = x;
    rows.push(hw);
  }

  return {
    branches,
    tips,
    hearts,
    back,
    front,
    rows,
    maxHeart: hearts.reduce((m, ht) => Math.max(m, ht.s), 0),
    limbStart,
  };
}

/** When a branch is fully grown (the trunk follows its own eased progress). */
function endTime(b) {
  return b.trunk ? TL.trunk + TL.trunkDur * b.g1 : b.t0 + b.dur;
}

function makeTrunk(groundY) {
  const mid = FORK_Y + (groundY - FORK_Y) * 0.5;
  const lower = makeBranch(0, groundY, 0.02, mid, 0.105, 0.082, 0, 0, 1, 0.028);
  const upper = makeBranch(0.02, mid, 0, FORK_Y, 0.082, 0.062, 0, 0, 1, -0.022);
  const split = lower.len / (lower.len + upper.len);
  Object.assign(lower, { trunk: true, g0: 0, g1: split });
  Object.assign(upper, { trunk: true, g0: split, g1: 1 });
  return [lower, upper];
}

/* ------------------------------------------------------------------ sprites */
const BODY = 0.7; // share of the sprite box taken by the heart's body (the rest is shadow room)

/** Our heart outline, centred on (x, y), `w` wide. */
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

function spriteCanvas(px) {
  const cv = document.createElement('canvas');
  cv.width = px;
  cv.height = px;
  return cv;
}

/** Glossy blossom: soft drop shadow, a light-to-deep body, a darker base and a tiny highlight. */
function glossyHeart(col, px, pale = 0) {
  const cv = spriteCanvas(px);
  const c = cv.getContext('2d');
  const w = px * BODY;
  const x = px / 2;
  const y = px / 2;
  const light = pale ? mix(col.light, CREAM, pale) : col.light;
  const base = pale ? mix(col.base, CREAM, pale) : col.base;
  const deep = pale ? mix(col.deep, CREAM, pale * 0.8) : col.deep;

  c.save();
  c.shadowColor = pale ? 'rgba(140, 60, 80, 0.12)' : 'rgba(128, 36, 68, 0.26)';
  c.shadowBlur = px * 0.07;
  c.shadowOffsetY = px * 0.035;
  heartPath(c, x, y, w);
  c.fillStyle = deep;
  c.fill();
  c.restore();

  const g = c.createRadialGradient(x - w * 0.2, y - w * 0.24, w * 0.03, x - w * 0.02, y + w * 0.02, w * 0.7);
  g.addColorStop(0, light);
  g.addColorStop(0.48, base);
  g.addColorStop(1, deep);
  heartPath(c, x, y, w);
  c.fillStyle = g;
  c.fill();

  c.save();
  heartPath(c, x, y, w);
  c.clip();
  const shade = c.createLinearGradient(0, y - w * 0.2, 0, y + w * 0.5);
  shade.addColorStop(0, 'rgba(120, 20, 60, 0)');
  shade.addColorStop(1, pale ? 'rgba(120, 20, 60, 0.08)' : 'rgba(120, 20, 60, 0.2)');
  c.fillStyle = shade;
  c.fillRect(0, 0, px, px);
  c.fillStyle = `rgba(255, 255, 255, ${pale ? 0.45 : 0.78})`;
  c.beginPath();
  c.ellipse(x - w * 0.24, y - w * 0.2, w * 0.12, w * 0.065, -0.7, 0, TAU);
  c.fill();
  c.fillStyle = `rgba(255, 255, 255, ${pale ? 0.3 : 0.6})`;
  c.beginPath();
  c.arc(x - w * 0.07, y - w * 0.31, w * 0.028, 0, TAU);
  c.fill();
  c.restore();
  return cv;
}

/** Out-of-focus heart for the background: only a blurred shadow of the shape is kept. */
function softHeart(col, px) {
  const cv = spriteCanvas(px);
  const c = cv.getContext('2d');
  c.shadowColor = mix(col.base, CREAM, 0.25);
  c.shadowBlur = px * 0.06;
  c.shadowOffsetX = px * 3;
  heartPath(c, px / 2 - px * 3, px / 2, px * BODY * 0.92);
  c.fillStyle = '#000';
  c.fill();
  return cv;
}

function glintSprite(px) {
  const cv = spriteCanvas(px);
  const c = cv.getContext('2d');
  const r = px / 2;
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.28, 'rgba(255, 244, 220, 0.4)');
  g.addColorStop(1, 'rgba(255, 244, 220, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, px, px);
  c.fillStyle = 'rgba(255, 255, 255, 0.95)';
  const k = r * 0.1;
  c.beginPath();
  c.moveTo(r, r * 0.05);
  c.quadraticCurveTo(r + k, r - k, px - r * 0.05, r);
  c.quadraticCurveTo(r + k, r + k, r, px - r * 0.05);
  c.quadraticCurveTo(r - k, r + k, r * 0.05, r);
  c.quadraticCurveTo(r - k, r - k, r, r * 0.05);
  c.fill();
  return cv;
}

/* ------------------------------------------------------------------ helpers */
const PTS = new Float32Array(4 * 20);

/** Tapered, slightly curved branch with a round tip, grown to `g` (0..1). Tree-space coords. */
function branchPath(c, b, g, minW) {
  const n = b.seg;
  let k = 0;
  let tx = 1;
  let ty = 0;
  for (let i = 0; i <= n; i++) {
    const t = (g * i) / n;
    const mt = 1 - t;
    const x = mt * mt * b.sx + 2 * mt * t * b.cx + t * t * b.ex;
    const y = mt * mt * b.sy + 2 * mt * t * b.cy + t * t * b.ey;
    tx = mt * (b.cx - b.sx) + t * (b.ex - b.cx);
    ty = mt * (b.cy - b.sy) + t * (b.ey - b.cy);
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const hw = Math.max(minW, b.w0 + (b.w1 - b.w0) * t) * 0.5;
    PTS[k++] = x - ty * hw;
    PTS[k++] = y + tx * hw;
    PTS[k++] = x + ty * hw;
    PTS[k++] = y - tx * hw;
  }
  c.beginPath();
  c.moveTo(PTS[0], PTS[1]);
  for (let i = 1; i <= n; i++) c.lineTo(PTS[i * 4], PTS[i * 4 + 1]);
  const last = n * 4;
  const cx = (PTS[last] + PTS[last + 2]) / 2;
  const cy = (PTS[last + 1] + PTS[last + 3]) / 2;
  const hw = Math.hypot(PTS[last] - cx, PTS[last + 1] - cy);
  const th = Math.atan2(ty, tx);
  c.arc(cx, cy, hw, th + Math.PI / 2, th - Math.PI / 2, true);
  for (let i = n; i >= 0; i--) c.lineTo(PTS[i * 4 + 2], PTS[i * 4 + 3]);
  c.closePath();
}

function untilResolved(promise, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then((v) => {
      signal.removeEventListener('abort', onAbort);
      resolve(v);
    });
  });
}

const BARK = Array.from({ length: 10 }, (_, d) => mix(BARK_DARK, BARK_LIGHT, clamp((d - 0.5) / 6, 0, 1)));

// A run of emoji: it starts with a pictograph or a flag letter, then may carry joiners, variation
// selectors, skin tones and keycaps. A lone joiner (Devanagari uses them) never starts a run.
let EMOJI_RUN = null;
try {
  EMOJI_RUN = new RegExp('(?:\\p{Extended_Pictographic}|\\p{Regional_Indicator})(?:\\p{Extended_Pictographic}|\\p{Emoji_Modifier}|\\p{Regional_Indicator}|\\u200d|\\ufe0f|\\u20e3)*', 'gu');
} catch { /* an engine without Unicode property escapes: emoji simply take the name's gradient */ }

/** Put `text` in `el` as plain text, with each emoji run in its own span: the name is painted
 *  with a gradient clipped to its letters, which would turn colour emoji into flat silhouettes. */
function setTextKeepingEmoji(el, text) {
  el.textContent = '';
  let at = 0;
  if (EMOJI_RUN) {
    for (const m of text.matchAll(EMOJI_RUN)) {
      if (m.index > at) el.append(document.createTextNode(text.slice(at, m.index)));
      el.append(h('span', { class: 'tree__emoji', text: m[0] }));
      at = m.index + m[0].length;
    }
  }
  if (at < text.length) el.append(document.createTextNode(text.slice(at)));
}

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'tree',
  backdrop: 'dawn',
  chrome: 'light',

  preload(gift, ctx) {
    // Building the tree takes a few tens of milliseconds (more on a phone). preload() runs just as
    // the previous scene starts animating, so do it when the main thread is idle instead; play()
    // builds it on the spot if the viewer gets here first.
    const build = () => { if (!(ctx && ctx.signal && ctx.signal.aborted)) model(); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(build, { timeout: 2500 });
    else setTimeout(build, 1200);
    try {
      if (document.fonts && document.fonts.load) {
        document.fonts.load('600 40px "Shantell Sans"').catch(() => {});
        document.fonts.load('700 40px Kalam', 'अ').catch(() => {});
      }
    } catch { /* best effort */ }
  },

  async play(stage, ctx) {
    const m = model();
    const reduced = prefersReducedMotion();
    const { signal } = ctx;

    /* ---------------------------------------------------------------- DOM */
    const sun = h('div', { class: 'tree__sun' });
    const rays = h('div', { class: 'tree__rays' });
    const haze = h('div', { class: 'tree__haze' });
    // rays above the sun, so they read as light streaming out past the glow
    const sky = h('div', { class: 'tree__sky', attrs: { 'aria-hidden': 'true' } }, haze, sun, rays);
    const anchor = h('span', { class: 'tree__anchor', attrs: { 'aria-hidden': 'true' } }); // gesture ring target
    const canvas = h('canvas', { class: 'tree__canvas', attrs: { role: 'img' } });
    const eyebrow = h('p', { class: 'tree__eyebrow' });
    const greet = h('span', { class: 'tree__greet' });
    const nameEl = h('span', { class: 'tree__name' });
    const title = h('h2', { class: 'tree__title' }, greet, nameEl);
    const sub = h('p', { class: 'tree__sub' });
    const card = h('div', { class: 'tree__card' }, eyebrow, title, sub);
    stage.append(sky, canvas, anchor, card);

    const name = ctx.names.toFirst;
    const nameLen = charLength(name);
    title.dataset.len = !name ? 'm' : nameLen <= 9 ? 's' : nameLen <= 16 ? 'm' : 'l';

    function renderText() {
      eyebrow.textContent = ctx.t('tree.eyebrow');
      if (name) {
        const tpl = String(ctx.t('tree.title'));
        const at = tpl.indexOf('{name}');
        greet.textContent = at >= 0 ? tpl.slice(0, at) : tpl;
        setTextKeepingEmoji(nameEl, name + (at >= 0 ? tpl.slice(at + 6) : ''));
      } else {
        greet.textContent = '';
        setTextKeepingEmoji(nameEl, ctx.t('tree.titleNoName'));
      }
      greet.hidden = !greet.textContent.trim();
      sub.textContent = ctx.gift.age ? ctx.t('tree.age', { n: ctx.gift.age }) : ctx.t('tree.noAge');
      canvas.setAttribute('aria-label', ctx.t('tree.art'));
    }
    renderText();

    /* ---------------------------------------------------------------- canvas state */
    const c = canvas.getContext('2d');
    const screen = { cv: canvas, c, dx: 0, dy: 0 };
    // Offscreen layers covering the crown and trunk, holding what has finished animating:
    // back hearts, branches, front hearts. At full bloom they merge into the first one.
    const layers = [0, 1, 2].map(() => {
      const cv = document.createElement('canvas');
      return { cv, c: cv.getContext('2d'), dx: 0, dy: 0 };
    });
    const [backLayer, branchLayer, frontLayer] = layers;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let k = 1;   // px per crown unit
    let ox = 0;  // screen position (CSS px) of the tree-space origin
    let oy = 0;
    let small = false;
    let all = m.branches;
    let branchDone = new Uint8Array(0);
    let heartDone = new Uint8Array(0);
    let merged = false;
    let trunkFill = new Map();
    let sprites = null;
    let spritePx = 0;
    const ambient = [];
    const falling = [];
    const glints = [];

    function clearOfCard(cx, top, ch, box) {
      const kk = ch / CROWN_H;
      const oyy = top - CROWN_TOP * kk;
      if (cx - 0.07 * kk < box.right + 30) return false;
      const pad = m.maxHeart * 0.6 * kk + 14;
      for (let i = 0; i < m.rows.length; i++) {
        const y = oyy + (CROWN_TOP + (i / (m.rows.length - 1)) * CROWN_H) * kk;
        if (y < box.top - 8) continue;
        if (cx - m.rows[i] * kk - pad < box.right) return false;
      }
      return true;
    }

    function layout() {
      const prevW = W;
      const prevH = H;
      W = Math.max(1, stage.clientWidth);
      H = Math.max(1, stage.clientHeight);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      small = W < 560;
      // Landscape phones get the side layout too: stacked, the card would cover the whole tree.
      const side = W / H >= 1.25 || (W >= 760 && W / H >= 0.95);
      stage.dataset.layout = side ? 'side' : 'stack';
      const padTop = parseFloat(getComputedStyle(stage).paddingTop) || 76;
      const top = padTop + clamp(H * 0.014, 6, 14);
      const cardBox = { top: card.offsetTop, right: card.offsetLeft + card.offsetWidth };
      let ch;
      let cx;
      let crownTop = top;
      if (side) {
        ch = Math.min(H * 0.62, (W * 0.5) / ASPECT, H - top - 70);
        const want = () => Math.min(Math.max(W * 0.6, W / 2 + 170), W - (ch * ASPECT) / 2 - 18);
        cx = want();
        for (let i = 0; i < 14 && !clearOfCard(cx, top, ch, cardBox); i++) {
          ch *= 0.95;
          cx = want();
        }
      } else {
        const avail = Math.max(140, cardBox.top - 16 - top);
        ch = Math.min(avail * 0.92, (W - 44) / ASPECT, H * 0.56);
        crownTop = top + (avail - ch) * 0.45;
        cx = W / 2;
      }
      k = ch / CROWN_H;
      ox = cx;
      oy = crownTop - CROWN_TOP * k;
      stage.style.setProperty('--tree-x', `${ox.toFixed(1)}px`);
      stage.style.setProperty('--tree-y', `${(oy + MID_Y * 0.4 * k).toFixed(1)}px`);
      stage.style.setProperty('--tree-r', `${(ch * 0.62).toFixed(1)}px`);

      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      const pad = 0.34 * k;
      const x0 = Math.max(0, Math.floor((ox - CROWN_HALF_W * k - pad) * dpr));
      const x1 = Math.min(canvas.width, Math.ceil((ox + CROWN_HALF_W * k + pad) * dpr));
      const y0 = Math.max(0, Math.floor((oy + CROWN_TOP * k - pad) * dpr));
      for (const L of layers) {
        L.dx = x0;
        L.dy = y0;
        L.cv.width = Math.max(1, x1 - x0);
        L.cv.height = Math.max(1, canvas.height - y0);
      }
      merged = false;

      const groundY = (H + 14 - oy) / k;
      all = makeTrunk(groundY).concat(m.branches).sort((p, q) => endTime(p) - endTime(q));
      branchDone = new Uint8Array(all.length);
      heartDone = new Uint8Array(m.hearts.length);
      // the trunk is lit from the left: light edge, plum-brown body, deeper shadow side
      trunkFill = new Map([c, branchLayer.c].map((cx2) => {
        const tg = cx2.createLinearGradient(-0.06, 0, 0.07, 0);
        tg.addColorStop(0, BARK_LIGHT);
        tg.addColorStop(0.42, BARK_DARK);
        tg.addColorStop(1, '#45263a');
        return [cx2, tg];
      }));

      const px = clamp(Math.ceil((m.maxHeart * k * 1.12 * dpr) / BODY), 24, 200);
      if (!sprites || Math.abs(px - spritePx) / spritePx > 0.12) {
        spritePx = px;
        const softPx = clamp(Math.round(64 * dpr), 48, 128);
        sprites = {
          front: BLOSSOMS.map((col) => glossyHeart(col, px)),
          back: BLOSSOMS.map((col) => glossyHeart(col, px, 0.34)),
          soft: BLOSSOMS.map((col) => softHeart(col, softPx)),
          glint: glintSprite(clamp(Math.round(40 * dpr), 32, 96)),
        };
      }

      glints.length = 0;
      if (W === prevW && H === prevH && ambient.length) return; // e.g. a language switch: keep the air moving
      falling.length = 0;
      ambient.length = 0;
      const nAmb = small ? 6 : 10;
      for (let i = 0; i < nAmb; i++) {
        ambient.push({
          x: Math.random() * W,
          y: Math.random() * H,
          s: lerp(18, 46, Math.random()) * (small ? 0.75 : 1),
          a: lerp(0.18, 0.42, Math.random()),
          vy: lerp(6, 15, Math.random()),
          sw: lerp(6, 18, Math.random()),
          ph: Math.random() * TAU,
          ci: i % BLOSSOMS.length,
          rot: (Math.random() - 0.5) * 0.7,
        });
      }
    }

    /** Draw `img` on surface `sf`, centred on screen point (X, Y) CSS px, heart body `size` px wide. */
    function blit(sf, img, X, Y, size, rot, flipX, alpha) {
      if (size <= 0.5 || alpha <= 0.01) return;
      const box = size / BODY;
      const cs = Math.cos(rot) * dpr;
      const sn = Math.sin(rot) * dpr;
      sf.c.globalAlpha = alpha;
      sf.c.setTransform(cs * flipX, sn * flipX, -sn, cs, X * dpr - sf.dx, Y * dpr - sf.dy);
      sf.c.drawImage(img, -box / 2, -box / 2, box, box);
    }

    function blitLayer(L) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.drawImage(L.cv, L.dx, L.dy);
    }

    function treeTransform(sf) {
      sf.c.setTransform(dpr * k, 0, 0, dpr * k, ox * dpr - sf.dx, oy * dpr - sf.dy);
      sf.c.globalAlpha = 1;
    }

    function progress(b, t) {
      if (b.trunk) {
        const G = easeInOutCubic(clamp((t - TL.trunk) / TL.trunkDur, 0, 1));
        return clamp((G - b.g0) / (b.g1 - b.g0), 0, 1);
      }
      return easeOutCubic(clamp((t - b.t0) / b.dur, 0, 1));
    }

    function fillBranch(sf, b, g) {
      branchPath(sf.c, b, g, 1.1 / k); // twigs stay at least ~1px wide
      sf.c.fillStyle = b.trunk ? trunkFill.get(sf.c) : BARK[Math.min(b.depth, BARK.length - 1)];
      sf.c.fill();
    }

    /** One blossom at opening progress p (0..1]: it sprouts from its twig and overshoots a little. */
    function drawHeart(sf, ht, p) {
      const grow = p >= 1 ? 1 : Math.max(0, easeOutBack(p));
      const tr = p >= 1 ? 1 : easeOutCubic(p);
      const x = ht.ax + (ht.x - ht.ax) * tr;
      const y = ht.ay + (ht.y - ht.ay) * tr;
      const alpha = Math.min(1, p * 3) * (ht.back ? 0.92 : 1);
      const set = ht.back ? sprites.back : sprites.front;
      blit(sf, set[ht.ci], ox + x * k, oy + y * k, ht.s * k * grow, ht.rot * (0.45 + 0.55 * tr), 1, alpha);
    }

    function bakeHearts(list, L, t) {
      for (const ht of list) {
        if (heartDone[ht.id] || t < ht.t0 + TL.pop) continue;
        drawHeart(L, ht, 1);
        heartDone[ht.id] = 1;
      }
    }

    function drawOpening(list, t) {
      for (const ht of list) {
        if (heartDone[ht.id]) continue;
        const p = (t - ht.t0) / TL.pop;
        if (p > 0) drawHeart(screen, ht, Math.min(1, p));
      }
    }

    function bakeBranches(t) {
      let ready = false;
      for (let i = 0; i < all.length; i++) {
        if (branchDone[i] || progress(all[i], t) < 1) continue;
        if (!ready) { treeTransform(branchLayer); ready = true; }
        fillBranch(branchLayer, all[i], 1);
        branchDone[i] = 1;
      }
    }

    function drawGrowing(t) {
      treeTransform(screen);
      for (let i = 0; i < all.length; i++) {
        if (branchDone[i]) continue;
        const g = progress(all[i], t);
        if (g > 0.002) fillBranch(screen, all[i], g);
      }
    }

    /** Bake whatever is left and merge the three layers into one picture of the crown. */
    function finishCrown() {
      bakeHearts(m.back, backLayer, Infinity);
      bakeBranches(Infinity);
      bakeHearts(m.front, frontLayer, Infinity);
      const bc = backLayer.c;
      bc.setTransform(1, 0, 0, 1, 0, 0);
      bc.globalAlpha = 1;
      bc.drawImage(branchLayer.cv, 0, 0);
      bc.drawImage(frontLayer.cv, 0, 0);
      branchLayer.cv.width = 1; // release the memory; layout() sizes them again if needed
      frontLayer.cv.width = 1;
      merged = true;
    }

    function drawAmbient(t, dt, still) {
      const fade = still ? 1 : clamp(t / 1.4, 0, 1);
      for (const a of ambient) {
        if (!still) {
          a.y -= a.vy * dt;
          if (a.y < -a.s) { a.y = H + a.s; a.x = Math.random() * W; }
        }
        const x = a.x + Math.sin(t * 0.45 + a.ph) * a.sw;
        blit(screen, sprites.soft[a.ci], x, a.y, a.s, a.rot + Math.sin(t * 0.3 + a.ph) * 0.12, 1, a.a * fade);
      }
    }

    function spawnFalling(t) {
      for (let tries = 0; tries < 6; tries++) {
        const ht = m.front[(Math.random() * m.front.length) | 0];
        if (t < ht.t0 + TL.pop * 0.8) continue;
        falling.push({
          x: ox + ht.x * k,
          y: oy + ht.y * k,
          s: ht.s * k * lerp(0.5, 0.78, Math.random()),
          ci: ht.ci,
          vx: lerp(-8, 24, Math.random()),
          vy: lerp(2, 12, Math.random()),
          vmax: lerp(34, 66, Math.random()) * clamp(H / 900, 0.75, 1.15),
          wf: lerp(0.9, 1.7, Math.random()),
          wa: lerp(12, 32, Math.random()),
          ff: lerp(1.1, 2.4, Math.random()),
          ph: Math.random() * TAU,
          rot: ht.rot,
          vr: lerp(-1, 1, Math.random()),
          age: 0,
        });
        return;
      }
    }

    function drawFalling(dt) {
      for (let i = falling.length - 1; i >= 0; i--) {
        const f = falling[i];
        f.age += dt;
        f.vy = Math.min(f.vmax, f.vy + 24 * dt);
        f.x += (f.vx + Math.sin(f.age * f.wf + f.ph) * f.wa) * dt;
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        if (f.y > H + 40 || f.x < -60 || f.x > W + 60) { falling.splice(i, 1); continue; }
        let a = Math.min(1, f.age / 0.4);
        if (f.y > H - 40) a *= clamp(1 - (f.y - (H - 40)) / 70, 0, 1);
        const flip = 0.3 + 0.7 * Math.abs(Math.cos(f.age * f.ff + f.ph)); // tumbling like a petal
        blit(screen, sprites.front[f.ci], f.x, f.y, f.s, f.rot, flip, a);
      }
    }

    function spawnGlint(t) {
      const ht = m.front[(Math.random() * m.front.length) | 0];
      if (t < ht.t0 + TL.pop) return;
      glints.push({
        x: ox + (ht.x - ht.s * 0.18) * k,
        y: oy + (ht.y - ht.s * 0.22) * k,
        s: clamp(k * 0.11, 12, 30),
        age: 0,
        life: lerp(0.7, 1.1, Math.random()),
        rot: Math.random() * TAU,
      });
    }

    function drawGlints(dt) {
      if (!glints.length) return;
      c.globalCompositeOperation = 'lighter';
      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.age += dt;
        const p = g.age / g.life;
        if (p >= 1) { glints.splice(i, 1); continue; }
        const a = Math.sin(p * Math.PI);
        blit(screen, sprites.glint, g.x, g.y, g.s * (0.55 + 0.45 * a) * BODY, g.rot + p * 0.9, 1, a * 0.9);
      }
      c.globalCompositeOperation = 'source-over';
    }

    /** Calls `fn` when the stage or the card changes size or place. The card matters too: when
     *  the web fonts arrive or the language changes it gets wider or taller, and the crown has to
     *  move to stay clear of it. */
    function watchLayout(fn) {
      const box = () => [stage.clientWidth, stage.clientHeight, card.offsetLeft, card.offsetTop, card.offsetWidth, card.offsetHeight];
      let last = box();
      const ro = new ResizeObserver(() => {
        const now = box();
        if (now.every((v, i) => Math.abs(v - last[i]) < 2)) return;
        last = now;
        fn();
      });
      ro.observe(stage);
      ro.observe(card);
      ctx.cleanup(() => ro.disconnect());
      return () => { last = box(); }; // call after a layout so its own changes are not seen as new
    }

    ctx.audio.playMusic('theme'); // no-op when the theme is already playing

    /** "tap anywhere", plus a pulsing ring over the crown if the viewer still waits after 5 s. */
    async function waitForTap() {
      let offRing = null;
      const timer = setTimeout(() => { offRing = ctx.gestureHint(anchor, 'tap'); }, 5000);
      ctx.cleanup(() => {
        clearTimeout(timer);
        if (offRing) offRing();
      });
      await ctx.tapAnywhere();
    }

    /** A tap, or Enter/Space anywhere but on a focused control (the top bar's buttons), before the
     *  "tap anywhere" hint is up. Returns the function that stops listening. */
    function listenEarly(fn) {
      const offClick = ctx.listen(stage, 'click', fn);
      const offKey = ctx.listen(document, 'keydown', (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
        const el = e.target;
        if (el && el.closest && el.closest('button, a, input, textarea, select')) return;
        e.preventDefault();
        fn();
      });
      return () => { offClick(); offKey(); };
    }

    /* ---------------------------------------------------------------- reduced motion */
    if (reduced) {
      const paint = () => {
        layout();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        drawAmbient(0, 0, true);
        finishCrown();
        blitLayer(backLayer);
      };
      paint();
      stage.classList.add('is-glow', 'is-rays');
      card.classList.add('is-in');
      const settled = watchLayout(() => { paint(); settled(); });
      ctx.onLang(() => { renderText(); paint(); settled(); });
      // the hint follows after a short pause, or straight away if the viewer taps first
      let wake;
      const woken = new Promise((r) => { wake = r; });
      const offEarly = listenEarly(() => wake());
      await Promise.race([ctx.sleep(900), untilResolved(woken, signal)]);
      wake(); // settles the race's other side, which also drops its abort listener
      offEarly();
      await waitForTap();
      return;
    }

    /* ---------------------------------------------------------------- animated */
    layout();
    let clock = 0;
    let last = 0;
    let speed = 1;
    let quiet = false;
    let raf = 0;
    let running = true;
    let needLayout = false;
    let readyAt = TL.full + TL.hold;
    let readyFired = false;
    let nextFall = TL.fall;
    let nextGlint = TL.bloom0 + 1.1;
    let resolveReady;
    const ready = new Promise((r) => { resolveReady = r; });
    const sfx = (n, o) => { if (!quiet) ctx.audio.sfx(n, o); };

    const cues = [
      [TL.trunk, () => { stage.classList.add('is-glow'); sfx('whoosh', { duration: 1.5 }); }],
      [TL.bloom0, () => { stage.classList.add('is-rays'); sfx('chime', { notes: 5, spread: 0.3 }); }],
      [TL.card, () => card.classList.add('is-in')],
      [TL.card + 0.55, () => sfx('sparkle')],
    ];
    let cue = 0;

    function render(t, dt) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
      c.clearRect(0, 0, canvas.width, canvas.height);
      drawAmbient(t, dt, false);

      if (!merged && t >= TL.full) finishCrown();
      if (merged) {
        blitLayer(backLayer);
      } else {
        // bake what just finished, then: back hearts, branches, front hearts, each layer
        // followed by the pieces of it that are still animating
        bakeHearts(m.back, backLayer, t);
        bakeBranches(t);
        bakeHearts(m.front, frontLayer, t);
        blitLayer(backLayer);
        drawOpening(m.back, t);
        blitLayer(branchLayer);
        drawGrowing(t);
        blitLayer(frontLayer);
        drawOpening(m.front, t);
      }

      if (t >= nextFall) {
        if (falling.length < (small ? 18 : 30)) spawnFalling(t);
        nextFall = t + lerp(0.17, 0.34, Math.random()) * (small ? 1.4 : 1);
      }
      drawFalling(dt);
      if (t >= nextGlint) {
        if (glints.length < 5) spawnGlint(t);
        nextGlint = t + lerp(0.22, 0.55, Math.random());
      }
      drawGlints(dt);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = 1;
    }

    function frame(now) {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      if (needLayout) { needLayout = false; layout(); settled(); }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      clock += dt * speed;
      if (speed > 1 && clock >= TL.full) { speed = 1; quiet = false; }
      while (cue < cues.length && clock >= cues[cue][0]) cues[cue++][1]();
      render(clock, dt);
      if (!readyFired && clock >= readyAt) { readyFired = true; resolveReady(); }
    }

    const settled = watchLayout(() => { needLayout = true; });
    ctx.onLang(() => { renderText(); needLayout = true; });
    ctx.cleanup(() => {
      running = false;
      cancelAnimationFrame(raf);
    });

    // A tap (or Enter/Space) before the hint fast-forwards to full bloom.
    const skip = () => {
      if (clock < TL.full) {
        if (speed === 1) ctx.audio.sfx('sparkle');
        speed = 7;
        quiet = true;
        readyAt = TL.full + 0.7;
      } else {
        readyAt = Math.min(readyAt, clock + 0.25);
      }
    };
    const offEarly = listenEarly(skip);

    raf = requestAnimationFrame(frame);
    await untilResolved(ready, signal);
    offEarly();
    await waitForTap();
  },
};
