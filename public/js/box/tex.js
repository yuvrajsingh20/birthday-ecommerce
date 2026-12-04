/**
 * Materials and textures of the Pitaara box world, made once per renderer and shared by every scene
 * and the builder's workbench. All procedural (three/canvas-tex.js), all seeded, so the box is the same
 * on every device.
 *
 *   const kit = materials(THREE, renderer);
 *   kit.kraft / kit.kraftInside / kit.cutEdge / kit.rag / kit.sindoorCard / kit.dabu / kit.sheesham
 *   kit.brass / kit.env (PMREM) / kit.board(outer, inner) -> material array for a BoxGeometry panel
 *
 * Palette (DESIGN): kraft #B4875B, cut edge #D9BC93, rag #F2E8D5, ink #221A16, sindoor #B8361F,
 * haldi #E0A526, neel #26305C, pattal #6F7A3B, brass #A8843A, sheesham #4A2C1D.
 */
import { paperCanvas, greyFrom, woodCanvas, makeCanvas, toTexture } from '../three/canvas-tex.js';
import { roomEnvironment } from '../three/env.js';
import { makeRandom } from '../three/random.js';

export const PALETTE = Object.freeze({
  kraft: '#B4875B',
  cutEdge: '#D9BC93',
  rag: '#F2E8D5',
  ink: '#221A16',
  sindoor: '#B8361F',
  haldi: '#E0A526',
  neel: '#26305C',
  pattal: '#6F7A3B',
  brass: '#A8843A',
  sheesham: '#4A2C1D',
  cocoa: '#5A3324',
  rose: '#D97C8A',
  ivory: '#F0E2C0',
});

const cache = new WeakMap();

