/**
 * Foil balloons (the foil-balloons add-on, scene 4 and the builder's step 3): silver foil letters of the
 * recipient's first name and gold numbers for the age, tied with thin threads to the box's outer
 * front-left corner at table level. They rise from behind that corner as the north wall lands, each
 * inflating from flat foil (scale z 0.1 -> 1, 300 ms), sway on their threads (omega 3, zeta 0.15) and
 * stay for the finale.
 *
 *   Puffy letters: an Anek 800 glyph on canvas, blurred 14 px into a height field that displaces a
 *   48 x 48 grid (32 x 32 on the low tier) once, at build time (cells wholly outside the letter are
 *   dropped); the back is the same field mirrored; the outline is the glyph dilated by a heat-sealed
 *   seam (alphaMap, alphaTest), so the letter's own silhouette comes from the type, not the grid.
 *   Material: metalness 1, roughness 0.22, a crinkle normal map (0.35), kit.env at 1.0.
 *   Names that are not Latin, or longer than 8 graphemes, get ONE foil banner instead: a 1.2 x 0.22
 *   ribbon with swallowtail ends, the name die-cut through it, a static ripple, two threads.
 *
 *   const foil = await createFoilBalloons(THREE, kit, { name, age, tier, rand, layout });
 *     layout: foilLayout(THREE, 'film' | 'bench') or your own { knot, from, name, digits, face }
 *   scene.add(foil.object)  (world space; the film world keeps it: fw.keep('foil-balloons', foil))
 *   foil.rise({ stagger, at })     film: one by one from behind the corner (at: ms from now)
 *                                  -> [ms from now at which each one starts inflating] (for the crinkle sfx)
 *   foil.settle()                  all risen, inflated, still (settle / reduced motion)
 *   foil.hide()                    folded away out of sight (before they rise)
 *   foil.setBreeze(k)              0..1 the fan's draft (0: they come to rest and the loop sleeps)
 *   foil.nudge(k)                  a puff of air (a wall landing)
 *   bench: await foil.setText(name, age); foil.inflate({ stagger }) -> [ms offsets]
 *   foil.count, foil.kind ('letters' | 'banner' | 'none'), foil.rests (rest positions), foil.bounds()
 *   -> { center, radius } (to frame them), foil.update(dt) -> moving, foil.dispose()
 *
 * The name is raw user text: drawn only with canvas fillText (one glyph per foil letter, which is what a
 * foil letter is; the banner's name as one whole line), never as HTML.
 */
import { makeCanvas } from '../../three/canvas-tex.js';
import { ensureFont } from '../../three/text.js';
import { makeRandom } from '../../three/random.js';
import { fixedStep, EASE, smoothstep } from '../../three/motion.js';
import { FONTS } from '../label.js';
import { crinkleHeightCanvas } from '../lid.js';

export const FOIL = Object.freeze({
  silver: '#D9D6CF',
  gold: '#C9A227',
  letter: 0.2,          // world size of a letter's square
  digit: 0.27,
  depth: 0.024,         // puff, each side
  canvas: 192,
  sigma: 14,
  seam: 6,
  omega: 3,
  zeta: 0.15,
  inflateMs: 300,
  riseMs: 950,
  banner: { w: 1.2, h: 0.22 },
  thread: 0.002,
  maxLetters: 8,
});

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s));
const LATIN = /^\p{Script=Latin}$/u;
const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

/** 'letters' (Latin, at most 8 graphemes), 'banner' (anything else), or 'none' (no name). */
export function foilKind(name) {
  const g = graphemes(firstName(name));
  if (!g.length) return 'none';
  return g.length <= FOIL.maxLetters && g.every((c) => LATIN.test(c)) ? 'letters' : 'banner';
}

/* ------------------------------------------------------------------ painters (2D) */

