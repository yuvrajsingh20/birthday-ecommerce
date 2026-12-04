/**
 * Paper balloons on accordion springs (scene 4 "balloons" and the builder's step 3): one card balloon
 * per reason, standing in an arch on the inner north panel once that wall lies open.
 *
 *   Each balloon is two shallow card domes (sphere caps, r 0.11, cap height 0.035) 0.012 apart at the
 *   seam, a kraft knot tab under them, and a folded rag chit tucked into the top of the seam with the
 *   reason's first words painted on its cover (Tiro). It stands on an accordion spring: a kraft ribbon
 *   of 10 alternating folds, 0.03 wide, rest heights 0.24 to 0.32 (higher in the middle of the arch);
 *   the ribbon's vertices are rewritten while it moves. The springs are linked (omega 9, zeta 0.35):
 *   a pop gives each neighbour 15 % of its impulse. A draft from the ceiling fan (breeze) keeps the
 *   standing balloons bobbing: the only idle motion in the film.
 *
 *   const bl = createBalloons(THREE, kit, { count, texts, panel: box.panel(2, 2), board: box.board, rand });
 *     panel        the wall panel's mesh: bl.object (a mount on its inner face) is added to it, so the
 *                  balloons follow the panel (lying flat against it while it stands, as in a real box)
 *   bl.object, bl.deck       deck = a frame on the panel whose axes match the world's when the wall lies
 *                            open (origin: the hinge line's middle; the panel spans z -0.5 … 0)
 *   bl.hits[i]               Object3D at balloon i's centre (anchor its DOM button here; it bobs)
 *   bl.chitAnchors[i]        Object3D where chit i lands, unfolded (anchor its DOM slip beside it)
 *   bl.count
 *   Film verbs:
 *     bl.flatten()                     every balloon folded flat on the panel (before the wall drops)
 *     bl.standAll({ stagger, calm })   spring up one by one (stagger ms); bl.upIn(i) -> ms until i stands
 *     bl.pop(i, { reduced })           swell 6 % (60 ms), split along the seam: the halves tumble (fixed
 *                                      step, rigid-body drag) and stay on the panel; the chit flutters
 *                                      down in front of its spring, lands and unfolds on one hinge.
 *                                      Reduced: the balloon fades (250 ms), halves and chit appear
 *                                      settled. -> { chit: { anchor, landsIn, unfoldsIn, doneIn } } (ms)
 *     bl.settleAll()                   everything popped and at rest: halves on the panel, chits open
 *     bl.setBreeze(k)                  0..1 the fan's draft (0: the springs settle and the loop sleeps)
 *     bl.setCalm(b)                    reduced motion: no bobbing, no spring dynamics
 *     bl.setFold(k)                    0..1 springs pressed flat (the finale folding the panel up)
 *     bl.scraps                        { halves (InstancedMesh), chits: [Object3D] } for the finale
 *   Bench setters (the builder's workbench):
 *     await bl.setReasons(texts, { animate })   blank rows: a pencilled die-cut disc on the panel; a
 *                                              filled row springs up and domes, inked in its colour
 *     bl.focus(i | -1)                 that balloon tips 15° to face the camera (its face turns up)
 *     bl.setBlank(i, b, { animate })
 *   bl.update(dt) -> moving;  bl.dispose()
 *
 * 2D painters (no Three.js; the classic path may reuse them): paintChit(ctx, opts), chitCover(text).
 * Reasons are raw user text: painted only with canvas fillText, whole lines (wrapLines), never HTML.
 */
import { makeCanvas, paperCanvas, deckleMask, toTexture } from '../../three/canvas-tex.js';
import { ensureFont, wrapLines } from '../../three/text.js';
import { makeRandom } from '../../three/random.js';
import { fixedStep, EASE, smoothstep } from '../../three/motion.js';
import { FONTS } from '../label.js';
import { PALETTE } from '../tex.js';

export const BALLOON = Object.freeze({
  radius: 0.11,
  cap: 0.035,
  gap: 0.012,
  rim: 0.004,
  knot: 0.03,
  ribbon: 0.03,
  folds: 10,
  fold: 0.045,            // paper length of one fold: the spring's height decides how open the folds are
  rest: [0.24, 0.32],
  unload: 0.028,          // a spring stands this much taller once its balloon is gone
  lean: 0.14,             // a balloon leans back on its knot this much (rad): its face turns up to a viewer above
  omega: 9,
  zeta: 0.35,
  link: 0.15,
  chit: { w: 0.13, h: 0.1, peek: 0.022, z: -0.058 },
  swellMs: 60,
  flutterDelay: 40,
  flutterMs: 860,
  unfoldGap: 60,
  unfoldMs: 400,
  fadeMs: 250,
});

/** In arch order, left to right: sindoor, haldi, rag, kraft, pattal (no neel: §2.1). */
export const BALLOON_COLORS = Object.freeze([PALETTE.sindoor, PALETTE.haldi, PALETTE.rag, PALETTE.kraft, PALETTE.pattal]);

const R = BALLOON.radius;
const CAP = BALLOON.cap;
const SPHERE = (R * R + CAP * CAP) / (2 * CAP);       // the cap's sphere
const CAP_COS = Math.cos(Math.asin(R / SPHERE));       // the cap's half-angle, as a cosine
const H_MIN = 0.004;                                   // ten folds pressed flat
const CREASE = 0.06;                                   // an unfolded chit keeps a little of its fold
const PENCIL = '#6E6A64';
const DEVANAGARI = new RegExp('[\\u0900-\\u097F]');
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s));

/* ------------------------------------------------------------------ painters (2D) */

/** The words that show on a folded chit's cover: the first word or two, at most ~13 graphemes. */
export function chitCover(text, max = 13) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '';
  let out = '';
  for (const w of words) {
    const next = out ? `${out} ${w}` : w;
    if (graphemes(next).length > max) break;
    out = next;
  }
  if (!out) out = graphemes(words[0]).slice(0, max - 1).join('');
  return out.length < String(text).trim().length ? `${out}…` : out;
}

/**
 * One chit's texture: the inside spread (the whole reason, across the fold), the cover (the first
 * words, near the crease) and the plain back, stacked in one canvas W x (Hs + 2 Hc). Alpha = a torn
 * (deckle) outline; the fold itself is a straight crease. opts: text, cover, paper (canvas), mask
 * (deckle canvas W x Hs), blank.
 */
