/**
 * The night panel (DESIGN §4.10, §6.5; film only): a neel card standing up from the box's inner west panel
 * as it falls open, and every tap pricks a burst of pinholes through it. Light from the lamp behind the
 * card comes through each new hole: it flares warm, then cools to a faint ember, so the bursts collect
 * into a pricked night sky. At the end the recipient's first name is pricked into it, swept left to right.
 *
 *   const panel = createNightPanel(THREE, kit, { follow: hinge, tier, rand, reduced });
 *   mountNightPanel(THREE, box, panel, { layer: 2, side: 3 });   // glued to the panel's inner face
 *   panel.update(dt) -> moving     follows the panel (a V-fold) and keeps drawing while holes still glow
 *
 * Film verbs
 *   panel.burst(at, { kind, delay, spread, scale, rand }) -> number of holes pricked
 *       at: { x, y } panel-local (x ±0.4, y 0…0.6); kind 'peony' (60) | 'ring' (48) | 'willow' (80, drooping);
 *       holes are pricked outward from `at` over `spread` s (0.6; 0 = all at once, reduced motion)
 *   await panel.prickName(name, { delay, sweep, rand }) -> holes  the name in Eczar 800, sampled on a 6 px
 *       grid of its canvas alpha (at most 400), pricked left to right over `sweep` s (1.2)
 *   panel.pointFromRay(ray) -> { x, y } | null   where a ray meets the card, clamped onto it
 *   panel.settleAll()             every hole in its final, cooled state (settle, a skipped scene)
 *   panel.centre / panel.top      Object3Ds: the card's front centre / the middle of its top edge
 *   panel.count, panel.room, panel.busy, panel.follow(hinge), panel.dispose()
 *
 * One Points object (at most 1400 holes) with a small ShaderMaterial: each point carries its birth time,
 * warmth (0 a burst … 1 the name, which stays brighter) and size; round with a 1 px soft edge; no bloom.
 * Units: 1 = 10 cm. Panel-local: origin on the panel face under the middle of the card's foot, +x along it
 * (the viewer's right), +y up, +z out of its front.
 */
import { paperCanvas } from '../../three/canvas-tex.js';
import { makeRandom } from '../../three/random.js';
import { ensureFont } from '../../three/text.js';
import { clamp, smoothstep } from '../../three/motion.js';
import { FONTS } from '../label.js';
import { footShadeCanvas } from './door.js';

export const NIGHT = Object.freeze({
  width: 0.8,
  height: 0.6,
  thick: 0.006,         // neel card
  maxHoles: 1400,
  nameMax: 400,         // holes kept for the name
  margin: 0.014,        // holes stay this far inside the card's edge
  radius: 0.1,          // a burst's reach (scale 1)
  hole: 0.0095,         // a burst hole's diameter
  name: { x: 0, y: 0.33, maxW: 0.62, maxH: 0.16, grid: 6 },
});

const HALF_PI = Math.PI / 2;
const NEEL = '#26305C';

const VERT = /* glsl */`
  attribute float aBirth;
  attribute float aWarm;
  attribute float aSize;
  uniform float uTime;
  uniform float uPx;
  uniform float uFade;
  varying vec4 vColor;
  varying float vPx;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float t = uTime - aBirth;
    float on = step(0.0, t);
    // light through a new hole: it flares (200 ms) then cools to an ember (1.2 s)
    vec3 hot = vec3(1.0, 0.886, 0.651);      // #FFE2A6
    vec3 ember = vec3(0.788, 0.541, 0.235);  // #C98A3C
    float endA = mix(0.4, 0.9, aWarm);
    vec3 endC = mix(ember, hot, aWarm * 0.7);
    float flare = 1.0 - smoothstep(0.0, 0.2, t);
    float cool = smoothstep(0.2, 1.4, t);
    vec3 c = mix(hot, endC, cool);
    float a = mix(1.0, endA, cool);
    float size = aSize * (1.0 + 0.6 * flare);
    if (uFade > 0.5) {                        // reduced motion: no flare, a 300 ms fade in
      c = endC;
      a = endA * clamp(t / 0.3, 0.0, 1.0);
      size = aSize;
    }
    float px = size * uPx * projectionMatrix[1][1] / max(1e-4, -mv.z);
    vPx = max(px, 1.0);
    gl_PointSize = vPx * on;
    vColor = vec4(c, a * on);
  }
`;

const FRAG = /* glsl */`
  varying vec4 vColor;
  varying float vPx;
  void main() {
    float d = length(gl_PointCoord - 0.5) * vPx;      // px from the hole's centre
    float edge = clamp(vPx * 0.5 - d + 0.5, 0.0, 1.0); // round, with a 1 px soft edge
    float a = vColor.a * edge;
    if (a <= 0.003) discard;
    gl_FragColor = vec4(vColor.rgb, a);
  }
`;

