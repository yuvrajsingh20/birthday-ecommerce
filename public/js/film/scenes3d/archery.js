/**
 * Scene 1 in 3D: "The thread" (scene id: archery, verb: pull-and-release). Spec §4.3.
 *
 * The closed box, 3/4 from the front. The bow's long tail runs over the lid's front edge and ends in a
 * kraft pull-tab. Drag the tab (any direction; p = 1 − exp(−d / 120 px)): the string goes taut, the bow
 * loops shrink toward the knot, the box tips onto its front edge and the lid lifts a sliver. Let go
 * past FIRE_AT: the knot slips (twang), the tail whips past the lens, the string slides off the box into
 * a heap on the table, the box rocks back, the theme starts, and the lid hops off with one flip to land
 * lining-up beside the box. The camera tilts onto the dabu lining, where "Happy Birthday" is printed
 * (DOM, anchored to the lid) — with lid-secret, the sender's slip is pasted under it.
 *
 * Input: drag the tab (.bx-hit.archery__bow, the classic test hook); Enter/Space on the tab, or a tap
 * anywhere else, auto-pulls; untouched for a while, it pulls itself (as the classic bow shoots itself).
 * Reduced motion: the tie cross-fades to untied, the lid lifts 1 cm, then a veil to the lid lying
 * lining-up with the title already on it.
 *
 * Lasting parts (fw.keep): 'lid' (lid extras: gold foil, photo window, secret slip), 'thread' (the
 * string heap and the pull-tab), 'butter-paper' (lid-photo), 'lid-shadow' (low tier only). The lock is
 * nudged out of the walls' landing zone by the string as it slides off (if it lies there).
 * settle(fw, gift) builds the same finished state without animation.
 */
import { h, prefersReducedMotion, isAbort } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import classicStrings from '../../i18n/scenes/archery.js';
import strings from '../../i18n/scenes3d/archery.js';
import addOnStrings from '../../i18n/addons.js';
import { registerScene } from '../../box/film-world.js';
import { createLidExtras } from '../../box/lid.js';
import { createRope, resample } from '../../three/parts/rope.js';
import { makeCanvas, paperCanvas } from '../../three/canvas-tex.js';
import { PALETTE } from '../../box/tex.js';
import { tween, EASE, clamp, lerp, smoothstep, damp } from '../../three/motion.js';
import { randomFor } from '../../three/random.js';
import { haptic } from '../../core/haptics.js';

register(classicStrings);
register(strings);
register(addOnStrings);

/* ------------------------------------------------------------------ tuning (spec §4.3 start values) */
const FIRE_AT = 0.35;
const PULL_PX = 120;            // p = 1 − exp(−d / PULL_PX)
const TAB_TRAVEL_PX = 150;      // the tab lags the finger: at most this far from its rest point
const SLOP = 10;                // px before a press becomes a drag
const TILT = (3.5 * Math.PI) / 180;
const LID_RISE = 0.025;
const LID_CENTRE = 0.12;        // the lid's middle, above its origin (the skirt's bottom edge)
const HOP = 0.25;               // the lid's hop above where it starts
const IDLE_PULL_MS = (() => {   // untouched this long: it pulls itself (nobody gets stuck)
  try {
    // dev harness only: ?idle=0 turns it off, ?idle=ms changes it (slow software rendering in QA)
    if (location.pathname.startsWith('/dev/')) { const v = new URLSearchParams(location.search).get('idle'); if (v !== null) return Number(v) || 0; }
  } catch { /* no location */ }
  return 11000;
})();

/* Where things come to rest on the table. The four walls fall outward in scene 2 (a cross: |x| < 0.5
   strips out to 1.5), so everything left behind lies in the free corners. */
export const LANDING = Object.freeze({
  lid: { x: -1.3, z: 1.1, yaw: 0.1 },        // front-left, lining up (spec: about (−1.35, 0.24, 0.45),
                                             // moved forward so the left walls never land on it)
  heap: { x: 0.88, z: 0.78 },                // the string, front-right
  tab: { x: 1.12, z: 1.02, yaw: -0.5 },
  lock: { x: 0.66, z: 1.12, yaw: 0.55 },
  butter: { x: 0.12, z: 1.84, yaw: 0.42 },   // lid-photo: the butter paper lifts off the falling lid and
                                             // glides down in front of the box, beyond the front walls' reach
});
const HOP_MS = 900;
const BUTTER_AT = 0.36;         // the butter paper lets go of the lid just past the top of its hop
const BUTTER_MS = 1300;         // and takes this long to come down

const SHOT = { center: [0.04, 0.62, 0.3], radius: 0.78, dir: [0.22, 0.55, 0.8] };

/* ------------------------------------------------------------------ small helpers */
const v3 = (T, a) => new T.Vector3(a[0], a[1], a[2]);
const tierOf = (fw) => (fw.scope && fw.scope.tier) || 'mid';
const lowTier = (fw) => !(fw.scope && fw.scope.knobs && fw.scope.knobs.shadows);

function inWallZone(x, z, pad = 0.18) {
  const ax = Math.abs(x);
  const az = Math.abs(z);
  return (ax < 0.5 + pad && az > 0.5 - pad && az < 1.6) || (az < 0.5 + pad && ax > 0.5 - pad && ax < 1.6);
}

/** World AABB of an object's local box (its 8 corners through its world matrix). */
function worldBox(T, obj, min, max, out, tmp) {
  obj.updateWorldMatrix(true, false);
  out.makeEmpty();
  for (let i = 0; i < 8; i++) {
    tmp.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(obj.matrixWorld);
    out.expandByPoint(tmp);
  }
  return out;
}

/**
 * Is this device drawing a slideshow? The median interval of consecutive busy frames (an opening
 * camera move keeps the loop busy), measured once per stage and shared by the scenes. Above 250 ms a
 * long animated sequence shows a handful of stills, so the scene cuts through a veil instead (the
 * reduced-motion path), which also frees the GPU. `slow` uses whatever has been measured so far
 * (at least 3 intervals). `starved(ms)`: the loop has been asked to draw for `ms` (a camera move is
 * running) and still hasn't managed 4 frames, which is a slideshow too.
 */
const paces = new WeakMap();
export function framePace(s, key) {
  let pace = key && paces.get(key);
  if (!pace) {
    const gaps = [];
    pace = {
      gaps,
      known: false,
      get slow() {
        if (gaps.length < 3) return false;   // (one wake-from-sleep gap never decides it)
        const sorted = [...gaps].sort((a, b) => a - b);
        return sorted[Math.floor(sorted.length / 2)] > 250;
      },
      since: 0,   // this scene's first measured frame
      starved(ms) { return !pace.known && gaps.length < 3 && pace.since > 0 && performance.now() - pace.since >= ms; },
    };
    if (key) paces.set(key, pace);
  }
  if (pace.known) return pace;
  // (a later scene carries on measuring where an earlier one left off)
  pace.since = 0;
  let last = 0;
  const off = s.onFrame(() => {
    const now = performance.now();
    if (!pace.since) pace.since = now;
    if (last && now - last < 4000) pace.gaps.push(now - last);
    last = now;
    if (pace.gaps.length >= 8) { pace.known = true; off(); }
    return false;
  });
  return pace;
}

/** The box tipping onto its front-bottom edge by `a` radians (0 = standing). */
function setTilt(box, a) {
  const o = box.object;
  const half = box.size / 2;
  o.rotation.x = a;
  o.position.set(0, half * Math.sin(a), half - half * Math.cos(a));
}

/** The lid's resting pose lying lining-up at its landing spot (world = box space: the box sits at 0). */
function lidLandedPose(T, box) {
  const L = LANDING.lid;
  const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), L.yaw)
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI));
  return { position: new T.Vector3(L.x, box.lidSkirt, L.z), quaternion: q };
}
function placeLidLanded(fw) {
  const pose = lidLandedPose(fw.THREE, fw.box);
  fw.box.lid.position.copy(pose.position);
  fw.box.lid.quaternion.copy(pose.quaternion);
}

