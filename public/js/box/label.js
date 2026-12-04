/**
 * Paper pieces with words on them: the lid label (their name, printed) and the 'from' tag (your name,
 * handwritten). Names are raw user text: drawn only with canvas fillText (three/text.js), never HTML.
 *
 *   const label = await createLabel(THREE, kit, { name, forLine, forPos, stamp, aka, nameStyle, pencil, width, depth, seed });
 *     forPos: 'before' (EN: the small "FOR" line above the name) | 'after' (HI: "के लिए" under it)
 *     nameStyle: 'ink' | 'pencil' | 'foil-flat' | 'none' (the 3D foil decal covers the name)
 *   label.object  flat on y = 0, centred, top face up (place it on the lid)
 *   await label.repaint({ name, forLine, forPos, stamp, aka, nameStyle, pencil })
 *   label.nameMask() -> canvas: the name only, white, in the label's exact layout (foil decal alphaMap)
 *   const tag = await createTag(THREE, kit, { text: 'from Rahul', pencil });
 *
 * 2D painters (no Three.js needed; the classic screens and the no-WebGL builder use them):
 *   paintLabel(ctx, W, H, opts) / paintNameMask(ctx, W, H, opts) / labelLayout(ctx, W, H, opts) /
 *   labelFonts(opts) / paintTag(ctx, W, H, { text, pencil, paper }) / stampText(...)
 */
import { makeCanvas, paperCanvas, deckleMask } from '../three/canvas-tex.js';
import { ensureFont, wrapLines } from '../three/text.js';
import { makeRandom } from '../three/random.js';
import { PALETTE } from './tex.js';

export const FONTS = Object.freeze({
  display: '"Eczar", "Tiro Devanagari Hindi", Georgia, serif',
  ui: '"Anek Latin", "Anek Devanagari", "Mukta", system-ui, sans-serif',
  letter: '"Tiro Devanagari Hindi", "Eczar", Georgia, serif',
  hand: '"Kalam", "Tiro Devanagari Hindi", cursive',
});

/** Largest font size (px) at which `text` fits maxW x maxH in at most `lines` lines. */
function fitSize(ctx, text, family, weight, maxW, maxH, { lines = 2, from = 170, to = 48, lh = 1.05 } = {}) {
  // A name is never split inside a word: shrink until every word fits the line on its own.
  const words = String(text).split(/\s+/).filter(Boolean);
  for (let s = from; s >= to; s -= 4) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (words.some((w) => ctx.measureText(w).width > maxW)) continue;
    const wrapped = wrapLines(ctx, text, maxW);
    if (wrapped.length <= lines && wrapped.length * s * lh <= maxH) return { size: s, lines: wrapped };
  }
  ctx.font = `${weight} ${to}px ${family}`;
  return { size: to, lines: wrapLines(ctx, text, maxW).slice(0, lines) };
}

