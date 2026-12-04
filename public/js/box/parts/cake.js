/**
 * The paper cake inside the box (film scene 3, builder step 2): a round cake made of 8 slice-boxes
 * on a kraft card board, the way the hand-made explosion boxes do it.
 *
 *   const cake = createCake(THREE, kit, { flavour, age, piped, trick, blank, scope, camera, light, seed });
 *     scope: a stage scope (its tweens drive the verbs; the film passes the world's long-lived scope)
 *     camera: smoke curls face it; light: the world's candle PointLight (driven while flames burn)
 *     Every visible 'random' (crumbs, bead jitter, drips, card fibres) is from fixed seeds: the cake is
 *     the same in the builder's bench, the sender's preview and the recipient's film.
 *   cake.object               origin at the board's bottom centre, stands on y = 0 (put it on the box floor)
 *   cake.candles[i]           { object, wick (cake-local), anchor (Object3D for a DOM button), digit, lit, trick }
 *   cake.hitAnchor            Object3D at the cake's middle (for the whole-cake DOM button)
 *   cake.slice                the front slice-box (a Group): it leaves the cake when cut
 *   cake.update(dt) -> moving (flames flicker while lit, smoke rises, blow spring)
 *   cake.dispose()            its own textures, geometries and materials (never the kit's)
 *
 *   Film verbs
 *     await cake.light(i, { reduced })            a spark at the wick, the flame grows from a dot (400 ms)
 *     cake.blow(v)                                0..1 while held: flames lean away, squash and gutter;
 *                                                 back to 0 and they recover on a spring
 *     await cake.out({ camera, reduced, onEach }) every lit flame goes out, nearest first (80 ms apart),
 *                                                 each with a smoke curl and a glowing wick
 *     await cake.relight(i, { reduced })          the trick candle sputters back
 *     await cake.cutSlice({ plate, reduced })     the front slice slides out 0.18 along its bisector, over
 *                                                 the board edge and onto plate.seat (pattal.js)
 *     cake.settleCut(plate)                       the same, snapped (no animation)
 *     cake.lightLevel                             sum of the lit flames (0..n), drives the candle light
 *     cake.setLightScale(k)                       0..1: how much the flames light the box (a lamp drowns them)
 *
 *   Bench setters (builder workbench, step 2)
 *     await cake.setFlavour('chocolate'|'strawberry'|'vanilla', { animate })   the band slides off and on
 *     cake.setBlank(b)          plain white card with pencil guides (the step isn't valid yet)
 *     cake.setAge(n|null)       number candles for the age, or five spiral candles
 *     await cake.setPiped(text|null, { animate })  the icing line (cake-name), revealed left to right
 *     cake.setTrick(b)          the trick candle's stripe (a sindoor spiral on haldi wax / a haldi stripe)
 *     await cake.demoTrick()    the trick candle's flame: lit, out, popping back, out (~2 s)
 *
 * Every slice's top shares ONE cake-top canvas through planar UVs, so the slice that leaves carries its
 * own part of the piping. Radial faces are printed with sponge layers, the outer faces are the flavour's
 * card, and a scalloped frosting band (drips for vanilla) runs round the top edge.
 *
 * Text goes into the cake only through canvas fillText (paintCakeTop, a plain 2D painter the classic path
 * can reuse); names are never warped or drawn glyph by glyph.
 */
import { makeCanvas, paperCanvas } from '../../three/canvas-tex.js';
import { ensureFont, wrapLines } from '../../three/text.js';
import { makeRandom } from '../../three/random.js';
import { tween, EASE, clamp, damp } from '../../three/motion.js';
import { createFlame, createSmoke } from '../../three/effects.js';
import { candleRow, waxMaterial } from '../../three/parts/candles.js';
import { mergeGeometries } from '../../three/three.js';
import { FONTS } from '../label.js';

/* ------------------------------------------------------------------ dimensions (1 unit = 10 cm) */
export const CAKE = Object.freeze({
  boardR: 0.235,
  boardT: 0.02,
  r: 0.2,
  h: 0.14,
  top: 0.16, // boardT + h
  bandR: 0.203,
  bandH: 0.03,
});
const BOARD_R = CAKE.boardR;
const BOARD_T = CAKE.boardT;
const R = CAKE.r;
const H = CAKE.h;
const TOP_Y = CAKE.top;
const BEVEL = 0.0015;
const ARC_SEG = 8;          // curve segments per 45° slice
const STEP = Math.PI / 4;   // one slice
const GAP = 0.0026;         // each slice-box sits this far out along its bisector: the seams show
const BAND_R = CAKE.bandR;
const BAND_H = CAKE.bandH;
const BEAD_R = 0.007;
const BEAD_RING = 0.191;
const TOPR = 0.207;         // the cake-top canvas covers [-TOPR, TOPR]² of the cake's xz plane
const FRONT = 1;            // the slice that gets cut: the front-right one, its bisector toward the corner
                            // of the box where the leaf plate waits (and toward the camera's side)
const SLICE_OUT = 0.18;
const SMOKE_RISE = 0.8;     // how far a curl rises from the wick (8 cm: up past the walls)
const SMOKE_DRIFT = 0.48;   // how far the breath carries it, at the top
// The cake's 'front' for layout (angle from +z toward +x): the piping reads square to it and the candles
// stand behind it, facing it. The film looks at the cake from about this side (scenes3d/cake.js LAYOUT),
// over the cake toward scene 2's name pop-up; the cut slice (FRONT) sits a little to its right, so it
// cuts through the end of the name.
export const FACE = 0.35;

/** Flavour card colours (DESIGN §2.1) and what the slice-boxes are printed with. */
export const FLAVOURS = Object.freeze({
  chocolate: { card: '#5A3324', piping: '#F2E8D5', text: '#F2E8D5', sponge: '#4B2A1B', crumb: '#2A150C', cream: '#E8D3B6', band: 'scallop' },
  strawberry: { card: '#D97C8A', piping: '#FBF4EE', text: '#FBF4EE', sponge: '#EDB2B3', crumb: '#C97E86', cream: '#FBF4EE', band: 'scallop' },
  vanilla: { card: '#F0E2C0', piping: '#E0A526', text: '#5A3324', sponge: '#EACB8C', crumb: '#C49A52', cream: '#FBF6EC', band: 'drip' },
});
const BLANK = { card: '#F2E8D5', piping: '#F2E8D5', text: '#6E6A64', sponge: '#F2E8D5', crumb: '#D9CFBD', cream: '#F2E8D5', band: 'scallop' };
const PENCIL = 'rgba(110,106,100,0.7)';
const CUT_EDGE = '#D9BC93';
const HALDI = '#E0A526';
const SINDOOR = '#B8361F';
const RAG = '#F2E8D5';

const flavourOf = (f) => (FLAVOURS[f] ? f : 'chocolate');

