/**
 * The inland letter (DESIGN §2.3, §4.8, §6.5): a kraft pocket glued to the box's inner south panel, holding
 * a folded inland letter in inland blue: a printed hairline frame, perforated tear strips along three edges,
 * crease lines, and "To: {name}" in ballpoint on the address side. No seal, no postal marks.
 *
 *   const letter = await createInland(THREE, kit, { to, toPrefix, petals, rand, tier, scope, floorAt, onShadow });
 *   mountInland(THREE, box, letter, { layer: 2, side: 0 });   // glued to that wall panel's inner face
 *   fw.keep('inland', letter);                                 // update(dt) runs every frame
 *
 * Part coordinates (the "deck"): the panel's face is y = 0; x runs along the hinge (world x once the wall
 * lies open); z runs from the hinge (0) toward the panel's free edge (toward the viewer, once open). The part
 * is the panel's child, so the wall's fall carries it.
 *
 * Film verbs. Each returns a Promise that resolves when the paper has come to rest; motion is wall-clock
 * driven from update(), and a timer finishes it if frames stop (hidden tab, lost context).
 *   slideOut({ duration })        the folded letter slides out of the pocket toward the panel's free edge
 *   tear(i, { duration })         strip i (0 left, 1 near, 2 right) peels off with a curl (a CPU bend) and
 *                                 drops beside the letter; the first tear lets the petals slip out
 *   unfold({ duration, onLand })  the sheet opens on its two folds, far panel first (EASE.hinge)
 *   rise(camera, { rect, size, duration })   the open sheet lifts off the panel to face the camera, so that
 *                                 it projects exactly onto `rect` (CSS px of a `size` canvas)
 *   sheetRect(camera, size)       the open sheet's projected rect { left, top, width, height } (CSS px)
 *   place(camera, rect, size)     the reading pose at once (resize, reduced motion)
 *   lower({ duration })           back onto the panel, lying open
 *   settleOpen()                  the finished state at once: open on the panel, strips and petals at rest
 *   reset()                       folded in its pocket again
 * Bench setters (the builder's workbench): await setText(body, { greeting, signoff, signature }) (the canvas
 *   copy on the inside; '' clears it), await setTo(name, { prefix }), await setPetals(on) (the flecked paper;
 *   the petals themselves come out at the first tear), await dropPetals() (bench: six petals drop onto the
 *   pocket's mouth one by one), await setBlank(b) (pencil frame, no address).
 * Also: showSheet(b), shrink() (the inside repainted at 512 px wide after the scene), paperURL() (a blob URL of
 *   the inside paper, for the DOM reading sheet), forCompile(on) (everything visible for a precompile),
 *   anchors.packet / anchors.sheet, petalsOn, phase, update(dt) -> moving, dispose() (own textures, materials
 *   and geometries; never the kit's).
 *
 * 2D painters (exported, no Three.js): inlandPaperTile, paintInlandPaper, paintInlandInside, letterLayout,
 * paintInlandOutside. User text (the letter, the names) is drawn only with canvas fillText, whole lines
 * (three/text.js wrapLines), never per glyph and never as HTML.
 */
import { makeCanvas, paperCanvas, greyFrom } from '../../three/canvas-tex.js';
import { ensureFont, wrapLines } from '../../three/text.js';
import { makeRandom } from '../../three/random.js';
import { createFlutter } from '../../three/effects.js';
import { EASE, clamp, lerp, smoothstep, fixedStep } from '../../three/motion.js';
import { FONTS } from '../label.js';

/* ------------------------------------------------------------------ measures (DESIGN §4.8) */
export const INLAND = Object.freeze({
  width: 0.33,           // the open sheet; 3:4 like its 1024 x 1365 canvas
  height: 0.44,          // three panels of 0.1467 (two folds)
  thick: 0.0011,         // one layer of paper (the folded layers' spacing)
  strip: 0.012,          // the perforated tear strips
  hole: 0.005,           // perforation pitch
  pocket: Object.freeze({ width: 0.4, z0: 0.04, z1: 0.122, depth: 0.008, notch: 0.026 }),
  slotZ: 0.05,           // the packet's far edge while it sits in the pocket (deck z): about half of it in
  outZ: 0.205,           // ... once it has slid out
  petals: 6,
  petalSize: 0.054,
});
export const INLAND_INK = Object.freeze({ paper: '#BCD3DC', print: '#8FA9B6', ink: '#2B3A8F' });

const PAPER = INLAND_INK.paper;
const PRINT = INLAND_INK.print;
const INK = INLAND_INK.ink;
const PENCIL = 'rgba(110,106,100,0.72)';
const DEVANAGARI = /[ऀ-ॿ]/;
const HALF_PI = Math.PI / 2;
/*
 * The lamp is warm (#FFD8A8): under it inland blue reads grey-beige. The paper's own materials take it back
 * toward blue (a colourist's correction for the hero sheet, the light still shades it), and the sheet
 * becomes its plain paper colour (unlit, the emissive map) as it rises to be read, so the DOM sheet that
 * takes over on the same canvas shows the same colour: 1.07 makes up NeutralToneMapping's small offset.
 */
const WARM_FIX = [0.82, 1.02, 1.45];
const UNLIT = 1.07;

// the curl of a strip as it tears (tight) and once it lies on the panel (a loose hook at one end)
const PEEL = { k0: 1 / 0.03, k1: 140 };
const REST = { k0: 1 / 0.024, k1: 0 };
const STEP = 0.002;      // curl integration step (world units)
const STRIP_SEGS = [28, 60, 28];
// the petals slip out of the left edge at the first tear (createFlutter, fixed 1/120 s steps: the same rest
// spots on every device). Tuned in node over 400 seeds: every petal lands on the panel, left of the letter.
const PETAL_BURST = Object.freeze({ speed: 0.65, spread: 0.2, up: [-0.78, 0.6, 0.12], out: 0.022 });

/* ------------------------------------------------------------------ 2D painters */

/** A 512 px tile of inland paper: blue fibre paper (tileable). */
export function inlandPaperTile(rand = makeRandom(41)) {
  return paperCanvas({ size: 512, base: PAPER, mottle: 0.035, grain: 0.024, fibres: 230, fibreLight: 0.13, fibreDark: 0.05, specks: 6, speckColor: '#3d4f5c', rand });
}

/** Crushed dried-rose bits in handmade paper (rose-petals): small flecks, a few bigger ones with a vein. */
function paintFlecks(ctx, W, H, rand) {
  const k = W / 1024;
  const n = Math.round(60 * (H / W) * 0.75 + 20);
  for (let i = 0; i < n; i++) {
    const x = rand.next() * W;
    const y = rand.next() * H;
    const big = i < 8;
    const r = (big ? rand.range(5, 9) : rand.range(1.4, 4)) * k;
    const sides = 5 + Math.floor(rand.next() * 3);
    const rot = rand.next() * Math.PI * 2;
    ctx.fillStyle = `rgba(126, 43, 51, ${rand.range(big ? 0.45 : 0.28, big ? 0.75 : 0.62).toFixed(2)})`;
    ctx.beginPath();
    for (let j = 0; j < sides; j++) {
      const a = rot + (j / sides) * Math.PI * 2;
      const rr = r * rand.range(0.55, 1.15);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.75;
      if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (big) {
      ctx.strokeStyle = 'rgba(60, 14, 20, 0.35)';
      ctx.lineWidth = 0.9 * k;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y + r * 0.3);
      ctx.quadraticCurveTo(x, y - r * 0.2, x + r * 0.55, y - r * 0.25);
      ctx.stroke();
    }
  }
}

