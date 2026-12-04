/**
 * Paid extras on the CLASSIC film (no WebGL2, ?gl=off, or a 3D scene that failed): the small 2D pieces
 * the classic scenes share, so every extra the sender paid for still shows (spec §4.12, §5.1 "Classic").
 *
 *   addOn(gift, id)            true | 'their words' | null: what the sender picked
 *   seedOf(gift, purpose)      a stable seed for a painter (same on the preview and in the film)
 *   petName(gift) / secretLine(gift)      '' when not bought. Raw user text: DOM via textContent only
 *   pipedLine(gift, firstName)            "Happy Birthday Ananya" in the GIFT's language (cake-name)
 *   pipedParts(gift, firstName)           { full, lines: ['Happy Birthday', 'Ananya'] } (two-line piping)
 *   labelTile({ name, words, nameStyle, seed })   the lid label painted 2D (box/label.js painters) on a
 *                              kraft tile; gold foil drawn flat ('foil-flat'). -> { el, repaint(), refresh() }
 *   photoWindow(url)           photo 1 in a rag die-cut window card, contained in a 6 % white border
 *   foilKind(name)             'letters' | 'banner' | 'none' (the 3D foil balloons' rule)
 *   foilRow({ name, age, seed })          foil balloons painted 2D: silver letters of the first name (one
 *                              die-cut banner for any non-Latin or > 8 grapheme name) and gold age numbers.
 *                              -> { el, ready, refresh() }   (el keeps its height while the canvas paints)
 *   petalCanvas(rand, size)    one dried-rose petal sprite (#7E2B33, veins, darker curled rim)
 *   petalFlecks(seed)          a data: URL of a paper tile with crushed petal flecks (handmade paper)
 *
 * Canvas painters wait for their faces (three/text.js ensureFont, which gives up after 2.5 s). If one
 * had to paint without them, refresh() paints it once more as soon as they are in: scenes call it from
 * ctx.listen(document.fonts, 'loadingdone', ...).
 *
 * Every visible "random" choice is seeded (three/random.js), so the sender's preview and the
 * recipient's film match. Names and other user text are drawn on canvas only with fillText of whole
 * lines (never glyph by glyph, never on a curve), and go into the DOM only with textContent.
 * Importing this module registers the add-on strings (i18n/addons.js) and the box words (i18n/box.js).
 */
import { h } from '../core/dom.js';
import { register, tIn } from '../core/i18n.js';
import addOnStrings from '../i18n/addons.js';
import boxStrings from '../i18n/box.js';
import { makeCanvas, paperCanvas, deckleMask } from '../three/canvas-tex.js';
import { makeRandom, randomFor } from '../three/random.js';
import { ensureFont } from '../three/text.js';

register(addOnStrings);
register(boxStrings);

const SEGMENTER = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** User-perceived characters (a Devanagari conjunct with its marks is one). */
export function graphemes(text) {
  const s = String(text || '');
  return SEGMENTER ? Array.from(SEGMENTER.segment(s), (x) => x.segment) : Array.from(s);
}

/* ------------------------------------------------------------------ what was bought */

/** The add-on's value: true (a boolean extra), the sender's words (a text extra), or null. */
export function addOn(gift, id) {
  const all = gift && gift.addOns;
  if (!all || typeof all !== 'object') return null;
  const v = all[id];
  if (v === true) return true;
  if (typeof v === 'string' && v.trim()) return v.trim();
  return null;
}

const textOf = (gift, id) => { const v = addOn(gift, id); return typeof v === 'string' ? v : ''; };

/** A stable numeric seed for one purpose of one gift, so the sender's preview and the film match. */
export const seedOf = (gift, purpose) => randomFor(gift, `classic-${purpose}`).int(1, 2147483646);

/** The pet name ('' when the extra wasn't bought). */
export const petName = (gift) => textOf(gift, 'pet-name');

/** The line written inside the lid ('' when the extra wasn't bought). */
export const secretLine = (gift) => textOf(gift, 'lid-secret');

/** The piped line on the cake, in the gift's language (it is written on the cake, not UI text). */
export function pipedLine(gift, firstName) {
  const lang = gift && gift.lang === 'hi' ? 'hi' : 'en';
  return tIn(lang, 'addon.cake-name.piped', { name: String(firstName || '').trim() }).replace(/\s+/g, ' ').trim();
}

/**
 * The same line, also split the way a bakery pipes a long one: the greeting, then the name below it.
 * -> { full, lines: [greeting, name] } (one entry when there is no name).
 */
export function pipedParts(gift, firstName) {
  const lang = gift && gift.lang === 'hi' ? 'hi' : 'en';
  const name = String(firstName || '').trim();
  const [before = '', after = ''] = tIn(lang, 'addon.cake-name.piped', { name: '\u0000' }).split('\u0000');
  const lines = [before.replace(/\s+/g, ' ').trim(), `${name}${after}`.replace(/\s+/g, ' ').trim()].filter(Boolean);
  return { full: pipedLine(gift, name), lines };
}