/** Dabu (mud-resist) indigo block print: a small four-petal buti on a diagonal grid, misregistered. */
function dabuCanvas(rand, size = 512) {
  const base = paperCanvas({ size, base: PALETTE.neel, fibres: 160, fibreLight: 0.05, fibreDark: 0.03, specks: 0, mottle: 0.07, rand });
  const { canvas, ctx } = makeCanvas(size);
  ctx.drawImage(base, 0, 0);
  const cell = size / 8;
  ctx.fillStyle = 'rgba(232,226,206,0.82)';
  for (let gy = 0; gy < 9; gy++) {
    for (let gx = 0; gx < 9; gx++) {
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
  for (let i = 0; i < 70; i++) {
    let x = rand.next() * size;
    let y = rand.next() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += rand.range(-14, 14); y += rand.range(-14, 14); ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return canvas;
}

/** Printed kraft, like an Indian sweet-shop gift box: a faint white block-print buti over the fibres. */
function printedKraftCanvas(base, rand, size = 512) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.drawImage(base, 0, 0, size, size);
  const cell = size / 6;
  for (let gy = 0; gy < 7; gy++) {
    for (let gx = 0; gx < 7; gx++) {
      const cx = gx * cell + (gy % 2 ? cell / 2 : 0) + rand.range(-0.8, 0.8);
      const cy = gy * cell + rand.range(-0.8, 0.8);
      ctx.globalAlpha = 0.13 + rand.next() * 0.05; // worn, uneven ink
      ctx.fillStyle = '#F6EEDD';
      for (const [dx, dy] of [[0, 0], [size, 0], [0, size], [-size, 0], [0, -size]]) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < -cell || x > size + cell || y < -cell || y > size + cell) continue;
        // a small paisley-free buti: four petals and a dot
        for (let p = 0; p < 4; p++) {
          ctx.beginPath();
          ctx.ellipse(x + Math.cos((p * Math.PI) / 2 + Math.PI / 4) * cell * 0.1, y + Math.sin((p * Math.PI) / 2 + Math.PI / 4) * cell * 0.1, cell * 0.09, cell * 0.045, (p * Math.PI) / 2 + Math.PI / 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath(); ctx.arc(x, y, cell * 0.03, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

/**
 * Jaali (cut-paper lattice) alpha mask for a middle wall: white = card, black = cut away. A khatam
 * (8-point star) lattice in the centre, a solid border all round so the wall still reads as card.
 * width/height in px; the border is `border` of the short side.
 */
export function jaaliMask(width = 512, height = 460, { cells = 5, border = 0.12 } = {}) {
  const { canvas, ctx } = makeCanvas(width, height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  const b = Math.min(width, height) * border;
  const innerW = width - b * 2;
  const innerH = height - b * 2;
  const c = innerW / cells;
  const rows = Math.max(1, Math.floor(innerH / c));
  const offY = b + (innerH - rows * c) / 2;
  ctx.fillStyle = '#000';
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cells; gx++) {
      const cx = b + (gx + 0.5) * c;
      const cy = offY + (gy + 0.5) * c;
      const r = c * 0.3;
      for (const rot of [0, Math.PI / 4]) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
    }
  }
  return canvas;
}

/** Self-healing cutting mat, one 10 cm tile: green, a 1 cm grid at 12 %, 5 cm lines at 22 %, scuffs. */
function cuttingMatCanvas(rand, size = 1024) {
  const { canvas, ctx } = makeCanvas(size);
  ctx.drawImage(paperCanvas({ size: 512, base: '#2F5A4C', fibres: 0, specks: 0, mottle: 0.04, grain: 0.02, rand }), 0, 0, size, size);
  const cm = size / 10;
  for (let i = 0; i <= 10; i++) {
    const major = i % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(232,226,200,0.22)' : 'rgba(232,226,200,0.12)';
    ctx.lineWidth = major ? 2 : 1;
    const p = Math.round(i * cm) + 0.5;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(232,226,200,0.06)';
  for (let i = 0; i < 40; i++) {
    ctx.lineWidth = 0.6 + rand.next();
    const x = rand.next() * size;
    const y = rand.next() * size;
    const a = rand.next() * Math.PI;
    const l = 30 + rand.next() * 160;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  return canvas;
}

/** A steel ruler's face: brushed steel with ink ticks every mm, numbers every cm. */
function rulerCanvas(rand, length = 15) {
  const W = 1536;
  const H = 128;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.fillStyle = '#B9BBB8';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(${rand.next() < 0.5 ? '255,255,255' : '0,0,0'},${0.04 + rand.next() * 0.06})`;
    ctx.fillRect(0, rand.next() * H, W, 0.7);
  }
  const mm = W / (length * 10 + 4);
  ctx.fillStyle = '#1d1d1d';
  for (let i = 0; i <= length * 10; i++) {
    const x = (i + 2) * mm;
    const h = i % 10 === 0 ? H * 0.42 : i % 5 === 0 ? H * 0.3 : H * 0.2;
    ctx.fillRect(x - 0.8, 0, 1.6, h);
    if (i % 10 === 0) {
      ctx.font = `600 ${Math.round(H * 0.24)}px "Anek Latin", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i / 10), x, H * 0.72);
    }
  }
  return canvas;
}

/** Cut edge of board: the lighter core with faint ply lines. Tiles along u. */
function cutEdgeCanvas(rand) {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.drawImage(paperCanvas({ size: 256, base: PALETTE.cutEdge, fibres: 80, specks: 10, rand }), 0, 0, 256, 64);
  ctx.fillStyle = 'rgba(120,88,52,0.18)';
  ctx.fillRect(0, 20, 256, 1.2);
  ctx.fillRect(0, 42, 256, 1.2);
  return canvas;
}

export function materials(THREE, renderer) {
  let kit = cache.get(renderer);
  if (kit) return kit;
  const r = (n) => makeRandom(9001 + n);
  const env = roomEnvironment(THREE, renderer);

  const kraftC = paperCanvas({ size: 512, base: PALETTE.kraft, fibres: 520, fibreDark: 0.13, fibreLight: 0.09, mottle: 0.08, grain: 0.04, specks: 110, speckColor: '#3b2a1c', rand: r(1) });
  const kraftMap = toTexture(THREE, printedKraftCanvas(kraftC, r(7)), { repeat: [1, 1] });
  const kraftBump = toTexture(THREE, greyFrom(kraftC, { contrast: 2.2 }), { srgb: false });
  const ragC = paperCanvas({ size: 512, base: PALETTE.rag, fibres: 300, fibreDark: 0.05, fibreLight: 0.06, mottle: 0.04, specks: 45, speckColor: '#6b5a48', rand: r(2) });
  const ragMap = toTexture(THREE, ragC);
  const ragBump = toTexture(THREE, greyFrom(ragC, { contrast: 2.6 }), { srgb: false });
  const edgeMap = toTexture(THREE, cutEdgeCanvas(r(3)));
  const sindoorC = paperCanvas({ size: 256, base: PALETTE.sindoor, fibres: 140, fibreDark: 0.08, mottle: 0.05, specks: 12, rand: r(4) });
  const dabuMap = toTexture(THREE, dabuCanvas(r(5)), { repeat: [1, 1] });
  const woodC = woodCanvas({ size: 512, base: PALETTE.sheesham, dark: '#3a2215', light: '#58351f', bands: 5, rand: r(6) });
  const woodMap = toTexture(THREE, woodC, { repeat: [5, 7] });
  const woodRough = toTexture(THREE, greyFrom(woodC, { contrast: 1.4 }), { srgb: false, repeat: [5, 7] });

  const paper = (map, bump, extra = {}) => new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.6, roughness: 0.9, metalness: 0, envMapIntensity: 0.15, envMap: env, ...extra });

  kit = {
    env,
    textures: { kraftMap, kraftBump, ragMap, ragBump, edgeMap, dabuMap, woodMap, woodRough },
    kraft: paper(kraftMap, kraftBump, { roughness: 0.88 }),
    kraftInside: paper(ragMap, ragBump, { roughness: 0.95 }),
    rag: paper(ragMap, ragBump, { roughness: 0.95 }),
    cutEdge: new THREE.MeshStandardMaterial({ map: edgeMap, roughness: 0.95, envMap: env, envMapIntensity: 0.1 }),
    sindoorCard: paper(toTexture(THREE, sindoorC), null, { roughness: 0.85 }),
    dabu: paper(dabuMap, null, { roughness: 0.9 }),
    sheesham: new THREE.MeshStandardMaterial({ map: woodMap, roughnessMap: woodRough, roughness: 0.62, metalness: 0, envMap: env, envMapIntensity: 0.35 }),
    brass: new THREE.MeshStandardMaterial({ color: PALETTE.brass, metalness: 1, roughness: 0.38, envMap: env, envMapIntensity: 0.6 }),
    /** The builder's bench: cutting mat, steel ruler, cedar pencil (made on first use, shared). */
    bench() {
      if (!this._bench) {
        const mat = toTexture(THREE, cuttingMatCanvas(r(8)), { repeat: [6, 4] });
        const ruler = toTexture(THREE, rulerCanvas(r(9)), { wrap: false });
        const cedar = toTexture(THREE, woodCanvas({ size: 256, base: '#C8925A', dark: '#9E6B3C', light: '#D9A874', bands: 3, rand: r(10) }), { repeat: [1, 3] });
        const b = {
          textures: [mat, ruler, cedar],
          mat: new THREE.MeshStandardMaterial({ map: mat, roughness: 0.8, envMap: env, envMapIntensity: 0.1 }),
          ruler: new THREE.MeshStandardMaterial({ map: ruler, metalness: 1, roughness: 0.35, envMap: env, envMapIntensity: 0.8 }),
          steel: new THREE.MeshStandardMaterial({ color: '#B9BBB8', metalness: 1, roughness: 0.4, envMap: env, envMapIntensity: 0.8 }),
          cedar: new THREE.MeshStandardMaterial({ map: cedar, roughness: 0.7, envMap: env, envMapIntensity: 0.1 }),
          graphite: new THREE.MeshStandardMaterial({ color: '#3A3A3A', roughness: 0.5, metalness: 0.2, envMap: env, envMapIntensity: 0.3 }),
        };
        for (const t of b.textures) t.userData.shared = true;
        for (const k of ['mat', 'ruler', 'steel', 'cedar', 'graphite']) b[k].userData.shared = true;
        this._bench = b;
      }
      return this._bench;
    },
    /** A jaali wall: rag card with the lattice cut out (alphaMap) — its shadow carries the pattern too. */
    jaali(width, height) {
      const key = `${Math.round(width * 100)}x${Math.round(height * 100)}`;
      this._jaali = this._jaali || new Map();
      if (!this._jaali.has(key)) {
        const mask = new THREE.CanvasTexture(jaaliMask(512, Math.round((512 * height) / width)));
        const face = new THREE.MeshStandardMaterial({ map: ragMap, bumpMap: ragBump, bumpScale: 0.6, alphaMap: mask, alphaTest: 0.5, roughness: 0.95, envMap: env, envMapIntensity: 0.15, side: THREE.DoubleSide });
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: mask, alphaTest: 0.5 });
        face.userData.shared = true;
        depth.userData.shared = true;
        mask.userData.shared = true;
        this._jaali.set(key, { face, depth, mask });
      }
      return this._jaali.get(key);
    },
    /** Material array for a BoxGeometry panel: +x,-x,+y,-y edges are cut edge, +z outer, -z inner. */
    board(outer, inner) { return [this.cutEdge, this.cutEdge, this.cutEdge, this.cutEdge, outer || this.kraft, inner || this.kraftInside]; },
    dispose() {
      for (const t of Object.values(this.textures)) t.dispose();
      for (const k of ['kraft', 'kraftInside', 'rag', 'cutEdge', 'sindoorCard', 'dabu', 'sheesham', 'brass']) this[k].dispose();
      if (this._jaali) for (const j of this._jaali.values()) { j.face.dispose(); j.depth.dispose(); j.mask.dispose(); }
      cache.delete(renderer);
    },
  };
  // Shared: scopes and parts never free these (stage.js skips userData.shared); the stage frees them.
  for (const t of Object.values(kit.textures)) t.userData.shared = true;
  for (const k of ['kraft', 'kraftInside', 'rag', 'cutEdge', 'sindoorCard', 'dabu', 'sheesham', 'brass']) kit[k].userData.shared = true;
  env.userData.shared = true;
  kit.disposeShared = () => {
    for (const t of Object.values(kit.textures)) t.dispose();
    for (const k of ['kraft', 'kraftInside', 'rag', 'cutEdge', 'sindoorCard', 'dabu', 'sheesham', 'brass']) kit[k].dispose();
    if (kit._jaali) for (const j of kit._jaali.values()) { j.face.dispose(); j.depth.dispose(); j.mask.dispose(); }
    if (kit._bench) { for (const t of kit._bench.textures) t.dispose(); for (const k of ['mat', 'ruler', 'steel', 'cedar', 'graphite']) kit._bench[k].dispose(); }
    cache.delete(renderer);
  };
  cache.set(renderer, kit);
  return kit;
}
