/**
 * Paper for the DOM, made once at boot from the same canvas recipes as the 3D kit
 * (three/canvas-tex.js), so the page, the sheets and the box share one paper (spec §2.2, §3.5).
 *
 *   --paper-rag     rag paper #F2E8D5: the page, every sheet, slips, labels. A 512 px tile, shown at
 *                   512 px (tokens.css --paper-rag-size)
 *   --paper-kraft   kraft board #B4875B: tags, chips, toasts, the share tag, the wipe sheet (256 px)
 *   --paper-inland  inland-letter blue #BCD3DC (256 px)
 *   --paper-mat     the builder's cutting mat #2F5A4C with its grid (the 2D stand-in for the bench)
 *   --speckle       a 4% speckle mask: rubber-stamp ink that didn't take (step numbers, stamps)
 *
 * Each is `url("blob:…")` in a custom property on :root. CSS pairs it with the flat colour, which shows
 * until the tile exists: `background: var(--rag) var(--paper-rag, none) 0 0 / var(--paper-rag-size)`.
 *
 * Self-running when imported (core/ui.js imports it, so every page has it). Importing it again, even
 * from another module URL, does nothing: the work is done once per page. The tiles are seeded, so they
 * are the same on every visit.
 *
 * Nothing here may hold up a frame or a tap (the lock screen's lean-in runs while the tiles are made).
 * Every tile is a generator that yields after a small slice of work (a band of noise or pixel rows, a
 * few dozen strokes: well under a millisecond each on a desktop), and the slices run only in idle time:
 * as many as fit in an idle period (at most 12 ms of them), or a 5 ms burst when the page stayed busy
 * and the idle request timed out.
 *
 * import { paperReady } from './paper.js';  // Promise<{ '--paper-rag': url, … }> once all are installed
 */
import { makeCanvas } from '../three/canvas-tex.js';
import { makeRandom } from '../three/random.js';

const FLAG = '__bdPaper';

/** At most this many noise samples or pixels per slice. */
const SLICE_PX = 4096;
/** Strokes or dots per slice. */
const SLICE_MARKS = 24;

/**
 * Rows per slice for a `size` px wide pass: a slow start (the first slices run before the engine has
 * compiled the loop, several times slower), doubling up to SLICE_PX samples.
 */
function* rowBands(size) {
  const most = Math.max(1, Math.floor(SLICE_PX / size));
  for (let rows = Math.max(1, most >> 3); ; rows = Math.min(most, rows * 2)) yield rows;
}

/** [custom property, maker] in the order they are needed (the page first). A maker returns a generator. */
const TILES = [
  ['--paper-rag', () => ragTile(makeRandom(0x7261))],
  ['--speckle', () => speckleMask(makeRandom(0x5354))],
  ['--paper-kraft', () => paperTile({
    size: 256, base: '#B4875B', mottle: 0.07, grain: 0.03, fibres: 130, fibreLight: 0.08, fibreDark: 0.07,
    specks: 6, speckColor: '#4a3020', rand: makeRandom(0x6b72),
  })],
  ['--paper-mat', () => matTile(makeRandom(0x6d61))],
  ['--paper-inland', () => paperTile({
    size: 256, base: '#BCD3DC', mottle: 0.03, grain: 0.02, fibres: 70, fibreLight: 0.1, fibreDark: 0.04,
    specks: 0, rand: makeRandom(0x696e),
  })],
];

