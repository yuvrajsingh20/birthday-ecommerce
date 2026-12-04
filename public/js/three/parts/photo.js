/**
 * The sender's photos as real prints: the whole photo (contain fit, never cropped, never filtered) on
 * 1.5 mm card with a white border, a paper core on the thin edges, and the caption handwritten on the back
 * (Kalam, ballpoint).
 *
 *   const card = await createPhotoCard(THREE, { url, caption, width: 0.12, maxSide: 1024 });
 *   scene.add(card.object);   // centred, front facing +z, `card.height` tall
 *   card.front / card.back    // the two face materials (the back's paper also covers the edges, so a card
 *                             // is two draw calls)
 *
 * Prints that hang in a binding (the flip stand, box/parts/flipstand.js) take a few more options:
 *   bind: { strip, holes: [x, ...], r, y }  an extra top margin `strip` (world units) with round holes
 *                       punched through it: x from the card's centre, y from its top edge, radius r. A hole
 *                       that would not fit the card's width is left out.
 *   turnBack: true      the back is written to be read when the card is flipped over its top edge (as a
 *                       desk calendar's backs are), not turned sideways like a book's page
 *   maxHeight           the card narrows to fit this height (the photo stays whole)
 *   transparent: true   the faces can fade (opacity), for reduced-motion cross-fades
 *   allowMissing: true  a photo that can't load becomes a blank print with pencil guides (card.missing)
 *   printed: 0..1       how much of the photo has printed yet, top down (the builder's upload progress);
 *                       keepSource: true keeps the decoded photo so setPrinted() can repaint
 *   await card.setCaption(text)   card.setPrinted(p)   card.shrink(maxSide = 256)   card.dispose()
 *
 * photoCanvas(url, { maxSide }) downsizes once so five photos fit a phone's GPU budget: 1024 px long
 * edge on mid/high, 768 on low. Painters (plain 2D, no Three.js; the classic path can reuse them):
 * photoLayout(), paintPhotoFront(ctx, layout, opts), paintPhotoBack(ctx, layout, opts).
 * The caption is raw user text: it is drawn with canvas fillText only, whole lines, never HTML.
 */
import { makeCanvas, paperCanvas } from '../canvas-tex.js';
import { ensureFont, wrapLines } from '../text.js';
import { loadImage } from './cutout.js';
import { makeRandom } from '../random.js';

/** Kalam (Latin + Devanagari) is a pen's hand; the Tiro face covers any script Kalam lacks. */
const HAND = '"Kalam", "Tiro Devanagari Hindi", cursive';
const PAPER = '#fbf8f2';       // the print's white
const BACK_PAPER = '#efe6d6';  // the back's cream
const BALLPOINT = '#2B3A8F';
const PENCIL = 'rgba(110,106,100,0.42)';

export async function photoCanvas(url, { maxSide = 1024 } = {}) {
  const img = await loadImage(url);
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * k));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/**
 * Where everything goes on a print, in canvas px, for a photo of pw x ph px shown `width` world units wide.
 * Returns { W, H, b, strip, photo: { x, y, w, h }, holes: [{ x, y, r }], width, height } (width/height in
 * world units, after maxHeight).
 */
export function photoLayout(pw, ph, { width = 0.12, border = 0.06, bind = null, maxHeight = 0 } = {}) {
  const b = Math.round(Math.max(pw, ph) * border);
  const W = pw + b * 2;
  const body = ph + b * 2;                   // the print without the binding strip, px
  const S = bind && bind.strip > 0 ? bind.strip : 0; // world units
  let w = width;
  if (maxHeight > 0 && (w * body) / W + S > maxHeight) w = Math.max(0.01, ((maxHeight - S) * W) / body);
  const pxPerUnit = W / w;
  const strip = Math.round(S * pxPerUnit);
  const H = body + strip;
  const holes = [];
  if (bind && Array.isArray(bind.holes)) {
    const r = (bind.r || 0.01) * pxPerUnit;
    const y = (bind.y || 0.02) * pxPerUnit;
    for (const x of bind.holes) {
      if (Math.abs(x) + (bind.r || 0.01) + 0.012 > w / 2) continue; // too narrow a card for this hole
      holes.push({ x: W / 2 + x * pxPerUnit, y, r });
    }
  }
  return { W, H, b, strip, photo: { x: b, y: strip + b, w: pw, h: ph }, holes, width: w, height: (w * H) / W };
}