/** Separable box blur, `passes` times (3 passes of width w ≈ a Gaussian of sigma). Zero outside. */
function blur(src, W, H, sigma, passes = 3) {
  const w = Math.sqrt((12 * sigma * sigma) / passes + 1);
  const r = Math.max(1, Math.round((w - 1) / 2));
  let a = Float32Array.from(src);
  let b = new Float32Array(W * H);
  const n = 1 / (2 * r + 1);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      const row = y * W;
      let acc = 0;
      for (let x = 0; x <= r && x < W; x++) acc += a[row + x];
      for (let x = 0; x < W; x++) {
        b[row + x] = acc * n;
        const add = x + r + 1;
        const sub = x - r;
        if (add < W) acc += a[row + add];
        if (sub >= 0) acc -= a[row + sub];
      }
    }
    [a, b] = [b, a];
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = 0; y <= r && y < H; y++) acc += a[y * W + x];
      for (let y = 0; y < H; y++) {
        b[y * W + x] = acc * n;
        const add = y + r + 1;
        const sub = y - r;
        if (add < H) acc += a[add * W + x];
        if (sub >= 0) acc -= a[sub * W + x];
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

function channel(ctx, W, H) {
  const d = ctx.getImageData(0, 0, W, H).data;
  const out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 1] / 255;
  return out;
}

/**
 * One foil letter: the alpha (the glyph grown by the heat-sealed seam) and the puff (the glyph blurred
 * into a height field, 0 at the seam's edge, 1 in the fattest stroke). Plain 2D: the classic path may
 * reuse it. -> { alpha: canvas, height: Float32Array, cover: Float32Array, size, box: { x0, x1, y0, y1 } }
 */
/** One font size for a whole row (foil letters come in one height): the largest at which every glyph fits. */
export function foilFontSize(chars, { size = FOIL.canvas, family = FONTS.ui, weight = 800, seam = FOIL.seam } = {}) {
  const { ctx } = makeCanvas(8, 8);
  const room = size - 2 * (seam + 12);
  let fs = Math.round(size * 0.74);
  ctx.font = `${weight} ${fs}px ${family}`;
  for (const ch of chars) {
    const m = ctx.measureText(ch);
    const gw = (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width);
    const gh = (m.actualBoundingBoxAscent || fs * 0.72) + (m.actualBoundingBoxDescent || 0);
    const k = Math.min(1, room / Math.max(1, gw), room / Math.max(1, gh));
    if (k < 1) { fs = Math.floor(fs * k); ctx.font = `${weight} ${fs}px ${family}`; }
  }
  return fs;
}

export function foilGlyph(ch, { size = FOIL.canvas, family = FONTS.ui, weight = 800, sigma = FOIL.sigma, seam = FOIL.seam, fontSize = 0 } = {}) {
  const { canvas, ctx } = makeCanvas(size);
  const fs = fontSize || foilFontSize([ch], { size, family, weight, seam });
  ctx.font = `${weight} ${fs}px ${family}`;
  const m = ctx.measureText(ch);
  const left = m.actualBoundingBoxLeft || 0;
  const right = m.actualBoundingBoxRight || m.width;
  const asc = m.actualBoundingBoxAscent || fs * 0.72;
  const desc = m.actualBoundingBoxDescent || 0;
  const x = size / 2 + (left - right) / 2;
  const y = size / 2 + (asc - desc) / 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(ch, x, y);
  const glyph = channel(ctx, size, size);
  // the outline: the glyph and its sealed seam (rounded, as foil is welded)
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  ctx.lineJoin = 'round';
  ctx.lineWidth = seam * 2;
  ctx.fillText(ch, x, y);
  ctx.strokeText(ch, x, y);
  const cover = channel(ctx, size, size);
  // the puff
  const hb = blur(glyph, size, size, sigma);
  let max = 1e-6;
  for (let i = 0; i < hb.length; i++) if (hb[i] > max) max = hb[i];
  const edge = blur(cover, size, size, 2.2, 2);
  const height = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = Math.pow(hb[i] / max, 0.62) * smoothstep(0.5, 0.95, edge[i]);
  // the outline's box (for spacing and the tie point)
  let x0 = size;
  let x1 = 0;
  let y0 = size;
  let y1 = 0;
  for (let yy = 0; yy < size; yy++) for (let xx = 0; xx < size; xx++) {
    if (cover[yy * size + xx] > 0.5) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
  }
  if (x1 < x0) { x0 = 0; x1 = size - 1; y0 = 0; y1 = size - 1; }
  return { alpha: canvas, height, cover, size, box: { x0, x1, y0, y1 } };
}

