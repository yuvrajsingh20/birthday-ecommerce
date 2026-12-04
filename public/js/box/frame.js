/**
 * Camera framing for the box world. The DOM text sits over the canvas (a title above, buttons below,
 * or a band on phones), so every shot fits its subject into the *safe rectangle* the text leaves,
 * using an off-centre projection (camera.setViewOffset) instead of hoping the centre is free.
 *
 *   const rig = createCameraRig(THREE, camera, { getSize: () => stage.size });
 *   rig.frame({ center, radius, dir, safe }, { duration, cut })  -> Promise (resolves when settled)
 *       center  Vector3 the subject's centre; radius: its bounding-sphere radius (world units)
 *       dir     Vector3 from the subject toward the camera (normalised inside): the viewing angle
 *       safe    { top, right, bottom, left } in CSS px of the viewport that the subject must avoid,
 *               or a function (size) -> insets, re-evaluated on resize
 *       cut     true: jump (reduced motion / first shot)
 *   rig.update(dt, size) -> moving     call every frame with the stage size {w, h}
 *   rig.shake(amount)                  a tiny jolt on impacts (a wall slap), decays by itself
 *   rig.distance                       current camera distance to the subject (e.g. for world.fogFor)
 *   fov: shots pick 42° (portrait) / 36° / 30° (landscape) unless they pass their own `fov`.
 *
 * Moves are one critically damped glide (no overshoot, never rolls). The orbit is around the subject,
 * so a change of angle arcs instead of cutting through the box.
 */