export function paintChit(ctx, { text = '', cover = '', paper = null, mask = null, W = 256, Hs = 192, Hc = 96, blank = false } = {}) {
  const H = Hs + Hc * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);
  if (paper) {
    for (let y = 0; y < H; y += paper.height * (W / paper.width)) ctx.drawImage(paper, 0, y, W, paper.height * (W / paper.width));
  } else { ctx.fillStyle = PALETTE.rag; ctx.fillRect(0, 0, W, H); }
  if (!blank && text) {
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // the inside: the reason, whole lines, as large as fits in four lines
    let size = 34;
    let lines = [];
    for (; size >= 17; size -= 1) {
      ctx.font = `400 ${size}px ${FONTS.letter}`;
      lines = wrapLines(ctx, text, W * 0.8);
      if (lines.length <= 4 && lines.length * size * 1.28 <= Hs * 0.78) break;
    }
    if (lines.length > 4) lines = lines.slice(0, 4);
    const lh = size * (DEVANAGARI.test(text) ? 1.32 : 1.18);
    const top = Hs / 2 - (lh * lines.length) / 2 + size * 0.86;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, top + i * lh));
    // the cover: the first words, just under the crease (only the top of a tucked chit shows)
    if (cover) {
      let cs = 30;
      for (; cs > 16; cs -= 1) {
        ctx.font = `400 ${cs}px ${FONTS.letter}`;
        if (ctx.measureText(cover).width <= W * 0.86) break;
      }
      ctx.fillText(cover, W / 2, Hs + Hc * 0.08 + cs * 0.9);
    }
  }
  // torn edges: the spread uses the mask as it is; the cover is the far leaf seen from its back (the
  // mask's top half, flipped); the back is the near leaf's back (the bottom half)
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    const half = Hs / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, Hs); ctx.clip(); ctx.drawImage(mask, 0, 0, W, Hs); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, Hs, W, Hc); ctx.clip();
    ctx.setTransform(1, 0, 0, -Hc / half, 0, Hs + Hc);
    ctx.drawImage(mask, 0, 0, W, half, 0, 0, W, half);
    ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(0, Hs + Hc, W, Hc); ctx.clip();
    ctx.drawImage(mask, 0, half, W, half, 0, Hs + Hc, W, Hc);
    ctx.restore();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ layout */

/**
 * Where everything stands and lands, in deck units (x across the panel, z from the hinge (0) out to the
 * panel's far edge (-0.5)): an arch of springs, the chits' row in front (near the hinge), and each
 * half's resting spot (front halves between the springs and the chits, back halves at the far edge).
 */
export function balloonLayout(count, rand = makeRandom(41)) {
  const n = Math.max(1, Math.min(5, count | 0));
  const span = n === 1 ? 0 : Math.min(0.72, 0.26 * (n - 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    const arch = 1 - u * u;
    const x = (u * span) / 2 + rand.range(-0.008, 0.008);
    const z = -0.37 - 0.035 * arch + rand.range(-0.008, 0.008);
    const rest = BALLOON.rest[0] + (BALLOON.rest[1] - BALLOON.rest[0]) * arch + rand.range(-0.005, 0.005);
    const side = rand.sign();
    out.push({
      x, z, rest,
      yaw: Math.atan2(0.35 - x, 3.0) + rand.range(-0.06, 0.06),
      lean: [rand.range(-0.004, 0.004), rand.range(-0.006, 0.002)],
      color: BALLOON_COLORS[i % BALLOON_COLORS.length],
      chitTilt: rand.range(-0.09, 0.09),
      chit: { x: x + rand.range(-0.02, 0.02), z: BALLOON.chit.z + rand.range(-0.008, 0.01), yaw: rand.range(-0.26, 0.26) },
      // front halves between the springs and the chits' row, back halves at the panel's far edge
      // (some across it, onto the jaali panel); never on a chit, never on their own spring
      halves: [
        { x: Math.max(-0.38, Math.min(0.38, x + side * rand.range(0.03, 0.1))), z: Math.min(-0.225, z + rand.range(0.12, 0.16)), up: rand.chance(0.45), yaw: rand.range(0, Math.PI * 2) },
        { x: Math.max(-0.38, Math.min(0.38, x - side * rand.range(-0.03, 0.08))), z: Math.max(-0.54, z - rand.range(0.13, 0.17)), up: rand.chance(0.6), yaw: rand.range(0, Math.PI * 2) },
      ],
      breeze: [rand.range(0, 6.28), rand.range(0, 6.28), rand.range(0, 6.28), rand.range(0, 6.28), rand.range(0.85, 1.15)],
    });
  }
  return out;
}

/* ------------------------------------------------------------------ geometry helpers */

function domeGeometry(THREE, segs, rings) {
  const g = new THREE.SphereGeometry(SPHERE, segs, rings, 0, Math.PI * 2, 0, Math.asin(R / SPHERE));
  g.translate(0, -(SPHERE - CAP), 0); // base circle on y = 0, apex at y = CAP
  g.rotateX(Math.PI / 2);             // apex toward +z
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * R), 0.5 + pos.getY(i) / (2 * R));
  uv.needsUpdate = true;
  return g;
}