/** The blue paper over W x H (the tile at a constant fibre scale); with petals, the flecked handmade kind. */
export function paintInlandPaper(ctx, W, H, { tile, petals = false, rand = makeRandom(43) } = {}) {
  const t = tile || inlandPaperTile();
  const ts = Math.max(64, Math.round(512 * (W / 1024)));
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  for (let y = 0; y < H; y += ts) for (let x = 0; x < W; x += ts) ctx.drawImage(t, x, y, ts, ts);
  if (petals) paintFlecks(ctx, W, H, rand);
  ctx.restore();
}

/** A fold pressed flat again: a pale ridge with a faint shadow beside it, wandering a hair. */
function crease(ctx, W, y, k, rand) {
  const pts = [];
  for (let x = -8; x <= W + 8; x += 28 * k) pts.push([x, y + rand.range(-0.9, 0.9) * k]);
  const line = (dy, style, width) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach(([x, py], i) => (i ? ctx.lineTo(x, py + dy) : ctx.moveTo(x, py + dy)));
    ctx.stroke();
  };
  line(-1.2 * k, 'rgba(255, 255, 255, 0.3)', 2.4 * k);
  line(1.5 * k, 'rgba(30, 54, 76, 0.13)', 1.8 * k);
}

/**
 * Where the strips were torn off: the paper's edge keeps the far halves of the perforation holes, with a
 * little torn fibre between them. edges: { left, right, top, bottom } (booleans) of an x0..x1 / y0..y1 box.
 */
function tearEdges(ctx, box, edges, pitch, rand) {
  const { x0, y0, x1, y1 } = box;
  const r = pitch * 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  const bite = (x, y) => {
    ctx.beginPath();
    ctx.arc(x, y, r * rand.range(0.85, 1.12), 0, Math.PI * 2);
    ctx.fill();
  };
  const nick = (x, y) => ctx.fillRect(x - 0.6, y - 0.6, 1.2 + rand.next() * 1.4, 1.2 + rand.next() * 1.4);
  const j = () => rand.range(-0.06, 0.06) * pitch;
  if (edges.left) for (let y = y0 + pitch / 2; y < y1; y += pitch) { bite(x0 + j(), y); nick(x0, y + pitch / 2); }
  if (edges.right) for (let y = y0 + pitch / 2; y < y1; y += pitch) { bite(x1 + j(), y); nick(x1 - 1.5, y + pitch / 2); }
  if (edges.top) for (let x = x0 + pitch / 2; x < x1; x += pitch) { bite(x, y0 + j()); nick(x + pitch / 2, y0); }
  if (edges.bottom) for (let x = x0 + pitch / 2; x < x1; x += pitch) { bite(x, y1 + j()); nick(x + pitch / 2, y1 - 1.5); }
  ctx.restore();
}

/**
 * How the letter's words sit on a W x H inside (the canvas copy the finale shows): the greeting, the body
 * wrapped by whole words (graphemes kept), the sign-off and signature set right. The size steps down until
 * all of it fits inside the printed frame. -> { size, lh, gSize, lines, deva, left, right, top, bottom }
 */
export function letterLayout(ctx, W, H, { greeting = '', body = '', signoff = '', signature = '' } = {}) {
  const deva = DEVANAGARI.test(`${greeting}${body}${signoff}${signature}`);
  const left = W * 0.095;
  const right = W * 0.915;
  const top = H * 0.075;
  const bottom = H * 0.935;
  const maxW = right - left;
  const max = Math.round(W * 0.046);
  const min = Math.round(W * 0.017);
  let out = null;
  for (let size = max; size >= min; size -= 1) {
    const lh = size * (deva ? 1.75 : 1.6);
    const gSize = Math.round(size * 1.1);
    ctx.font = `400 ${size}px ${FONTS.letter}`;
    const lines = body ? wrapLines(ctx, body, maxW) : [];
    const total = (greeting ? gSize * 1.7 : 0) + lines.length * lh + (signoff || signature ? size * 0.8 + lh * 2 : 0);
    out = { size, lh, gSize, lines, deva, left, right, top, bottom };
    if (total <= bottom - top) break;
  }
  return out;
}

/** The letter's words onto ctx (ballpoint blue), laid out by letterLayout. */
function paintWords(ctx, W, H, words) {
  const L = letterLayout(ctx, W, H, words);
  ctx.save();
  ctx.fillStyle = INK;
  ctx.textBaseline = 'alphabetic';
  let y = L.top;
  if (words.greeting) {
    ctx.font = `italic 400 ${L.gSize}px ${FONTS.letter}`;
    ctx.textAlign = 'left';
    y += L.gSize * 1.05;
    ctx.fillText(words.greeting, L.left, y);
    y += L.gSize * 0.65;
  }
  ctx.font = `400 ${L.size}px ${FONTS.letter}`;
  ctx.textAlign = 'left';
  for (const line of L.lines) {
    y += L.lh;
    if (line) ctx.fillText(line, L.left, y);
  }
  if (words.signoff || words.signature) {
    y += L.size * 0.8;
    ctx.textAlign = 'right';
    if (words.signoff) { y += L.lh; ctx.font = `italic 400 ${L.size}px ${FONTS.letter}`; ctx.fillText(words.signoff, L.right, y); }
    if (words.signature) { y += L.lh; ctx.font = `400 ${L.size}px ${FONTS.letter}`; ctx.fillText(words.signature, L.right, y); }
  }
  ctx.restore();
  return L;
}

/**
 * The inside of the open sheet (W x H, the written side): paper, the printed hairline frame (pencil while
 * blank, on the bench), the two creases, the letter's words if given, and the torn perforations along the
 * left, right and top edges (where the strips were). The top of the canvas is the far end of the open sheet.
 */
export function paintInlandInside(ctx, W, H, { paper, blank = false, words = null, rand = makeRandom(47), torn = true } = {}) {
  const k = W / 1024;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  if (paper) ctx.drawImage(paper, 0, 0, W, H);
  else { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); }
  const inset = Math.round(W * 0.045);
  ctx.strokeStyle = blank ? PENCIL : PRINT;
  ctx.lineWidth = Math.max(1, 2 * k);
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  crease(ctx, W, H / 3, k, rand);
  crease(ctx, W, (2 * H) / 3, k, rand);
  ctx.restore();
  if (words && (words.body || words.greeting)) paintWords(ctx, W, H, words);
  if (torn) tearEdges(ctx, { x0: 0, y0: 0, x1: W, y1: H }, { left: true, right: true, top: true }, (INLAND.hole / INLAND.width) * W, rand);
}

/**
 * The outside (OW x 3 bands of OB, top to bottom: the backs of the far, middle and near panels). The far
 * panel's back is the address side, on top of the folded letter: a printed frame and two ruled address
 * lines, and the address written in Kalam ballpoint ('' or blank: none). The other two carry the frame.
 */