/* ------------------------------------------------------------------ fonts */

/**
 * True when every [font, text] pair can be drawn in its own face right now (none still loading). A
 * painter that had to give up waiting (ensureFont's timeout) keeps the pairs it lacked and paints once
 * more when this turns true after a document.fonts 'loadingdone' (spec §6.6).
 */
function fontsReadyFor(faces) {
  const set = typeof document !== 'undefined' ? document.fonts : null;
  if (!set || typeof set.check !== 'function') return true;
  try { return faces.every(([font, text]) => set.check(font, text)); } catch { return true; }
}

/* ------------------------------------------------------------------ the lid label, 2D */

/**
 * The lid label painted in 2D (box/label.js painters, loaded lazily) on rag paper with a deckle edge,
 * set on a kraft tile (CSS: .cx-label). words() -> { forLine, forPos, stamp } is read on every paint, so
 * repaint() after a language change prints the label's small words in the new language. refresh():
 * call it when a font finishes loading; if the last paint ran before its faces were in and they are in
 * now, the label is painted again.
 */
export function labelTile({ name = '', words = () => ({}), nameStyle = 'foil-flat', seed = 1 } = {}) {
  const BASE_W = 640;
  const H = 366;
  const canvas = document.createElement('canvas');
  canvas.width = BASE_W;
  canvas.height = H;
  canvas.className = 'cx-label__canvas';
  const el = h('div', { class: 'cx-label', attrs: { 'aria-hidden': 'true' } }, canvas);
  let paper = null;
  let mask = null;
  let version = 0;
  let missing = null;   // the [font, text] pairs the last paint had to do without
  /**
   * The label's length for this name. box/label.js picks the name's size; a long single word can come
   * out wider than the label's print area (its fitting does not shrink a lone word that overflows), and
   * the deckle edge would then cut the name. Rather than clip it, the label is cut longer, as a printer
   * would for a long name (the tile keeps its width, so the label simply shows a little smaller).
   */
  function lengthFor(L, ctx, opts) {
    const lay = L.labelLayout(ctx, BASE_W, H, opts);
    if (!lay.name) return BASE_W;
    ctx.save();
    ctx.font = lay.name.font;
    const need = Math.max(...lay.name.lines.map((line) => ctx.measureText(line).width));
    ctx.restore();
    return need <= BASE_W * 0.8 ? BASE_W : Math.min(BASE_W * 2.5, Math.ceil(need / 0.78) + 4);
  }
  async function repaint() {
    const mine = ++version;
    try {
      const L = await import('../box/label.js');
      if (!paper) paper = paperCanvas({ size: 256, base: '#F2E8D5', fibres: 150, fibreDark: 0.05, mottle: 0.035, specks: 14, rand: makeRandom(seed * 41 + 3) });
      const opts = { name, nameStyle, seed, paper, ...words() };
      await L.labelFonts(opts);
      if (mine !== version) return; // a newer paint (language change) is on its way
      const ctx = canvas.getContext('2d');
      const W = lengthFor(L, ctx, opts);
      if (!mask || canvas.width !== W) {
        canvas.width = W;
        canvas.style.aspectRatio = `${W} / ${H}`;
        mask = deckleMask({ width: W, height: H, edge: 0.03, rand: makeRandom(seed * 43 + 5) });
      }
      L.paintLabel(ctx, W, H, { ...opts, mask });
      const small = `${opts.forLine || ''} ${opts.stamp || ''}`.trim();
      const faces = [[`800 120px ${L.FONTS.display}`, name || 'A']];
      if (small) faces.push([`600 40px ${L.FONTS.ui}`, small], [`700 40px ${L.FONTS.ui}`, small]);
      missing = fontsReadyFor(faces) ? null : faces;
      el.classList.add('is-painted');
    } catch { /* the scene works without its picture */ }
  }
  function refresh() {
    if (!missing || !fontsReadyFor(missing)) return;
    missing = null;
    repaint();
  }
  repaint();
  return { el, repaint, refresh };
}

/* ------------------------------------------------------------------ the lid photo, 2D */

/**
 * Photo 1 in a rag card with a die-cut window (CSS: .cx-photo). The photo is contained, never cropped
 * or filtered, in a white border of 6 % of its long side: the print's shape is set from the photo's own
 * size once it loads (until then the window shows its blank rag backing).
 */