const hex = (c) => {
  const n = parseInt(c.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = ([r, g, b], a) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

/**
 * three/canvas-tex.js tileNoise (tileable value noise in [0, 1], `cells` lattice cells across, summed
 * over octaves), a band of rows at a time. The lattice is drawn in the same order, so it is the same
 * noise. Use as `const n = yield* noise(size, opts)`.
 */
function* noise(size, { cells, octaves, persistence = 0.5, rand }) {
  const out = new Float32Array(size * size);
  const bands = rowBands(size);
  let rows = bands.next().value;
  let done = 0;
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
      if (++done >= rows || y === size - 1) {
        done = 0;
        rows = bands.next().value;
        yield;
      }
    }
    total += amp;
    amp *= persistence;
    c *= 2;
    if (c > size) break;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  yield;
  return out;
}

/**
 * Fill a canvas a band of rows at a time: `shade(i)` returns the colour factor k of pixel i (raster
 * order, one call per pixel, so a seeded stream stays in order); the pixel is `base * k`.
 */
function* shadeRows(ctx, size, base, shade) {
  const bands = rowBands(size);
  for (let y0 = 0, h = 0; y0 < size; y0 += h) {
    h = Math.min(bands.next().value, size - y0);
    const band = ctx.createImageData(size, h);
    const d = band.data; // Uint8ClampedArray: clamps and rounds on write
    for (let j = 0, i = y0 * size; j < size * h; j++, i++) {
      const k = shade(i);
      d[j * 4] = base[0] * k;
      d[j * 4 + 1] = base[1] * k;
      d[j * 4 + 2] = base[2] * k;
      d[j * 4 + 3] = 255;
    }
    ctx.putImageData(band, 0, y0);
    yield;
  }
}

/**
 * Short curved fibres, lighter and darker than the paper (paperCanvas's stroke, the same random draws
 * per fibre). Each is drawn again across the edges it touches, so the tile repeats seamlessly.
 */
function* fibreStrokes(ctx, size, n, { light, dark, alphaLight, alphaDark, rand }) {
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const len = 4 + rand.next() * rand.next() * 26;
    const ang = rand.next() * Math.PI * 2;
    const bend = (rand.next() - 0.5) * len * 0.8;
    const isDark = rand.next() < 0.45;
    ctx.strokeStyle = rgba(isDark ? dark : light, (isDark ? alphaDark : alphaLight) * (0.5 + rand.next()));
    ctx.lineWidth = 0.6 + rand.next() * 0.9;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const cx = (x + ex) / 2 + Math.cos(ang + Math.PI / 2) * bend;
    const cy = (y + ey) / 2 + Math.sin(ang + Math.PI / 2) * bend;
    // the curve stays inside its three points' box (plus the stroke): draw the copies that touch the tile
    const bx0 = Math.min(x, ex, cx) - 2;
    const bx1 = Math.max(x, ex, cx) + 2;
    const by0 = Math.min(y, ey, cy) - 2;
    const by1 = Math.max(y, ey, cy) + 2;
    for (const ox of [-size, 0, size]) {
      if (bx1 + ox < 0 || bx0 + ox > size) continue;
      for (const oy of [-size, 0, size]) {
        if (by1 + oy < 0 || by0 + oy > size) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(cx + ox, cy + oy, ex + ox, ey + oy);
        ctx.stroke();
      }
    }
    if (k % SLICE_MARKS === SLICE_MARKS - 1) yield;
  }
}

/**
 * three/canvas-tex.js paperCanvas, sliced: a base colour mottled by low-frequency noise, per-pixel grain,
 * fibres and a few specks. The same recipe and the same random draws in the same order, so the same
 * paper as the 3D kit's; tileable.
 */
function* paperTile({
  size, base, mottle = 0.05, grain = 0.035, fibres = 260, fibreLight = 0.07, fibreDark = 0.06,
  specks = 40, speckColor = '#5a4636', rand,
}) {
  const { canvas, ctx } = makeCanvas(size);
  const rgb = hex(base);
  const cloud = yield* noise(size, { cells: 4, octaves: 5, rand });
  yield* shadeRows(ctx, size, rgb, (i) => 1 + (cloud[i] - 0.5) * 2 * mottle + (rand.next() - 0.5) * 2 * grain);
  yield* fibreStrokes(ctx, size, fibres, {
    light: mix(rgb, [255, 255, 255], 0.55), dark: mix(rgb, [40, 28, 20], 0.5), alphaLight: fibreLight, alphaDark: fibreDark, rand,
  });
  const sp = hex(speckColor);
  for (let k = 0; k < specks; k++) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const r = 0.4 + rand.next() * rand.next() * 1.6;
    ctx.fillStyle = rgba(sp, 0.18 + rand.next() * 0.35);
    wrapped(size, x, y, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
    if (k % SLICE_MARKS === SLICE_MARKS - 1) yield;
  }
  return canvas;
}

