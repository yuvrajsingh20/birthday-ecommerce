/**
 * The finale's cat stickers (DESIGN §4.11, §2.7 rule 6): the four real cat photos in public/img/cats/ as
 * die-cut vinyl stickers (three/parts/cutout.js), set on the closed box by an implied off-frame hand: two
 * on the lid's back half (clear of the label, the 'from' tag and the photo window) and two on the front
 * wall (below the lid's skirt). They arrive from above the frame, each with one corner curled, and are
 * pressed flat; a tap later peels one at its corner and it snaps back.
 *
 *   const st = await createStickers(THREE, kit, { box, rand, tier });
 *   fw.keep('stickers', st);                     // world space (the box sits at the origin, lid seated)
 *   st.items[i]   { object, anchor, spot: 'lid' | 'front', position, normal, cutout, placed }
 *   await st.place(i, { from, duration, onPress })
 *                 the arc from `from` (a world point off-frame) to its spot, one corner curled (0.4); at
 *                 contact onPress() (e.g. thup), then the corner is pressed flat (0.4 -> 0)
 *   st.settle()   every sticker pressed flat in its place, no animation (reduced motion, a skip)
 *   st.peel(i)    the corner lifts on a spring (curl 0 -> 0.6 -> 0) and snaps back; false while it moves
 *   st.hide()     none shown (before they are placed)
 *   st.update(dt) -> moving;  st.dispose()
 *
 * Film only (spec §6.5: no bench setters). Placement and the cat at each spot come from `rand`
 * (randomFor(gift, 'stickers')), so the sender's preview and the recipient's film match. Motion runs
 * on wall-clock time with a timer fallback: place() always resolves, even if frames stop.
 */
import { createCutout } from '../../three/parts/cutout.js';
import { makeRandom } from '../../three/random.js';

export const CATS = Object.freeze(['/img/cats/cat-1.webp', '/img/cats/cat-2.webp', '/img/cats/cat-3.webp', '/img/cats/cat-4.webp']);

/**
 * Where they go (box space, the lid seated). Lid: x/z on the lid top, yaw about the vertical (the cat's
 * head points to the back of the lid, -z, so it reads upright from the front). Front: x/y on the front
 * wall's outer face, roll in its plane. The label spans x -0.45..0.11, z 0.04..0.36; the 'from' tag
 * x 0.28..0.46, z -0.06..0.18; the photo window x 0.29..0.50, z 0.22..0.49; the skirt covers the front
 * wall above y 0.79.
 */
export const SPOTS = Object.freeze([
  { spot: 'lid', x: -0.26, z: -0.25, yaw: 0.24, height: 0.31, corner: 'tr' },
  { spot: 'lid', x: 0.14, z: -0.28, yaw: -0.3, height: 0.29, corner: 'tl' },
  { spot: 'front', x: -0.21, y: 0.42, roll: 0.13, height: 0.37, corner: 'tr' },
  { spot: 'front', x: 0.24, y: 0.3, roll: -0.11, height: 0.34, corner: 'tl' },
]);

const CURL_FLY = 0.4;    // the corner held curled in flight
const CURL_PEEL = 0.6;   // how far a tap lifts it
const LAND_AT = 0.76;    // share of the arc spent travelling; the rest presses the corner flat
const LIFT = 0.0028;     // the vinyl's face above the surface (its backing sits just under)

