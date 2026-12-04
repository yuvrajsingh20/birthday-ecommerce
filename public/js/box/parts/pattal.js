/**
 * The pattal: a small plate of dried sal leaves pinned together with twig stitches, the way a
 * halwai serves the first piece. It waits in the box, the first slice of the cake lands on it, and it
 * is lifted toward the viewer ("the first bite is yours").
 *
 *   const pattal = createPattal(THREE, kit, { radius, seed, scope });
 *   pattal.object           a shallow dish (LatheGeometry, planar-mapped leaf canvas, alpha-cut leaf tips),
 *                           standing on y = 0 at its origin
 *   pattal.seat             Object3D on the dish's floor: what sits on the plate is parented here
 *   pattal.setRest({ position, quaternion })     where it waits (its parent's space)
 *   pattal.setOffer({ position, quaternion })    where it is held up to the viewer
 *   pattal.setPose(p)       0 = resting, 1 = offered (in between: up first, then out toward the viewer)
 *   await pattal.lift({ duration, signal })      to the offered pose (EASE.lift)
 *   await pattal.lower({ duration, signal })     back onto the base (EASE.settle)
 *   pattal.update(dt) -> false (it only moves inside lift/lower)
 *   pattal.dispose()
 *
 * paintPattal(ctx, { size, rand }) is the plain 2D painter (leaves, veins, stitches; alpha = the leaves).
 */
import { makeCanvas, greyFrom } from '../../three/canvas-tex.js';
import { makeRandom } from '../../three/random.js';
import { tween, EASE } from '../../three/motion.js';