function punch(ctx, holes, mirror, W) {
  if (!holes || !holes.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (const hole of holes) {
    ctx.beginPath();
    ctx.arc(mirror ? W - hole.x : hole.x, hole.y, hole.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The print's face: white paper, the photo contained in its border (printed top down to `printed`), a
 * faint print edge, the binding holes. No photo: a blank print with pencil guides where it will go.
 */
export function paintPhotoFront(ctx, L, { photo = null, printed = 1, paper = PAPER } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, L.W, L.H);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, L.W, L.H);
  const p = L.photo;
  const k = Math.max(0, Math.min(1, printed));
  if (photo && k > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x, p.y, p.w, Math.round(p.h * k));
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, p.x, p.y, p.w, p.h);
    ctx.restore();
  }
  ctx.lineWidth = Math.max(1, L.b * 0.04);
  if (photo && k >= 1) {
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.strokeRect(p.x, p.y, p.w, p.h);
  } else {
    // where the photo will print: pencil crop marks (blank until valid)
    ctx.strokeStyle = PENCIL;
    ctx.setLineDash([L.b * 0.5, L.b * 0.35]);
    ctx.strokeRect(p.x + 0.5, p.y + Math.round(p.h * k) + 0.5, p.w - 1, p.h - Math.round(p.h * k) - 1);
    ctx.setLineDash([]);
  }
  punch(ctx, L.holes, false, L.W);
  ctx.restore();
}

/**
 * The back: cream paper, the caption in a ballpoint hand (centred on the photo's area, not quite level,
 * up to three lines), the binding holes (mirrored: the back face reads from behind). `turn`: written
 * upside down relative to the face, so it reads when the card is flipped over its top edge.
 * Call `await ensureFont(handFont(size), caption)` first; this painter is synchronous.
 */
export function paintPhotoBack(ctx, L, { caption = '', paper = null, ink = BALLPOINT, turn = false, seed = 1 } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, L.W, L.H);
  if (paper) {
    for (let y = 0; y < L.H; y += paper.height) for (let x = 0; x < L.W; x += paper.width) ctx.drawImage(paper, x, y);
  } else {
    ctx.fillStyle = BACK_PAPER;
    ctx.fillRect(0, 0, L.W, L.H);
  }
  const text = String(caption || '').trim();
  if (text) {
    const area = { x: L.photo.x, y: L.photo.y, w: L.photo.w, h: L.photo.h };
    let size = Math.round(Math.min(area.w * 0.105, area.h * 0.2));
    let lines = [];
    for (; size >= 12; size -= 2) {
      ctx.font = handFont(size);
      lines = wrapLines(ctx, text, area.w * 0.8);
      if (lines.length <= 3 && lines.length * size * 1.3 <= area.h * 0.8) break;
    }
    if (lines.length > 3) lines = lines.slice(0, 3);
    const lh = size * 1.3;
    const r = makeRandom(seed * 7 + 3);
    ctx.translate(area.x + area.w / 2, area.y + area.h / 2);
    if (turn) ctx.rotate(Math.PI);
    ctx.rotate(r.range(-0.05, 0.03)); // written by hand, not quite level
    ctx.font = handFont(size);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.9;
    lines.forEach((line, i) => ctx.fillText(line, r.range(-1, 1) * size * 0.04, (i - (lines.length - 1) / 2) * lh));
  }
  ctx.restore();
  punch(ctx, L.holes, true, L.W);
}

export const handFont = (size) => `400 ${Math.round(size)}px ${HAND}`;

/** A blank stand-in photo (a print that could not load, or has not arrived yet). */
function blankSize(maxSide) { return { width: Math.round(maxSide), height: Math.round(maxSide * 0.75) }; }