/** Burst shapes, as holes { x, y (offset from the centre), t (0…1 of the spread), s (size factor) }. */
function pattern(kind, rand, R) {
  const out = [];
  const a0 = rand.next() * Math.PI * 2;
  if (kind === 'ring') {
    // a ring shell with a small inner ring (its pistil): 16 + 32
    for (const [n, rr, tt] of [[16, 0.42, 0.42], [32, 1, 1]]) {
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2 + rand.range(-0.04, 0.04);
        const r = R * rr * (1 + rand.range(-0.035, 0.035));
        out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, t: tt * (0.94 + rand.next() * 0.06), s: rr < 1 ? 0.9 : 1 });
      }
    }
  } else if (kind === 'willow') {
    // ten rays of eight, bending down as they go (the stars drooping under their own weight)
    for (let i = 0; i < 10; i++) {
      const a = a0 + (i / 10) * Math.PI * 2 + rand.range(-0.1, 0.1);
      const reach = R * rand.range(0.95, 1.15);
      for (let k = 1; k <= 8; k++) {
        const q = k / 8;
        const s = reach * q;
        out.push({ x: Math.cos(a) * s, y: Math.sin(a) * s - 0.75 * (s * s) / R, t: q, s: 0.85 - 0.3 * q });
      }
    }
  } else {
    // peony: twelve rays of five, pricked from the middle out
    for (let i = 0; i < 12; i++) {
      const a = a0 + (i / 12) * Math.PI * 2 + rand.range(-0.07, 0.07);
      for (let k = 1; k <= 5; k++) {
        const q = k / 5;
        const r = R * Math.pow(q, 0.85) * (1 + rand.range(-0.04, 0.04));
        out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, t: q, s: 1.05 - 0.25 * q });
      }
    }
  }
  return out;
}

