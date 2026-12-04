/**
 * The name pop-up: the recipient's first name die-cut from sindoor card (Eczar 800), the letters
 * joined by a baseline bridge so it reads as one cut piece, its back rag. It is glued along its base
 * to the far end of a wall panel and folds like a V-fold: lying flat against the panel's inner face
 * while the wall stands, standing upright when the wall lies open (pop-up angle = panel angle).
 * It casts a lettered shadow (customDepthMaterial with the same cut).
 *
 *   const pop = await createPopup(THREE, kit, { name, height: 0.22, maxWidth: 0.78, follow: hinge });
 *   box.panel(1, 2).add(pop.object);
 *   pop.object.position.set(0, 0.62, -box.board / 2 - 0.0016);   // base line on the inner face
 *   pop.setAngle(a)          0 flat against the panel … PI/2 standing (V-fold: the panel's own angle)
 *   await pop.setName(name)  (bench) a new die-cut; pop.setBlank(b) (bench) an uncut card with pencil guides
 *   pop.update(dt) -> moving follows `follow` (a hinge group: rotation.x 0 upright … PI/2 flat) if given
 *   pop.bakeShadow(light, { strength, level, maxLength })   tiers without a shadow map: the letters'
 *                            shadow, baked: the same cut, soft, sheared along `light` (world direction
 *                            the light travels) onto the panel behind them, at most maxLength × the
 *                            piece's height long (a low sun's would leave the panel); it darkens in as
 *                            the piece stands up. null removes it.
 *   pop.width, pop.height    world units;  pop.dispose()
 *
 * Painters (2D, shared with the classic path): popupLayout(ctx, name, opts), paintPopupMask(ctx, L).
 * The name is raw user text: drawn only with canvas fillText, whole lines, never per glyph.
 */
import { makeCanvas } from '../../three/canvas-tex.js';
import { ensureFont } from '../../three/text.js';
import { FONTS } from '../label.js';

const PENCIL = 'rgba(110,106,100,0.7)';

/** Where the cut goes on a canvas for `name` at font `size`: canvas size, baseline, the bridge. */
export function popupLayout(ctx, name, { size = 200, family = FONTS.display, maxW = 1024 } = {}) {
  let s = size;
  for (;;) {
    ctx.font = `800 ${s}px ${family}`;
    const m = ctx.measureText(name || ' ');
    const asc = m.actualBoundingBoxAscent || s * 0.74;
    const desc = Math.max(0, m.actualBoundingBoxDescent || 0);
    const left = Math.max(0, m.actualBoundingBoxLeft || 0);
    const right = m.actualBoundingBoxRight || m.width;
    const pad = Math.round(s * 0.06);
    const W = Math.ceil(left + right + pad * 2);
    if (W > maxW && s > 40) { s = Math.floor(s * (maxW / W) * 0.98); continue; }
    const baseline = pad + asc;
    // the bridge: a strip along the baseline from the first letter to the last, deep enough to take
    // any descender (it is the edge the piece is glued and folded along, so nothing hangs below it)
    const bTop = baseline - s * 0.07;
    const bBottom = baseline + Math.max(desc + s * 0.03, s * 0.085);
    const H = Math.ceil(bBottom);
    return { W, H, size: s, font: `800 ${s}px ${family}`, x: pad + left, baseline, bridge: { x0: pad + s * 0.02, x1: W - pad - s * 0.02, y0: bTop, y1: bBottom } };
  }
}

/** The cut (white on transparent): the name and its bridge. */
export function paintPopupMask(ctx, L, name, { mirror = false } = {}) {
  ctx.save();
  ctx.clearRect(0, 0, L.W, L.H);
  if (mirror) { ctx.translate(L.W, 0); ctx.scale(-1, 1); }
  ctx.fillStyle = '#fff';
  ctx.font = L.font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(name, L.x, L.baseline);
  const r = Math.min((L.bridge.y1 - L.bridge.y0) / 2, L.size * 0.03);
  const { x0, x1, y0, y1 } = L.bridge;
  ctx.beginPath();
  ctx.moveTo(x0 + r, y0); ctx.lineTo(x1 - r, y0); ctx.quadraticCurveTo(x1, y0, x1, y0 + r);
  ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y0 + r); ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Card colour/fibres tiled over W x H, then cut by the mask (or left whole with pencil guides). */
