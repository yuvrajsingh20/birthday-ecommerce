/**
 * The classic film's paper box (spec §4.12, "Classic in paper"): the same hand-made explosion box as the
 * 3D film (box/rig.js: one kraft box, three nested layers of four hinged walls, a lid lined with dabu
 * indigo, tied with red-and-white string), built from paper planes with CSS 3D transforms. No WebGL: it
 * plays on a phone without a GPU driver, with ?gl=off, on a software renderer, or after a 3D scene failed.
 * The classic scenes open it step by step, as the 3D scenes open theirs.
 *
 *   import { createPaperBox, lidSpot } from '../classic-box.js';
 *   const box = createPaperBox({ gift, lang, popup, tie, lid, open });
 *   stage.append(box.el);
 *   await box.ready;                         // stylesheet, paper tiles, label (or 0.9 s passed)
 *   box.setView(box.frame({ tilt: 54, yaw: 28, fit: 'closed', rect, align: [0.6, 0.45] }));
 *   box.el.style.opacity = '1';              // it is laid out invisible: fade it in
 *   ctx.cleanup(() => box.dispose());
 *
 * createPaperBox({ gift, lang, size, popup, tie = true, lid = 'on', open = [0, 0, 0] })
 *   gift   normalised gift (player.js): the label's name and 'turning N' stamp, the extras (gold foil
 *          name: the name in flat foil; pet name: an 'aka' stamp, printed only when the gift carries it,
 *          i.e. the unlocked gift, after the PIN), the seeds
 *   lang   'en' | 'hi': the words printed on the label and the 'from' tag (i18n/box.js)
 *   size   px per box unit (the box is 1 unit = 10 cm square and tall); default: from the viewport. The
 *          camera's zoom scales it; size only sets the planes' raster size
 *   popup  the recipient's first name: a die-cut sindoor name card on the far middle panel (a V-fold:
 *          it stands as that wall lies open; it casts a lettered shadow), or '' for none
 *   tie / lid / open   the state to start in: tied or not; 'on', or a landing spot { x, y, yaw } (box units,
 *          degrees) where it lies lining-up; how open each layer is (0..1)
 *
 * lidSpot(w, h) -> { x, y, yaw }   where the lid lands for a w x h stage (front left on wide frames, the
 *          front-right corner on portrait phones). Every scene asks it, so the lid lies where the last left it.
 *
 * The box object:
 *   el          the root (absolute, inset 0, opacity 0 until the scene shows it): the table, the 3D world,
 *               the thread overlay, the pull-tab
 *   lid         the lid group element (its faces: top with the label, dabu lining, four skirts)
 *   label       the label canvas, painted with box/label.js paintLabel (sindoor ink, or foil-flat with
 *               gold-foil-name; 'turning N' stamp; 'aka {pet}' with pet-name). Painted once the lid's top
 *               can be seen, and kept per page: later boxes copy it
 *   thread      the tie's screen-space SVG: the long tail from the knot over the lid's front edge to the
 *               pull-tab (the tie's loops round the box are printed on the faces they lie on; the bow is
 *               a plane on the lid)
 *   tab         the kraft pull-tab, a <button> the box keeps on the tail's end. The scene gives it its
 *               class, label and listeners (classic scene 1: .archery__bow)
 *   unit, state the raster px per unit; a snapshot { tie, tieT, tip, lidOn, lid, open, view }
 *   ready       Promise: resolves once the box can be shown (stylesheet, tiles, label; or after 0.9 s)
 *   setTie(t, { dx, dy })  t 0..1 tautness: the tail straightens, the bow loops draw toward the knot
 *               (scale 1 − 0.45 t); dx, dy: the tab's offset from its rest point (px, the pull)
 *   untie({ fade }) -> Promise   the knot slips: the bow draws in, the loops drop, the string zips out of
 *               the frame along its own line (460 ms); fade: true cross-fades it away (reduced motion, 300 ms)
 *   setTied(on) instantly tied or not
 *   lidLift(v)  lift the lid by v units (the pull lifts it a sliver: 0.025 · p)
 *   lidOff({ to, duration, onLand }) -> Promise   the lid hops up 0.25 with one flip about x and lands
 *               lining-up at `to` (default LID_SPOT; use lidSpot()); onLand() at contact (slap, haptic)
 *   lidOn({ duration, onLand }) -> Promise        the reverse: back over and seated on the box
 *   setLid('on' | 'off', { to })                  instantly
 *   openLayer(i, { stagger, order, onLand(side, i, n) }) -> Promise   the walls fall outward as
 *               inverted pendulums (the 3D rig's physics: outer gravity 26, damping 0.6; jaali 14 and
 *               1.4, about 1.2 s; inner 26): 0 outer kraft walls lined with dabu, 1 jaali cut-paper walls
 *               (the lattice is a canvas-made mask), 2 low inner rag walls. onLand fires on first contact
 *   closeLayer(i, { stagger, duration, order }) -> Promise   fold them back up (520 ms, 70 ms stagger)
 *   setOpen(i, amount)  instantly (0 standing … 1 flat)
 *   onPaper(fn) the name card's paper sound: called at 70 % of its panel's fall
 *   latticeSweep(ms, { delay })  the jaali's lattice shadow sweeps across the floor while those walls fall
 *   tip(p)      tip the box onto its front-bottom edge by 3.5° · p
 *   rockBack({ onThud }) -> Promise  the tip springs back to 0 with two small bounces
 *   frame({ tilt, yaw, fit, focus, rect, align, zoom }) -> view   a camera that fits the box into
 *               `rect` (stage px: { left, top, width, height }); fit: 'closed' | 'open' | 'lid' or
 *               an array of [x, y, z] box-space points; align: where the box sits in the rect (0..1)
 *   lidShot() -> view   the title-card shot: down onto the lid lying lining-up, square in the frame
 *   setView(view, { duration, easing }) -> Promise   move the camera (one transform: compositor only);
 *               the promise's .started resolves when the move really begins (time DOM to the camera)
 *   finish()    jump every running animation to its end (an early tap); pending onLand calls are dropped
 *   anchors()   screen rects (viewport px) of { label, knot, tab, lid, lining } (lid/lining with corners)
 *   project([x, y, z], kind) -> { x, y }   a point on screen (stage px) now; kind 'world' | 'body' | 'lid'
 *   lidRect(view)  the lid's top or lining as an on-screen quad: { x, y, w, h, corners } (now, or in a view)
 *   setLang(lang)  repaint the label's printed words in another language
 *   layout()    put the screen-space tail back on the box (setView does it too)
 *   dispose()   stop everything (animations, timers) and remove it
 *
 * Geometry is box/rig.js's: board 0.02, walls 1 / 0.9 / 0.5 tall at insets 0 / 0.032 / 0.064, a lid
 * 1.052 square with a 0.24 skirt; the string crosses the lid at (0.22, −0.2). Box space: x right,
 * y toward the front, z up; the box stands on the table at the origin. Every face is a paper plane
 * (rag, printed kraft or dabu tiles, from the same canvas recipes as the 3D kit), flat-shaded by its
 * orientation to the one key light (front-left, above), with a 1 px cut-edge (#D9BC93) on its edges.
 * Motion is transform and opacity only, as Web Animations (on the compositor): the falls are the 3D
 * rig's pendulums sampled into keyframes. About 34 painted planes in all.
 */
import { h, prefersReducedMotion } from '../core/dom.js';
import { register, tIn } from '../core/i18n.js';
import boxStrings from '../i18n/box.js';
import { makeCanvas, deckleMask } from '../three/canvas-tex.js';
import { makeRandom } from '../three/random.js';
import { ensureFont } from '../three/text.js';
import { EASE } from '../three/motion.js';
import { jaaliMask, PALETTE } from '../box/tex.js';
import { paintLabel, labelFonts, labelLayout, paintTag, FONTS } from '../box/label.js';
import { popupLayout, paintPopupMask } from '../box/parts/popup.js';
import { addOn, petName, seedOf } from './classic-extras.js';
import { paperReady } from '../core/paper.js';

register(boxStrings);

/* ------------------------------------------------------------------ geometry (box units: 1 = 10 cm) */
const B = 0.02;                                  // board, 2 mm
const LAYERS = [
  { inset: 0, h: 1, gravity: 26, damping: 0.6, nudge: 0.7 },         // outer kraft, lined with dabu
  { inset: 0.032, h: 0.9, gravity: 14, damping: 1.4, nudge: 0.13 },  // middle: jaali cut paper
  { inset: 0.064, h: 0.5, gravity: 26, damping: 0.6, nudge: 0.7 },   // inner: low rag walls
];
const LID = 1.052;
const SKIRT = 0.24;
const LID_Z = 0.92;                              // the lid's centre on the closed box
const KNOT = [0.22, -0.2];                       // where the string crosses on the lid
const LABEL = { x: -0.17, y: 0.2, w: 0.56, d: 0.32, rot: -1.4 };
const TAG = { x: 0.36, y: 0.04, w: 0.24, d: 0.12, rot: -18 };
const TAB_REST = [0.6, 0.86, 0];                 // the pull-tab lies on the table, front right
const TIP_MAX = 3.5;                             // degrees
const HOP = 0.25;
const POP_AT = 0.62;                             // the name card's base line on its panel, from the hinge
/** Where the lid lands, lining-up, beside the box: front left (as the 3D film's LANDING.lid). */
export const LID_SPOT = Object.freeze({ x: -1.3, y: 1.1, yaw: 6 });
/**
 * The lid's landing spot for a stage of w x h px. Wide frames: front left (LID_SPOT), where the frame
 * has room beside the box. Portrait phones: the front-right corner, below the box (front left would be
 * off the narrow frame). Both clear of the open walls (scene 2's cross). Every classic scene asks this
 * same function, so the lid lies where the last scene left it.
 */
export function lidSpot(w, hgt) {
  return w / Math.max(1, hgt) < 0.9 ? Object.freeze({ x: 1.12, y: 1.12, yaw: -6 }) : LID_SPOT;
}

/* the one key light: front left, above (box space, toward the light) and the flat shading it gives */
const LIGHT = norm([-0.45, 0.38, 0.85]);
const AMB = 0.55;
const DIF = 0.6;

