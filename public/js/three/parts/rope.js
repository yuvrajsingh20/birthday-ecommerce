/**
 * String / thread / rope: a verlet chain drawn as a thin tube whose vertices are rewritten in place
 * each frame. Defaults look like the red-and-white two-ply cotton string tied round mithai boxes.
 *
 *   const rope = createRope(THREE, { from, to, segments: 24, radius: 0.004, slack: 1.05 });
 *   scene.add(rope.object);
 *   rope.pin(0, a);              // pin node 0 at world point a (Vector3), or rope.pin(0, null) to free it
 *   rope.pin(rope.last, b);
 *   rope.update(dt) -> moving    // integrate + draw; call each frame while it matters
 *   rope.tension                 // 0 slack … 1 taut (stretch beyond rest length), e.g. for sound
 *   rope.nodes[i].p              // current positions (Vector3)
 *   rope.setRestScale(0.6)       // shorten (pull a knot tight) / lengthen
 *
 * Collisions are optional: floorY keeps nodes above a plane (a table); colliders: [THREE.Box3, ...]
 * (world-space boxes, e.g. a gift box) push nodes out to the nearest face, so a string can lie over a
 * lid and down its sides. rope.colliders can be changed later (e.g. when a lid lifts).
 *
 * Physics runs at a fixed 1/120 s step (at most 4 steps a frame, motion.js fixedStep), so a whip lands
 * the same at 30 and 60 fps. Extras for scenes that choreograph a string:
 *   rope.accel = (i, node, out, vel) => { out.set(...) }   an extra acceleration per free node
 *                                (units/s²; vel = the node's velocity, units/s), e.g. a drag toward
 *                                where the string will lie
 *   rope.layout(points)          put every node on these points at rest (a settled heap, no physics)
 *   rope.sleep() / rope.wake()   stop simulating (update returns false) / start again; a rope also
 *                                falls asleep by itself once nothing has moved for a while (unless pinned
 *                                ends are being moved: pin() wakes it)
 *   rope.setOpacity(a)           fade the string (0..1; 1 = opaque again)
 *   rope.dispose()               its own geometry, and its texture + material if it made them
 */
import { makeCanvas } from '../canvas-tex.js';
import { makeRandom } from '../random.js';
import { fixedStep } from '../motion.js';