export function paintInlandOutside(ctx, OW, OB, { paper, line = '', blank = false, rand = makeRandom(53) } = {}) {
  const k = OW / 512;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, OW, OB * 3);
  if (paper) ctx.drawImage(paper, 0, 0, OW, OB * 3);
  else { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, OW, OB * 3); }
  ctx.strokeStyle = blank ? PENCIL : PRINT;
  ctx.lineWidth = Math.max(1, 1.5 * k);
  for (let b = 0; b < 3; b++) {
    const y0 = b * OB;
    const inset = Math.round(10 * k);
    ctx.strokeRect(inset, y0 + inset, OW - inset * 2, OB - inset * 2);
  }
  // the address side: the band's top edge lies along the fold (under the pocket while it is in there), so
  // the address sits in its lower half, the part that shows above the pocket's mouth
  const ruleX0 = OW * 0.28;
  const ruleX1 = OW * 0.9;
  const rules = [OB * 0.76, OB * 0.9];
  for (const ry of rules) {
    ctx.beginPath();
    ctx.moveTo(ruleX0, ry);
    ctx.lineTo(ruleX1, ry);
    ctx.stroke();
  }
  if (line && !blank) {
    ctx.fillStyle = INK;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let size = Math.round(OB * 0.2);
    ctx.font = `400 ${size}px ${FONTS.hand}`;
    const maxW = ruleX1 - ruleX0 + OW * 0.02;
    while (size > 12 && ctx.measureText(line).width > maxW) { size -= 1; ctx.font = `400 ${size}px ${FONTS.hand}`; }
    ctx.save();
    ctx.translate(ruleX0 + OW * 0.01, rules[0] - OB * 0.035);
    ctx.rotate(-0.012); // a hand, not a printer
    ctx.fillText(line, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  const pitch = (INLAND.hole / INLAND.width) * OW;
  tearEdges(ctx, { x0: 0, y0: 0, x1: OW, y1: OB * 3 }, { left: true, right: true }, pitch, rand);
  tearEdges(ctx, { x0: 0, y0: 0, x1: OW, y1: OB }, { bottom: true }, pitch, rand);
}

/** A perforated strip: paper, a row of round holes near its inner edge (the canvas's bottom). */
function paintStrip(ctx, W, H, { tile, rand }) {
  ctx.save();
  const ts = Math.round(H * 8);
  for (let x = 0; x < W; x += ts) ctx.drawImage(tile, 0, 0, 512, 64, x, 0, ts, H);
  ctx.globalCompositeOperation = 'destination-out';
  const pitch = (INLAND.hole / (INLAND.width + INLAND.strip * 2)) * W;
  const r = H * 0.11;
  for (let x = pitch / 2; x < W; x += pitch) {
    ctx.beginPath();
    ctx.arc(x + rand.range(-0.4, 0.4), H * 0.74, r * rand.range(0.9, 1.1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** One dried rose petal for when classic-extras.js can't be loaded: the same colour, a few veins. */
function fallbackPetal(size, rand) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#7E2B33';
  ctx.beginPath();
  ctx.ellipse(size / 2, size * 0.54, size * 0.36, size * 0.42, rand.range(-0.2, 0.2), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 12, 18, 0.36)';
  ctx.lineWidth = size * 0.014;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(size / 2, size * 0.9);
    ctx.quadraticCurveTo(size / 2 + (i - 2) * size * 0.06, size * 0.55, size / 2 + (i - 2) * size * 0.12, size * 0.2);
    ctx.stroke();
  }
  return canvas;
}

/**
 * Four dried-rose petals in a 2 x 2 atlas (each instance picks one), painted by the classic letter's own
 * petal painter so both films drop the same petals; a simple painter if that module can't load.
 */
async function petalAtlas(rand, cell = 128) {
  let paint = (r) => fallbackPetal(cell, r);
  try {
    const { petalCanvas } = await import('../../film/classic-extras.js');
    if (typeof petalCanvas === 'function') paint = (r) => petalCanvas(r, cell);
  } catch { /* the simple one */ }
  const { canvas, ctx } = makeCanvas(cell * 2);
  for (let i = 0; i < 4; i++) ctx.drawImage(paint(makeRandom(rand.int(1, 1e9))), (i % 2) * cell, Math.floor(i / 2) * cell);
  return canvas;
}

/* ------------------------------------------------------------------ the strip's curl
   A strip in its own frame: x' along it from its start (s = 0) to its end (s = L), y' up off the paper.
   Everything past `front` lies flat; the part before it has come away and curls up and back over itself,
   its curvature growing along the strip (k0 + k1 d, d = distance from the front): a loose spiral. */
function curlShape(L, n, front, curl, X, Y) {
  const ds = L / n;
  for (let i = 0; i <= n; i++) {
    const si = i * ds;
    if (si >= front - 1e-9) { X[i] = si; Y[i] = 0; }
  }
  let x = front;
  let y = 0;
  let d = 0;
  for (let i = Math.min(n, Math.ceil(front / ds)); i >= 0; i--) {
    const si = i * ds;
    if (si >= front - 1e-9) continue;
    const target = front - si;
    while (d < target - 1e-9) {
      const step = Math.min(STEP, target - d);
      const m = d + step / 2;
      const phi = curl.k0 * m + 0.5 * curl.k1 * m * m;
      x -= Math.cos(phi) * step;
      y += Math.sin(phi) * step;
      d += step;
    }
    X[i] = x;
    Y[i] = y;
  }
}

/* ------------------------------------------------------------------ the part */
export async function createInland(THREE, kit, {
  to = '', toPrefix = 'To:', petals: wantPetals = false, blank: startBlank = false, rand = null, tier = 'mid',
  scope = null, onShadow = null, floorAt = null,
} = {}) {
  const r = rand || makeRandom(6007);
  const seed = r.int(1, 2000000000);
  const rnd = (k) => makeRandom((seed + k * 7919) >>> 0);
  const low = tier === 'low';
  const W = INLAND.width;
  const H = INLAND.height;
  const h = H / 3;
  const S = INLAND.strip;
  const T = INLAND.thick;
  const yB = 0.0009;                 // the bottom layer's middle (above the panel face)
  const EPS = 0.00018;               // a layer's two faces
  const yTop = yB + 2 * T + EPS + 0.0003; // the strips, on top of the folded packet
  const zIn = INLAND.slotZ + h / 2;  // the letter's middle panel centre, in the pocket
  const zOut = INLAND.outZ + h / 2;  // ... slid out
  const P = INLAND.pocket;
  // the far panel rests on the pocket's mouth like a ramp (never through it)
  const rampA = Math.asin(clamp((P.depth + 0.0004 - yB) / Math.max(0.01, zOut - h / 2 - P.z1), 0, 0.5)) * 1.02;

  const state = {
    to: String(to || ''), prefix: String(toPrefix || ''), blank: !!startBlank, petals: !!wantPetals,
    words: null, slide: 0, thA: Math.PI, thC: -Math.PI, flat: false, ramp: 1, phase: 'folded',
  };
  const wake = () => { if (scope && scope.start) scope.start(); };
  const shadow = () => { if (onShadow) { try { onShadow(); } catch { /* ignore */ } } };
  let disposed = false;

  /* ---- canvases and textures ---- */
  const canvasTex = (canvas, aniso = 4, srgb = true) => {
    const tx = new THREE.CanvasTexture(canvas);
    if (srgb) tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = aniso;
    return tx;
  };
  const tile = inlandPaperTile(rnd(1));
  let PX = low ? 768 : 1024;
  let PY = Math.round((PX * H) / W);
  const OW = 512;
  const OB = Math.round((OW * h) / W);
  let paperC = makeCanvas(PX, PY);
  const paperO = makeCanvas(OW, OB * 3);
  const paintPapers = () => {
    paintInlandPaper(paperC.ctx, PX, PY, { tile, petals: state.petals, rand: rnd(2) });
    paintInlandPaper(paperO.ctx, OW, OB * 3, { tile, petals: state.petals, rand: rnd(3) });
  };
  paintPapers();
  let insideC = makeCanvas(PX, PY);
  const outsideC = makeCanvas(OW, OB * 3);
  let insideTex = canvasTex(insideC.canvas, 8);
  const outsideTex = canvasTex(outsideC.canvas, 4);
  // creases catch the lamp a little (bump), mid and high tiers
  let bumpTex = null;
  if (!low) {
    const b = makeCanvas(512, Math.round((512 * H) / W));
    b.ctx.drawImage(tile, 0, 0, 512, 512);
    b.ctx.drawImage(tile, 0, 512, 512, 512);
    const k = 0.5;
    for (const y of [b.canvas.height / 3, (2 * b.canvas.height) / 3]) {
      b.ctx.fillStyle = 'rgba(255,255,255,0.55)';
      b.ctx.fillRect(0, y - 1.6 * k, 512, 1.8);
      b.ctx.fillStyle = 'rgba(0,0,0,0.35)';
      b.ctx.fillRect(0, y + 0.6, 512, 1.4);
    }
    bumpTex = canvasTex(greyFrom(b.canvas, { contrast: 1.4 }), 4, false);
  }
  const fontsReady = (faces) => {
    const set = typeof document !== 'undefined' ? document.fonts : null;
    if (!set || typeof set.check !== 'function') return true;
    try { return faces.every(([font, text]) => set.check(font, text)); } catch { return true; }
  };
  // a paint that ran before its face had loaded (ensureFont's timeout) paints once more when it arrives
  let refreshArmed = false;
  const armRefresh = () => {
    if (refreshArmed || typeof document === 'undefined' || !document.fonts || !document.fonts.addEventListener) return;
    refreshArmed = true;
    const again = () => {
      document.fonts.removeEventListener('loadingdone', again);
      refreshArmed = false;
      if (disposed) return;
      paintInside();
      paintOutside();
      wake();
    };
    document.fonts.addEventListener('loadingdone', again);
  };
  const addressLine = () => (state.to ? `${state.prefix ? `${state.prefix} ` : ''}${state.to}` : '');
  function paintInside() {
    paintInlandInside(insideC.ctx, PX, PY, { paper: paperC.canvas, blank: state.blank, words: state.words, rand: rnd(4) });
    insideTex.needsUpdate = true;
  }
  function paintOutside() {
    paintInlandOutside(outsideC.ctx, OW, OB, { paper: paperO.canvas, line: addressLine(), blank: state.blank, rand: rnd(5) });
    outsideTex.needsUpdate = true;
  }
  async function loadHand() {
    const line = addressLine();
    if (!line) return true;
    const font = `400 40px ${FONTS.hand}`;
    await ensureFont(font, line);
    return fontsReady([[font, line]]);
  }
  async function loadLetterFaces() {
    const w = state.words;
    if (!w) return true;
    const sample = `${w.greeting || ''} ${String(w.body || '').slice(0, 300)} ${w.signoff || ''} ${w.signature || ''}`.trim() || 'A';
    const faces = [[`400 40px ${FONTS.letter}`, sample], [`italic 400 40px ${FONTS.letter}`, `${w.greeting || ''} ${w.signoff || ''}`.trim() || 'A']];
    await Promise.all(faces.map(([f, s]) => ensureFont(f, s)));
    return fontsReady(faces);
  }
  if (!(await loadHand())) armRefresh();
  paintInside();
  paintOutside();

  const stripC = makeCanvas(1024, 32);
  paintStrip(stripC.ctx, 1024, 32, { tile, rand: rnd(6) });
  const stripTex = canvasTex(stripC.canvas, 4);

  /* ---- materials (all this part's own) ---- */
  const env = { envMap: kit.env, envMapIntensity: 0.12 };
  const fix = new THREE.Color().setRGB(...WARM_FIX);
  // the inside also carries its own canvas as an emissive map (black until it rises: no shader change later)
  const inMat = new THREE.MeshStandardMaterial({ map: insideTex, emissiveMap: insideTex, emissive: 0x000000, color: fix, alphaTest: 0.5, roughness: 0.92, metalness: 0, ...(bumpTex ? { bumpMap: bumpTex, bumpScale: 0.35 } : {}), ...env });
  const outMat = new THREE.MeshStandardMaterial({ map: outsideTex, color: fix, alphaTest: 0.5, roughness: 0.92, metalness: 0, ...env });
  const stripMat = new THREE.MeshStandardMaterial({ map: stripTex, color: fix, alphaTest: 0.5, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, ...env });
  /** 0 lit by the room … 1 its plain paper colour (held up to be read, matching the DOM sheet). */
  let unlit = 0;
  function setUnlit(k) {
    unlit = clamp(k, 0, 1);
    inMat.color.copy(fix).multiplyScalar(1 - unlit);
    inMat.emissive.setScalar(UNLIT * unlit);
  }

  /* ---- geometry ---- */
  const object = new THREE.Group();
  object.name = 'inland';
  const geos = [];
  const keepGeo = (g) => { geos.push(g); return g; };
  /** A panel face: W x h lying flat, facing up (inside) or down (back), its v range [v0, v1]. */
  function faceGeo(v0, v1, up) {
    const g = new THREE.PlaneGeometry(W, h);
    g.rotateX(up ? -HALF_PI : HALF_PI);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0));
    uv.needsUpdate = true;
    return keepGeo(g);
  }
  const letter = new THREE.Group();
  letter.name = 'inland-letter';
  object.add(letter);
  const mk = (geo, mat, y, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  // middle panel (B), at the letter group's origin
  const bIn = mk(faceGeo(1 / 3, 2 / 3, true), inMat, EPS);
  const bOut = mk(faceGeo(1 / 3, 2 / 3, false), outMat, -EPS);
  const bGroup = new THREE.Group();
  bGroup.position.y = yB;
  bGroup.add(bIn, bOut);
  letter.add(bGroup);
  // far panel (A) on the fold at B's far edge; near panel (C) on the fold at B's near edge
  const hingeA = new THREE.Group();
  const hingeC = new THREE.Group();
  const aIn = mk(faceGeo(2 / 3, 1, true), inMat, EPS, -h / 2);
  const aOut = mk(faceGeo(2 / 3, 1, false), outMat, -EPS, -h / 2);
  const cIn = mk(faceGeo(0, 1 / 3, true), inMat, EPS, h / 2);
  const cOut = mk(faceGeo(0, 1 / 3, false), outMat, -EPS, h / 2);
  hingeA.add(aIn, aOut);
  hingeC.add(cIn, cOut);
  letter.add(hingeA, hingeC);
  // the whole open sheet in one plane (once it has unfolded): one draw call; its far row can ramp up onto
  // the pocket's mouth
  const flatGeo = keepGeo(new THREE.PlaneGeometry(W, H, 1, 3));
  flatGeo.rotateX(-HALF_PI);
  const flat = new THREE.Mesh(flatGeo, inMat);
  flat.position.y = yB + EPS;
  flat.receiveShadow = true;
  flat.castShadow = false;
  flat.visible = false;
  letter.add(flat);
  const anchors = { packet: new THREE.Object3D(), sheet: new THREE.Object3D() };
  anchors.packet.position.set(0, yTop, 0);
  letter.add(anchors.packet, anchors.sheet);

  /** The far row of the open sheet: on the pocket's mouth (lying on the panel) or flat (held up). */
  function applyRamp() {
    const pos = flatGeo.attributes.position;
    const far = Math.sin(rampA * state.ramp) * h;
    // rows (after rotateX(-PI/2)): the far end, the A/B fold, the B/C fold, the near end; only the far end lifts
    for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getZ(i) < -h ? far : 0);
    pos.needsUpdate = true;
    flatGeo.computeVertexNormals();
  }

  function applyFold() {
    hingeA.position.set(0, yB + (2 * T) * clamp(state.thA / Math.PI, 0, 1), -h / 2);
    hingeA.rotation.x = state.thA;
    hingeC.position.set(0, yB + T * clamp(-state.thC / Math.PI, 0, 1), h / 2);
    hingeC.rotation.x = state.thC;
    const aOpen = state.thA < 0.12;
    const aShut = state.thA > Math.PI - 0.01;
    const cOpen = state.thC > -0.01;
    const cShut = state.thC < -Math.PI + 0.01;
    const panels = !state.flat;
    aOut.visible = panels && !aOpen;
    aIn.visible = panels && !aShut;
    cOut.visible = panels && !cOpen && !aShut;
    cIn.visible = panels && !cShut && !aShut;
    bIn.visible = panels && !cShut;
    bOut.visible = false;
    flat.visible = state.flat;
    for (const m of [aIn, aOut, cIn, cOut, bIn]) m.castShadow = true;
  }
  function applySlide() {
    letter.position.set(0, 0, lerp(zIn, zOut, state.slide));
    letter.quaternion.identity();
  }
  applyFold();
  applySlide();

  /* ---- the pocket: kraft card glued to the panel, a thumb notch in its mouth ---- */
  const pocketShape = new THREE.Shape();
  {
    // shape y = -deck z (the extrusion then rises along +y after rotateX(-PI/2))
    const x0 = -P.width / 2;
    const x1 = P.width / 2;
    pocketShape.moveTo(x0, -P.z0);
    pocketShape.lineTo(x0, -P.z1);
    pocketShape.lineTo(-P.notch, -P.z1);
    pocketShape.absarc(0, -P.z1, P.notch, Math.PI, 0, true);
    pocketShape.lineTo(x1, -P.z1);
    pocketShape.lineTo(x1, -P.z0);
    pocketShape.closePath();
  }
  const pocketGeo = keepGeo(new THREE.ExtrudeGeometry(pocketShape, { depth: P.depth, bevelEnabled: false, curveSegments: 18 }));
  pocketGeo.rotateX(-HALF_PI);
  const pocket = new THREE.Mesh(pocketGeo, [kit.kraft, kit.cutEdge]);
  pocket.castShadow = true;
  pocket.receiveShadow = true;
  object.add(pocket);

  /* ---- the tear strips: three in one dynamic geometry (one draw call) ---- */
  const strips = [
    // left: far -> near (x' +z, its outer side -x)
    { L: h, seg: STRIP_SEGS[0], start: new THREE.Vector3(-W / 2 - S / 2 + 0.0015, yTop, -h / 2), x: new THREE.Vector3(0, 0, 1) },
    // near: left -> right (x' +x, outer side +z), across the corners
    { L: W + 2 * S, seg: STRIP_SEGS[1], start: new THREE.Vector3(-W / 2 - S, yTop + 0.0001, h / 2 + S / 2 - 0.0015), x: new THREE.Vector3(1, 0, 0) },
    // right: near -> far (x' -z, outer side +x)
    { L: h, seg: STRIP_SEGS[2], start: new THREE.Vector3(W / 2 + S / 2 - 0.0015, yTop, h / 2), x: new THREE.Vector3(0, 0, -1) },
  ];
  const Y = new THREE.Vector3(0, 1, 0);
  const restRand = rnd(7);
  // where each comes to rest on the panel (deck), clear of the open letter, the pocket and the petals
  const RESTS = [
    { x: -0.405, z: 0.055, psi: 0.18 },          // left of the pocket, near the hinge
    { x: 0.262, z: 0.075, psi: HALF_PI + 0.14 },  // right of the letter, along it
    { x: 0.37, z: 0.405, psi: -HALF_PI - 0.5 },   // right, near the free edge
  ];
  let vTotal = 0;
  strips.forEach((st, i) => {
    st.z = new THREE.Vector3().crossVectors(st.x, Y);
    st.local = new THREE.Matrix4().makeBasis(st.x, Y, st.z).setPosition(st.start);
    st.mode = 'on';
    st.p = 0;
    st.fly = 0;
    st.X = new Float32Array(st.seg + 1);
    st.Y = new Float32Array(st.seg + 1);
    st.X1 = new Float32Array(st.seg + 1);
    st.Y1 = new Float32Array(st.seg + 1);
    st.X2 = new Float32Array(st.seg + 1);
    st.Y2 = new Float32Array(st.seg + 1);
    curlShape(st.L, st.seg, st.L, PEEL, st.X1, st.Y1);
    const rs = RESTS[i];
    const free = i === 1 ? 0.1 : 0.06;
    curlShape(st.L, st.seg, free, REST, st.X2, st.Y2);
    const psi = rs.psi + restRand.range(-0.12, 0.12);
    const ax = new THREE.Vector3(Math.cos(psi), 0, Math.sin(psi));
    const az = new THREE.Vector3().crossVectors(ax, Y);
    st.restPos = new THREE.Vector3(rs.x + restRand.range(-0.012, 0.012), 0.0006 + i * 0.0001, rs.z + restRand.range(-0.012, 0.012));
    st.restQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(ax, Y, az));
    st.fromPos = new THREE.Vector3();
    st.fromQ = new THREE.Quaternion();
    st.v0 = vTotal;
    vTotal += (st.seg + 1) * 2;
  });
  const sPos = new Float32Array(vTotal * 3);
  const sNor = new Float32Array(vTotal * 3);
  const sUv = new Float32Array(vTotal * 2);
  const sIdx = [];
  const LMAX = W + 2 * S;
  for (const st of strips) {
    for (let j = 0; j <= st.seg; j++) {
      const u = ((j / st.seg) * st.L) / LMAX;
      const a = st.v0 + j * 2;
      sUv[a * 2] = u; sUv[a * 2 + 1] = 0;           // inner edge
      sUv[(a + 1) * 2] = u; sUv[(a + 1) * 2 + 1] = 1; // outer edge
      if (j < st.seg) sIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); // front faces up (y')
    }
  }
  const stripGeo = keepGeo(new THREE.BufferGeometry());
  stripGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
  stripGeo.setAttribute('normal', new THREE.BufferAttribute(sNor, 3).setUsage(THREE.DynamicDrawUsage));
  stripGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  stripGeo.setIndex(sIdx);
  const stripMesh = new THREE.Mesh(stripGeo, stripMat);
  stripMesh.name = 'inland-strips';
  stripMesh.frustumCulled = false;   // they travel beyond their first bounds
  stripMesh.castShadow = false;      // small scraps don't cast (DESIGN §6.8)
  stripMesh.receiveShadow = true;
  object.add(stripMesh);

  const mFrame = new THREE.Matrix4();
  const qTmp = new THREE.Quaternion();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nrm = new THREE.Matrix3();
  function writeStrips() {
    letter.updateMatrix();
    for (const st of strips) {
      const n = st.seg;
      let X = st.X;
      let Yv = st.Y;
      if (st.mode === 'on') { for (let j = 0; j <= n; j++) { X[j] = (j / n) * st.L; Yv[j] = 0; } }
      else if (st.mode === 'peel') curlShape(st.L, n, st.p * st.L, PEEL, X, Yv);
      else if (st.mode === 'fly') { const e = smoothstep(0, 1, st.fly); for (let j = 0; j <= n; j++) { X[j] = lerp(st.X1[j], st.X2[j], e); Yv[j] = lerp(st.Y1[j], st.Y2[j], e); } }
      else { X = st.X2; Yv = st.Y2; }
      if (st.mode === 'on' || st.mode === 'peel') mFrame.multiplyMatrices(letter.matrix, st.local);
      else if (st.mode === 'fly') {
        const e = EASE.outCubic(st.fly);
        vA.lerpVectors(st.fromPos, st.restPos, e);
        vA.y += Math.sin(Math.PI * Math.min(1, st.fly * 1.05)) * 0.032;
        qTmp.slerpQuaternions(st.fromQ, st.restQ, e);
        mFrame.compose(vA, qTmp, vB.set(1, 1, 1));
      } else mFrame.compose(st.restPos, st.restQ, vB.set(1, 1, 1));
      nrm.getNormalMatrix(mFrame);
      for (let j = 0; j <= n; j++) {
        const jm = Math.max(0, j - 1);
        const jp = Math.min(n, j + 1);
        let tx = X[jp] - X[jm];
        let ty = Yv[jp] - Yv[jm];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        vC.set(-ty, tx, 0).applyMatrix3(nrm).normalize();
        for (let side = 0; side < 2; side++) {
          const a = st.v0 + j * 2 + side;
          vA.set(X[j], Yv[j], side ? S / 2 : -S / 2).applyMatrix4(mFrame);
          sPos[a * 3] = vA.x; sPos[a * 3 + 1] = vA.y; sPos[a * 3 + 2] = vA.z;
          sNor[a * 3] = vC.x; sNor[a * 3 + 1] = vC.y; sNor[a * 3 + 2] = vC.z;
        }
      }
    }
    stripGeo.attributes.position.needsUpdate = true;
    stripGeo.attributes.normal.needsUpdate = true;
  }
  let stripsDirty = true;
  writeStrips();

  /* ---- the petals (rose-petals): one InstancedMesh, createFlutter, fixed steps ---- */
  let petalGeo = null;
  let petalMat = null;
  let petalTex = null;
  let flutter = null;
  let petalStep = {};
  let petalsOut = false;
  let petalDeadline = 0;
  let petalTimer = 0;
  const petalSeed = rnd(8).int(1, 1000000);
  async function ensurePetalArt() {
    if (petalMat) return;
    const art = await petalAtlas(rnd(9), 128);
    if (disposed) return;
    petalTex = canvasTex(art, 4);
    petalMat = new THREE.MeshStandardMaterial({ map: petalTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.72, metalness: 0, envMap: kit.env, envMapIntensity: 0.1 });
    // each instance shows its own cell of the atlas (aOff: 0 or 0.5 in u and v)
    petalMat.onBeforeCompile = (sh) => {
      sh.vertexShader = `attribute vec2 aOff;\n${sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n\tvMapUv = vMapUv * 0.5 + aOff;\n#endif')}`;
    };
    petalMat.customProgramCacheKey = () => 'inland-petal-atlas';
    // a dried petal is cupped and a little twisted: its edges curl up, one side more than the other
    petalGeo = new THREE.PlaneGeometry(INLAND.petalSize, INLAND.petalSize * 1.1, 5, 5);
    const pos = petalGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / (INLAND.petalSize / 2);
      const y = pos.getY(i) / (INLAND.petalSize * 0.55);
      pos.setZ(i, 0.0045 * (x * x + y * y) + 0.0018 * x * y);
    }
    petalGeo.computeVertexNormals();
    const pick = rnd(11);
    const off = new Float32Array(INLAND.petals * 2);
    for (let i = 0; i < INLAND.petals; i++) { const c = (i + pick.int(0, 3)) % 4; off[i * 2] = (c % 2) * 0.5; off[i * 2 + 1] = Math.floor(c / 2) * 0.5; }
    petalGeo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2));
  }
  function makeFlutter() {
    if (!petalMat) return;
    if (flutter) { flutter.object.removeFromParent(); flutter.object.dispose(); }
    flutter = createFlutter(THREE, { count: INLAND.petals, geometry: petalGeo, material: petalMat, seed: petalSeed, floorAt: floorOf, gravity: 2.2, drag: 2.6 });
    flutter.object.name = 'inland-petals';
    flutter.object.castShadow = false;
    flutter.object.receiveShadow = false;
    flutter.object.frustumCulled = false;
    // the instance colours exist from the start (the shader never changes when they come out)
    const tint = rnd(10);
    const c = new THREE.Color();
    // dried, not fresh: a little browner and duller than the paint, no two quite alike
    for (let i = 0; i < INLAND.petals; i++) { const v = tint.range(0.84, 0.98); flutter.object.setColorAt(i, c.setRGB(v * 0.92, v * tint.range(0.8, 0.88), v * tint.range(0.78, 0.86))); }
    flutter.object.instanceColor.needsUpdate = true;
    flutter.object.visible = false; // nothing to draw until they slip out
    object.add(flutter.object);
    petalStep = {};
    petalsOut = false;
  }
  /** Floor height under a petal (deck): the pocket's top, the panel, or whatever the scene says lies beyond. */
  function floorOf(x, z) {
    if (Math.abs(x) <= P.width / 2 && z >= P.z0 && z <= P.z1) return P.depth;
    if (floorAt) { try { return floorAt(x, z); } catch { /* the panel */ } }
    return 0;
  }
  if (state.petals) { await ensurePetalArt(); makeFlutter(); }

  /** The petals slip out of the left edge (its strip just torn), one after another. */
  function burstPetals({ instant = false } = {}) {
    if (!flutter || petalsOut) return;
    petalsOut = true;
    flutter.object.visible = true;
    const up = new THREE.Vector3(...PETAL_BURST.up).normalize();
    // from where the slid-out letter lies (also when settling without the slide)
    const zc = zOut;
    for (let i = 0; i < INLAND.petals; i++) {
      const z = zc + (i / (INLAND.petals - 1) - 0.5) * h * 0.8;
      flutter.burst(new THREE.Vector3(-W / 2 - PETAL_BURST.out, yTop, z), { n: 1, speed: PETAL_BURST.speed, spread: PETAL_BURST.spread, up, scale: [0.85, 1.15] });
    }
    if (instant) { settlePetals(); return; }
    petalDeadline = performance.now() + 2600;
    clearTimeout(petalTimer);
    petalTimer = setTimeout(() => { if (!disposed && flutter && flutter.moving) { settlePetals(); wake(); shadow(); } }, 2900);
  }
  /** Run the rest of the fall now (fixed steps, so they rest exactly where the live fall would put them). */
  function settlePetals() {
    if (!flutter) return;
    let n = 0;
    while (flutter.moving && n < 3000) { flutter.update(1 / 120); n++; }
    petalStep = {};
  }

  /* ---- motion: a tiny tween list, wall-clock driven from update(), finished by timers ---- */
  const anims = new Set();
  function finishAnim(a, fromTimer) {
    if (!anims.has(a)) return;
    anims.delete(a);
    clearTimeout(a.timer);
    try { a.step(1, 1); } catch (err) { console.error('[inland]', err); }
    stripsDirty = true;
    if (fromTimer) {
      if (stripsDirty) writeStrips();
      wake();
      shadow();
    }
    a.resolve();
  }
  function run({ duration = 500, delay = 0, ease = EASE.outCubic, step }) {
    return new Promise((resolve) => {
      const a = { t0: performance.now() + delay, dur: Math.max(1, duration), ease, step, resolve, timer: 0 };
      a.timer = setTimeout(() => finishAnim(a, true), delay + duration + 320);
      anims.add(a);
      wake();
    });
  }
  // settleOpen() / reset() end every running motion: what was chained after it must not run any more
  let epoch = 0;
  function cancelAnims() {
    epoch++;
    for (const a of [...anims]) { anims.delete(a); clearTimeout(a.timer); a.resolve(); }
  }
  /** fn, unless the motion it follows was cut short by settleOpen() / reset() (or the part is gone). */
  const still = (fn) => { const e = epoch; return (v) => (e === epoch && !disposed ? fn(v) : null); };

  /* ---- poses ---- */
  const onPanel = { pos: new THREE.Vector3(0, 0, zOut), quat: new THREE.Quaternion() };
  const tmpV = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  /** The world pose in front of `camera` that projects the open sheet onto `rect` (CSS px of `size`). */
  function readingPose(camera, rect, size) {
    camera.updateMatrixWorld();
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / (camera.zoom || 1);
    const depth = (W * size.h) / (2 * tanHalf * Math.max(1, rect.width));
    const ndc = new THREE.Vector3(((rect.left + rect.width / 2) / size.w) * 2 - 1, -(((rect.top + rect.height / 2) / size.h) * 2 - 1), 0.5);
    const camPos = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
    const dir = ndc.unproject(camera).sub(camPos).normalize();
    const fwd = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    const world = camPos.clone().addScaledVector(dir, depth / Math.max(0.05, dir.dot(fwd)));
    const cx = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    const cy = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    const cz = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).normalize();
    // the sheet's inside faces the camera (+y -> camera +z), its far end up the screen (-z -> camera +y)
    const worldQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(cx, cz, cy.negate()));
    // into the part's own frame (the letter group's parent)
    object.updateWorldMatrix(true, false);
    const pos = object.worldToLocal(world);
    // the sheet's plane sits yB + EPS above the group's origin: keep the plane itself at the depth
    const deckQ = object.getWorldQuaternion(new THREE.Quaternion()).invert();
    const quat = deckQ.multiply(worldQ);
    pos.addScaledVector(new THREE.Vector3(0, -(yB + EPS), 0).applyQuaternion(quat), 1);
    return { pos, quat };
  }
  function setPose(pos, quat) {
    letter.position.copy(pos);
    letter.quaternion.copy(quat);
  }

  /* ---- verbs ---- */
  const strip = (i) => strips[clamp(Math.round(i), 0, 2)];
  const part = {
    object,
    anchors,
    get phase() { return state.phase; },
    get petalsOn() { return state.petals; },
    /** True once words have been written on the inside (setText). */
    get written() { return !!state.words; },
    get size() { return { width: W, height: H }; },

    slideOut({ duration = 500 } = {}) {
      if (state.slide >= 1) return Promise.resolve();
      state.phase = 'out';
      const from = state.slide;
      return run({ duration, ease: EASE.outCubic, step: (e) => { state.slide = lerp(from, 1, e); applySlide(); stripsDirty = true; } });
    },

    tear(i, { duration = 300, fly = 440 } = {}) {
      const st = strip(i);
      if (st.mode !== 'on') return Promise.resolve();
      st.mode = 'peel';
      st.p = 0;
      stripsDirty = true;
      if (state.petals && !petalsOut) setTimeout(() => { if (!disposed) { burstPetals(); wake(); } }, Math.round(duration * 0.35));
      return run({ duration, ease: EASE.inOutQuad, step: (e) => { st.p = e; stripsDirty = true; } }).then(still(() => {
        if (st.mode !== 'peel') return null;
        // it comes away: from its last attached pose onto the panel, uncurling a little as it drops
        letter.updateMatrix();
        mFrame.multiplyMatrices(letter.matrix, st.local);
        mFrame.decompose(st.fromPos, st.fromQ, vB);
        st.mode = 'fly';
        st.fly = 0;
        return run({ duration: fly, ease: EASE.linear, step: (e) => { st.fly = e; if (e >= 1) st.mode = 'rest'; stripsDirty = true; } });
      }));
    },

    unfold({ duration = 520, onLand = null } = {}) {
      state.phase = 'unfold';
      const fromA = state.thA;
      const fromC = state.thC;
      const a = fromA > rampA + 1e-3
        ? run({ duration, ease: EASE.hinge, step: (e) => { state.thA = lerp(fromA, rampA, e); applyFold(); } }).then(still(() => { if (onLand) onLand(0); }))
        : Promise.resolve();
      return a.then(still(() => (state.thC < -1e-3
        ? run({ duration, ease: EASE.hinge, step: (e) => { state.thC = lerp(fromC, 0, e); applyFold(); } }).then(still(() => { if (onLand) onLand(1); }))
        : null))).then(still(() => {
        // one sheet from here on (the same picture, one draw call)
        state.flat = true;
        state.ramp = 1;
        applyRamp();
        applyFold();
        state.phase = 'open';
      }));
    },

    /** The reading pose: the inside toward the camera, projecting onto rect. */
    rise(camera, { rect, size, duration = 700 } = {}) {
      const target = readingPose(camera, rect || part.defaultRect(size), size);
      const fromP = letter.position.clone();
      const fromQ = letter.quaternion.clone();
      const fromRamp = state.ramp;
      state.flat = true;
      flat.castShadow = true;
      applyFold();
      state.phase = 'rising';
      return run({
        duration,
        ease: EASE.lift,
        step: (e, k) => {
          tmpV.lerpVectors(fromP, target.pos, e);
          // it lifts off the panel before it comes toward the eye
          tmpV.y += Math.sin(Math.PI * Math.min(1, k * 1.2)) * 0.02;
          tmpQ.slerpQuaternions(fromQ, target.quat, EASE.inOutCubic(k));
          setPose(tmpV, tmpQ);
          state.ramp = fromRamp * (1 - e);
          applyRamp();
          setUnlit(smoothstep(0.45, 1, k));
        },
      }).then(still(() => { setPose(target.pos, target.quat); setUnlit(1); state.phase = 'reading'; }));
    },

    place(camera, rect, size) {
      const target = readingPose(camera, rect || part.defaultRect(size), size);
      state.flat = true;
      state.ramp = 0;
      applyRamp();
      applyFold();
      setPose(target.pos, target.quat);
      setUnlit(1);
      state.phase = 'reading';
      wake();
    },

    /** A centred rect at 60 % of the height (when the caller has no layout of its own). */
    defaultRect(size) {
      const hgt = size.h * 0.6;
      const wid = (hgt * W) / H;
      return { left: (size.w - wid) / 2, top: (size.h - hgt) / 2, width: wid, height: hgt };
    },

    sheetRect(camera, size) {
      letter.updateWorldMatrix(true, false);
      camera.updateMatrixWorld();
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const [cx, cz] of [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]]) {
        vA.set(cx, yB + EPS, cz).applyMatrix4(letter.matrixWorld).project(camera);
        const x = (vA.x * 0.5 + 0.5) * size.w;
        const y = (-vA.y * 0.5 + 0.5) * size.h;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
    },

    lower({ duration = 600 } = {}) {
      const fromP = letter.position.clone();
      const fromQ = letter.quaternion.clone();
      state.flat = true;
      flat.castShadow = true;
      applyFold();
      state.phase = 'lowering';
      return run({
        duration,
        ease: EASE.inOutCubic,
        step: (e) => {
          tmpV.lerpVectors(fromP, onPanel.pos, e);
          tmpQ.slerpQuaternions(fromQ, onPanel.quat, e);
          setPose(tmpV, tmpQ);
          state.ramp = smoothstep(0.75, 1, e);
          applyRamp();
          setUnlit(1 - smoothstep(0, 0.6, e));
        },
      }).then(still(() => {
        setPose(onPanel.pos, onPanel.quat);
        setUnlit(0);
        flat.castShadow = false;
        state.phase = 'open';
      }));
    },

    showSheet(on) { letter.visible = !!on; wake(); },

    settleOpen() {
      cancelAnims();
      state.slide = 1;
      state.thA = rampA;
      state.thC = 0;
      state.flat = true;
      state.ramp = 1;
      setPose(onPanel.pos, onPanel.quat);
      applyRamp();
      applyFold();
      setUnlit(0);
      flat.castShadow = false;
      letter.visible = true;
      for (const st of strips) { st.mode = 'rest'; st.fly = 1; }
      stripsDirty = true;
      writeStrips();
      if (state.petals && flutter) { if (!petalsOut) burstPetals({ instant: true }); else settlePetals(); }
      state.phase = 'open';
      wake();
    },

    reset() {
      cancelAnims();
      state.slide = 0;
      state.thA = Math.PI;
      state.thC = -Math.PI;
      state.flat = false;
      state.ramp = 1;
      applySlide();
      applyFold();
      setUnlit(0);
      letter.visible = true;
      for (const st of strips) { st.mode = 'on'; st.p = 0; st.fly = 0; }
      stripsDirty = true;
      writeStrips();
      if (state.petals && petalsOut) makeFlutter();
      state.phase = 'folded';
      wake();
    },

    /** Bench and film: the letter's words on the inside ('' / null clears them). */
    async setText(body, { greeting = '', signoff = '', signature = '' } = {}) {
      const b = String(body || '');
      state.words = b || greeting ? { body: b, greeting: String(greeting || ''), signoff: String(signoff || ''), signature: String(signature || '') } : null;
      const ok = await loadLetterFaces();
      if (disposed) return;
      if (!ok) armRefresh();
      paintInside();
      wake();
    },

    async setTo(name, { prefix } = {}) {
      state.to = String(name || '').trim();
      if (prefix != null) state.prefix = String(prefix);
      const ok = await loadHand();
      if (disposed) return;
      if (!ok) armRefresh();
      paintOutside();
      wake();
    },

    async setPetals(on) {
      const next = !!on;
      if (next === state.petals) return;
      state.petals = next;
      paintPapers();
      paintInside();
      paintOutside();
      paperUrlP = null;
      if (next) { await ensurePetalArt(); if (disposed) return; if (!flutter) makeFlutter(); }
      else if (flutter) { flutter.object.removeFromParent(); flutter.object.dispose(); flutter = null; petalsOut = false; }
      wake();
    },

    /**
     * Bench (rose-petals ticked): six petals drop one by one onto the pocket's mouth, from just above it
     * (the film keeps its own: they slip out at the first tear). -> Promise once the last has landed.
     */
    async dropPetals({ stagger = 140 } = {}) {
      if (!state.petals) return;
      await ensurePetalArt();
      if (disposed) return;
      makeFlutter();
      petalsOut = true;
      flutter.object.visible = true;
      const r = rnd(12);
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < INLAND.petals; i++) {
        setTimeout(() => {
          if (disposed || !flutter) return;
          flutter.burst(new THREE.Vector3(r.range(-0.15, 0.15), 0.12, P.z1 - 0.012 + r.range(-0.012, 0.012)), { n: 1, speed: 0.04, spread: 0.8, up, scale: [0.85, 1.15] });
          petalDeadline = performance.now() + 2600;
          wake();
        }, i * stagger);
      }
      clearTimeout(petalTimer);
      petalTimer = setTimeout(() => { if (!disposed && flutter && flutter.moving) { settlePetals(); wake(); } }, INLAND.petals * stagger + 2900);
      await new Promise((res) => setTimeout(res, INLAND.petals * stagger + 900));
    },

    async setBlank(b) {
      const next = !!b;
      if (next === state.blank) return;
      state.blank = next;
      paintInside();
      paintOutside();
      wake();
    },

    /** After the scene: the inside repainted at 512 px wide (memory budget). */
    shrink() {
      if (disposed || PX <= 512) return;
      PX = 512;
      PY = Math.round((PX * H) / W);
      const old = insideTex;
      paperC = makeCanvas(PX, PY);
      paintInlandPaper(paperC.ctx, PX, PY, { tile, petals: state.petals, rand: rnd(2) });
      insideC = makeCanvas(PX, PY);
      paintInside();
      insideTex = canvasTex(insideC.canvas, 8);
      inMat.map = insideTex;
      inMat.emissiveMap = insideTex;
      inMat.needsUpdate = true;
      old.dispose();
      wake();
    },

    /** A blob: URL of the inside paper (print, creases, torn edges; no words): the DOM sheet's background. */
    paperURL() {
      if (!paperUrlP) {
        paperUrlP = new Promise((resolve) => {
          const w = Math.min(768, PX);
          const c = makeCanvas(w, Math.round((w * H) / W));
          paintInlandInside(c.ctx, c.canvas.width, c.canvas.height, { paper: paperC.canvas, blank: state.blank, rand: rnd(4) });
          const done = (blob) => {
            if (!blob || disposed) { resolve(null); return; }
            const url = URL.createObjectURL(blob);
            urls.push(url);
            resolve(url);
          };
          try {
            c.canvas.toBlob((blob) => {
              if (blob && blob.type === 'image/webp') done(blob);
              else c.canvas.toBlob(done, 'image/png');
            }, 'image/webp', 0.9);
          } catch { resolve(null); }
        });
      }
      return paperUrlP;
    },

    /** Everything visible (true) for a precompile, then back as it was (false). */
    forCompile(on) {
      if (on) {
        for (const m of [aIn, aOut, bIn, bOut, cIn, cOut, flat]) m.visible = true;
        letter.visible = true;
        if (flutter) flutter.object.visible = true;
      } else {
        applyFold();
        if (flutter) flutter.object.visible = petalsOut;
      }
    },

    update(dt = 0) {
      if (disposed) return false;
      let moving = false;
      const now = performance.now();
      for (const a of [...anims]) {
        const k = (now - a.t0) / a.dur;
        moving = true;
        if (k < 0) continue;
        if (k >= 1) { finishAnim(a, false); continue; }
        try { a.step(a.ease(k), k); } catch (err) { console.error('[inland]', err); }
      }
      if (stripsDirty) { stripsDirty = false; writeStrips(); moving = true; }
      if (flutter && flutter.moving) {
        if (now > petalDeadline && petalDeadline) settlePetals();
        else fixedStep(petalStep, dt, 1 / 120, 4, (hh) => flutter.update(hh));
        moving = true;
      }
      if (moving) shadow();
      return moving;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnims();
      clearTimeout(petalTimer);
      for (const u of urls) { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }
      for (const g of geos) g.dispose();
      for (const tx of [insideTex, outsideTex, stripTex, bumpTex, petalTex]) if (tx) tx.dispose();
      for (const m of [inMat, outMat, stripMat, petalMat]) if (m) m.dispose();
      if (petalGeo) petalGeo.dispose();
      if (flutter) flutter.object.dispose();
      object.removeFromParent();
    },
  };
  let paperUrlP = null;
  const urls = [];
  return part;
}