export async function createStickers(THREE, kit, { box, rand = makeRandom(83), tier = 'mid', urls = CATS } = {}) {
  const object = new THREE.Group();
  object.name = 'stickers';
  const maxSide = tier === 'low' ? 384 : 512;
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  const lidTop = box.lidTop;
  const front = box.size / 2;

  // which cat goes where, and a little hand-placed wobble (seeded: the same box for sender and recipient)
  const order = urls.slice(0, SPOTS.length);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand.next() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const plans = SPOTS.map((sp, i) => ({
    ...sp,
    url: order[i % order.length],
    jx: rand.range(-0.015, 0.015),
    jz: rand.range(-0.015, 0.015),
    jr: rand.range(-0.07, 0.07),
    tilt: rand.range(0.45, 0.7) * rand.sign(),   // how it is held in flight (about its own x)
    twist: rand.range(-0.35, 0.35),               // and about its own up
  }));

  const built = await Promise.allSettled(plans.map((p) => createCutout(THREE, p.url, {
    height: p.height, border: 0.022, thickness: 0.0016, roughness: 0.35, segments: 12, maxSide,
    corner: p.corner, envMap: kit.env, envMapIntensity: 0.35,
  })));

  const items = [];
  built.forEach((res, i) => {
    if (res.status !== 'fulfilled') { console.warn('[stickers] cat image', plans[i].url, res.reason); return; }
    const p = plans[i];
    const cut = res.value;
    const group = new THREE.Group();        // origin: the sticker's centre, on its surface
    group.name = `sticker-${i}`;
    const inner = new THREE.Group();
    inner.position.y = -cut.height / 2;     // the cut-out stands on its bottom edge: centre it
    inner.add(cut.object);
    group.add(inner);
    const anchor = new THREE.Object3D();
    anchor.position.z = 0.01;               // just off its face (sticker-local +z is its normal)
    group.add(anchor);
    let position;
    let normal;
    const quaternion = new THREE.Quaternion();
    if (p.spot === 'lid') {
      position = new THREE.Vector3(p.x + p.jx, lidTop + LIFT, p.z + p.jz);
      normal = Y.clone();
      // face up (+z -> +y, its head toward -z), then turned about the vertical
      quaternion.setFromAxisAngle(Y, p.yaw + p.jr).multiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2));
    } else {
      position = new THREE.Vector3(p.x + p.jx, p.y + p.jz, front + LIFT);
      normal = Z.clone();
      quaternion.setFromAxisAngle(Z, p.roll + p.jr);
    }
    group.position.copy(position);
    group.quaternion.copy(quaternion);
    group.visible = false;
    for (const m of [cut.front, cut.back]) { m.castShadow = false; m.receiveShadow = true; }
    object.add(group);
    // held in flight: tipped back about its own x and turned a little about its own up
    const held = quaternion.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(Y, p.twist))
      .multiply(new THREE.Quaternion().setFromAxisAngle(X, p.tilt));
    items.push({
      index: i, object: group, anchor, cutout: cut, spot: p.spot, position, normal, quaternion, held,
      placed: false, fly: null, peel: null, curlV: 0,
    });
  });

  let disposed = false;
  const _p = new THREE.Vector3();
  const _c = new THREE.Vector3();

  function setShadow(it, on) {
    it.cutout.front.castShadow = on;
    it.cutout.back.castShadow = on;
  }

  function finishFly(it) {
    const f = it.fly;
    if (!f) return;
    it.fly = null;
    clearTimeout(f.timer);
    it.object.position.copy(it.position);
    it.object.quaternion.copy(it.quaternion);
    it.cutout.setCurl(0);
    it.placed = true;
    setShadow(it, false);
    if (!f.pressed && f.onPress) { f.pressed = true; try { f.onPress(); } catch (err) { console.error(err); } }
    f.resolve();
  }

  /** One frame of a flight: e in 0..1 of its duration. */
  function stepFly(it, e) {
    const f = it.fly;
    const k = Math.min(1, e / LAND_AT);
    // a quadratic arc: from off-frame, over a point above the spot, down onto it
    const u = 1 - (1 - k) * (1 - k);   // fast in, slowing as it comes down onto the spot
    const b = 1 - u;
    _p.set(0, 0, 0)
      .addScaledVector(f.from, b * b)
      .addScaledVector(f.ctrl, 2 * b * u)
      .addScaledVector(it.position, u * u);
    it.object.position.copy(_p);
    it.object.quaternion.slerpQuaternions(it.held, it.quaternion, 1 - Math.pow(1 - k, 2.2));
    if (e < LAND_AT) {
      it.cutout.setCurl(CURL_FLY);
    } else {
      if (!f.pressed) {
        f.pressed = true;
        if (f.onPress) { try { f.onPress(); } catch (err) { console.error(err); } }
      }
      const p = Math.min(1, (e - LAND_AT) / (1 - LAND_AT));
      it.cutout.setCurl(CURL_FLY * (1 - (1 - Math.pow(1 - p, 3))));
    }
  }

  const st = {
    object,
    items,
    get count() { return items.length; },
    /** Fly sticker i in from `from` (world) and press it on. Resolves when it lies flat. */
    place(i, { from = null, duration = 500, onPress = null } = {}) {
      const it = items[i];
      if (!it || disposed) return Promise.resolve();
      if (it.fly) finishFly(it);
      it.peel = null;
      const start = from ? from.clone() : it.position.clone().addScaledVector(it.normal, 1.2).add(new THREE.Vector3(0, 1.2, 0));
      // the control point: above the spot and off its face, so it comes down onto it, not across it
      const ctrl = _c.copy(it.position).addScaledVector(it.normal, 0.3).add(new THREE.Vector3(0, 0.2, 0)).clone();
      return new Promise((resolve) => {
        const fly = { t0: performance.now(), duration: Math.max(1, duration), from: start, ctrl, onPress, pressed: false, resolve, timer: 0 };
        it.fly = fly;
        it.placed = false;
        it.object.visible = true;
        setShadow(it, true);
        stepFly(it, 0);
        // never hangs: if frames stop (a hidden tab, a lost context), it lands by the clock
        fly.timer = setTimeout(() => { if (it.fly === fly && !disposed) finishFly(it); }, duration + 300);
      });
    },
    /** Every sticker on the box, flat, at rest. */
    settle() {
      for (const it of items) {
        if (it.fly) { it.fly.onPress = null; finishFly(it); }
        it.peel = null;
        it.object.position.copy(it.position);
        it.object.quaternion.copy(it.quaternion);
        it.cutout.setCurl(0);
        it.curlV = 0;
        it.object.visible = true;
        it.placed = true;
        setShadow(it, false);
      }
    },
    hide() {
      for (const it of items) {
        if (it.fly) { it.fly.onPress = null; finishFly(it); }
        it.object.visible = false;
        it.placed = false;
      }
    },
    /** A tap: the corner lifts on a spring and snaps back. onSnap() when it lies flat again. */
    peel(i, { onSnap = null } = {}) {
      const it = items[i];
      if (!it || !it.placed || it.fly || it.peel) return false;
      it.peel = { t0: performance.now(), value: it.cutout.curl, vel: 0, target: CURL_PEEL, onSnap, last: performance.now() };
      setShadow(it, true);
      return true;
    },
    update() {
      if (disposed || !items.length) return false;
      const now = performance.now();
      let moving = false;
      for (const it of items) {
        if (it.fly) {
          const e = (now - it.fly.t0) / it.fly.duration;
          if (e >= 1) finishFly(it);
          else stepFly(it, Math.max(0, e));
          moving = true;
        } else if (it.peel) {
          const pl = it.peel;
          // a stiff, lightly damped spring (wall-clock substeps): up to 0.6, then let go and it snaps back
          let dt = Math.min(0.1, (now - pl.last) / 1000);
          pl.last = now;
          if (now - pl.t0 > 190) pl.target = 0;
          const K = 260;
          const C = 2 * Math.sqrt(K) * 0.42;
          while (dt > 1e-6) {
            const h = Math.min(dt, 1 / 240);
            pl.vel += (K * (pl.target - pl.value) - C * pl.vel) * h;
            pl.value += pl.vel * h;
            if (pl.value < 0) { pl.value = 0; pl.vel = Math.abs(pl.vel) * 0.25; }   // the face stops it
            dt -= h;
          }
          it.cutout.setCurl(pl.value);
          if (pl.target === 0 && pl.value < 0.004 && Math.abs(pl.vel) < 0.05) {
            it.peel = null;
            it.cutout.setCurl(0);
            setShadow(it, false);
            if (pl.onSnap) { try { pl.onSnap(); } catch (err) { console.error(err); } }
          }
          moving = true;
        }
      }
      return moving;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const it of items) {
        if (it.fly) { clearTimeout(it.fly.timer); it.fly.resolve(); it.fly = null; }
        it.cutout.dispose();
      }
      object.removeFromParent();
    },
  };
  return st;
}