/** Rubber-stamp ink: the text drawn, then speckled away a little for uneven ink. */
export function stampText(ctx, text, x, y, { family, weight, size, color, angle, rand, boxed = true, align = 'center' }) {
  const probe = makeCanvas(4, 4).ctx;
  probe.font = `${weight} ${size}px ${family}`;
  const textW = probe.measureText(text).width;
  const W = Math.ceil(textW + size * 2);
  const H = Math.ceil(size * 1.8);
  const tmp = makeCanvas(W, H);
  const c = tmp.ctx;
  c.font = `${weight} ${size}px ${family}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineWidth = size * 0.08;
  const tw = Math.min(W - size * 0.5, textW + size * 0.9);
  if (boxed) c.strokeRect((W - tw) / 2, H * 0.16, tw, H * 0.68);
  c.fillText(text, W / 2, H / 2 + size * 0.04);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < W * H * 0.02; i++) {
    c.globalAlpha = 0.2 + rand.next() * 0.7;
    c.fillRect(rand.next() * W, rand.next() * H, 1 + rand.next() * 2, 1 + rand.next() * 2);
  }
  ctx.save();
  ctx.translate(align === 'left' ? x + W / 2 - size : align === 'right' ? x - W / 2 + size : x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.86;
  ctx.drawImage(tmp.canvas, -W / 2, -H / 2);
  ctx.restore();
}

/* ------------------------------------------------------------------ 2D painters
   Plain canvas functions, shared by the 3D label (CanvasTexture), the classic screens (lock, finale,
   sealed) and the builder's no-WebGL panel. They draw whole lines only (never per glyph). */

const FOIL = { fill: '#B8902F', light: '#F3E2A6' };
const PENCIL = 'rgba(110,106,100,0.7)';

/** Where the label's words go on a W x H label (same layout everywhere: the foil decal matches it). */
export function labelLayout(ctx, W, H, { name = '', forLine = '', forPos = 'before', aka = '' } = {}) {
  const out = { name: null, forLine: null, aka: null };
  if (forLine && forPos !== 'after') out.forLine = { text: forLine, font: `600 ${Math.round(H * 0.085)}px ${FONTS.ui}`, x: W * 0.1, y: H * 0.27, spacing: Math.round(H * 0.012) };
  let nameBottom = H * 0.75;
  if (name) {
    const fit = fitSize(ctx, name, FONTS.display, 800, W * 0.78, H * 0.46, { lines: 2, from: Math.round(H * 0.38), to: Math.round(H * 0.15) });
    const lh = fit.size * 1.02;
    const y0 = H * 0.33 + fit.size * 0.86 + (fit.lines.length === 1 ? H * 0.04 : 0);
    out.name = { lines: fit.lines, size: fit.size, font: `800 ${fit.size}px ${FONTS.display}`, pencilFont: `600 ${fit.size}px ${FONTS.display}`, x: W * 0.1, y0, lh };
    nameBottom = y0 + (fit.lines.length - 1) * lh;
  }
  if (forLine && forPos === 'after') out.forLine = { text: forLine, font: `600 ${Math.round(H * 0.09)}px ${FONTS.ui}`, x: W * 0.1, y: Math.min(H * 0.86, nameBottom + H * 0.13), spacing: 0 };
  out.nameBottom = nameBottom;
  // The pet-name stamp goes under the name. When the 'for' words follow the name (Hindi: "के लिए"),
  // they own that row's left end, so the stamp sits at its right end on the same row (never on top).
  if (aka) {
    const size = Math.round(H * 0.095);
    out.aka = out.forLine && forPos === 'after'
      ? { x: W * 0.9, y: out.forLine.y - H * 0.03, align: 'right', size }
      : { x: W * 0.1, y: Math.min(H * 0.81, nameBottom + H * 0.14), align: 'left', size };
  }
  return out;
}

/** Fonts a label/tag needs, loaded for the actual text (Devanagari faces included). */
export async function labelFonts({ name = '', forLine = '', stamp = '', aka = '' } = {}) {
  await Promise.all([
    ensureFont(`800 120px ${FONTS.display}`, name || 'A'),
    ensureFont(`600 120px ${FONTS.display}`, name || 'A'),
    ensureFont(`600 40px ${FONTS.ui}`, `${forLine} ${stamp} ${aka}` || 'A'),
    ensureFont(`700 40px ${FONTS.ui}`, `${stamp} ${aka}` || 'A'),
  ]);
}

/** A crinkled-foil texture (creases), multiplied into a flat foil fill on the classic path. */
function crinkleCanvas(size, rand) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 70; i++) {
    ctx.lineWidth = 0.6 + rand.next() * 1.2;
    let x = rand.next() * size;
    let y = rand.next() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 3; k++) { x += rand.range(-size * 0.15, size * 0.15); y += rand.range(-size * 0.15, size * 0.15); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return canvas;
}

function drawNameLines(ctx, L, font) {
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  L.lines.forEach((line, i) => ctx.fillText(line, L.x, L.y0 + i * L.lh));
}

/**
 * Paint a whole label onto ctx (W x H).
 * opts: name, forLine, forPos, stamp (age), aka (pet-name stamp text, e.g. "aka Chinu"),
 *       nameStyle: 'ink' (sindoor print) | 'pencil' (graphite, blank-until-valid) | 'foil-flat' (classic
 *       gold foil: flat metal fill, crinkle at 25 %, one diagonal highlight band) | 'none' (the 3D foil
 *       decal covers it), paper (canvas), mask (deckle alpha canvas), seed, pencil (everything pencilled).
 */
export function paintLabel(ctx, W, H, opts = {}) {
  const { name = '', forLine = '', forPos = 'before', stamp = '', aka = '', nameStyle = 'ink', paper = null, mask = null, seed = 1, pencil = false } = opts;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  if (paper) ctx.drawImage(paper, 0, 0, W, Math.max(W, H));
  else { ctx.fillStyle = PALETTE.rag; ctx.fillRect(0, 0, W, H); }
  // a fine printed rule frame, like a letterpress label (pencil guides while blank)
  ctx.strokeStyle = pencil ? PENCIL : 'rgba(34,26,22,0.55)';
  ctx.lineWidth = Math.max(1, W / 512);
  ctx.strokeRect(W * 0.05, H * 0.1, W * 0.9, H * 0.8);
  ctx.lineWidth = Math.max(0.5, W / 1024);
  ctx.strokeRect(W * 0.062, H * 0.125, W * 0.876, H * 0.75);
  const L = labelLayout(ctx, W, H, { name, forLine, forPos, aka });
  if (L.forLine) {
    ctx.font = L.forLine.font;
    ctx.fillStyle = pencil ? PENCIL : PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${L.forLine.spacing}px`;
    ctx.fillText(L.forLine.text, L.forLine.x, L.forLine.y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  if (L.name) {
    const style = pencil ? 'pencil' : nameStyle;
    if (style === 'ink') { ctx.fillStyle = PALETTE.sindoor; drawNameLines(ctx, L.name, L.name.font); }
    else if (style === 'pencil') { ctx.fillStyle = PENCIL; drawNameLines(ctx, L.name, L.name.pencilFont); }
    else if (style === 'foil-flat') {
      // flat metal on a separate layer, then clipped to the letters
      const layer = makeCanvas(W, H);
      const c = layer.ctx;
      c.fillStyle = FOIL.fill;
      drawNameLines(c, L.name, L.name.font);
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = 0.25;
      c.drawImage(crinkleCanvas(256, makeRandom(seed * 59)), 0, 0, W, H);
      c.globalAlpha = 0.35;
      c.fillStyle = FOIL.light;
      c.beginPath();
      c.moveTo(W * 0.32, 0); c.lineTo(W * 0.42, 0); c.lineTo(W * 0.3, H); c.lineTo(W * 0.2, H); c.closePath();
      c.fill();
      ctx.drawImage(layer.canvas, 0, 0);
    }
  }
  if (L.aka) stampText(ctx, aka, L.aka.x, L.aka.y, { family: FONTS.ui, weight: 700, size: L.aka.size, color: pencil ? PENCIL : PALETTE.sindoor, angle: -0.04, rand: makeRandom(seed * 61), boxed: false, align: L.aka.align });
  if (stamp) stampText(ctx, stamp.toLocaleUpperCase(), W * 0.76, H * 0.235, { family: FONTS.ui, weight: 700, size: Math.round(H * 0.062), color: pencil ? PENCIL : PALETTE.sindoor, angle: -0.07, rand: makeRandom(seed * 47) });
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  return L;
}

/** Only the name, white on transparent, in exactly the label's layout (alphaMap for the 3D foil decal). */
export function paintNameMask(ctx, W, H, { name = '', forLine = '', forPos = 'before' } = {}) {
  ctx.clearRect(0, 0, W, H);
  const L = labelLayout(ctx, W, H, { name, forLine, forPos });
  if (L.name) { ctx.fillStyle = '#fff'; drawNameLines(ctx, L.name, L.name.font); }
  return L;
}

export async function createLabel(THREE, kit, { name = '', forLine = '', forPos = 'before', stamp = '', aka = '', nameStyle = 'ink', pencil = false, width = 0.5, depth = 0.28, seed = 1 } = {}) {
  const W = 1024;
  const H = Math.round((W * depth) / width);
  const paper = paperCanvas({ size: 512, base: PALETTE.rag, fibres: 260, fibreDark: 0.05, mottle: 0.035, specks: 30, rand: makeRandom(seed * 41) });
  const mask = deckleMask({ width: W, height: H, edge: 0.03, rand: makeRandom(seed * 43) });
  const { canvas, ctx } = makeCanvas(W, H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const state = { name, forLine, forPos, stamp, aka, nameStyle, pencil };
  let layout = null;

  /** Repaint with any of: name, forLine, forPos, stamp, aka, nameStyle ('ink'|'pencil'|'foil-flat'|'none'), pencil. */
  async function repaint(next = {}) {
    Object.assign(state, next);
    await labelFonts(state);
    layout = paintLabel(ctx, W, H, { ...state, paper, mask, seed });
    tex.needsUpdate = true;
  }
  await repaint();

  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.12 });
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  const object = new THREE.Group();
  object.add(mesh);
  return {
    object,
    mesh,
    texture: tex,
    repaint,
    width,
    depth,
    canvasSize: { W, H },
    get state() { return { ...state }; },
    get layout() { return layout; },
    /** A white-on-transparent canvas of just the name, aligned with this label (for a foil decal). */
    nameMask() { const m = makeCanvas(W, H); paintNameMask(m.ctx, W, H, state); return m.canvas; },
    dispose() { tex.dispose(); mat.dispose(); geo.dispose(); },
  };
}