export function photoWindow(url) {
  const img = h('img', { class: 'cx-photo__img', attrs: { alt: '', decoding: 'async', draggable: 'false' } });
  const print = h('span', { class: 'cx-photo__print' }, img);
  const win = h('span', { class: 'cx-photo__window' }, print);
  const el = h('figure', { class: 'cx-photo', attrs: { 'aria-hidden': 'true' } }, win);
  img.addEventListener('load', () => {
    const pw = img.naturalWidth;
    const ph = img.naturalHeight;
    if (!pw || !ph) return;
    const b = 0.06 * Math.max(pw, ph);
    const W = pw + 2 * b;
    const H = ph + 2 * b;
    print.style.aspectRatio = `${W.toFixed(1)} / ${H.toFixed(1)}`;
    img.style.left = `${((b / W) * 100).toFixed(3)}%`;
    img.style.top = `${((b / H) * 100).toFixed(3)}%`;
    img.style.width = `${((pw / W) * 100).toFixed(3)}%`;
    img.style.height = `${((ph / H) * 100).toFixed(3)}%`;
    // the window is die-cut to the print's shape (within 3:4 .. 4:3); past that the print fills the
    // window's width (a wide photo) or its height (a tall one) and rag shows around it
    const ar = Math.min(4 / 3, Math.max(3 / 4, W / H));
    win.style.aspectRatio = ar.toFixed(4);
    el.classList.add(W / H >= ar ? 'is-wide' : 'is-tall', 'is-loaded');
  }, { once: true });
  img.addEventListener('error', () => el.classList.add('is-missing'), { once: true });
  img.src = url;
  return el;
}

/* ------------------------------------------------------------------ foil balloons, 2D */

/** box/label.js FONTS.ui: the face the 3D foil glyphs are cut from (Anek, 800). */
const FOIL_FONT = '"Anek Latin", "Anek Devanagari", "Mukta", system-ui, sans-serif';
const FOIL = {
  silver: { base: [217, 214, 207], spec: [255, 255, 255] },   // #D9D6CF
  gold: { base: [201, 162, 39], spec: [255, 240, 196] },      // #C9A227
};
/**
 * A foil letter is made the way the 3D one is (box/parts/foil-balloons.js foilGlyph), in proportion
 * to the font size: its outline is the glyph grown by a thin heat-sealed seam, 0.034 of the size (so
 * the counters of A B D O P R and the notches of E M N W stay open and the letter stays legible), and
 * its cushion is the glyph blurred into a height field (the fattest stroke puffs highest), eased into a
 * full pillow. depth: the puff's slope scale.
 */
const GLYPH = { px: 150, weight: 800, seam: 0.034, sigma: 0.1, puff: 0.62, depth: 0.2 };
const S = GLYPH.px;       // canvas px per letter em: the row is shown at about 0.2-0.45x
const RIBBON = 0.62;      // ribbon length below a balloon, x S
const MAX_LETTERS = 8;
const LATIN = /^\p{Script=Latin}$/u;
const LIGHT = norm3(-0.5, -0.74, 0.46);   // the lamp: upper left, toward the viewer (y down)
/* What foil mirrors, per channel: the lamp-lit ceiling (warm white), the room behind the viewer (warm,
   dim), the sheesham table (dark brown). */
const ENV_CEIL = [1.04, 1, 0.9];
const ENV_ROOM = [1, 0.9, 0.8];
const ENV_TABLE = [0.3, 0.25, 0.21];
const HALF = norm3(LIGHT[0], LIGHT[1], LIGHT[2] + 1);

function norm3(x, y, z) { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * 'letters' (Latin, at most 8 graphemes), 'banner' (any other script, or a longer name: one die-cut
 * foil banner), or 'none'. The same rule as the 3D foil balloons (box/parts/foil-balloons.js
 * foilKind), so the classic film and the 3D film show the same thing for the same purchase.
 */
export function foilKind(name) {
  const g = graphemes(String(name || '').trim().split(/\s+/)[0] || '');
  if (!g.length) return 'none';
  return g.length <= MAX_LETTERS && g.every((c) => LATIN.test(c)) ? 'letters' : 'banner';
}

/** Let the page breathe between chunks of painting (input, animation frames), so no task runs long. */
const yieldToPage = () => new Promise((resolve) => {
  if (globalThis.scheduler && typeof globalThis.scheduler.yield === 'function') globalThis.scheduler.yield().then(resolve, resolve);
  else setTimeout(resolve, 0);
});

/** One separable box-blur pass over a float field (edges clamped). */
function blurPass(src, dst, w, hgt, r, horizontal) {
  const div = 2 * r + 1;
  if (horizontal) {
    for (let y = 0; y < hgt; y++) {
      const row = y * w;
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[row + Math.min(w - 1, Math.max(0, k))];
      for (let x = 0; x < w; x++) {
        dst[row + x] = acc / div;
        acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
      }
    }
  } else {
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += src[Math.min(hgt - 1, Math.max(0, k)) * w + x];
      for (let y = 0; y < hgt; y++) {
        dst[y * w + x] = acc / div;
        acc += src[Math.min(hgt - 1, y + r + 1) * w + x] - src[Math.max(0, y - r) * w + x];
      }
    }
  }
}

