/**
 * A rubber stamp, held by an implied off-frame hand: a turned wooden handle, a brass ferrule and a
 * rubber pad. It comes down from above the frame, presses, and lifts away. The ink (the words it
 * leaves) is painted by the caller at the moment of contact (onContact), e.g. label.repaint({ stamp }).
 *
 *   const stamp = createStamp(THREE, kit);
 *   fw.keep('stamp', stamp);                       // or scene.add(stamp.object) + call update(dt)
 *   await stamp.press(worldPoint, { onContact: () => { label.repaint(...); audio.sfx('thud'); } });
 *
 * update(dt) -> moving. Works by wall-clock time with a timer fallback, so press() always resolves.
 */
import { makeRandom } from '../../three/random.js';

const DOWN_MS = 300;
const HOLD_MS = 140;
const UP_MS = 380;

const easeIn = (t) => t * t * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

export function createStamp(THREE, kit, { height = 0.2, padSize = 0.1, seed = 5 } = {}) {
  const rand = makeRandom(seed * 911);
  const object = new THREE.Group();
  object.visible = false;

  // turned handle: a lathe profile (knob on top, waist, flare into the ferrule)
  const prof = [];
  const H = height;
  const pts = [[0, H], [0.018, H], [0.03, H * 0.97], [0.034, H * 0.9], [0.026, H * 0.8], [0.016, H * 0.66], [0.014, H * 0.5], [0.018, H * 0.38], [0.028, H * 0.3], [0.034, H * 0.26], [0, H * 0.26]];
  for (const [r, y] of pts) prof.push(new THREE.Vector2(r * (padSize / 0.1), y));
  const handle = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), kit.sheesham);
  handle.castShadow = true;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(padSize * 0.36, padSize * 0.38, H * 0.08, 28), kit.brass);
  ferrule.position.y = H * 0.24;
  ferrule.castShadow = true;
  const mount = new THREE.Mesh(new THREE.BoxGeometry(padSize, H * 0.12, padSize * 0.62), kit.sheesham);
  mount.position.y = H * 0.14;
  mount.castShadow = true;
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#2a1e1a', roughness: 0.9 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(padSize * 0.94, H * 0.04, padSize * 0.58), rubberMat);
  pad.position.y = H * 0.06;
  // a trace of sindoor ink on the rubber
  const inkMat = new THREE.MeshStandardMaterial({ color: '#8E2914', roughness: 0.6 });
  const ink = new THREE.Mesh(new THREE.BoxGeometry(padSize * 0.9, H * 0.006, padSize * 0.54), inkMat);
  ink.position.y = H * 0.039;
  for (const m of [handle, ferrule, mount, pad, ink]) object.add(m);

  const anim = { phase: 'idle', t0: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), tilt: 0, onContact: null, resolve: null, timer: 0 };

  function finish() {
    if (anim.phase === 'idle') return;
    anim.phase = 'idle';
    object.visible = false;
    clearTimeout(anim.timer);
    const r = anim.resolve;
    anim.resolve = null;
    if (anim.onContact) { const c = anim.onContact; anim.onContact = null; try { c(); } catch (err) { console.error(err); } }
    if (r) r();
  }

  return {
    object,
    /** Press at `point` (world or parent space, the pad's bottom lands there). Resolves after lifting. */
    press(point, { onContact = null, rotate = 0 } = {}) {
      if (anim.resolve) finish();
      anim.to.copy(point);
      anim.from.copy(point).add(new THREE.Vector3(rand.range(-0.05, 0.05), 0.9, 0.35));
      anim.tilt = rand.range(-0.08, 0.08);
      object.rotation.set(0, rotate, 0);
      anim.onContact = onContact;
      anim.phase = 'down';
      anim.t0 = performance.now();
      object.position.copy(anim.from);
      object.visible = true;
      return new Promise((resolve) => {
        anim.resolve = resolve;
        anim.timer = setTimeout(finish, DOWN_MS + HOLD_MS + UP_MS + 600);
      });
    },
    update() {
      if (anim.phase === 'idle') return false;
      const now = performance.now();
      const el = now - anim.t0;
      if (anim.phase === 'down') {
        const k = Math.min(1, el / DOWN_MS);
        object.position.lerpVectors(anim.from, anim.to, easeIn(k));
        object.rotation.z = anim.tilt * (1 - k);
        if (k >= 1) {
          anim.phase = 'hold';
          anim.t0 = now;
          if (anim.onContact) { const c = anim.onContact; anim.onContact = null; try { c(); } catch (err) { console.error(err); } }
        }
      } else if (anim.phase === 'hold') {
        // a slight squash of the rubber under the hand
        object.position.y = anim.to.y - 0.002 * Math.sin(Math.min(1, el / HOLD_MS) * Math.PI);
        if (el >= HOLD_MS) { anim.phase = 'up'; anim.t0 = now; }
      } else if (anim.phase === 'up') {
        const k = Math.min(1, el / UP_MS);
        object.position.lerpVectors(anim.to, anim.from, easeOut(k));
        object.rotation.z = -anim.tilt * k;
        if (k >= 1) finish();
      }
      return true;
    },
    dispose() {
      clearTimeout(anim.timer);
      for (const m of [handle, ferrule, mount, pad, ink]) m.geometry.dispose();
      rubberMat.dispose();
      inkMat.dispose();
    },
  };
}