/**
 * The page's rag paper: 512 px, the paperCanvas recipe (per-pixel grain, short curved fibres a little
 * lighter or darker than the paper) with only small-scale formation: flocs about 32 px across and finer.
 * There are no large soft blotches and no specks: on a big flat page (the sealed screen, the gate, a
 * 1440 px sheet) anything that large or that distinct repeats on the tile's grid and reads as
 * wallpaper, not paper. The floc noise is made at a quarter of the size (the same lattice, so the same
 * flocs) and read back bilinearly: a sixteenth of the work.
 */
function* ragTile(rand) {
  const size = 512;
  const base = [0xf2, 0xe8, 0xd5];
  const GRAIN = 0.022;
  const FLOCS = 0.014;
  const N = 128;
  const S = size / N;
  const { canvas, ctx } = makeCanvas(size);
  const flocs = yield* noise(N, { cells: 16, octaves: 3, rand });
  yield* shadeRows(ctx, size, base, (i) => {
    const x = i % size;
    const gy = Math.floor(i / size) / S;
    const gx = x / S;
    const iy = gy | 0;
    const ix = gx | 0;
    const fy = gy - iy;
    const fx = gx - ix;
    const r0 = iy * N;
    const r1 = ((iy + 1) % N) * N;
    const x1 = (ix + 1) % N;
    const a = flocs[r0 + ix] + (flocs[r0 + x1] - flocs[r0 + ix]) * fx;
    const b = flocs[r1 + ix] + (flocs[r1 + x1] - flocs[r1 + ix]) * fx;
    const f = a + (b - a) * fy;
    return 1 + (f - 0.5) * 2 * FLOCS + (rand.next() - 0.5) * 2 * GRAIN;
  });
  // fibres as paperCanvas draws them, 90 per 256 px square
  yield* fibreStrokes(ctx, size, 360, {
    light: mix(base, [255, 255, 255], 0.55), dark: mix(base, [40, 28, 20], 0.5), alphaLight: 0.09, alphaDark: 0.05, rand,
  });
  return canvas;
}

/**
 * Stamp speckle: opaque, with about 4% of the area knocked out where the rubber stamp's ink didn't take:
 * small clusters of voids (where the paper's tooth stood proud) and a few faint, thin streaks of uneven
 * pressure. Used as a mask-image (alpha), tiled at 128 px.
 */
function* speckleMask(rand) {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'destination-out';
  // uneven pressure: thin, faint, slightly slanted streaks (the ink thinner, not gone)
  for (let i = 0; i < 6; i++) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const len = 10 + rand.next() * 22;
    const ang = -0.25 + rand.next() * 0.5;
    ctx.fillStyle = `rgba(0,0,0,${0.06 + rand.next() * 0.08})`;
    wrapped(size, x, y, len, (cx, cy) => { ctx.beginPath(); ctx.ellipse(cx, cy, len, 1.2 + rand.next() * 1.6, ang, 0, Math.PI * 2); ctx.fill(); });
  }
  yield;
  const target = size * size * 0.04;
  let area = 0;
  let marks = 0;
  // clusters of tiny voids, then a sprinkle of single ones
  while (area < target * 0.7) {
    const cx0 = rand.next() * size;
    const cy0 = rand.next() * size;
    const n = 3 + Math.floor(rand.next() * 6);
    for (let k = 0; k < n; k++) {
      const x = cx0 + rand.gauss() * 2.2;
      const y = cy0 + rand.gauss() * 1.6;
      const r = 0.3 + rand.next() * rand.next() * 1.1;
      ctx.fillStyle = `rgba(0,0,0,${0.55 + rand.next() * 0.45})`;
      wrapped(size, x, y, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
      area += Math.PI * r * r;
    }
    if (++marks % 8 === 0) yield;
  }
  while (area < target) {
    const x = rand.next() * size;
    const y = rand.next() * size;
    const r = 0.3 + rand.next() * 0.6;
    ctx.fillStyle = `rgba(0,0,0,${0.5 + rand.next() * 0.5})`;
    wrapped(size, x, y, r, (px, py) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill(); });
    area += Math.PI * r * r;
    if (++marks % SLICE_MARKS === 0) yield;
  }
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