/** Three box passes each way: close to a gaussian of sigma ~ r. Done in JS (canvas filter isn't everywhere). */
function blurField(field, w, hgt, r) {
  const tmp = new Float32Array(field.length);
  const out = new Float32Array(field.length);
  let src = field;
  for (let p = 0; p < 3; p++) {
    blurPass(src, tmp, w, hgt, r, true);
    blurPass(tmp, out, w, hgt, r, false);
    src = out;
  }
  return out;
}

/**
 * Stretched foil, faintly crumpled, tileable: small facets (Voronoi cells), each tilted a hair and a
 * shade lighter or darker, with fine soft creases where they meet. -> { tone (the texture multiplied
 * in), tx, ty (facet tilt) } as Float32Arrays of size * size.
 */
async function crinkleField(size, rand) {
  const cells = Array.from({ length: 120 }, () => ({
    x: rand.next() * size,
    y: rand.next() * size,
    tx: rand.range(-0.055, 0.055),
    ty: rand.range(-0.055, 0.055),
    lum: rand.range(0.9, 1),
  }));
  const n = size * size;
  const tone = new Float32Array(n);
  const tx = new Float32Array(n);
  const ty = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    if (y && y % 16 === 0) await yieldToPage();
    for (let x = 0; x < size; x++) {
      let d1 = Infinity;
      let d2 = Infinity;
      let near = cells[0];
      for (const c of cells) {
        let dx = Math.abs(x - c.x); if (dx > size / 2) dx = size - dx;
        let dy = Math.abs(y - c.y); if (dy > size / 2) dy = size - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; near = c; } else if (d < d2) d2 = d;
      }
      const gap = Math.sqrt(d2) - Math.sqrt(d1);           // 0 on a crease
      const crease = Math.max(0, 1 - gap / 1.6);            // a fine soft line
      const i = y * size + x;
      tone[i] = near.lum * (1 - 0.12 * crease);
      tx[i] = near.tx;
      ty[i] = near.ty;
    }
  }
  return { tone, tx, ty };
}

function alphaOf(canvas) {
  const { width: w, height: hgt } = canvas;
  const d = canvas.getContext('2d').getImageData(0, 0, w, hgt).data;
  const a = new Float32Array(w * hgt);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return a;
}

/** The cushion: the core blurred into a height field (its fattest part 1), eased into a pillow, 0 at the outline. */
function cushion(core, cover, w, hgt, r) {
  const hb = blurField(core, w, hgt, r);
  let max = 1e-6;
  for (let i = 0; i < hb.length; i++) if (hb[i] > max) max = hb[i];
  const edge = blurField(cover, w, hgt, 1);
  const out = new Float32Array(hb.length);
  for (let i = 0; i < out.length; i++) out[i] = (hb[i] / max) ** GLYPH.puff * smooth(0.5, 0.95, edge[i]);
  return out;
}

/**
 * Shade a foil shape: `cover` is its silhouette (alpha), `core` the inflated part inside the flat seam,
 * `height` the cushion. Foil is a mirror, so each pixel shows what its slope reflects (the view is
 * straight on): the lamp-lit ceiling where the puff turns up, the dark table where it turns down, and
 * in between the room behind the viewer, with a short hard horizon between them, plus the lamp's own hot
 * spot (upper left). The crinkle tilts the facets (more toward the slack seam), so the reflections break
 * into patches, and is multiplied in at 25 %. The seam is pressed flat and duller, with a weld line
 * along the letter's own edge. Flat fills only.
 */
async function shadeFoil(w, hgt, cover, core, height, tone, crinkle, csize, k) {
  const weld = blurField(core, w, hgt, 1);
  await yieldToPage();
  const img = new ImageData(w, hgt);
  const d = img.data;
  const [br, bg, bb] = tone.base;
  const [sr, sg, sb] = tone.spec;
  const rowsPerChunk = Math.max(8, Math.floor(60000 / w)); // ~60k pixels per task
  const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  for (let y = 0; y < hgt; y++) {
    if (y && y % rowsPerChunk === 0) await yieldToPage();
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const a = cover[i];
      if (a <= 0.003) continue;
      const gx = (height[x < w - 1 ? i + 1 : i] - height[x > 0 ? i - 1 : i]) * 0.5;
      const gy = (height[y < hgt - 1 ? i + w : i] - height[y > 0 ? i - w : i]) * 0.5;
      const ci = (y % csize) * csize + (x % csize);
      const slack = 0.35 + 0.65 * (1 - height[i]);
      let nx = -gx * k + crinkle.tx[ci] * slack;
      let ny = -gy * k + crinkle.ty[ci] * slack;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      // the reflected view ray's upward part (canvas y runs down)
      const up = -2 * nz * ny;
      // what is reflected, in colour: the lamp-lit ceiling, the warm room, the sheesham table
      const ceiling = 1.2 + 0.34 * ramp(up, 0.32, 0.7);
      const roomK = 0.62 - 0.1 * ramp(-up, 0, 0.24);
      const toCeil = up >= 0 ? ramp(up, 0.18, 0.32) : 0;
      const toTable = up < 0 ? ramp(-up, 0.28, 0.46) : 0;
      const side = 1 - 0.2 * nx; // the side away from the lamp a little darker
      const c = weld[i];
      let flat = 1;
      if (c < 0.5) flat *= 0.8;                                       // the flat seam, pressed, duller
      flat *= 1 - 0.32 * (1 - Math.min(1, Math.abs(c - 0.5) * 2.6));  // its weld line
      const crease = 0.75 + 0.25 * crinkle.tone[ci];                  // the crinkle, multiplied in at 25 %
      const k3 = side * flat * crease;
      const mirror = (ch) => {
        const room = roomK * ENV_ROOM[ch];
        return Math.max(0.06, (room + (ceiling * ENV_CEIL[ch] - room) * toCeil + (ENV_TABLE[ch] - room) * toTable) * k3);
      };
      const ndh = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
      const spec = 1.25 * ndh ** 90 + 0.28 * ndh ** 14;
      const o = i * 4;
      d[o] = Math.min(255, br * mirror(0) + sr * spec);
      d[o + 1] = Math.min(255, bg * mirror(1) + sg * spec);
      d[o + 2] = Math.min(255, bb * mirror(2) + sb * spec);
      d[o + 3] = Math.round(a * 255);
    }
  }
  const { canvas, ctx } = makeCanvas(w, hgt);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Where a ribbon is tied: the lowest solid pixel nearest the shape's middle. */
