/**
 * Scene "cake" (classic film: no WebGL). The same story as the 3D scene 3 (spec §4.5), told in 2.5D
 * paper: the box lies open on the sheesham table and a round paper cake of eight slice-boxes stands on
 * its floor, inside the low rag walls. Haldi number candles (or rag-and-sindoor spiral ones) wait on
 * top; a sal-leaf pattal waits in the front corner.
 *
 *   1. Tap a candle (or the cake, or Space) to light the next one: a spark at the wick (light), the
 *      flame grows from a dot. Flames are two nested flat teardrops: no blur, no glow.
 *   2. 300 ms after the last one the lamp clicks off (ratchet, the fan spins down): the room goes near
 *      dark except a warm pool of candle light, painted once on a canvas. The song starts.
 *   3. Hold anywhere (.ck-hit, or hold Space) to blow: the flames lean away and gutter; at 100 % they go
 *      out front to back, 80 ms apart, each with a curl of smoke drawn in strokes. 700 ms of dark, then
 *      the lamp clicks back on. trick-candle: one sputters back 900 ms later ("Ha! Once more."), the
 *      lights stay off, and they hold again (data-trick="relit" on the scene meanwhile).
 *   4. Tap the cake: the front slice slides out along its bisector onto the pattal (slice, paper), and
 *      the plate lifts toward the viewer. "The first slice is yours" and "Happy Birthday, {name}!"
 *      wipe in left to right. Tap anywhere: the plate settles back and the film moves on.
 *
 * Reduced motion: the flames only flicker in opacity; the switch is instant; blowing fades each flame
 * over 300 ms without a lean; the slice is veiled onto the plate, which does not lift.
 *
 * Paid extras (spec §5.1 "Classic"):
 *   cake-name     the piped line (classic-extras pipedParts, in the GIFT's language) is painted on the
 *                 paper cake's top in Kalam 700, foreshortened like the top it lies on; the first slice
 *                 is cut through it and carries its part of the line onto the plate.
 *   trick-candle  a sindoor-striped number candle (or the haldi-striped spiral one) relights itself.
 *
 * ------------------------------------------------------------------------------------------------
 * THE PAPER BOX KIT (exported: balloons.js and fireworks.js import it from here, so scenes 3, 4 and 8
 * show the same box on the same table under the same kind of light):
 *   createRoom(host, ctx, { time, shot })   a table canvas and a perspective view inside `host`.
 *     shot(W, H) -> { tilt, yaw, dist, target, points, safe, zoom, kMax }: the camera, refitted on
 *       resize (the subject's points are fitted into the safe rect the DOM text leaves free).
 *     room.plane({ w, h, z, pose | hinge, angle, el })   a paper plane: CSS 3D, one matrix3d from the
 *       same camera; hinge planes turn about their bottom edge (angle -90 standing, 0 lying open).
 *     room.sprite(el, z)        a flat screen-space layer (canvases painted from the camera)
 *     room.cam                  { k, proj(x, y, z) -> { x, y, s }, unproject(), floorAt(), patch(), toCam }
 *     room.onLayout(fn)         repaint and reposition after a resize
 *   openBox(room, { walls, L, order, popup })   dabu-and-jaali arms, the rag floor with the standing
 *     walls' shadows, four hinged low rag walls, and (popup: their first name) the die-cut sindoor name
 *     scene 2 stood up on the north arm -> { walls[side], set(side, open), drop(side, opts), popup }
 *   paintCakeArt(cam, opts) / paintCandles(cam, opts)   the paper cake, the first slice, the pattal
 *     and the candles, painted on canvases from the camera
 * World units: 1 = 10 cm. X east, Y south (toward the viewer), Z up. The box floor is 1 x 1 at the
 * origin. Faces are shaded flat by their angle to the scene's one key light; cut card edges are #D9BC93.
 * Paper tiles and painters are made once per page and seeded (the same box for every viewer).
 */