export function twinePlyCanvas({ a = '#B8361F', b = '#F2E8D5', plies = 2, rand = makeRandom(37) } = {}) {
  const W = 64;
  const H = 32;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.fillStyle = b;
  ctx.fillRect(0, 0, W, H);
  // diagonal plies: alternate colours, each with a shaded edge so the twist reads
  const band = W / (plies * 2);
  for (let i = -4; i < plies * 4 + 4; i++) {
    const x = i * band;
    ctx.fillStyle = i % 2 === 0 ? a : b;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + band, 0); ctx.lineTo(x + band + H * 0.9, H); ctx.lineTo(x + H * 0.9, H);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x + band, 0); ctx.lineTo(x + band + H * 0.9, H); ctx.stroke();
  }
  // fibre fuzz
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.05 + rand.next() * 0.08})`;
    ctx.fillRect(rand.next() * W, rand.next() * H, 1, 1);
  }
  return canvas;
}

/** Resample a polyline to `n` points evenly spaced along its length. */
export function resample(THREE, points, n) {
  const src = points;
  const cum = [0];
  for (let i = 1; i < src.length; i++) cum.push(cum[i - 1] + src[i].distanceTo(src[i - 1]));
  const total = cum[cum.length - 1] || 1;
  const out = [];
  let j = 1;
  for (let k = 0; k < n; k++) {
    const s = (k / (n - 1)) * total;
    while (j < src.length - 1 && cum[j] < s) j++;
    const a = cum[j - 1];
    const b = cum[j];
    const t = b > a ? (s - a) / (b - a) : 0;
    out.push(new THREE.Vector3().lerpVectors(src[j - 1], src[j], Math.min(1, Math.max(0, t))));
  }
  return out;
}

const STEP = 1 / 120;
const SLEEP_SPEED = 0.012; // units/s: slower than this everywhere for 20 frames = at rest

export function createRope(THREE, {
  from = new THREE.Vector3(0, 0, 0), to = new THREE.Vector3(1, 0, 0), points = null,
  segments = 24, radius = 0.004, radial = 6, slack = 1.04, gravity = -2.4, damping = 0.985,
  iterations = 14, floorY = null, colliders = [], material = null, colors = ['#B8361F', '#F2E8D5'], twistRepeat = null,
  friction = 0.35, accel = null,
} = {}) {
  let boxes = colliders;
  const pts = points || Array.from({ length: segments + 1 }, (_, i) => new THREE.Vector3().lerpVectors(from, to, i / segments));
  const N = pts.length;
  const nodes = pts.map((p) => ({ p: p.clone(), prev: p.clone(), pin: null, contact: false }));
  let rest = 0;
  for (let i = 1; i < N; i++) rest += pts[i].distanceTo(pts[i - 1]);
  const segRest = (rest * slack) / (N - 1);
  let restScale = 1;

  let mat = material;
  let ownTex = null;
  const ownsMaterial = !mat;
  if (!mat) {
    ownTex = new THREE.CanvasTexture(twinePlyCanvas({ a: colors[0], b: colors[1] }));
    ownTex.colorSpace = THREE.SRGBColorSpace;
    ownTex.wrapS = ownTex.wrapT = THREE.RepeatWrapping;
    const len = rest * slack;
    ownTex.repeat.set(twistRepeat || Math.max(1, Math.round(len / (radius * 6))), 1);
    ownTex.anisotropy = 4;
    mat = new THREE.MeshStandardMaterial({ map: ownTex, roughness: 0.85, metalness: 0 });
  }

  // tube buffers (rewritten in place)
  const ringCount = N;
  const vertsPerRing = radial + 1; // seam duplicated for UVs
  const pos = new Float32Array(ringCount * vertsPerRing * 3);
  const nor = new Float32Array(ringCount * vertsPerRing * 3);
  const uv = new Float32Array(ringCount * vertsPerRing * 2);
  const index = [];
  for (let r = 0; r < ringCount; r++) {
    for (let k = 0; k <= radial; k++) {
      uv[(r * vertsPerRing + k) * 2] = r / (ringCount - 1);
      uv[(r * vertsPerRing + k) * 2 + 1] = k / radial;
    }
  }
  for (let r = 0; r < ringCount - 1; r++) {
    for (let k = 0; k < radial; k++) {
      const a = r * vertsPerRing + k;
      const b = (r + 1) * vertsPerRing + k;
      index.push(a, a + 1, b, b, a + 1, b + 1); // counter-clockwise seen from outside (front faces out)
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(index);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.frustumCulled = false;

  const T = new THREE.Vector3();
  const Nrm = new THREE.Vector3();
  const B = new THREE.Vector3();
  const prevT = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const acc = new THREE.Vector3();
  const vel = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const clock = {};
  let tension = 0;
  let asleep = false;
  const snap = new Float32Array(N * 3);
  let stillSteps = 0;

  function draw() {
    // parallel-transport frames along the chain
    for (let i = 0; i < N; i++) {
      const a = nodes[Math.max(0, i - 1)].p;
      const b = nodes[Math.min(N - 1, i + 1)].p;
      T.subVectors(b, a);
      if (T.lengthSq() < 1e-14) T.copy(prevT.lengthSq() ? prevT : tmp.set(1, 0, 0));
      T.normalize();
      if (i === 0) {
        tmp.set(0, 1, 0);
        if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0);
        Nrm.crossVectors(T, tmp).normalize();
      } else {
        q.setFromUnitVectors(prevT, T);
        Nrm.applyQuaternion(q).normalize();
      }
      prevT.copy(T);
      B.crossVectors(T, Nrm);
      const c = nodes[i].p;
      for (let k = 0; k <= radial; k++) {
        const ang = (k / radial) * Math.PI * 2;
        const cs = Math.cos(ang);
        const sn = Math.sin(ang);
        const nx = Nrm.x * cs + B.x * sn;
        const ny = Nrm.y * cs + B.y * sn;
        const nz = Nrm.z * cs + B.z * sn;
        const o = (i * vertsPerRing + k) * 3;
        pos[o] = c.x + nx * radius; pos[o + 1] = c.y + ny * radius; pos[o + 2] = c.z + nz * radius;
        nor[o] = nx; nor[o + 1] = ny; nor[o + 2] = nz;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
  }

  /** Move p out of box (expanded by the radius) through the face it is least deep behind. */
  function pushOut(n, bx) {
    const p = n.p;
    const r = radius;
    if (p.x < bx.min.x - r || p.x > bx.max.x + r || p.y < bx.min.y - r || p.y > bx.max.y + r || p.z < bx.min.z - r || p.z > bx.max.z + r) return;
    const d = [p.x - (bx.min.x - r), (bx.max.x + r) - p.x, p.y - (bx.min.y - r), (bx.max.y + r) - p.y, p.z - (bx.min.z - r), (bx.max.z + r) - p.z];
    let k = 0;
    for (let i = 1; i < 6; i++) if (d[i] < d[k]) k = i;
    if (k === 0) p.x = bx.min.x - r; else if (k === 1) p.x = bx.max.x + r;
    else if (k === 2) p.y = bx.min.y - r; else if (k === 3) p.y = bx.max.y + r;
    else if (k === 4) p.z = bx.min.z - r; else p.z = bx.max.z + r;
    n.contact = true;
  }

  let accelFn = accel;

  function step(h) {
    const g = gravity * h * h;
    let moved = 0;
    for (let i = 0; i < N; i++) {
      const n = nodes[i];
      if (n.pin) { n.prev.copy(n.p); n.p.copy(n.pin); continue; }
      let vx = (n.p.x - n.prev.x) * damping;
      let vy = (n.p.y - n.prev.y) * damping;
      let vz = (n.p.z - n.prev.z) * damping;
      if (n.contact && friction > 0) { vx *= 1 - friction; vz *= 1 - friction; if (vy > 0) vy *= 1 - friction * 0.5; }
      n.contact = false;
      let ax = 0; let ay = 0; let az = 0;
      if (accelFn) {
        acc.set(0, 0, 0);
        vel.set(vx / h, vy / h, vz / h);
        accelFn(i, n, acc, vel);
        ax = acc.x * h * h; ay = acc.y * h * h; az = acc.z * h * h;
      }
      n.prev.copy(n.p);
      n.p.x += vx + ax; n.p.y += vy + g + ay; n.p.z += vz + az;
      moved += Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
    }
    const L = segRest * restScale;
    let stretch = 0;
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < N - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        tmp.subVectors(b.p, a.p);
        const d = tmp.length() || 1e-6;
        const diff = (d - L) / d;
        if (it === iterations - 1) stretch += Math.max(0, d - L);
        const wa = a.pin ? 0 : 1;
        const wb = b.pin ? 0 : 1;
        const w = wa + wb;
        if (!w) continue;
        tmp.multiplyScalar(diff / w);
        if (wa) a.p.add(tmp);
        if (wb) b.p.sub(tmp);
      }
      if (floorY !== null) for (const n of nodes) if (!n.pin && n.p.y < floorY + radius) { n.p.y = floorY + radius; n.contact = true; }
      if (boxes.length) for (const n of nodes) if (!n.pin) for (const bx of boxes) pushOut(n, bx);
    }
    tension = Math.min(1, stretch / Math.max(1e-6, L * 0.6));
    return moved;
  }

  draw();
  // one object literal, so the getters/setters stay live accessors (Object.assign would copy values)
  const api = {
    object: mesh,
    nodes,
    get accel() { return accelFn; },
    set accel(fn) { accelFn = fn || null; },
    get last() { return N - 1; },
    get tension() { return tension; },
    get restLength() { return segRest * restScale * (N - 1); },
    get asleep() { return asleep; },
    pin(i, point) {
      const n = nodes[i];
      if (!n) return;
      if (point) {
        if (!n.pin || n.pin.distanceToSquared(point) > 1e-12) asleep = false;
        n.pin = (n.pin || new THREE.Vector3()).copy(point);
        n.p.copy(point);
      } else { n.pin = null; asleep = false; }
    },
    setRestScale(s) { restScale = s; asleep = false; },
    get colliders() { return boxes; },
    set colliders(list) { boxes = list || []; },
    /** Push every node (e.g. a whip when released): v in units per second. */
    impulse(v, from = 0, to = N - 1) {
      asleep = false;
      for (let i = from; i <= to; i++) { const n = nodes[i]; if (!n.pin) n.prev.addScaledVector(v, -STEP); }
    },
    /** Lay the string on these points (resampled to the node count), at rest. */
    layout(points) {
      const list = points.length === N ? points : resample(THREE, points, N);
      for (let i = 0; i < N; i++) { nodes[i].p.copy(list[i]); nodes[i].prev.copy(list[i]); }
      draw();
    },
    /** Rewrite the tube from the current node positions (after moving nodes by hand). */
    redraw: draw,
    sleep() { asleep = true; },
    wake() { asleep = false; stillSteps = 0; },
    setOpacity(a) {
      const o = Math.max(0, Math.min(1, a));
      const tr = o < 1;
      if (mat.transparent !== tr) { mat.transparent = tr; mat.depthWrite = !tr; mat.needsUpdate = true; }
      mat.opacity = o;
      mesh.visible = o > 0.001;
    },
    update(dt) {
      if (asleep) return false;
      for (let i = 0; i < N; i++) { const p = nodes[i].p; snap[i * 3] = p.x; snap[i * 3 + 1] = p.y; snap[i * 3 + 2] = p.z; }
      fixedStep(clock, Math.min(dt, 0.1), STEP, 4, step);
      draw();
      // the fastest node this frame: below ~3 px/s on a phone for 20 frames, the string is at rest
      let maxd = 0;
      for (let i = 0; i < N; i++) {
        const p = nodes[i].p;
        const dx = p.x - snap[i * 3]; const dy = p.y - snap[i * 3 + 1]; const dz = p.z - snap[i * 3 + 2];
        maxd = Math.max(maxd, dx * dx + dy * dy + dz * dz);
      }
      const speed = Math.sqrt(maxd) / Math.max(1e-3, Math.min(dt, 0.1));
      stillSteps = speed < SLEEP_SPEED ? stillSteps + 1 : 0;
      if (stillSteps > 20) { asleep = true; stillSteps = 0; return false; }
      return true;
    },
    dispose() {
      geo.dispose();
      if (ownsMaterial) { mat.dispose(); if (ownTex) ownTex.dispose(); }
    },
  };
  return api;
}