function tiePoint(alpha, w, hgt) {
  for (let y = hgt - 1; y >= 0; y--) {
    let best = -1;
    for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 0.6 && (best < 0 || Math.abs(x - w / 2) < Math.abs(best - w / 2))) best = x;
    }
    if (best >= 0) return { x: best, y: y - 2 };
  }
  return { x: w / 2, y: hgt - 1 };
}

/** One letter (or digit) balloon: the glyph with its seam, puffed and shaded. The whole glyph is one fillText. */
async function letterBalloon(ch, tone, scale, crinkle, csize) {
  const size = Math.round(S * scale);
  const font = `${GLYPH.weight} ${size}px ${FOIL_FONT}`;
  const probe = makeCanvas(4, 4).ctx;
  probe.font = font;
  const m = probe.measureText(ch);
  const left = Math.ceil(m.actualBoundingBoxLeft || 0);
  const right = Math.ceil(m.actualBoundingBoxRight || m.width);
  const asc = Math.ceil(m.actualBoundingBoxAscent || size * 0.72);
  const desc = Math.ceil(m.actualBoundingBoxDescent || 0);
  const seam = Math.max(2, Math.round(size * GLYPH.seam));
  const r = Math.max(2, Math.round(size * GLYPH.sigma));
  const pad = seam + 6;
  const w = left + right + pad * 2;
  const hgt = asc + desc + pad * 2;
  const draw = (lineWidth) => {
    const { canvas, ctx } = makeCanvas(w, hgt);
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.fillText(ch, pad + left, pad + asc);
    if (lineWidth > 0) { ctx.lineWidth = lineWidth; ctx.strokeText(ch, pad + left, pad + asc); }
    return canvas;
  };
  const glyph = alphaOf(draw(0));
  const cover = alphaOf(draw(seam * 2));
  const height = cushion(glyph, cover, w, hgt, r);
  await yieldToPage();
  const canvas = await shadeFoil(w, hgt, cover, glyph, height, tone, crinkle, csize, size * GLYPH.depth);
  return { canvas, w, hgt, baseline: pad + asc, ties: [tiePoint(cover, w, hgt)], size };
}