import { h, animate, holdGesture, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/cake.js';
import { addOn, pipedParts } from '../classic-extras.js';
import { haptic } from '../../core/haptics.js';
import { makeCanvas, paperCanvas, woodCanvas } from '../../three/canvas-tex.js';
import { makeRandom } from '../../three/random.js';
import { ensureFont } from '../../three/text.js';
import { EASE } from '../../three/motion.js';
import { popupLayout, paintPopupMask } from '../../box/parts/popup.js';

register(strings);

/* ================================================================== the paper box kit */

const DEG = Math.PI / 180;

/** Palette (spec §2.1). */
export const PB = Object.freeze({
  kraft: '#B4875B', cut: '#D9BC93', rag: '#F2E8D5', ragLight: '#FBF6EC', ink: '#221A16', ink700: '#4A3F38',
  sindoor: '#B8361F', haldi: '#E0A526', neel: '#26305C', pattal: '#6F7A3B', sheesham: '#4A2C1D',
  light: '#FFE2A6',
  rooms: Object.freeze({ lamp: '#1E130C', dark: '#0B0705', night: '#0E111D' }),
});

/** The open box (world units): the floor is 1 x 1, the low inner rag walls 0.25 tall, the arms 1 long. */
export const BOX = Object.freeze({ wall: 0.25, jaali: 0.9, inset: 0.05 });

/** Canvas font stacks (box/label.js FONTS: every stack has a Devanagari face). */
export const FONTS = Object.freeze({
  display: '"Eczar", "Tiro Devanagari Hindi", Georgia, serif',
  letter: '"Tiro Devanagari Hindi", "Eczar", Georgia, serif',
  hand: '"Kalam", "Tiro Devanagari Hindi", cursive',
});

/** Spec §2.5 easings for CSS: sampled into linear() where the browser has it, else a close bezier. */
const LINEAR_OK = (() => { try { return CSS.supports('transition-timing-function', 'linear(0, 1)'); } catch { return false; } })();
function cssEase(fn, fallback, n = 28) {
  if (!LINEAR_OK) return fallback;
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(+fn(i / n).toFixed(4));
  return `linear(${pts.join(', ')})`;
}
export const EZ = Object.freeze({
  hinge: cssEase(EASE.hinge, 'cubic-bezier(0.6, 0, 0.3, 1)'),
  settle: cssEase(EASE.settle, 'cubic-bezier(0.25, 1.2, 0.45, 1)'),
  lift: cssEase(EASE.lift, 'cubic-bezier(0.2, 0.6, 0.35, 1)'),
  fall: 'cubic-bezier(0.55, 0, 0.9, 0.5)',   // gravity: speeding up into the landing
  rise: 'cubic-bezier(0.2, 0.55, 0.45, 1)',  // a bounce coming back up, losing speed
  enter: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
});

/* 4 x 4 matrices, column-major (the order CSS matrix3d() takes). */
export const M4 = {
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  chain: (...ms) => ms.reduce((a, b) => M4.mul(a, b)),
  t: (x, y, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  rx(r) { const c = Math.cos(r); const s = Math.sin(r); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  ry(r) { const c = Math.cos(r); const s = Math.sin(r); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  rz(r) { const c = Math.cos(r); const s = Math.sin(r); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  ap: (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]],
  css: (m) => `matrix3d(${m.map((v) => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(6))).join(',')})`,
};

/** A camera: tilt (deg away from looking straight down), yaw (deg about the vertical), dist (units). */
function makeCam({ k, tilt, yaw, dist, target, ox, oy }) {
  const B = M4.chain(M4.t(ox, oy, 0), M4.rx(tilt * DEG), M4.rz(yaw * DEG), M4.t(-target[0] * k, -target[1] * k, -(target[2] || 0) * k));
  const P = dist * k;
  const proj = (x, y, z = 0) => {
    const [px, py, pz] = M4.ap(B, x * k, y * k, z * k);
    const s = P / Math.max(1e-3, P - pz);
    return { x: ox + (px - ox) * s, y: oy + (py - oy) * s, s };
  };
  const st = Math.sin(tilt * DEG);
  const toCam = [Math.sin(yaw * DEG) * st, Math.cos(yaw * DEG) * st, Math.cos(tilt * DEG)];
  /** Screen right and toward-the-viewer, as directions on the floor. */
  const ux = [Math.cos(yaw * DEG), -Math.sin(yaw * DEG)];
  const uy = [Math.sin(yaw * DEG), Math.cos(yaw * DEG)];
  /** A screen point -> (lx, ly) px on the plane whose camera matrix (B · pose) is m; null if behind. */
  function unproject(sx, sy, m = B) {
    const u = sx - ox;
    const v = sy - oy;
    const a11 = P * m[0] + u * m[2];
    const a12 = P * m[4] + u * m[6];
    const a21 = P * m[1] + v * m[2];
    const a22 = P * m[5] + v * m[6];
    const b1 = P * (u + ox) - P * m[12] - u * m[14];
    const b2 = P * (v + oy) - P * m[13] - v * m[14];
    const det = a11 * a22 - a12 * a21;
    if (Math.abs(det) < 1e-9) return null;
    const lx = (b1 * a22 - a12 * b2) / det;
    const ly = (a11 * b2 - b1 * a21) / det;
    if (m[2] * lx + m[6] * ly + m[14] > P * 0.97) return null;
    return [lx, ly];
  }
  const floorAt = (sx, sy) => { const p = unproject(sx, sy); return p ? [p[0] / k, p[1] / k] : null; };
  /** Screen-space affine [a, b, c, d, e, f] of a small patch of a level plane at height z round (x, y):
      per world unit along the screen's right (a, b) and toward the viewer (c, d). */
  function patch(x, y, z, d = 0.05, ax = ux, ay = uy) {
    const o = proj(x, y, z);
    const a = proj(x + ax[0] * d, y + ax[1] * d, z);
    const b = proj(x + ay[0] * d, y + ay[1] * d, z);
    return [(a.x - o.x) / d, (a.y - o.y) / d, (b.x - o.x) / d, (b.y - o.y) / d, o.x, o.y];
  }
  return { k, tilt, yaw, dist, P, ox, oy, B, proj, toCam, ux, uy, unproject, floorAt, patch };
}

/** Fit the shot's points into its safe rect. */
function fitCam(shot) {
  const { tilt, yaw, dist = 3, target, points, safe, zoom = 1, kMax = Infinity, align = 'center' } = shot;
  const c1 = makeCam({ k: 1, tilt, yaw, dist, target, ox: 0, oy: 0 });
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const p of points) {
    const q = c1.proj(p[0], p[1], p[2] || 0);
    x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y);
  }
  const sw = Math.max(40, safe.right - safe.left);
  const sh = Math.max(40, safe.bottom - safe.top);
  const k = Math.min(kMax, Math.min(sw / Math.max(1e-6, x1 - x0), sh / Math.max(1e-6, y1 - y0)) * zoom);
  const ox = (safe.left + safe.right) / 2 - (k * (x0 + x1)) / 2;
  // 'top': the subject hangs from the top of its rect (when its width decides the scale, the room
  // under it is left free, e.g. for the slips on a phone)
  const oy = align === 'top' ? safe.top - k * y0 : (safe.top + safe.bottom) / 2 - (k * (y0 + y1)) / 2;
  return makeCam({ k, tilt, yaw, dist, target, ox, oy });
}

export const norm3 = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
export const facing = (n, cam) => n[0] * cam.toCam[0] + n[1] * cam.toCam[1] + n[2] * cam.toCam[2] > 0.015;
/** Flat shading: a face's multiply by its angle to the key light (1 = facing up, under the light). */
export function shadeOf(n, L) {
  const d = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
  return Math.max(0.5, Math.min(1.04, 0.56 + (0.44 * d) / Math.max(0.2, L[2])));
}
/** '#rrggbb' x k (k < 1 darker, k > 1 toward white). */
export function tone(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => Math.round(k <= 1 ? x * k : x + (255 - x) * (k - 1)));
  return `rgb(${c.map((x) => Math.max(0, Math.min(255, x))).join(',')})`;
}
export const rgba = (hex, a) => { const v = parseInt(hex.slice(1), 16); return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`; };

/** Textures made once per page (seeded, so every visit and every viewer gets the same paper). */
const TILES = new Map();
export const tile = (key, make) => { if (!TILES.has(key)) TILES.set(key, make()); return TILES.get(key); };
export const ragTile = () => tile('rag', () => paperCanvas({ size: 256, base: PB.rag, mottle: 0.035, grain: 0.025, fibres: 64, fibreLight: 0.07, fibreDark: 0.05, specks: 8, rand: makeRandom(0x7261) }));
export const cardTile = (hex) => tile(`card${hex}`, () => paperCanvas({ size: 128, base: hex, mottle: 0.05, grain: 0.03, fibres: 34, fibreLight: 0.08, fibreDark: 0.07, specks: 3, rand: makeRandom(parseInt(hex.slice(1), 16)) }));
const woodTile = () => tile('wood', () => woodCanvas({ size: 256, rand: makeRandom(0x5e5a) }));

/** Draw at (x, y) and at the copies that wrap across a size-px tile's edges. */
function wrapDraw(size, x, y, r, fn) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      if (x + dx + r < 0 || y + dy + r < 0 || x + dx - r > size || y + dy - r > size) continue;
      fn(x + dx, y + dy);
    }
  }
}

/** Dabu (spec §2.3): neel, block-printed four-petal buti in uneven pale ink, misregistered, crackled. */
function dabuTile() {
  return tile('dabu', () => {
    const S = 128;
    const rand = makeRandom(0xdab0);
    const canvas = paperCanvas({ size: S, base: PB.neel, mottle: 0.08, grain: 0.04, fibres: 40, fibreLight: 0.05, fibreDark: 0.06, specks: 0, rand });
    const ctx = canvas.getContext('2d');
    const step = 32;
    for (let row = 0; row < S / (step / 2); row++) {
      for (let gx = (row % 2) * (step / 2); gx < S; gx += step) {
        const x = gx + rand.range(-1.2, 1.2);
        const y = row * (step / 2) + rand.range(-1.2, 1.2);
        const ink = rand.range(0.62, 0.95);
        wrapDraw(S, x, y, 8, (px, py) => {
          ctx.fillStyle = `rgba(232,226,206,${ink.toFixed(2)})`;
          for (let p = 0; p < 4; p++) {
            const a = Math.PI / 4 + (p * Math.PI) / 2;
            ctx.beginPath();
            ctx.ellipse(px + Math.cos(a) * 3, py + Math.sin(a) * 3, 2.7, 1.35, a, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(px, py, 1.1, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
    // mud-resist crackle: thin pale veins
    ctx.strokeStyle = 'rgba(232,226,206,0.22)';
    ctx.lineWidth = 0.6;
    for (let i = 0; i < 26; i++) {
      let x = rand.next() * S;
      let y = rand.next() * S;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) { x += rand.range(-9, 9); y += rand.range(-9, 9); ctx.lineTo(x, y); }
      ctx.stroke();
    }
    return canvas;
  });
}

/** An 8-point star (khatam): two squares, 16 corners. */
function starPath(ctx, x, y, R, rot = 0) {
  const r = R * 0.765;
  ctx.moveTo(x + Math.cos(rot) * R, y + Math.sin(rot) * R);
  for (let i = 1; i < 16; i++) {
    const a = rot + (i * Math.PI) / 8;
    const rr = i % 2 ? r : R;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/**
 * One arm of the open cross, 1 x 1 unit at 512 px, its hinge along the bottom edge: the outer wall's
 * dabu lining (kraft cut edge on the three free sides) with the jaali wall lying on it, rag card with a
 * lattice of 8-point stars cut out, its shadow falling into the cuts.
 */
function armCanvas() {
  return tile('arm', () => {
    const S = 512;
    const { canvas, ctx } = makeCanvas(S);
    ctx.fillStyle = ctx.createPattern(dabuTile(), 'repeat');
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = PB.cut;
    ctx.fillRect(0, 0, S, 3);
    ctx.fillRect(0, 0, 3, S);
    ctx.fillRect(S - 3, 0, 3, S);
    const jx = Math.round(BOX.inset * S);
    const jw = Math.round(BOX.jaali * S);
    const jy = S - jw;
    const jaali = makeCanvas(S);
    const j = jaali.ctx;
    j.fillStyle = j.createPattern(ragTile(), 'repeat');
    j.fillRect(jx, jy, jw, jw);
    const border = jw * 0.13;
    const n = 4;
    const cell = (jw - 2 * border) / n;
    j.beginPath();
    for (let cy = 0; cy < n; cy++) for (let cx = 0; cx < n; cx++) starPath(j, jx + border + (cx + 0.5) * cell, jy + border + (cy + 0.5) * cell, cell * 0.4, Math.PI / 8);
    j.strokeStyle = PB.cut;
    j.lineWidth = 2.4;
    j.stroke();
    j.globalCompositeOperation = 'destination-out';
    j.fill();
    j.globalCompositeOperation = 'source-over';
    j.strokeStyle = PB.cut;
    j.lineWidth = 2;
    j.strokeRect(jx + 1, jy + 1, jw - 2, jw - 2);
    // the jaali's shadow on the dabu (it lies 2 mm above it), then the card itself
    const sh = makeCanvas(S);
    sh.ctx.drawImage(jaali.canvas, 0, 0);
    sh.ctx.globalCompositeOperation = 'source-in';
    sh.ctx.fillStyle = 'rgba(8,10,22,0.55)';
    sh.ctx.fillRect(0, 0, S, S);
    ctx.drawImage(sh.canvas, 4, -3);
    ctx.drawImage(jaali.canvas, 0, 0);
    return canvas;
  });
}

/** Paint the table: sheesham boards in perspective (row by row through the camera) and the lamp's pool. */
function paintTable(canvas, cam, W, H, time) {
  const dpr = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(W * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const room = PB.rooms[time] || PB.rooms.lamp;
  ctx.fillStyle = room;
  ctx.fillRect(0, 0, W, H);
  const pat = ctx.createPattern(woodTile(), 'repeat');
  const TPU = 256 / 1.35; // texture px per world unit
  const band = 4;
  for (let y = 0; y < H; y += band) {
    const yc = y + band / 2;
    const a = cam.floorAt(0, yc);
    const b = cam.floorAt(W, yc);
    const c = cam.floorAt(0, yc + 1);
    if (!a || !b || !c) continue;
    const A0 = (b[0] - a[0]) / W;
    const A1 = c[0] - a[0];
    const A2 = (b[1] - a[1]) / W;
    const A3 = c[1] - a[1];
    const det = A0 * A3 - A1 * A2;
    if (Math.abs(det) < 1e-12) continue;
    const i00 = A3 / det; const i01 = -A1 / det; const i10 = -A2 / det; const i11 = A0 / det;
    pat.setTransform(new DOMMatrix([i00 / TPU, i10 / TPU, i01 / TPU, i11 / TPU, -(i00 * a[0] + i01 * a[1]), yc - (i10 * a[0] + i11 * a[1])]));
    ctx.fillStyle = pat;
    ctx.fillRect(0, y, W, band);
  }
  // the lamp's pool on the table: brighter round the box, falling off into the room (painted light)
  const o = cam.proj(0, 0, 0);
  const ex = cam.proj(1, 0, 0);
  const ey = cam.proj(0, 1, 0);
  const rx = Math.max(20, Math.hypot(ex.x - o.x, ex.y - o.y));
  const q = Math.max(0.25, Math.min(1.5, Math.hypot(ey.x - o.x, ey.y - o.y) / rx));
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale(1, q);
  const g = ctx.createRadialGradient(0, 0, rx * 1.1, 0, 0, rx * 3.6);
  g.addColorStop(0, rgba(room, 0.1));
  g.addColorStop(0.5, rgba(room, 0.6));
  g.addColorStop(1, rgba(room, 0.94));
  ctx.fillStyle = g;
  ctx.fillRect(-o.x, -o.y / q, W, H / q);
  ctx.restore();
  if (time === 'night') {
    ctx.fillStyle = 'rgba(12,15,24,0.56)';
    ctx.fillRect(0, 0, W, H);
  }
}

/**
 * A table and a perspective view inside `host` (a scene's section), torn down with the scene.
 * shot(W, H) gives the camera; it is refitted when the scene changes size.
 */
export function createRoom(host, ctx, { time = 'lamp', shot }) {
  const root = h('div', { class: 'pb-room', attrs: { 'aria-hidden': 'true' } });
  Object.assign(root.style, { position: 'absolute', inset: '0', overflow: 'hidden', zIndex: '0', backgroundColor: PB.rooms[time] || PB.rooms.lamp, pointerEvents: 'none' });
  let table = h('canvas', { class: 'pb-table' });
  const tableStyle = { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', maxWidth: 'none' };
  Object.assign(table.style, tableStyle);
  const view = h('div', { class: 'pb-view' });
  Object.assign(view.style, { position: 'absolute', inset: '0' });
  root.append(table, view);
  host.prepend(root);
  const planes = [];
  const layoutFns = [];
  const room = { root, view, cam: null, W: 0, H: 0, time };

  function transformOf(p, angle) {
    const k = room.cam.k;
    if (p.hinge) return `${M4.css(M4.mul(room.cam.B, p.hinge(k)))} rotateX(${angle}deg) translateY(${(-p.h * k).toFixed(2)}px)`;
    return M4.css(M4.mul(room.cam.B, p.pose(k)));
  }
  function place(p) {
    const k = room.cam.k;
    p.el.style.width = `${(p.w * k).toFixed(2)}px`;
    p.el.style.height = `${(p.h * k).toFixed(2)}px`;
    p.el.style.transform = transformOf(p, p.angle);
  }

  room.plane = ({ w, h: hh, z = 1, pose = null, hinge = null, angle = -90, cls = '', el = null }) => {
    const node = el || h('div');
    node.classList.add('pb-plane');
    for (const c of String(cls).split(' ').filter(Boolean)) node.classList.add(c);
    Object.assign(node.style, { position: 'absolute', left: '0', top: '0', transformOrigin: '0 0', zIndex: String(z), maxWidth: 'none' });
    const p = { el: node, w, h: hh, pose, hinge, angle, z };
    p.transform = (a = p.angle) => transformOf(p, a);
    p.setZ = (zz) => { p.z = zz; node.style.zIndex = String(zz); };
    p.place = () => { if (room.cam) place(p); };
    p.freeze = () => { if (node.tagName === 'CANVAS') freeze(node, ctx, (img) => { p.el = img; }); };
    planes.push(p);
    view.appendChild(node);
    if (room.cam) place(p);
    return p;
  };
  room.sprite = (el, z) => {
    el.style.position = 'absolute';
    el.style.maxWidth = 'none';
    el.style.zIndex = String(z);
    view.appendChild(el);
    return el;
  };
  room.onLayout = (fn) => { layoutFns.push(fn); if (room.cam) fn(room.cam); };
  room.ctx = ctx;
  /** The CSS transform of a plane whose pose (local px -> world px) is m, for this camera. */
  room.css = (m) => M4.css(M4.mul(room.cam.B, m));

  function layout() {
    const W = root.clientWidth;
    const H = root.clientHeight;
    if (!W || !H) return;
    room.W = W;
    room.H = H;
    room.cam = fitCam(shot(W, H));
    view.style.perspective = `${room.cam.P.toFixed(1)}px`;
    view.style.perspectiveOrigin = `${room.cam.ox.toFixed(1)}px ${room.cam.oy.toFixed(1)}px`;
    for (const p of planes) place(p);
    repaintTable();
    for (const fn of layoutFns) { try { fn(room.cam); } catch (err) { console.error(err); } }
  }
  /** The table, painted for this camera on a fresh canvas that then freezes into an image. */
  function repaintTable() {
    const cv = h('canvas', { class: 'pb-table' });
    Object.assign(cv.style, tableStyle);
    paintTable(cv, room.cam, room.W, room.H, room.time);
    table.replaceWith(cv);
    table = cv;
    freeze(cv, ctx, (img) => { if (table === cv) table = img; });
  }
  room.layout = layout;
  room.setTime = (t) => {
    room.time = t;
    root.style.backgroundColor = PB.rooms[t] || PB.rooms.lamp;
    if (room.cam) repaintTable();
  };
  layout();
  let raf = 0;
  let lastW = room.W;
  let lastH = room.H;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      if (Math.abs(root.clientWidth - lastW) < 1 && Math.abs(root.clientHeight - lastH) < 1) return;
      lastW = root.clientWidth;
      lastH = root.clientHeight;
      layout();
    });
  });
  ro.observe(root);
  ctx.cleanup(() => { ro.disconnect(); cancelAnimationFrame(raf); });
  return room;
}

/** Side -> [hinge start x, y, rotation deg]: the plane runs along +x from the start, front face inward. */
export const SIDES = Object.freeze({ N: [-0.5, -0.5, 0], E: [0.5, -0.5, 90], S: [0.5, 0.5, 180], W: [-0.5, 0.5, -90] });
/** A side's hinge frame (for planes standing on, or lying in front of, that wall). */
export const sideFrame = (side) => { const [x0, y0, rot] = SIDES[side]; return (k) => M4.chain(M4.t(x0 * k, y0 * k), M4.rz(rot * DEG)); };

/** The floor of the box: rag card with the shadows the standing walls throw into it. */
function floorCanvas(walls, L) {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S);
  ctx.fillStyle = ctx.createPattern(ragTile(), 'repeat');
  ctx.fillRect(0, 0, S, S);
  const sx = -L[0] / L[2];
  const sy = -L[1] / L[2];
  const hgt = BOX.wall;
  const toPx = (x, y) => [(x + 0.5) * S, (y + 0.5) * S];
  ctx.fillStyle = 'rgba(40,26,14,0.2)';
  for (const side of ['N', 'E', 'S', 'W']) {
    if (walls[side] !== 'up') continue;
    const [x0, y0, rot] = SIDES[side];
    const a = [x0, y0];
    const b = [x0 + Math.cos(rot * DEG), y0 + Math.sin(rot * DEG)];
    const pts = [a, b, [b[0] + hgt * sx, b[1] + hgt * sy], [a[0] + hgt * sx, a[1] + hgt * sy]];
    ctx.beginPath();
    pts.forEach((p, i) => { const [px, py] = toPx(p[0], p[1]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
}

/**
 * The open box on the table: four arms (the outer walls' dabu lining with the jaali walls on it), the
 * rag floor, four low rag walls on hinges. walls: { N, E, S, W: 'up' | 'open' }. L: the key light.
 * order: back-to-front stacking for this camera, far wall first (e.g. ['N', 'W', 'E', 'S']).
 */
export function openBox(room, { walls, L, order = ['N', 'W', 'E', 'S'], popup = '' }) {
  const arm = armCanvas();
  const box = { walls: {}, L };
  for (const side of ['N', 'E', 'S', 'W']) {
    const cv = h('canvas', { class: 'pb-arm' });
    cv.width = arm.width;
    cv.height = arm.height;
    cv.getContext('2d').drawImage(arm, 0, 0);
    room.plane({ el: cv, w: 1, h: 1, z: 1, hinge: sideFrame(side), angle: 0 }).freeze();
  }
  box.floor = room.plane({ el: floorCanvas(walls, L), w: 1, h: 1, z: 2, cls: 'pb-floor', pose: (k) => M4.t(-0.5 * k, -0.5 * k) });
  box.floor.freeze();

  /** The shade a wall shows at a hinge angle (-90 standing, 0 open): of the face that is toward the camera. */
  function shadeAt(side, angle) {
    const a = angle * DEG;
    const ny = -Math.sin(a);
    const nz = Math.cos(a);
    const rot = SIDES[side][2] * DEG;
    let n = [-Math.sin(rot) * ny, Math.cos(rot) * ny, nz];
    if (room.cam && !facing(n, room.cam)) n = n.map((v) => -v);
    return shadeOf(n, L);
  }
  order.forEach((side, i) => {
    const el = h('div', { class: 'pb-wall' });
    const shadeEl = h('div', { class: 'pb-wall__shade' });
    el.appendChild(shadeEl);
    Object.assign(el.style, {
      backgroundColor: PB.rag, backgroundImage: 'var(--paper-rag, none)', backgroundSize: '256px 256px',
      borderTop: `2px solid ${PB.cut}`, boxSizing: 'border-box',
    });
    Object.assign(shadeEl.style, { position: 'absolute', inset: '0', backgroundColor: 'rgb(26,16,10)' });
    const up = walls[side] === 'up';
    const p = room.plane({ el, w: 1, h: BOX.wall, z: up ? 4 + i : 3, hinge: sideFrame(side), angle: up ? -90 : 0 });
    p.side = side;
    p.order = 4 + i;
    p.shadeEl = shadeEl;
    box.walls[side] = p;
  });
  const paintShade = (side) => { const p = box.walls[side]; p.shadeEl.style.opacity = (1 - Math.min(1, shadeAt(side, p.angle))).toFixed(3); };
  room.onLayout(() => { for (const side of order) paintShade(side); });

  box.set = (side, open) => {
    const p = box.walls[side];
    p.angle = open ? 0 : -90;
    p.setZ(open ? 3 : p.order);
    p.place();
    paintShade(side);
  };
  /** The wall falls open like an inverted pendulum: speeds up, slaps flat, two small bounces. */
  box.drop = (side, { onLand } = {}) => {
    const p = box.walls[side];
    p.setZ(3);
    const seq = [[-90, 0, EZ.fall], [0, 430, EZ.rise], [-10, 540, EZ.fall], [0, 650, EZ.rise], [-3, 720, EZ.fall], [0, 790]];
    const T = 790;
    const frames = seq.map(([a, t, e]) => ({ transform: p.transform(a), offset: t / T, ...(e ? { easing: e } : {}) }));
    const shades = seq.map(([a, t, e]) => ({ opacity: (1 - Math.min(1, shadeAt(side, a))).toFixed(3), offset: t / T, ...(e ? { easing: e } : {}) }));
    p.angle = 0;
    const landing = setTimeout(() => { if (onLand && !room.ctx.signal.aborted) onLand(); }, 430);
    room.ctx.cleanup(() => clearTimeout(landing));
    const a1 = p.el.animate(frames, { duration: T, fill: 'none' });
    p.shadeEl.animate(shades, { duration: T, fill: 'none' });
    p.place();
    paintShade(side);
    return a1.finished.catch(() => {}).then(() => clearTimeout(landing));
  };
  box.popup = popup ? namePopup(room, popup, L) : null;
  return box;
}

/**
 * Their first name, die-cut from sindoor card: scene 2 stood it up on the far end of the north arm
 * (0.62 from the hinge, where box/parts/popup.js and classic-box.js put it), and it stays there for the
 * rest of the film, facing into the box, its lettered shadow on the arm. The cut is popup.js's (Eczar
 * 800, the letters joined by a baseline bridge); the name is drawn whole, with fillText.
 */
const POP = Object.freeze({ at: 0.62, h: 0.22, maxW: 0.72 });
function namePopup(room, name, L) {
  const { ctx } = room;
  const yb = -0.5 - POP.at;
  const pop = { w: POP.maxW, h: POP.h };
  const card = h('canvas', { class: 'pb-pop' });
  const shadow = h('canvas', { class: 'pb-pop__shadow' });
  card.style.visibility = 'hidden';
  shadow.style.visibility = 'hidden';
  // the shadow lies on the arm: a point v px down the card (u across) falls along the light
  const ax = -L[0] / L[2];
  const ay = -L[1] / L[2];
  const shadowPlane = room.plane({
    el: shadow, w: pop.w, h: pop.h, z: 1,
    pose: (k) => [1, 0, 0, 0, -ax, -ay, 0, 0, 0, 0, 1, 0, (-pop.w / 2 + ax * pop.h) * k, (yb + ay * pop.h) * k, 0.002 * k, 1],
  });
  const cardPlane = room.plane({ el: card, w: pop.w, h: pop.h, z: 3, hinge: (k) => M4.t((-pop.w / 2) * k, yb * k), angle: -90 });
  ensureFont(`800 120px ${FONTS.display}`, name).then(() => {
    if (ctx.signal.aborted) return;
    const lay = popupLayout(makeCanvas(4, 4).ctx, name, { size: 150, maxW: 860 });
    pop.w = (POP.h * lay.W) / lay.H;
    if (pop.w > POP.maxW) { pop.w = POP.maxW; pop.h = (pop.w * lay.H) / lay.W; }
    const mask = makeCanvas(lay.W, lay.H);
    paintPopupMask(mask.ctx, lay, name);
    // the front: sindoor card in the key light, cut out
    card.width = lay.W;
    card.height = lay.H;
    const g = card.getContext('2d');
    g.fillStyle = g.createPattern(cardTile(PB.sindoor), 'repeat');
    g.fillRect(0, 0, lay.W, lay.H);
    const dark = 1 - Math.min(1, shadeOf([0, 1, 0], L));
    if (dark > 0.004) { g.fillStyle = `rgba(26,16,10,${dark.toFixed(3)})`; g.fillRect(0, 0, lay.W, lay.H); }
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask.canvas, 0, 0);
    // the shadow: the same cut, flat
    shadow.width = lay.W;
    shadow.height = lay.H;
    const s2 = shadow.getContext('2d');
    s2.drawImage(mask.canvas, 0, 0);
    s2.globalCompositeOperation = 'source-in';
    s2.fillStyle = 'rgba(30,18,10,0.3)';
    s2.fillRect(0, 0, lay.W, lay.H);
    cardPlane.place();
    shadowPlane.place();
    card.style.visibility = 'visible';
    shadow.style.visibility = 'visible';
    cardPlane.freeze();
    shadowPlane.freeze();
  }, () => {});
  return { card: cardPlane, shadow: shadowPlane };
}

/* ================================================================== the paper cake */

/**
 * Where the cake and the plate stand on the box floor (world units). The cake scene looks at the box
 * corner-on (CAKE_YAW): the first slice is the one 25 degrees right of the line toward the viewer, and the
 * pattal waits on that line, in front of it, clear of the near walls.
 */
export const CAKE_YAW = 40;
/** The cake scene's camera yaw on this layout (phones corner-on, wide screens nearly square). */
export const cakeYaw = (W) => (W < 768 ? CAKE_YAW : -9);
/** The cake's own axes: its piped line and its candles face the cake scene's viewer, whichever scene
    shows it later (so the same cake looks the same from another side). */
export function cakeFrame(W) {
  const y = cakeYaw(W) * DEG;
  return { ux: [Math.cos(y), -Math.sin(y)], uy: [Math.sin(y), Math.cos(y)] };
}
export const CAKE = Object.freeze({
  x: -0.11, y: -0.1,       // centre of the cake
  r: 0.26, h: 0.15,        // eight slice-boxes
  boardR: 0.305, boardT: 0.012,
  band: 0.032, bead: 0.0105,
  slice: [2.5, 47.5],      // the first slice, degrees from east toward the viewer (its bisector at 25)
  out: 0.25,               // how far it slides along its bisector (onto the pattal)
  pattal: Object.freeze({ x: 0.255, y: 0.07, r: 0.13, t: 0.008 }),
});

/** Flavour card colours (spec §2.1) and what the slice-boxes are printed with (box/parts/cake.js). */
export const FLAVOURS = Object.freeze({
  chocolate: { card: '#5A3324', piping: '#F2E8D5', text: '#F2E8D5', sponge: '#4B2A1B', crumb: '#2A150C', cream: '#E8D3B6', band: 'scallop' },
  strawberry: { card: '#D97C8A', piping: '#FBF4EE', text: '#FBF4EE', sponge: '#EDB2B3', crumb: '#C97E86', cream: '#FBF4EE', band: 'scallop' },
  vanilla: { card: '#F0E2C0', piping: '#E0A526', text: '#5A3324', sponge: '#EACB8C', crumb: '#C49A52', cream: '#FBF6EC', band: 'drip' },
});

const dirOf = (deg) => [Math.cos(deg * DEG), Math.sin(deg * DEG)];
function pathPts(ctx, pts, close = true) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (close) ctx.closePath();
}
function arcPts(cam, cx, cy, r, z, a0, a1, step = 3) {
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / step));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const [dx, dy] = dirOf(a0 + ((a1 - a0) * i) / n);
    out.push(cam.proj(cx + dx * r, cy + dy * r, z));
  }
  return out;
}
function bounds(pts, pad = 2) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0: Math.floor(x0 - pad), y0: Math.floor(y0 - pad), x1: Math.ceil(x1 + pad), y1: Math.ceil(y1 + pad) };
}
/** A canvas covering screen box bb (CSS px of the view), drawn in screen coordinates. */
export function screenCanvas(bb, draw, dprMax = 2) {
  const dpr = Math.min(dprMax, window.devicePixelRatio || 1);
  const w = Math.max(1, bb.x1 - bb.x0);
  const hh = Math.max(1, bb.y1 - bb.y0);
  const { canvas, ctx } = makeCanvas(Math.max(1, Math.round(w * dpr)), Math.max(1, Math.round(hh * dpr)));
  ctx.setTransform(dpr, 0, 0, dpr, -bb.x0 * dpr, -bb.y0 * dpr);
  draw(ctx);
  canvas.style.position = 'absolute';
  canvas.style.maxWidth = 'none'; // base.css caps canvases at 100 % of their parent
  canvas.style.left = `${bb.x0}px`;
  canvas.style.top = `${bb.y0}px`;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${hh}px`;
  return { canvas, x: bb.x0, y: bb.y0, w, h: hh };
}
/**
 * Swap a finished, static canvas for an <img> of itself once its PNG is encoded (off the main thread):
 * an image is uploaded to the compositor once, while a canvas can be re-sent on every frame by some
 * renderers (software compositing on low-end phones). The <img> takes the canvas's class and inline
 * style. onSwap(img) lets the owner update its reference. Object URLs die with the scene.
 */
const FROZEN = new WeakMap(); // a scene's ctx -> { done, urls }: swaps stop and URLs are freed when it ends
function frozenFor(ctx) {
  let f = FROZEN.get(ctx);
  if (!f) {
    f = { done: false, urls: [] };
    FROZEN.set(ctx, f);
    ctx.cleanup(() => { f.done = true; for (const u of f.urls.splice(0)) URL.revokeObjectURL(u); });
  }
  return f;
}
export function freeze(canvas, ctx, onSwap) {
  if (!canvas || !canvas.toBlob || ctx.signal.aborted) return;
  const f = frozenFor(ctx);
  canvas.toBlob((blob) => {
    if (!blob || f.done || ctx.signal.aborted || !canvas.isConnected) return;
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    img.decode().then(() => {
      if (f.done || ctx.signal.aborted || !canvas.isConnected) { URL.revokeObjectURL(url); return; }
      img.className = canvas.className;
      img.style.cssText = canvas.style.cssText;
      img.alt = '';
      img.draggable = false;
      img.setAttribute('aria-hidden', 'true');
      canvas.replaceWith(img);
      f.urls.push(url);
      if (onSwap) onSwap(img);
    }).catch(() => URL.revokeObjectURL(url));
  }, 'image/png');
}

/** Convex hull of screen points (for flat cast shadows). */
function hull(pts) {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Fill the current path with a flat colour and a flat shade on top (a face lit by its angle). */
function fillShaded(ctx, fill, shade) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (shade < 0.995) { ctx.fillStyle = `rgba(20,12,8,${(1 - shade).toFixed(3)})`; ctx.fill(); } else if (shade > 1.005) { ctx.fillStyle = `rgba(255,248,236,${(shade - 1).toFixed(3)})`; ctx.fill(); }
}

/**
 * A run of slice-boxes from angle `from` to `to` (degrees), standing on height zb: their cast shadow,
 * the cut faces that face the camera, the outer card with the frosting band and seams, and the top with
 * the piped beads and the piped line. Everything is projected through the camera; flat fills only.
 */
function drawWedges(ctx, cam, o) {
  const { cx, cy, zb, F, L, from, to, rand, text, shadow, cutFaces = true } = o;
  const r = CAKE.r;
  const zt = zb + CAKE.h;
  const card = ctx.createPattern(cardTile(F.card), 'repeat');
  if (shadow) {
    const sx = -L[0] / L[2];
    const sy = -L[1] / L[2];
    const pts = [];
    for (let a = from; a <= to + 0.01; a += 10) {
      const [dx, dy] = dirOf(a);
      pts.push(cam.proj(cx + dx * r, cy + dy * r, shadow.z), cam.proj(cx + dx * r + sx * (zt - shadow.z), cy + dy * r + sy * (zt - shadow.z), shadow.z));
    }
    if (to - from < 359) pts.push(cam.proj(cx, cy, shadow.z), cam.proj(cx + sx * (zt - shadow.z), cy + sy * (zt - shadow.z), shadow.z));
    pathPts(ctx, hull(pts));
    ctx.fillStyle = 'rgba(30,18,10,0.3)';
    ctx.fill();
  }
  // cut faces: at `to` the face's normal turns toward larger angles, at `from` toward smaller ones
  if (cutFaces && to - from < 359) {
    for (const [ang, sign] of [[to, 1], [from, -1]]) {
      const [dx, dy] = dirOf(ang);
      const n = [-dy * sign, dx * sign, 0];
      if (!facing(n, cam)) continue;
      const O0 = cam.proj(cx, cy, zb);
      const R0 = cam.proj(cx + dx * r, cy + dy * r, zb);
      const O1 = cam.proj(cx, cy, zt);
      ctx.save();
      ctx.transform(R0.x - O0.x, R0.y - O0.y, O1.x - O0.x, O1.y - O0.y, O0.x, O0.y);
      // the face in unit coordinates: u along the radius (0 axis .. 1 rim), v up (0 .. 1)
      ctx.beginPath();
      ctx.rect(0, 0, 1, 1);
      ctx.fillStyle = F.sponge;
      ctx.fill();
      ctx.fillStyle = F.cream;
      ctx.fillRect(0, 0.3, 1, 0.07);
      ctx.fillRect(0, 0.62, 1, 0.07);
      ctx.fillStyle = F.crumb;
      for (let i = 0; i < 34; i++) {
        const u = rand.range(0.04, 0.92);
        const v = rand.pick([rand.range(0.05, 0.27), rand.range(0.4, 0.59), rand.range(0.72, 0.9)]);
        ctx.globalAlpha = rand.range(0.3, 0.6);
        ctx.fillRect(u, v, rand.range(0.008, 0.02), rand.range(0.015, 0.04));
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = F.card;
      ctx.fillRect(0, 0.92, 1, 0.08);
      ctx.fillRect(0.955, 0, 0.045, 1);
      ctx.fillStyle = F.piping;
      ctx.fillRect(0.955, 0.76, 0.045, 0.24);
      ctx.restore();
      pathPts(ctx, [O0, R0, cam.proj(cx + dx * r, cy + dy * r, zt), O1]);
      const s = shadeOf(n, L);
      ctx.fillStyle = `rgba(20,12,8,${Math.max(0, 1 - s).toFixed(3)})`;
      ctx.fill();
      // the top skin's cut edge
      ctx.strokeStyle = tone(F.card, 1.25);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(O1.x, O1.y);
      const R1 = cam.proj(cx + dx * r, cy + dy * r, zt);
      ctx.lineTo(R1.x, R1.y);
      ctx.stroke();
    }
  }
  // the outer card of each slice-box facing the camera, with its frosting band and seams
  for (let a0 = from; a0 < to - 0.01; a0 += 45) {
    const a1 = Math.min(to, a0 + 45);
    const am = (a0 + a1) / 2;
    const [nx, ny] = dirOf(am);
    const n = [nx, ny, 0];
    if (!facing(n, cam)) continue;
    const s = shadeOf(n, L);
    const top = arcPts(cam, cx, cy, r, zt, a0, a1);
    const bottom = arcPts(cam, cx, cy, r, zb, a1, a0);
    pathPts(ctx, top.concat(bottom));
    fillShaded(ctx, card, s);
    // the band: piping colour, scalloped (or dripping) lower edge
    const band = [];
    const N = Math.max(12, Math.round((a1 - a0) * 1.6));
    for (let i = N; i >= 0; i--) {
      const a = a0 + ((a1 - a0) * i) / N;
      const ph = (a / 7.5) % 1;
      let depth = 0.6 + 0.4 * Math.sin(Math.PI * ph);
      if (F.band === 'drip') {
        const k = Math.floor(a / 7.5);
        const long = ((k * 7919) % 5) === 0 ? 1.4 : ((k * 104729) % 3 === 0 ? 0.9 : 0.45);
        depth = 0.5 + long * Math.pow(Math.sin(Math.PI * ph), 3);
      }
      const [dx, dy] = dirOf(a);
      band.push(cam.proj(cx + dx * r, cy + dy * r, zt - CAKE.band * depth));
    }
    pathPts(ctx, top.concat(band));
    fillShaded(ctx, F.piping, s);
    // seams down the card at the slice-box edges
    ctx.strokeStyle = tone(F.card, 0.62 * s);
    ctx.lineWidth = 1;
    for (const a of [a0, a1]) {
      const [dx, dy] = dirOf(a);
      if (!facing([dx, dy, 0], cam)) continue;
      const p0 = cam.proj(cx + dx * r, cy + dy * r, zb);
      const p1 = cam.proj(cx + dx * r, cy + dy * r, zt - CAKE.band * 0.6);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
  }
  // the top
  const C1 = cam.proj(cx, cy, zt);
  const rim = arcPts(cam, cx, cy, r, zt, from, to, 2);
  const topPts = to - from < 359 ? [C1, ...rim] : rim;
  pathPts(ctx, topPts);
  fillShaded(ctx, card, 1);
  ctx.save();
  pathPts(ctx, topPts);
  ctx.clip();
  // seams between the slice-boxes
  ctx.strokeStyle = tone(F.card, 0.74);
  ctx.lineWidth = 1;
  const grid = CAKE.slice[0];
  const first = Math.ceil((from - grid - 0.01) / 45) * 45 + grid;
  for (let a = first; a <= to + 0.01; a += 45) {
    const [dx, dy] = dirOf(a);
    const p = cam.proj(cx + dx * r, cy + dy * r, zt);
    ctx.beginPath();
    ctx.moveTo(C1.x, C1.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  // the piped line (cake-name), clipped to this part of the top
  if (text && text.lines.length) drawPiping(ctx, cam, text, zt, F);
  ctx.restore();
  // piped beads round the rim, back to front
  const beads = [];
  for (let a = from + 3.75; a < to; a += 7.5) {
    const [dx, dy] = dirOf(a);
    const p = cam.proj(cx + dx * (r - 0.017), cy + dy * (r - 0.017), zt + 0.005);
    beads.push(p);
  }
  beads.sort((p, q) => p.y - q.y);
  for (const p of beads) {
    const br = CAKE.bead * cam.k * p.s;
    ctx.fillStyle = tone(F.piping, 0.72);
    ctx.beginPath();
    ctx.arc(p.x, p.y, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = F.piping;
    ctx.beginPath();
    ctx.arc(p.x - br * 0.16, p.y - br * 0.2, br * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The piped line on the cake top: whole lines in Kalam 700, foreshortened with the top, raised. */
function drawPiping(ctx, cam, text, zt, F) {
  const [a, b, c, d, e, f] = cam.patch(text.x, text.y, zt, 0.05, text.ux, text.uy);
  const U = 1 / 1000; // text space: 1000 px per world unit
  ctx.save();
  ctx.transform(a * U, b * U, c * U, d * U, e, f);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const line of text.lines) {
    ctx.font = `700 ${line.size}px ${FONTS.hand}`;
    ctx.fillStyle = tone(F.card, 0.6);
    ctx.fillText(line.text, 0, line.y + line.size * 0.06);
    ctx.fillStyle = F.text;
    ctx.fillText(line.text, 0, line.y);
  }
  ctx.restore();
}

/** Lay the piped line out on the cake top (text space px; the line block sits in front of the centre). */
export function pipingLayout(parts) {
  if (!parts || !parts.full) return null;
  const { ctx } = makeCanvas(8, 8);
  const deva = /[ऀ-ॿ]/.test(parts.full);
  const maxW = 380; // 0.38 units
  const fit = (txt, start, min) => {
    let s = start;
    ctx.font = `700 ${s}px ${FONTS.hand}`;
    while (s > min && ctx.measureText(txt).width > maxW) { s -= 2; ctx.font = `700 ${s}px ${FONTS.hand}`; }
    return s;
  };
  const one = fit(parts.full, deva ? 62 : 58, 30);
  if (one >= 44 || parts.lines.length < 2) return { deva, lines: [{ text: parts.full, size: one, y: one * 0.32 }] };
  const s1 = fit(parts.lines[0], deva ? 50 : 46, 26);
  const s2 = fit(parts.lines[1], deva ? 62 : 58, 28);
  const lh = (s1 + s2) * 0.5 * (deva ? 1.32 : 1.18);
  return { deva, lines: [{ text: parts.lines[0], size: s1, y: -lh * 0.42 }, { text: parts.lines[1], size: s2, y: lh * 0.62 }] };
}

let pattalArt = null;
/** The pattal's leaves, painted by the same 2D painter as the 3D plate (box/parts/pattal.js). */
export function pattalCanvas() {
  if (!pattalArt) {
    pattalArt = import('../../box/parts/pattal.js').then(({ paintPattal }) => {
      const { canvas, ctx } = makeCanvas(512);
      paintPattal(ctx, { size: 512, rand: makeRandom(4243 + 31) });
      return canvas;
    }).catch(() => {
      const { canvas, ctx } = makeCanvas(512);
      ctx.fillStyle = PB.pattal;
      ctx.beginPath();
      ctx.arc(256, 256, 250, 0, Math.PI * 2);
      ctx.fill();
      return canvas;
    });
  }
  return pattalArt;
}
export const warmPattal = () => pattalCanvas();
/**
 * Paper for the box, made while an earlier scene plays: one texture per idle moment, so the scene that
 * needs them starts at once and no single task runs long. extra: more tiles to warm (e.g. a cake card).
 */
export function warmBox(extra = []) {
  const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 80));
  const jobs = [woodTile, ragTile, dabuTile, armCanvas, () => cardTile(PB.kraft), ...extra, () => warmPattal()];
  const next = () => {
    const job = jobs.shift();
    if (!job) return;
    idle(() => { try { job(); } catch { /* painted on demand */ } next(); });
  };
  next();
}

/**
 * Paint the cake from the camera. opts: { flavour, L, piped (pipingLayout), leaves (pattal canvas) }.
 * -> { body, slice (in place), sliceOut (on the plate), plate, pivot: { in, out } } (screen canvases)
 */
export function paintCakeArt(cam, { flavour = 'chocolate', L, piped = null, leaves = null, frame = cam, parts = null }) {
  const want = (k) => !parts || parts.includes(k);
  const F = FLAVOURS[flavour] || FLAVOURS.chocolate;
  const { x: cx, y: cy, r, h: hh, boardR, boardT } = CAKE;
  const [s0, s1] = CAKE.slice;
  const bis = dirOf((s0 + s1) / 2);
  const zb = boardT;
  const text = piped ? { x: cx + frame.uy[0] * 0.12 + frame.ux[0] * 0.01, y: cy + frame.uy[1] * 0.12 + frame.ux[1] * 0.01, lines: piped.lines, ux: frame.ux, uy: frame.uy } : null;
  const P = CAKE.pattal;
  const out = { dx: bis[0] * CAKE.out, dy: bis[1] * CAKE.out };
  const zOut = P.t;

  // body: the board (a whole disc) and seven slice-boxes
  const bodyPts = [...arcPts(cam, cx, cy, boardR, 0, 0, 360, 10), ...arcPts(cam, cx, cy, r, zb + hh + 0.02, 0, 360, 10)];
  const sxL = -L[0] / L[2];
  const syL = -L[1] / L[2];
  bodyPts.push(...arcPts(cam, cx + sxL * (zb + hh), cy + syL * (zb + hh), r, 0, 0, 360, 15));
  const body = !want('body') ? null : screenCanvas(bounds(bodyPts, 4), (ctx) => {
    const rand = makeRandom(0xcace);
    // the cake's flat shadow on the floor, then the board: a kraft disc with its cut edge
    const pts = [];
    for (let a = 0; a < 360; a += 10) {
      const [dx, dy] = dirOf(a);
      pts.push(cam.proj(cx + dx * boardR, cy + dy * boardR, 0), cam.proj(cx + dx * r + sxL * (zb + hh), cy + dy * r + syL * (zb + hh), 0));
    }
    pathPts(ctx, hull(pts));
    ctx.fillStyle = 'rgba(30,18,10,0.3)';
    ctx.fill();
    for (let a0 = 0; a0 < 360; a0 += 15) {
      const am = a0 + 7.5;
      const [nx, ny] = dirOf(am);
      if (!facing([nx, ny, 0], cam)) continue;
      pathPts(ctx, [...arcPts(cam, cx, cy, boardR, boardT, a0, a0 + 15), ...arcPts(cam, cx, cy, boardR, 0, a0 + 15, a0)]);
      fillShaded(ctx, PB.cut, shadeOf([nx, ny, 0], L));
    }
    pathPts(ctx, arcPts(cam, cx, cy, boardR, boardT, 0, 360));
    fillShaded(ctx, ctx.createPattern(cardTile(PB.kraft), 'repeat'), 1);
    drawWedges(ctx, cam, { cx, cy, zb, F, L, from: s1, to: s0 + 360, rand, text, shadow: null });
  });
  // the first slice, in place (no shadow, no cut face: its neighbours hide them)
  const slicePts = [cam.proj(cx, cy, zb), cam.proj(cx, cy, zb + hh + 0.02), ...arcPts(cam, cx, cy, r, zb, s0, s1, 5), ...arcPts(cam, cx, cy, r, zb + hh + 0.02, s0, s1, 5)];
  const slice = !want('slice') ? null : screenCanvas(bounds(slicePts, 4), (ctx) => {
    drawWedges(ctx, cam, { cx, cy, zb, F, L, from: s0, to: s1, rand: makeRandom(0x51ce), text, shadow: null, cutFaces: false });
  });
  // the slice on the plate: moved along its bisector, raised by the plate, its cut face showing
  const ox = cx + out.dx;
  const oy = cy + out.dy;
  const outText = text ? { ...text, x: text.x + out.dx, y: text.y + out.dy } : null;
  const outPts = [cam.proj(ox, oy, zOut), cam.proj(ox, oy, zOut + hh + 0.02), ...arcPts(cam, ox, oy, r, zOut, s0, s1, 5), ...arcPts(cam, ox, oy, r, zOut + hh + 0.02, s0, s1, 5),
    cam.proj(ox + sxL * hh, oy + syL * hh, zOut), ...arcPts(cam, ox + sxL * hh, oy + syL * hh, r, zOut, s0, s1, 10)];
  const sliceOut = !want('sliceOut') ? null : screenCanvas(bounds(outPts, 4), (ctx) => {
    drawWedges(ctx, cam, { cx: ox, cy: oy, zb: zOut, F, L, from: s0, to: s1, rand: makeRandom(0x51ce), text: outText, shadow: { z: zOut } });
  });
  // the pattal: dried sal leaves pinned into a round, with its rim and a thin shadow
  const platePts = [...arcPts(cam, P.x, P.y, P.r + 0.012, 0, 0, 360, 12), ...arcPts(cam, P.x, P.y, P.r, P.t, 0, 360, 12)];
  const plate = !want('plate') ? null : screenCanvas(bounds(platePts, 4), (ctx) => {
    pathPts(ctx, arcPts(cam, P.x + sxL * P.t * 1.5, P.y + syL * P.t * 1.5, P.r, 0, 0, 360, 6));
    ctx.fillStyle = 'rgba(30,18,10,0.28)';
    ctx.fill();
    for (let a0 = 0; a0 < 360; a0 += 15) {
      const [nx, ny] = dirOf(a0 + 7.5);
      if (!facing([nx, ny, 0], cam)) continue;
      pathPts(ctx, [...arcPts(cam, P.x, P.y, P.r, P.t, a0, a0 + 15), ...arcPts(cam, P.x, P.y, P.r * 0.97, 0, a0 + 15, a0)]);
      fillShaded(ctx, tone(PB.pattal, 0.82), shadeOf([nx, ny, 0], L));
    }
    pathPts(ctx, arcPts(cam, P.x, P.y, P.r, P.t, 0, 360, 4));
    ctx.fillStyle = tone(PB.pattal, 1.04);
    ctx.fill();
    if (leaves) {
      ctx.save();
      ctx.clip();
      const [a, b, c, d, e, f] = cam.patch(P.x, P.y, P.t);
      const sc = (2 * P.r) / 512;
      ctx.transform(a * sc, b * sc, c * sc, d * sc, e, f);
      ctx.drawImage(leaves, -256, -256);
      ctx.restore();
    }
  });
  const cIn = cam.proj(cx + bis[0] * r * 0.55, cy + bis[1] * r * 0.55, zb + hh);
  const cOut = cam.proj(ox + bis[0] * r * 0.55, oy + bis[1] * r * 0.55, zOut + hh);
  const pc = cam.proj(P.x, P.y, P.t);
  return { body, slice, sliceOut, plate, pivot: { in: cIn, out: cOut, plate: pc } };
}

/* ------------------------------------------------------------------ candles */

/** Digit centre-lines on a 28 x 44 grid, stroked thick into number candles (base at y 44). */
const DIGITS = {
  0: 'M14 0C22.6 0 27 9.2 27 22S22.6 44 14 44 1 34.8 1 22 5.4 0 14 0Z',
  1: 'M4.5 10.5 15 1V44',
  2: 'M2.6 10.6C3.6 4.2 8.2 0 14.6 0 21.4 0 26.4 4.6 26.4 11.4 26.4 18 22 22.6 2.6 44H27.6',
  3: 'M3.2 5.4C5.8 1.9 9.6 0 14 0 21 0 26 4 26 10.6S21 21.2 12.8 21.2C22 21.2 27.6 25.6 27.6 32.6S22 44 14 44C8.6 44 4.6 42 2 38.4',
  4: 'M21 44V0L1.2 30H28',
  5: 'M25.6 1H6.2L3.6 20.4C6.6 18.2 9.8 17.2 13.6 17.2 21.6 17.2 27.2 22.2 27.2 30.4S21.6 44 13.6 44C8.6 44 4.6 42 2 38.4',
  6: 'M24.6 4.2C22.2 1.5 19 0 15.4 0 7 0 1.6 8.6 1.6 23.4 1.6 36 6.6 44 14.6 44S27.6 38.6 27.6 31.2 22.2 18.6 14.6 18.6C8.6 18.6 4.2 21.4 1.8 26',
  7: 'M1 1H27C18.6 12.2 13.2 26 11.2 44',
  8: 'M14 21.2C7.6 21.2 3 17.2 3 11S8 0 14 0 25 5 25 11 20.6 21.2 14 21.2C6.6 21.2 1.6 26 1.6 32.6S7 44 14 44 26.4 39 26.4 32.6 21.4 21.2 14 21.2Z',
  9: 'M26.8 18.4C24.4 23 20 25.4 14 25.4 6.6 25.4 1.2 20.4 1.2 13S6.6 0 14 0C22.6 0 27.6 7.6 27.6 20.6 27.6 35 22.2 44 13.6 44 9.6 44 6.2 42.6 3.6 39.6',
};
const DIGIT_WICK = { 0: 14, 1: 15, 2: 14.6, 3: 14, 4: 21, 5: 15.6, 6: 15.4, 7: 14, 8: 14, 9: 14 };
const DIGIT_H = 0.115;   // a number candle's height (units)
const SPIRAL_H = 0.13;

/** Candles for the age (one number candle per digit, at most 3), or five spiral candles. */
export function candleSpecs(age) {
  if (Number.isInteger(age) && age > 0) {
    const digits = String(Math.min(999, age)).split('').map(Number);
    return digits.map((d, i) => ({ kind: 'digit', d, i, along: (i - (digits.length - 1) / 2) * 0.092, back: 0.07 }));
  }
  return [200, 235, 270, 305, 340].map((phi, i) => ({ kind: 'spiral', i, along: Math.cos(phi * DEG) * 0.165, back: -Math.sin(phi * DEG) * 0.165 }));
}
/** Which candle is the trick one: the last digit, or the middle spiral candle. */
export const trickIndex = (specs) => (specs[0] && specs[0].kind === 'digit' ? specs.length - 1 : Math.floor(specs.length / 2));

/** One candle drawn flat in its own grid space (digit: 28 x 44, spiral: 8 x 48; base at the bottom). */
function candleFace(c, isTrick, px) {
  const digit = c.kind === 'digit';
  const gw = digit ? 40 : 12;
  const gh = digit ? 58 : 58;
  const ox = digit ? 6 : 6;
  const oy = digit ? 8 : 8;
  const { canvas, ctx } = makeCanvas(Math.ceil(gw * px), Math.ceil(gh * px));
  ctx.scale(px, px);
  ctx.translate(ox, oy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let wick;
  if (digit) {
    const p = new Path2D(DIGITS[c.d]);
    // its thickness: the side away from the light, then the face; trick: a sindoor spiral stripe
    ctx.save();
    ctx.translate(1.6, 0.7);
    ctx.strokeStyle = tone(PB.haldi, 0.6);
    ctx.lineWidth = 8.4;
    ctx.stroke(p);
    ctx.restore();
    const face = makeCanvas(canvas.width, canvas.height);
    const f = face.ctx;
    f.scale(px, px);
    f.translate(ox, oy);
    f.lineCap = 'round';
    f.lineJoin = 'round';
    f.strokeStyle = PB.haldi;
    f.lineWidth = 8.4;
    f.stroke(p);
    f.strokeStyle = 'rgba(255,240,200,0.32)'; // a pale wax edge toward the light
    f.lineWidth = 1.2;
    f.save();
    f.translate(-1.8, -1.2);
    f.stroke(p);
    f.restore();
    if (isTrick) {
      f.globalCompositeOperation = 'source-atop';
      f.strokeStyle = PB.sindoor;
      f.lineWidth = 2.2;
      for (let x = -46; x < 40; x += 6.4) { f.beginPath(); f.moveTo(x, 52); f.lineTo(x + 34, -8); f.stroke(); }
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(face.canvas, 0, 0);
    ctx.restore();
    const wx = DIGIT_WICK[c.d];
    ctx.strokeStyle = '#2E2119';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(wx, 2.5);
    ctx.quadraticCurveTo(wx + 1.2, -1.6, wx + 0.4, -4.6);
    ctx.stroke();
    wick = { x: wx + 0.4, y: -4.6 };
  } else {
    // a slim rag spiral candle with sindoor stripes (haldi on the trick one), its far side in shade
    ctx.beginPath();
    ctx.rect(-3.2 + 4, 0, 6.4, 48);
    ctx.fillStyle = PB.rag;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = isTrick ? PB.haldi : PB.sindoor;
    ctx.lineWidth = 2;
    for (let y = -8; y < 58; y += 5) { ctx.beginPath(); ctx.moveTo(0, y + 5); ctx.lineTo(8, y - 1); ctx.stroke(); }
    ctx.fillStyle = 'rgba(20,12,8,0.3)';
    ctx.fillRect(5.3, 0, 2.2, 48);
    ctx.restore();
    ctx.strokeStyle = '#2E2119';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(4, 0.5);
    ctx.quadraticCurveTo(4.9, -2.4, 4.3, -4.4);
    ctx.stroke();
    wick = { x: 4.3, y: -4.4 };
  }
  return { canvas, ox, oy, wick, gw: digit ? 28 : 8, gh: digit ? 44 : 48 };
}

/**
 * Paint every candle onto one canvas from the camera: each stands on the cake top, seen from above (so
 * shorter than it is tall), its shadow cast across the top by the key light. -> { sprite, candles: [{ i,
 * d, kind, s, wick: {x, y}, rect: {x, y, w, h} }] } (screen px). trick: the trick candle's index or -1.
 */
export function paintCandles(cam, { specs, L, trick = -1, frame = cam }) {
  const zt = CAKE.boardT + CAKE.h;
  const sx = -L[0] / L[2];
  const sy = -L[1] / L[2];
  const placed = specs.map((sp) => {
    const x = CAKE.x + frame.ux[0] * sp.along - frame.uy[0] * sp.back;
    const y = CAKE.y + frame.ux[1] * sp.along - frame.uy[1] * sp.back;
    const tall = sp.kind === 'digit' ? DIGIT_H : SPIRAL_H;
    const g = tall / (sp.kind === 'digit' ? 44 : 48);           // units per grid step
    const p0 = cam.proj(x, y, zt);
    const pu = cam.proj(x + frame.ux[0] * 0.1, y + frame.ux[1] * 0.1, zt);
    const pz = cam.proj(x, y, zt + 0.1);
    const ax = { x: ((pu.x - p0.x) / 0.1) * g, y: ((pu.y - p0.y) / 0.1) * g };   // screen per grid step across
    const az = { x: ((pz.x - p0.x) / 0.1) * g, y: ((pz.y - p0.y) / 0.1) * g };   // screen per grid step up
    // the shadow: height runs along the floor in the light's direction
    const ps = cam.proj(x + sx * 0.1, y + sy * 0.1, zt);
    const as = { x: ((ps.x - p0.x) / 0.1) * g, y: ((ps.y - p0.y) / 0.1) * g };
    return { ...sp, x, y, p0, ax, az, as, g };
  }).sort((a, b) => a.p0.y - b.p0.y);
  const corners = [];
  const map = (c, gx, gy, up = c.az) => ({ x: c.p0.x + gx * c.ax.x + gy * up.x, y: c.p0.y + gx * c.ax.y + gy * up.y });
  for (const c of placed) {
    const w = c.kind === 'digit' ? 14 : 4;
    for (const [gx, gy] of [[-w - 4, -2], [w + 4, -2], [-w - 4, 52], [w + 4, 52]]) corners.push(map(c, gx, gy), map(c, gx, gy, c.as));
  }
  const bb = bounds(corners, 6);
  const out = [];
  const sprite = screenCanvas(bb, (ctx) => {
    // shadows first, on the cake top only
    ctx.save();
    pathPts(ctx, arcPts(cam, CAKE.x, CAKE.y, CAKE.r, zt, 0, 360, 4));
    ctx.clip();
    for (const c of placed) {
      const digit = c.kind === 'digit';
      const cx = digit ? 14 : 0;
      const base = digit ? 44 : 48;
      ctx.save();
      // grid (gx, gy) -> p0 + (gx - cx) ax + (base - gy) as
      ctx.transform(c.ax.x, c.ax.y, -c.as.x, -c.as.y, c.p0.x - cx * c.ax.x + base * c.as.x, c.p0.y - cx * c.ax.y + base * c.as.y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(22,10,4,0.34)';
      ctx.fillStyle = 'rgba(22,10,4,0.34)';
      if (digit) { ctx.lineWidth = 8.4; ctx.stroke(new Path2D(DIGITS[c.d])); } else ctx.fillRect(-3.2, 0, 6.4, 48);
      ctx.restore();
    }
    ctx.restore();
    for (const c of placed) {
      const isTrick = c.i === trick;
      const digit = c.kind === 'digit';
      const scr = Math.hypot(c.az.x, c.az.y);
      const art = candleFace(c, isTrick, Math.max(2, Math.min(8, scr * 2.2)));
      const cx = digit ? 14 : 4;
      const base = digit ? 44 : 48;
      const px = art.canvas.width / (digit ? 40 : 12);
      ctx.save();
      // grid (gx, gy) -> p0 + (gx - cx) ax + (base - gy) az, through the face canvas's own offset and scale
      ctx.transform(c.ax.x, c.ax.y, -c.az.x, -c.az.y, c.p0.x - cx * c.ax.x + base * c.az.x, c.p0.y - cx * c.ax.y + base * c.az.y);
      ctx.drawImage(art.canvas, -art.ox, -art.oy, art.canvas.width / px, art.canvas.height / px);
      ctx.restore();
      const wick = map(c, art.wick.x - cx, base - art.wick.y);
      const top = map(c, 0, base + 6);
      const w = digit ? 15 : 6;
      const pts = [map(c, -w, -2), map(c, w, -2), map(c, -w, base + 2), map(c, w, base + 2), top];
      const rb = bounds(pts, 0);
      out.push({ i: c.i, d: c.d, kind: c.kind, trick: isTrick, s: c.p0.s, wick, rect: { x: rb.x0, y: rb.y0, w: rb.x1 - rb.x0, h: rb.y1 - rb.y0 } });
    }
  });
  out.sort((a, b) => a.i - b.i);
  return { sprite, candles: out };
}

/* ------------------------------------------------------------------ flame, smoke and spark (DOM) */

const FLAME_SVG = '<svg class="ck-flame__fire" viewBox="0 0 20 34" aria-hidden="true" focusable="false">'
  + '<path d="M10 1C13.4 7.8 18.4 13.2 18.4 21.4 18.4 28.6 14.7 33 10 33S1.6 28.6 1.6 21.4C1.6 13.2 6.6 7.8 10 1Z" fill="#E0A526"/>'
  + '<path d="M10 12.2C11.9 16 14 19.2 14 23.8 14 28.2 12.3 30.8 10 30.8S6 28.2 6 23.8C6 19.2 8.1 16 10 12.2Z" fill="#FFE2A6"/></svg>';
const SMOKE_SVG = '<svg class="ck-smoke__svg" viewBox="0 0 24 60" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round">'
  + '<path pathLength="100" d="M12 59C7 53 17 47 12 40 7 33 16 27 12 20 9.6 15.6 11.6 10 14.4 6.4" stroke="#D9CFBD" stroke-width="1.6"/>'
  + '<path pathLength="100" d="M12.6 59C16.6 54 9.4 48.6 13 42.6 16.6 36.6 10 31 13.4 25" stroke="#A89F92" stroke-width="1.1"/></svg>';
// a struck match: a few uneven flecks thrown up and sideways (not a star)
const SPARK_SVG = '<svg class="ck-spark__svg" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false" stroke-linecap="round">'
  + '<path d="M-0.4-3.2-1.6-9.8M2.2-2.4 7.4-7.2M-2.8-1.2-8.6-3.4M2.6 0.4 6.2 1.6" stroke="#FFE2A6" stroke-width="1.5"/>'
  + '<path d="M1.2-6 2.4-10.4M-4.4-4.8-6.4-7.6M4.6-0.8 9.4-2.2" stroke="#E0A526" stroke-width="1"/></svg>';

/** Back in a promise that rejects when the scene is torn down. */
function guardWith(signal) {
  const aborted = new Promise((_, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    signal.addEventListener('abort', () => reject(abortError()), { once: true });
  });
  aborted.catch(() => {});
  return (p) => Promise.race([p, aborted]);
}

/* ================================================================== the scene */

const BLOW_MS = 1200;
/** The key light for the scenes looking from the front: upper left, a little toward the viewer. */
export const LIGHT_FRONT = norm3(-0.55, 0.35, 0.76);

export default {
  id: 'cake',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    try { ctx.audio.preload('birthday'); } catch { /* best effort */ }
    const F = FLAVOURS[gift.cake] || FLAVOURS.chocolate;
    warmBox([() => cardTile(F.card)]);
  },

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    const { t } = ctx;
    const guard = guardWith(ctx.signal);
    const flavour = FLAVOURS[ctx.gift.cake] ? ctx.gift.cake : 'chocolate';
    const specs = candleSpecs(ctx.gift.age);
    const total = specs.length;
    const trick = !!addOn(ctx.gift, 'trick-candle');
    const trickAt = trick ? trickIndex(specs) : -1;
    const pipedText = addOn(ctx.gift, 'cake-name') ? pipedParts(ctx.gift, ctx.names.toFirst) : null;
    const L = LIGHT_FRONT;
    let phase = 'light';
    let litCount = 0;
    let blowTotal = total;
    let keyboardMode = false;
    let lastFreshKey = 0;
    let lastPress = 0;
    let cutArmedAt = 0;
    let resolveLit = null;
    let resolveCut = null;

    try { ctx.audio.preload('birthday'); } catch { /* best effort */ }
    if (ctx.audio.ambience) ctx.audio.ambience('fan', { fade: 1.2 });

    /* ---------- DOM: the caption over the dark room, the controls */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow ck-cap__eyebrow' });
    const title = h('h2', { class: 'bx-caption__title ck-cap__title' });
    const sub = h('p', { class: 'bx-caption__sub ck-cap__sub' });
    const cap = h('div', { class: 'bx-caption ck-cap' }, eyebrow, title, sub);
    const hit = h('button', { class: 'ck-hit', type: 'button' });
    const ring = h('span', { class: 'ck-focus', attrs: { 'aria-hidden': 'true' } });
    const candleBtns = h('div', { class: 'ck-candles' });
    const anchor = h('span', { class: 'ck-anchor', attrs: { 'aria-hidden': 'true' } }); // where the hints sit: the cake
    stage.append(cap, hit, ring, candleBtns, anchor);
    eyebrow.textContent = t('cake.title');
    title.textContent = t('cake.lightTitle', { total });
    sub.textContent = t('cake.lightSub', { n: total, total });

    /* ---------- the room: the open box with the cake inside */
    const shot = (W, H) => {
      const phone = W < 768;
      const capBottom = cap.offsetTop + Math.max(cap.offsetHeight, phone ? 150 : 150);
      const safe = phone
        ? { left: 4, right: W - 4, top: capBottom + 16, bottom: H - 74 }
        : { left: Math.max(W * 0.36, Math.min(W * 0.56, cap.offsetLeft + cap.offsetWidth + 28)), right: W - 36, top: 64, bottom: H - 64 };
      const pts = [];
      const { x, y, boardR, pattal } = CAKE;
      for (let a = 0; a < 360; a += 30) { const [dx, dy] = dirOf(a); pts.push([x + dx * boardR, y + dy * boardR, 0], [pattal.x + dx * pattal.r, pattal.y + dy * pattal.r, 0]); }
      pts.push([x, y, 0.42]);
      if (phone) pts.push([-0.5, -0.5, BOX.wall]); // the far corner stays under the caption
      else pts.push([-0.5, -0.5, BOX.wall], [0.5, -0.5, BOX.wall], [-0.5, 0.5, 0], [0.5, 0.5, 0]);
      // phones look at the box corner-on, so the far corner leaves dark table under the caption; wide
      // screens look at it nearly square, so the arms stay out of the caption's corner
      return { tilt: 40, yaw: cakeYaw(W), dist: 3.4, target: [x, y, 0.1], points: pts, safe, zoom: 0.92, kMax: phone ? 760 : 700 };
    };
    const room = createRoom(stage, ctx, { time: 'lamp', shot });
    const box = openBox(room, { walls: { N: 'up', E: 'up', S: 'up', W: 'up' }, L, order: ['N', 'W', 'E', 'S'], popup: ctx.names.toFirst || '' });
    box.walls.S.setZ(20);

    // painted layers (repainted with the camera), z: plate 11, body 12, slice 13, S wall 20,
    // dark 30-31, candles 29 (under the dark, inside the pool), flames 33, smoke 34, lifted plate 40
    const layers = { body: null, slice: null, sliceOut: null, plate: null, candles: null };
    const plateWrap = room.sprite(h('div', { class: 'ck-plate' }), 13);
    plateWrap.style.left = '0';
    plateWrap.style.top = '0';
    const flamesWrap = room.sprite(h('div', { class: 'ck-flames' }), 33);
    Object.assign(flamesWrap.style, { left: '0', top: '0', width: '100%', height: '100%' });
    flamesWrap.style.setProperty('--blow', '0');
    const smokeWrap = room.sprite(h('div', { class: 'ck-smokes' }), 34);
    Object.assign(smokeWrap.style, { left: '0', top: '0', width: '100%', height: '100%' });
    const pool = { el: room.sprite(h('canvas', { class: 'ck-dark ck-dark--pool' }), 30) };
    const darkFull = room.sprite(h('div', { class: 'ck-dark ck-dark--full' }), 31);
    Object.assign(pool.el.style, { left: '0', top: '0', width: '100%', height: '100%', opacity: '0' });
    Object.assign(darkFull.style, { left: '0', top: '0', width: '100%', height: '100%', opacity: '0', backgroundColor: PB.rooms.dark });

    const candles = specs.map((sp, i) => {
      const btn = h('button', { class: ['ck-candle', `is-${sp.kind}`], type: 'button' });
      candleBtns.appendChild(btn);
      const fire = h('div', { class: 'ck-flame__lean' });
      fire.innerHTML = `<div class="ck-flame__flick">${FLAME_SVG}</div>`; // our own art, no user text
      const flame = h('div', { class: 'ck-flame', attrs: { 'aria-hidden': 'true' } }, fire);
      flame.style.setProperty('--lean', String((sp.along < -0.01 ? -1 : sp.along > 0.01 ? 1 : (i % 2 ? 1 : -1)) * (16 + (i % 3) * 4)));
      flamesWrap.appendChild(flame);
      return { ...sp, i, btn, flame, fire, lit: false, art: null };
    });

    let leaves = null;
    let piped = null;
    let sliceState = 'in'; // in | moving | out | lifted
    function paintAll(cam, parts = null) {
      const art = paintCakeArt(cam, { flavour, L, piped, leaves, parts });
      for (const key of ['body', 'slice', 'sliceOut', 'plate']) {
        if (!art[key]) continue;
        const old = layers[key];
        const nu = art[key].canvas;
        nu.classList.add('ck-art', `ck-art--${key}`);
        if (key === 'plate' || key === 'sliceOut') {
          if (old) old.replaceWith(nu); else plateWrap.appendChild(nu);
        } else if (old) { nu.style.zIndex = old.style.zIndex; old.replaceWith(nu); } else room.sprite(nu, key === 'body' ? 12 : 14);
        layers[key] = nu;
        // frozen into an image once painted, unless it is moving right now
        if (sliceState === 'in' || sliceState === 'out') freeze(nu, ctx, (img) => { if (layers[key] === nu) layers[key] = img; });
      }
      if (layers.plate.nextSibling !== layers.sliceOut) plateWrap.appendChild(layers.sliceOut);
      layers.pivot = art.pivot;
      layers.sliceOut.style.visibility = sliceState === 'in' ? 'hidden' : 'visible';
      layers.slice.style.visibility = sliceState === 'in' ? 'visible' : 'hidden';
      plateWrap.style.transformOrigin = `${art.pivot.plate.x}px ${art.pivot.plate.y}px`;
      if (parts) return; // the leaves or the piping's face came in: only those layers change
      // candles
      const cv = paintCandles(cam, { specs, L, trick: trickAt });
      cv.sprite.canvas.classList.add('ck-art', 'ck-art--candles');
      if (layers.candles) { cv.sprite.canvas.style.zIndex = '29'; layers.candles.replaceWith(cv.sprite.canvas); } else room.sprite(cv.sprite.canvas, 29);
      layers.candles = cv.sprite.canvas;
      { const cc = cv.sprite.canvas; freeze(cc, ctx, (img) => { if (layers.candles === cc) layers.candles = img; }); }
      for (const c of cv.candles) {
        const cd = candles[c.i];
        cd.art = c;
        const fh = 0.088 * cam.k * c.s;
        const fw = fh * 0.56;
        Object.assign(cd.flame.style, { left: `${(c.wick.x - fw / 2).toFixed(1)}px`, top: `${(c.wick.y - fh * 0.96).toFixed(1)}px`, width: `${fw.toFixed(1)}px`, height: `${fh.toFixed(1)}px` });
        const r = c.rect;
        const bw = Math.max(44, r.w + 10);
        const bh = Math.max(44, r.h + fh * 0.6);
        Object.assign(cd.btn.style, { left: `${(r.x + r.w / 2 - bw / 2).toFixed(1)}px`, top: `${(r.y + r.h - bh).toFixed(1)}px`, width: `${bw.toFixed(1)}px`, height: `${bh.toFixed(1)}px` });
      }
      // the focus ring for keyboard users sits round the cake
      const bb = { x: art.body.x, y: art.body.y, w: art.body.w, h: art.body.h };
      Object.assign(ring.style, { left: `${bb.x}px`, top: `${bb.y}px`, width: `${bb.w}px`, height: `${bb.h}px` });
      const mid = cam.proj(CAKE.x, CAKE.y, CAKE.boardT + CAKE.h);
      Object.assign(anchor.style, { left: `${mid.x.toFixed(1)}px`, top: `${(mid.y + 0.06 * cam.k).toFixed(1)}px` });
      paintPool();
    }
    room.onLayout((cam) => paintAll(cam));
    // the leaves and the piping's face arrive asynchronously: paint again when they do
    pattalCanvas().then((cv) => { if (ctx.signal.aborted) return; leaves = cv; if (room.cam) paintAll(room.cam, ['plate', 'sliceOut']); });
    if (pipedText) {
      const sample = pipedText.full;
      ensureFont(`700 40px ${FONTS.hand}`, sample).then(() => {
        if (ctx.signal.aborted) return;
        piped = pipingLayout(pipedText);
        if (room.cam) paintAll(room.cam, ['body', 'slice', 'sliceOut']);
      });
      ctx.listen(document.fonts, 'loadingdone', () => { if (!ctx.signal.aborted && pipedText) { piped = pipingLayout(pipedText); if (room.cam) paintAll(room.cam, ['body', 'slice', 'sliceOut']); } });
    }

    /** The near-dark, with a warm pool of candle light round the flames (painted once, as the light). */
    function paintPool() {
      const cam = room.cam;
      if (!cam) return;
      const W = room.W;
      const H = room.H;
      const dpr = Math.min(1.25, window.devicePixelRatio || 1);
      const cv = h('canvas', { class: 'ck-dark ck-dark--pool' });
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cv.style.cssText = pool.el.style.cssText;
      const c2 = cv.getContext('2d');
      c2.setTransform(dpr, 0, 0, dpr, 0, 0);
      c2.fillStyle = 'rgba(11,7,5,0.92)';
      c2.fillRect(0, 0, W, H);
      const lit = candles.filter((c) => c.art);
      if (!lit.length) { pool.el.replaceWith(cv); pool.el = cv; return; }
      const cx = lit.reduce((s, c) => s + c.art.wick.x, 0) / lit.length;
      const cy = lit.reduce((s, c) => s + c.art.wick.y, 0) / lit.length + 0.06 * cam.k;
      const rx = 0.56 * cam.k;
      const q = 0.72;
      c2.save();
      c2.translate(cx, cy);
      c2.scale(1, q);
      c2.globalCompositeOperation = 'destination-out';
      const g = c2.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, 'rgba(0,0,0,0.62)');
      g.addColorStop(0.3, 'rgba(0,0,0,0.5)');
      g.addColorStop(0.65, 'rgba(0,0,0,0.2)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c2.fillStyle = g;
      c2.fillRect(-rx, -rx, rx * 2, rx * 2);
      c2.globalCompositeOperation = 'source-over';
      const w = c2.createRadialGradient(0, 0, 0, 0, 0, rx * 0.8);
      w.addColorStop(0, 'rgba(255,170,80,0.2)');
      w.addColorStop(0.6, 'rgba(255,170,80,0.08)');
      w.addColorStop(1, 'rgba(255,170,80,0)');
      c2.fillStyle = w;
      c2.fillRect(-rx, -rx, rx * 2, rx * 2);
      c2.restore();
      pool.el.replaceWith(cv);
      pool.el = cv;
      freeze(cv, ctx, (img) => { if (pool.el === cv) pool.el = img; });
    }

    /* ---------- the caption */
    let capState = { eyebrow: 'cake.title', title: 'cake.lightTitle', sub: 'cake.lightSub', vars: { n: total, total } };
    function renderCaption() {
      const v = capState.vars || {};
      eyebrow.textContent = capState.eyebrow ? t(capState.eyebrow, v) : '';
      eyebrow.hidden = !capState.eyebrow;
      title.textContent = capState.titleText || t(capState.title, v);
      sub.textContent = capState.sub ? t(capState.sub, v) : '';
      sub.hidden = !capState.sub;
      // the "tap anywhere" hint sits under the caption, over the dark table (never on the lit paper)
      stage.style.setProperty('--ck-tap-top', `${Math.round(cap.offsetTop + cap.offsetHeight + 6)}px`);
    }
    let capVersion = 0;
    function setCaption(next, { wipe = false } = {}) {
      capState = next;
      const v = ++capVersion;
      if (reduced) { renderCaption(); return; }
      animate(cap, [{ opacity: 1 }, { opacity: 0, transform: 'translateY(-2px)' }], { duration: 200, easing: 'ease-in' }).then(() => {
        if (v !== capVersion || ctx.signal.aborted) return;
        renderCaption();
        animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EZ.enter });
        if (wipe) animate(title, [{ clipPath: 'inset(-10% 100% -10% 0)' }, { clipPath: 'inset(-10% 0% -10% 0)' }], { duration: 900, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' });
      });
    }
    const subOnly = (key, vars) => { capState = { ...capState, sub: key, vars: { ...capState.vars, ...vars } }; sub.textContent = t(key, capState.vars); sub.hidden = false; };
    const wishText = () => (ctx.names.toFirst ? t('cake.happy', { name: ctx.names.toFirst }) : t('cake.happyAnon'));
    const hitKey = () => ({ light: 'cake.hitLight', blow: 'cake.hitBlow', cut: 'cake.hitCut' }[phase] || 'cake.hitIdle');
    function renderAria() {
      hit.setAttribute('aria-label', t(hitKey(), { total: blowTotal }));
      for (const c of candles) {
        const vars = { i: c.i + 1, n: total, d: c.kind === 'digit' ? c.d : undefined };
        c.btn.setAttribute('aria-label', t(c.lit ? 'cake.candleLit' : (c.kind === 'digit' ? 'cake.candleDigit' : 'cake.candle'), vars));
      }
    }
    renderCaption();
    renderAria();
    ctx.onLang(() => {
      if (capState.done) capState.titleText = wishText();
      renderCaption();
      renderAria();
    });
    animate(cap, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: 120, easing: EZ.enter });

    /* ---------- gesture hints after a short idle */
    let hintTimer = 0;
    let hintOff = null;
    const clearHint = () => { clearTimeout(hintTimer); hintTimer = 0; if (hintOff) { hintOff(); hintOff = null; } };
    const showHint = (el, kind, delay) => {
      clearHint();
      hintTimer = setTimeout(() => { if (!ctx.signal.aborted) hintOff = ctx.gestureHint(el, kind); }, delay);
    };
    ctx.cleanup(clearHint);

    /* ---------- keyboard: the cake is focused for keyboard users only */
    ctx.listen(document, 'keydown', (e) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) keyboardMode = true;
    }, true);
    ctx.listen(document, 'pointerdown', () => { keyboardMode = false; }, true);
    const nothingFocused = () => !document.activeElement || document.activeElement === document.body;
    const focusHit = () => {
      const a = document.activeElement;
      if ((a && a !== document.body && stage.contains(a)) || (keyboardMode && nothingFocused())) {
        try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
      }
    };
    ctx.listen(hit, 'keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (!e.repeat) lastFreshKey = performance.now();
      else if (phase !== 'light') e.preventDefault(); // a held key must not "click" the next step
    });
    const tryCut = () => {
      if (phase !== 'cut') return;
      phase = 'slicing';
      clearHint();
      if (resolveCut) resolveCut();
    };
    ctx.listen(stage, 'click', (e) => {
      if (phase === 'light') {
        const btn = e.target.closest && e.target.closest('.ck-candle');
        let c = btn ? candles.find((k) => k.btn === btn) : null;
        if (!c || c.lit) c = candles.find((k) => !k.lit);
        if (c && (btn || e.target === hit)) ignite(c);
      } else if (phase === 'cut' && e.target === hit) {
        // only a press that started after the cut was offered (a long blow's release must not cut)
        if (e.detail === 0 ? lastFreshKey < cutArmedAt : lastPress < cutArmedAt) return;
        tryCut();
      }
    });
    ctx.listen(hit, 'pointerdown', () => { lastPress = performance.now(); });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== ' ' && e.key !== 'Enter') || !nothingFocused()) return;
      if (phase !== 'light' && phase !== 'blow' && phase !== 'cut') return;
      e.preventDefault();
      try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
      if (e.repeat) return;
      lastFreshKey = performance.now();
      if (phase === 'light') { const c = candles.find((k) => !k.lit); if (c) ignite(c); } else if (phase === 'blow') hit.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true }));
      else tryCut();
    });

    /* ---------- 1. light the candles */
    function spark(c) {
      if (!c.art || reduced) return;
      const s = h('div', { class: 'ck-spark', attrs: { 'aria-hidden': 'true' } });
      s.innerHTML = SPARK_SVG; // our own art
      const size = Math.max(16, 0.07 * room.cam.k);
      Object.assign(s.style, { left: `${(c.art.wick.x - size / 2).toFixed(1)}px`, top: `${(c.art.wick.y - size / 2).toFixed(1)}px`, width: `${size.toFixed(1)}px`, height: `${size.toFixed(1)}px` });
      smokeWrap.appendChild(s);
      animate(s, [{ opacity: 1, transform: 'scale(0.35)' }, { opacity: 1, transform: 'scale(1)', offset: 0.55 }, { opacity: 0, transform: 'scale(1.15)' }], { duration: 280, easing: 'ease-out' }).then(() => s.remove());
    }
    function flameOn(c, { sputter = false } = {}) {
      c.flame.classList.add('is-lit');
      if (reduced) { animate(c.flame, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, essential: true, fill: 'none' }); return; }
      const frames = sputter
        ? [{ transform: 'scale(0.08)', opacity: 0 }, { transform: 'scale(0.5)', opacity: 0.9, offset: 0.2 }, { transform: 'scale(0.22)', opacity: 0.4, offset: 0.36 }, { transform: 'scale(0.7)', opacity: 1, offset: 0.55 }, { transform: 'scale(0.5)', opacity: 0.7, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }]
        : [{ transform: 'scale(0.06)', opacity: 0.6 }, { transform: 'scale(1)', opacity: 1 }];
      animate(c.fire, frames, { duration: sputter ? 900 : 400, easing: sputter ? 'ease-out' : EZ.settle, fill: 'none' });
    }
    function ignite(c) {
      if (c.lit || phase !== 'light') return;
      if (!ctx.audio.isUnlocked()) ctx.audio.unlock();
      c.lit = true;
      litCount++;
      c.btn.setAttribute('aria-disabled', 'true');
      c.btn.classList.add('is-lit');
      ctx.audio.sfx('light');
      haptic('tick');
      spark(c);
      flameOn(c);
      renderAria();
      clearHint();
      if (litCount >= total) {
        phase = 'wish';
        renderAria();
        if (resolveLit) resolveLit();
      } else {
        subOnly('cake.lightSub', { n: total - litCount, total });
        showHint(candles.find((k) => !k.lit).btn, 'tap', 2600);
      }
    }

    /* ---------- 2. the lamp */
    // An overlay's inline opacity is the truth, set at once; the animation (fill none) only shows the way
    // there. So overlapping fades, a repaint that swaps the pool's element, or a late commit can never
    // leave the room dark.
    const fades = new WeakMap();
    function fadeTo(el, to, ms, easing = 'linear') {
      const run = fades.get(el);
      const from = Number(getComputedStyle(el).opacity);
      if (run) run.cancel();
      el.style.opacity = String(to);
      if (reduced || !ms || !(Math.abs(from - to) > 0.004)) return;
      fades.set(el, el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing, fill: 'none' }));
    }
    function lightsOff() {
      ctx.audio.sfx('ratchet');
      if (ctx.audio.ambience) ctx.audio.ambience(null, { fade: 1.5 });
      fadeTo(darkFull, 0, 0);
      fadeTo(pool.el, 1, 120);
    }
    function dimTo(lit) {
      fadeTo(darkFull, Number((Math.max(0, 1 - lit / Math.max(1, total)) * 0.62).toFixed(3)), 160, 'ease-out');
    }
    function lightsOn() {
      ctx.audio.sfx('ratchet');
      if (ctx.audio.ambience) ctx.audio.ambience('fan', { fade: 1.4 });
      fadeTo(pool.el, 0, 120);
      fadeTo(darkFull, 0, 120);
    }

    /* ---------- 3. blow them out */
    async function blowOut(list) {
      ctx.audio.sfx('whoosh', { duration: 0.4 });
      haptic('pop');
      flamesWrap.classList.remove('is-blowing');
      flamesWrap.style.setProperty('--blow', '0');
      const order = list.slice().sort((a, b) => (b.art ? b.art.wick.y : 0) - (a.art ? a.art.wick.y : 0)); // front first
      let lit = candles.filter((c) => c.lit).length;
      for (const [j, c] of order.entries()) {
        if (j) await ctx.sleep(reduced ? 60 : 80);
        c.lit = false;
        c.btn.classList.remove('is-lit');
        lit--;
        dimTo(lit);
        if (reduced) {
          animate(c.flame, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true, fill: 'none' }).then(() => c.flame.classList.remove('is-lit'));
          continue;
        }
        animate(c.flame, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.25, 0.1)' }], { duration: 140, easing: 'ease-in', fill: 'none' }).then(() => c.flame.classList.remove('is-lit'));
        smoke(c);
      }
      await ctx.sleep(reduced ? 300 : 160);
    }
    function smoke(c) {
      if (!c.art) return;
      const s = h('div', { class: 'ck-smoke', attrs: { 'aria-hidden': 'true' } });
      s.innerHTML = SMOKE_SVG; // our own art
      const hh = 0.19 * room.cam.k * c.art.s;
      const w = hh * 0.4;
      Object.assign(s.style, { left: `${(c.art.wick.x - w / 2).toFixed(1)}px`, top: `${(c.art.wick.y - hh).toFixed(1)}px`, width: `${w.toFixed(1)}px`, height: `${hh.toFixed(1)}px` });
      smokeWrap.appendChild(s);
      for (const p of s.querySelectorAll('path')) animate(p, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
      const drift = c.i % 2 ? -6 : 7;
      animate(s, [{ opacity: 0.95, transform: 'translateY(0)' }, { opacity: 0.85, transform: `translate(${drift * 0.4}px, -14px)`, offset: 0.5 }, { opacity: 0, transform: `translate(${drift}px, -30px)` }], { duration: 1700, easing: 'ease-out' }).then(() => s.remove());
    }
    /** trick-candle: it sputters back to life on its own. */
    function relight(c) {
      c.lit = true;
      c.btn.classList.add('is-lit');
      ctx.audio.sfx('light');
      haptic('tick');
      flameOn(c, { sputter: true });
      dimTo(1);
    }

    /* ---------- 4. the cut */
    function pivotShift() {
      const a = layers.pivot.in;
      const b = layers.pivot.out;
      return { dx: a.x - b.x, dy: a.y - b.y, s: a.s / b.s, ox: b.x, oy: b.y };
    }
    async function cutSlice() {
      ctx.audio.sfx('slice');
      haptic('knock');
      if (reduced) {
        await ctx.veil(() => {
          sliceState = 'out';
          layers.slice.style.visibility = 'hidden';
          layers.sliceOut.style.visibility = 'visible';
        }, PB.rooms.lamp);
        return;
      }
      sliceState = 'moving';
      const { dx, dy, s, ox, oy } = pivotShift();
      const o = layers.sliceOut;
      const lx = ox - parseFloat(o.style.left);
      const ly = oy - parseFloat(o.style.top);
      o.style.transformOrigin = `${lx}px ${ly}px`;
      layers.slice.style.visibility = 'hidden';
      o.style.visibility = 'visible';
      const lift = 0.03 * room.cam.k;
      await animate(o, [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})` },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(${1 + (s - 1) * 0.45})`, offset: 0.55 },
        { transform: 'none' },
      ], { duration: 700, easing: EZ.settle, fill: 'none' });
      sliceState = 'out';
      ctx.audio.sfx('paper');
      haptic('land');
    }
    async function liftPlate() {
      if (reduced) return;
      sliceState = 'lifted';
      plateWrap.style.zIndex = '40';
      const k = room.cam.k;
      plateWrap.style.transform = `translate(${(-0.05 * k).toFixed(1)}px, ${(-0.2 * k).toFixed(1)}px) scale(1.3)`;
      await animate(plateWrap, [{ transform: 'none' }, { transform: plateWrap.style.transform }], { duration: 800, easing: EZ.lift, fill: 'none' });
    }
    async function settlePlate() {
      if (reduced || sliceState !== 'lifted') return;
      const from = plateWrap.style.transform;
      plateWrap.style.transform = 'none';
      await animate(plateWrap, [{ transform: from }, { transform: 'none' }], { duration: 320, easing: EZ.settle, fill: 'none' });
      plateWrap.style.zIndex = '13';
      sliceState = 'out';
    }

    /* ================================================================ run */
    phase = 'light';
    stage.classList.add('is-lighting');
    renderAria();
    focusHit();
    const lit = new Promise((resolve) => { resolveLit = resolve; });
    showHint(candles[0].btn, 'tap', 1800);
    await guard(lit);
    stage.classList.remove('is-lighting');
    if (candleBtns.contains(document.activeElement)) { try { hit.focus({ preventScroll: true }); } catch { /* ignore */ } }
    for (const c of candles) c.btn.tabIndex = -1;
    candleBtns.inert = true;
    candleBtns.setAttribute('aria-hidden', 'true');

    // the lamp clicks off 300 ms after the last candle; the song; make a wish
    await ctx.sleep(300);
    lightsOff();
    ctx.audio.playMusic('birthday', { then: 'theme' });
    setCaption({ eyebrow: 'cake.wishEyebrow', title: 'cake.wishTitle', sub: 'cake.wishSub', vars: { total } });
    await ctx.sleep(reduced ? 200 : 500);

    let loop = null;
    let lastP = 0;
    let maxP = 0;
    const stopLoop = () => { if (loop) { loop.stop(); loop = null; } };
    ctx.cleanup(stopLoop);
    async function holdToBlow(hintDelay) {
      phase = 'blow';
      stage.classList.add('is-holdable');
      renderAria();
      focusHit();
      showHint(anchor, 'hold', hintDelay);
      await holdGesture(hit, {
        ms: BLOW_MS,
        signal: ctx.signal,
        onStart() {
          clearHint();
          if (!reduced) flamesWrap.classList.add('is-blowing');
          lastP = 0;
          maxP = 0;
          stopLoop();
          loop = ctx.audio.blowLoop();
          subOnly('cake.blowing', {});
        },
        onProgress(p) {
          if (p === 0 && lastP > 0) flamesWrap.classList.remove('is-blowing');
          lastP = p;
          maxP = Math.max(maxP, p);
          if (!reduced) flamesWrap.style.setProperty('--blow', p.toFixed(3));
          if (loop) loop.setLevel(p);
        },
        onCancel() {
          flamesWrap.classList.remove('is-blowing');
          flamesWrap.style.setProperty('--blow', '0');
          stopLoop();
          if (maxP < 0.18) { subOnly('cake.wishSub', {}); showHint(anchor, 'hold', 300); } else { subOnly('cake.blowAgain', {}); showHint(anchor, 'hold', 2400); }
        },
      });
      stopLoop();
      clearHint();
      phase = 'blown';
      stage.classList.remove('is-holdable');
      capState = { ...capState, sub: null };
      sub.hidden = true; // the wish is made: no instruction while the smoke rises
      renderAria();
    }
    await holdToBlow(450);
    if (trick) {
      await blowOut(candles.filter((c) => c.lit));
      await ctx.sleep(900);
      const tc = candles[trickAt];
      relight(tc);
      blowTotal = 1;
      stage.dataset.trick = 'relit';
      setCaption({ eyebrow: 'cake.wishEyebrow', title: 'addon.trick-candle.again', sub: 'cake.wishSub', vars: { total: 1 } });
      await holdToBlow(1500);
      delete stage.dataset.trick;
      await blowOut([tc]);
    } else {
      await blowOut(candles.filter((c) => c.lit));
    }
    // 700 ms of dark with the smoke rising, then the lamp clicks back on
    await ctx.sleep(reduced ? 300 : 700);
    lightsOn();
    await ctx.sleep(reduced ? 100 : 300);

    // cut the first slice
    phase = 'cut';
    cutArmedAt = performance.now();
    renderAria();
    setCaption({ eyebrow: null, title: 'cake.cutTitle', sub: 'cake.cutSub', vars: {} });
    focusHit();
    showHint(anchor, 'tap', 900);
    const cut = new Promise((resolve) => { resolveCut = resolve; });
    await guard(cut);
    renderAria();
    await cutSlice();
    await liftPlate();

    // the first slice is theirs
    phase = 'done';
    if (document.activeElement === hit) hit.blur();
    hit.hidden = true;
    renderAria();
    capState = { eyebrow: 'cake.done', title: null, titleText: wishText(), sub: null, done: true, vars: {} };
    setCaption(capState, { wipe: true });
    ctx.audio.sfx('chime', { notes: 3 });
    await ctx.sleep(reduced ? 300 : 1100);
    await ctx.tapAnywhere();
    await settlePlate();
  },
};