function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const HALF_PI = Math.PI / 2;
const DEG = 180 / Math.PI;
const fx = (n) => (Math.abs(n) < 1e-6 ? 0 : Math.round(n * 1000) / 1000);
/** How dark a face is (its overlay's opacity) for a box-space normal. */
const darkness = (n) => fx(1 - clamp(AMB + DIF * Math.max(0, dot(norm(n), LIGHT))));

/* ------------------------------------------------------------------ the stylesheet, once */
let cssLoad = null;
function ensureCss() {
  if (cssLoad) return cssLoad;
  cssLoad = new Promise((resolve) => {
    if (typeof document === 'undefined') { resolve(false); return; }
    const had = document.querySelector('link[data-cbx-css]');
    if (had) { resolve(true); return; }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/css/classic-box.css';
    link.dataset.cbxCss = '';
    link.onload = () => resolve(true);
    link.onerror = () => resolve(false);
    document.head.appendChild(link);
  });
  return cssLoad;
}

/* ------------------------------------------------------------------ paper tiles, once per page
   The same recipes as the 3D kit (box/tex.js, three/canvas-tex.js), made one at a time with a turn for
   the page in between, installed as custom properties on :root (url(blob:…)). Faces show their flat
   colour until then. */
const TILE_FLAG = '__cbxTiles';
/** Give the page a turn between tiles (input, a frame), without waiting for an idle period that a busy
    page may not have: each tile is a few milliseconds of work. */