/** Cutting mat: green self-healing mat with a 16 px grid, every fifth line stronger. Tiles at 80 px. */
function* matTile(rand) {
  const size = 80;
  const canvas = yield* paperTile({ size, base: '#2F5A4C', mottle: 0.025, grain: 0.02, fibres: 0, specks: 3, speckColor: '#1d3a31', rand });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(232, 226, 200, 0.12)';
  for (let i = 1; i < 5; i++) {
    ctx.fillRect(i * 16, 0, 1, size);
    ctx.fillRect(0, i * 16, size, 1);
  }
  ctx.fillStyle = 'rgba(232, 226, 200, 0.22)';
  ctx.fillRect(0, 0, 1, size);
  ctx.fillRect(0, 0, size, 1);
  return canvas;
}

/** Draw a shape at (x, y) and at its wrapped copies near the tile edges, so the tile repeats seamlessly. */
function wrapped(size, x, y, r, draw) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx + r < 0 || cy + r < 0 || cx - r > size || cy - r > size) continue;
      draw(cx, cy);
    }
  }
}

function toUrl(canvas) {
  return new Promise((resolve) => {
    if (canvas.toBlob) {
      canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png')), 'image/png');
    } else {
      resolve(canvas.toDataURL('image/png'));
    }
  });
}

const idle = (fn) => (typeof window.requestIdleCallback === 'function'
  ? window.requestIdleCallback(fn, { timeout: 600 })
  : setTimeout(fn, 16));

function install() {
  const root = document.documentElement;
  const urls = {};
  return new Promise((resolve) => {
    let i = 0;
    let made = null;
    let name = '';
    const finish = (canvas) => {
      made = null;
      if (!canvas) { idle(step); return; }
      toUrl(canvas).then((url) => {
        urls[name] = url;
        root.style.setProperty(name, `url("${url}")`);
        idle(step);
      });
    };
    // Run slices while this idle period lasts (12 ms at most). A busy page (the request timed out, or
    // there is no requestIdleCallback) gets a 5 ms burst, so a frame is never held up.
    const step = (deadline) => {
      const t0 = performance.now();
      const idlePeriod = deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function';
      const more = idlePeriod
        ? () => deadline.timeRemaining() > 2 && performance.now() - t0 < 12
        : () => performance.now() - t0 < 5;
      do {
        if (!made) {
          if (i >= TILES.length) { resolve(urls); return; }
          const [n, make] = TILES[i++];
          name = n;
          try { made = make(); } catch (err) { console.warn('[paper]', name, err); finish(null); return; }
        }
        let r;
        try { r = made.next(); } catch (err) { console.warn('[paper]', name, err); finish(null); return; }
        if (r.done) { finish(r.value); return; }
      } while (more());
      idle(step);
    };
    idle(step);
  });
}

function start() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve({});
  if (!window[FLAG]) window[FLAG] = install().catch((err) => { console.warn('[paper]', err); return {}; });
  return window[FLAG];
}

/** Resolves with the installed tile URLs ({ '--paper-rag': 'blob:…', … }) once every tile is set. */
export const paperReady = start();