/**
 * The lid's hop off the box, from where it is now to its landing pose: a ballistic arc HOP above its
 * start, across to the left, one flip about x as it falls; k 0..1 over HOP_MS -> sets `lid`'s pose.
 */
function lidHop(T, box) {
  const lid = box.lid;
  const cLocal = new T.Vector3(0, LID_CENTRE, 0);
  const C0 = lid.position.clone().add(cLocal.clone().applyQuaternion(lid.quaternion));
  const pose = lidLandedPose(T, box);
  const C1 = pose.position.clone().add(cLocal.clone().applyQuaternion(pose.quaternion));
  const dur = HOP_MS / 1000;
  // a ballistic hop: up HOP above where it starts, landing at C1 after `dur`
  const g = Math.pow((Math.sqrt(2 * HOP) + Math.sqrt(2 * (C0.y + HOP - C1.y))) / dur, 2);
  const v0 = Math.sqrt(2 * g * HOP);
  const qx = new T.Quaternion();
  const qy = new T.Quaternion();
  const X = new T.Vector3(1, 0, 0);
  const Y = new T.Vector3(0, 1, 0);
  const C = new T.Vector3();
  const off = new T.Vector3();
  return (k, out) => {
    const tt = k * dur;
    // up first (the skirt clears the walls), across to the left, then the flip as it falls
    C.x = lerp(C0.x, C1.x, smoothstep(0.15, 0.6, k));
    C.z = lerp(C0.z, C1.z, smoothstep(0.4, 1.0, k));
    C.y = k >= 1 ? C1.y : C0.y + v0 * tt - 0.5 * g * tt * tt;
    qx.setFromAxisAngle(X, k >= 1 ? Math.PI : Math.PI * EASE.inOutCubic(clamp((k - 0.48) / 0.47)));
    qy.setFromAxisAngle(Y, LANDING.lid.yaw * smoothstep(0.4, 1, k));
    out.quaternion.copy(qy).multiply(qx);
    out.position.copy(C).sub(off.copy(cLocal).applyQuaternion(out.quaternion));
    return out;
  };
}

/** The lock lies where it dropped; if a wall will land on it, the sliding string drags it clear. */
function lockTarget(fw) {
  const T = fw.THREE;
  const o = fw.lock.object;
  if (!inWallZone(o.position.x, o.position.z)) return null;
  const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), LANDING.lock.yaw).multiply(o.quaternion);
  return { position: new T.Vector3(LANDING.lock.x, o.position.y, LANDING.lock.z), quaternion: q };
}

/* ------------------------------------------------------------------ lid extras (the paid add-ons) */
async function lidExtras(fw, gift) {
  let lx = fw.parts.lid;
  if (!lx) {
    lx = createLidExtras(fw.THREE, fw.kit, { box: fw.box, label: fw.label, tier: tierOf(fw), seed: 3 });
    fw.box.lid.add(lx.object);
    fw.keep('lid', lx);
  }
  const ext = fw.exterior || {};
  const add = (gift && gift.addOns) || {};
  if (ext['gold-foil-name'] && !lx.foilOn) { try { await lx.foil(true); } catch (err) { console.error('[archery3d] foil', err); } }
  if (ext['lid-photo']) {
    lx.windowOn(true);
    const url = gift && gift.photos && gift.photos[0] && gift.photos[0].url;
    if (url && lx.photoUrl !== url) lx.windowPhoto(url).then(() => fw.wake()).catch((err) => console.warn('[archery3d] lid photo', err));
  }
  const secret = typeof add['lid-secret'] === 'string' ? add['lid-secret'].trim() : '';
  if (secret && lx.secretText !== secret) { try { await lx.secret(secret); } catch (err) { console.error('[archery3d] secret', err); } }
  return lx;
}

/* ------------------------------------------------------------------ the string */

/**
 * A string let fall in a loose coil round (cx, cz): its radius wanders between rMin and rMax and the
 * coil's centre drifts a little, so the loops overlap unevenly like a real dropped string. The nodes
 * are `seg` apart along the curve (the rope's own segment length), so laying the rope on them needs no
 * stretching. Later turns lie a touch higher (on top of the earlier ones).
 */
function heapPath(T, rand, n, seg, { cx, cz, rMin = 0.06, rMax = 0.14, startAngle = 0, y0 = 0, rise = 0.02, r = 0.0065 }) {
  const pts = [];
  const turn = rand.sign();
  const w1 = rand.range(2.2, 3.4);
  const p1 = rand.range(0, Math.PI * 2);
  const w2 = rand.range(5.5, 7.5);
  const p2 = rand.range(0, Math.PI * 2);
  const dw = rand.range(0.8, 1.4);
  const dp = rand.range(0, Math.PI * 2);
  let phi = startAngle;
  for (let i = 0; i < n; i++) {
    const s = i / Math.max(1, n - 1);
    const R = rMin + (rMax - rMin) * (0.5 + 0.35 * Math.sin(w1 * s * Math.PI * 2 + p1) + 0.15 * Math.sin(w2 * s * Math.PI * 2 + p2));
    const dx = 0.035 * Math.cos(dw * s * Math.PI * 2 + dp);
    const dz = 0.035 * Math.sin(dw * s * Math.PI * 2 + dp * 1.3);
    pts.push(new T.Vector3(cx + dx + R * Math.cos(phi), y0 + r + rise * s, cz + dz + R * Math.sin(phi)));
    phi += (turn * seg) / R;
  }
  return pts;
}

/** One of the tie's two loops as an open run (the part under the base dropped), box space. */
function loopRun(T, path, r, nearTo) {
  const curve = new T.CatmullRomCurve3(path.map((p) => p.clone()), true, 'centripetal', 0);
  const pts = curve.getSpacedPoints(480);
  pts.pop();
  const n = pts.length;
  const above = pts.map((p) => p.y > r * 1.5);
  let start = 0;
  for (let i = 0; i < n; i++) if (above[i] && !above[(i - 1 + n) % n]) { start = i; break; }
  const run = [];
  for (let k = 0; k < n; k++) { const i = (start + k) % n; if (!above[i]) break; run.push(pts[i]); }
  if (run[0].distanceToSquared(nearTo) > run[run.length - 1].distanceToSquared(nearTo)) run.reverse();
  return run;
}

/**
 * The kraft pull-tab: a die-cut card 0.16 × 0.1 with clipped corners and a punched hole (its origin),
 * cut edges round the rim and the hole. Like a sweet-shop string tag it carries a printed sindoor double
 * rule (a touch misregistered) and a rag reinforcement ring pasted round the hole, so it reads against
 * the kraft box it hangs on.
 */
function tabCanvas(rand) {
  const W = 256;
  const H = 160;
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.drawImage(paperCanvas({ size: 256, base: PALETTE.kraft, fibres: 160, fibreDark: 0.12, mottle: 0.07, specks: 18, rand }), 0, 0, W, W);
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = PALETTE.sindoor;
  const ox = rand.range(-1, 1);
  const oy = rand.range(-1, 1);
  ctx.lineWidth = 3;
  ctx.strokeRect(11 + ox, 11 + oy, W - 22, H - 22);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(18 + ox, 18 + oy, W - 36, H - 36);
  ctx.globalAlpha = 1;
  // the reinforcement ring round the hole (the hole itself is cut in the card)
  ctx.fillStyle = PALETTE.rag;
  ctx.beginPath();
  ctx.arc(W / 2, H * 0.2, H * 0.17, 0, Math.PI * 2);
  ctx.fill();
  return canvas;
}