export function createNightPanel(THREE, kit, { follow = null, tier = 'mid', rand = makeRandom(11), reduced = false } = {}) {
  const N = NIGHT;
  const object = new THREE.Group();
  object.name = 'night-panel';
  const sheet = new THREE.Group(); // stays plumb: its rotation undoes the panel's (a V-fold)
  object.add(sheet);
  const t0 = performance.now();
  const clock = () => (performance.now() - t0) / 1000;

  /* ---- the card: neel both sides, the cut core on its edges ---- */
  const neelTex = new THREE.CanvasTexture(paperCanvas({ size: 512, base: NEEL, fibres: 220, fibreLight: 0.06, fibreDark: 0.05, mottle: 0.06, grain: 0.03, specks: 14, speckColor: '#0d1226', rand }));
  neelTex.colorSpace = THREE.SRGBColorSpace;
  neelTex.wrapS = neelTex.wrapT = THREE.RepeatWrapping;
  neelTex.repeat.set(1, N.height / N.width);
  neelTex.anisotropy = 4;
  const neelMat = new THREE.MeshStandardMaterial({ map: neelTex, roughness: 0.92, envMap: kit.env, envMapIntensity: 0.1 });
  const box = new THREE.BoxGeometry(N.width, N.height, N.thick);
  box.translate(0, N.height / 2, -N.thick / 2);
  // one group per material (BoxGeometry: +x, -x, +y, -y, +z, -z): the faces neel, the four edges cut core
  const cardGeo = box.toNonIndexed();
  box.dispose();
  {
    const groups = cardGeo.groups.map((g) => ({ ...g }));
    const P = cardGeo.attributes.position.array;
    const Nn = cardGeo.attributes.normal.array;
    const U = cardGeo.attributes.uv.array;
    const buckets = [[], []];
    for (const g of groups) {
      const slot = g.materialIndex >= 4 ? 0 : 1;
      for (let v = g.start; v < g.start + g.count; v++) buckets[slot].push(v);
    }
    const order = [...buckets[0], ...buckets[1]];
    const pos = new Float32Array(order.length * 3);
    const nor = new Float32Array(order.length * 3);
    const uv = new Float32Array(order.length * 2);
    order.forEach((v, i) => {
      pos.set(P.subarray(v * 3, v * 3 + 3), i * 3);
      nor.set(Nn.subarray(v * 3, v * 3 + 3), i * 3);
      uv.set(U.subarray(v * 2, v * 2 + 2), i * 2);
    });
    cardGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    cardGeo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    cardGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    cardGeo.clearGroups();
    cardGeo.addGroup(0, buckets[0].length, 0);
    cardGeo.addGroup(buckets[0].length, buckets[1].length, 1);
  }
  const cardMesh = new THREE.Mesh(cardGeo, [neelMat, kit.cutEdge]);
  cardMesh.castShadow = true;
  cardMesh.receiveShadow = true;
  sheet.add(cardMesh);

  /* ---- the holes ---- */
  const M = N.maxHoles;
  const pos = new Float32Array(M * 3);
  const birth = new Float32Array(M).fill(1e6);
  const warm = new Float32Array(M);
  const size = new Float32Array(M);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aBirth = new THREE.BufferAttribute(birth, 1).setUsage(THREE.DynamicDrawUsage);
  const aWarm = new THREE.BufferAttribute(warm, 1).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos);
  geo.setAttribute('aBirth', aBirth);
  geo.setAttribute('aWarm', aWarm);
  geo.setAttribute('aSize', aSize);
  geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, N.height / 2, 0), Math.hypot(N.width, N.height) / 2 + 0.02);
  const uniforms = { uTime: { value: 0 }, uPx: { value: 400 }, uFade: { value: reduced ? 1 : 0 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.position.z = 0.0009;
  points.renderOrder = 2;
  const buf = new THREE.Vector2();
  points.onBeforeRender = (renderer) => { renderer.getDrawingBufferSize(buf); uniforms.uPx.value = buf.y / 2; };
  sheet.add(points);

  /* ---- contact shade along its foot ---- */
  const shadeTex = new THREE.CanvasTexture(footShadeCanvas());
  const shadeMat = new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: shadeTex, transparent: true, depthWrite: false, opacity: tier === 'low' ? 0.42 : 0.3 });
  const shadeGeo = new THREE.PlaneGeometry(N.width + 0.04, 0.05);
  shadeGeo.rotateX(-HALF_PI);
  shadeGeo.translate(0, 0.0004, 0.025);
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.renderOrder = 1;
  sheet.add(shade);

  /* ---- anchors ---- */
  const centre = new THREE.Object3D();
  centre.position.set(0, N.height / 2, 0.001);
  const top = new THREE.Object3D();
  top.position.set(0, N.height, 0.001);
  sheet.add(centre, top);

  /* ---- state ---- */
  let count = 0;
  let lastBirth = -1;
  let follower = follow;
  let lastV = -1;
  let named = false;
  let disposed = false;
  const dirty = { from: M, to: 0 };

  function push(x, y, b, w, s) {
    if (count >= M) return false;
    const i = count++;
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = 0;
    birth[i] = b;
    warm[i] = w;
    size[i] = s;
    if (b > lastBirth) lastBirth = b;
    dirty.from = Math.min(dirty.from, i);
    dirty.to = Math.max(dirty.to, i + 1);
    return true;
  }
  function flush() {
    if (dirty.to <= dirty.from) return;
    const { from, to } = dirty;
    for (const [attr, k] of [[aPos, 3], [aBirth, 1], [aWarm, 1], [aSize, 1]]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(from * k, (to - from) * k);
      attr.needsUpdate = true;
    }
    geo.setDrawRange(0, count);
    dirty.from = M;
    dirty.to = 0;
  }
  const inside = (x, y) => Math.abs(x) <= N.width / 2 - N.margin && y >= N.margin && y <= N.height - N.margin;

  function applyFollow() {
    const v = follower ? clamp(follower.rotation.x, 0, HALF_PI) : HALF_PI;
    if (Math.abs(v - lastV) <= 1e-5) return false;
    lastV = v;
    const u = v / HALF_PI;
    sheet.rotation.x = -v;
    object.visible = u > 0.03;
    shadeMat.opacity = (tier === 'low' ? 0.42 : 0.3) * smoothstep(0.9, 1, u);
    shade.visible = u > 0.9;
    return true;
  }
  applyFollow();

  const plane = new THREE.Plane();
  const hit = new THREE.Vector3();
  const inv = new THREE.Matrix4();

  const panel = {
    object,
    centre,
    top,
    get count() { return count; },
    /** Holes still free for bursts (the name keeps its own until it is pricked). */
    get room() { return M - count - (named ? 0 : N.nameMax); },
    /** True while a hole is still flaring or cooling. */
    get busy() { return clock() < lastBirth + 1.45; },
    get named() { return named; },
    burst(at, { kind = 'peony', delay = 0, spread = 0.6, scale = 1, rand: r = rand } = {}) {
      const R = N.radius * scale;
      const holes = pattern(kind, r, R);
      const b0 = clock() + delay;
      const w0 = r.range(0, 0.12);       // some bursts burn a touch warmer
      const s0 = r.range(0.9, 1.1);
      let n = 0;
      for (const p of holes) {
        if (panel.room <= 0) break;
        const x = at.x + p.x;
        const y = at.y + p.y;
        if (!inside(x, y)) continue;
        const b = b0 + p.t * spread + (spread ? r.range(0, 0.025) : 0);
        if (push(x, y, b, w0, N.hole * p.s * s0 * r.range(0.85, 1.15))) n++;
      }
      flush();
      return n;
    },
    /** The first name, pricked left to right. Returns the number of holes. */
    async prickName(name, { delay = 0, sweep = 1.2, rand: r = rand } = {}) {
      const text = String(name || '').trim();
      if (!text || named) return 0;
      const family = FONTS.display;
      await ensureFont(`800 120px ${family}`, text);
      if (disposed) return 0;
      const grid = N.name.grid;
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d', { willReadFrequently: true });
      let samples = null;
      let W = 0;
      let H = 0;
      for (let fs = 120; fs >= 22; fs = Math.floor(fs * 0.9)) {
        ctx.font = `800 ${fs}px ${family}`;
        const m = ctx.measureText(text);
        const left = Math.max(0, m.actualBoundingBoxLeft || 0);
        const asc = m.actualBoundingBoxAscent || fs * 0.75;
        const desc = Math.max(0, m.actualBoundingBoxDescent || 0);
        const pad = grid;
        W = Math.ceil(left + (m.actualBoundingBoxRight || m.width) + pad * 2);
        H = Math.ceil(asc + desc + pad * 2);
        c.width = W;
        c.height = H;
        ctx.font = `800 ${fs}px ${family}`;
        ctx.fillStyle = '#fff';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(text, pad + left, pad + asc); // the whole line at once, never glyph by glyph
        const data = ctx.getImageData(0, 0, W, H).data;
        const pts = [];
        for (let y = grid / 2; y < H; y += grid) {
          for (let x = grid / 2; x < W; x += grid) {
            if (data[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] > 140) pts.push([x, y]);
          }
        }
        samples = pts;
        if (pts.length <= N.nameMax) break;
      }
      if (!samples || !samples.length) return 0;
      if (samples.length > N.nameMax) {
        // a very long first name, even at the smallest size: every k-th hole (still whole lines, left to right)
        const k = samples.length / N.nameMax;
        samples = Array.from({ length: N.nameMax }, (_, i) => samples[Math.floor(i * k)]);
      }
      // canvas px -> card units: as large as fits the name's box
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (const [x, y] of samples) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      const k = Math.min(N.name.maxW / Math.max(1, maxX - minX + grid), N.name.maxH / Math.max(1, maxY - minY + grid));
      const cxp = (minX + maxX) / 2;
      const cyp = (minY + maxY) / 2;
      const holeD = grid * k * 0.64;
      const b0 = clock() + delay;
      named = true; // its holes are no longer kept aside
      let n = 0;
      for (const [x, y] of samples) {
        const px = N.name.x + (x - cxp) * k;
        const py = N.name.y - (y - cyp) * k;
        const along = (x - minX) / Math.max(1, maxX - minX);
        if (push(px, py, b0 + sweep * along + (sweep ? r.range(0, 0.03) : 0), 1, holeD * r.range(0.92, 1.06))) n++;
      }
      flush();
      return n;
    },
    /** Where a world-space ray meets the card's front, clamped onto the card (null: it points away). */
    pointFromRay(ray) {
      sheet.updateWorldMatrix(true, false);
      const n = new THREE.Vector3(0, 0, 1).transformDirection(sheet.matrixWorld);
      const p0 = new THREE.Vector3(0, 0, 0.001).applyMatrix4(sheet.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(n, p0);
      if (!ray.intersectPlane(plane, hit)) return null;
      inv.copy(sheet.matrixWorld).invert();
      const l = hit.clone().applyMatrix4(inv);
      const m = N.margin + 0.02;
      return { x: clamp(l.x, -N.width / 2 + m, N.width / 2 - m), y: clamp(l.y, m, N.height - m) };
    },
    /** Every hole already pricked and cooled (no animation). */
    settleAll() {
      const now = clock();
      for (let i = 0; i < count; i++) if (birth[i] > now - 2) birth[i] = now - 2 - (i % 7) * 0.01;
      lastBirth = now - 2;
      aBirth.clearUpdateRanges();
      aBirth.needsUpdate = true;
    },
    follow(hinge) { follower = hinge || null; lastV = -1; applyFollow(); },
    update() {
      if (disposed) return false;
      const moving = applyFollow();
      uniforms.uTime.value = clock();
      return moving || panel.busy;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      for (const g of [cardGeo, geo, shadeGeo]) g.dispose();
      for (const m of [neelMat, mat, shadeMat]) m.dispose();
      for (const t of [neelTex, shadeTex]) t.dispose();
    },
  };
  return panel;
}

/** Glue the card to a panel's inner face (default: the inner west wall), `out` from its hinge. */
export function mountNightPanel(THREE, box, panel, { layer = 2, side = 3, out = 0.03, along = 0 } = {}) {
  const host = box.panel(layer, side);
  panel.object.position.set(along, out, -box.board / 2 - 0.0016);
  host.add(panel.object);
  panel.follow(box.walls[layer][side]);
  return panel;
}