/** A tangent-space normal map from a height canvas (the foil's crinkle). */
function normalFromHeight(src, strength = 2.4) {
  const W = src.width;
  const H = src.height;
  const s = src.getContext('2d').getImageData(0, 0, W, H).data;
  const { canvas, ctx } = makeCanvas(W, H);
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const h = (x, y) => s[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * W + x) * 4;
      d[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      d[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      d[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** The banner's cut: a ribbon with swallowtail ends, the name cut through it (white = foil). */
export function paintBannerMask(ctx, W, H, name, { family = FONTS.ui } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const notch = H * 0.42;
  const inset = H * 0.06;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, inset); ctx.lineTo(W, inset); ctx.lineTo(W - notch, H / 2); ctx.lineTo(W, H - inset); ctx.lineTo(0, H - inset); ctx.lineTo(notch, H / 2);
  ctx.closePath();
  ctx.fill();
  let size = Math.round(H * 0.6);
  for (; size > 12; size -= 2) {
    ctx.font = `800 ${size}px ${family}`;
    if (ctx.measureText(name).width <= W - notch * 2 - H * 0.5) break;
  }
  const m = ctx.measureText(name);
  const asc = m.actualBoundingBoxAscent || size * 0.72;
  const desc = m.actualBoundingBoxDescent || size * 0.2;
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(name, W / 2, H / 2 + (asc - desc) / 2);
  ctx.restore();
}

/* ------------------------------------------------------------------ geometry */

/** A grid displaced by the height field: front +z, back mirrored; only cells the outline touches. */
function puffGeometry(THREE, glyph, worldSize, grid, depth) {
  const S = glyph.size;
  const G = grid;
  const hAt = (arr, fx, fy) => {
    const x = Math.max(0, Math.min(S - 1.001, fx));
    const y = Math.max(0, Math.min(S - 1.001, fy));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const i = y0 * S + x0;
    return (arr[i] * (1 - tx) + arr[i + 1] * tx) * (1 - ty) + (arr[i + S] * (1 - tx) + arr[i + S + 1] * tx) * ty;
  };
  const pos = new Float32Array(G * G * 2 * 3);
  const uv = new Float32Array(G * G * 2 * 2);
  for (let iy = 0; iy < G; iy++) {
    for (let ix = 0; ix < G; ix++) {
      const u = ix / (G - 1);
      const v = iy / (G - 1);
      const h = hAt(glyph.height, u * (S - 1), v * (S - 1));
      const x = (u - 0.5) * worldSize;
      const y = (0.5 - v) * worldSize;
      for (const side of [0, 1]) {
        const k = side * G * G + iy * G + ix;
        pos[k * 3] = x;
        pos[k * 3 + 1] = y;
        pos[k * 3 + 2] = (side ? -1 : 1) * depth * h;
        uv[k * 2] = u;
        uv[k * 2 + 1] = 1 - v;
      }
    }
  }
  const idx = [];
  const cell = S / (G - 1);
  for (let iy = 0; iy < G - 1; iy++) {
    for (let ix = 0; ix < G - 1; ix++) {
      // keep the cell if the outline reaches into it (corners, middle, with a little margin)
      let c = 0;
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) c = Math.max(c, hAt(glyph.cover, (ix + ox) * cell, (iy + oy) * cell));
      if (c < 0.02) continue;
      const a = iy * G + ix;
      const b = a + 1;
      const d = a + G;
      const e = d + 1;
      idx.push(a, d, b, b, d, e);                         // front (+z)
      const o = G * G;
      idx.push(o + a, o + b, o + d, o + b, o + e, o + d); // back (-z)
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A ribbon with a still ripple (and a little pillow, it is inflated). */
function bannerGeometry(THREE, w, h, rand) {
  const g = new THREE.PlaneGeometry(w, h, 72, 8);
  const pos = g.attributes.position;
  const ph = rand.range(0, 6.28);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const pillow = 1 - Math.pow((2 * y) / h, 2);
    pos.setZ(i, 0.022 * Math.sin((x / 0.55) * Math.PI * 2 + ph) + 0.008 * Math.sin((x / 0.21) * Math.PI * 2 + 1.3) + 0.012 * pillow + y * 0.05 * Math.sin((x / 0.7) * Math.PI));
  }
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------ the part */

/**
 * Where they float. 'film': tied to the box's outer front-left corner at table level, the name row up and
 * out to the front-left, the age below it (clear of the box, so they stay when it closes in the finale).
 * 'bench' (the builder's step 3): above the open north wall, centred, tied at that panel's far edge.
 * A row is placed by its right end (`right`) or its middle (`center`), at height y and depth z.
 */
export function foilLayout(THREE, kind = 'film') {
  if (kind === 'bench') {
    return {
      knot: new THREE.Vector3(0, 0.075, -0.94),
      from: new THREE.Vector3(0, 0.16, -0.9),
      name: { center: 0, y: 1.2, z: -1.02 },
      digits: { center: 0, y: 0.92, z: -0.97 },
      face: new THREE.Vector3(0.1, 1.8, 3.2),
    };
  }
  return defaultLayout(THREE);
}

function defaultLayout(THREE) {
  return {
    knot: new THREE.Vector3(-0.53, 0.004, 0.53),
    from: new THREE.Vector3(-0.62, 0.1, 0.6),              // behind the corner, low: where they rise from
    // up and out to the front-left, leaning away from the fan's draft (clear of the box and its walls)
    name: { right: -0.6, y: 1.0, z: 1.05 },
    digits: { right: -0.66, y: 0.68, z: 1.16 },
    face: new THREE.Vector3(0.2, 2.2, 3.6),                 // turn toward the viewer's side of the room
  };
}

export async function createFoilBalloons(THREE, kit, { name = '', age = null, tier = 'mid', rand = makeRandom(57), layout = null, breeze = 1, onShadow = null } = {}) {
  const object = new THREE.Group();
  object.name = 'foil-balloons';
  const L = layout || defaultLayout(THREE);
  const grid = tier === 'low' ? 32 : 48;
  const crinkle = crinkleHeightCanvas(256, makeRandom(5701));
  const normalTex = new THREE.CanvasTexture(normalFromHeight(crinkle, 2.4));
  normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;
  normalTex.repeat.set(2, 2);
  normalTex.colorSpace = THREE.NoColorSpace;
  const threadMat = new THREE.MeshStandardMaterial({ color: '#E9E1D0', roughness: 0.7, envMap: kit.env, envMapIntensity: 0.2 });
  const RS = 6; // thread sides
  let items = [];
  let kind = 'none';
  let threadMesh = null;
  let breezeK = breeze;
  let simT = 0;
  const stepState = {};
  let disposed = false;
  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const X = new THREE.Vector3(1, 0, 0);
  const Z = new THREE.Vector3(0, 0, 1);

  function foilMaterial(color, alpha) {
    const mat = new THREE.MeshStandardMaterial({
      color, metalness: 1, roughness: 0.22, envMap: kit.env, envMapIntensity: 1.0,
      normalMap: normalTex, normalScale: new THREE.Vector2(0.35, 0.35), alphaMap: alpha, alphaTest: 0.5,
    });
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: alpha, alphaTest: 0.5 });
    return { mat, depth };
  }
  const tex = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t; };

  function disposeItems() {
    for (const it of items) {
      it.mesh.removeFromParent();
      it.mesh.geometry.dispose();
      it.mat.dispose();
      it.depth.dispose();
      it.alpha.dispose();
    }
    items = [];
    if (threadMesh) { threadMesh.removeFromParent(); threadMesh.geometry.dispose(); threadMesh = null; }
  }

  /** One item: a mesh, its rest place, its thread's tie point (item-local), its sway state. */
  function addItem({ geometry, color, alpha, size, tie, rest, yaw, roll, threads = [tie], doubleSide = false, row = 0 }) {
    const { mat, depth } = foilMaterial(color, alpha);
    if (doubleSide) { mat.side = THREE.DoubleSide; depth.side = THREE.DoubleSide; }
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.customDepthMaterial = depth;
    mesh.castShadow = tier === 'high'; // their soft shadows fall far off on the table: one draw each, high tier only
    mesh.receiveShadow = false;
    object.add(mesh);
    const it = {
      mesh, mat, depth, alpha, size, threads, rest: rest.clone(), yaw, roll, row,
      ax: 0, az: 0, vax: 0, vaz: 0,
      phase: [rand.range(0, 6.28), rand.range(0, 6.28), rand.range(0.8, 1.2)],
      riseAt: 0, state: 'up', infl: 1, pos: rest.clone(),
    };
    items.push(it);
    return it;
  }

  async function build(nextName, nextAge) {
    disposeItems();
    const first = firstName(nextName);
    kind = foilKind(first);
    const digits = nextAge ? String(nextAge).replace(/[^0-9]/g, '').slice(0, 3) : '';
    const faceYaw = (p) => Math.atan2(L.face.x - p.x, L.face.z - p.z);
    if (kind === 'letters' || digits) await ensureFont(`800 140px ${FONTS.ui}`, `${first.toLocaleUpperCase('en')}${digits}` || 'A');
    if (disposed) return;
    // a row laid right to left from its right end, each glyph as wide as its outline
    const row = (chars, spec, size, color, rowIndex) => {
      const fontSize = foilFontSize(chars);
      const glyphs = chars.map((ch) => foilGlyph(ch, { fontSize }));
      const widths = glyphs.map((g) => ((g.box.x1 - g.box.x0 + 1) / g.size) * size);
      const span = widths.reduce((a, w, j) => a + w * (j ? 0.93 : 1), 0);
      let x = spec.right != null ? spec.right : (spec.center || 0) + span / 2;
      for (let j = glyphs.length - 1; j >= 0; j--) {
        const g = glyphs[j];
        const w = widths[j];
        const cx = x - w / 2 - (((g.box.x0 + g.box.x1) / 2 / g.size) - 0.5) * size;
        const rest = new THREE.Vector3(cx, spec.y + rand.range(-0.012, 0.012), spec.z + rand.range(-0.015, 0.015));
        const tie = new THREE.Vector3((((g.box.x0 + g.box.x1) / 2) / g.size - 0.5) * size, (0.5 - g.box.y1 / g.size) * size + 0.004, 0);
        const geometry = puffGeometry(THREE, g, size, grid, FOIL.depth * (size / FOIL.letter));
        addItem({ geometry, color, alpha: tex(g.alpha), size, tie, rest, yaw: faceYaw(rest) + rand.range(-0.06, 0.06), roll: rand.range(-0.04, 0.04), row: rowIndex });
        x -= w * 0.93;
      }
    };
    if (kind === 'letters') row(graphemes(first).map((c) => c.toLocaleUpperCase('en')), L.name, FOIL.letter, FOIL.silver, 0);
    else if (kind === 'banner') {
      const { w, h } = FOIL.banner;
      const cw = 1024;
      const ch = Math.round((cw * h) / w);
      await ensureFont(`800 ${Math.round(ch * 0.6)}px ${FONTS.ui}`, first);
      if (disposed) return;
      const c = makeCanvas(cw, ch);
      paintBannerMask(c.ctx, cw, ch, first);
      const rest = new THREE.Vector3(L.name.right != null ? L.name.right - w / 2 : (L.name.center || 0), L.name.y, L.name.z);
      const ties = [new THREE.Vector3(-w * 0.44, -h * 0.42, 0), new THREE.Vector3(w * 0.44, -h * 0.42, 0)];
      addItem({ geometry: bannerGeometry(THREE, w, h, rand), color: FOIL.silver, alpha: tex(c.canvas), size: h, tie: ties[0], threads: ties, rest, yaw: faceYaw(rest) * 0.6, roll: rand.range(-0.03, 0.03), doubleSide: true });
    }
    if (digits) row(digits.split(''), L.digits, FOIL.digit, FOIL.gold, 1);
    // the threads: one merged mesh, re-laid while anything sways
    const nThreads = items.reduce((n, it) => n + it.threads.length, 0);
    if (nThreads) {
      const vps = (RS + 1) * 2;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nThreads * vps * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nThreads * vps * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const idx = [];
      for (let t = 0; t < nThreads; t++) for (let s = 0; s < RS; s++) { const a = t * vps + s; const b = a + RS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      g.setIndex(idx);
      threadMesh = new THREE.Mesh(g, threadMat);
      threadMesh.name = 'foil-threads';
      threadMesh.frustumCulled = false;
      object.add(threadMesh);
    }
    for (const it of items) { it.state = 'up'; it.infl = 1; it.pos.copy(it.rest); }
    place(true);
  }

  /* ---------------- per frame */
  function placeItem(it) {
    const m = it.mesh;
    m.position.copy(it.pos);
    // most of a foil balloon's life in the draft is a slow turn on its thread, not a swing
    _e.set(it.ax * 0.8, it.yaw + it.az * 3.2, it.roll - it.az * 1.2, 'YXZ');
    m.quaternion.setFromEuler(_e);
    const s = 0.82 + 0.18 * Math.min(1, it.infl * 1.4);
    m.scale.set(s, s, 0.1 + 0.9 * it.infl);
    m.visible = it.state !== 'hidden';
  }
  function writeThreads() {
    if (!threadMesh) return;
    const pos = threadMesh.geometry.attributes.position.array;
    const nrm = threadMesh.geometry.attributes.normal.array;
    const vps = (RS + 1) * 2;
    let t = 0;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const u = new THREE.Vector3();
    const w = new THREE.Vector3();
    for (const it of items) {
      it.mesh.updateMatrix();
      for (const tie of it.threads) {
        a.copy(L.knot);
        b.copy(tie).applyMatrix4(it.mesh.matrix);
        if (it.state === 'hidden') b.copy(a);
        dir.subVectors(b, a);
        const len = dir.length() || 1e-6;
        dir.divideScalar(len);
        u.set(0, 1, 0).cross(dir);
        if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
        u.normalize();
        w.crossVectors(dir, u).normalize();
        for (let s = 0; s <= RS; s++) {
          const ang = (s / RS) * Math.PI * 2;
          const cx = Math.cos(ang);
          const sy = Math.sin(ang);
          for (const [end, p] of [[0, a], [1, b]]) {
            const k = (t * vps + end * (RS + 1) + s) * 3;
            const nx = u.x * cx + w.x * sy;
            const ny = u.y * cx + w.y * sy;
            const nz = u.z * cx + w.z * sy;
            pos[k] = p.x + nx * FOIL.thread; pos[k + 1] = p.y + ny * FOIL.thread; pos[k + 2] = p.z + nz * FOIL.thread;
            nrm[k] = nx; nrm[k + 1] = ny; nrm[k + 2] = nz;
          }
        }
        t++;
      }
    }
    threadMesh.geometry.attributes.position.needsUpdate = true;
    threadMesh.geometry.attributes.normal.needsUpdate = true;
  }
  function place(force) {
    for (const it of items) placeItem(it);
    if (force !== false) writeThreads();
  }

  const W2 = FOIL.omega * FOIL.omega;
  const C2 = 2 * FOIL.zeta * FOIL.omega;
  function step(h) {
    simT += h;
    for (const it of items) {
      if (it.state === 'hidden') continue;
      let fx = 0;
      let fz = 0;
      if (breezeK > 0) {
        // one draft for the whole bunch (they move together), each a little out of step
        const p = it.phase;
        const lag = (p[0] - 3.14) * 0.12;
        fx = breezeK * p[2] * (0.05 * Math.sin((simT + lag) * 0.71) + 0.02 * Math.sin(simT * 1.63 + p[1]));
        fz = breezeK * p[2] * (0.06 * Math.sin((simT + lag) * 0.57 + 1.3) + 0.02 * Math.sin(simT * 1.29 + p[0]));
      }
      it.vax += (-W2 * it.ax - C2 * it.vax + fx) * h;
      it.vaz += (-W2 * it.az - C2 * it.vaz + fz) * h;
      it.ax += it.vax * h;
      it.az += it.vaz * h;
    }
  }

  function update(dt) {
    if (disposed || !items.length) return false;
    const now = performance.now();
    let moving = false;
    fixedStep(stepState, Math.min(dt || 0, 0.1), 1 / 120, 4, step);
    for (const it of items) {
      if (it.state === 'hidden') continue;
      if (it.state === 'rising') {
        const t = now - it.riseAt;
        if (t < 0) { it.mesh.visible = false; moving = true; continue; }
        const e = Math.min(1, t / FOIL.riseMs);
        it.infl = EASE.outBack(Math.min(1, t / FOIL.inflateMs), 1.3);
        it.from = it.from || L.from;
        it.pos.lerpVectors(it.from, it.rest, EASE.lift(e));
        it.pos.x += Math.sin(e * Math.PI) * 0.05 * (it.phase[2] - 1) * 4;
        if (e >= 1) { it.state = 'up'; it.infl = 1; it.pos.copy(it.rest); it.vaz += 0.03 * Math.sign(it.phase[2] - 1 || 1); }
        moving = true;
      }
      if (it.state === 'up') {
        // sway about the knot: the thread swings the balloon's rest offset (a little: they're close)
        _v.subVectors(it.rest, L.knot);
        _q.setFromAxisAngle(X, it.ax * 0.4);
        _v.applyQuaternion(_q);
        _q.setFromAxisAngle(Z, -it.az * 0.4);
        _v.applyQuaternion(_q);
        it.pos.copy(L.knot).add(_v);
        if (Math.abs(it.vax) + Math.abs(it.vaz) > 1e-4 || Math.abs(it.ax) + Math.abs(it.az) > 1e-4 || breezeK > 0) moving = true;
      }
    }
    if (moving) { place(); if (onShadow) onShadow(); }
    return moving;
  }

  await build(name, age);

  const foil = {
    object,
    get kind() { return kind; },
    get count() { return items.length; },
    get items() { return items.map((it) => it.mesh); },
    /** Where each one floats at rest (world space), e.g. to frame them. */
    get rests() { return items.map((it) => it.rest.clone()); },
    /** A sphere round all of them at rest, each with its own size (a banner is wide): { center, radius }. */
    bounds() {
      if (!items.length) return { center: L.knot.clone(), radius: 0.2 };
      const box = new THREE.Box3();
      for (const it of items) {
        const half = (kind === 'banner' && it.threads.length > 1 ? FOIL.banner.w : it.size) / 2;
        box.expandByPoint(_v.set(it.rest.x - half, it.rest.y - it.size / 2, it.rest.z - 0.05));
        box.expandByPoint(_v.set(it.rest.x + half, it.rest.y + it.size / 2, it.rest.z + 0.05));
      }
      const center = box.getCenter(new THREE.Vector3());
      return { center, radius: box.getSize(new THREE.Vector3()).length() / 2 };
    },
    layout: L,
    hide() { for (const it of items) { it.state = 'hidden'; it.mesh.visible = false; } place(); },
    /** One by one from behind the corner; returns when (ms from now) each one starts to inflate. */
    rise({ stagger = 300, at = 0 } = {}) {
      const now = performance.now();
      const out = [];
      items.slice().sort((a, b) => a.row - b.row || a.rest.x - b.rest.x).forEach((it, j) => {
        it.state = 'rising';
        it.riseAt = now + at + j * stagger;
        it.infl = 0;
        it.from = _v2.copy(L.from).add(new THREE.Vector3((it.rest.x - L.knot.x) * 0.08, 0, 0)).clone();
        it.ax = it.az = it.vax = it.vaz = 0;
        out.push(at + j * stagger);
      });
      update(0);
      return out;
    },
    inflate({ stagger = 300, at = 0 } = {}) { return foil.rise({ stagger, at }); },
    settle() {
      for (const it of items) { it.state = 'up'; it.infl = 1; it.ax = it.az = it.vax = it.vaz = 0; it.pos.copy(it.rest); }
      place();
    },
    setBreeze(k) { breezeK = Math.max(0, Math.min(1, Number(k) || 0)); },
    nudge(k = 1) { for (const it of items) { it.vax += 0.03 * k * (it.phase[2] - 0.5); it.vaz += 0.04 * k * (0.6 + 0.4 * Math.sin(it.phase[0])); } },
    async setText(nextName, nextAge) { await build(nextName, nextAge); },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeItems();
      threadMat.dispose();
      normalTex.dispose();
      object.removeFromParent();
    },
  };
  return foil;
}