function tabMesh(T, kit, rand) {
  const w = 0.16;
  const hgt = 0.1;
  const top = 0.02;          // card above the hole's centre
  const c = 0.022;           // clipped corners at the bottom
  const s = new T.Shape();
  s.moveTo(-w / 2, top); s.lineTo(w / 2, top); s.lineTo(w / 2, top - hgt + c); s.lineTo(w / 2 - c, top - hgt);
  s.lineTo(-w / 2 + c, top - hgt); s.lineTo(-w / 2, top - hgt + c); s.closePath();
  const hole = new T.Path();
  hole.absarc(0, 0, 0.0095, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const depth = 0.004;
  const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 });
  geo.translate(0, 0, -depth / 2);
  // map the printed tag over the card: u across its width, v up its height
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) - (top - hgt)) / hgt);
  uv.needsUpdate = true;
  const tex = new T.CanvasTexture(tabCanvas(rand));
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const face = new T.MeshStandardMaterial({ map: tex, roughness: 0.88, envMap: kit.env, envMapIntensity: 0.15 });
  const mesh = new T.Mesh(geo, [face, kit.cutEdge]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const g = new T.Group();
  g.name = 'pull-tab';
  g.add(mesh);
  return { object: g, mesh, size: { w, h: hgt }, dispose() { geo.dispose(); face.dispose(); tex.dispose(); } };
}

/**
 * The string part ('thread'): the pulled tail (24 nodes, pinned at the knot; its end, with the tab,
 * hangs over the lid's front edge and is pinned to the finger while pulled), and the tie's two loops as
 * verlet ropes once the knot slips; then all of it in a heap on the table.
 * Heap targets are deterministic (randomFor(gift)), so settle() and the live slide end the same.
 */
function createThread(fw, gift) {
  const T = fw.THREE;
  const { box, tie } = fw;
  const r = tie.radius || 0.0065;
  const group = new T.Group();
  group.name = 'thread';
  const rand = randomFor(gift, 'thread-heap');
  const toWorld = (p) => box.object.localToWorld(p.clone());
  const heapC = new T.Vector3(LANDING.heap.x, 0, LANDING.heap.z);

  // the tail: from the knot along the tie's long tail to the tab
  const tailCurve = new T.CatmullRomCurve3(tie.paths.tailLong.map((p) => p.clone()), false, 'centripetal', 0);
  const tailLocal = resample(T, tailCurve.getSpacedPoints(120), 24);
  const tailLen = tailCurve.getLength();
  const tail = createRope(T, {
    points: tailLocal.map(toWorld), radius: r, slack: 1.0, gravity: -9, damping: 0.99, iterations: 12,
    floorY: 0, twistRepeat: Math.max(1, Math.round(tailLen / (r * 9))), friction: 0.5,
  });
  tail.pin(0, tail.nodes[0].p);   // the knot; the tab end hangs free with the tab's weight until pulled
  group.add(tail.object);

  const tab = tabMesh(T, fw.kit, randomFor(gift, 'pull-tab'));
  group.add(tab.object);
  const tabRest = toWorld(tailLocal[tailLocal.length - 1]);

  // the two loops (made now so their heap targets exist; shown when the knot slips)
  const loops = ['loopZ', 'loopX'].map((key, k) => {
    const run = loopRun(T, tie.paths[key], r, box.object.worldToLocal(heapC.clone()));
    let len = 0;
    for (let i = 1; i < run.length; i++) len += run[i].distanceTo(run[i - 1]);
    const n = 56;
    const local = resample(T, run, n);
    const rope = createRope(T, {
      points: local.map(toWorld), radius: r * (key === 'loopZ' ? 1.02 : 1), slack: 1.0, gravity: -9, damping: 0.99,
      iterations: 10, floorY: 0, twistRepeat: Math.max(1, Math.round(len / (r * 9))), friction: 0.06,
    });
    rope.object.visible = false;
    rope.sleep();
    group.add(rope.object);
    const seg = len / (n - 1);
    const off = k === 0 ? { x: -0.03, z: 0.02 } : { x: 0.03, z: -0.02 };
    // the string arrives from the box side of the heap (its lead end first)
    const startAngle = Math.atan2(-heapC.z, -heapC.x) + rand.range(-0.4, 0.4);
    const targets = heapPath(T, rand, n, seg, { cx: heapC.x + off.x, cz: heapC.z + off.z, startAngle, y0: k * r * 1.7, rise: r * 3.2, r });
    return { key, rope, local, targets, len };
  });

  // the tail coils on top of the heap, then runs out to the tab lying on the table
  const tabSpot = new T.Vector3(LANDING.tab.x, r, LANDING.tab.z);
  const tailSeg = tailLen / 23;
  const lead = 7;                                       // nodes in the run out to the tab
  const toTab = Math.atan2(tabSpot.z - heapC.z, tabSpot.x - heapC.x);
  const coil = heapPath(T, rand, 24 - lead, tailSeg, { cx: heapC.x, cz: heapC.z, rMin: 0.06, rMax: 0.1, startAngle: toTab + Math.PI, y0: r * 3.6, rise: r * 1.2, r });
  const from = coil[coil.length - 1];
  const bow = new T.Vector3(-(tabSpot.z - from.z), 0, tabSpot.x - from.x).multiplyScalar(0.25);
  const run = [];
  for (let i = 1; i <= lead; i++) {
    const u = i / lead;
    const q = new T.Vector3().lerpVectors(from, tabSpot, u).addScaledVector(bow, Math.sin(u * Math.PI));
    q.y = lerp(from.y, r, u);
    run.push(q);
  }
  const tailTargets = coil.concat(run);       // node 0 (the knot end) in the heap, the last at the tab
  const tabFinal = (() => {
    const p = tailTargets[23].clone();
    const dir = tailTargets[22].clone().sub(p).setY(0).normalize();     // toward the string
    const z = new T.Vector3(0, 1, 0);
    const x = new T.Vector3().crossVectors(dir, z).normalize();
    const m = new T.Matrix4().makeBasis(x, dir, z);
    const q = new T.Quaternion().setFromRotationMatrix(m);
    p.y = 0.0021;
    return { position: p, quaternion: q };
  })();

  const UP = new T.Vector3(0, 1, 0);
  const tmpY = new T.Vector3();
  const tmpZ = new T.Vector3();
  const tmpX = new T.Vector3();
  const basis = new T.Matrix4();
  /**
   * Hang the tab from the tail's end, its face toward `look` (world point). Its up follows the string
   * a few nodes back (the last segment can bend flat where the string meets the box) and leans to
   * plumb, as a card hanging from a held string does.
   */
  function hangTab(look) {
    const end = tail.nodes[tail.last].p;
    tab.object.position.copy(end);
    tmpY.subVectors(tail.nodes[Math.max(0, tail.last - 4)].p, end);
    if (tmpY.lengthSq() < 1e-10) tmpY.set(0, 1, 0);
    tmpY.normalize().lerp(UP, 0.45).normalize();
    tmpZ.subVectors(look, end);
    tmpZ.addScaledVector(tmpY, -tmpZ.dot(tmpY));
    if (tmpZ.lengthSq() < 1e-10) tmpZ.set(0, 0, 1);
    tmpZ.normalize();
    tmpX.crossVectors(tmpY, tmpZ).normalize();
    tmpZ.crossVectors(tmpX, tmpY);
    basis.makeBasis(tmpX, tmpY, tmpZ);
    tab.object.quaternion.setFromRotationMatrix(basis);
  }

  let settled = false;
  const part = {
    object: group,
    tail,
    tab,
    loops,
    tabRest,
    tailTargets,
    tabFinal,
    get settled() { return settled; },
    hangTab,
    /** Everything in its heap, at rest (settle, reduced motion, the end of the live slide). */
    settle() {
      settled = true;
      tail.accel = null;
      for (let i = 0; i <= tail.last; i++) tail.pin(i, null);
      tail.layout(tailTargets);
      tail.sleep();
      tail.object.visible = true;
      for (const L of loops) { L.rope.accel = null; L.rope.layout(L.targets); L.rope.sleep(); L.rope.object.visible = true; L.rope.setOpacity(1); }
      tail.setOpacity(1);
      tab.object.position.copy(tabFinal.position);
      tab.object.quaternion.copy(tabFinal.quaternion);
      tab.object.visible = true;
    },
    update(dt) {
      let moving = tail.update(dt);
      for (const L of loops) if (L.rope.object.visible) moving = L.rope.update(dt) || moving;
      return moving;
    },
    dispose() {
      tail.dispose();
      for (const L of loops) L.rope.dispose();
      tab.dispose();
    },
  };
  return part;
}