/** How many candles a cake gets: one number candle per digit of the age (at most 3), or 5 spiral ones. */
export function candleCount(age) {
  return Number.isInteger(age) && age > 0 ? Math.min(3, String(age).length) : 5;
}
/** Which candle is the trick one (the last digit, or the middle spiral candle). */
export function trickCandleIndex(age) {
  const n = candleCount(age);
  return Number.isInteger(age) && age > 0 ? n - 1 : Math.floor(n / 2);
}

/* ------------------------------------------------------------------ painters (plain 2D canvas) */
function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => Math.max(0, Math.min(255, Math.round(k < 0 ? x * (1 + k) : x + (255 - x) * k))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** Lay out the piped lines on the cake top. Returns [{ text, size, y }] in canvas px. */
function pipeLayout(ctx, text, size) {
  const k = size / (2 * TOPR); // px per unit
  const lines = String(text || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 2);
  if (!lines.length) return [];
  const zs = lines.length === 1 ? [0.075] : [0.036, 0.104];       // baselines (cake z, toward the viewer)
  const maxW = lines.length === 1 ? [0.27] : [0.275, 0.245];
  const start = lines.length === 1 ? [0.052] : [0.04, 0.05];
  return lines.map((line, i) => {
    let s = start[i] * k;
    ctx.font = `700 ${Math.round(s)}px ${FONTS.hand}`;
    // shrink to fit (never squash a name): the whole line on one row
    while (s > 0.018 * k && wrapLines(ctx, line, maxW[i] * k).length > 1) { s -= 2; ctx.font = `700 ${Math.round(s)}px ${FONTS.hand}`; }
    while (s > 0.018 * k && ctx.measureText(line).width > maxW[i] * k) { s -= 2; ctx.font = `700 ${Math.round(s)}px ${FONTS.hand}`; }
    return { text: line, size: Math.round(s), y: (0.5 + zs[i] / (2 * TOPR)) * size };
  });
}

/**
 * The cake top: card, pencil guides when blank, and the piped line ('Happy Birthday\nAnanya').
 *   paintCakeTop(ctx, { size, flavour, blank, text, tile, bump, reveal })
 *   tile: a paper canvas to fill with (colour pass); bump: paint the height map instead (grey, raised
 *   piping); reveal: 0..1, a left-to-right mask over the whole painted line (the builder pipes it).
 */
export function paintCakeTop(ctx, { size = 1024, flavour = 'chocolate', blank = false, text = '', tile = null, bump = false, reveal = 1 } = {}) {
  const F = blank ? BLANK : FLAVOURS[flavourOf(flavour)];
  const k = size / (2 * TOPR);
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  if (bump) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
  } else if (tile) {
    const scale = 2;
    for (let y = 0; y < size; y += tile.height * scale) for (let x = 0; x < size; x += tile.width * scale) ctx.drawImage(tile, x, y, tile.width * scale, tile.height * scale);
  } else {
    ctx.fillStyle = F.card;
    ctx.fillRect(0, 0, size, size);
  }
  const cx = size / 2;
  const cy = size / 2;
  if (!blank && !bump) {
    // the slice-boxes' seams: a fine printed crease where two lids meet (colour only: a hairline in a
    // bump map shimmers into a dotted line when it is minified)
    ctx.save();
    ctx.strokeStyle = shade(F.card, -0.3);
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = Math.max(1.4, size / 600);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * STEP - FACE; // a seam, in the canvas frame (the top's UVs are turned to FACE)
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * 0.004 * k, cy + Math.cos(a) * 0.004 * k);
      ctx.lineTo(cx + Math.sin(a) * 0.2 * k, cy + Math.cos(a) * 0.2 * k);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (blank && !bump) {
    // pencil guides: where the slice-boxes meet, and the piping ring
    ctx.strokeStyle = PENCIL;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 9]);
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) * STEP - FACE; // a seam, in the canvas frame (the top's UVs are turned to FACE)
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * 0.012 * k, cy + Math.cos(a) * 0.012 * k);
      ctx.lineTo(cx + Math.sin(a) * 0.196 * k, cy + Math.cos(a) * 0.196 * k);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(cx, cy, 0.172 * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  const rows = text ? pipeLayout(ctx, text, size) : [];
  if (rows.length && reveal > 0) {
    // a left-to-right mask over the whole painted line, never per glyph
    let x0 = size;
    let x1 = 0;
    for (const r of rows) {
      ctx.font = `700 ${r.size}px ${FONTS.hand}`;
      const w = ctx.measureText(r.text).width;
      x0 = Math.min(x0, cx - w / 2);
      x1 = Math.max(x1, cx + w / 2);
    }
    ctx.save();
    if (reveal < 1) {
      ctx.beginPath();
      ctx.rect(0, 0, x0 + (x1 - x0 + 24) * reveal, size);
      ctx.clip();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    for (const r of rows) {
      ctx.font = `700 ${r.size}px ${FONTS.hand}`;
      if (bump) {
        // a bead of icing standing proud of the card: a slightly fat line, its edge barely softened
        ctx.filter = 'blur(0.5px)';
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = Math.max(1, r.size * 0.05);
        ctx.strokeText(r.text, cx, r.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(r.text, cx, r.y);
        ctx.filter = 'none';
      } else if (blank) {
        ctx.fillStyle = PENCIL;
        ctx.fillText(r.text, cx, r.y);
      } else {
        // piped: a hairline edge where the icing meets the card (the bump does the rest), then the line
        ctx.strokeStyle = shade(F.text, -0.3);
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = Math.max(1, size / 1024);
        ctx.strokeText(r.text, cx, r.y);
        ctx.globalAlpha = 1;
        ctx.fillStyle = F.text;
        ctx.fillText(r.text, cx, r.y);
      }
    }
    ctx.restore();
  }
  ctx.restore();
  return rows;
}

/** A radial (cut) face: printed sponge layers. u along the radius (apex -> rim), v up. */
function paintSponge(ctx, { w = 512, h = 256, flavour = 'chocolate', blank = false, rand }) {
  const F = blank ? BLANK : FLAVOURS[flavourOf(flavour)];
  ctx.save();
  ctx.fillStyle = F.sponge;
  ctx.fillRect(0, 0, w, h);
  const skin = Math.round(h * 0.06);   // the top icing skin, in the card colour
  const side = Math.round(w * 0.018);  // the side icing where the slice meets the outer wall
  if (blank) {
    ctx.strokeStyle = PENCIL;
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 8]);
    for (const f of [0.38, 0.68]) { ctx.beginPath(); ctx.moveTo(6, h * f); ctx.lineTo(w - 6, h * f); ctx.stroke(); }
    ctx.setLineDash([]);
  } else {
    // crumb: a printed stipple, darker pores and a few light ones
    for (let i = 0; i < 1600; i++) {
      const x = rand.next() * w;
      const y = skin + rand.next() * (h - skin);
      const r = 0.6 + rand.next() * rand.next() * 2.2;
      ctx.globalAlpha = 0.12 + rand.next() * 0.3;
      ctx.fillStyle = rand.next() < 0.78 ? F.crumb : shade(F.sponge, 0.35);
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.4, r, rand.range(-0.4, 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // two cream layers, slightly uneven like a spread filling
    for (const f of [0.38, 0.68]) {
      const y0 = h * f;
      const th = h * 0.055;
      ctx.fillStyle = F.cream;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= w; x += 16) ctx.lineTo(x, y0 + Math.sin(x * 0.031 + f * 9) * 1.6 + rand.range(-0.8, 0.8));
      for (let x = w; x >= 0; x -= 16) ctx.lineTo(x, y0 + th + Math.sin(x * 0.027 + f * 5) * 1.8 + rand.range(-0.8, 0.8));
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = F.card;
    ctx.fillRect(0, 0, w, skin);
    ctx.fillRect(w - side, 0, side, h);
  }
  // the card's lighter cut core along the slice-box's edges
  ctx.fillStyle = CUT_EDGE;
  ctx.globalAlpha = 0.75;
  ctx.fillRect(0, 0, w, 2);
  ctx.fillRect(w - 2, 0, 2, h);
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** The frosting band round the top edge: scallops (or drips for vanilla). RGBA: transparent below. */
function paintBand(ctx, { w = 1024, h = 64, flavour = 'chocolate', blank = false, tile, rand }) {
  const F = blank ? BLANK : FLAVOURS[flavourOf(flavour)];
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  if (F.band === 'drip') {
    const body = h * 0.34;
    ctx.fillRect(0, 0, w, body);
    const n = 56;
    for (let i = 0; i < n; i++) {
      const x = ((i + rand.range(-0.25, 0.25)) / n) * w;
      const len = body + h * (0.08 + rand.next() * rand.next() * 0.52);
      const rw = (w / n) * (0.22 + rand.next() * 0.16);
      for (const dx of [-w, 0, w]) {
        ctx.beginPath();
        ctx.moveTo(x + dx - rw * 1.9, body - 1);
        ctx.quadraticCurveTo(x + dx - rw, body + 2, x + dx - rw, body + (len - body) * 0.45);
        ctx.lineTo(x + dx - rw, len - rw);
        ctx.arc(x + dx, len - rw, rw, Math.PI, 0, true);
        ctx.lineTo(x + dx + rw, body + (len - body) * 0.45);
        ctx.quadraticCurveTo(x + dx + rw, body + 2, x + dx + rw * 1.9, body - 1);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else {
    const n = 48;
    const body = h * 0.56;
    const r = w / n / 2;
    ctx.fillRect(0, 0, w, body);
    for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.arc(i * 2 * r + r, body - 1, r * 0.98, 0, Math.PI); ctx.fill(); }
  }
  // paper in the piping colour, kept inside the shape
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = F.piping;
  ctx.fillRect(0, 0, w, h);
  if (tile) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = 0.55;
    for (let x = 0; x < w; x += tile.width) ctx.drawImage(tile, x, 0, tile.width, tile.height);
    ctx.globalAlpha = 1;
  }
  if (blank) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PENCIL;
    ctx.fillRect(0, h * 0.56 - 2, w, 1.5);
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ geometry */
/** Positions/normals/uvs of one slice-box, split into top, outer (arc + bottom) and radial faces. */
function sliceFaces(THREE, k) {
  const thc = k * STEP;
  const th0 = thc - STEP / 2;
  const th1 = thc + STEP / 2;
  const ox = Math.sin(thc) * GAP;
  const oz = Math.cos(thc) * GAP;
  const r = R - BEVEL;
  const shape = new THREE.Shape();
  shape.moveTo(ox, -oz);
  for (let j = 0; j <= ARC_SEG; j++) {
    const th = th0 + ((th1 - th0) * j) / ARC_SEG;
    shape.lineTo(ox + Math.sin(th) * r, -(oz + Math.cos(th) * r));
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: H - 2 * BEVEL, steps: 1, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: 0, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, BEVEL);
  geo.rotateX(-Math.PI / 2);      // extrusion -> up; shape y -> -z
  geo.translate(0, BOARD_T, 0);
  const src = geo.index ? geo.toNonIndexed() : geo;
  const P = src.attributes.position;
  const out = { top: { p: [], n: [], uv: [] }, outer: { p: [], n: [], uv: [] }, radial: { p: [], n: [], uv: [] } };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fn = new THREE.Vector3();
  const cf = Math.cos(FACE);
  const sf = Math.sin(FACE);
  // planar UVs in a frame turned to FACE: the canvas's 'down' points at the cake's front (FACE)
  const planar = (x, z) => [0.5 + (x * cf - z * sf) / (2 * TOPR), 0.5 - (x * sf + z * cf) / (2 * TOPR)];
  for (let i = 0; i < P.count; i += 3) {
    a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2);
    e1.subVectors(b, a); e2.subVectors(c, a);
    fn.crossVectors(e1, e2);
    if (fn.lengthSq() < 1e-16) continue;
    fn.normalize();
    let cls;
    if (fn.y > 0.5) cls = 'top';
    else if (fn.y < -0.5) cls = 'outer';
    else {
      const cxm = (a.x + b.x + c.x) / 3 - ox;
      const czm = (a.z + b.z + c.z) / 3 - oz;
      const l = Math.hypot(cxm, czm) || 1;
      cls = (fn.x * cxm + fn.z * czm) / l > 0.6 ? 'outer' : 'radial';
    }
    const o = out[cls];
    for (const v of [a, b, c]) {
      o.p.push(v.x, v.y, v.z);
      const dx = v.x - ox;
      const dz = v.z - oz;
      if (cls === 'top') {
        o.n.push(0, 1, 0);
        o.uv.push(...planar(v.x, v.z));
      } else if (fn.y < -0.5) {
        o.n.push(0, -1, 0);
        o.uv.push(...planar(v.x, v.z));
      } else if (cls === 'outer') {
        let d = Math.atan2(dx, dz) - thc;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(fn.y) > 0.1) o.n.push(fn.x, fn.y, fn.z);
        else { const l = Math.hypot(dx, dz) || 1; o.n.push(dx / l, 0, dz / l); }
        o.uv.push((k + 0.5 + d / STEP) / 8, clamp((v.y - BOARD_T) / H));
      } else {
        o.n.push(fn.x, fn.y, fn.z);
        o.uv.push(clamp(Math.hypot(dx, dz) / R), clamp((v.y - BOARD_T) / H));
      }
    }
  }
  geo.dispose();
  if (src !== geo) src.dispose();
  const make = (o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    return g;
  };
  return { top: make(out.top), outer: make(out.outer), radial: make(out.radial), offset: new THREE.Vector3(ox, 0, oz) };
}

/** The frosting band's piece on slice k: a skirt at BAND_R with a lip folding over the rim. */
function bandPiece(THREE, k, segs = ARC_SEG) {
  const thc = k * STEP;
  const th0 = thc - STEP / 2;
  const ox = Math.sin(thc) * GAP;
  const oz = Math.cos(thc) * GAP;
  const rows = [
    { r: BAND_R, y: TOP_Y - BAND_H, v: 0 },
    { r: BAND_R, y: TOP_Y + 0.0004, v: 0.94 },
    { r: R - 0.006, y: TOP_Y + 0.0016, v: 1 },
  ];
  const p = [];
  const n = [];
  const uv = [];
  for (let j = 0; j <= segs; j++) {
    const th = th0 + (STEP * j) / segs;
    const sx = Math.sin(th);
    const cz = Math.cos(th);
    for (let rI = 0; rI < rows.length; rI++) {
      const row = rows[rI];
      p.push(ox + sx * row.r, row.y, oz + cz * row.r);
      if (rI === 2) n.push(sx * 0.3, 0.95, cz * 0.3); else n.push(sx, 0, cz);
      uv.push((k + j / segs) / 8, row.v);
    }
  }
  const idx = [];
  const W = rows.length;
  for (let j = 0; j < segs; j++) {
    for (let rI = 0; rI < W - 1; rI++) {
      const a = j * W + rI;
      const b = (j + 1) * W + rI;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g.toNonIndexed();
}

const toNonIndexed = (g) => (g.index ? g.toNonIndexed() : g);

/** Merge geometries that share attributes (top/outer/radial of several slices). */
function mergeAll(list) {
  const geos = list.map(toNonIndexed);
  const m = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return m;
}

/* ------------------------------------------------------------------ the part */
export function createCake(THREE, kit, {
  flavour = 'chocolate', age = null, piped = null, trick = false, blank = false,
  scope = null, camera = null, light = null, seed = 1,
} = {}) {
  let cur = { flavour: flavourOf(flavour), blank: !!blank, piped: piped || null, trick: !!trick, age: Number.isInteger(age) && age > 0 ? age : null };
  let cam = camera;
  let candleLight = light;
  let disposed = false;
  const wake = () => { if (scope) scope.start(); };
  const anim = (duration, ease, onUpdate, { delay = 0, signal } = {}) => {
    if (!scope || duration <= 0) { onUpdate(1, 1); return Promise.resolve(); }
    return tween(scope, { duration, delay, ease, onUpdate, signal });
  };

  const object = new THREE.Group();
  object.name = 'cake';

  /* ---------- textures (owned; repainted in place on flavour/blank/text changes) */
  const topC = makeCanvas(1024);
  const bumpC = makeCanvas(512);
  const spongeC = makeCanvas(512, 256);
  const bandC = makeCanvas(1024, 64);
  const tex = (canvas, { srgb = true, repeat = null } = {}) => {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  };
  const topTex = tex(topC.canvas);
  const bumpTex = tex(bumpC.canvas, { srgb: false });
  const spongeTex = tex(spongeC.canvas);
  const bandTex = tex(bandC.canvas, { repeat: [1, 1] });
  bandTex.wrapT = THREE.ClampToEdgeWrapping;
  let cardTex = null;
  const tiles = new Map(); // colour -> paper tile canvas (cheap to keep: 256²)
  const tileFor = (color) => {
    if (!tiles.has(color)) tiles.set(color, paperCanvas({ size: 256, base: color, fibres: 140, fibreLight: 0.07, fibreDark: 0.06, mottle: 0.05, specks: 16, rand: makeRandom(4401 + tiles.size) }));
    return tiles.get(color);
  };

  const env = kit && kit.env;
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, bumpMap: bumpTex, bumpScale: 0.8, roughness: 0.86, envMap: env || null, envMapIntensity: 0.12 });
  const cardMat = new THREE.MeshStandardMaterial({ roughness: 0.85, envMap: env || null, envMapIntensity: 0.12 });
  const spongeMat = new THREE.MeshStandardMaterial({ map: spongeTex, roughness: 0.93, envMap: env || null, envMapIntensity: 0.08 });
  const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide, envMap: env || null, envMapIntensity: 0.12 });
  const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.72, envMap: env || null, envMapIntensity: 0.12 });
  const wickMat = new THREE.MeshStandardMaterial({ color: '#2a211b', roughness: 0.9 });
  const mats = [topMat, cardMat, spongeMat, bandMat, beadMat, wickMat];

  let pipedRows = [];
  let fontWait = null; // a pending 'loadingdone' repaint
  const pipeFont = `700 96px ${FONTS.hand}`;
  function paintTop(reveal = 1) {
    const F = cur.blank ? BLANK : FLAVOURS[cur.flavour];
    const text = cur.piped || '';
    pipedRows = paintCakeTop(topC.ctx, { size: 1024, flavour: cur.flavour, blank: cur.blank, text, tile: tileFor(F.card), reveal });
    paintCakeTop(bumpC.ctx, { size: 512, flavour: cur.flavour, blank: cur.blank, text: cur.blank ? '' : text, bump: true, reveal });
    topTex.needsUpdate = true;
    bumpTex.needsUpdate = true;
  }
  /** Everything at once, synchronously (so no frame ever shows unpainted card). */
  function paintNow({ reveal = 1 } = {}) {
    const F = cur.blank ? BLANK : FLAVOURS[cur.flavour];
    const tile = tileFor(F.card);
    paintTop(reveal);
    paintSponge(spongeC.ctx, { flavour: cur.flavour, blank: cur.blank, rand: makeRandom(5501) });
    paintBand(bandC.ctx, { flavour: cur.flavour, blank: cur.blank, tile: tileFor(F.piping), rand: makeRandom(6607) });
    if (!cardTex || cardTex.image !== tile) {
      if (cardTex) cardTex.dispose();
      cardTex = tex(tile, { repeat: [9, 1] });
      cardMat.map = cardTex;
      cardMat.needsUpdate = true;
    }
    beadMat.color.set(F.piping);
    spongeTex.needsUpdate = true;
    bandTex.needsUpdate = true;
    wake();
  }
  /** Paint now, then again once the icing face (Kalam 700) has loaded, if it hadn't. */
  async function paintAll({ reveal = 1 } = {}) {
    paintNow({ reveal });
    const text = cur.piped || '';
    if (!text || !document.fonts || !document.fonts.check) return;
    if (document.fonts.check(pipeFont, text)) return;
    await ensureFont(pipeFont, text);
    if (disposed) return;
    paintTop(reveal);
    wake();
    // still not there (the 2.5 s timeout path): repaint once when it lands
    if (!document.fonts.check(pipeFont, text) && !fontWait) {
      fontWait = () => {
        document.fonts.removeEventListener('loadingdone', fontWait);
        fontWait = null;
        if (!disposed) { paintTop(1); wake(); }
      };
      document.fonts.addEventListener('loadingdone', fontWait);
    }
  }

  /* ---------- the board */
  const boardGeo = new THREE.CylinderGeometry(BOARD_R, BOARD_R, BOARD_T, 64, 1, false);
  boardGeo.translate(0, BOARD_T / 2, 0);
  boardGeo.groups = boardGeo.groups.filter((g) => g.materialIndex !== 2); // the underside is never seen: one draw less
  const board = new THREE.Mesh(boardGeo, [kit.cutEdge, kit.kraft, kit.kraft]);
  board.castShadow = false; // 2 mm of card: its shadow would be a hairline (§6.8 small things cast none)
  board.receiveShadow = true;
  object.add(board);

  /* ---------- the eight slice-boxes: seven stay (one mesh), the front one is its own group */
  const faces = [];
  for (let k = 0; k < 8; k++) faces.push(sliceFaces(THREE, k));
  const bodyGeo = mergeGeometries([
    mergeAll(faces.filter((_, k) => k !== FRONT).map((f) => f.top)),
    mergeAll(faces.filter((_, k) => k !== FRONT).map((f) => f.outer)),
    mergeAll(faces.filter((_, k) => k !== FRONT).map((f) => f.radial)),
  ], true);
  // the slice's own origin: its footprint centroid on the board, so it can turn about itself
  const alpha = STEP / 2;
  const centroidR = ((2 / 3) * R * Math.sin(alpha)) / alpha;
  const sliceHome = new THREE.Vector3(Math.sin(FRONT * STEP) * (centroidR + GAP), BOARD_T, Math.cos(FRONT * STEP) * (centroidR + GAP));
  const sf = faces[FRONT];
  const sliceGeo = mergeGeometries([toNonIndexed(sf.top), toNonIndexed(sf.outer), toNonIndexed(sf.radial)], true);
  sliceGeo.translate(-sliceHome.x, -sliceHome.y, -sliceHome.z);
  for (let k = 0; k < 8; k++) if (k !== FRONT) { faces[k].top.dispose(); faces[k].outer.dispose(); faces[k].radial.dispose(); }
  sf.top.dispose(); sf.outer.dispose(); sf.radial.dispose();

  const body = new THREE.Group();
  body.name = 'cake-body';
  const bodyMesh = new THREE.Mesh(bodyGeo, [topMat, cardMat, spongeMat]);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  body.add(bodyMesh);
  object.add(body);

  const slice = new THREE.Group();
  slice.name = 'cake-slice';
  const sliceMesh = new THREE.Mesh(sliceGeo, [topMat, cardMat, spongeMat]);
  sliceMesh.castShadow = true;
  sliceMesh.receiveShadow = true;
  slice.add(sliceMesh);
  slice.position.copy(sliceHome);
  object.add(slice);

  /* ---------- the frosting band (separate meshes: the builder slides it off and on) */
  const bandBodyGeo = mergeAll([0, 1, 2, 3, 4, 5, 6, 7].filter((k) => k !== FRONT).map((k) => bandPiece(THREE, k)));
  const bandSliceGeo = bandPiece(THREE, FRONT);
  bandSliceGeo.translate(-sliceHome.x, -sliceHome.y, -sliceHome.z);
  const bandBody = new THREE.Mesh(bandBodyGeo, bandMat);
  const bandSlice = new THREE.Mesh(bandSliceGeo, bandMat);
  bandBody.receiveShadow = bandSlice.receiveShadow = true;
  body.add(bandBody);
  slice.add(bandSlice);

  /* ---------- piped beads round the rim (instanced; the slice carries its five) */
  const beadGeo = new THREE.SphereGeometry(BEAD_R, 10, 7); // ~3 px on a phone: 140 triangles each is plenty
  beadGeo.scale(1, 0.78, 1);
  const beadsBody = new THREE.InstancedMesh(beadGeo, beadMat, 36); // 35 round the rim + one where the slices meet
  const beadsSlice = new THREE.InstancedMesh(beadGeo, beadMat, 5);
  beadsBody.receiveShadow = beadsSlice.receiveShadow = true;
  {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const br = makeRandom(7717);
    let nb = 0;
    let ns = 0;
    for (let k = 0; k < 8; k++) {
      const thc = k * STEP;
      for (let j = 0; j < 5; j++) {
        const th = thc + (j - 2) * (STEP / 5);
        const rr = BEAD_RING + br.range(-0.0012, 0.0012);
        p.set(Math.sin(thc) * GAP + Math.sin(th) * rr, TOP_Y + BEAD_R * 0.42, Math.cos(thc) * GAP + Math.cos(th) * rr);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), br.range(0, Math.PI));
        s.setScalar(br.range(0.88, 1.08));
        if (k === FRONT) { p.sub(sliceHome); m.compose(p, q, s); beadsSlice.setMatrixAt(ns++, m); } else { m.compose(p, q, s); beadsBody.setMatrixAt(nb++, m); }
      }
    }
    // the eight slice-boxes' tips meet in a little star-shaped gap: a piped bead sits on it, as a baker
    // finishes the middle of a cake
    p.set(0, TOP_Y + BEAD_R * 0.5, 0);
    q.identity();
    s.set(1.5, 1.2, 1.5);
    m.compose(p, q, s);
    beadsBody.setMatrixAt(nb++, m);
    beadsBody.instanceMatrix.needsUpdate = true;
    beadsSlice.instanceMatrix.needsUpdate = true;
  }
  body.add(beadsBody);
  slice.add(beadsSlice);

  /* ---------- candles, flames, embers, smoke */
  const candleGroup = new THREE.Group();
  candleGroup.name = 'candles';
  object.add(candleGroup);
  const emberGeo = new THREE.SphereGeometry(0.0026, 8, 6);
  const smoke = createSmoke(THREE, { maxPuffs: 6, seed: seed + 5, opacity: 0.42 });
  object.add(smoke.object);
  let row = null;
  let wicks = null;
  const candles = [];
  const trickIndex = () => (candles.length ? (candles[0].digit != null ? candles.length - 1 : Math.floor(candles.length / 2)) : -1);

  function buildCandles() {
    for (const c of candles.splice(0)) {
      c.flame.dispose();
      c.ember.material.dispose();
      c.ember.removeFromParent();
      c.anchor.removeFromParent();
      c.object.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      if (c.material && c.material !== wickMat) c.material.dispose();
    }
    if (wicks) { wicks.geometry.dispose(); wicks.removeFromParent(); wicks = null; }
    if (row) { row.object.removeFromParent(); row = null; }
    const age = cur.age;
    const isDigits = Number.isInteger(age) && age > 0;
    const n = isDigits ? Math.min(3, String(age).length) : 5;
    const height = 0.1;
    const materials = [];
    for (let i = 0; i < n; i++) {
      if (isDigits) materials.push(waxMaterial(THREE, HALDI, { tipFrom: height * 0.74, tipTo: height * 1.04, stripeMode: 'diagonal', stripeFreq: 58 }));
      else materials.push(waxMaterial(THREE, RAG, { tipFrom: height * 0.66, tipTo: height * 0.9, stripe: SINDOOR, stripeMode: 'helix', stripeFreq: 52 }));
    }
    row = candleRow(THREE, isDigits ? age : null, {
      height, gap: 0.012, materials, wickMaterial: wickMat,
      spiral: { count: 5, radius: 0.138, from: (250 * Math.PI) / 180, to: (110 * Math.PI) / 180 },
    });
    const back = isDigits ? 0.072 : 0;
    row.object.position.set(-Math.sin(FACE) * back, TOP_Y - 0.002, -Math.cos(FACE) * back);
    row.object.rotation.y = FACE;
    row.object.updateMatrix();
    candleGroup.add(row.object);
    // every wick of the row in one mesh (one draw call; they never move)
    row.object.updateMatrixWorld(true);
    const rowInv = new THREE.Matrix4().copy(row.object.matrixWorld).invert();
    const wickGeos = row.candles.map((rc) => rc.wickMesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(rowInv, rc.wickMesh.matrixWorld)));
    for (const rc of row.candles) { rc.wickMesh.removeFromParent(); rc.wickMesh.geometry.dispose(); }
    wicks = new THREE.Mesh(mergeAll(wickGeos), wickMat);
    wicks.name = 'wicks';
    row.object.add(wicks);
    row.candles.forEach((rc, i) => {
      const wick = rc.wick.clone().applyMatrix4(row.object.matrix);
      const flame = createFlame(THREE, { height: isDigits ? 0.054 : 0.046, seed: seed * 13 + i * 7 + 1 });
      flame.object.position.copy(wick).y -= 0.004;
      candleGroup.add(flame.object);
      const ember = new THREE.Mesh(emberGeo, new THREE.MeshBasicMaterial({ color: '#FF7A2E', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      ember.position.copy(wick).y -= 0.006;
      ember.visible = false;
      candleGroup.add(ember);
      const anchor = new THREE.Object3D();
      anchor.position.copy(rc.object.position).setY(rc.height * 0.52 + 0.002).applyMatrix4(row.object.matrix);
      candleGroup.add(anchor);
      rc.mesh.castShadow = false; // a 1 cm candle's shadow is a scrap (§6.8): the cake top keeps the light
      candles.push({
        object: rc.object, mesh: rc.mesh, material: rc.material, digit: rc.digit, height: rc.height,
        wick, flame, ember, anchor,
        lit: false, glow: 0, emberT: 0,
        side: Math.abs(rc.object.position.x) < 0.01 ? 0 : Math.sign(rc.object.position.x), // left/right as seen from the front
        trick: false,
      });
    });
    applyTrick();
    wake();
  }
  function applyTrick() {
    const ti = trickIndex();
    candles.forEach((c, i) => {
      c.trick = cur.trick && i === ti;
      const isDigit = c.digit != null;
      // the trick candle is the striped one: a sindoor spiral on haldi wax (a haldi stripe on rag
      // disappears under the warm lamp, so among the spiral candles it is the haldi one)
      if (isDigit) c.material.userData.setStripe(c.trick ? SINDOOR : null);
      else { c.material.color.set(c.trick ? HALDI : RAG); c.material.userData.setStripe(SINDOOR); }
    });
    wake();
  }
  buildCandles();

  const hitAnchor = new THREE.Object3D();
  hitAnchor.position.set(0, TOP_Y * 0.72, 0.02);
  object.add(hitAnchor);

  /* ---------- blowing: a level that follows the hold, and springs back when let go */
  const blowS = { x: 0, v: 0, target: 0, holding: false, active: false };
  function applyBlow() {
    const x = blowS.x;
    for (const c of candles) {
      if (!c.lit) continue;
      if (c.flame.calm) { c.flame.alpha = 1 - 0.35 * clamp(x, 0, 1); continue; }
      // DESIGN §4.5: lean.y = -0.3v, lean.x ±0.15v by side. The flame shader bends in flame widths, so the
      // sideways part is scaled up (x4) to read at phone size; the ratio between the two is kept.
      c.flame.lean.y = -0.3 * x;
      c.flame.lean.x = (c.side || (candles.length > 1 ? 0 : 0.4)) * 0.15 * 4 * x;
      c.flame.gutter = clamp(x, 0, 1);
    }
  }

  /* ---------- the candle light (the world's PointLight: one fixed rig) */
  const lightPos = new THREE.Vector3();
  let clock = 0;
  let lightOn = false;
  let lightHome = null; // the light's own reach ({ distance, decay }), given back when the last flame is out
  // The point light casts no shadow, so its reach stands in for the inner walls: while a flame burns it
  // falls to nothing at the walls (a 0.66 cut-off with decay 2 from just over the wicks), so the opened
  // panels outside the box stay dark when the lamp is off. Distance and decay are uniforms: changing them
  // never recompiles a shader. Per lit flame: DESIGN §2.4 starts at 0.6 for the room-sized light; this
  // close and this contained, ~0.38 for one flame gives a warm pool on the cake top that fades up the inner
  // walls; more flames add less and less (a cluster of tiny flames is not five lamps: a pale card top
  // under five of them would burn out to white).
  const LIGHT_ONE_FLAME = 0.38;
  let lightScale = 1; // the room's lamp drowns the flames: the film turns this down while the lamp is on
  const LIGHT_REACH = 0.66;
  const LIGHT_DECAY = 2;
  const LIGHT_ABOVE = 0.1; // over the wick tips: the cake top is lit evenly, not blown out under one spot
  function containLight(on) {
    if (!candleLight) return;
    if (on && !lightHome) {
      lightHome = { distance: candleLight.distance, decay: candleLight.decay };
      candleLight.distance = LIGHT_REACH;
      candleLight.decay = LIGHT_DECAY;
    } else if (!on && lightHome) {
      candleLight.distance = lightHome.distance;
      candleLight.decay = lightHome.decay;
      lightHome = null;
    }
  }
  function driveLight() {
    if (!candleLight) return;
    let level = 0;
    let calm = true;
    for (const c of candles) {
      const f = c.flame;
      if (f.intensity <= 0.001 || f.alpha <= 0.001) continue;
      level += Math.min(1, f.intensity) * f.alpha * (1 - 0.45 * f.gutter);
      if (!f.calm) calm = false;
    }
    if (level <= 0 && !lightOn) return;
    lightOn = level > 0;
    if (!lightOn) { candleLight.intensity = 0; containLight(false); return; }
    containLight(true);
    const amp = calm ? 0.02 : 0.08;
    const flick = 1 + amp * (0.6 * Math.sin(clock * Math.PI * 2 * 7) + 0.4 * Math.sin(clock * Math.PI * 2 * 11 + 1.3));
    candleLight.intensity = LIGHT_ONE_FLAME * Math.sqrt(level) * flick * lightScale;
    // over the middle of the flames: lights the cake top and the inner walls, nothing outside them
    if (candles.length) {
      lightPos.set(0, 0, 0);
      for (const c of candles) lightPos.add(c.wick);
      lightPos.divideScalar(candles.length);
      lightPos.y += LIGHT_ABOVE;
      object.updateWorldMatrix(true, false);
      candleLight.position.copy(object.localToWorld(lightPos));
    }
  }

  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  function wickWorld(c, out = new THREE.Vector3()) {
    object.updateWorldMatrix(true, false);
    return out.copy(c.wick).applyMatrix4(object.matrixWorld);
  }

  /* ---------- the cut */
  let isCut = false;
  const YAW_ON_PLATE = 0.55; // turned on the plate, so one cut face (the sponge layers) faces the viewer
  const SEAT_SHIFT = 0.024; // the slice's centroid sits this far toward its arc: the tip stays off the rim
  function seatPose(plate) {
    plate.seat.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    plate.seat.matrixWorld.decompose(pos, quat, tmpV2);
    quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW_ON_PLATE));
    pos.add(seatOffset(quat));
    return { pos, quat };
  }
  /** The slice's centroid shift on the plate (world), along its bisector in the given orientation. */
  function seatOffset(quat) {
    const thc = FRONT * STEP;
    return new THREE.Vector3(Math.sin(thc), 0, Math.cos(thc)).multiplyScalar(-SEAT_SHIFT).applyQuaternion(quat);
  }
  function seatLocal(obj) {
    const thc = FRONT * STEP;
    obj.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), YAW_ON_PLATE);
    obj.position.set(Math.sin(thc), 0, Math.cos(thc)).multiplyScalar(-SEAT_SHIFT).applyQuaternion(obj.quaternion);
  }
  function setWorldPose(obj, pos, quat) {
    const parent = obj.parent;
    parent.updateWorldMatrix(true, false);
    const pq = new THREE.Quaternion();
    parent.matrixWorld.decompose(tmpV, pq, tmpV2);
    obj.position.copy(parent.worldToLocal(pos.clone()));
    obj.quaternion.copy(pq.invert().multiply(quat));
  }

  let paintedOnce = paintAll();

  const cake = {
    object,
    body,
    slice,
    board,
    candles,
    hitAnchor,
    get flavour() { return cur.flavour; },
    get trickIndex() { return cur.trick ? trickIndex() : -1; },
    get isCut() { return isCut; },
    get litCount() { return candles.filter((c) => c.lit).length; },
    get lightLevel() { let s = 0; for (const c of candles) s += Math.min(1, c.flame.intensity) * c.flame.alpha; return s; },
    /** Resolves once the canvases are painted (the piped line waits for its font). */
    ready: () => paintedOnce,
    setCamera(c) { cam = c; },
    setLight(l) { if (candleLight && candleLight !== l) { candleLight.intensity = 0; containLight(false); } lightOn = false; candleLight = l; },
    setScope(s) { scope = s; },
    wickWorld: (i, out) => wickWorld(candles[i], out),

    /* ---- film verbs */
    async light(i, { reduced = false } = {}) {
      const c = candles[i];
      if (!c || c.lit) return;
      c.lit = true;
      const f = c.flame;
      f.calm = reduced;
      f.gutter = 0;
      f.lean.x = f.lean.y = 0;
      c.emberT = 0;
      c.ember.visible = false;
      wake();
      if (reduced) {
        f.intensity = 1;
        f.alpha = 0;
        await anim(300, EASE.linear, (e) => { f.alpha = e; c.glow = e; });
      } else {
        f.alpha = 1;
        f.intensity = 0.06;
        f.spark();
        await anim(400, EASE.outCubic, (e) => { f.intensity = 0.06 + 0.94 * e; c.glow = e; });
      }
    },
    blow(v) {
      blowS.target = clamp(v, 0, 1);
      blowS.holding = v > 0;
      wake();
    },
    /** Put every lit flame out, nearest to the camera first. Resolves when the last is out. */
    async out({ camera: c0 = null, reduced = false, stagger = 80, onEach = null, only = null, toward = null } = {}) {
      const camNow = c0 || cam;
      const list = candles.map((c, i) => i).filter((i) => candles[i].lit && (only == null || only.includes(i)));
      if (camNow) {
        const cp = camNow.getWorldPosition(new THREE.Vector3());
        list.sort((a, b) => wickWorld(candles[a], tmpV).distanceTo(cp) - wickWorld(candles[b], tmpV2).distanceTo(cp));
      } else list.sort((a, b) => candles[b].wick.z - candles[a].wick.z);
      await Promise.all(list.map((i, n) => {
        const c = candles[i];
        const f = c.flame;
        const from = f.intensity;
        const fromA = f.alpha;
        let started = false;
        const start = () => {
          if (started) return;
          started = true;
          c.lit = false;
          if (!reduced) {
            // the curl rises and the breath that blew the flame out carries it on, away from whoever blew:
            // toward `toward` when given (the film: the name pop-up standing behind the cake)
            const at = wickWorld(c, new THREE.Vector3());
            const drift = { x: 0, z: 0 };
            const from = toward ? null : (camNow ? camNow.getWorldPosition(new THREE.Vector3()) : null);
            const away = toward ? new THREE.Vector2(toward.x - at.x, toward.z - at.z) : from ? new THREE.Vector2(at.x - from.x, at.z - from.z) : new THREE.Vector2();
            if (away.lengthSq() > 1e-8) { away.normalize().multiplyScalar(SMOKE_DRIFT); drift.x = away.x; drift.z = away.y; }
            // a blown wick's smoke leaves fast, then hangs: it is up past the name within the dark
            smoke.puff(at, { life: 3.6, height: SMOKE_RISE, drift, width: 1.7, rise: 0.22 });
            c.emberT = 1;
            c.ember.visible = true;
          }
          if (onEach) { try { onEach(i, n); } catch (err) { console.error(err); } }
        };
        return anim(reduced ? 300 : 170, reduced ? EASE.linear : EASE.inQuad, (e) => {
          start();
          if (reduced) { f.alpha = fromA * (1 - e); } else { f.intensity = from * (1 - e); }
          c.glow = 1 - e;
        }, { delay: n * stagger }).then(() => { start(); f.intensity = 0; f.alpha = 1; f.gutter = 0; f.lean.x = f.lean.y = 0; c.glow = 0; });
      }));
      blowS.x = blowS.v = blowS.target = 0;
      blowS.holding = false;
      wake();
    },
    /** The trick candle sputters back: a guttering flame (0 -> 0.6), then it steadies (-> 1). */
    async relight(i, { reduced = false } = {}) {
      const c = candles[i];
      if (!c || c.lit) return;
      c.lit = true;
      const f = c.flame;
      f.calm = reduced;
      f.lean.x = f.lean.y = 0;
      wake();
      if (reduced) {
        f.intensity = 1; f.gutter = 0; f.alpha = 0;
        await anim(300, EASE.linear, (e) => { f.alpha = e; c.glow = e; });
        return;
      }
      f.alpha = 1;
      f.gutter = 0.8;
      f.intensity = 0.02;
      await anim(460, EASE.outCubic, (e) => { f.intensity = 0.02 + 0.58 * e; c.glow = 0.6 * e; });
      await anim(380, EASE.inOutQuad, (e) => { f.intensity = 0.6 + 0.4 * e; f.gutter = 0.8 * (1 - e); c.glow = 0.6 + 0.4 * e; });
    },
    /** The front slice-box slides out, over the board edge and onto the plate (pattal.js seat). */
    async cutSlice({ plate, reduced = false, onSettle = null, signal } = {}) {
      if (isCut || !plate) return;
      isCut = true;
      if (reduced || !scope) { cake.settleCut(plate); if (onSettle) onSettle(); return; }
      wake();
      const home = slice.position.clone();
      const dir = new THREE.Vector3(Math.sin(FRONT * STEP), 0, Math.cos(FRONT * STEP));
      await anim(700, EASE.settle, (e) => { slice.position.copy(home).addScaledVector(dir, SLICE_OUT * e); }, { signal });
      // lift over the board's edge and settle onto the leaf plate
      slice.updateWorldMatrix(true, false);
      const fromPos = new THREE.Vector3();
      const fromQuat = new THREE.Quaternion();
      slice.matrixWorld.decompose(fromPos, fromQuat, tmpV2);
      const q = new THREE.Quaternion();
      const p = new THREE.Vector3();
      await anim(420, EASE.inOutCubic, (e) => {
        const to = seatPose(plate);
        p.lerpVectors(fromPos, to.pos, e);
        p.y += 0.02 * Math.sin(Math.min(1, e * 1.25) * Math.PI);
        q.slerpQuaternions(fromQuat, to.quat, e);
        setWorldPose(slice, p, q);
      }, { signal });
      plate.seat.add(slice);
      seatLocal(slice);
      if (onSettle) onSettle();
      wake();
    },
    settleCut(plate) {
      isCut = true;
      if (!plate) return;
      plate.seat.add(slice);
      seatLocal(slice);
      wake();
    },
    /** Snap every flame on or off (no animation): settle(), reduced-motion veils. */
    snapLit(on) {
      for (const c of candles) {
        c.lit = !!on;
        c.flame.intensity = on ? 1 : 0;
        c.flame.alpha = 1;
        c.flame.gutter = 0;
        c.flame.lean.x = c.flame.lean.y = 0;
        c.glow = on ? 1 : 0;
        c.emberT = 0;
        c.ember.visible = false;
      }
      smoke.clear();
      blowS.x = blowS.v = blowS.target = 0;
      wake();
    },
    setCalm(b) { for (const c of candles) c.flame.calm = !!b; },
    /** How much the flames light the box (0..1): low while a lamp lights the room, 1 in the dark. */
    setLightScale(k) { lightScale = clamp(k, 0, 1); wake(); },
    /** For precompiling: keep the flames in the draw list while unlit. */
    setCompileVisible(b) { for (const c of candles) { c.flame.forceVisible = b; c.ember.visible = b || c.emberT > 0; } },

    /* ---- bench setters */
    async setFlavour(next, { animate = false, signal } = {}) {
      const f = flavourOf(next);
      if (f === cur.flavour) return;
      if (!animate || !scope) { cur.flavour = f; await paintAll(); return; }
      const drop = H - BAND_H;
      await anim(400, EASE.inCubic, (e) => { bandBody.position.y = bandSlice.position.y = -drop * e; beadsBody.visible = beadsSlice.visible = e < 0.5; }, { signal });
      cur.flavour = f;
      await paintAll();
      await anim(400, EASE.settle, (e) => { bandBody.position.y = bandSlice.position.y = -drop * (1 - e); beadsBody.visible = beadsSlice.visible = e > 0.5; }, { signal });
    },
    async setBlank(b) {
      if (!!b === cur.blank) return;
      cur.blank = !!b;
      await paintAll();
    },
    setAge(n) {
      const a = Number.isInteger(n) && n > 0 ? n : null;
      if (a === cur.age) return;
      cur.age = a;
      buildCandles();
    },
    async setPiped(text, { animate = false, duration = 1200, signal } = {}) {
      const t = text ? String(text) : null;
      if (t === cur.piped) return;
      cur.piped = t;
      if (!t || !animate || !scope) { await paintAll(); return; }
      await paintAll({ reveal: 0 });
      // ~12 repaints over the reveal (each one re-uploads the 1024² top), not one per frame
      let last = -1;
      await anim(duration, EASE.inOutQuad, (e) => {
        const step = Math.round(e * 12);
        if (step === last) return;
        last = step;
        paintTop(step / 12);
      }, { signal });
    },
    setTrick(b) { cur.trick = !!b; applyTrick(); },
    /** The trick candle's only flame in the builder: lit, out with a curl of smoke, back, out (~2 s). */
    async demoTrick({ reduced = false } = {}) {
      const i = trickIndex();
      if (i < 0) return;
      await cake.light(i, { reduced });
      await anim(520, EASE.linear, () => {});
      await cake.out({ only: [i], reduced });
      await anim(260, EASE.linear, () => {});
      await cake.relight(i, { reduced });
      await anim(420, EASE.linear, () => {});
      await cake.out({ only: [i], reduced });
    },

    update(dt) {
      if (disposed) return false;
      clock += dt;
      let moving = false;
      // blow level: follows the hold closely; let go and it springs back (a little past upright)
      if (blowS.holding) {
        blowS.x = damp(blowS.x, blowS.target, 22, dt);
        blowS.v = 0;
        moving = true;
      } else if (Math.abs(blowS.x) > 0.0005 || Math.abs(blowS.v) > 0.0005) {
        const w = 9;
        const z = 0.32;
        const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
        const h = dt / steps;
        for (let s = 0; s < steps; s++) { blowS.v += (-w * w * blowS.x - 2 * z * w * blowS.v) * h; blowS.x += blowS.v * h; }
        moving = true;
      } else { blowS.x = 0; blowS.v = 0; }
      const wasActive = blowS.active;
      blowS.active = blowS.holding || Math.abs(blowS.x) > 0.0005 || Math.abs(blowS.v) > 0.0005;
      if (blowS.active || wasActive) applyBlow();
      for (const c of candles) {
        const lit = c.flame.update(dt);
        if (lit) moving = true;
        const flick = c.flame.calm ? 1 : 0.85 + 0.15 * Math.sin(clock * 21 + c.wick.x * 300);
        c.material.userData.setGlow(c.glow * 0.3 * flick * (1 - 0.5 * c.flame.gutter));
        if (c.emberT > 0) {
          c.emberT = Math.max(0, c.emberT - dt / 1.3);
          c.ember.material.opacity = c.emberT * (0.75 + 0.25 * Math.sin(clock * 30 + c.wick.x * 500));
          c.ember.visible = c.emberT > 0.01;
          moving = true;
        }
      }
      if (smoke.update(dt, cam)) moving = true;
      driveLight();
      return moving;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (fontWait && document.fonts) document.fonts.removeEventListener('loadingdone', fontWait);
      for (const c of candles) {
        c.flame.dispose();
        c.ember.material.dispose();
        c.object.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
        if (c.material) c.material.dispose();
      }
      candles.length = 0;
      if (wicks) { wicks.geometry.dispose(); wicks = null; }
      smoke.dispose();
      emberGeo.dispose();
      boardGeo.dispose();
      bodyGeo.dispose();
      sliceGeo.dispose();
      bandBodyGeo.dispose();
      bandSliceGeo.dispose();
      beadGeo.dispose();
      beadsBody.dispose();
      beadsSlice.dispose();
      for (const t of [topTex, bumpTex, spongeTex, bandTex, cardTex]) if (t) t.dispose();
      for (const m of mats) m.dispose();
      if (candleLight) { candleLight.intensity = 0; containLight(false); }
      object.removeFromParent();
      slice.removeFromParent();
    },
  };
  return cake;
}
