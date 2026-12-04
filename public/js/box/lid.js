/**
 * The lid's extras: the paid add-ons that live on the lid, for the film and the builder's bench.
 *   gold-foil-name  a gold-foil decal of their name laid over the label (metal, crinkled, sitting
 *                   0.002 proud of the paper); the label then prints no ink name under it
 *   lid-photo       a die-cut window on the lid top, front right (next to where the pull-tab hangs):
 *                   a rag frame, photo 1 contained (never cropped) on a rag backing, and a sheet of
 *                   butter paper over it
 *   lid-secret      a rag slip pasted inside the lid on the dabu lining, the sender's line in Tiro
 *                   italic (read when the lid lies lining-up as scene 1's title card)
 *
 *   const lx = createLidExtras(THREE, kit, { box, label, tier });
 *   box.lid.add(lx.object);                // lid-local (the lid group's frame); then fw.keep('lid', lx)
 *   await lx.foil(true, { animate })       // gold foil on/off (label repaints with nameStyle 'none'/'ink')
 *   await lx.refreshFoil()                 // the label's name changed (bench): rebuild the decal mask
 *   lx.glint(k)                            // 0..1: the foil catching the light as the lid tilts
 *   lx.windowOn(true)                      // the window: blank rag under butter paper (lock screen)
 *   await lx.windowPhoto(url | null)       // photo 1 into the window (known only after the PIN)
 *   lx.butterPaper(p)                      // 0 covering … 1 slid off the window toward the front edge
 *   lx.detachButter() -> Mesh | null       // the sheet leaves the lid (world transform kept); the
 *                                          // caller owns it from then on (adds it to the scene, disposes it)
 *   await lx.secret(text)                  // '' / null: no slip
 *   lx.ghost(id, on, { text })             // builder "See it": that extra at 45 % (alphaHash, no sorting
 *                                          // artefacts); id: 'gold-foil-name' | 'lid-photo' | 'lid-secret'
 *   lx.anchors.lining / .slip / .window    // Object3Ds to anchor DOM over (lining = centre of the lining)
 *   lx.liningSize                          // the lining's side (world units), e.g. a DOM title's max width
 *   lx.slipMesh, lx.slipCorners            // the pasted slip (null until a secret) and its 4 corners in
 *                                          // the mesh's own frame, to lay a DOM slip exactly over it
 *   lx.update(dt) -> moving;  lx.dispose()
 *
 * 2D painters (no Three.js, the classic path can reuse them): paintSlip(ctx, W, H, opts),
 * crinkleHeightCanvas(size, rand).
 * User text (the secret) is drawn only with canvas fillText, never parsed as HTML.
 */
import { makeCanvas, paperCanvas, deckleMask } from '../three/canvas-tex.js';
import { ensureFont, wrapLines } from '../three/text.js';
import { makeRandom } from '../three/random.js';
import { FONTS } from './label.js';
import { PALETTE } from './tex.js';
import { photoCanvas } from '../three/parts/photo.js';

/* ------------------------------------------------------------------ painters */

/**
 * Crumpled foil: a tileable height field of Voronoi creases (cells meet in sharp ridges), the way
 * foil wrinkles when it is pressed onto paper. White = ridge.
 */
export function crinkleHeightCanvas(size = 256, rand = makeRandom(71), { cells = 26 } = {}) {
  const pts = Array.from({ length: cells }, () => [rand.next() * size, rand.next() * size, 0.6 + rand.next() * 0.4]);
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = Infinity;
      let d2 = Infinity;
      let w1 = 1;
      for (const [px, py, w] of pts) {
        let dx = Math.abs(x - px); if (dx > size / 2) dx = size - dx;
        let dy = Math.abs(y - py); if (dy > size / 2) dy = size - dy;
        const dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < d1) { d2 = d1; d1 = dd; w1 = w; } else if (dd < d2) d2 = dd;
      }
      // facets tilt toward the creases; a crease is where two cells are equally near
      const edge = Math.min(1, (d2 - d1) / (size * 0.06));
      const v = 255 * (0.25 + 0.75 * (1 - edge) * w1);
      const i = (y * size + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** A tangent-space normal map from a height canvas (strength: slope scale). */
function normalFromHeight(src, strength = 2) {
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

/**
 * The secret slip: rag paper with a torn (deckle) outline, the sender's line in Tiro italic, ink, at
 * most two lines, set centred like a letterpress strip. opts: text, paper (canvas), mask (deckle canvas).
 */
export function paintSlip(ctx, W, H, { text = '', paper = null, mask = null } = {}) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, W, H);
  if (paper) ctx.drawImage(paper, 0, 0, W, Math.max(W, H));
  else { ctx.fillStyle = PALETTE.rag; ctx.fillRect(0, 0, W, H); }
  if (text) {
    ctx.fillStyle = PALETTE.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const min = Math.round(H * 0.14);
    let size = Math.round(H * 0.3);
    let lines = [];
    for (;;) {
      ctx.font = `italic 400 ${size}px ${FONTS.letter}`;
      lines = wrapLines(ctx, text, W * 0.86);
      if (lines.length <= 2 || size - 2 < min) break;
      size -= 2;
    }
    if (lines.length > 2) lines = lines.slice(0, 2);   // (60 graphemes always fit two lines here)
    const lh = size * (/[\u0900-\u097F]/.test(text) ? 1.32 : 1.18);
    const top = H / 2 - (lh * lines.length) / 2 + size * 0.92;
    lines.forEach((line, i) => ctx.fillText(line, W / 2, top + i * lh));
  }
  if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0, W, H);
  }
  ctx.restore();
}