/* ------------------------------------------------------------------ a soft shadow under the lid (low tier) */
function createLidShadow(fw) {
  const T = fw.THREE;
  const S = 128;
  const { canvas, ctx } = makeCanvas(S);
  const g = ctx.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,0.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new T.CanvasTexture(canvas);
  const geo = new T.PlaneGeometry(1.5, 1.5);
  geo.rotateX(-Math.PI / 2);
  const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.y = 0.0025;
  mesh.renderOrder = 1;
  const lid = fw.box.lid;
  const p = new T.Vector3();
  const up = new T.Vector3();
  const q = new T.Quaternion();
  let last = -1;
  return {
    object: mesh,
    update() {
      lid.getWorldPosition(p);
      lid.getWorldQuaternion(q);
      // the lid lying upside down on the table (rim up at y = lidSkirt) casts it; it fades as the lid lifts
      const lying = up.set(0, 1, 0).applyQuaternion(q).y < -0.5;
      const h = Math.max(0, p.y - fw.box.lidSkirt);
      const o = lying ? clamp(1 - h * 3) * 0.9 : 0;
      mesh.position.x = p.x;
      mesh.position.z = p.z;
      if (Math.abs(o - last) < 0.01) return false;
      last = o;
      mat.opacity = o;
      mesh.visible = o > 0.01;
      return false;
    },
    dispose() { tex.dispose(); geo.dispose(); mat.dispose(); },
  };
}

/* ------------------------------------------------------------------ the butter paper on the table */
function butterPart(T, mesh, { animate = null } = {}) {
  return {
    object: mesh,
    update: animate || (() => false),
    dispose() { if (mesh.userData.dispose) mesh.userData.dispose(); },
  };
}
function butterRestPose(T) {
  const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), LANDING.butter.yaw);
  return { position: new T.Vector3(LANDING.butter.x, 0.0018, LANDING.butter.z), quaternion: q };
}
/**
 * The butter paper's way down, k 0..1 -> its pose (written into `out`). It lets go of the lid as the lid
 * starts to fall (so it leaves above the open box), is carried up a touch by the air and glides out
 * over the front wall before it drops below the walls' tops, then falls like a leaf: it sways side to
 * side, banking into each swing, and settles flat at `rest`. (Checked against the closed box and the
 * lid's own flight, sampled every 5 ms: it never comes within 0.2 of the box and only touches the lid
 * where it leaves it.)
 */
function butterFlight(T, start, rest, rand) {
  const swayA = rand.range(0.07, 0.095);
  const swayF = rand.range(1.7, 2.1);
  const bank = rand.sign() * rand.range(0.42, 0.55);
  const p0 = start.position.clone();
  const q0 = start.quaternion.clone();
  const p1 = rest.position.clone();
  const q1 = rest.quaternion.clone();
  const qT = new T.Quaternion();
  const eul = new T.Euler();
  const inOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  return (k, out) => {
    k = clamp(k);
    const glide = 1 - Math.pow(1 - k, 1.7);                      // out over the wall first, then down
    const decay = Math.pow(1 - k, 0.8) * smoothstep(0, 0.16, k);  // the swings die out as it lands
    const w = Math.PI * 2 * swayF * k;
    out.position.set(
      lerp(p0.x, p1.x, inOutSine(k)) + swayA * Math.sin(w) * decay,
      lerp(p0.y, p1.y, inOutSine(k)) + 0.045 * Math.sin(Math.PI * clamp(k / 0.36)),
      lerp(p0.z, p1.z, glide),
    );
    qT.setFromEuler(eul.set(0.18 * decay, 0, -bank * Math.cos(w) * decay));
    out.quaternion.copy(q0).slerp(q1, smoothstep(0.08, 1, k)).premultiply(qT);
    return out;
  };
}

/* ------------------------------------------------------------------ the finished state */
/**
 * Scene 1 finished, without animation: lock on the table (out of the walls' way), tie gone, the string
 * in its heap, the lid lying lining-up at its landing spot, the butter paper on the table (lid-photo),
 * the secret pasted inside the lid (lid-secret). Exported so scene 2 can take the lid off itself when
 * scene 1 was not part of this film (dev harness `only=1`).
 */
export async function settleArchery(fw, gift) {
  if (fw.state === 'closed') fw.unlockNow();
  const T = fw.THREE;
  const lx = await lidExtras(fw, gift);
  setTilt(fw.box, 0);
  fw.tie.setVisible(false);
  fw.tie.object.position.y = 0;
  let thread = fw.parts.thread;
  if (!thread || !thread.settle) {
    if (thread && thread.dispose) { thread.object.removeFromParent(); thread.dispose(); }
    thread = createThread(fw, gift);
    fw.keep('thread', thread);
  }
  thread.settle();
  const lk = lockTarget(fw);
  if (lk) { fw.lock.object.position.copy(lk.position); fw.lock.object.quaternion.copy(lk.quaternion); }
  placeLidLanded(fw);
  if (fw.exterior['lid-photo'] && lx.butter) {
    const paper = lx.detachButter();
    const pose = butterRestPose(T);
    paper.position.copy(pose.position);
    paper.quaternion.copy(pose.quaternion);
    fw.keep('butter-paper', butterPart(T, paper));
  }
  if (lowTier(fw) && !fw.parts['lid-shadow']) fw.keep('lid-shadow', createLidShadow(fw));
  if (fw.state === 'closed' || fw.state === 'unlocked') fw.state = 'lidoff';
  fw.shadowDirty();
  fw.renderOnce();
}