export function createCameraRig(THREE, camera, { getSize = null } = {}) {
  const cur = { center: new THREE.Vector3(0, 0.5, 0), dist: 4, dir: new THREE.Vector3(0.3, 0.55, 0.78).normalize() };
  const goal = { center: cur.center.clone(), dist: cur.dist, dir: cur.dir.clone() };
  let shot = null;
  let settle = null;
  let jolt = 0;
  const offset = { x: 0, y: 0 };
  const goalOffset = { x: 0, y: 0 };
  const vel = { c: new THREE.Vector3(), d: 0, o: new THREE.Vector3() };
  const tmp = new THREE.Vector3();
  let lastSize = { w: 1, h: 1 };
  let lastT = 0;

  function insets(size) {
    const s = shot && shot.safe;
    const v = typeof s === 'function' ? s(size) : s;
    return { top: 0, right: 0, bottom: 0, left: 0, ...(v || {}) };
  }

  /** Distance + projection offset that fit a sphere of `radius` in the safe rect. */
  function solve(size) {
    const W = Math.max(1, size.w);
    const H = Math.max(1, size.h);
    // portrait screens get a taller lens so the camera can stay close (less flat, less fog)
    const aspect = W / H;
    const fov = shot.fov || (aspect < 0.75 ? 42 : aspect < 1.25 ? 36 : 30);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const ins = insets(size);
    const sw = Math.max(40, W - ins.left - ins.right);
    const sh = Math.max(40, H - ins.top - ins.bottom);
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const tanV = Math.tan(vfov / 2);
    const tanH = tanV * (W / H);
    // the sphere must fit the safe rect's share of the frustum, both ways
    const dV = shot.radius / ((sh / H) * tanV);
    const dH = shot.radius / ((sw / W) * tanH);
    const dist = Math.max(dV, dH) * (shot.margin || 1.08);
    // where the safe rect's centre is, relative to the viewport centre (px)
    const cx = ins.left + sw / 2;
    const cy = ins.top + sh / 2;
    return { dist, ox: W / 2 - cx, oy: H / 2 - cy };
  }

  function apply(size) {
    tmp.copy(cur.dir).multiplyScalar(cur.dist).add(cur.center);
    camera.position.copy(tmp);
    if (jolt > 0.0001) camera.position.y += Math.sin(performance.now() * 0.09) * jolt;
    camera.up.set(0, 1, 0);
    camera.lookAt(cur.center);
    if (Math.abs(offset.x) > 0.5 || Math.abs(offset.y) > 0.5) camera.setViewOffset(size.w, size.h, offset.x, offset.y, size.w, size.h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }

  return {
    get center() { return cur.center; },
    get distance() { return cur.dist; },
    frame(next, { duration = 1400, cut = false } = {}) {
      // framed before the first update(): solve against the real canvas, not the 1x1 placeholder
      if (getSize && lastSize.w <= 1 && lastSize.h <= 1) {
        const sz = getSize();
        if (sz && sz.w > 1 && sz.h > 1) lastSize = { w: sz.w, h: sz.h };
      }
      shot = { margin: 1.08, ...next, dir: (next.dir || cur.dir).clone().normalize(), center: next.center.clone() };
      const s = solve(lastSize);
      goal.center.copy(shot.center);
      goal.dist = s.dist;
      goal.dir.copy(shot.dir);
      goalOffset.x = s.ox;
      goalOffset.y = s.oy;
      shot.omega = 8 / Math.max(0.2, duration / 1000); // critically damped: ~settled after `duration`
      if (cut) {
        cur.center.copy(goal.center); cur.dist = goal.dist; cur.dir.copy(goal.dir);
        offset.x = goalOffset.x; offset.y = goalOffset.y;
        vel.c.set(0, 0, 0); vel.d = 0; vel.o.set(0, 0, 0);
        apply(lastSize);
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        if (settle) settle();
        settle = resolve;
        setTimeout(() => { if (settle === resolve) { settle = null; resolve(); } }, duration + 600);
      });
    },
    shake(amount = 0.004) { jolt = Math.max(jolt, amount); },
    update(frameDt, size) {
      // Wall-clock time, in stable substeps: on a slow device (few frames, each dt capped by the stage)
      // the camera still arrives on time instead of lagging behind the story.
      const now = performance.now();
      let wall = lastT ? (now - lastT) / 1000 : frameDt;
      lastT = now;
      wall = Math.min(Math.max(wall, frameDt || 0), 0.5);
      const steps = Math.max(1, Math.ceil(wall / (1 / 60)));
      const dt = wall / steps;
      if (size && (size.w !== lastSize.w || size.h !== lastSize.h)) {
        lastSize = { w: size.w, h: size.h };
        if (shot) { const s = solve(lastSize); goal.dist = s.dist; goalOffset.x = s.ox; goalOffset.y = s.oy; }
      }
      if (!shot) { apply(lastSize); return false; }
      const w = shot.omega;
      for (let i = 0; i < steps; i++) integrate(dt, w);
      jolt *= Math.exp(-wall * 14);
      apply(lastSize);
      const ang = cur.dir.angleTo(goal.dir);
      const moving = cur.center.distanceTo(goal.center) > 1e-3 || Math.abs(cur.dist - goal.dist) > 1e-3 || ang > 1e-3 || Math.abs(offset.x - goalOffset.x) > 0.5 || Math.abs(offset.y - goalOffset.y) > 0.5 || jolt > 0.0002;
      if (!moving && settle) { const r = settle; settle = null; r(); }
      return moving;
    },
  };

  function integrate(dt, w) {
      const step = (x, v, target) => {
        // critically damped spring toward target
        const f = w * w * (target - x) - 2 * w * v;
        v += f * dt;
        return [x + v * dt, v];
      };
      for (const k of ['x', 'y', 'z']) [cur.center[k], vel.c[k]] = step(cur.center[k], vel.c[k], goal.center[k]);
      [cur.dist, vel.d] = step(cur.dist, vel.d, goal.dist);
      // slerp-like approach of the viewing direction (arc around the subject)
      const ang = cur.dir.angleTo(goal.dir);
      if (ang > 1e-4) {
        const k = 1 - Math.exp(-w * dt * 0.9);
        const axis = tmp.crossVectors(cur.dir, goal.dir);
        if (axis.lengthSq() < 1e-10) axis.set(0, 1, 0);
        axis.normalize();
        cur.dir.applyAxisAngle(axis, ang * k).normalize();
      }
      [offset.x, vel.o.x] = step(offset.x, vel.o.x, goalOffset.x);
      [offset.y, vel.o.y] = step(offset.y, vel.o.y, goalOffset.y);
  }
}
