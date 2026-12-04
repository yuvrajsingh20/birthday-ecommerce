/**
 * Procedural material textures, drawn on canvases: no image files, nothing downloaded. Everything is
 * seeded (three/random.js), so a texture is the same on every device and every visit.
 *
 *   paperCanvas({ size, base, fibres, specks, rand })  tileable paper/card with fibres and specks
 *   grainCanvas({ size, rand, amount })                 tileable grey grain (bump / roughness maps)
 *   deckleMask({ width, height, edge, rand })           alpha mask with a torn/deckled outline
 *   woodCanvas({ size, base, dark, light, rand })       tileable wood grain (streaks + bands + pores)
 *   toTexture(THREE, canvas, { repeat, srgb })          a ready CanvasTexture
 *   greyFrom(canvas)                                    a luminance copy (for bumpMap)
 *
 * Sizes are powers of two so mipmaps work everywhere. Keep them ≤ 1024 (budget: phones).
 */
import { makeRandom } from './random.js';

export function makeCanvas(w, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: false }) };
}

const hex = (c) => {
  const v = c.replace('#', '');
  const n = parseInt(v.length === 3 ? v.split('').map((x) => x + x).join('') : v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgba = ([r, g, b], a) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Tileable value noise in [0,1], `cells` lattice cells across, summed over octaves.
 * Returns a Float32Array of size*size.
 */
export function tileNoise(size, { cells = 8, octaves = 4, persistence = 0.5, rand = makeRandom(1) } = {}) {
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  let c = cells;
  for (let o = 0; o < octaves; o++) {
    const lattice = new Float32Array(c * c);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rand.next();
    const cellSize = size / c;
    for (let y = 0; y < size; y++) {
      const gy = y / cellSize;
      const y0 = Math.floor(gy) % c;
      const y1 = (y0 + 1) % c;
      let fy = gy - Math.floor(gy);
      fy = fy * fy * (3 - 2 * fy);
      for (let x = 0; x < size; x++) {
        const gx = x / cellSize;
        const x0 = Math.floor(gx) % c;
        const x1 = (x0 + 1) % c;
        let fx = gx - Math.floor(gx);
        fx = fx * fx * (3 - 2 * fx);
        const a = lattice[y0 * c + x0] + (lattice[y0 * c + x1] - lattice[y0 * c + x0]) * fx;
        const b = lattice[y1 * c + x0] + (lattice[y1 * c + x1] - lattice[y1 * c + x0]) * fx;
        out[y * size + x] += (a + (b - a) * fy) * amp;
      }
    }
    total += amp;
    amp *= persistence;
    c *= 2;
    if (c > size) break;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Draw a short stroke that wraps around the tile edges (so fibres tile seamlessly). */
function wrapStroke(ctx, size, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    ctx.save();
    ctx.translate(dx, dy);
    draw();
    ctx.restore();
  }
}

/**
 * Paper or card: a base colour mottled by low-frequency noise, fine grain, fibres (short curved
 * strokes, lighter and darker than the base) and a few specks. Tileable.
 * mottle: strength of the cloudy variation; grain: per-pixel noise; fibres: count; specks: count.
 */
export function paperCanvas({
  size = 512, base = '#F2E8D5', mottle = 0.05, grain = 0.035, fibres = 260, fibreLight = 0.07, fibreDark = 0.06,
  specks = 40, speckColor = '#5a4636', rand = makeRandom(7),
} = {}) {
  const { canvas, ctx } = makeCanvas(size);
  const rgb = hex(base);
  const cloud = tileNoise(size, { cells: 4, octaves: 5, rand });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const m = (cloud[i] - 0.5) * 2 * mottle;
    const g = (rand.next() - 0.5) * 2 * grain;
    const k = 1 + m + g;
    d[i * 4] = Math.max(0, Math.min(255, rgb[0] * k));
    d[i * 4 + 1] = Math.max(0, Math.min(255, rgb[1] * k));
    d[i * 4 + 2] = Math.max(0, Math.min(255, rgb[2] * k));
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const light = mix(rgb, [255, 255, 255], 0.55);
  const dark = mix(rgb, [40, 28, 20], 0.5);
  ctx.lineCap = 'round';
  for (let i = 0; i < fibres; i++) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const len = 4 + rand.next() * rand.next() * 26;
    const ang = rand.next() * Math.PI * 2;
    const bend = (rand.next() - 0.5) * len * 0.8;
    const isDark = rand.next() < 0.45;
    ctx.strokeStyle = rgba(isDark ? dark : light, (isDark ? fibreDark : fibreLight) * (0.5 + rand.next()));
    ctx.lineWidth = 0.6 + rand.next() * 0.9;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const cx = (x + ex) / 2 + Math.cos(ang + Math.PI / 2) * bend;
    const cy = (y + ey) / 2 + Math.sin(ang + Math.PI / 2) * bend;
    wrapStroke(ctx, size, () => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(cx, cy, ex, ey);
      ctx.stroke();
    });
  }
  const sp = hex(speckColor);
  for (let i = 0; i < specks; i++) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const r = 0.4 + rand.next() * rand.next() * 1.6;
    ctx.fillStyle = rgba(sp, 0.18 + rand.next() * 0.35);
    wrapStroke(ctx, size, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
  }
  return canvas;
}

/** Tileable grey grain for bump/roughness maps (mid-grey ± amount). */
export function grainCanvas({ size = 256, amount = 0.5, cells = 32, rand = makeRandom(11) } = {}) {
  const { canvas, ctx } = makeCanvas(size);
  const n = tileNoise(size, { cells, octaves: 3, rand });
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 128 + ((n[i] - 0.5) * 0.6 + (rand.next() - 0.5) * 0.4) * 255 * amount;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.max(0, Math.min(255, v));
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Luminance copy of a canvas (e.g. paper colour -> bumpMap). */
export function greyFrom(src, { contrast = 1 } = {}) {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const mean = sum / (d.length / 4);
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = Math.max(0, Math.min(255, 128 + (l - mean) * contrast));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Alpha mask (white = paper, transparent = torn away) for a deckled sheet: the outline wanders
 * inward by up to `edge` (fraction of the short side) with fine fibre-like irregularity.
 */
export function deckleMask({ width = 512, height = 512, edge = 0.025, rand = makeRandom(13) } = {}) {
  const { canvas, ctx } = makeCanvas(width, height);
  const e = Math.min(width, height) * edge;
  // Two wandering signals per side: a slow wave (the hand-torn line) plus fine fuzz (fibres).
  const signal = (n) => {
    const slow = [];
    let a = rand.next();
    let b = rand.next();
    for (let i = 0; i <= n; i++) {
      if (i % 12 === 0) { a = b; b = rand.next(); }
      const t = (i % 12) / 12;
      const s = t * t * (3 - 2 * t);
      slow.push(a + (b - a) * s);
    }
    return slow.map((v) => 0.25 + 0.6 * v + 0.15 * rand.next());
  };
  const n = 240;
  const pts = [];
  const side = (fx, fy) => {
    const sig = signal(n);
    for (let i = 0; i <= n; i++) { const k = sig[i] * e; pts.push(fx(i / n, k), fy(i / n, k)); }
  };
  side((t) => t * width, (t, k) => k);                     // top, left -> right
  side((t, k) => width - k, (t) => t * height);            // right, top -> bottom
  side((t) => (1 - t) * width, (t, k) => height - k);      // bottom, right -> left
  side((t, k) => k, (t) => (1 - t) * height);              // left, bottom -> top
  ctx.filter = 'blur(0.7px)'; // soft, fibrous edge instead of a cut line
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 2) (i ? ctx.lineTo : ctx.moveTo).call(ctx, pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fill();
  ctx.filter = 'none';
  return canvas;
}

/**
 * Tileable wood: long streaks along the grain (x), gently waving growth bands, fine pores, and a
 * slight colour drift. Reads as planed timber, not cartoon rings.
 */
export function woodCanvas({ size = 512, base = '#4A2C1D', dark = '#2C190F', light = '#6A4129', bands = 7, rand = makeRandom(17) } = {}) {
  const { canvas, ctx } = makeCanvas(size);
  const b = hex(base);
  const dk = hex(dark);
  const lt = hex(light);
  const warp = tileNoise(size, { cells: 2, octaves: 3, rand });
  const drift = tileNoise(size, { cells: 4, octaves: 3, rand });
  // per-row streak values: fine lines running the full length of the board
  const rows = new Float32Array(size);
  const rowNoise = tileNoise(size, { cells: 64, octaves: 3, rand });
  for (let y = 0; y < size; y++) rows[y] = rowNoise[y * size];
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const v = (y / size) * bands + (warp[i] - 0.5) * 0.9;
      const band = 0.5 + 0.5 * Math.sin(v * Math.PI * 2);
      const streak = rows[(y + Math.round((warp[i] - 0.5) * 10) + size) % size];
      let c = mix(b, lt, 0.28 * band + 0.18 * (drift[i] - 0.5));
      c = mix(c, dk, 0.42 * Math.pow(1 - band, 3) + 0.35 * Math.max(0, streak - 0.55));
      if (rand.next() < 0.004) c = mix(c, dk, 0.5); // pores
      d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Wrap a canvas in a CanvasTexture: repeat-wrapped, mipmapped, sRGB unless it is a data map. */
export function toTexture(THREE, canvas, { repeat = [1, 1], srgb = true, anisotropy = 4, wrap = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat[0], repeat[1]); }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Brushed metal: fine streaks along x on mid grey (use as roughnessMap/bumpMap) or tinted (map).
 * Tileable in x; rows are independent so it tiles in y too.
 */
export function brushedCanvas({ size = 256, base = '#808080', streaks = 900, strength = 0.18, rand = makeRandom(19) } = {}) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < streaks; i++) {
    const y = rand.next() * size;
    const x = rand.next() * size;
    const len = size * (0.15 + rand.next() * 0.6);
    const light = rand.next() < 0.5;
    ctx.strokeStyle = light ? `rgba(255,255,255,${strength * rand.next()})` : `rgba(0,0,0,${strength * rand.next()})`;
    ctx.lineWidth = 0.5 + rand.next() * 0.8;
    for (const dx of [-size, 0]) { ctx.beginPath(); ctx.moveTo(x + dx, y); ctx.lineTo(x + dx + len, y); ctx.stroke(); }
  }
  return canvas;
}