/** Paint a kraft gift tag (clipped corners, a punched hole with a ring) with handwritten text. */
export function paintTag(ctx, W, H, { text = '', pencil = false, paper = null } = {}) {
  const clip = H * 0.3;
  const holeX = H * 0.42;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);
  ctx.beginPath();
  ctx.moveTo(clip, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(clip, H); ctx.lineTo(0, H - clip); ctx.lineTo(0, clip); ctx.closePath();
  ctx.save();
  ctx.clip();
  if (paper) ctx.drawImage(paper, 0, 0, W, Math.max(W, H));
  else { ctx.fillStyle = PALETTE.kraft; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  // hole reinforcement ring and the hole itself
  ctx.fillStyle = PALETTE.rag;
  ctx.beginPath(); ctx.arc(holeX, H / 2, H * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.arc(holeX, H / 2, H * 0.08, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  if (text) {
    ctx.fillStyle = pencil ? PENCIL : PALETTE.ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let size = Math.round(H * 0.42);
    ctx.font = `400 ${size}px ${FONTS.hand}`;
    while (size > 18 && ctx.measureText(text).width > W - holeX - H * 0.5) { size -= 2; ctx.font = `400 ${size}px ${FONTS.hand}`; }
    ctx.fillText(text, holeX + H * 0.32, H * 0.53);
  }
  ctx.restore();
  return { holeX };
}

/** A kraft gift tag with handwritten text (3D). */
export async function createTag(THREE, kit, { text = '', pencil = false, width = 0.22, depth = 0.11, seed = 3 } = {}) {
  const W = 512;
  const H = Math.round((W * depth) / width);
  const { canvas, ctx } = makeCanvas(W, H);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const kraft = paperCanvas({ size: 256, base: PALETTE.kraft, fibres: 260, fibreDark: 0.12, mottle: 0.07, specks: 40, rand: makeRandom(seed * 53) });
  const state = { text, pencil };
  let holeX = H * 0.42;

  async function repaint(next = {}) {
    Object.assign(state, next);
    await ensureFont(`400 60px ${FONTS.hand}`, state.text || 'A');
    holeX = paintTag(ctx, W, H, { ...state, paper: kraft }).holeX;
    tex.needsUpdate = true;
  }
  await repaint();

  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9, side: THREE.DoubleSide, envMap: kit.env, envMapIntensity: 0.12 });
  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  const object = new THREE.Group();
  object.add(mesh);
  // hole position in the tag's local space (for tying it to the bow)
  const hole = new THREE.Vector3(-width / 2 + (holeX / W) * width, 0, 0);
  return { object, mesh, texture: tex, hole, repaint, dispose() { tex.dispose(); mat.dispose(); geo.dispose(); mesh.customDepthMaterial.dispose(); } };
}