export async function createPhotoCard(THREE, {
  url, caption = '', width = 0.12, border = 0.06, thickness = 0.0015, maxSide = 1024, seed = 1,
  ink = BALLPOINT, backPaper = BACK_PAPER, roughness = 0.45, anisotropy = 4,
  bind = null, turnBack = false, maxHeight = 0, transparent = false, allowMissing = false,
  printed = 1, keepSource = false, photo: given = null,
} = {}) {
  let photo = given;
  let missing = false;
  if (!photo && url) {
    try { photo = await photoCanvas(url, { maxSide }); } catch (err) { if (!allowMissing) throw err; missing = true; }
  } else if (!photo) missing = true;
  const src = photo || blankSize(Math.min(maxSide, 512));
  const L = photoLayout(src.width, src.height, { width, border, bind, maxHeight });
  const front = makeCanvas(L.W, L.H);
  const state = { printed: missing ? 0 : printed, caption: String(caption || ''), photo: missing ? null : photo };
  paintPhotoFront(front.ctx, L, { photo: state.photo, printed: state.printed });

  // the back: cream paper tiles (seeded), the caption in ballpoint; at most 512 px wide (it is only text)
  const BW = Math.min(512, L.W);
  const bk = BW / L.W;
  const BL = {
    W: BW,
    H: Math.max(2, Math.round(L.H * bk)),
    b: L.b * bk,
    strip: L.strip * bk,
    photo: { x: L.photo.x * bk, y: L.photo.y * bk, w: L.photo.w * bk, h: L.photo.h * bk },
    holes: L.holes.map((o) => ({ x: o.x * bk, y: o.y * bk, r: o.r * bk })),
  };
  const back = makeCanvas(BL.W, BL.H);
  const paper = paperCanvas({ size: 256, base: backPaper, fibres: 120, specks: 14, rand: makeRandom(seed * 13 + 1) });
  if (state.caption) await ensureFont(handFont(48), state.caption);
  paintPhotoBack(back.ctx, BL, { caption: state.caption, paper, ink, turn: turnBack, seed });

  const texOf = (canvas) => {
    const tx = new THREE.CanvasTexture(canvas);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = anisotropy;
    return tx;
  };
  let frontTex = texOf(front.canvas);
  let backTex = texOf(back.canvas);
  const cut = L.holes.length ? 0.5 : 0;
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness, alphaTest: cut, transparent });
  const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.92, alphaTest: cut, transparent });

  // BoxGeometry faces: +x, -x, +y, -y (the edges: the back's paper, sampled at a plain corner), +z front, -z back
  const geo = new THREE.BoxGeometry(L.width, L.height, thickness);
  const uv = geo.attributes.uv;
  const corner = [3 / BL.W, 1 - (BL.H - 3) / BL.H];
  for (let i = 0; i < 16; i++) uv.setXY(i, corner[0], corner[1]);
  uv.needsUpdate = true;
  const order = [];
  const idx = geo.index.array;
  const groups = geo.groups.slice().sort((a, b) => a.start - b.start);
  for (const g of groups) if (g.materialIndex === 4) for (let i = g.start; i < g.start + g.count; i++) order.push(idx[i]);
  const frontCount = order.length;
  for (const g of groups) if (g.materialIndex !== 4) for (let i = g.start; i < g.start + g.count; i++) order.push(idx[i]);
  geo.setIndex(order);
  geo.clearGroups();
  geo.addGroup(0, frontCount, 0);
  geo.addGroup(frontCount, order.length - frontCount, 1);

  const mesh = new THREE.Mesh(geo, [frontMat, backMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const object = new THREE.Group();
  object.add(mesh);
  if (!keepSource && state.printed >= 1) state.photo = null; // the face is painted; let the decoded copy go

  let shrunk = false;
  const card = {
    object,
    mesh,
    width: L.width,
    height: L.height,
    front: frontMat,
    back: backMat,
    layout: L,
    missing,
    photoAspect: src.width / src.height,
    get caption() { return state.caption; },
    get printed() { return state.printed; },
    /** The handwriting on the back (the builder types it; the film never changes it). */
    async setCaption(text) {
      const next = String(text || '');
      if (next === state.caption || shrunk) return;
      state.caption = next;
      if (next) await ensureFont(handFont(48), next);
      if (shrunk || state.caption !== next) return;
      paintPhotoBack(back.ctx, BL, { caption: next, paper, ink, turn: turnBack, seed });
      backTex.needsUpdate = true;
    },
    /** The print coming out top down (0..1); needs keepSource (or a photo still being printed). */
    setPrinted(p) {
      const k = Math.max(0, Math.min(1, p));
      if (Math.abs(k - state.printed) < 1e-3 || shrunk || missing) return;
      state.printed = k;
      paintPhotoFront(front.ctx, L, { photo: state.photo, printed: k });
      frontTex.needsUpdate = true;
      if (!keepSource && k >= 1) state.photo = null;
    },
    /** Swap both faces for small copies (memory budget once the photos have been looked at). */
    shrink(side = 256) {
      if (shrunk) return;
      shrunk = true;
      const small = (canvas) => {
        const k = Math.min(1, side / Math.max(canvas.width, canvas.height));
        const c = makeCanvas(Math.max(2, Math.round(canvas.width * k)), Math.max(2, Math.round(canvas.height * k)));
        c.ctx.imageSmoothingQuality = 'high';
        c.ctx.drawImage(canvas, 0, 0, c.canvas.width, c.canvas.height);
        return c.canvas;
      };
      const f = texOf(small(front.canvas));
      const b = texOf(small(back.canvas));
      frontTex.dispose();
      backTex.dispose();
      frontTex = f;
      backTex = b;
      frontMat.map = f;
      backMat.map = b;
      // the large canvases are no longer drawn from: give their memory back
      front.canvas.width = front.canvas.height = 1;
      back.canvas.width = back.canvas.height = 1;
      state.photo = null;
    },
    get shrunk() { return shrunk; },
    dispose() {
      geo.dispose();
      frontTex.dispose();
      backTex.dispose();
      frontMat.dispose();
      backMat.dispose();
      state.photo = null;
    },
  };
  return card;
}