/** A foil banner with the name die-cut out of it (one whole line): one ribbon, a gentle static ripple, swallowtail ends. */
async function bannerBalloon(text, tone, crinkle, csize, rand) {
  const size = Math.round(S * 0.62);
  const font = `${GLYPH.weight} ${size}px ${FOIL_FONT}`;
  const probe = makeCanvas(4, 4).ctx;
  probe.font = font;
  const m = probe.measureText(text);
  const textW = Math.ceil(m.width);
  const bh = Math.round(S * 1.02);              // ribbon height
  const tail = Math.round(bh * 0.5);
  const seam = Math.max(2, Math.round(size * GLYPH.seam));
  const r = Math.max(2, Math.round(bh * 0.16)); // the ribbon puffs across its height, like a pillow
  const pad = 8;
  const ripple = bh * 0.07;
  const bw = textW + Math.round(size * 1.1) + tail * 2;
  const w = bw + pad * 2;
  const hgt = Math.round(bh + ripple * 2 + pad * 2);
  const phase = rand.range(0, Math.PI * 2);
  const wave = (x) => ripple * Math.sin(phase + (x / bw) * Math.PI * 2.2);
  const top = pad + ripple;
  const outline = (ctx, inset) => {
    const n = 48;
    ctx.beginPath();
    ctx.moveTo(pad + inset, top + wave(0) + inset);
    for (let i = 1; i <= n; i++) { const x = (i / n) * bw; ctx.lineTo(pad + x - (i === n ? inset : 0), top + wave(x) + inset); }
    ctx.lineTo(pad + bw - tail * 0.55 - inset, top + wave(bw) + bh / 2);      // swallowtail notch, right
    ctx.lineTo(pad + bw - inset, top + wave(bw) + bh - inset);
    for (let i = n - 1; i >= 0; i--) { const x = (i / n) * bw; ctx.lineTo(pad + x + (i === 0 ? inset : 0), top + wave(x) + bh - inset); }
    ctx.lineTo(pad + tail * 0.55 + inset, top + wave(0) + bh / 2);            // and left
    ctx.closePath();
  };
  const cut = (ctx, grow) => {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000';
    ctx.strokeStyle = '#000';
    ctx.lineJoin = 'round';
    const cx = pad + bw / 2;
    const cy = top + wave(bw / 2) + bh / 2 + size * 0.04;
    ctx.fillText(text, cx, cy);
    if (grow > 0) { ctx.lineWidth = grow * 2; ctx.strokeText(text, cx, cy); }
    ctx.globalCompositeOperation = 'source-over';
  };
  const draw = (inset) => {
    const { canvas, ctx } = makeCanvas(w, hgt);
    ctx.fillStyle = '#fff';
    outline(ctx, inset);
    ctx.fill();
    cut(ctx, inset);
    return canvas;
  };
  const outer = alphaOf(draw(0));
  const inner = alphaOf(draw(seam));
  const height = cushion(inner, outer, w, hgt, r);
  await yieldToPage();
  const canvas = await shadeFoil(w, hgt, outer, inner, height, tone, crinkle, csize, bh * 0.26);
  const bottom = (x) => Math.round(top + wave(x - pad) + bh - 3);
  const ties = [pad + bw * 0.24, pad + bw * 0.76].map((x) => ({ x, y: bottom(x) }));
  return { canvas, w, hgt, baseline: Math.round(top + bh * 0.72), ties, size: S };
}

/** A curling-ribbon end hanging from a balloon (the thread it is tied with). */
function drawRibbon(ctx, x, y, len, rand) {
  const sway = rand.range(-1, 1) * len * 0.08;
  ctx.save();
  ctx.strokeStyle = 'rgba(217, 207, 189, 0.82)';
  ctx.lineWidth = Math.max(1.5, S * 0.012);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + len * 0.1, y + len * 0.3, x - len * 0.1 + sway, y + len * 0.55, x + sway, y + len * 0.8);
  // the curl at the end
  const r = len * 0.07;
  ctx.arc(x + sway + r, y + len * 0.8, r, Math.PI, Math.PI * 2.6, false);
  ctx.stroke();
  ctx.restore();
}

/** The crinkle is the same foil everywhere: made once per page (in slices), on first use. */
const CRINKLE_SIZE = 128;
let crinkleShared = null;
const crinkle = () => crinkleShared || (crinkleShared = crinkleField(CRINKLE_SIZE, makeRandom(0x6f11)));

/** Finished art per name/age/seed: the balloons scene paints it, the finale (and a replay) reuse it. */
const foilArt = new Map();
const foilKey = ({ name = '', age = null, seed = 1 }) => `${String(name || '').trim()}\u0001${age}\u0001${seed}`;

/**
 * Paint the foil balloons into one canvas: silver letters of the first name (Latin, up to 8
 * graphemes; capitals), or one silver banner with the name die-cut (any other script, or a longer
 * name), followed by gold numbers for the age. Each hangs on a short curled ribbon. The work is done
 * in small slices that give the page room in between, and the result is cached.
 * -> Promise<{ canvas, faces } | null>; faces lists the fonts it had to paint without (null: none).
 */
export function paintFoilBalloons({ name = '', age = null, seed = 1 } = {}) {
  const key = foilKey({ name, age, seed });
  if (!foilArt.has(key)) {
    const job = paintFoilNow({ name, age, seed });
    foilArt.set(key, job);
    job.catch(() => foilArt.delete(key));
    while (foilArt.size > 3) foilArt.delete(foilArt.keys().next().value); // a few gifts' worth at most
  }
  return foilArt.get(key);
}