/** The window's backing: blank rag, or the photo contained (never cropped) in a 6 % white border. */
function paintWindow(ctx, W, H, { paper, photo = null }) {
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(paper, 0, 0, W, Math.max(W, H));
  if (!photo) return;
  const pad = Math.round(Math.min(W, H) * 0.04);
  const aw = W - pad * 2;
  const ah = H - pad * 2;
  const pw = photo.width;
  const ph = photo.height;
  const b = 0.06; // white border, share of the photo's long side
  const M = Math.max(pw, ph);
  const k = Math.min(aw / (pw + 2 * b * M), ah / (ph + 2 * b * M));
  const w = pw * k;
  const h = ph * k;
  const bb = b * M * k;
  const x = (W - w) / 2;
  const y = (H - h) / 2;
  ctx.fillStyle = '#FBF8F2';
  ctx.fillRect(x - bb, y - bb, w + bb * 2, h + bb * 2);
  ctx.drawImage(photo, x, y, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - bb + 0.5, y - bb + 0.5, w + bb * 2 - 1, h + bb * 2 - 1);
}

/* ------------------------------------------------------------------ the part */

const GHOST_IDS = ['gold-foil-name', 'lid-photo', 'lid-secret'];

export function createLidExtras(THREE, kit, { box, label = null, tier = 'mid', seed = 1 } = {}) {
  const t = box.board;
  const top = box.lidSkirt;           // the lid top's outer face (lid-local y)
  const lining = box.lidSkirt - t;    // the lining (the top panel's inner face)
  const rand = makeRandom(seed * 97 + 13);
  const object = new THREE.Group();
  object.name = 'lid-extras';
  const owned = { textures: new Set(), materials: new Set(), geometries: new Set() };
  const own = (kind, x) => { owned[kind].add(x); return x; };
  const anim = new Set(); // { t0, dur, fn(k) } wall-clock animations
  // Everything is built on first use: a gift without lid extras pays for none of these canvases.

  /* ---------------- crumpled foil, shared by the foil (normals) and the butter paper (bump) */
  let crinkle = null;
  const crinkleTextures = () => {
    if (!crinkle) {
      const height = crinkleHeightCanvas(256, makeRandom(seed * 101 + 7));
      const normal = own('textures', new THREE.CanvasTexture(normalFromHeight(height, 2.2)));
      const bump = own('textures', new THREE.CanvasTexture(height));
      for (const x of [normal, bump]) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.colorSpace = THREE.NoColorSpace; }
      crinkle = { normal, bump };
    }
    return crinkle;
  };

  /* ---------------- gold foil: a decal over the label's name */
  let foilOn = false;
  let foilMesh = null;
  let foilMask = null;
  function buildFoil() {
    if (foilMesh || !label) return;
    const geo = own('geometries', new THREE.PlaneGeometry(label.width, label.depth));
    geo.rotateX(-Math.PI / 2);
    foilMask = own('textures', new THREE.CanvasTexture(label.nameMask()));
    foilMask.colorSpace = THREE.NoColorSpace;
    foilMask.anisotropy = 4;
    const nrm = own('textures', crinkleTextures().normal.clone());
    nrm.repeat.set(3.2, 1.8);
    nrm.needsUpdate = true;
    const mat = own('materials', new THREE.MeshStandardMaterial({
      color: '#C9A227', metalness: 1, roughness: 0.22, envMap: kit.env, envMapIntensity: 1.0,
      normalMap: nrm, normalScale: new THREE.Vector2(0.25, 0.25),
      alphaMap: foilMask, alphaTest: 0.5,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    foilMesh = new THREE.Mesh(geo, mat);
    foilMesh.name = 'gold-foil';
    foilMesh.position.y = 0.002;
    foilMesh.receiveShadow = true;
    foilMesh.visible = false;
    label.object.add(foilMesh);
  }
  async function refreshFoil() {
    if (!label) return;
    if (!foilMesh) { buildFoil(); return; }
    foilMask.image = label.nameMask();
    foilMask.needsUpdate = true;
  }

  /* ---------------- the photo window (front right of the lid top) */
  const WIN = { x: 0.39, z: 0.355, yaw: 0.03, fw: 0.21, fd: 0.27, ow: 0.165, od: 0.225, h: 0.004 };
  // butter paper: slides 0.12 toward the front edge at most (a stiff sheet overhangs a few mm, no more);
  // it leaves the lid entirely only when the lid hops (detachButter)
  const BP = { w: 0.2, d: 0.262, travel: 0.12 };
  const WP = { W: 512, H: Math.round((512 * (WIN.od + 0.012)) / (WIN.ow + 0.012)) };
  const win = new THREE.Group();
  win.name = 'lid-window';
  win.position.set(WIN.x, top, WIN.z);
  win.rotation.y = WIN.yaw;
  win.visible = false;
  object.add(win);
  let W = null;            // the window's pieces, once built
  let butterGone = false;
  let butterP = 0;
  let photoUrl = null;
  let photoToken = 0;
  function buildWindow() {
    if (W) return W;
    const shape = new THREE.Shape();
    shape.moveTo(-WIN.fw / 2, -WIN.fd / 2); shape.lineTo(WIN.fw / 2, -WIN.fd / 2); shape.lineTo(WIN.fw / 2, WIN.fd / 2); shape.lineTo(-WIN.fw / 2, WIN.fd / 2); shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-WIN.ow / 2, -WIN.od / 2); hole.lineTo(-WIN.ow / 2, WIN.od / 2); hole.lineTo(WIN.ow / 2, WIN.od / 2); hole.lineTo(WIN.ow / 2, -WIN.od / 2); hole.closePath();
    shape.holes.push(hole);
    const geo = own('geometries', new THREE.ExtrudeGeometry(shape, { depth: WIN.h, bevelEnabled: false, curveSegments: 1 }));
    geo.rotateX(-Math.PI / 2); // extrude upward; the shape's +y runs toward the lid's back (-z)
    const frame = new THREE.Mesh(geo, [kit.rag, kit.cutEdge]);
    frame.receiveShadow = true;
    win.add(frame);
    const paper = paperCanvas({ size: 256, base: PALETTE.rag, fibres: 150, fibreDark: 0.05, mottle: 0.035, specks: 14, rand: makeRandom(seed * 103) });
    const canvas = makeCanvas(WP.W, WP.H);
    paintWindow(canvas.ctx, WP.W, WP.H, { paper });
    const tex = own('textures', new THREE.CanvasTexture(canvas.canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const backingGeo = own('geometries', new THREE.PlaneGeometry(WIN.ow + 0.012, WIN.od + 0.012));
    backingGeo.rotateX(-Math.PI / 2);
    const backing = new THREE.Mesh(backingGeo, own('materials', new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, envMap: kit.env, envMapIntensity: 0.15 })));
    backing.position.y = 0.0012;
    backing.receiveShadow = true;
    win.add(backing);
    // butter paper: a translucent sheet over the frame, a slight crinkle
    const butterGeo = new THREE.PlaneGeometry(BP.w, BP.d);
    butterGeo.rotateX(-Math.PI / 2);
    const bump = crinkleTextures().bump.clone();
    bump.repeat.set(1.4, 1.8);
    bump.needsUpdate = true;
    const butterMat = new THREE.MeshStandardMaterial({
      map: kit.textures.ragMap, color: '#FFFFFF', roughness: 0.9, transparent: true, opacity: 0.55, depthWrite: false,
      bumpMap: bump, bumpScale: 0.35, envMap: kit.env, envMapIntensity: 0.1, side: THREE.DoubleSide,
    });
    const butter = new THREE.Mesh(butterGeo, butterMat);
    butter.name = 'butter-paper';
    butter.position.y = WIN.h + 0.0009;
    butter.renderOrder = 2;
    butter.userData.dispose = () => { butterMat.dispose(); butterGeo.dispose(); bump.dispose(); };
    if (!butterGone) win.add(butter);
    W = { frame, backing, butter, paper, canvas, tex };
    return W;
  }

  /* ---------------- the secret slip, pasted inside the lid (faces the lining side: -y lid-local) */
  const SLIP = { w: 0.74, d: 0.185, z: -0.25 };
  const SW = 1024;
  const SH = Math.round((SW * SLIP.d) / SLIP.w);
  let S = null;
  let secretText = '';
  let secretToken = 0;
  function buildSlip() {
    if (S) return S;
    const canvas = makeCanvas(SW, SH);
    const paper = paperCanvas({ size: 512, base: PALETTE.rag, fibres: 240, fibreDark: 0.05, mottle: 0.035, specks: 26, rand: makeRandom(seed * 107) });
    const mask = deckleMask({ width: SW, height: SH, edge: 0.06, rand: makeRandom(seed * 109) });
    const tex = own('textures', new THREE.CanvasTexture(canvas.canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const geo = own('geometries', new THREE.PlaneGeometry(SLIP.w, SLIP.d));
    // face -y (the lining side) and read along +x with its top toward +z: when the lid lies flipped
    // (rotation.x = PI) the slip faces up and reads left to right from the front of the table
    geo.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, own('materials', new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.12 })));
    mesh.name = 'lid-secret';
    mesh.position.set(0, lining - 0.0008, SLIP.z);
    mesh.rotation.y = rand.range(-0.025, 0.025);
    mesh.receiveShadow = true;
    mesh.visible = false;
    object.add(mesh);
    S = { mesh, canvas, paper, mask, tex };
    return S;
  }
  const paintSlipText = (text) => {
    const sl = buildSlip();
    paintSlip(sl.canvas.ctx, SW, SH, { text, paper: sl.paper, mask: sl.mask });
    sl.tex.needsUpdate = true;
  };

  /* ---------------- anchors (for DOM over the 3D) */
  const anchors = {
    lining: new THREE.Object3D(),
    slip: new THREE.Object3D(),
    window: new THREE.Object3D(),
  };
  anchors.lining.position.set(0, lining, 0);
  anchors.slip.position.set(0, lining, SLIP.z);
  anchors.window.position.set(0, WIN.h, 0);
  object.add(anchors.lining, anchors.slip);
  win.add(anchors.window);

  /* ---------------- ghosts (builder "See it") */
  const ghosts = new Map(); // id -> { meshes: [[mesh, original material, ghost material]] }
  function ghostMaterial(m) {
    const g = m.clone();
    g.alphaHash = true;
    g.transparent = false;
    g.depthWrite = true;
    g.opacity = 0.45 * (m.transparent ? m.opacity : 1);
    // die-cut pieces (the foil's name mask, the slip's deckle) discard below alphaTest 0.5: at 45 %
    // nothing would pass and the ghost would vanish. A low cut keeps their outline, the hash does the rest.
    if (g.alphaTest > 0) g.alphaTest = Math.min(g.alphaTest, 0.2);
    owned.materials.add(g);
    return g;
  }
  function meshesFor(id) {
    if (id === 'gold-foil-name') { buildFoil(); return foilMesh ? [foilMesh] : []; }
    if (id === 'lid-photo') { buildWindow(); return win.children.filter((c) => c.isMesh); }
    if (id === 'lid-secret') return [buildSlip().mesh];
    return [];
  }
  let windowShown = false;
  function applyVisibility() {
    if (foilMesh) foilMesh.visible = foilOn || ghosts.has('gold-foil-name');
    win.visible = windowShown || ghosts.has('lid-photo');
    if (S) S.mesh.visible = (!!secretText) || ghosts.has('lid-secret');
  }

  const extras = {
    object,
    anchors,
    liningSize: box.lidSize - t * 2,
    window: win,
    get foilMesh() { return foilMesh; },
    get foilOn() { return foilOn; },
    get windowShown() { return windowShown; },
    get butter() { return butterGone || !W ? null : W.butter; },
    get secretText() { return secretText; },
    /** The pasted slip (null until a secret is set) and its corners in its own frame (it lies in y = 0). */
    get slipMesh() { return S && secretText ? S.mesh : null; },
    slipCorners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new THREE.Vector3((x * SLIP.w) / 2, 0, (z * SLIP.d) / 2)),

    /** Gold foil on/off. The label prints no ink name under the foil ('none'), and ink again without. */
    async foil(on, { animate = false } = {}) {
      foilOn = !!on;
      if (!label) return;
      if (foilOn) {
        await refreshFoil();
        await label.repaint({ nameStyle: 'none' });
        if (animate) {
          // pressed in: the decal comes down onto the paper and settles
          anim.add({ t0: performance.now(), dur: 400, fn: (k) => { const e = 1 - Math.pow(1 - k, 3); foilMesh.position.y = 0.002 + 0.01 * (1 - e); foilMesh.scale.setScalar(1.03 - 0.03 * e); } });
        } else if (foilMesh) { foilMesh.position.y = 0.002; foilMesh.scale.setScalar(1); }
      } else {
        await label.repaint({ nameStyle: 'ink' });
      }
      applyVisibility();
    },
    refreshFoil,
    /** The foil catching the light as the lid tilts toward it (0 at rest … 1): a stronger reflection,
     *  never a glow. Scene 1 drives it with the pull (the box tips); the finale's arc can too. */
    glint(k) {
      if (!foilMesh) return;
      const v = 1 + 0.9 * Math.max(0, Math.min(1, k));
      if (Math.abs(foilMesh.material.envMapIntensity - v) > 1e-3) foilMesh.material.envMapIntensity = v;
    },

    /** Show the window (frame, backing, butter paper). The photo arrives later (after the PIN). */
    windowOn(on) {
      windowShown = !!on;
      if (windowShown) buildWindow();
      applyVisibility();
    },
    /** Photo 1 into the window, contained on the rag backing; null: blank rag again. */
    async windowPhoto(url, { maxSide } = {}) {
      const w = buildWindow();
      const token = ++photoToken;
      if (!url) {
        photoUrl = null;
        paintWindow(w.canvas.ctx, WP.W, WP.H, { paper: w.paper });
        w.tex.needsUpdate = true;
        return;
      }
      if (url === photoUrl) return;
      const photo = await photoCanvas(url, { maxSide: maxSide || (tier === 'low' ? 512 : 768) });
      if (token !== photoToken) return;
      photoUrl = url;
      paintWindow(w.canvas.ctx, WP.W, WP.H, { paper: w.paper, photo });
      w.tex.needsUpdate = true;
    },
    get photoUrl() { return photoUrl; },

    /** 0 covering the window … 1 slid off toward the lid's front edge. */
    butterPaper(p) {
      butterP = Math.max(0, Math.min(1, p));
      if (!W || butterGone) return;
      W.butter.position.z = butterP * BP.travel;
      // a sheet sliding over the frame's edge dips a touch at its leading edge
      W.butter.rotation.x = 0.06 * butterP;
    },
    get butterP() { return butterP; },
    /** The butter paper leaves the lid, keeping where it is in the world. The caller owns it now
     *  (its mesh.userData.dispose() frees its material and geometry). */
    detachButter() {
      if (butterGone || !W) return null;
      butterGone = true;
      const b = W.butter;
      b.updateWorldMatrix(true, false);
      const m = b.matrixWorld.clone();
      b.removeFromParent();
      m.decompose(b.position, b.quaternion, b.scale);
      return b;
    },

    /** The sender's line inside the lid ('' or null: no slip). */
    async secret(text) {
      const token = ++secretToken;
      const next = String(text || '').trim();
      if (next) {
        await ensureFont(`italic 400 64px ${FONTS.letter}`, next);
        if (token !== secretToken) return;
        paintSlipText(next);
      }
      secretText = next;
      applyVisibility();
    },

    /** Builder "See it": show that extra as a 45 % ghost (on) or as it really is (off). */
    ghost(id, on, { text = '' } = {}) {
      if (!GHOST_IDS.includes(id)) return;
      const had = ghosts.get(id);
      if (had) {
        for (const [m, orig, g] of had.meshes) {
          m.material = orig;
          for (const x of Array.isArray(g) ? g : [g]) { x.dispose(); owned.materials.delete(x); }
        }
        ghosts.delete(id);
      }
      if (on) {
        const meshes = meshesFor(id).map((m) => {
          const orig = m.material;
          const g = Array.isArray(orig) ? orig.map(ghostMaterial) : ghostMaterial(orig);
          m.material = g;
          return [m, orig, g];
        });
        ghosts.set(id, { meshes });
        if (id === 'lid-secret' && text && !secretText) paintSlipText(text);
      } else if (id === 'lid-secret' && !secretText && S) paintSlipText('');
      applyVisibility();
    },

    update() {
      if (!anim.size) return false;
      const now = performance.now();
      for (const a of [...anim]) {
        const k = Math.min(1, (now - a.t0) / a.dur);
        a.fn(k);
        if (k >= 1) anim.delete(a);
      }
      return true;
    },

    dispose() {
      anim.clear();
      if (foilMesh) foilMesh.removeFromParent();
      if (W && !butterGone && W.butter.userData.dispose) W.butter.userData.dispose();
      for (const x of owned.textures) x.dispose();
      for (const x of owned.materials) x.dispose();
      for (const x of owned.geometries) x.dispose();
      owned.textures.clear(); owned.materials.clear(); owned.geometries.clear();
    },
  };
  applyVisibility();
  return extras;
}