registerScene('archery', { settle: settleArchery, plays: () => true });
/** The choreography's pure pieces, posable without playing the scene (tests, the dev harness). */
export const internals = { lidHop, butterFlight, butterRestPose, lidLandedPose, HOP_MS, BUTTER_AT, BUTTER_MS };

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'archery',
  backdrop: 'none',
  chrome: 'dark',

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();

    /* ---------------- DOM first: the hit area exists from the first frame (the classic test hook) */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow' });
    const hint = h('p', { class: 'bx-caption__title' });
    const caption = h('div', { class: 'bx-caption ar3-caption', attrs: { 'aria-live': 'polite' } }, eyebrow, hint);
    caption.style.opacity = '0';
    const tabBtn = h('button', { class: 'bx-hit archery__bow ar3-tab', type: 'button' });
    const title = h('h2', { class: 'ar3-title' });
    const art = h('p', { class: 'ar3-sr' });
    stage.append(art, caption, tabBtn);
    let hintKey = 'archery3d.hint';
    const renderText = () => {
      eyebrow.textContent = ctx.t('archery.eyebrow');
      hint.textContent = ctx.t(hintKey);
      tabBtn.setAttribute('aria-label', ctx.t('archery3d.tabAria'));
      title.textContent = ctx.t('archery3d.title');
      art.textContent = ctx.t('archery3d.art');
    };
    renderText();
    ctx.onLang(renderText);

    /* ---------------- input (works before the world is ready: the pull needs no GPU) */
    let scope = null;                                   // the scene's 3D scope, once it exists
    const noScope = { onFrame: () => () => {}, start: () => {} }; // tweens before it: timers only
    // the loop sleeps once the camera settles: a finger on the string wakes it (frames follow the pull)
    const wakeLoop = () => { if (scope) scope.start(); };
    let state = 'idle';            // idle | pulling | auto | released
    let p = 0;                     // the pull from the finger, 0..1
    let pv = 0;                    // the pull as shown (follows p; springs back to 0 when let go)
    let dir = { x: 0.55, y: 0.83 }; // the finger's direction from where it pressed (screen)
    let drag = null;
    let lastDecile = 0;
    let lastTick = 0;
    let resolveFire;
    const fired = new Promise((res) => { resolveFire = res; });
    const fire = () => {
      if (state === 'released') return;
      state = 'released';
      drag = null;
      tabBtn.classList.remove('is-pulling');
      resolveFire();
    };

    // a creak and a haptic tick every 10 % of the pull
    const ticks = (value) => {
      const d = Math.floor(value * 10);
      const now = performance.now();
      if (d > lastDecile && now - lastTick > 55) {
        lastTick = now;
        ctx.audio.sfx('creak', { duration: 0.25, tension: value });
        haptic('tick');
      }
      lastDecile = d;
    };

    let hintToken = 0;
    const swapHint = (key) => {
      if (hintKey === key) return;
      const token = ++hintToken;
      hint.style.transition = 'opacity 140ms ease-in';
      hint.style.opacity = '0';
      ctx.sleep(150).then(() => {
        if (token !== hintToken || state === 'released') return;
        hintKey = key;
        hint.textContent = ctx.t(key);
        hint.style.transition = 'opacity 240ms ease-out';
        hint.style.opacity = '1';
      }).catch(() => {});
    };
    let hintReset = null;
    const showFurther = () => {
      swapHint('archery.further');
      if (hintReset) clearTimeout(hintReset);
      hintReset = setTimeout(() => { hintReset = null; if (state === 'idle') swapHint('archery3d.hint'); }, 2600);
    };
    ctx.cleanup(() => { if (hintReset) clearTimeout(hintReset); });

    let ring = null;
    const dropRing = () => { if (ring) { ring(); ring = null; } };
    const showRing = () => {
      if (ring || state !== 'idle') return;
      ring = ctx.gestureHint(tabBtn, 'drag');
      // the shared ring drags down-left; turn it so it pulls toward the viewer (down the screen)
      const el = stage.lastElementChild;
      if (el && el.classList.contains('film-gesture')) el.style.rotate = '-49deg';
    };

    const warmAudio = () => {
      try {
        ctx.audio.unlock();
        const pr = ctx.audio.preload('theme');
        if (pr && pr.catch) pr.catch(() => {});
      } catch { /* sound is a bonus */ }
    };

    let idleTimer = null;
    const armIdle = (ms = IDLE_PULL_MS) => {
      if (idleTimer) clearTimeout(idleTimer);
      if (!ms) return;
      idleTimer = setTimeout(() => { idleTimer = null; if (state === 'idle') autoPull(); }, ms);
    };
    ctx.cleanup(() => { if (idleTimer) clearTimeout(idleTimer); });

    /** Keyboard, a tap, or nobody touching it: the string pulls to 0.7 over 700 ms and lets go. */
    function autoPull() {
      if (state !== 'idle') return;
      state = 'auto';
      warmAudio();
      dropRing();
      if (reduced) { p = 0.7; pv = 0.7; fire(); return; }
      const p0 = pv;
      tween(scope || noScope, {
        duration: 700, ease: EASE.inOutCubic, signal,
        onUpdate: (e) => { p = p0 + (0.7 - p0) * e; ticks(p); },
      }).then(() => ctx.sleep(120)).then(fire).catch(() => {});
    }

    ctx.listen(tabBtn, 'pointerdown', (e) => {
      if (state !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      warmAudio();
      try { tabBtn.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
      wakeLoop();
    });
    ctx.listen(tabBtn, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || (state !== 'idle' && state !== 'pulling')) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      const d = Math.hypot(dx, dy);
      if (!drag.moved) {
        if (d < SLOP) return;
        drag.moved = true;
        state = 'pulling';
        tabBtn.classList.add('is-pulling');
        dropRing();
        if (hintKey !== 'archery3d.hint') swapHint('archery3d.hint');
      }
      dir = { x: dx / (d || 1), y: dy / (d || 1) };
      p = 1 - Math.exp(-d / PULL_PX);
      ticks(p);
      wakeLoop();
    });
    const endDrag = (e, cancelled) => {
      if (!drag || e.pointerId !== drag.id) return;
      const wasDrag = drag.moved;
      drag = null;
      if (!wasDrag) { if (!cancelled && state === 'idle') autoPull(); return; }   // a tap on the tab
      if (state !== 'pulling') return;
      tabBtn.classList.remove('is-pulling');
      if (!cancelled && p >= FIRE_AT) { fire(); return; }
      // short of FIRE_AT: the string springs back, the creak relaxes
      state = 'idle';
      wakeLoop();
      ctx.audio.sfx('creak', { duration: 0.3, tension: Math.max(0.1, p * 0.5) });
      p = 0;
      lastDecile = 0;
      if (!cancelled) showFurther();
      armIdle();
    };
    ctx.listen(tabBtn, 'pointerup', (e) => endDrag(e, false));
    ctx.listen(tabBtn, 'pointercancel', (e) => endDrag(e, true));
    ctx.listen(tabBtn, 'lostpointercapture', (e) => endDrag(e, true));
    ctx.listen(tabBtn, 'contextmenu', (e) => e.preventDefault());
    // keyboard and assistive tech arrive as clicks without a pointer (detail 0)
    ctx.listen(tabBtn, 'click', (e) => { if (e.detail === 0) autoPull(); });
    // a tap anywhere else on the stage
    ctx.listen(stage, 'click', (e) => { if (state === 'idle' && !tabBtn.contains(e.target)) autoPull(); });
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
      if (state !== 'idle') return;
      const active = document.activeElement;
      if (active === tabBtn) return;                                                 // its click handles it
      if (active && active !== document.body && !stage.contains(active)) return;     // e.g. the mute button
      e.preventDefault();
      autoPull();
    });
    armIdle();

    // the caption and the hint at 1.2 s, whether or not the world is ready yet
    const showCaption = () => {
      if (state === 'released' || state === 'auto') return;
      caption.style.transition = 'opacity 320ms cubic-bezier(0.2, 0.7, 0.2, 1)';
      caption.style.opacity = '1';
    };
    const intro = ctx.sleep(1200).then(showCaption).catch(() => {});

    /* ---------------- the world */
    const fw = await ctx.world();
    const s = await ctx.three();
    scope = s;
    const pace = framePace(s, fw.stage);
    await fw.catchUp('archery');
    const T = fw.THREE;
    const { box, tie, camera } = fw;
    const gift = ctx.gift;
    if (fw.state === 'closed') fw.unlockNow();
    const lx = await lidExtras(fw, gift);
    const photoOn = !!fw.exterior['lid-photo'];
    if (signal.aborted) return;

    // a world where the lid already came off (a restart without a fresh world): the finished state
    const fresh = !fw.isDone('archery') && (fw.state === 'unlocked' || fw.state === 'closed');

    fw.world.setTime('lock', { duration: 1200 });
    fw.world.setWindow(1);
    const frameSafe = (size) => {
      const r = caption.getBoundingClientRect();
      const host = s.canvas.getBoundingClientRect();
      if (size.w >= 900) return { top: 64, right: 24, bottom: 24, left: Math.min(size.w * 0.42, Math.max(0, r.right - host.left) + 24) };
      return { top: Math.max(72, r.bottom - host.top + 10), right: 8, bottom: 20, left: 8 };
    };
    const framed = fresh ? fw.frame({ center: v3(T, SHOT.center), radius: SHOT.radius, dir: v3(T, SHOT.dir), safe: frameSafe }, { duration: 1400 }) : Promise.resolve();

    let thread = fw.parts.thread;
    if (fresh) {
      if (thread && thread.dispose) { thread.object.removeFromParent(); thread.dispose(); }
      setTilt(box, 0);
      box.lid.position.copy(box.lidRest.position);
      box.lid.quaternion.copy(box.lidRest.quaternion);
      tie.object.position.y = 0;
      tie.setVisible(true);
      thread = createThread(fw, gift);
      fw.keep('thread', thread);
      if (tie.meshes.tailLong) tie.meshes.tailLong.visible = false;   // the verlet tail takes its place
    }
    const camPos = new T.Vector3();
    let slipEl = null;        // the secret slip (DOM), made by showTitle()
    const SLIP_PAD = 7;       // px the DOM slip covers beyond the painted one, all round (laySlip)
    const slipPts = [0, 1, 2, 3].map(() => new T.Vector3());
    const slipScr = [{}, {}, {}, {}];
    let slipKey = '';
    let titleShown = false;
    let stopped = false;      // the viewer tapped on: the rest of the choreography stands down
    let finished = false;     // the choreography reached its end by itself
    let sliding = false;      // the loose string is sliding into its heap (colliders follow the box)
    const STOPPED = { stopped: true };

    // colliders (world): the box body and the lid
    const bodyMin = new T.Vector3(-box.size / 2, 0, -box.size / 2);
    const bodyMax = new T.Vector3(box.size / 2, box.height + box.board, box.size / 2);
    const lidMin = new T.Vector3(-box.lidSize / 2, 0, -box.lidSize / 2);
    const lidMax = new T.Vector3(box.lidSize / 2, box.lidSkirt, box.lidSize / 2);
    const bodyBox = new T.Box3();
    const lidBox = new T.Box3();
    const tmpV = new T.Vector3();
    const colliders = (withLid = true) => {
      worldBox(T, box.object, bodyMin, bodyMax, bodyBox, tmpV);
      if (!withLid) return [bodyBox];
      worldBox(T, box.lid, lidMin, lidMax, lidBox, tmpV);
      return [bodyBox, lidBox];
    };

    if (!fresh) {
      if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
      state = 'released';
      tabBtn.remove();
      stage.append(title);
      await settleArchery(fw, gift);
      await lidShot(true);
      showTitle(false);
      await ctx.tapAnywhere({ delay: 900 });
      fw.markDone('archery');
      return;
    }

    const tail = thread.tail;
    const tabObj = thread.tab.object;
    if (location.pathname.startsWith('/dev/')) window.__archery3d = { fw, thread, lx };   // dev harness inspection
    tail.colliders = colliders();
    camera.getWorldPosition(camPos);
    // let the tail hang over the lid's edge naturally before anyone touches it
    for (let i = 0; i < 90; i++) tail.update(1 / 30);
    thread.tabRest.copy(tail.nodes[tail.last].p);
    thread.hangTab(camPos);
    tail.sleep();

    // the hit area follows the tab
    const tabAnchor = new T.Object3D();
    tabAnchor.position.set(0, -0.03, 0);
    tabObj.add(tabAnchor);
    s.track(tabAnchor);
    tabBtn.style.transform = '';
    s.anchor(tabBtn, tabAnchor, { size: 0.16, minPx: 56 });

    // the bow loops draw toward the knot (box space)
    const knotLocal = tie.knot.clone();
    const shrink = (k) => {
      for (const key of ['bowA', 'bowB']) {
        const m = tie.meshes[key];
        if (!m) continue;
        m.scale.setScalar(k);
        m.position.copy(knotLocal).multiplyScalar(1 - k);
      }
    };

    /* ---------------- the pull, every frame */
    const ray = new T.Raycaster();
    const ndc = new T.Vector2();
    const plane = new T.Plane(new T.Vector3(0, 0, 1), 0);
    const restScreen = { x: 0, y: 0 };
    const target = new T.Vector3();
    const knotW = new T.Vector3();
    const tabRestW = thread.tabRest;
    let tiltNow = 0;
    function screenToPlane(x, y, z, out) {
      const rect = s.canvas.getBoundingClientRect();
      ndc.set((x / Math.max(1, rect.width)) * 2 - 1, -(y / Math.max(1, rect.height)) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      plane.constant = -z;
      return ray.ray.intersectPlane(plane, out) || out.copy(tabRestW);
    }
    function applyPull(value) {
      // the box tips onto its front edge, the lid lifts a sliver, the bow draws in
      tiltNow = reduced ? 0 : TILT * value;
      setTilt(box, tiltNow);
      const rise = reduced ? 0 : LID_RISE * value;
      box.lid.position.y = box.lidRest.position.y + rise;
      tie.object.position.y = rise;
      shrink(1 - 0.45 * value);
      tail.setRestScale(1 + 0.35 * value);   // string feeds out of the bow as its loops draw in
      if (photoOn) lx.butterPaper(value);
      lx.glint(reduced ? 0 : value);          // the gold foil catches the light as the box tips
      knotW.copy(knotLocal);
      knotW.y += rise;
      box.object.localToWorld(knotW);
      tail.pin(0, knotW);
      // the tab lags the finger (the string resists), on a plane just in front of the box
      const rs = s.toScreen(tabRestW, restScreen);
      const travel = TAB_TRAVEL_PX * value;
      const zPlane = lerp(tabRestW.z, box.size / 2 + 0.1, clamp(value * 4));
      if (value > 0.001) {
        screenToPlane(rs.x + dir.x * travel, rs.y + dir.y * travel, zPlane, target);
        tail.pin(tail.last, target);
      } else tail.pin(tail.last, null);   // back at rest: the tab dangles again
      tail.colliders = colliders();
      fw.shadowDirty();
    }
    let pulling = true;
    s.onFrame((dt) => {
      if (!pulling) return false;
      const goal = state === 'idle' ? 0 : p;
      const before = pv;
      pv = damp(pv, goal, state === 'idle' ? 9 : 22, dt);
      if (Math.abs(pv - goal) < 0.002) pv = goal;
      const moved = Math.abs(pv - before) > 1e-5;
      if (moved || state === 'pulling') applyPull(pv);
      camera.getWorldPosition(camPos);
      thread.hangTab(camPos);
      return moved || !tail.asleep;
    });

    /* ---------------- intro: once the caption is up and the hit area sits on the tab, the drag ring */
    await Promise.race([Promise.all([intro, framed]), fired]);
    if (state === 'idle') {
      showRing();
      ctx.sleep(4400).then(dropRing).catch(() => {});
    }

    /* ---------------- the release */
    await fired;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    dropRing();
    caption.style.transition = 'opacity 200ms ease-in';
    caption.style.opacity = '0';
    const releasedAt = Math.max(pv, p * 0.5);
    pulling = false;
    tabBtn.remove();   // nothing left to pull (its anchor would ride the whipping tab)
    stage.append(title);

    if (reduced || pace.slow) {
      await playReduced();
      await ctx.tapAnywhere({ delay: 900 });
    } else {
      // the tap ends the scene at once; whatever of the choreography is left is put in place and the
      // rest of it stands down (progression never waits on frames)
      const tapP = ctx.tapAnywhere({ delay: 2600 });
      const run = playFull(releasedAt).catch(async (err) => {
        if (isAbort(err)) throw err;
        if (err === STOPPED) return;
        console.error('[archery3d] release', err);
        await settleArchery(fw, gift);
        await lidShot(true);
        if (!titleShown) showTitle(false);
      });
      await Promise.race([tapP, run.then(() => tapP)]);
      if (!finished) {
        stopped = true;
        finishNow();
      }
    }
    fw.markDone('archery');

    /* ================================================================ helpers that need the scope */

    function lidShotSpec() {
      const c = new T.Vector3();
      lx.anchors.lining.getWorldPosition(c);
      // lean a little toward the box, so a corner of it stays in the frame
      c.x += 0.12;
      c.z -= 0.05;
      return {
        center: c,
        radius: 0.66,
        dir: new T.Vector3(0.18, 0.92, 0.42),
        safe: (size) => (size.w >= 900
          ? { top: 70, right: size.w * 0.22, bottom: 96, left: size.w * 0.12 }
          : { top: 70, right: 10, bottom: 104, left: 10 }),
      };
    }
    function lidShot(cut = false) {
      return fw.frame(lidShotSpec(), { duration: 1200, cut });
    }

    /**
     * The DOM slip lies exactly over the slip pasted inside the lid: turned to the angle its line of
     * text has on screen and covering its projected outline (a few px over), so the reader sees one
     * slip with crisp type; when the scene ends and the DOM fades, the painted slip under it carries on
     * in the same place. (The anchor owns `transform` for centring only; this sets it whole.)
     */
    function laySlip() {
      const mesh = lx.slipMesh;
      if (!slipEl || !mesh) return false;
      camera.updateMatrixWorld();
      mesh.updateWorldMatrix(true, false);
      for (let i = 0; i < 4; i++) s.toScreen(slipPts[i].copy(lx.slipCorners[i]).applyMatrix4(mesh.matrixWorld), slipScr[i]);
      const [c0, c1, c2, c3] = slipScr;
      let ux = (c1.x + c2.x - c0.x - c3.x) / 2;
      let uy = (c1.y + c2.y - c0.y - c3.y) / 2;
      const len = Math.hypot(ux, uy) || 1;
      ux /= len; uy /= len;
      if (ux < 0) { ux = -ux; uy = -uy; }        // never upside down
      const mx = (c0.x + c1.x + c2.x + c3.x) / 4;
      const my = (c0.y + c1.y + c2.y + c3.y) / 4;
      let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity;
      for (const p of slipScr) {
        const dx = p.x - mx;
        const dy = p.y - my;
        const a = dx * ux + dy * uy;               // along the line of text
        const b = dy * ux - dx * uy;               // across it (down the screen)
        a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
      }
      const am = (a0 + a1) / 2;
      const bm = (b0 + b1) / 2;
      const x = Math.round((mx + ux * am - uy * bm) * 2) / 2;
      const y = Math.round((my + uy * am + ux * bm) * 2) / 2;
      const w = Math.round(a1 - a0 + SLIP_PAD * 2);
      const hgt = Math.round(b1 - b0 + SLIP_PAD * 2);
      const ang = Math.atan2(uy, ux).toFixed(4);
      const key = `${x}|${y}|${w}|${hgt}|${ang}`;
      if (key === slipKey) return false;
      slipKey = key;
      slipEl.style.width = `${w}px`;
      slipEl.style.minHeight = `${hgt}px`;
      slipEl.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${ang}rad)`;
      return false;
    }

    function showTitle(animate = true) {
      // "Happy Birthday" printed on the lining; with lid-secret, the slip under it
      const secret = lx.secretText;
      const anchorPt = new T.Object3D();
      anchorPt.position.copy(lx.anchors.lining.position);
      anchorPt.position.z += secret ? 0.17 : 0;   // the lid lies flipped: +z (lid space) is toward the back
      lx.object.add(anchorPt);
      s.track(anchorPt);
      s.anchor(title, anchorPt);
      if (secret) {
        slipEl = h('div', { class: 'bx-slip ar3-slip', attrs: { role: 'note' } },
          h('span', { class: 'bx-slip__label' }),
          h('p', { class: 'bx-slip__text' }));
        const renderSlip = () => {
          slipEl.setAttribute('aria-label', ctx.t('addon.lid-secret.aria'));
          const from = (ctx.names && ctx.names.fromFirst) || '';
          slipEl.firstChild.textContent = from ? ctx.t('box.from', { name: from }) : '';
          slipEl.lastChild.textContent = secret;
        };
        renderSlip();
        ctx.onLang(renderSlip);
        stage.append(slipEl);
        laySlip();
        s.onFrame(laySlip);
      }
      // sized from the lid's projected lining, following the camera as it settles. With a secret the
      // title keeps to one line in the back half of the lining, so the slip has the front half.
      let lastW = 0;
      let em = 0;   // the title's width at 100 px (one line), per language
      const measure = () => {
        const c = makeCanvas(4, 4).ctx;
        c.font = `800 100px ${getComputedStyle(title).fontFamily || 'serif'}`;
        em = c.measureText(title.textContent).width || 1;
      };
      const fit = () => {
        const lining = lx.liningSize * s.pixelsPerUnit(lx.anchors.lining);
        const w = Math.round(lining * 0.86);
        if (Math.abs(w - lastW) < 1) return false;
        lastW = w;
        title.style.width = `${w}px`;
        let size = clamp(lining * 0.15, 26, 84);
        if (secret) {
          if (!em) measure();
          size = Math.min(size, (w * 100) / em);
          title.style.whiteSpace = 'nowrap';
        }
        title.style.fontSize = `${Math.round(Math.max(18, size))}px`;
        return false;
      };
      fit();
      s.onFrame(fit);
      s.onResize(() => { lastW = 0; fit(); });
      ctx.onLang(() => { em = 0; lastW = 0; fit(); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { em = 0; lastW = 0; fit(); }).catch(() => {});
      titleShown = true;
      if (animate) title.classList.add('is-in');
      else { title.style.opacity = '1'; if (slipEl) slipEl.style.opacity = '1'; }
    }
    function showSlip() { if (slipEl) slipEl.classList.add('is-in'); }

    function startMusic() {
      try {
        const pr = ctx.audio.playMusic('theme');
        if (pr && pr.catch) pr.catch(() => {});
      } catch { /* ignore */ }
    }

    /** The knot slips: the bow draws into the knot, and verlet ropes take over the tie's two loops. */
    function slipKnot(k0) {
      const T0 = performance.now();
      s.onFrame(() => {
        const k = clamp((performance.now() - T0) / 120);
        shrink(k0 * (1 - k) + 0.001);
        tie.knotMesh.scale.set(1.15 * (1 - 0.5 * k), 0.7 * (1 - 0.5 * k), 1 - 0.5 * k);
        if (k >= 1) { tie.setVisible(false); shrink(1); tie.knotMesh.scale.set(1.15, 0.7, 1); tie.object.position.y = 0; return false; }
        return true;
      });
      for (const key of ['loopX', 'loopZ', 'tailShort']) if (tie.meshes[key]) tie.meshes[key].visible = false;
      for (const L of thread.loops) {
        L.rope.layout(L.local.map((pt) => { const q = pt.clone(); q.y += tie.object.position.y; return box.object.localToWorld(q); }));
        L.rope.object.visible = true;
        L.rope.wake();
      }
    }

    /**
     * The whip yanks the loose string up off the box toward the front-right corner, then it drops into
     * its heap: each node is drawn first to a point above the corner, then to its place in the heap, the
     * pull travelling along the string from its lead end. (Tuned at 60 fps offline: the string clears the
     * lid in ~0.4 s and lies in the heap by ~1.5 s, never passing through the box.)
     */
    function attract(rope, targets, startAt, { reach = 400, k = 90, delay = 0, lift = 340 } = {}) {
      const n = targets.length;
      const up = new T.Vector3(LANDING.heap.x - 0.22, 1.28, LANDING.heap.z - 0.12);
      const via = lift > 0 ? targets.map((tg) => up.clone().add(new T.Vector3((tg.x - LANDING.heap.x) * 0.8, 0, (tg.z - LANDING.heap.z) * 0.8))) : null;
      const tgt = new T.Vector3();
      rope.accel = (i, node, out, vel) => {
        const t = performance.now() - startAt - delay - (i / (n - 1)) * reach;
        const w = clamp(t / 200);
        if (w <= 0) return;
        if (via) tgt.lerpVectors(via[i], targets[i], smoothstep(lift, lift + 420, t)); else tgt.copy(targets[i]);
        const kk = k * w;
        const c = 2 * Math.sqrt(kk) * 0.9;
        out.set((tgt.x - node.p.x) * kk - vel.x * c, (tgt.y - node.p.y) * kk - vel.y * c, (tgt.z - node.p.z) * kk - vel.z * c);
      };
      rope.wake();
    }

    /** The finished state, now: the string in its heap, the lid on the table, the title up. */
    function finishNow() {
      sliding = false;
      thread.settle();
      setTilt(box, 0);
      lx.glint(0);
      const pose = lidLandedPose(T, box);
      if (box.lid.position.distanceTo(pose.position) > 1e-3) placeLidLanded(fw);
      placeButter();
      fw.state = 'lidoff';
      if (!titleShown) showTitle(false);
      fw.shadowDirty();
    }

    async function playFull(pRel) {
      const r0 = performance.now();
      const at = async (ms) => {
        await ctx.sleep(Math.max(0, r0 + ms - performance.now()));
        if (stopped) throw STOPPED;
      };
      const check = () => { if (stopped) throw STOPPED; };
      // 1. the knot slips
      ctx.audio.sfx('twang');
      haptic('open');
      setTimeout(() => { if (!signal.aborted) startMusic(); }, 200);   // 4. the theme at +200 ms
      slipKnot(1 - 0.45 * pRel);

      // 2. the tail whips past the lens and falls to the heap; the loops slide off the lid
      tail.pin(0, null);
      const whipFrom = tail.nodes[tail.last].p.clone();
      camera.getWorldPosition(camPos);
      const fwd = new T.Vector3();
      camera.getWorldDirection(fwd);
      const right = new T.Vector3().crossVectors(fwd, camera.up).normalize();
      const mid = camPos.clone().addScaledVector(fwd, 0.55).addScaledVector(right, 0.24);
      const end = thread.tabFinal.position.clone();
      const ctrl = mid.clone().multiplyScalar(2).addScaledVector(whipFrom, -0.5).addScaledVector(end, -0.5);
      const spinAxis = new T.Vector3(0.3, 1, 0.2).normalize();
      const qStart = tabObj.quaternion.clone();
      const qSpin = new T.Quaternion();
      const bez = new T.Vector3();
      let whooshed = false;
      const whip = tween(s, {
        duration: 720, ease: EASE.linear, signal,
        onUpdate: (raw) => {
          if (stopped) return;   // tapped on: the string already lies in its heap
          // out fast (the snap), then it falls
          const u = raw < 0.42 ? EASE.outQuad(raw / 0.42) * 0.5 : 0.5 + EASE.inQuad((raw - 0.42) / 0.58) * 0.5;
          const a = 1 - u;
          bez.set(0, 0, 0).addScaledVector(whipFrom, a * a).addScaledVector(ctrl, 2 * a * u).addScaledVector(end, u * u);
          tail.pin(tail.last, bez);
          tabObj.position.copy(bez);
          if (!whooshed && raw > 0.18) { whooshed = true; ctx.audio.sfx('whoosh', { duration: 0.35 }); }
          qSpin.setFromAxisAngle(spinAxis, Math.min(raw, 0.8) * 9.5);
          tabObj.quaternion.copy(qStart).premultiply(qSpin);
          if (raw > 0.8) tabObj.quaternion.slerp(thread.tabFinal.quaternion, EASE.outCubic((raw - 0.8) / 0.2));
          fw.shadowDirty();
        },
      });
      const tStart = performance.now();
      attract(tail, thread.tailTargets, tStart, { reach: 200, k: 60, delay: 420, lift: 0 });
      thread.loops.forEach((L, i) => attract(L.rope, L.targets, tStart, { delay: 60 + i * 70 }));
      // the colliders follow the box (rocking back) and the lid (while it is still near the box)
      sliding = true;
      s.onFrame(() => {
        if (!sliding) return false;
        const list = colliders(box.lid.position.distanceTo(box.lidRest.position) < 0.7);
        tail.colliders = list;
        for (const L of thread.loops) L.rope.colliders = list;
        return true;
      });

      // the lock, if it lies where a wall will land, is dragged clear by the sliding string
      const lk = lockTarget(fw);
      if (lk) {
        const lo = fw.lock.object;
        const p0 = lo.position.clone();
        const q0 = lo.quaternion.clone();
        tween(s, {
          duration: 640, delay: 260, ease: EASE.inOutCubic, signal,
          onUpdate: (e) => {
            lo.position.lerpVectors(p0, lk.position, e);
            lo.position.y = p0.y + Math.sin(e * Math.PI) * 0.01;
            lo.quaternion.slerpQuaternions(q0, lk.quaternion, e);
            fw.shadowDirty();
          },
        }).then(() => ctx.audio.sfx('slap', { weight: 0.25 })).catch(() => {});
      }

      // 3. the box rocks back onto its base: it falls, lands (thud), two small bounces
      await at(300);
      const a0 = tiltNow || TILT * pRel;
      const rock = tween(s, {
        duration: 460, ease: EASE.linear, signal,
        onUpdate: (raw) => {
          const ms = raw * 460;
          let a;
          if (ms < 200) { const k = ms / 200; a = a0 * (1 - k * k); } else if (ms < 330) a = a0 * 0.18 * Math.sin(Math.PI * ((ms - 200) / 130)); else a = a0 * 0.06 * Math.sin(Math.PI * Math.min(1, (ms - 330) / 130));
          setTilt(box, raw >= 1 ? 0 : a);
          lx.glint(raw >= 1 ? 0 : a / TILT);
          fw.shadowDirty();
        },
      });
      setTimeout(() => { if (!signal.aborted) { ctx.audio.sfx('thud'); haptic('knock'); } }, 200);

      // 5. the lid hops off with one flip and lands lining-up beside the box
      await at(500);
      const hop = hopLid();
      const butterFall = photoOn && lx.butter ? ctx.sleep(Math.round(HOP_MS * BUTTER_AT)).then(dropButter) : null;
      await hop;
      check();
      ctx.audio.sfx('slap', { weight: 0.8 });
      haptic('land');
      fw.state = 'lidoff';
      if (lowTier(fw) && !fw.parts['lid-shadow']) fw.keep('lid-shadow', createLidShadow(fw));
      await rock;

      // 6. the camera tilts down onto the lining; the title, then the secret
      await at(1400);
      const shot = lidShot(false);
      await at(2000);
      showTitle(true);
      await at(2400);
      showSlip();
      await Promise.all([whip.catch(() => {}), shot, butterFall]);
      // the heap is where it stays: every node exactly in place, asleep
      await at(2500);
      sliding = false;
      thread.settle();
      fw.shadowDirty();
      finished = true;
    }

    function hopLid() {
      const hop = lidHop(T, box);
      return tween(s, {
        duration: HOP_MS, ease: EASE.linear, signal,
        onUpdate: (k) => { hop(k, box.lid); fw.shadowDirty(); },
      }).then(() => placeLidLanded(fw));
    }

    /**
     * lid-photo: the butter paper lets go of the lid just past the top of its hop (above the open box),
     * glides out over the front wall and comes down like a leaf in front of the box (butterFlight).
     */
    async function dropButter() {
      if (stopped) return;
      const paper = lx.detachButter();
      if (!paper) return;
      fw.scene.add(paper);
      fw.keep('butter-paper', butterPart(T, paper));
      const rest = butterRestPose(T);
      const fly = butterFlight(T, { position: paper.position, quaternion: paper.quaternion }, rest, randomFor(gift, 'butter-fall'));
      await tween(s, {
        duration: BUTTER_MS, ease: EASE.linear, signal,
        onUpdate: (k) => {
          if (stopped) return;   // tapped on: it already lies where it lands
          fly(k, paper);
          fw.shadowDirty();
        },
      });
      if (stopped) return;
      paper.position.copy(rest.position);
      paper.quaternion.copy(rest.quaternion);
      ctx.audio.sfx('paper');
    }
    /** The butter paper where it lands, now (a tap that ends the scene early). */
    function placeButter() {
      if (!photoOn) return;
      let part = fw.parts['butter-paper'];
      if (!part) {
        const paper = lx.detachButter();
        if (!paper) return;
        part = fw.keep('butter-paper', butterPart(T, paper));
      }
      const rest = butterRestPose(T);
      part.object.position.copy(rest.position);
      part.object.quaternion.copy(rest.quaternion);
    }

    async function playReduced() {
      ctx.audio.sfx('twang');
      setTimeout(() => { if (!signal.aborted) startMusic(); }, 200);
      // the bow, the string and the tab cross-fade to untied (300 ms); the lid lifts 1 cm
      const fadeMats = [];
      for (const m of [...Object.values(tie.meshes), tie.knotMesh]) {
        if (!m || !m.material || !m.visible) continue;
        fadeMats.push(m.material);
        m.material.transparent = true;
        m.material.needsUpdate = true;
      }
      const lid = box.lid;
      const y0 = lid.position.y;
      await tween(s, {
        duration: 300, ease: EASE.linear, signal,
        onUpdate: (e) => {
          for (const m of fadeMats) m.opacity = 1 - e;
          tail.setOpacity(1 - e);
          tabObj.visible = e < 0.5;
          lid.position.y = y0 + 0.01 * e;
        },
      });
      // a veil, then the lid lies lining-up with the title already on it
      await ctx.veil(async () => {
        tie.setVisible(false);
        for (const m of fadeMats) { m.opacity = 1; m.transparent = false; m.needsUpdate = true; }
        await settleArchery(fw, gift);
        await lidShot(true);
        showTitle(false);
        fw.renderOnce();
      }, fw.roomColor());
    }
  },
};