/** Quads -> one BufferGeometry. quad: { p: [4 x [x,y,z]] (counter-clockwise seen from the face), n, uv: [4 x [u,v]] } */
function quadGeometry(THREE, quads) {
  const pos = [];
  const nrm = [];
  const uvs = [];
  const idx = [];
  for (const q of quads) {
    const b = pos.length / 3;
    for (let k = 0; k < 4; k++) { pos.push(...q.p[k]); nrm.push(...q.n); uvs.push(...q.uv[k]); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

/**
 * A chit's two leaves, in the chit's lying frame: the crease along x at z = 0, leaf A toward +z (the
 * camera), leaf B toward -z. Inside faces up. UVs into the stacked chit canvas (spread / cover / back),
 * which is one column (u0 … u0 + us) of the atlas every chit shares.
 */
function leafGeometries(THREE, W, H, u0 = 0, us = 1) {
  const w = W / 2;
  const e = 0.0002;
  const vS = (z) => 0.5 + 0.5 * (0.5 - z / H);    // the inside spread (canvas top half)
  const vC = (z) => 0.25 + 0.25 * (1 + (2 * z) / H); // B's back: the cover
  const vK = (z) => 0.25 * (1 - (2 * z) / H);       // A's back: plain
  const u = (x) => u0 + (x / W + 0.5) * us;          // this chit's column of the shared atlas
  const up = (near, far, y, v) => ({ p: [[-w, y, near], [w, y, near], [w, y, far], [-w, y, far]], n: [0, 1, 0], uv: [[u(-w), v(near)], [u(w), v(near)], [u(w), v(far)], [u(-w), v(far)]] });
  const down = (near, far, y, v) => ({ p: [[-w, y, far], [w, y, far], [w, y, near], [-w, y, near]], n: [0, -1, 0], uv: [[u(-w), v(far)], [u(w), v(far)], [u(w), v(near)], [u(-w), v(near)]] });
  const A = quadGeometry(THREE, [up(H / 2, 0, e, vS), down(H / 2, 0, -e, vK)]);
  const B = quadGeometry(THREE, [up(0, -H / 2, e, vS), down(0, -H / 2, -e, vC)]);
  return { A, B };
}

/* ------------------------------------------------------------------ the part */

export function createBalloons(THREE, kit, {
  count = 5, texts = [], panel = null, board = 0.02, rand = makeRandom(41), breeze = 1, calm = false,
  tier = 'mid', onShadow = null, blank = null,
} = {}) {
  const N = Math.max(1, Math.min(5, count | 0));
  const layout = balloonLayout(N, rand);
  const segs = tier === 'low' ? 24 : 32;
  const rings = tier === 'low' ? 6 : 8;

  // mount: on the panel's inner face; deck: world-aligned axes once the wall lies open
  const object = new THREE.Group();
  object.name = 'balloons';
  const deck = new THREE.Group();
  deck.name = 'balloons-deck';
  object.add(deck);
  if (panel) {
    object.position.z = -board / 2 - 0.0004;
    object.rotation.x = -Math.PI / 2;
    deck.rotation.y = Math.PI;
    panel.add(object);
  }

  /* ---------------- materials (own; kit materials are only cloned, never changed) */
  const fibreCanvas = paperCanvas({ size: 256, base: '#F0F0F0', fibres: 140, fibreLight: 0.07, fibreDark: 0.06, mottle: 0.05, specks: 14, speckColor: '#8a7a68', rand: makeRandom(4801) });
  const fibre = toTexture(THREE, fibreCanvas, { repeat: [1, 1] });
  const cardMat = new THREE.MeshStandardMaterial({ map: fibre, roughness: 0.85, metalness: 0, envMap: kit.env, envMapIntensity: 0.12, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshStandardMaterial({ color: PALETTE.cutEdge, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.1, side: THREE.DoubleSide });
  const ribbonMat = kit.kraft.clone();
  ribbonMat.side = THREE.DoubleSide;
  ribbonMat.userData = {};
  const pencilMat = new THREE.MeshBasicMaterial({ color: PENCIL, transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  // the card map averages #F0F0F0: colours are boosted by its inverse so the card reads at its true hex
  const COMP = 1 / new THREE.Color('#F0F0F0').r;
  const colorOf = (hex) => new THREE.Color(hex).multiplyScalar(COMP);
  const BLANK_COLOR = colorOf(PALETTE.rag);

  /* ---------------- the halves and their cut edges: two instanced meshes for every balloon */
  const domeGeo = domeGeometry(THREE, segs, rings);
  const rimGeo = new THREE.CylinderGeometry(R, R, BALLOON.rim, segs, 1, true);
  rimGeo.rotateX(Math.PI / 2);
  rimGeo.translate(0, 0, -BALLOON.rim / 2);
  const halves = new THREE.InstancedMesh(domeGeo, cardMat, N * 2);
  halves.name = 'balloon-halves';
  halves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  halves.castShadow = true;
  halves.receiveShadow = true;
  halves.frustumCulled = false;
  const rims = new THREE.InstancedMesh(rimGeo, rimMat, N * 2);
  rims.name = 'balloon-rims';
  rims.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rims.frustumCulled = false;
  deck.add(halves, rims);

  /* ---------------- the springs (and knot tabs, and glued feet): one merged, rewritten mesh */
  const VPS = 48; // 10 folds + knot tab + foot, 4 vertices each
  const sPos = new Float32Array(N * VPS * 3);
  const sNrm = new Float32Array(N * VPS * 3);
  const sUv = new Float32Array(N * VPS * 2);
  const sIdx = [];
  for (let i = 0; i < N; i++) for (let q = 0; q < 12; q++) { const b = i * VPS + q * 4; sIdx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const springGeo = new THREE.BufferGeometry();
  springGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
  springGeo.setAttribute('normal', new THREE.BufferAttribute(sNrm, 3).setUsage(THREE.DynamicDrawUsage));
  springGeo.setAttribute('uv', new THREE.BufferAttribute(sUv, 2));
  springGeo.setIndex(sIdx);
  const springs = new THREE.Mesh(springGeo, ribbonMat);
  springs.name = 'balloon-springs';
  springs.castShadow = true;
  springs.receiveShadow = true;
  springs.frustumCulled = false;
  deck.add(springs);

  /* ---------------- pencilled discs (bench: an empty row) */
  const ringGeo = new THREE.RingGeometry(R - 0.0035, R, segs * 2);
  ringGeo.rotateX(-Math.PI / 2);
  const pencils = new THREE.InstancedMesh(ringGeo, pencilMat, N);
  pencils.name = 'balloon-pencil';
  pencils.frustumCulled = false;
  pencils.renderOrder = 2;
  pencils.visible = false;
  deck.add(pencils);

  /* ---------------- chits: one atlas and one material for all of them, two hinged leaves each; once
     every chit lies open they are merged into a single mesh (one draw for the rest of the film) */
  const CW = BALLOON.chit.w;
  const CH = BALLOON.chit.h;
  const COL = 256;
  const GUTTER = 8;
  const atlas = makeCanvas((COL + GUTTER) * N, 384);
  const scratch = makeCanvas(COL, 384);
  const atlasTex = new THREE.CanvasTexture(atlas.canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  const chitMat = new THREE.MeshStandardMaterial({ map: atlasTex, alphaTest: 0.5, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.12 });
  const leafGeos = layout.map((L, i) => leafGeometries(THREE, CW, CH, (i * (COL + GUTTER) + GUTTER / 2) / atlas.canvas.width, COL / atlas.canvas.width));
  let merged = null;
  const ragPaper = (kit.textures && kit.textures.ragMap && kit.textures.ragMap.image) || paperCanvas({ size: 256, base: PALETTE.rag, rand: makeRandom(4802) });
  const chitFont = `400 32px ${FONTS.letter}`;

  /* ---------------- temporaries */
  const _m = new THREE.Matrix4();
  const _m2 = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _q2 = new THREE.Quaternion();
  const _v = new THREE.Vector3();
  const _v2 = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const DISC = BALLOON.knot + R; // the disc's centre above the spring top (balloon frame)
  const HALF_LOCAL = [
    new THREE.Matrix4().makeTranslation(0, DISC, BALLOON.gap / 2),
    new THREE.Matrix4().makeTranslation(0, DISC, -BALLOON.gap / 2).multiply(new THREE.Matrix4().makeRotationY(Math.PI)),
  ];
  const qFlatUp = new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2);   // dome (local +z) up
  const qFlatDown = new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2);  // dome down, a bowl

  let breezeK = calm ? 0 : breeze;
  let isCalm = !!calm;
  let foldK = 0;
  let simT = 0;
  const stepState = {};
  let disposed = false;
  let fontWait = null;
  const ghosts = new Set();

  /* ---------------- slots */
  const slots = layout.map((L, i) => {
    const group = new THREE.Group();
    group.name = `balloon-${i}`;
    group.matrixAutoUpdate = false;
    deck.add(group);
    const hit = new THREE.Object3D();
    hit.position.set(0, DISC, 0);
    group.add(hit);
    // chit
    const root = new THREE.Group();
    root.name = `chit-${i}`;
    const leafA = new THREE.Mesh(leafGeos[i].A, chitMat);
    const hingeB = new THREE.Group();
    hingeB.position.y = 0.0006;
    const leafB = new THREE.Mesh(leafGeos[i].B, chitMat);
    hingeB.add(leafB);
    root.add(leafA, hingeB);
    leafA.receiveShadow = leafB.receiveShadow = true;
    const mask = deckleMask({ width: 256, height: 192, edge: 0.035, rand: makeRandom(4900 + i * 17) });
    const anchor = new THREE.Object3D();
    anchor.position.set(L.chit.x, 0.002, L.chit.z);
    deck.add(anchor);
    // in the seam: the crease up, the cover facing the camera, tucked so only its top shows
    const seat = {
      p: new THREE.Vector3(0, DISC + R + BALLOON.chit.peek, 0),
      q: new THREE.Quaternion().setFromAxisAngle(Z, L.chitTilt).multiply(new THREE.Quaternion().setFromAxisAngle(X, Math.PI / 2)),
    };
    const land = {
      p: new THREE.Vector3(L.chit.x, 0.0012, L.chit.z),
      q: new THREE.Quaternion().setFromAxisAngle(Y, L.chit.yaw),
    };
    const S = {
      i, L,
      x: L.x, z: L.z, yaw: L.yaw, rest: L.rest,
      qYaw: new THREE.Quaternion().setFromAxisAngle(Y, L.yaw),
      color: colorOf(L.color),
      tint: new THREE.Color().copy(BLANK_COLOR),
      ink: 1, inkFrom: 1, inkTo: 1, inkAt: 0,
      dome: 1, domeFrom: 1, domeTo: 1, domeAt: 0,
      h: H_MIN, dx: 0, dz: 0, vx: 0, vy: 0, vz: 0,
      standing: false, standAt: Infinity,
      tip: 0, tipTo: 0,
      swell: 1, swellAt: 0,
      blank: false, popped: false, splitAt: Infinity, split: false,
      group, hit,
      text: '', cover: '',
      chit: { root, leafA, hingeB, leafB, mask, anchor, seat, land, from: null, state: 'seam', t0: 0 },
      halves: [0, 1].map((k) => ({ idx: i * 2 + k, k, mode: 'attached', p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), rest: null, contacts: 0, flyT: 0, plan: L.halves[k] })),
      moved: true,
    };
    root.position.copy(seat.p);
    root.quaternion.copy(seat.q);
    hingeB.rotation.x = Math.PI;
    group.add(root);
    pencils.setMatrixAt(i, ZERO);
    return S;
  });
  pencils.instanceMatrix.needsUpdate = true;

  function paintSlot(S) {
    paintChit(scratch.ctx, { text: S.text, cover: S.cover, paper: ragPaper, mask: S.chit.mask });
    const x = S.i * (COL + GUTTER) + GUTTER / 2;
    atlas.ctx.clearRect(x - GUTTER / 2, 0, COL + GUTTER, 384);
    atlas.ctx.drawImage(scratch.canvas, x, 0);
    atlasTex.needsUpdate = true;
  }

  /** Every open chit baked into one mesh (they no longer move), or back to separate leaves. */
  function mergeChits() {
    if (merged || disposed) return;
    const parts = [];
    for (const S of slots) {
      if (S.blank) continue;
      const C = S.chit;
      if (C.state !== 'open') return;
      C.root.updateMatrix();
      C.hingeB.updateMatrix();
      parts.push(C.leafA.geometry.clone().applyMatrix4(C.root.matrix));
      parts.push(C.leafB.geometry.clone().applyMatrix4(_m.multiplyMatrices(C.root.matrix, C.hingeB.matrix)));
    }
    if (!parts.length || typeof THREE.mergeGeometries !== 'function') { for (const g of parts) g.dispose(); return; }
    const geo = THREE.mergeGeometries(parts);
    for (const g of parts) g.dispose();
    if (!geo) return;
    merged = new THREE.Mesh(geo, chitMat);
    merged.name = 'balloon-chits';
    merged.receiveShadow = true;
    deck.add(merged);
    for (const S of slots) S.chit.root.visible = false;
  }
  function unmergeChits() {
    if (!merged) return;
    merged.removeFromParent();
    merged.geometry.dispose();
    merged = null;
    for (const S of slots) S.chit.root.visible = !S.blank;
  }
  function setText(S, text) {
    const t = String(text || '').trim();
    if (t === S.text && S.painted) return false;
    S.text = t;
    S.cover = chitCover(t);
    S.painted = true;
    paintSlot(S);
    return true;
  }
  slots.forEach((S) => setText(S, texts[S.i] || ''));

  /** Repaint once the chit face (Tiro) is loaded; again on 'loadingdone' if it took longer. */
  async function ready() {
    const sample = slots.map((S) => S.text).join(' ') || 'Aa अ';
    if (!document.fonts || !document.fonts.check) return;
    if (document.fonts.check(chitFont, sample)) return;
    await ensureFont(chitFont, sample);
    if (disposed) return;
    for (const S of slots) if (S.text) paintSlot(S);
    if (!document.fonts.check(chitFont, sample) && !fontWait) {
      fontWait = () => {
        document.fonts.removeEventListener('loadingdone', fontWait);
        fontWait = null;
        if (!disposed) for (const S of slots) if (S.text) paintSlot(S);
      };
      document.fonts.addEventListener('loadingdone', fontWait);
    }
  }
  const readyP = ready();

  /* ---------------- per-frame writers */
  const knotSpan = [0.013, 0.007];
  function writeSpring(S) {
    const base = S.i * VPS;
    const c = Math.cos(S.yaw);
    const sn = Math.sin(S.yaw);
    // local -> deck: x̂ = (c, 0, -s), ẑ = (s, 0, c)
    const put = (vi, lx, ly, lz) => {
      const o = (base + vi) * 3;
      sPos[o] = S.x + lx * c + lz * sn;
      sPos[o + 1] = ly;
      sPos[o + 2] = S.z - lx * sn + lz * c;
    };
    const putN = (vi, nx, ny, nz) => { const o = (base + vi) * 3; sNrm[o] = nx; sNrm[o + 1] = ny; sNrm[o + 2] = nz; };
    if (S.blank) {
      for (let v = 0; v < VPS; v++) put(v, 0, -0.01, 0);
      return;
    }
    const h = Math.max(H_MIN, S.h * (1 - foldK) + H_MIN * foldK);
    const seg = h / BALLOON.folds;
    const a = Math.sqrt(Math.max(0, BALLOON.fold * BALLOON.fold - seg * seg));
    const w = BALLOON.ribbon / 2;
    const bend = (f) => (f * f * (3 - f)) / 2;
    // the folds zig-zag sideways (seen from the front the ribbon's silhouette is the accordion);
    // the ribbon's width runs front to back
    const pts = [];
    for (let k = 0; k <= BALLOON.folds; k++) {
      const f = k / BALLOON.folds;
      const zig = k === 0 || k === BALLOON.folds ? 0 : (k % 2 ? a / 2 : -a / 2);
      pts.push([S.dx * bend(f) + zig, f * h, S.dz * bend(f)]);
    }
    for (let k = 0; k < BALLOON.folds; k++) {
      const p0 = pts[k];
      const p1 = pts[k + 1];
      const vi = k * 4;
      put(vi, p0[0], p0[1], p0[2] + w);
      put(vi + 1, p0[0], p0[1], p0[2] - w);
      put(vi + 2, p1[0], p1[1], p1[2] - w);
      put(vi + 3, p1[0], p1[1], p1[2] + w);
      // facet normal (local): along (p1 - p0) x across (0,0,1)
      const ax = p1[0] - p0[0];
      const ay = p1[1] - p0[1];
      let nx = ay;
      let ny = -ax;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      for (let j = 0; j < 4; j++) putN(vi + j, nx * c, ny, -nx * sn);
      const u0 = 0;
      const u1 = BALLOON.ribbon;
      const v0 = k * BALLOON.fold;
      const v1 = v0 + BALLOON.fold;
      const o = (base + vi) * 2;
      sUv[o] = u0; sUv[o + 1] = v0; sUv[o + 2] = u1; sUv[o + 3] = v0; sUv[o + 4] = u1; sUv[o + 5] = v1; sUv[o + 6] = u0; sUv[o + 7] = v1;
    }
    // the knot tab: in the balloon's own frame (it tilts with the balloon)
    const kt = 40;
    const M = S.group.matrix;
    const corner = (vi, lx, ly) => {
      _v.set(lx, ly, 0).applyMatrix4(M);
      const o = (base + vi) * 3;
      sPos[o] = _v.x; sPos[o + 1] = _v.y; sPos[o + 2] = _v.z;
    };
    corner(kt, -knotSpan[0], -0.004);
    corner(kt + 1, knotSpan[0], -0.004);
    corner(kt + 2, knotSpan[1], BALLOON.knot + 0.006);
    corner(kt + 3, -knotSpan[1], BALLOON.knot + 0.006);
    _v.copy(Z).applyQuaternion(_q.setFromRotationMatrix(M));
    for (let j = 0; j < 4; j++) putN(kt + j, _v.x, _v.y, _v.z);
    // the glued foot: a square flat on the panel
    const ft = 44;
    const fw = 0.018;
    put(ft, -fw, 0.0005, fw); put(ft + 1, fw, 0.0005, fw); put(ft + 2, fw, 0.0005, -fw); put(ft + 3, -fw, 0.0005, -fw);
    for (let j = 0; j < 4; j++) putN(ft + j, 0, 1, 0);
    for (const [vi, uv] of [[kt, [0, 0, 0.026, 0, 0.02, 0.036, 0.006, 0.036]], [ft, [0, 0, 0.036, 0, 0.036, 0.036, 0, 0.036]]]) {
      const o = (base + vi) * 2;
      for (let j = 0; j < 8; j++) sUv[o + j] = uv[j];
    }
  }

  /** The balloon's frame (deck space) from its spring: top of the ribbon, leaning with its bend. */
  function placeGroup(S) {
    const target = S.rest + (S.popped ? BALLOON.unload : 0);
    const lie = S.standing ? (Math.PI / 2) * (1 - smoothstep(0.25 * target, 0.75 * target, S.h)) : Math.PI / 2;
    const h = Math.max(S.h, 0.03);
    const tz = -Math.atan((1.5 * S.dx) / h);
    const tx = Math.atan((1.5 * S.dz) / h);
    const g = S.group;
    _q.copy(S.qYaw);
    // leaning back on its knot (and further, for a focused row): its face turns up toward the viewer
    _q.multiply(_q2.setFromAxisAngle(X, tx - S.tip - BALLOON.lean * (1 - lie / (Math.PI / 2))));
    _q.multiply(_q2.setFromAxisAngle(Z, tz));
    _q.multiply(_q2.setFromAxisAngle(X, lie)); // lying: folded forward, face down toward the hinge
    const hd = S.h * (1 - foldK) + H_MIN * foldK;
    const c = Math.cos(S.yaw);
    const sn = Math.sin(S.yaw);
    const lift = (lie / (Math.PI / 2)) * (CAP * S.dome + BALLOON.gap / 2 + 0.001);
    _v.set(S.x + S.dx * c + S.dz * sn, Math.max(H_MIN, hd) + lift, S.z - S.dx * sn + S.dz * c);
    _s.setScalar(S.swell);
    g.matrix.compose(_v, _q, _s);
    g.matrixWorldNeedsUpdate = true;
  }

  function writeAttachedHalves(S) {
    for (const hf of S.halves) {
      if (hf.mode !== 'attached') continue;
      if (S.blank || S.dome <= 0.001) { halves.setMatrixAt(hf.idx, ZERO); rims.setMatrixAt(hf.idx, ZERO); continue; }
      _m.multiplyMatrices(S.group.matrix, HALF_LOCAL[hf.k]);
      _m2.makeScale(1, 1, S.dome);
      _m.multiply(_m2);
      halves.setMatrixAt(hf.idx, _m);
      rims.setMatrixAt(hf.idx, _m);
    }
    halves.setColorAt(S.halves[0].idx, S.tint);
    halves.setColorAt(S.halves[1].idx, S.tint);
  }
  function writeHalf(hf) {
    if (hf.mode === 'hidden') { halves.setMatrixAt(hf.idx, ZERO); rims.setMatrixAt(hf.idx, ZERO); return; }
    _m.compose(hf.p, hf.q, _s.set(1, 1, 1));
    halves.setMatrixAt(hf.idx, _m);
    rims.setMatrixAt(hf.idx, _m);
  }

  /* ---------------- the panel under a scrap: the inner panel, the jaali beyond its far edge */
  const floorAt = (x, z) => (z < -0.5 || Math.abs(x) > 0.436 ? -0.02 : 0);
  /** The dome's lowest point for a base-centre p and orientation q (apex along local +z). */
  function lowest(p, q) {
    const ny = _v2.copy(Z).applyQuaternion(q).y;
    if (-ny >= CAP_COS) return p.y + (CAP - SPHERE) * ny - SPHERE;
    return p.y - R * Math.sqrt(Math.max(0, 1 - ny * ny));
  }

  function restPose(hf) {
    const plan = hf.plan;
    const floor = floorAt(plan.x, plan.z);
    let lift = 0;
    let tilt = 0;
    const axis = new THREE.Vector3();
    for (const S of slots) for (const o of S.halves) {
      if (o === hf || !o.rest) continue;
      const dx = plan.x - o.rest.p.x;
      const dz = plan.z - o.rest.p.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.2) continue;
      const k = 1 - d / 0.2;
      const l = 0.003 + 0.016 * k + (o.rest.p.y - floorAt(o.rest.p.x, o.rest.p.z)) * 0.5;
      if (l > lift) {
        lift = l;
        tilt = 0.14 * k;
        axis.set(dz, 0, -dx).normalize();
        if (axis.lengthSq() < 0.5) axis.set(1, 0, 0);
      }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(Y, plan.yaw).multiply(plan.up ? qFlatUp : qFlatDown);
    if (tilt > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, tilt));
    // lying across the panel's far edge: it rests on the edge and dips toward the jaali, 2 mm lower
    let base = floor;
    const d = plan.z + 0.5;
    if (d < R * 0.75 && d > -R * 0.55) {
      base = -0.009;
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.atan(0.02 / Math.max(0.04, R + d))));
    }
    const p = new THREE.Vector3(plan.x, base + (plan.up ? 0.0009 : CAP + 0.0009) + lift, plan.z);
    return { p, q };
  }

  /* ---------------- the chit's flight: from the seam to its spot, then open on its crease */
  function chitPose(S, now) {
    const C = S.chit;
    if (C.state === 'seam' || C.state === 'hidden') return false;
    const t = now - C.t0;
    if (C.state === 'flutter') {
      if (t < 0) return true;
      const e = Math.min(1, t / BALLOON.flutterMs);
      const ease = EASE.inOutQuad(e);
      const sway = Math.sin(e * Math.PI * 2 * 1.4 + S.L.breeze[0]) * (1 - e);
      _v.lerpVectors(C.from.p, C.land.p, ease);
      _v.x += sway * 0.03;
      _v.y = C.from.p.y + (C.land.p.y - C.from.p.y) * EASE.inOutCubic(e);
      _v.z += Math.cos(e * Math.PI * 2 * 1.1 + S.L.breeze[1]) * (1 - e) * 0.012;
      C.root.position.copy(_v);
      C.root.quaternion.slerpQuaternions(C.from.q, C.land.q, EASE.inOutCubic(Math.min(1, e * 1.15)));
      _q.setFromAxisAngle(Z, Math.sin(e * Math.PI * 2 * 1.6 + S.L.breeze[2]) * 0.42 * (1 - e));
      _q2.setFromAxisAngle(X, Math.sin(e * Math.PI * 2 * 1.1 + 1) * 0.3 * (1 - e));
      C.root.quaternion.multiply(_q).multiply(_q2);
      if (e >= 1) { C.state = 'landed'; C.root.position.copy(C.land.p); C.root.quaternion.copy(C.land.q); }
      return true;
    }
    if (C.state === 'landed') {
      const u = t - BALLOON.flutterMs - BALLOON.unfoldGap;
      if (u < 0) return true;
      const e = Math.min(1, u / BALLOON.unfoldMs);
      C.hingeB.rotation.x = Math.PI + (CREASE - Math.PI) * EASE.hinge(e);
      if (e >= 1) { C.state = 'open'; C.hingeB.rotation.x = CREASE; }
      return true;
    }
    return false;
  }
  function openChit(S) {
    const C = S.chit;
    if (C.root.parent !== deck) deck.add(C.root);
    C.root.position.copy(C.land.p);
    C.root.quaternion.copy(C.land.q);
    C.hingeB.rotation.x = CREASE;
    C.root.visible = !merged;
    C.state = 'open';
  }

  /* ---------------- physics: springs and tumbling halves, at 120 Hz */
  const W2 = BALLOON.omega * BALLOON.omega;
  const C2 = 2 * BALLOON.zeta * BALLOON.omega;
  const G = 5.2;
  const DRAG = 2.2;
  const SPIN_DRAG = 1.3;
  function step(hh) {
    simT += hh;
    for (const S of slots) {
      if (S.blank) continue;
      const target = S.rest + (S.popped ? BALLOON.unload : 0);
      if (isCalm) {
        S.h = S.standing ? target : H_MIN;
        S.dx = S.L.lean[0]; S.dz = S.L.lean[1]; S.vx = S.vy = S.vz = 0;
        continue;
      }
      let fx = 0;
      let fy = 0;
      let fz = 0;
      if (breezeK > 0 && S.standing && !S.popped) {
        const b = S.L.breeze;
        const k = breezeK * b[4];
        fx = k * (0.26 * Math.sin(simT * 1.13 + b[0]) + 0.15 * Math.sin(simT * 2.41 + b[1]) + 0.1 * Math.sin(simT * 8.3 + b[2]));
        fz = k * (0.22 * Math.sin(simT * 0.93 + b[2]) + 0.12 * Math.sin(simT * 1.97 + b[3]));
        fy = k * 0.18 * Math.sin(simT * 1.71 + b[3]);
      }
      const ax = -W2 * (S.dx - S.L.lean[0]) - C2 * S.vx + fx;
      const ay = S.standing ? -W2 * (S.h - target) - C2 * S.vy + fy : -W2 * (S.h - H_MIN) - C2 * 2 * S.vy;
      const az = -W2 * (S.dz - S.L.lean[1]) - C2 * S.vz + fz;
      S.vx += ax * hh; S.vy += ay * hh; S.vz += az * hh;
      S.dx += S.vx * hh; S.h += S.vy * hh; S.dz += S.vz * hh;
      if (S.h < H_MIN) { S.h = H_MIN; if (S.vy < 0) S.vy = 0; }
    }
    for (const S of slots) for (const hf of S.halves) {
      if (hf.mode !== 'flying') continue;
      hf.flyT += hh;
      if (!hf.rest) {
        hf.v.y -= G * hh;
        const k = Math.exp(-DRAG * hh);
        hf.v.multiplyScalar(k);
        hf.p.addScaledVector(hf.v, hh);
        const wl = hf.w.length();
        if (wl > 1e-6) { _q.setFromAxisAngle(_v.copy(hf.w).divideScalar(wl), wl * hh); hf.q.premultiply(_q).normalize(); }
        hf.w.multiplyScalar(Math.exp(-SPIN_DRAG * hh));
        const floor = floorAt(hf.p.x, hf.p.z);
        const low = lowest(hf.p, hf.q);
        if (low < floor) {
          hf.p.y += floor - low;
          if (hf.v.y < 0) hf.v.y = -hf.v.y * 0.28;
          hf.v.x *= 0.5; hf.v.z *= 0.5;
          hf.w.multiplyScalar(0.4);
          hf.contacts++;
          hf.rest = restPose(hf);
          hf.restAt = hf.flyT;
        }
        // never hangs in the air: a slow device (fewer physics steps) still lands it in time
        if (!hf.rest && (hf.flyT > 2.4 || performance.now() - hf.flyWall > 1500)) { hf.rest = restPose(hf); hf.restAt = hf.flyT; }
      } else {
        // after the first touch: a short skid and rock into its resting place
        const k = 1 - Math.exp(-11 * hh);
        hf.v.multiplyScalar(Math.exp(-6 * hh));
        hf.p.addScaledVector(hf.v, hh);
        hf.p.lerp(hf.rest.p, k);
        hf.q.slerp(hf.rest.q, k * 0.9);
        if (hf.p.distanceTo(hf.rest.p) < 0.0008 && hf.q.angleTo(hf.rest.q) < 0.01) {
          hf.p.copy(hf.rest.p); hf.q.copy(hf.rest.q); hf.mode = 'resting';
        } else if (hf.flyT - hf.restAt > 1.2 || performance.now() - hf.flyWall > 2600) {
          hf.p.copy(hf.rest.p); hf.q.copy(hf.rest.q); hf.mode = 'resting';
        }
      }
      writeHalf(hf);
      hf.dirty = true;
    }
  }

  /** The halves leave the balloon: each from where it is, kicked apart along the seam. */
  function split(S) {
    if (S.split) return;
    S.split = true;
    S.swell = 1;
    placeGroup(S);
    const side = S.L.halves[0].x >= S.x ? 1 : -1;
    S.halves.forEach((hf) => {
      _m.multiplyMatrices(S.group.matrix, HALF_LOCAL[hf.k]);
      _m.decompose(hf.p, hf.q, _s);
      const front = hf.k === 0;
      // aim so the fall (≈0.4 s under drag) ends near the planned spot; the skid does the rest
      const dx = hf.plan.x - hf.p.x;
      const dz = hf.plan.z - hf.p.z;
      hf.v.set(dx / 0.27, front ? 0.32 : 0.22, dz / 0.27);
      S.group.matrix.decompose(_v, _q, _s);
      hf.w.set(front ? 7.5 : -6, side * (front ? 1.4 : -1.1), side * (front ? -0.9 : 0.7)).applyQuaternion(_q);
      hf.mode = 'flying';
      hf.rest = null;
      hf.contacts = 0;
      hf.flyT = 0;
      hf.flyWall = performance.now();
      writeHalf(hf);
    });
    halves.instanceMatrix.needsUpdate = true;
    rims.instanceMatrix.needsUpdate = true;
    // the chit drops out of the seam
    const C = S.chit;
    S.group.updateMatrixWorld(true);
    _m.multiplyMatrices(S.group.matrix, C.root.matrix);
    const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    _m.decompose(from.p, from.q, _s);
    C.from = from;
    deck.add(C.root);
    C.root.position.copy(from.p);
    C.root.quaternion.copy(from.q);
    C.state = 'flutter';
    C.t0 = performance.now() + BALLOON.flutterDelay;
    // the spring, lighter, leaps; its neighbours get 15 % of the kick
    kick(S.i, 0.05, 0.7, -0.22);
  }

  function kick(i, jx, jy, jz) {
    const apply = (S, k) => { if (!S || S.blank) return; S.vx += jx * k; S.vy += jy * k; S.vz += jz * k; };
    apply(slots[i], 1);
    apply(slots[i - 1], BALLOON.link);
    apply(slots[i + 1], BALLOON.link);
  }

  /* ---------------- reduced motion: the standing balloon fades out */
  function ghost(S) {
    const mat = cardMat.clone();
    mat.transparent = true;
    mat.depthWrite = false;
    mat.color.copy(S.tint);
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.copy(S.group.matrix);
    for (const k of [0, 1]) {
      const m = new THREE.Mesh(domeGeo, mat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(HALF_LOCAL[k]);
      g.add(m);
    }
    deck.add(g);
    ghosts.add({ g, mat, t0: performance.now() });
  }

  function settleSlot(S) {
    S.blank = false;
    S.popped = true;
    S.split = true;
    S.standing = true;
    S.standAt = 0;
    S.swell = 1;
    S.ink = 1;
    S.tint.copy(S.color);
    S.h = S.rest + BALLOON.unload;
    S.dx = S.L.lean[0]; S.dz = S.L.lean[1];
    S.vx = S.vy = S.vz = 0;
    S.tip = S.tipTo = 0;
    placeGroup(S);
    for (const hf of S.halves) {
      if (hf.mode !== 'resting' || !hf.rest) hf.rest = restPose(hf);
      hf.p.copy(hf.rest.p);
      hf.q.copy(hf.rest.q);
      hf.mode = 'resting';
      writeHalf(hf);
      halves.setColorAt(hf.idx, S.color);
    }
    openChit(S);
    S.moved = true;
  }

  /* ---------------- update */
  let lastMoving = true;
  function update(dt) {
    if (disposed) return false;
    const now = performance.now();
    let moving = false;
    let shadow = false;
    for (const S of slots) {
      if (!S.standing && now >= S.standAt && !S.blank) { S.standing = true; S.moved = true; if (isCalm) S.h = S.rest; }
    }
    fixedStep(stepState, Math.min(dt || 0, 0.1), 1 / 120, 4, step);
    for (const S of slots) {
      if (S.blank && !S.moved) continue;
      let busy = false;
      // swell before the split
      if (S.popped && !S.split) {
        const e = Math.min(1, (now - S.swellAt) / BALLOON.swellMs);
        S.swell = 1 + 0.06 * EASE.outCubic(e);
        if (now >= S.splitAt) split(S);
        busy = true;
      }
      // ink and dome easing (bench), focus tip
      if (S.inkAt) {
        const e = Math.min(1, (now - S.inkAt) / 300);
        S.ink = S.inkFrom + (S.inkTo - S.inkFrom) * e;
        S.tint.copy(BLANK_COLOR).lerp(S.color, S.ink);
        if (e >= 1) S.inkAt = 0;
        busy = true;
      }
      if (S.domeAt) {
        const e = Math.min(1, (now - S.domeAt) / 300);
        S.dome = S.domeFrom + (S.domeTo - S.domeFrom) * EASE.outBack(e, 1.6);
        if (e >= 1) { S.dome = S.domeTo; S.domeAt = 0; }
        busy = true;
      }
      if (Math.abs(S.tip - S.tipTo) > 1e-4) { S.tip += (S.tipTo - S.tip) * (1 - Math.exp(-10 * (dt || 0.016))); busy = true; } else S.tip = S.tipTo;
      const target = S.rest + (S.popped ? BALLOON.unload : 0);
      const springMoving = !S.blank && (Math.abs(S.vx) + Math.abs(S.vy) + Math.abs(S.vz) > 2e-4 || (S.standing && Math.abs(S.h - target) > 2e-4) || (breezeK > 0 && S.standing && !S.popped && !isCalm));
      if (springMoving || S.moved || busy) {
        placeGroup(S);
        writeSpring(S);
        writeAttachedHalves(S);
        springGeo.attributes.position.needsUpdate = true;
        springGeo.attributes.normal.needsUpdate = true;
        springGeo.attributes.uv.needsUpdate = true;
        halves.instanceMatrix.needsUpdate = true;
        rims.instanceMatrix.needsUpdate = true;
        if (halves.instanceColor) halves.instanceColor.needsUpdate = true;
        shadow = true;
        S.moved = false;
      }
      if (springMoving || busy) moving = true;
      if (chitPose(S, now)) moving = true;
      for (const hf of S.halves) if (hf.dirty) { hf.dirty = false; moving = true; shadow = true; halves.instanceMatrix.needsUpdate = true; rims.instanceMatrix.needsUpdate = true; }
    }
    if (!merged && slots.every((S) => S.blank || S.chit.state === 'open') && slots.some((S) => !S.blank)) mergeChits();
    for (const gh of ghosts) {
      const e = Math.min(1, (now - gh.t0) / BALLOON.fadeMs);
      gh.mat.opacity = 1 - e;
      moving = true;
      if (e >= 1) { gh.g.removeFromParent(); gh.mat.dispose(); ghosts.delete(gh); }
    }
    if (shadow && onShadow) onShadow();
    lastMoving = moving;
    return moving;
  }

  /* ---------------- public */
  function upIn(i) {
    const S = slots[i];
    if (!S || S.blank) return Infinity;
    if (S.standAt === Infinity) return Infinity;
    return Math.max(0, S.standAt + (isCalm ? 0 : 220) - performance.now());
  }

  const bl = {
    object,
    deck,
    count: N,
    layout,
    hits: slots.map((S) => S.hit),
    chitAnchors: slots.map((S) => S.chit.anchor),
    get scraps() { return { halves, rims, chits: merged ? [merged] : slots.map((S) => S.chit.root) }; },
    get moving() { return lastMoving; },
    ready: () => readyP,
    /** Every balloon folded flat against the panel, unpopped (before the wall drops; a fresh scene). */
    flatten() {
      unmergeChits();
      for (const S of slots) {
        if (S.blank) continue;
        S.popped = false; S.split = false; S.standing = false; S.standAt = Infinity;
        S.h = H_MIN; S.dx = S.L.lean[0]; S.dz = S.L.lean[1]; S.vx = S.vy = S.vz = 0;
        S.swell = 1; S.splitAt = Infinity;
        S.tint.copy(S.color); S.ink = 1; S.dome = 1;
        for (const hf of S.halves) { hf.mode = 'attached'; hf.rest = null; }
        const C = S.chit;
        S.group.add(C.root);
        C.root.position.copy(C.seat.p);
        C.root.quaternion.copy(C.seat.q);
        C.hingeB.rotation.x = Math.PI;
        C.root.visible = true;
        C.state = 'seam';
        S.moved = true;
      }
      update(0);
    },
    standAll({ stagger = 90, calm: c = isCalm } = {}) {
      const now = performance.now();
      let n = 0;
      for (const S of slots) {
        if (S.blank || S.standing || S.popped) continue;
        S.standAt = c ? now : now + n * stagger;
        n++;
      }
      update(0);
    },
    upIn,
    isPopped: (i) => !!(slots[i] && slots[i].popped),
    pop(i, { reduced = isCalm } = {}) {
      const S = slots[i];
      if (!S || S.popped || S.blank) return null;
      S.popped = true;
      const now = performance.now();
      if (reduced) {
        ghost(S);
        settleSlot(S);
        update(0);
        return { chit: { anchor: S.chit.anchor, landsIn: 0, unfoldsIn: 0, doneIn: BALLOON.fadeMs } };
      }
      S.swellAt = now;
      S.splitAt = now + BALLOON.swellMs;
      const lands = BALLOON.swellMs + BALLOON.flutterDelay + BALLOON.flutterMs;
      return { chit: { anchor: S.chit.anchor, landsIn: lands, unfoldsIn: lands + BALLOON.unfoldGap, doneIn: lands + BALLOON.unfoldGap + BALLOON.unfoldMs } };
    },
    /** The finished state: every balloon popped, its halves resting on the panel, its chit open. */
    settleAll() {
      unmergeChits();
      for (const S of slots) if (!S.blank) settleSlot(S);
      for (const gh of ghosts) { gh.g.removeFromParent(); gh.mat.dispose(); }
      ghosts.clear();
      update(0);
    },
    setBreeze(k) { breezeK = isCalm ? 0 : Math.max(0, Math.min(1, Number(k) || 0)); },
    setCalm(b) { isCalm = !!b; if (isCalm) breezeK = 0; for (const S of slots) S.moved = true; },
    setFold(k) { foldK = Math.max(0, Math.min(1, Number(k) || 0)); for (const S of slots) S.moved = true; },
    nudge(i, k = 1) { kick(i, 0.04 * k, 0.12 * k, -0.06 * k); },
    /* ---- bench setters */
    async setReasons(list = [], { animate = true } = {}) {
      for (const S of slots) {
        const text = String(list[S.i] || '').trim();
        setText(S, text);
        bl.setBlank(S.i, !text, { animate });
      }
      await ready();
    },
    focus(i) { for (const S of slots) S.tipTo = S.i === i && !S.blank ? 0.26 : 0; },
    setBlank(i, b, { animate = true } = {}) {
      const S = slots[i];
      if (!S) return;
      const was = S.blank;
      if (was !== !!b) unmergeChits();
      S.blank = !!b;
      const now = performance.now();
      if (S.blank) {
        S.standing = false; S.standAt = Infinity; S.h = H_MIN; S.popped = false; S.split = false;
        for (const hf of S.halves) { hf.mode = 'attached'; hf.rest = null; }
        S.chit.root.visible = false;
        // where the disc lies when folded flat (forward, toward the hinge)
        _m.compose(_v.set(S.x + DISC * Math.sin(S.yaw), 0.0007, S.z + DISC * Math.cos(S.yaw)), _q.identity(), _s.set(1, 1, 1));
        pencils.setMatrixAt(S.i, _m);
      } else {
        pencils.setMatrixAt(S.i, ZERO);
        const C = S.chit;
        if (C.root.parent !== S.group) S.group.add(C.root);
        C.root.position.copy(C.seat.p); C.root.quaternion.copy(C.seat.q); C.hingeB.rotation.x = Math.PI; C.state = 'seam';
        C.root.visible = true;
        if (was || !S.standing) {
          if (animate && !isCalm) {
            S.inkFrom = 0; S.inkTo = 1; S.inkAt = now; S.tint.copy(BLANK_COLOR);
            S.domeFrom = 0.08; S.domeTo = 1; S.domeAt = now; S.dome = 0.08;
            S.h = H_MIN; S.standAt = now;
          } else {
            S.ink = 1; S.tint.copy(S.color); S.dome = 1; S.standing = true; S.standAt = 0; S.h = S.rest;
          }
        }
      }
      pencils.instanceMatrix.needsUpdate = true;
      pencils.visible = slots.some((x) => x.blank); // no draw for the rings when no row is empty
      S.moved = true;
      update(0);
    },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (fontWait && document.fonts) document.fonts.removeEventListener('loadingdone', fontWait);
      for (const gh of ghosts) gh.mat.dispose();
      ghosts.clear();
      unmergeChits();
      atlasTex.dispose();
      chitMat.dispose();
      for (const g of leafGeos) { g.A.dispose(); g.B.dispose(); }
      domeGeo.dispose(); rimGeo.dispose(); springGeo.dispose(); ringGeo.dispose();
      halves.dispose(); rims.dispose(); pencils.dispose();
      cardMat.dispose(); rimMat.dispose(); ribbonMat.dispose(); pencilMat.dispose();
      fibre.dispose();
      object.removeFromParent();
    },
  };

  // initial state: rows given as blank start pencilled; the rest stand (bench) or lie flat (film: flatten())
  slots.forEach((S) => {
    const isBlank = blank ? !!blank[S.i] : !S.text && texts.length > 0;
    if (isBlank) bl.setBlank(S.i, true, { animate: false });
    else { S.standing = true; S.standAt = 0; S.h = S.rest; S.dx = S.L.lean[0]; S.dz = S.L.lean[1]; S.tint.copy(S.color); }
    S.moved = true;
  });
  update(0);
  return bl;
}