const yieldToPage = () => new Promise((r) => {
  if (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function') globalThis.scheduler.yield().then(r, r);
  else setTimeout(r, 0);
});

/* Paper here is cheap to make: the page's own tiles (core/paper.js: --paper-kraft, --paper-rag, made once at
   boot) carry the fibres, and these add only what is printed on them, so no tile costs more than a few
   milliseconds on a budget phone (a full paperCanvas is a few hundred there). */

/** The printed buti of an Indian sweet-shop gift box, on its own (transparent): it lies over the kraft (tex.js recipe). */
function butiCanvas(rand, size = 256) {
  const { canvas, ctx } = makeCanvas(size);
  const cell = size / 3;
  ctx.fillStyle = '#F6EEDD';
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * cell + (gy % 2 ? cell / 2 : 0) + rand.range(-0.8, 0.8);
      const cy = gy * cell + rand.range(-0.8, 0.8);
      ctx.globalAlpha = 0.15 + rand.next() * 0.06; // worn, uneven ink
      for (const [dx, dy] of [[0, 0], [size, 0], [0, size], [-size, 0], [0, -size], [size, size], [-size, -size], [size, -size], [-size, size]]) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < -cell || x > size + cell || y < -cell || y > size + cell) continue;
        for (let p = 0; p < 4; p++) {
          const a = (p * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * cell * 0.1, y + Math.sin(a) * cell * 0.1, cell * 0.09, cell * 0.045, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(x, y, cell * 0.03, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/** Per-pixel grain over a flat colour (tileable: every pixel stands alone). */
function grainFill(ctx, size, hex, amount, rand) {
  const n = parseInt(hex.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const k = 1 + (rand.next() - 0.5) * 2 * amount;
    d[i * 4] = base[0] * k; d[i * 4 + 1] = base[1] * k; d[i * 4 + 2] = base[2] * k; d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}

/** Dabu (mud-resist) indigo block print: a four-petal buti on a diagonal grid, misregistered (tex.js recipe). */
function dabuCanvas(rand, size = 256) {
  const { canvas, ctx } = makeCanvas(size);
  grainFill(ctx, size, PALETTE.neel, 0.05, rand);
  const cell = size / 4;
  ctx.fillStyle = 'rgba(232,226,206,0.82)';
  for (let gy = 0; gy < 5; gy++) {
    for (let gx = 0; gx < 5; gx++) {
      const x = gx * cell + (gy % 2 ? cell / 2 : 0) + rand.range(-1.2, 1.2);
      const y = gy * cell + rand.range(-1.2, 1.2);
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -cell || cx > size + cell || cy < -cell || cy > size + cell) continue;
        ctx.globalAlpha = 0.7 + rand.next() * 0.3; // uneven ink
        for (let p = 0; p < 4; p++) {
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos((p * Math.PI) / 2) * cell * 0.13, cy + Math.sin((p * Math.PI) / 2) * cell * 0.13, cell * 0.12, cell * 0.06, (p * Math.PI) / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(cx, cy, cell * 0.04, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  // the mud-resist crackle: fine light veins
  ctx.strokeStyle = 'rgba(232,226,206,0.22)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 36; i++) {
    let x = rand.next() * size;
    let y = rand.next() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += rand.range(-10, 10); y += rand.range(-10, 10); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return canvas;
}

/** The sheesham table's grain: long gently waving streaks and growth bands along x, a few pores. Tiles both ways. */
function sheeshamCanvas(rand, size = 256) {
  const { canvas, ctx } = makeCanvas(size);
  grainFill(ctx, size, PALETTE.sheesham, 0.03, rand);
  const lines = (count, colour, alphaLo, alphaHi, widthLo, widthHi) => {
    for (let i = 0; i < count; i++) {
      const y0 = rand.next() * size;
      const amp = rand.range(1, 5);
      const ph = rand.next() * Math.PI * 2;
      const waves = 1 + Math.floor(rand.next() * 2);   // whole waves across the tile: it tiles in x
      ctx.strokeStyle = colour;
      ctx.globalAlpha = rand.range(alphaLo, alphaHi);
      ctx.lineWidth = rand.range(widthLo, widthHi);
      for (const oy of [-size, 0, size]) {
        ctx.beginPath();
        for (let x = 0; x <= size; x += 8) {
          const y = y0 + oy + Math.sin(ph + (x / size) * Math.PI * 2 * waves) * amp;
          if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }
  };
  lines(9, '#2c190f', 0.35, 0.6, 3, 9);     // the darker growth bands
  lines(26, '#2c190f', 0.2, 0.45, 0.6, 1.6); // fine dark streaks
  lines(14, '#6a4129', 0.12, 0.3, 0.6, 2);  // and lighter ones
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#20120a';
  for (let i = 0; i < 70; i++) ctx.fillRect(rand.next() * size, rand.next() * size, rand.range(1.5, 4), 0.8); // pores
  ctx.globalAlpha = 1;
  return canvas;
}

/** The jaali (khatam lattice) as an alpha mask: card opaque, the cut stars clear (box/tex.js jaaliMask). */
function jaaliAlphaCanvas() {
  const W = 512;
  const H = Math.round((512 * 0.9) / 0.936);
  const src = jaaliMask(W, H);
  const { canvas, ctx } = makeCanvas(W, H);
  const img = src.getContext('2d').getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Two-ply mithai-box string seen from above: rag with a sindoor twist band, tiles both ways. */
function twineCanvas() {
  const { canvas, ctx } = makeCanvas(8, 8);
  ctx.fillStyle = PALETTE.rag;
  ctx.fillRect(0, 0, 8, 8);
  ctx.fillStyle = PALETTE.sindoor;
  for (const o of [-8, 0, 8]) {
    ctx.beginPath();
    ctx.moveTo(o, 8); ctx.lineTo(o + 4, 8); ctx.lineTo(o + 12, 0); ctx.lineTo(o + 8, 0);
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

/** One of the page's paper tiles (core/paper.js custom property on :root) as an image, once it exists. */
const tileImages = new Map();
function pageTile(name) {
  if (!tileImages.has(name)) {
    tileImages.set(name, (async () => {
      const read = () => {
        const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
        const m = /url\(["']?([^"')]+)["']?\)/.exec(v);
        return m ? m[1] : null;
      };
      let url = read();
      if (!url) { await paperReady; url = read(); }
      if (!url) return null;
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    })().catch(() => null));
  }
  return tileImages.get(name);
}

/**
 * A canvas as a short blob: URL, made synchronously. (toBlob's encoder queues behind the compositor's
 * raster work: half a second on a busy page. toDataURL encodes a small tile in a few milliseconds.)
 */
function toUrl(canvas) {
  const data = canvas.toDataURL('image/png');
  try {
    const bin = atob(data.slice(data.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  } catch { return data; }
}

function tiles() {
  if (typeof window === 'undefined') return Promise.resolve({});
  if (!window[TILE_FLAG]) {
    window[TILE_FLAG] = (async () => {
      const root = document.documentElement;
      const out = {};
      const jobs = [
        ['--cbx-twine', () => twineCanvas()],
        ['--cbx-buti', () => butiCanvas(makeRandom(0x6b7201))],
        ['--cbx-wood', () => sheeshamCanvas(makeRandom(0x776f01))],
        ['--cbx-dabu', () => dabuCanvas(makeRandom(0x646201))],
        ['--cbx-jaali', () => jaaliAlphaCanvas()],
      ];
      for (const [name, make] of jobs) {
        await yieldToPage();
        try {
          const url = toUrl(make());
          out[name] = url;
          root.style.setProperty(name, `url("${url}")`);
        } catch (err) { console.warn('[classic-box] tile', name, err); }
      }
      return out;
    })();
  }
  return window[TILE_FLAG];
}
// start early: the scenes import this module when the film loads, well before the box is needed
if (typeof window !== 'undefined') { ensureCss(); tiles(); }

/* ------------------------------------------------------------------ matrices (CSS = DOMMatrix) */
function perspectiveM(d) { return new DOMMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1]); }

/** The camera: screen anchor (x, y) of the focus point, perspective d, tilt and yaw (deg), zoom k. */
function camMatrix(v, U) {
  const m = new DOMMatrix();
  m.translateSelf(v.x, v.y, 0);
  m.multiplySelf(perspectiveM(v.d));
  m.rotateAxisAngleSelf(1, 0, 0, v.tilt);
  m.rotateAxisAngleSelf(0, 0, 1, v.yaw);
  m.scaleSelf(v.k, v.k, v.k);
  m.translateSelf(-v.focus[0] * U, -v.focus[1] * U, -v.focus[2] * U);
  return m;
}
function camCss(v, U) {
  const n = (x) => fx(x);
  return `translate3d(${n(v.x)}px, ${n(v.y)}px, 0px) perspective(${n(v.d)}px) rotateX(${n(v.tilt)}deg) rotateZ(${n(v.yaw)}deg) scale3d(${n(v.k)}, ${n(v.k)}, ${n(v.k)}) translate3d(${n(-v.focus[0] * U)}px, ${n(-v.focus[1] * U)}px, ${n(-v.focus[2] * U)}px)`;
}
function project(m, p) {
  const q = m.transformPoint(new DOMPoint(p[0], p[1], p[2], 1));
  const w = q.w || 1;
  return { x: q.x / w, y: q.y / w };
}

/* tilt wrapper: the box tips onto its front-bottom edge (box space y = +0.5) */
function tiltCss(deg, U) { return `translate3d(0px, ${fx(U / 2)}px, 0px) rotateX(${fx(-deg)}deg) translate3d(0px, ${fx(-U / 2)}px, 0px)`; }
function tiltMatrix(deg, U) { return new DOMMatrix().translateSelf(0, U / 2, 0).rotateAxisAngleSelf(1, 0, 0, -deg).translateSelf(0, -U / 2, 0); }

/** A lid pose: centre (x, y, z units), yaw about z, flip about the lid's own x (deg). */
function lidCss(p, U) { return `translate3d(${fx(p.x * U)}px, ${fx(p.y * U)}px, ${fx(p.z * U)}px) rotateZ(${fx(p.yaw)}deg) rotateX(${fx(p.flip)}deg)`; }
function lidMatrix(p, U) { return new DOMMatrix().translateSelf(p.x * U, p.y * U, p.z * U).rotateAxisAngleSelf(0, 0, 1, p.yaw).rotateAxisAngleSelf(1, 0, 0, p.flip); }
const LID_ON = Object.freeze({ x: 0, y: 0, z: LID_Z, yaw: 0, flip: 0 });
const lidLanded = (to) => ({ x: to.x, y: to.y, z: SKIRT / 2 + 0.006, yaw: to.yaw || 0, flip: -180 });

/** A direction through a rotation-only chain (w = 0: no translation). */
function turn(m, n) { const q = m.transformPoint(new DOMPoint(n[0], n[1], n[2], 0)); return [q.x, q.y, q.z]; }

/* ------------------------------------------------------------------ the walls' fall (box/rig.js drop) */
/**
 * An inverted pendulum from `from` (0 standing … π/2 flat) under gravity, bouncing on the table with
 * restitution 0.25 at most twice: sampled at 30 Hz (exact contacts kept). -> { samples [{t, a}], landAt, T }
 */
function simulateFall({ from = 0, h = 1, gravity = 26, damping = 0.6, nudge = 0.7, restitution = 0.25 }) {
  const dt = 1 / 480;
  let a = from;
  let v = nudge;
  let t = 0;
  let bounces = 0;
  let landAt = null;
  const STEP = 1 / 30;   // keyframes at 30 Hz (each contact kept exactly); the browser interpolates between
  let next = STEP;
  const samples = [{ t: 0, a }];
  while (t < 4) {
    const acc = ((1.5 * gravity) / h) * Math.sin(Math.max(0.02, a)) - damping * v;
    v += acc * dt;
    a += v * dt;
    t += dt;
    if (a >= HALF_PI) {
      a = HALF_PI;
      if (landAt === null) landAt = t;
      samples.push({ t, a });
      v = -v * restitution;
      bounces++;
      if (bounces > 2 || Math.abs(v) < 0.3) break;
      next = t + STEP;
      continue;
    }
    if (t >= next) { samples.push({ t, a }); next += STEP; }
  }
  if (samples[samples.length - 1].a !== HALF_PI) samples.push({ t: t + STEP, a: HALF_PI });
  return { samples, landAt: landAt === null ? t : landAt, T: samples[samples.length - 1].t };
}

/* ------------------------------------------------------------------ the box */
const MAX_LABEL_W = 0.86;

function suggestUnit() {
  const W = (typeof window !== 'undefined' && window.innerWidth) || 390;
  const H = (typeof window !== 'undefined' && window.innerHeight) || 844;
  return Math.round(clamp(Math.min(W * 0.44, H * 0.3), 110, 300));
}

export function createPaperBox({ gift = {}, lang = 'en', size = 0, popup = '', tie = true, lid = 'on', open = [0, 0, 0] } = {}) {
  const U = Math.round(size || suggestUnit());
  const px = (n) => `${fx(n * U)}px`;
  const reduced = prefersReducedMotion();
  const anims = new Set();
  const timers = new Set();
  let disposed = false;
  let lang0 = lang === 'hi' ? 'hi' : 'en';

  const later = (ms, fn) => {
    const id = setTimeout(() => { timers.delete(id); if (!disposed) fn(); }, Math.max(0, ms));
    timers.add(id);
    return id;
  };
  /**
   * Run a Web Animation; resolves when it ends (finished or cancelled). commit: keep its end state as the
   * inline style; false when the caller sets the end state itself right after (no extra style recalc).
   */
  function play(el, frames, opts, { commit = true } = {}) {
    if (disposed || !el || !el.animate) return Promise.resolve();
    const a = el.animate(frames, { fill: 'forwards', ...opts });
    anims.add(a);
    return a.finished.then(() => {
      if (commit) { try { if (el.isConnected) a.commitStyles(); } catch { /* not rendered */ } }
      a.cancel();
    }).catch(() => {}).finally(() => anims.delete(a));
  }

  /* ---------------- DOM skeleton */
  const root = h('div', { class: 'cbx', attrs: { 'aria-hidden': 'true' } });
  root.style.setProperty('--u', `${U}px`);
  root.style.opacity = '0';
  const table = h('div', { class: 'cbx-table' });
  const cam = h('div', { class: 'cbx-cam' });
  const shadows = h('div', { class: 'cbx-g cbx-shadows' });
  const tilt = h('div', { class: 'cbx-g cbx-tilt' });
  const body = h('div', { class: 'cbx-g cbx-body' });
  const lidG = h('div', { class: 'cbx-g cbx-lid' });
  tilt.append(body, lidG);
  cam.append(shadows, tilt);

  const SVGNS = 'http://www.w3.org/2000/svg';
  const thread = document.createElementNS(SVGNS, 'svg');
  thread.setAttribute('class', 'cbx-thread');
  const tailBase = document.createElementNS(SVGNS, 'path');
  tailBase.setAttribute('class', 'cbx-thread__base');
  const tailPly = document.createElementNS(SVGNS, 'path');
  tailPly.setAttribute('class', 'cbx-thread__ply');
  thread.append(tailBase, tailPly);

  const tab = h('button', { class: 'cbx-tab', type: 'button' },
    h('span', { class: 'cbx-tab__card' }, h('span', { class: 'cbx-tab__hole' })));
  root.append(table, cam, thread, tab);

  /** A paper face: an element of w x h units placed by `transform` (px), with its shade overlay. */
  function face(parent, cls, w, hgt, transform, { cull = true } = {}) {
    const dk = h('i', { class: 'cbx-dk' });
    const el = h('div', { class: ['cbx-f', cls, cull && 'is-cull'] }, dk);
    el.style.width = px(w);
    el.style.height = px(hgt);
    el.style.transform = transform;
    parent.appendChild(el);
    return { el, dk };
  }
  const setDark = (f, v) => { f.dk.style.opacity = String(v); };

  /* ---------------- floor: exactly between the outer walls' inside faces (planes meet, never cross:
     Chrome's 3D sorting splits crossing planes into slivers and can lose one) */
  const FL = 0.5 - B;
  const floor = face(body, 'cbx-rag cbx-floor', FL * 2, FL * 2, `translate3d(${px(-FL)}, ${px(-FL)}, ${px(B)})`);
  setDark(floor, darkness([0, 0, 1]));
  // the jaali walls' lattice shadow, as the low light comes through them (in the floor's own plane)
  const lattice = h('i', { class: 'cbx-lattice' });
  lattice.style.width = px(0.86);
  lattice.style.height = px(0.82);
  lattice.style.opacity = '0';
  floor.el.insertBefore(lattice, floor.dk);

  /* ---------------- walls: three layers of four, each on a hinge along its bottom edge
     side 0 front (+y), 1 right (+x), 2 back (−y), 3 left (−x). Hinge local (origin at the hinge's middle):
     the wall lies along +y from the hinge when open; rotateX(90deg) stands it up. Inside face = local +z.
     Each face is as wide as the gap its neighbours leave, so at a corner two faces meet and never cross. */
  const sideRot = (k) => -90 * k;
  const walls = [[], [], []];
  const sides = [0, 1, 2, 3].map((k) => {
    const g = h('div', { class: 'cbx-g' });
    g.style.transform = `rotateZ(${sideRot(k)}deg)`;
    body.appendChild(g);
    return g;
  });
  const sideM = (k) => new DOMMatrix().rotateAxisAngleSelf(0, 0, 1, sideRot(k));
  const EPS = 0.002;
  LAYERS.forEach((L, li) => {
    const half = 0.5 - L.inset;
    const lift = li * B;                      // open layers lie stacked, not coplanar (the hinge moves
    const hingeY = half - B / 2 + lift;       // out by as much, so a standing wall keeps the 3D rig's place)
    const inner = half - B;                   // where this layer's inside face stands, from the centre
    for (let k = 0; k < 4; k++) {
      const w = k % 2 === 0 ? half * 2 : half * 2 - B * 2;
      const base = `translate3d(0px, ${px(hingeY)}, ${px(B)})`;
      const hinge = h('div', { class: 'cbx-g cbx-hinge' });
      sides[k].appendChild(hinge);
      const wall = { li, k, w, hgt: L.h, hinge, base, angle: 90, faces: [], pop: null };
      const iw = inner * 2 - (k % 2 ? EPS : 0);
      if (li === 0) {
        const inside = face(hinge, 'cbx-dabu cbx-wall', iw, L.h, `translate3d(${px(-iw / 2)}, 0px, ${px(B / 2 + lift)})`);
        // outside: the side walls' run on over the front and back walls' cut ends to the corner
        const ow = k % 2 === 0 ? 1 : 1 - EPS;
        const outside = face(hinge, 'cbx-kraft cbx-wall', ow, L.h, `translate3d(${px(ow / 2)}, 0px, ${px(-B / 2 + lift)}) rotateY(180deg)`);
        inside.local = [0, 0, 1];
        outside.local = [0, 0, -1];
        wall.faces.push(inside, outside);
        // the string's loop runs down this wall's outside (loopZ at x = 0.22 on the front/back walls, loopX at y = −0.2 on the sides)
        const at = k === 0 ? 0.22 : k === 1 ? 0.2 : k === 2 ? -0.22 : -0.2;
        const tw = h('i', { class: 'cbx-twine cbx-twine--v' });
        tw.style.left = px(ow / 2 - at - 0.008);
        outside.el.insertBefore(tw, outside.dk);
      } else {
        const f = face(hinge, li === 1 ? 'cbx-rag cbx-jaali cbx-wall' : 'cbx-rag cbx-wall cbx-inner', iw, L.h, `translate3d(${px(-iw / 2)}, 0px, ${px(B / 2 + lift)})`, { cull: false });
        f.local = [0, 0, 1];
        f.double = true;
        wall.faces.push(f);
      }
      walls[li].push(wall);
    }
  });

  /* ---------------- the name pop-up on the far middle panel (layer 1, back wall), V-fold */
  let pop = null;
  const popName = String(popup || '').trim();
  if (popName) {
    const wall = walls[1][2];
    const g = h('div', { class: 'cbx-g cbx-pop' });
    wall.hinge.appendChild(g);
    pop = { g, wall, w: 0.6, hgt: 0.2, front: null, back: null, shadow: null };
    wall.pop = pop;
  }

  /* ---------------- the lid: centre at the origin of its group; top (kraft, label), lining (dabu), skirt */
  const LH = LID / 2;
  const SK = SKIRT / 2;
  const lidTop = face(lidG, 'cbx-kraft cbx-lidtop', LID, LID, `translate3d(${px(-LH)}, ${px(-LH)}, ${px(SK)})`);
  lidTop.local = [0, 0, 1];
  // the lining sits between the skirts' inner faces, and they stop at it: no plane cuts through another
  // (Chrome's 3D sorting splits crossing planes into slivers, and can lose one)
  const LI = LH - B;
  const lining = face(lidG, 'cbx-dabu cbx-lining', LID - 2 * B, LID - 2 * B, `translate3d(${px(LI)}, ${px(-LI)}, ${px(SK - B)}) rotateY(180deg)`);
  lining.local = [0, 0, -1];
  const lidFaces = [lidTop, lining];
  for (let k = 0; k < 4; k++) {
    const g = h('div', { class: 'cbx-g' });
    g.style.transform = `rotateZ(${sideRot(k)}deg)`;
    lidG.appendChild(g);
    // outside: the full width on every side (the corners meet); inside: between the neighbours' insides
    const out = face(g, 'cbx-kraft cbx-skirt', LID, SKIRT, `translate3d(${px(-LH)}, ${px(LH)}, ${px(SK)}) rotateX(-90deg)`);
    const iw = LID - 2 * B;
    const inn = face(g, 'cbx-dabu cbx-skirt', iw, SKIRT - B, `translate3d(${px(iw / 2)}, ${px(LH - B)}, ${px(SK - B)}) rotateX(-90deg) rotateY(180deg)`);
    out.local = [0, 1, 0];
    inn.local = [0, -1, 0];
    out.k = k;
    inn.k = k;
    // the string runs down every side of the lid too
    const at = k === 0 ? 0.22 : k === 1 ? 0.2 : k === 2 ? -0.22 : -0.2;
    const tw = h('i', { class: 'cbx-twine cbx-twine--v' });
    tw.style.left = px(LH + at - 0.008);
    out.el.insertBefore(tw, out.dk);
    lidFaces.push(out, inn);
  }
  // on the lid top: the string's cross, the label, the 'from' tag
  const crossX = h('i', { class: 'cbx-twine cbx-twine--h' });
  crossX.style.top = px(LH + KNOT[1] - 0.008);
  const crossY = h('i', { class: 'cbx-twine cbx-twine--v' });
  crossY.style.left = px(LH + KNOT[0] - 0.008);
  const labelCanvas = document.createElement('canvas');
  labelCanvas.className = 'cbx-label';
  labelCanvas.width = 640;
  labelCanvas.height = 366;
  const tagCanvas = document.createElement('canvas');
  tagCanvas.className = 'cbx-tag';
  tagCanvas.width = 256;
  tagCanvas.height = 128;
  placeOnLid(labelCanvas, LABEL);
  placeOnLid(tagCanvas, TAG);
  for (const el of [labelCanvas, tagCanvas, crossX, crossY]) lidTop.el.insertBefore(el, lidTop.dk);
  function placeOnLid(el, spec, w = spec.w) {
    const d = (spec.d * w) / spec.w;
    el.style.width = px(w);
    el.style.height = px(d);
    el.style.left = px(LH + spec.x - w / 2);
    el.style.top = px(LH + spec.y - d / 2);
    el.style.transform = `rotate(${spec.rot}deg)`;
  }

  // the bow: a plane lying on the lid at the knot; its loops draw in as the string is pulled
  const BOW_W = 0.34;
  const BOW_H = 0.26;
  const bow = h('div', { class: 'cbx-bow' });
  bow.innerHTML = bowSvg();   // trusted markup: no user data
  const bowWrap = h('div', { class: 'cbx-g cbx-bowg' });
  bowWrap.style.transform = `translate3d(${px(KNOT[0])}, ${px(KNOT[1])}, ${px(SK + 0.004)})`;
  bow.style.width = px(BOW_W);
  bow.style.height = px(BOW_H);
  bow.style.transform = `translate3d(${px(-BOW_W / 2)}, ${px(-BOW_H / 2)}, 0px)`;
  bowWrap.appendChild(bow);
  lidG.appendChild(bowWrap);

  /* ---------------- shadows on the table (flat, one light) */
  const shBox = shadowPlane('cbx-shadow is-box');
  const shInner = shadowPlane('cbx-shadow is-inner');
  const shLid = shadowPlane('cbx-shadow is-lid');
  function shadowPlane(cls) {
    const el = document.createElementNS(SVGNS, 'svg');
    el.setAttribute('class', cls);
    const poly = document.createElementNS(SVGNS, 'path');
    el.appendChild(poly);
    shadows.appendChild(el);
    return { el, poly };
  }
  /** The shadow of a block [x0, x1] x [y0, y1] x [0, hgt] (box units), drawn into a table-plane svg: the
      footprint (a touch larger: the contact darkening at its foot) and the top cast along the light. */
  function setShadow(s, x0, x1, y0, y1, hgt, { at = [0, 0], yaw = 0, rim = 0.018 } = {}) {
    const ox = (-hgt * LIGHT[0]) / LIGHT[2];
    const oy = (-hgt * LIGHT[1]) / LIGHT[2];
    const foot = [[x0 - rim, y0 - rim], [x1 + rim, y0 - rim], [x1 + rim, y1 + rim], [x0 - rim, y1 + rim]];
    const top = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x + ox, y + oy]);
    const all = foot.concat(top);
    const hull = convexHull(all);
    const minX = Math.min(...all.map((p) => p[0])) - 0.02;
    const minY = Math.min(...all.map((p) => p[1])) - 0.02;
    const W = Math.max(...all.map((p) => p[0])) + 0.02 - minX;
    const Hh = Math.max(...all.map((p) => p[1])) + 0.02 - minY;
    s.el.setAttribute('viewBox', `${fx(minX * 100)} ${fx(minY * 100)} ${fx(W * 100)} ${fx(Hh * 100)}`);
    s.el.style.width = px(W);
    s.el.style.height = px(Hh);
    s.poly.setAttribute('d', `M${hull.map((p) => `${fx(p[0] * 100)} ${fx(p[1] * 100)}`).join('L')}Z`);
    s.el.style.transform = `translate3d(${px(at[0])}, ${px(at[1])}, 0.4px) rotateZ(${fx(yaw)}deg) translate3d(${px(minX)}, ${px(minY)}, 0px)`;
  }

  /* ---------------- state */
  const state = {
    tie: !!tie,
    tieT: 0,
    tab: { dx: 0, dy: 0 },
    tipDeg: 0,
    lift: 0,
    lid: { ...LID_ON },
    lidOn: true,
    open: [0, 0, 0],
    view: null,
  };

  /* ---------------- shading */
  function camDir() {
    // the direction toward the camera, in box space (for two-sided planes: which side we see)
    const v = state.view;
    if (!v) return [0.3, 0.6, 0.7];
    const m = new DOMMatrix().rotateAxisAngleSelf(1, 0, 0, v.tilt).rotateAxisAngleSelf(0, 0, 1, v.yaw);
    const inv = m.inverse();
    return norm(turn(inv, [0, 0, 1]));
  }
  /** A wall face's box-space normal for hinge angle `deg` (90 standing … 0 flat). */
  function wallNormal(wall, f, deg) {
    const m = sideM(wall.k).rotateAxisAngleSelf(1, 0, 0, deg);
    let n = turn(m, f.local);
    if (f.double && dot(n, camDir()) < 0) n = [-n[0], -n[1], -n[2]];
    return n;
  }
  function shadeWall(wall) {
    for (const f of wall.faces) setDark(f, darkness(wallNormal(wall, f, wall.angle)));
    if (wall.pop) shadePop(wall.pop, 90 - wall.angle, wall.angle);
  }
  function lidNormal(f, pose) {
    const m = lidMatrix({ ...pose, x: 0, y: 0, z: 0 }, 1);
    const kM = f.k != null ? m.multiply(new DOMMatrix().rotateAxisAngleSelf(0, 0, 1, sideRot(f.k))) : m;
    return turn(kM, f.local);
  }
  function shadeLid(pose = state.lid) {
    for (const f of lidFaces) setDark(f, darkness(lidNormal(f, pose)));
  }

  /* ---------------- walls: pose, instant open, the fall as keyframes */
  const hingeCss = (wall, deg) => `${wall.base} rotateX(${fx(deg)}deg)`;
  const popCss = (p, a) => `translate3d(0px, ${px(POP_AT)}, ${px(B / 2 + B + 0.004)}) rotateX(${fx(a)}deg)`;
  /**
   * The name card's shadow on its panel, for the card at `a` degrees off the panel (0 flat … 90 standing).
   * A point c up the card lies at (y = c cos a, z = c sin a) from its base line; the key light throws it
   * along the panel to y + z·SH_Y, x + z·SH_X (the light's slope, in this panel's frame: the back wall's
   * +y is the world's −y, its +x the world's −x). Flat, the card covers its own shadow.
   */
  const SH_X = LIGHT[0] / LIGHT[2];          // world −Lx/Lz, seen from the back wall's frame (x flips)
  const SH_Y = LIGHT[1] / LIGHT[2];          // world −Ly/Lz, seen from it (y flips)
  const popShadowCss = (p, a) => {
    const r = (a * Math.PI) / 180;
    const K = Math.cos(r) + SH_Y * Math.sin(r);
    const S = SH_X * Math.sin(r);
    const e = (p.w / 2 + S * p.hgt) * U;
    const f = (POP_AT + K * p.hgt) * U;
    return `translate3d(0px, 0px, ${px(B / 2 + B + 0.002)}) matrix(-1, 0, ${fx(-S)}, ${fx(-K)}, ${fx(e)}, ${fx(f)})`;
  };
  function setWall(wall, deg) {
    wall.angle = deg;
    wall.hinge.style.transform = hingeCss(wall, deg);
    if (wall.pop) {
      wall.pop.g.style.transform = popCss(wall.pop, 90 - deg);
      if (wall.pop.shadow) wall.pop.shadow.style.transform = popShadowCss(wall.pop, 90 - deg);
    }
    shadeWall(wall);
  }
  function setOpen(i, amount) {
    state.open[i] = clamp(amount);
    for (const wall of walls[i]) setWall(wall, 90 * (1 - state.open[i]));
    updateShadows();
  }

  function fallKeyframes(wall, sim) {
    const T = sim.T;
    const kf = [];
    const kfDark = wall.faces.map(() => []);
    const kfPop = [];
    const kfPopShadow = [];
    const kfPopDark = [[], []];
    for (const s of sim.samples) {
      const deg = 90 - s.a * DEG;
      const offset = T > 0 ? clamp(s.t / T) : 1;
      kf.push({ offset, transform: hingeCss(wall, deg) });
      wall.faces.forEach((f, i) => kfDark[i].push({ offset, opacity: darkness(wallNormal(wall, f, deg)) }));
      if (wall.pop) {
        kfPop.push({ offset, transform: popCss(wall.pop, s.a * DEG) });
        kfPopShadow.push({ offset, transform: popShadowCss(wall.pop, s.a * DEG) });
        const d = popDarkness(wall.pop, s.a * DEG, deg);
        kfPopDark[0].push({ offset, opacity: d[0] });
        kfPopDark[1].push({ offset, opacity: d[1] });
      }
    }
    dedupeOffsets(kf);
    for (const k of kfDark) dedupeOffsets(k);
    dedupeOffsets(kfPop);
    dedupeOffsets(kfPopShadow);
    for (const k of kfPopDark) dedupeOffsets(k);
    return { kf, kfDark, kfPop, kfPopShadow, kfPopDark };
  }
  function dedupeOffsets(list) {
    // keyframe offsets must not go backwards; equal ones are fine
    for (let i = 1; i < list.length; i++) if (list[i].offset < list[i - 1].offset) list[i].offset = list[i - 1].offset;
    if (list.length) { list[0].offset = 0; list[list.length - 1].offset = 1; }
  }

  /** The walls of layer i fall open. */
  function openLayer(i, { stagger = i === 1 ? 120 : 90, order = i === 1 ? [0, 3, 1, 2] : [0, 1, 2, 3], onLand = null } = {}) {
    const L = LAYERS[i];
    if (reduced) { setOpen(i, 1); return Promise.resolve(); }
    let landed = 0;
    const jobs = order.map((k, n) => {
      const wall = walls[i][k];
      const from = (90 - wall.angle) / DEG;
      if (from >= HALF_PI - 1e-3) return Promise.resolve();
      const sim = simulateFall({ from, h: L.h, gravity: L.gravity, damping: L.damping, nudge: L.nudge });
      const { kf, kfDark, kfPop, kfPopShadow, kfPopDark } = fallKeyframes(wall, sim);
      const delay = n * stagger;
      const T = Math.max(1, sim.T * 1000);
      const opts = { duration: T, delay, easing: 'linear' };
      const nc = { commit: false };   // setWall() puts the end state in place
      const runs = [play(wall.hinge, kf, opts, nc)];
      // the shade follows the turn where it shows: the dabu insides and the jaali (a kraft outside turns
      // away from the camera as it falls, and is culled)
      wall.faces.forEach((f, j) => { if (f.local[2] > 0) runs.push(play(f.dk, kfDark[j], opts, nc)); });
      if (wall.pop) {
        runs.push(play(wall.pop.g, kfPop, opts, nc));
        if (wall.pop.shadow) runs.push(play(wall.pop.shadow, kfPopShadow, opts, nc));
        if (wall.pop.front) runs.push(play(wall.pop.front.dk, kfPopDark[0], opts, nc));
        if (onPaperAt) later(delay + T * 0.7, () => onPaperAt());
      }
      later(delay + sim.landAt * 1000, () => { landed++; if (onLand) onLand(k, i, landed); });
      wall.angle = 0;
      return Promise.all(runs).then(() => { if (!disposed) setWall(wall, 0); });
    });
    state.open[i] = 1;
    shadowsFor(i, 'open', stagger * 3 + 600);
    return Promise.all(jobs);
  }
  let onPaperAt = null;

  function closeLayer(i, { stagger = 70, duration = 520, order = [0, 1, 2, 3] } = {}) {
    if (reduced) { setOpen(i, 0); return Promise.resolve(); }
    const jobs = order.map((k, n) => {
      const wall = walls[i][k];
      const from = wall.angle;
      if (from >= 90 - 1e-3) return Promise.resolve();
      const N = 16;
      const kf = [];
      const kfDark = wall.faces.map(() => []);
      const kfPop = [];
      for (let s = 0; s <= N; s++) {
        const e = EASE.inOutCubic(s / N);
        const deg = lerp(from, 90, e);
        kf.push({ offset: s / N, transform: hingeCss(wall, deg) });
        wall.faces.forEach((f, j) => kfDark[j].push({ offset: s / N, opacity: darkness(wallNormal(wall, f, deg)) }));
        if (wall.pop) kfPop.push({ offset: s / N, transform: popCss(wall.pop, 90 - deg) });
        if (wall.pop && wall.pop.shadow) (wall.pop.kfShadow = wall.pop.kfShadow || []).push({ offset: s / N, transform: popShadowCss(wall.pop, 90 - deg) });
      }
      const opts = { duration, delay: n * stagger, easing: 'linear' };
      const nc = { commit: false };
      const runs = [play(wall.hinge, kf, opts, nc)];
      wall.faces.forEach((f, j) => { if (f.local[2] > 0) runs.push(play(f.dk, kfDark[j], opts, nc)); });
      if (wall.pop) runs.push(play(wall.pop.g, kfPop, opts, nc));
      if (wall.pop && wall.pop.shadow && wall.pop.kfShadow) { runs.push(play(wall.pop.shadow, wall.pop.kfShadow, opts, nc)); wall.pop.kfShadow = null; }
      wall.angle = 90;
      return Promise.all(runs).then(() => { if (!disposed) setWall(wall, 90); });
    });
    state.open[i] = 0;
    shadowsFor(i, 'close', duration + stagger * 3);
    return Promise.all(jobs);
  }

  /* ---------------- the name pop-up: paint the die-cut, shade it */
  async function paintPop() {
    if (!pop) return;
    try {
      await ensureFont(`800 120px ${FONTS.display}`, popName);
      if (disposed) return;
      const probe = makeCanvas(4, 4).ctx;
      const Lay = popupLayout(probe, popName, { size: 120, maxW: 680 });
      const front = makeCanvas(Lay.W, Lay.H);
      const back = makeCanvas(Lay.W, Lay.H);
      paintPopupMask(front.ctx, Lay, popName);
      paintPopupMask(back.ctx, Lay, popName, { mirror: true });
      const fu = toUrl(front.canvas);
      const bu = toUrl(back.canvas);
      urls.push(fu, bu);
      if (disposed) return;
      // world size: 0.22 tall, unless the name is long; then it narrows to 0.78 of the panel's width
      const maxW = pop.wall.w * 0.78;
      let hgt = 0.22;
      let w = (hgt * Lay.W) / Lay.H;
      if (w > maxW) { w = maxW; hgt = (w * Lay.H) / Lay.W; }
      pop.w = w;
      pop.hgt = hgt;
      // front: sindoor card facing the box (the panel's inner side), the letters upright; back: rag
      const mk = (cls, url, z, flip) => {
        // front: (u, v) -> (w/2 − u, h − v): upright, read from the box; back (mirrored cut): (u − w/2, h − v)
        const f = face(pop.g, cls, w, hgt, flip
          ? `translate3d(${px(-w / 2)}, ${px(hgt)}, ${z}px) rotateZ(180deg) rotateY(180deg)`
          : `translate3d(${px(w / 2)}, ${px(hgt)}, ${z}px) rotateZ(180deg)`);
        f.el.style.setProperty('--cbx-cut', `url("${url}")`);
        return f;
      };
      pop.front = mk('cbx-pop__front', fu, 0.6, false);
      pop.back = mk('cbx-pop__back', bu, -0.6, true);
      // its lettered shadow on the panel (the same cut), in the panel's plane under the card
      const sh = h('i', { class: 'cbx-pop__shadow' });
      sh.style.width = px(w);
      sh.style.height = px(hgt);
      sh.style.setProperty('--cbx-cut', `url("${fu}")`);
      pop.wall.hinge.insertBefore(sh, pop.g);
      pop.shadow = sh;
      sh.style.transform = popShadowCss(pop, 90 - pop.wall.angle);
      pop.front.local = [0, 0, 1];
      pop.back.local = [0, 0, -1];
      pop.g.style.transform = popCss(pop, 90 - pop.wall.angle);
      shadePop(pop, 90 - pop.wall.angle, pop.wall.angle);
    } catch (err) { console.warn('[classic-box] name card', err); }
  }
  function popDarkness(p, popDeg, wallDeg) {
    const m = sideM(p.wall.k).rotateAxisAngleSelf(1, 0, 0, wallDeg).rotateAxisAngleSelf(1, 0, 0, popDeg);
    return [darkness(turn(m, [0, 0, 1])), darkness(turn(m, [0, 0, -1]))];
  }
  function shadePop(p, popDeg, wallDeg) {
    if (!p.front) return;
    const d = popDarkness(p, popDeg, wallDeg);
    setDark(p.front, d[0]);
    setDark(p.back, d[1]);
  }

  /* ---------------- shadows for each state */
  const innerHalf = 0.5 - LAYERS[2].inset;
  function updateShadows() {
    const outerUp = state.open[0] < 0.5;
    const innerUp = state.open[2] < 0.5;
    setShadow(shBox, -0.5, 0.5, -0.5, 0.5, state.lidOn ? LID_Z + SK : 1 + B);
    setShadow(shInner, -innerHalf, innerHalf, -innerHalf, innerHalf, innerUp ? 0.5 + B : 0.03);
    shBox.el.style.opacity = outerUp ? '1' : '0';
    shInner.el.style.opacity = outerUp ? '0' : '1';
    if (!state.lidOn) {
      const s = state.lid;
      setShadow(shLid, -LH, LH, -LH, LH, SKIRT, { at: [s.x, s.y], yaw: s.yaw, rim: 0.01 });
      shLid.el.style.opacity = '1';
    } else shLid.el.style.opacity = '0';
  }
  /** As a layer opens or closes, the closed box's long shadow and the low inner walls' trade places. */
  function shadowsFor(i, dir, ms) {
    if (i !== 0) return;
    const showBox = dir === 'close';
    setShadow(shInner, -innerHalf, innerHalf, -innerHalf, innerHalf, 0.5 + B);
    setShadow(shBox, -0.5, 0.5, -0.5, 0.5, state.lidOn ? LID_Z + SK : 1 + B);
    play(shBox.el, [{ opacity: showBox ? 0 : 1 }, { opacity: showBox ? 1 : 0 }], { duration: ms, easing: 'ease-in-out' });
    play(shInner.el, [{ opacity: showBox ? 1 : 0 }, { opacity: showBox ? 0 : 1 }], { duration: ms, easing: 'ease-in-out' });
  }

  /** The jaali walls' lattice shadow sweeps across the floor while they fall (ms), then is gone. The low
      light comes from the front left: the left wall's lattice lies over the floor and slides back under it. */
  function latticeSweep(ms = 1300, { delay = 0 } = {}) {
    if (reduced) return Promise.resolve();
    const at = (x, y) => `translate(${px(FL + x - 0.43)}, ${px(FL + y - 0.41)}) skewX(-12deg)`;
    return play(lattice, [
      { offset: 0, opacity: 0, transform: at(0.2, -0.04) },
      { offset: 0.22, opacity: 0.4, transform: at(0.1, -0.02) },
      { offset: 0.7, opacity: 0.3, transform: at(-0.3, 0.03) },
      { offset: 1, opacity: 0, transform: at(-0.72, 0.06) },
    ], { duration: ms, delay, easing: 'ease-in-out' });
  }

  /* ---------------- the lid */
  function setLidPose(p) {
    state.lid = { ...p };
    lidG.style.transform = lidCss({ ...p, z: p.z + (state.lidOn ? state.lift : 0) }, U);
    shadeLid(p);
  }
  function lidLift(v) {
    state.lift = clamp(v, 0, 0.2);
    if (state.lidOn) lidG.style.transform = lidCss({ ...state.lid, z: state.lid.z + state.lift }, U);
  }
  function setLid(which, { to = LID_SPOT } = {}) {
    state.lidOn = which === 'on';
    if (state.lidOn) wantWords();
    state.lift = 0;
    setLidPose(state.lidOn ? LID_ON : lidLanded(to));
    updateShadows();
  }

  /** One hop and one flip, from the closed box to lying lining-up at `to` (or back with lidOn). */
  function hop(from, to, { duration = 900, onLand = null, landing = true } = {}) {
    if (reduced) { setLidPose(to); return Promise.resolve(); }
    const N = 24;
    const kf = [];
    const kfDark = lidFaces.map(() => []);
    for (let s = 0; s <= N; s++) {
      const u = s / N;
      const ease = EASE.inOutCubic(u);
      const p = {
        x: lerp(from.x, to.x, ease),
        y: lerp(from.y, to.y, ease),
        z: lerp(from.z, to.z, u) + HOP * 4 * u * (1 - u),
        yaw: lerp(from.yaw, to.yaw, ease),
        flip: lerp(from.flip, to.flip, EASE.hinge(u)),
      };
      kf.push({ offset: u, transform: lidCss(p, U) });
      lidFaces.forEach((f, j) => kfDark[j].push({ offset: u, opacity: darkness(lidNormal(f, p)) }));
    }
    // a small settle as it lands
    const end = { ...to, z: to.z + (landing ? 0.012 : 0.008) };
    const T = duration + 150;
    const k = duration / T;
    const scaled = kf.map((f) => ({ ...f, offset: f.offset * k }));
    scaled.push({ offset: k + (1 - k) * 0.45, transform: lidCss(end, U) }, { offset: 1, transform: lidCss(to, U) });
    const nc = { commit: false };   // setLidPose() puts the end state in place
    const runs = [play(lidG, scaled, { duration: T, easing: 'linear' }, nc)];
    lidFaces.forEach((f, j) => {
      const d = kfDark[j].map((x) => ({ ...x, offset: x.offset * k }));
      d.push({ offset: 1, opacity: d[d.length - 1].opacity });
      runs.push(play(f.dk, d, { duration: T, easing: 'linear' }, nc));
    });
    later(duration, () => { if (onLand) onLand(); });
    state.lid = { ...to };
    return Promise.all(runs).then(() => { if (!disposed) setLidPose(to); });
  }
  function lidOff({ to = LID_SPOT, duration = 900, onLand = null } = {}) {
    const from = { ...state.lid, z: state.lid.z + state.lift };
    state.lidOn = false;
    state.lift = 0;
    const target = lidLanded(to);
    // its shadow: the box's own shadow drops to the lidless height; the lid's comes in as it lands
    setShadow(shLid, -LH, LH, -LH, LH, SKIRT, { at: [target.x, target.y], yaw: target.yaw, rim: 0.01 });
    play(shLid.el, [{ opacity: 0 }, { opacity: 0, offset: 0.62 }, { opacity: 1 }], { duration: duration + 60, easing: 'ease-in' });
    return hop(from, target, { duration, onLand });
  }
  function lidOn({ duration = 900, onLand = null } = {}) {
    const from = { ...state.lid };
    state.lidOn = true;
    wantWords();
    play(shLid.el, [{ opacity: 1 }, { opacity: 0 }], { duration: duration * 0.4, easing: 'ease-out' });
    return hop(from, { ...LID_ON }, { duration, onLand, landing: false }).then(() => updateShadows());
  }

  /* ---------------- tip */
  function tip(p) {
    state.tipDeg = TIP_MAX * clamp(p);
    tilt.style.transform = tiltCss(state.tipDeg, U);
  }
  function rockBack({ onThud = null } = {}) {
    const a0 = state.tipDeg;
    state.tipDeg = 0;
    if (reduced || a0 < 0.05) { tilt.style.transform = tiltCss(0, U); return Promise.resolve(); }
    // it falls back onto its base (thud), and bounces twice, smaller each time
    const kf = [
      { offset: 0, transform: tiltCss(a0, U), easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { offset: 0.26, transform: tiltCss(0, U), easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { offset: 0.44, transform: tiltCss(a0 * 0.22, U), easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { offset: 0.62, transform: tiltCss(0, U), easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)' },
      { offset: 0.76, transform: tiltCss(a0 * 0.06, U), easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { offset: 0.88, transform: tiltCss(0, U) },
      { offset: 1, transform: tiltCss(0, U) },
    ];
    later(480 * 0.26, () => { if (onThud) onThud(); });
    return play(tilt, kf, { duration: 480 });
  }

  /* ---------------- the camera */
  const persp = Math.round(U * 7.5);
  function boxPoints(kind) {
    const pts = [];
    const cube = (x0, x1, y0, y1, z0, z1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push([x, y, z]); };
    if (kind === 'closed') {
      cube(-LH, LH, -LH, LH, 0, LID_Z + SK);
      pts.push(TAB_REST);
    } else if (kind === 'open') {
      cube(-0.5, 0.5, -0.5, 0.5, 0, 0.5);
      for (const [x, y] of [[-0.5, 1.5], [0.5, 1.5], [-0.5, -1.5], [0.5, -1.5], [1.5, -0.5], [1.5, 0.5], [-1.5, -0.5], [-1.5, 0.5]]) pts.push([x, y, 0]);
      if (pop) pts.push([0, -0.5 - POP_AT, 0.24]);
      if (!state.lidOn) for (const c of lidCorners()) pts.push(c);
    } else if (kind === 'lid') {
      for (const c of lidCorners()) pts.push(c);
    }
    return pts;
  }
  function lidCorners() {
    const s = state.lid;
    const m = new DOMMatrix().translateSelf(s.x, s.y, s.z).rotateAxisAngleSelf(0, 0, 1, s.yaw).rotateAxisAngleSelf(1, 0, 0, s.flip);
    const out = [];
    for (const x of [-LH, LH]) for (const y of [-LH, LH]) for (const z of [-SK, SK]) { const q = m.transformPoint(new DOMPoint(x, y, z, 1)); out.push([q.x, q.y, q.z]); }
    return out;
  }
  /** A camera that fits `fit` into `rect` (stage px). */
  function frame({ tilt: tl = 54, yaw = 28, fit = 'closed', focus = null, rect = null, align = [0.5, 0.5], zoom = 1 } = {}) {
    const W = root.clientWidth || window.innerWidth;
    const H = root.clientHeight || window.innerHeight;
    const r = rect || { left: 0, top: 0, width: W, height: H };
    const pts = Array.isArray(fit) ? fit : boxPoints(fit);
    const c = focus || centroid(pts);
    const v = { x: 0, y: 0, d: persp, tilt: tl, yaw, k: 1, focus: c };
    let b = null;
    for (let i = 0; i < 4; i++) {
      const m = camMatrix(v, U);
      b = bounds(pts.map((p) => project(m, [p[0] * U, p[1] * U, p[2] * U])));
      const s = Math.min(r.width / Math.max(1, b.w), r.height / Math.max(1, b.h)) * zoom;
      v.k = clamp(v.k * s, 0.05, 8);
      if (Math.abs(s - 1) < 0.002) break;
    }
    const m = camMatrix(v, U);
    b = bounds(pts.map((p) => project(m, [p[0] * U, p[1] * U, p[2] * U])));
    v.x = r.left + (r.width - b.w) * align[0] - b.x0;
    v.y = r.top + (r.height - b.h) * align[1] - b.y0;
    return v;
  }
  /**
   * The title-card shot: looking down onto the lid lying lining-up, square in the frame (the camera turns
   * against the lid's yaw), leaning a little toward the box so a corner of it stays in the frame. Scene 1
   * ends on it; scene 2 starts from it.
   */
  function lidShot() {
    const W = root.clientWidth || window.innerWidth;
    const H = root.clientHeight || window.innerHeight;
    const s = state.lid;
    let rect;
    let zoom;
    if (W / H >= 1.25 && H < 560) { rect = { left: W * 0.22, top: 52, width: W * 0.56, height: H - 52 - 48 }; zoom = 0.96; }   // landscape phone
    else if (W >= 768 && W / H >= 0.9) { rect = { left: W * 0.2, top: 78, width: W * 0.6, height: H - 78 - 112 }; zoom = 0.72; }
    else { rect = { left: 18, top: 92, width: W - 36, height: H - 92 - 112 }; zoom = 0.86; }
    const d = Math.hypot(s.x, s.y) || 1;
    return frame({ tilt: 20, yaw: -s.yaw, fit: 'lid', rect, zoom, focus: [s.x - (s.x / d) * 0.1, s.y - (s.y / d) * 0.1, 0.1] });
  }
  function centroid(pts) {
    const c = [0, 0, 0];
    for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    return c.map((x) => x / Math.max(1, pts.length));
  }
  function bounds(list) {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const p of list) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  let camAnim = null;
  function setView(v, { duration = 0, easing = 'cubic-bezier(0.45, 0, 0.2, 1)' } = {}) {
    const from = state.view;
    state.view = { ...v, focus: [...v.focus] };
    for (const li of [1, 2]) for (const wall of walls[li]) shadeWall(wall);   // two-sided planes: the side we see
    if (!from || !duration || reduced) {
      if (camAnim) { camAnim.cancel(); camAnim = null; }
      cam.style.transform = camCss(v, U);
      placeTail();
      return Promise.resolve();
    }
    const a = cam.animate([{ transform: camCss(from, U) }, { transform: camCss(v, U) }], { duration, easing, fill: 'forwards' });
    camAnim = a;
    anims.add(a);
    camFrom = from;
    const done = a.finished.then(() => {
      if (camAnim === a) cam.style.transform = camCss(state.view, U);
      a.cancel();
    }).catch(() => {}).finally(() => { anims.delete(a); if (camAnim === a) camAnim = null; placeTail(); });
    // when the move really starts (its start time is set at the next commit: late on a busy page), so DOM
    // laid over the box can be timed to the camera rather than to the clock
    done.started = a.ready.then(() => true, () => true);
    return done;
  }
  let camFrom = null;
  /** The camera as it is right now (mid-move too: the move's eased progress, its parameters interpolated). */
  function liveView() {
    const v = state.view;
    if (!camAnim || !camFrom) return v;
    let p = 1;
    try { const t = camAnim.effect.getComputedTiming(); p = t.progress == null ? 1 : t.progress; } catch { /* ended */ }
    const f = camFrom;
    return { x: lerp(f.x, v.x, p), y: lerp(f.y, v.y, p), d: v.d, tilt: lerp(f.tilt, v.tilt, p), yaw: lerp(f.yaw, v.yaw, p), k: lerp(f.k, v.k, p), focus: [0, 1, 2].map((i) => lerp(f.focus[i], v.focus[i], p)) };
  }

  /* ---------------- projection for the DOM over the box */
  function chain(kind, view = null) {
    const v = view || liveView();
    if (!v) return null;
    let m = camMatrix(v, U);
    if (kind === 'body' || kind === 'lid') m = m.multiply(tiltMatrix(state.tipDeg, U));
    if (kind === 'lid') m = m.multiply(lidMatrix({ ...state.lid, z: state.lid.z + (state.lidOn ? state.lift : 0) }, U));
    return m;
  }
  const P = (m, p) => project(m, [p[0] * U, p[1] * U, p[2] * U]);
  function projectPoint(p, kind = 'world') {
    const m = chain(kind);
    return m ? P(m, p) : { x: 0, y: 0 };
  }
  function quad(m, pts) {
    const q = pts.map((p) => P(m, p));
    const b = bounds(q);
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, w: b.w, h: b.h, left: b.x0, top: b.y0, corners: q };
  }
  /** The lid's top (on the box) or lining (lying lining-up) as an on-screen quad: now, or in `view`. */
  function lidRect(view = null) {
    const m = chain('lid', view);
    if (!m) return null;
    const z = state.lidOn ? SK : SK - B;   // the top (on the box) or the lining (lying lining-up)
    return quad(m, [[-LH, -LH, z], [LH, -LH, z], [LH, LH, z], [-LH, LH, z]]);
  }
  function anchors() {
    const r = root.getBoundingClientRect();
    const off = (q) => (q ? { ...q, x: q.x + r.left, y: q.y + r.top, left: (q.left || q.x) + r.left, top: (q.top || q.y) + r.top, corners: q.corners && q.corners.map((c) => ({ x: c.x + r.left, y: c.y + r.top })) } : null);
    const ml = chain('lid');
    const lbl = ml ? quad(ml, labelCorners()) : null;
    const knot = ml ? P(ml, [KNOT[0], KNOT[1], SK]) : null;
    return { label: off(lbl), knot: off(knot), tab: tab.getBoundingClientRect(), lid: off(lidRect()), lining: off(lidRect()) };
  }
  function labelCorners() {
    const w = labelW;
    const d = (LABEL.d * w) / LABEL.w;
    const a = (LABEL.rot * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, y]) => [LABEL.x + x * c - y * s, LABEL.y + x * s + y * c, SK]);
  }

  /* ---------------- the string: tail and tab (screen space), bow, the loops on the faces */
  const TAIL = {
    knot: [KNOT[0], KNOT[1], SK + 0.004],
    edge: [0.4, LH + 0.004, SK + 0.004],       // over the lid's front edge
    skirt: [0.42, LH + 0.006, -SK],             // down the front of the skirt
  };
  const WALL_FOOT = [0.45, 0.5 + 0.006, 0.03];  // down the front wall to the table
  let tailPts = null;
  function tailPoints() {
    const ml = chain('lid');
    const mb = chain('body');
    const mw = chain('world');
    if (!ml || !mb || !mw) return null;
    const rest = P(mw, TAB_REST);
    return { knot: P(ml, TAIL.knot), edge: P(ml, TAIL.edge), skirt: P(ml, TAIL.skirt), foot: P(mb, WALL_FOOT), rest };
  }
  const TAB_HOLE = 0.055;   // the punched hole the string ties through: from the tab's centre toward the box (units)
  function placeTail() {
    if (!state.tie && !whipping) { tailBase.setAttribute('d', ''); tailPly.setAttribute('d', ''); return; }
    const pts = tailPoints();
    if (!pts) return;
    tailPts = pts;
    const t = clamp(state.tieT);
    const tabAt = { x: pts.rest.x + state.tab.dx, y: pts.rest.y + state.tab.dy };
    // slack: over the edge, down the skirt and the wall, onto the table; taut: straight from the edge
    const toward = (a, b, f) => ({ x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f) });
    const line1 = toward(pts.edge, tabAt, 0.34);
    const line2 = toward(pts.edge, tabAt, 0.68);
    const s1 = toward(pts.skirt, line1, t);
    const s2 = toward(pts.foot, line2, t);
    const ang = Math.atan2(tabAt.y - s2.y, tabAt.x - s2.x);
    const end = { x: tabAt.x - Math.cos(ang) * U * TAB_HOLE, y: tabAt.y - Math.sin(ang) * U * TAB_HOLE };
    const d = `M${n1(pts.knot)}L${n1(pts.edge)}L${n1(s1)}Q${n1(s2)} ${n1(end)}`;
    tailBase.setAttribute('d', d);
    tailPly.setAttribute('d', d);
    // the tab lies along the string's last stretch
    const deg = (ang * DEG) - 90;
    tab.style.transform = `translate3d(${fx(tabAt.x)}px, ${fx(tabAt.y)}px, 0px) rotate(${fx(deg)}deg)`;
  }
  const n1 = (p) => `${fx(p.x)} ${fx(p.y)}`;
  function setTie(t, { dx = 0, dy = 0 } = {}) {
    state.tieT = clamp(t);
    state.tab.dx = dx;
    state.tab.dy = dy;
    const k = 1 - 0.45 * state.tieT;
    bow.style.transform = `translate3d(${px(-BOW_W / 2)}, ${px(-BOW_H / 2)}, 0px) scale(${fx(k)})`;
    placeTail();
  }
  function setTied(on) {
    state.tie = !!on;
    root.classList.toggle('is-untied', !state.tie);
    tab.hidden = !state.tie;
    placeTail();
  }

  let whipping = false;
  /** The knot slips: the bow draws into the knot, the loops let go, and the string whips off out of frame. */
  function untie({ fade = false } = {}) {
    if (!state.tie) return Promise.resolve();
    const twines = root.querySelectorAll('.cbx-twine');
    if (fade || reduced) {
      const runs = [play(bow, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }), play(thread, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }), play(tab, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 })];
      for (const tw of twines) runs.push(play(tw, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 }));
      return Promise.all(runs).then(() => { if (!disposed) { setTied(false); thread.style.opacity = ''; tab.style.opacity = ''; } });
    }
    // 1. the bow pulls into the knot, the loops on the faces slacken and drop away
    play(bow, [{ transform: bow.style.transform, opacity: 1 }, { transform: `translate3d(${px(-BOW_W / 2)}, ${px(-BOW_H / 2)}, 0px) scale(0.05)`, opacity: 0 }], { duration: 170, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' });
    for (const tw of twines) play(tw, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, delay: 40, easing: 'ease-in' });
    // 2. the tail whips: pulled taut through the slipping knot, the string zips out of the frame along its
    //    own line, the tab first. One Web Animation each (the compositor runs them; no frame-by-frame work).
    const pts = tailPts || tailPoints();
    if (!pts) { setTied(false); return Promise.resolve(); }
    const W = root.clientWidth || window.innerWidth;
    const H = root.clientHeight || window.innerHeight;
    const tab0 = { x: pts.rest.x + state.tab.dx, y: pts.rest.y + state.tab.dy };
    let dir = { x: tab0.x - pts.knot.x, y: tab0.y - pts.knot.y };
    const len = Math.hypot(dir.x, dir.y) || 1;
    dir = { x: dir.x / len, y: dir.y / len };
    // far enough that its knot end leaves the frame too
    const reach = len + Math.hypot(W, H) * 1.15;
    const line = `M${n1(pts.knot)}L${n1(tab0)}`;
    tailBase.setAttribute('d', line);
    tailPly.setAttribute('d', line);
    const ang = Math.atan2(dir.y, dir.x) * DEG - 90;
    const tabAt = (k, spin) => `translate3d(${fx(tab0.x + dir.x * reach * k)}px, ${fx(tab0.y + dir.y * reach * k)}px, 0px) rotate(${fx(ang + spin)}deg)`;
    const yank = 'cubic-bezier(0.25, 0.6, 0.3, 1)';   // fastest at once, as the knot lets go
    const T = 460;
    whipping = true;
    const runs = [
      play(thread, [{ transform: 'translate3d(0px, 0px, 0px)' }, { transform: `translate3d(${fx(dir.x * reach)}px, ${fx(dir.y * reach)}px, 0px)` }], { duration: T, easing: yank }),
      play(tab, [{ transform: tabAt(0, 0) }, { transform: tabAt(1, 160) }], { duration: T, easing: yank }),
    ];
    return Promise.all(runs).then(() => {
      whipping = false;
      if (disposed) return;
      thread.style.transform = '';
      setTied(false);
    });
  }
  /* ---------------- the label and the tag (2D painters) */
  let labelW = LABEL.w;
  const urls = [];
  const seed = seedOf(gift, 'box-label');
  // the label is printed on the page's rag, the tag cut from its kraft (core/paper.js tiles): flat until they are in
  let ragPaper = null;
  let kraftPaper = null;
  pageTile('--paper-rag').then((img) => { if (img && !disposed) { ragPaper = img; if (wordsOn) paintWords().catch(() => {}); } });
  pageTile('--paper-kraft').then((img) => { if (img && !disposed) { kraftPaper = img; if (wordsOn) paintWords().catch(() => {}); } });
  /**
   * The label and the tag, painted once per page for these words and kept (wordArt): scene 2 and the finale
   * copy scene 1's. Only once the lid's top can be seen: a box that starts with its lid off paints them
   * when the lid goes back on.
   */
  let wordsOn = false;
  let wordsFirst = Promise.resolve();
  const wantWords = () => {
    if (!wordsOn) { wordsOn = true; wordsFirst = paintWords().catch((err) => console.warn('[classic-box] label', err)); }
    return wordsFirst;
  };
  async function paintWords() {
    const l = lang0;
    const name = String(gift.recipient || '').trim();
    const pet = petName(gift);
    const opts = {
      name,
      forLine: tIn(l, 'box.for'),
      forPos: l === 'hi' ? 'after' : 'before',
      stamp: gift.age ? tIn(l, 'box.turning', { n: gift.age }) : '',
      aka: pet ? tIn(l, 'box.aka', { pet }) : '',
      nameStyle: addOn(gift, 'gold-foil-name') ? 'foil-flat' : 'ink',
      seed,
      paper: ragPaper,
    };
    const from = String(gift.sender || '').trim().split(/\s+/)[0] || '';
    const tagText = from ? tIn(l, 'box.from', { name: from }) : '';
    const key = [name, l, opts.stamp, opts.aka, opts.nameStyle, seed, !!ragPaper, !!kraftPaper, tagText].join('\u0001');
    let art = wordArt.get(key);
    if (!art || (art.missing && fontsReadyFor(art.missing))) {
      await labelFonts(opts);
      if (tagText) await ensureFont(`400 60px ${FONTS.hand}`, tagText);
      if (disposed || l !== lang0) return;
      art = paintWordArt(opts, tagText, kraftPaper);
      wordArt.set(key, art);
      while (wordArt.size > 4) wordArt.delete(wordArt.keys().next().value);
    }
    if (labelCanvas.width !== art.label.width) labelCanvas.width = art.label.width;
    labelCanvas.height = art.label.height;
    labelCanvas.getContext('2d').drawImage(art.label, 0, 0);
    labelW = (LABEL.w * art.label.width) / 640;
    placeOnLid(labelCanvas, LABEL, labelW);
    if (art.tag) {
      tagCanvas.hidden = false;
      const tc = tagCanvas.getContext('2d');
      tc.clearRect(0, 0, tagCanvas.width, tagCanvas.height);
      tc.drawImage(art.tag, 0, 0);
    } else tagCanvas.hidden = true;
    labelMissing = art.missing;
  }
  let labelMissing = null;   // the [font, text] pairs the last paint had to do without

  /* ---------------- the start state */
  for (let i = 0; i < 3; i++) setOpen(i, open[i] || 0);
  setLid(lid === 'on' ? 'on' : 'off', { to: typeof lid === 'object' && lid ? lid : LID_SPOT });
  setTied(!!tie && lid === 'on');
  tip(0);
  setTie(0);

  const ready = Promise.race([
    Promise.all([ensureCss(), tiles(), wordsFirst, paintPop()]),
    new Promise((r) => later(900, r)),
  ]).then(() => true);
  // a label painted before its fonts arrived is painted again once they are in (and only then)
  const onFonts = () => { if (!disposed && wordsOn && labelMissing && fontsReadyFor(labelMissing)) paintWords().catch(() => {}); };
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', onFonts);

  function finish() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const a of [...anims]) { try { a.finish(); } catch { /* idle */ } }
    if (whipping) { whipping = false; thread.style.transform = ''; setTied(false); }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    for (const a of [...anims]) { try { a.cancel(); } catch { /* gone */ } }
    anims.clear();
    if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener('loadingdone', onFonts);
    for (const u of urls) { try { URL.revokeObjectURL(u); } catch { /* data: url */ } }
    root.remove();
  }

  const api = {
    el: root,
    lid: lidG,
    label: labelCanvas,
    thread,
    tab,
    ready,
    unit: U,
    get state() { return { tie: state.tie, tieT: state.tieT, tip: state.tipDeg, lidOn: state.lidOn, lid: { ...state.lid }, open: [...state.open], view: state.view && { ...state.view } }; },
    setTie,
    untie,
    setTied,
    lidLift,
    lidOff,
    lidOn,
    setLid,
    openLayer,
    closeLayer,
    setOpen,
    latticeSweep,
    tip,
    rockBack,
    frame,
    lidShot,
    setView,
    finish,
    anchors,
    project: projectPoint,
    lidRect,
    setLang(l) { lang0 = l === 'hi' ? 'hi' : 'en'; if (wordsOn) paintWords().catch(() => {}); },
    /** The name card's paper sound comes at 70 % of its panel's fall: give the box what to play. */
    onPaper(fn) { onPaperAt = fn; },
    layout() { placeTail(); },
    dispose,
  };
  try { if (location.pathname.startsWith('/dev/')) window.__paperBox = api; } catch { /* no location */ }   // dev harness inspection
  return api;
}

/* ------------------------------------------------------------------ the label and the tag, painted */
const wordArt = new Map();   // words -> { label, tag, missing }: one paint per page, any number of boxes

/** Paint the lid label (box/label.js paintLabel) and the 'from' tag (paintTag) into fresh canvases. */
function paintWordArt(opts, tagText, kraftPaper) {
  const H = 366;
  let W = 640;
  const probe = makeCanvas(4, 4).ctx;
  // a long name gets a longer label (as a printer would cut it), never a clipped one
  const lay = labelLayout(probe, W, H, opts);
  if (lay.name) {
    probe.font = lay.name.font;
    const need = Math.max(...lay.name.lines.map((line) => probe.measureText(line).width));
    if (need > W * 0.8) W = Math.min(Math.round(640 * (MAX_LABEL_W / LABEL.w)), Math.ceil(need / 0.78) + 4);
  }
  const label = makeCanvas(W, H);
  const mask = deckleMask({ width: W, height: H, edge: 0.03, rand: makeRandom(opts.seed * 43 + 5) });
  paintLabel(label.ctx, W, H, { ...opts, mask });
  const small = `${opts.forLine} ${opts.stamp} ${opts.aka}`.trim();
  const faces = [[`800 120px ${FONTS.display}`, opts.name || 'A']];
  if (small) faces.push([`600 40px ${FONTS.ui}`, small], [`700 40px ${FONTS.ui}`, small]);
  let tag = null;
  if (tagText) {
    tag = makeCanvas(256, 128);
    paintTag(tag.ctx, 256, 128, { text: tagText, paper: kraftPaper });
    faces.push([`400 60px ${FONTS.hand}`, tagText]);
  }
  return { label: label.canvas, tag: tag && tag.canvas, missing: fontsReadyFor(faces) ? null : faces };
}

/** True when every [font, text] pair can be drawn in its own face now (none still loading). */
function fontsReadyFor(faces) {
  const set = typeof document !== 'undefined' ? document.fonts : null;
  if (!set || typeof set.check !== 'function') return true;
  try { return faces.every(([font, text]) => set.check(font, text)); } catch { return true; }
}

/* ------------------------------------------------------------------ the bow (trusted markup) */
function bowSvg() {
  // two loops and two short ends, drawn in the string's two plies, lying flat round the knot (centre 50,50)
  const loops = 'M50 50C40 37 18 28 12 36C6 44 24 54 50 50ZM50 50C60 37 82 28 88 36C94 44 76 54 50 50Z';
  const ends = 'M50 50C44 60 36 72 30 84M50 50C55 61 60 70 70 79';
  return `<svg viewBox="0 0 100 76" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -12)">
      <path d="${loops}" stroke="${PALETTE.rag}" stroke-width="3.4"/>
      <path d="${loops}" stroke="${PALETTE.sindoor}" stroke-width="3.4" stroke-dasharray="3.2 3.2"/>
      <path d="${ends}" stroke="${PALETTE.rag}" stroke-width="3.4"/>
      <path d="${ends}" stroke="${PALETTE.sindoor}" stroke-width="3.4" stroke-dasharray="3.2 3.2"/>
      <circle cx="50" cy="50" r="4.6" fill="${PALETTE.sindoor}"/>
      <path d="M46.6 47.4l6.8 5.2" stroke="${PALETTE.rag}" stroke-width="1.6"/>
    </g>
  </svg>`;
}

/* ------------------------------------------------------------------ small geometry */
function convexHull(points) {
  const pts = points.map((p) => [p[0], p[1]]).sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}