async function paintFoilNow({ name, age, seed }) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  const digits = Number.isInteger(age) && age > 0 ? String(age).slice(0, 3).split('') : [];
  const kind = foilKind(first);
  if (kind === 'none' && !digits.length) return null;
  const letters = kind === 'letters' ? graphemes(first).map((c) => c.toLocaleUpperCase('en')) : [];
  const font = `${GLYPH.weight} ${S}px ${FOIL_FONT}`;
  const sample = `${kind === 'banner' ? first : letters.join('')}${digits.join('')}`;
  await ensureFont(font, sample);
  const rand = makeRandom(seed);
  const csize = CRINKLE_SIZE;
  const foil = await crinkle();
  const items = [];
  if (kind === 'banner') items.push({ ...(await bannerBalloon(first, FOIL.silver, foil, csize, rand)), gap: 0 });
  for (const ch of letters) items.push({ ...(await letterBalloon(ch, FOIL.silver, 1, foil, csize)), gap: -0.05 });
  for (const [i, dg] of digits.entries()) {
    items.push({ ...(await letterBalloon(dg, FOIL.gold, 1.12, foil, csize)), gap: i === 0 && items.length ? 0.1 : -0.05 });
  }

  // lay them out on one baseline, each a little tilted and lifted, as tied by hand
  let x = 0;
  let above = 0;
  let below = 0;
  for (const [i, it] of items.entries()) {
    if (i) x += it.gap * S;
    it.x = x;
    it.rot = rand.range(-1, 1) * (kind === 'banner' && i === 0 ? 0.02 : 0.06);
    it.dy = rand.range(-1, 1) * S * 0.05;
    above = Math.max(above, it.baseline - it.dy);
    below = Math.max(below, it.hgt - it.baseline + it.dy);
    x += it.w;
  }
  const ribbon = S * RIBBON;
  const W = Math.ceil(x);
  const H = Math.ceil(above + below + ribbon);
  const { canvas, ctx } = makeCanvas(W, H);
  const place = (it) => ({ ox: it.x, oy: above - it.baseline + it.dy });
  // ribbons first (they hang behind the balloons)
  for (const it of items) {
    const { ox, oy } = place(it);
    for (const t of it.ties) {
      const px = ox + t.x;
      const py = oy + t.y;
      drawRibbon(ctx, px, py, Math.max(S * 0.3, H - py - S * 0.04), rand);
    }
  }
  for (const it of items) {
    const { ox, oy } = place(it);
    const t = it.ties[0];
    ctx.save();
    ctx.translate(ox + t.x, oy + t.y);   // tilt about where the ribbon is tied
    ctx.rotate(it.rot);
    ctx.drawImage(it.canvas, -t.x, -t.y);
    ctx.restore();
  }
  const faces = [[font, sample]];
  return { canvas, faces: fontsReadyFor(faces) ? null : faces };
}

/**
 * The foil balloons as a DOM piece (CSS: .cx-foil, height from --cx-foil-h). The element is returned at
 * once with its height reserved, so nothing jumps when the canvas is painted; `ready` resolves to true
 * once it is (false when there is nothing to show or painting failed). refresh(): call it when a font
 * finishes loading (document.fonts 'loadingdone'): if the art was painted before its face was in and
 * the face is in now, it is painted again (once).
 */
export function foilRow({ name = '', age = null, seed = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'cx-foil__canvas';
  canvas.width = 1;
  canvas.height = 1;
  const el = h('div', { class: 'cx-foil', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'cx-foil__sway' }, canvas));
  let art = null;
  const paint = () => paintFoilBalloons({ name, age, seed }).then((next) => {
    art = next;
    if (!next) return false;
    canvas.width = next.canvas.width;
    canvas.height = next.canvas.height;
    canvas.getContext('2d').drawImage(next.canvas, 0, 0);
    el.style.setProperty('--cx-foil-ar', (next.canvas.width / next.canvas.height).toFixed(4));
    el.classList.add('is-painted');
    return true;
  }).catch(() => false);
  const ready = paint();
  function refresh() {
    if (!art || !art.faces || !fontsReadyFor(art.faces)) return;
    foilArt.delete(foilKey({ name, age, seed }));
    art = null;
    paint();
  }
  return { el, ready, refresh };
}

/* ------------------------------------------------------------------ dried rose petals, 2D */

/**
 * One petal's outline as numbers: a rose petal is a broad, uneven fan (one side fuller than the other)
 * narrowing to a small foot, its top a wide shallow arc with a few soft waves (not a notch: that would
 * read as a heart).
 */
function petalShape(s, rand) {
  const wave = () => s * rand.range(-0.015, 0.015);
  return {
    s,
    cx: s / 2 + s * rand.range(-0.03, 0.03),
    top: s * rand.range(0.1, 0.14),
    base: s * rand.range(0.88, 0.93),
    left: s * rand.range(0.3, 0.4),
    right: s * rand.range(0.3, 0.4),
    widest: s * rand.range(0.34, 0.44),
    foot: s * rand.range(0.05, 0.07),
    waves: [wave(), wave(), wave(), wave()],
  };
}