/**
 * Glue the part to a box panel's inner face (box/rig.js: panel-local x along the hinge, y from the hinge
 * outward, the inner face at z = -board/2). The part's deck then lies on that face: its +y out of the face,
 * its +z toward the panel's free edge. It follows the wall (it is the panel's child).
 */
export function mountInland(THREE, box, part, { layer = 2, side = 0 } = {}) {
  const panel = box.panel(layer, side);
  part.object.rotation.set(-HALF_PI, 0, 0);
  part.object.position.set(0, 0, -box.board / 2 - 0.0004);
  panel.add(part.object);
  return part;
}

/**
 * The floor under a falling petal (deck coordinates of a part mounted on box.walls[2][side] once the wall
 * lies open): the inner panel's face, the jaali panel and the outer panel below it, then the table.
 */
export function boxFloorAt(box, { side = 0 } = {}) {
  const t = box.board;
  const rows = [2, 1, 0].map((L) => {
    const hinge = box.walls[L][side];
    const { width, height } = hinge.userData;
    return { L, half: width / 2, z0: hinge.position.z, z1: hinge.position.z + height, top: t * (1.5 + L) };
  });
  const inner = rows[0];
  return (x, z) => {
    const wz = z + inner.z0;
    for (const r of rows) if (Math.abs(x) <= r.half && wz >= r.z0 && wz <= r.z1) return r.top - inner.top;
    return -inner.top;
  };
}