function paintFace(ctx, L, { paper, tile, mask, blank }) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, L.W, L.H);
  for (let y = 0; y < L.H; y += tile) for (let x = 0; x < L.W; x += tile) ctx.drawImage(paper, x, y, tile, tile);
  if (blank) {
    // an uncut blank: pencil guides where the letters will go
    ctx.strokeStyle = PENCIL;
    ctx.lineWidth = Math.max(1.5, L.size * 0.012);
    for (const y of [L.baseline - L.size * 0.7, L.baseline]) { ctx.beginPath(); ctx.moveTo(L.W * 0.06, y); ctx.lineTo(L.W * 0.94, y); ctx.stroke(); }
  } else if (mask) {
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(mask, 0, 0);
  }
  ctx.restore();
}

export async function createPopup(THREE, kit, { name = '', height = 0.22, maxWidth = 0.78, follow = null, size = 200 } = {}) {
  const object = new THREE.Group();
  object.name = 'name-popup';
  const sheet = new THREE.Group(); // the piece itself; rotates about the base line (object's x axis)
  object.add(sheet);
  const sindoor = kit.sindoorCard.map && kit.sindoorCard.map.image;
  const rag = kit.textures.ragMap && kit.textures.ragMap.image;
  const maskC = makeCanvas(4, 4);
  const maskM = makeCanvas(4, 4);
  const frontMat = new THREE.MeshStandardMaterial({ alphaTest: 0.5, roughness: 0.85, envMap: kit.env, envMapIntensity: 0.12 });
  const backMat = new THREE.MeshStandardMaterial({ alphaTest: 0.5, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.12 });
  const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5 });
  let frontTex = null;
  let backTex = null;
  const texFrom = (canvas) => {
    const tx = new THREE.CanvasTexture(canvas);
    tx.colorSpace = THREE.SRGBColorSpace;
    tx.anisotropy = 4;
    return tx;
  };
  const frontMesh = new THREE.Mesh(new THREE.BufferGeometry(), frontMat);
  const backMesh = new THREE.Mesh(new THREE.BufferGeometry(), backMat);
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;
  frontMesh.customDepthMaterial = depthMat;
  backMesh.receiveShadow = true;
  sheet.add(frontMesh, backMesh);

  const state = { name: String(name || '').trim(), blank: false, angle: -1, width: 0, height };
  let layout = null;

  function build() {
    const L = popupLayout(maskC.ctx, state.name || 'A', { size, maxW: 1024 });
    layout = L;
    for (const c of [maskC, maskM]) { c.canvas.width = L.W; c.canvas.height = L.H; }
    paintPopupMask(maskC.ctx, L, state.name);
    paintPopupMask(maskM.ctx, L, state.name, { mirror: true });
    // fresh canvases + textures each time: a texture's GPU storage keeps the size it was made with
    const front = makeCanvas(L.W, L.H);
    const back = makeCanvas(L.W, L.H);
    const tile = Math.round(L.H * 1.1);
    paintFace(front.ctx, L, { paper: sindoor, tile, mask: maskC.canvas, blank: state.blank || !state.name });
    paintFace(back.ctx, L, { paper: rag, tile, mask: maskM.canvas, blank: state.blank || !state.name });
    if (frontTex) frontTex.dispose();
    if (backTex) backTex.dispose();
    frontTex = texFrom(front.canvas);
    backTex = texFrom(back.canvas);
    frontMat.map = frontTex; backMat.map = backTex; depthMat.map = frontTex;
    frontMat.needsUpdate = true; backMat.needsUpdate = true; depthMat.needsUpdate = true;
    // world size: the given height, unless the name is long; then it narrows to maxWidth
    let h = height;
    let w = (h * L.W) / L.H;
    if (w > maxWidth) { w = maxWidth; h = (w * L.H) / L.W; }
    state.width = w;
    state.height = h;
    const T = 0.0012; // half the card's thickness
    const gf = new THREE.PlaneGeometry(w, h);
    gf.translate(0, h / 2, 0);
    const gb = gf.clone();
    gf.rotateY(Math.PI);          // the lettered face looks away from the panel (-z)
    gf.translate(0, 0, -T);
    gb.translate(0, 0, T);        // the rag back rests on the panel (+z)
    frontMesh.geometry.dispose(); backMesh.geometry.dispose();
    frontMesh.geometry = gf; backMesh.geometry = gb;
    if (shade) { shadeTexture(); shade.kx = NaN; }
  }

  /* ---------------- the baked shadow (tiers without a shadow map) */
  // The letters standing on the panel throw their shadow onto it: the same cut, soft, sheared along
  // the light (a point h up the piece lands h·(kx, ky) away on the panel), clipped where the panel
  // ends (beyond, it would fall onto the darker table, where it is lost anyway). It darkens in as the
  // piece stands up and follows the key light's direction and strength (a later scene's lamp).
  let shade = null;
  const SHADE_Z = 0.0012;           // a hair above the panel's face (the object sits 0.0016 off it)
  const _L = new THREE.Vector3();
  const _M = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const chain = [];
  /** World -> this object's frame as it is when its panel lies open (`follow` at PI/2). */
  function openFrameInverse(out) {
    object.updateWorldMatrix(true, false);
    chain.length = 0;
    let o = object;
    while (o && o !== follow) { chain.push(o); o = o.parent; }
    if (!follow || !o || !follow.parent) return out.copy(object.matrixWorld).invert();
    _q.setFromEuler(_e.set(Math.PI / 2, follow.rotation.y, follow.rotation.z, follow.rotation.order));
    out.compose(follow.position, _q, follow.scale).premultiply(follow.parent.matrixWorld);
    for (let i = chain.length - 1; i >= 0; i--) out.multiply(chain[i].matrix);
    return out.invert();
  }
  function shadeTexture() {
    // soft: the cut drawn small and scaled back up (a blur every canvas can do), white on black (an
    // alphaMap reads green); strongest at the foot where the card meets the panel
    const L = layout;
    const W = 256;
    const H = Math.max(16, Math.round((W * L.H) / L.W));
    const small = makeCanvas(Math.max(8, Math.round(W / 5)), Math.max(4, Math.round(H / 5)));
    if (state.blank || !state.name) { small.ctx.fillStyle = '#fff'; small.ctx.fillRect(0, 0, small.canvas.width, small.canvas.height); } else small.ctx.drawImage(maskC.canvas, 0, 0, small.canvas.width, small.canvas.height);
    const c = makeCanvas(W, H);
    c.ctx.fillStyle = '#000';
    c.ctx.fillRect(0, 0, W, H);
    c.ctx.imageSmoothingEnabled = true;
    c.ctx.drawImage(small.canvas, 0, 0, W, H);
    c.ctx.globalCompositeOperation = 'multiply';
    const g = c.ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#666');
    g.addColorStop(1, '#fff');
    c.ctx.fillStyle = g;
    c.ctx.fillRect(0, 0, W, H);
    if (shade.tex) shade.tex.dispose();
    shade.tex = new THREE.CanvasTexture(c.canvas);
    shade.tex.colorSpace = THREE.NoColorSpace;
    shade.mat.alphaMap = shade.tex;
    shade.mat.needsUpdate = true;
  }
  // keep the side of the polygon where sign * p[axis] <= lim (Sutherland–Hodgman), carrying the uvs
  function clipPoly(pts, axis, sign, lim) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const da = sign * a[axis] - lim;
      const db = sign * b[axis] - lim;
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, u: a.u + (b.u - a.u) * t, v: a.v + (b.v - a.v) * t });
      }
    }
    return out;
  }
  function shadeGeometry(kx, ky) {
    const w = state.width;
    const h = state.height;
    // a letter point (u along the text, v up the piece) at x = w/2 - u·w, height v·h (the front face's
    // own mapping) lands at (x + v·h·kx, v·h·ky) on the panel
    let poly = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => ({ x: w / 2 - u * w + v * h * kx, y: v * h * ky, u, v }));
    const pd = follow && follow.userData;
    if (pd && pd.width && pd.height && object.parent) {
      const inset = 0.006;
      const p = object.position;
      poly = clipPoly(poly, 'x', 1, pd.width / 2 - inset - p.x);
      poly = clipPoly(poly, 'x', -1, pd.width / 2 - inset + p.x);
      poly = clipPoly(poly, 'y', 1, pd.height - inset - p.y);
      poly = clipPoly(poly, 'y', -1, p.y - inset);
    }
    const geo = new THREE.BufferGeometry();
    if (poly.length >= 3) {
      geo.setAttribute('position', new THREE.Float32BufferAttribute(poly.flatMap((q) => [q.x, q.y, SHADE_Z]), 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(poly.flatMap((q) => [q.u, q.v]), 2));
      const idx = [];
      for (let i = 1; i < poly.length - 1; i++) idx.push(0, i, i + 1);
      geo.setIndex(idx);
    }
    shade.mesh.geometry.dispose();
    shade.mesh.geometry = geo;
  }
  /** Follow the light and the piece's angle; true when something visible changed. */
  function updateShade() {
    // it darkens in over the last third of the piece standing up (still lying flat: nothing to cast)
    const k = Math.max(0, Math.min(1, (state.angle / (Math.PI / 2) - 0.62) / 0.36));
    let aim = 0;
    let changed = false;
    const dir = k > 0 ? (typeof shade.light === 'function' ? shade.light() : shade.light) : null;
    if (dir && dir.lengthSq() > 1e-8) {
      _L.copy(dir).normalize().transformDirection(openFrameInverse(_M));
      // the light must come down onto the panel's face (+z in this frame), not graze it
      if (_L.z > 0.12) {
        let kx = _L.x / _L.z;
        let ky = _L.y / _L.z;
        const len = Math.hypot(kx, ky);
        if (len > shade.maxLength) { kx *= shade.maxLength / len; ky *= shade.maxLength / len; }
        if (!(Math.abs(kx - shade.kx) < 0.01 && Math.abs(ky - shade.ky) < 0.01)) {
          shade.kx = kx; shade.ky = ky;
          shadeGeometry(kx, ky);
          changed = true;
        }
        const level = shade.level ? Math.max(0, Math.min(1, shade.level())) : 1;
        aim = shade.strength * k * k * (3 - 2 * k) * level;
      }
    }
    if (Math.abs(aim - shade.mat.opacity) > 0.003 || (aim === 0 && shade.mesh.visible)) {
      shade.mat.opacity = aim;
      shade.mesh.visible = aim > 0.01;
      changed = true;
    }
    return changed;
  }

  async function setName(next) {
    state.name = String(next || '').trim();
    await ensureFont(`800 ${size}px ${FONTS.display}`, state.name || 'A');
    build();
  }
  await setName(state.name);

  const pop = {
    object,
    get width() { return state.width; },
    get height() { return state.height; },
    get angle() { return Math.max(0, state.angle); },
    get layout() { return layout; },
    /** 0 lying flat against the panel's inner face … PI/2 standing (the panel's angle: V-fold). */
    setAngle(a) {
      const v = Math.max(0, Math.min(Math.PI / 2, a));
      if (Math.abs(v - state.angle) < 1e-5) return false;
      state.angle = v;
      sheet.rotation.x = -v;   // counter the panel's fall: the piece stays plumb as the wall opens
      return true;
    },
    setName,
    /** Bench: an uncut blank with pencil guides (true) or the die-cut name (false). */
    setBlank(b) { if (state.blank === !!b) return; state.blank = !!b; build(); },
    /**
     * No shadow map (low tier): bake the letters' shadow onto the panel. light: the direction the key
     * light travels (world), or a function returning it each frame; level: optional () -> 0..1 (its
     * strength now). null removes it.
     */
    bakeShadow(light, { strength = 0.34, level = null, maxLength = 0.8 } = {}) {
      if (!light) {
        if (shade) { shade.mesh.removeFromParent(); shade.mesh.geometry.dispose(); shade.mat.dispose(); if (shade.tex) shade.tex.dispose(); shade = null; }
        return;
      }
      if (!shade) {
        const mat = new THREE.MeshBasicMaterial({
          color: '#1b0f07', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
        });
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
        mesh.name = 'name-popup-shadow';
        mesh.renderOrder = 1;
        mesh.visible = false;
        object.add(mesh);
        shade = { mesh, mat, tex: null, kx: NaN, ky: NaN };
        shadeTexture();
      }
      shade.light = light;
      shade.strength = strength;
      shade.maxLength = maxLength;
      shade.level = level;
      shade.kx = NaN;
      updateShade();
    },
    update() {
      let moved = follow ? pop.setAngle(follow.rotation.x) : false;
      if (shade) moved = updateShade() || moved;
      return moved;
    },
    dispose() {
      pop.bakeShadow(null);
      frontMesh.geometry.dispose(); backMesh.geometry.dispose();
      if (frontTex) frontTex.dispose();
      if (backTex) backTex.dispose();
      frontMat.dispose(); backMat.dispose(); depthMat.dispose();
    },
  };
  pop.setAngle(follow ? follow.rotation.x : 0);
  return pop;
}