function tracePetal(ctx, p) {
  // the top runs on a slant (high on the left, lower on the right), so it never reads as a heart
  const { s, cx, top, base, left, right, widest, foot, waves } = p;
  ctx.beginPath();
  ctx.moveTo(cx - foot, base);
  ctx.bezierCurveTo(cx - left * 0.5, base - s * 0.14, cx - left * 0.98, widest + s * 0.16, cx - left * 0.95, widest - s * 0.04);
  ctx.bezierCurveTo(cx - left * 0.93, top + s * 0.08, cx - left * 0.62, top - s * 0.02, cx - left * 0.22, top + waves[0]);
  ctx.quadraticCurveTo(cx + right * 0.3, top + s * 0.01 + waves[1], cx + right * 0.72, top + s * 0.11 + waves[2]);
  ctx.bezierCurveTo(cx + right * 1.02, top + s * 0.2 + waves[3], cx + right * 1.08, widest + s * 0.1, cx + right * 0.9, widest + s * 0.22);
  ctx.bezierCurveTo(cx + right * 0.66, widest + s * 0.36, cx + foot * 2.4, base - s * 0.1, cx + foot, base);
  ctx.closePath();
}

/**
 * Paint one dried rose petal (#7E2B33) into a size x size canvas: uneven tone, fine veins fanning from
 * the base, a darker rim where it dried and curled, and one pale crease where it folded. Flat fills and
 * strokes only. -> canvas
 */
export function petalCanvas(rand, size = 72) {
  const { canvas, ctx } = makeCanvas(size);
  const p = petalShape(size, rand);
  tracePetal(ctx, p);
  ctx.fillStyle = '#7E2B33';
  ctx.fill();
  ctx.save();
  tracePetal(ctx, p);
  ctx.clip();
  // uneven drying: a few lighter and darker patches (flat fills at low alpha)
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(160, 68, 78, 0.24)' : 'rgba(84, 22, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.cx + rand.range(-0.25, 0.25) * size, rand.range(0.25, 0.7) * size, rand.range(0.08, 0.2) * size, rand.range(0.06, 0.16) * size, rand.range(0, Math.PI), 0, Math.PI * 2);
    ctx.fill();
  }
  // veins fanning from the foot to the top edge
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const t = (i / 6) * 2 - 1;
    const reach = t < 0 ? p.left : p.right;
    ctx.strokeStyle = i % 3 === 1 ? 'rgba(214, 150, 150, 0.22)' : 'rgba(52, 12, 18, 0.36)';
    ctx.lineWidth = size * (i % 3 === 1 ? 0.01 : 0.014);
    ctx.beginPath();
    ctx.moveTo(p.cx, p.base - size * 0.03);
    ctx.quadraticCurveTo(p.cx + t * reach * 0.3, p.widest + size * 0.12, p.cx + t * reach * 0.86, p.top + size * (0.07 + 0.12 * Math.abs(t)));
    ctx.stroke();
  }
  // the rim dried darker: the outline stroked wide, only its inner half shows through the clip
  tracePetal(ctx, p);
  ctx.strokeStyle = 'rgba(46, 10, 16, 0.55)';
  ctx.lineWidth = size * 0.085;
  ctx.stroke();
  // one pale crease where the petal folded over
  const side = rand.sign();
  const reach = side < 0 ? p.left : p.right;
  ctx.strokeStyle = 'rgba(222, 160, 160, 0.3)';
  ctx.lineWidth = size * 0.016;
  ctx.beginPath();
  ctx.moveTo(p.cx + side * reach * 0.85, p.widest - size * 0.08);
  ctx.quadraticCurveTo(p.cx + side * reach * 0.25, p.widest + size * 0.04, p.cx - side * reach * 0.3, p.widest + size * 0.22);
  ctx.stroke();
  ctx.restore();
  return canvas;
}

/**
 * Handmade paper's petal flecks: small crushed bits of dried rose, a few larger ones with a vein, on a
 * transparent sheet big enough (512 x 768 px, shown 1:1) that no letter ever shows it repeat.
 * -> data: URL, laid over the letter's paper.
 */
export function petalFlecks(seed = 1) {
  const W = 512;
  const H = 768;
  const rand = makeRandom(seed * 131 + 17);
  const { canvas, ctx } = makeCanvas(W, H);
  for (let i = 0; i < 46; i++) {
    const x = rand.next() * W;
    const y = rand.next() * H;
    const big = i < 6;
    const r = big ? rand.range(3.6, 6.2) : rand.range(1, 3.2);
    const n = 5 + Math.floor(rand.next() * 3);
    const rot = rand.next() * Math.PI * 2;
    ctx.fillStyle = `rgba(126, 43, 51, ${rand.range(big ? 0.5 : 0.3, big ? 0.8 : 0.7).toFixed(2)})`;
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * Math.PI * 2;
      const rr = r * rand.range(0.55, 1.15);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.75;
      if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    if (big) {
      ctx.strokeStyle = 'rgba(60, 14, 20, 0.35)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.5, y + r * 0.3);
      ctx.quadraticCurveTo(x, y - r * 0.2, x + r * 0.55, y - r * 0.25);
      ctx.stroke();
    }
  }
  return canvas.toDataURL('image/png');
}