const LEAF_DARK = [0x6F, 0x7A, 0x3B];
const LEAF_LIGHT = [0x8C, 0x8F, 0x4A];
const mixRgb = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`;

/** One sal leaf, base at (0,0), tip at (len, 0): ovate, a little asymmetric, a pointed tip. */
function leafPath(ctx, len, wid, skew) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.18, -wid * (0.95 + skew), len * 0.62, -wid * (0.82 + skew), len, 0);
  ctx.bezierCurveTo(len * 0.6, wid * (0.84 - skew), len * 0.2, wid * (0.98 - skew), 0, 0);
  ctx.closePath();
}

function drawLeaf(ctx, { x, y, angle, len, wid, skew, tone, rand, size }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  leafPath(ctx, len, wid, skew);
  ctx.fillStyle = mixRgb(LEAF_DARK, LEAF_LIGHT, tone);
  ctx.fill();
  // dried edges: a darker rim, a lighter sun-bleached patch
  ctx.save();
  ctx.clip();
  ctx.lineWidth = size * 0.012;
  ctx.strokeStyle = 'rgba(52,56,24,0.35)';
  leafPath(ctx, len, wid, skew);
  ctx.stroke();
  ctx.fillStyle = `rgba(214,206,150,${0.08 + rand.next() * 0.08})`;
  ctx.beginPath();
  ctx.ellipse(len * rand.range(0.3, 0.7), rand.range(-wid * 0.3, wid * 0.3), len * 0.18, wid * 0.35, rand.range(0, 3), 0, Math.PI * 2);
  ctx.fill();
  // veins: a pale midrib and paired side veins curving toward the tip
  ctx.strokeStyle = 'rgba(226,222,170,0.55)';
  ctx.lineWidth = size * 0.005;
  ctx.beginPath();
  ctx.moveTo(len * 0.02, 0);
  ctx.quadraticCurveTo(len * 0.5, wid * 0.05 * (skew > 0 ? 1 : -1), len * 0.97, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220,216,160,0.32)';
  ctx.lineWidth = size * 0.0026;
  for (let i = 1; i <= 7; i++) {
    const t = i / 8.4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * t, 0);
      ctx.quadraticCurveTo(len * (t + 0.06), s * wid * 0.42, len * (t + 0.16), s * wid * 0.72 * Math.sin(Math.PI * Math.min(1, t + 0.1)));
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.restore();
}

/** The plate seen from above: a round of overlapping leaves (tips make the rim), a few across the middle, twig stitches. */
export function paintPattal(ctx, { size = 512, rand = makeRandom(31) } = {}) {
  const c = size / 2;
  const R = size * 0.5;
  ctx.clearRect(0, 0, size, size);
  // the plate's body: leaves pressed flat into a round, so there is no gap between them
  ctx.fillStyle = mixRgb(LEAF_DARK, LEAF_LIGHT, 0.35);
  ctx.beginPath();
  ctx.arc(c, c, R * 0.9, 0, Math.PI * 2);
  ctx.fill();
  // two rings of leaves, tips outward: the lower ring a half-step turned, the top ring makes the rim
  for (const [n, from, reach, off, wid] of [[12, 0.3, 0.6, 0.5, 0.28], [12, 0.34, 0.64, 0, 0.3]]) {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2 + rand.range(-0.07, 0.07);
      const base = R * (from + rand.range(-0.03, 0.03));
      drawLeaf(ctx, { x: c + Math.cos(a) * base, y: c + Math.sin(a) * base, angle: a + rand.range(-0.05, 0.05), len: R * (reach + rand.range(-0.02, 0.04)), wid: R * (wid + rand.range(-0.03, 0.02)), skew: rand.range(-0.08, 0.08), tone: rand.next(), rand, size });
    }
  }
  // the middle: three leaves laid across
  for (let i = 0; i < 3; i++) {
    const a = rand.range(0, Math.PI * 2);
    const len = R * rand.range(0.66, 0.78);
    drawLeaf(ctx, { x: c - Math.cos(a) * len * 0.5, y: c - Math.sin(a) * len * 0.5, angle: a, len, wid: R * rand.range(0.24, 0.29), skew: rand.range(-0.06, 0.06), tone: rand.next(), rand, size });
  }
  // twig stitches: short dark pins through the overlaps, in two rings
  for (const [ring, n] of [[0.42, 14], [0.7, 22]]) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand.range(-0.05, 0.05) + ring;
      const x = c + Math.cos(a) * R * ring;
      const y = c + Math.sin(a) * R * ring;
      const t = a + Math.PI / 2 + rand.range(-0.4, 0.4);
      const l = size * rand.range(0.012, 0.02);
      ctx.strokeStyle = 'rgba(70,52,30,0.85)';
      ctx.lineWidth = size * 0.006;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(t) * l, y - Math.sin(t) * l);
      ctx.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l);
      ctx.stroke();
      ctx.fillStyle = 'rgba(40,30,18,0.7)';
      ctx.beginPath();
      ctx.arc(x - Math.cos(t) * l, y - Math.sin(t) * l, size * 0.004, 0, Math.PI * 2);
      ctx.arc(x + Math.cos(t) * l, y + Math.sin(t) * l, size * 0.004, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // nothing outside the plate's round
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  ctx.arc(c, c, R * 0.995, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}

export function createPattal(THREE, kit, { radius = 0.085, seed = 1, rand = null, scope = null } = {}) {
  const r0 = rand || makeRandom(4243 + seed * 31);
  const { canvas, ctx } = makeCanvas(512);
  paintPattal(ctx, { size: 512, rand: r0 });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bump = new THREE.CanvasTexture(greyFrom(canvas, { contrast: 1.6 }));
  bump.anisotropy = 4;

  // a shallow dish: flat floor, the rim curling up (24 profile points, 48 round)
  const pts = [];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const r = (i / N) * radius;
    const k = Math.max(0, (r - radius * 0.52) / (radius * 0.48));
    pts.push(new THREE.Vector2(r, 0.0016 + 0.011 * Math.pow(k, 1.6)));
  }
  const geo = new THREE.LatheGeometry(pts, 48);
  // planar UVs from above, so the painted leaves lie as painted
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 + pos.getX(i) / (2 * radius), 0.5 - pos.getZ(i) / (2 * radius));
  uv.needsUpdate = true;
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 0.8, alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide, envMap: (kit && kit.env) || null, envMapIntensity: 0.1 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = depth;
  const object = new THREE.Group();
  object.name = 'pattal';
  object.add(mesh);
  const seat = new THREE.Object3D();
  seat.position.y = 0.0022;
  object.add(seat);

  const rest = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  const offer = { position: new THREE.Vector3(0, 0.2, 0), quaternion: new THREE.Quaternion() };
  let pose = 0;
  // Lifted out of a box: up first, then out toward the viewer, so the plate clears the walls round it
  // instead of passing through them (and the same path back down).
  const apply = () => {
    const up = 1 - Math.pow(1 - pose, 3);
    const out = pose * pose * pose;
    object.position.set(
      rest.position.x + (offer.position.x - rest.position.x) * out,
      rest.position.y + (offer.position.y - rest.position.y) * up,
      rest.position.z + (offer.position.z - rest.position.z) * out,
    );
    object.quaternion.slerpQuaternions(rest.quaternion, offer.quaternion, pose);
  };
  const anim = (duration, ease, fn, signal) => {
    if (!scope || duration <= 0) { fn(1); return Promise.resolve(); }
    return tween(scope, { duration, ease, onUpdate: fn, signal });
  };

  return {
    object,
    mesh,
    seat,
    radius,
    get pose() { return pose; },
    setScope(s) { scope = s; },
    setRest({ position, quaternion } = {}) {
      if (position) rest.position.copy(position);
      if (quaternion) rest.quaternion.copy(quaternion);
      apply();
    },
    setOffer({ position, quaternion } = {}) {
      if (position) offer.position.copy(position);
      if (quaternion) offer.quaternion.copy(quaternion);
      apply();
    },
    setPose(p) { pose = Math.max(0, Math.min(1, p)); apply(); if (scope) scope.start(); },
    async lift({ duration = 800, signal } = {}) {
      const from = pose;
      await anim(duration, EASE.lift, (e) => { pose = from + (1 - from) * e; apply(); }, signal);
    },
    async lower({ duration = 600, signal } = {}) {
      const from = pose;
      await anim(duration, EASE.inOutCubic, (e) => { pose = from * (1 - e); apply(); }, signal);
    },
    update() { return false; },
    dispose() {
      geo.dispose();
      mat.dispose();
      depth.dispose();
      map.dispose();
      bump.dispose();
      object.removeFromParent();
    },
  };
}
