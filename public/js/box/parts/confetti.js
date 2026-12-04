/**
 * Hole-punch confetti for the finale (DESIGN §4.11, §2.7 rule 3): little card discs (r 0.012) in
 * sindoor, haldi, rag and kraft (never neel), thrown ONCE by an implied off-frame hand from above the
 * frame, fluttering down and settling on the closed box and the table. One InstancedMesh
 * (three/effects.js createFlutter); small scraps cast no shadow (§6.8).
 *
 *   const cf = createConfetti(THREE, kit, { box, count, seed });
 *   fw.keep('confetti', cf);          // world space (the box sits at the origin, lid seated)
 *   cf.throw()                        the one throw; returns false if it was already thrown
 *   cf.settle()                       everything thrown comes to rest where it would have landed
 *                                     (simulated now, at once: reduced motion, a skip)
 *   cf.update(dt) -> moving;  cf.dispose()
 *
 * Film only (spec §6.5). count: 400 x the tier's particle knob (the scene passes it). The throw, the
 * colours and every flutter come from `seed` (randomFor(gift, 'confetti')), so the pieces land in the
 * same places for the sender and the recipient. It steps at a fixed 1/120 s on wall-clock time (several
 * steps per frame on a slow device), so the fall takes the same time at any frame rate.
 */
import { createFlutter } from '../../three/effects.js';
import { makeRandom } from '../../three/random.js';
import { PALETTE } from '../tex.js';

export const CONFETTI = Object.freeze({
  radius: 0.012,
  // weights: mostly paper (rag, kraft), the two accents fewer (§2.1 accent budget)
  colors: [PALETTE.rag, PALETTE.rag, PALETTE.rag, PALETTE.kraft, PALETTE.kraft, PALETTE.sindoor, PALETTE.sindoor, PALETTE.haldi],
  // the throw: from above the box (above the top of the closed shot's frame), a handful tossed up and out
  origin: [0.06, 2.9, 0.22],
  axis: [-0.12, 1, 0.16],
  spread: 1.05,
  speed: 2.3,
  gravity: 3.0,
  drag: 2.4,
  step: 1 / 120,
});

export function createConfetti(THREE, kit, { box, count = 400, seed = 1 } = {}) {
  const n = Math.max(8, Math.round(count));
  const rand = makeRandom(seed * 7919 + 17);
  const geometry = new THREE.CircleGeometry(CONFETTI.radius, 12);
  // white card (each piece is tinted by its instance colour), a touch of the room's reflection
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMap: kit.env, envMapIntensity: 0.12,
  });
  const lidHalf = box.lidSize / 2 - 0.006;
  const lidY = box.lidTop + 0.0042;   // over the label, the foil and the stickers lying on the lid
  const floorAt = (x, z) => (Math.abs(x) < lidHalf && Math.abs(z) < lidHalf ? lidY : 0.0004);
  const flutter = createFlutter(THREE, {
    count: n, geometry, material, floorAt, seed: Math.max(1, seed % 100000), gravity: CONFETTI.gravity, drag: CONFETTI.drag,
  });
  const mesh = flutter.object;
  mesh.name = 'confetti';
  mesh.castShadow = false;        // small scraps cast no shadow
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;     // its instances move: a stale bounding sphere would cull them
  const colors = CONFETTI.colors.map((c) => new THREE.Color(c));
  // the per-piece colour buffer exists from the start, so a precompile builds the shader the throw uses
  mesh.setColorAt(0, colors[0]);

  let thrown = false;
  let last = 0;
  let acc = 0;
  let disposed = false;
  let timeScale = 1;   // (a dev harness slow-motion knob; 1 in the film)

  /*
   * The flutter asks only floorAt(x, z): a piece that fell past the lid's edge and then swayed in under
   * it would find "the lid" as its floor and jump up onto it. Watch each piece's height (the instance
   * matrix's translation) and put any such piece where it really ends: on the table at the wall's foot.
   */
  const arr = mesh.instanceMatrix.array;
  const yPrev = new Float32Array(n).fill(CONFETTI.origin[1]);
  const fixed = new Map(); // piece -> [x, y, z] where it really lies
  const wallFoot = (i, x, z) => {
    const out = lidHalf + 0.008 + (i % 5) * 0.004;
    if (Math.abs(x) >= Math.abs(z)) return [Math.sign(x || 1) * out, z];
    return [x, Math.sign(z || 1) * out];
  };
  function check() {
    let changed = false;
    for (let i = 0; i < mesh.count; i++) {
      const o = i * 16;
      const y = arr[o + 13];
      if (!fixed.has(i) && y > lidY - 0.0015 && yPrev[i] < lidY - 0.03) {
        const [x, z] = wallFoot(i, arr[o + 12], arr[o + 14]);
        fixed.set(i, [x, 0.0004 + (i % 7) * 0.00015, z]);
      }
      const f = fixed.get(i);
      if (f && (arr[o + 12] !== f[0] || arr[o + 13] !== f[1] || arr[o + 14] !== f[2])) {
        arr[o + 12] = f[0]; arr[o + 13] = f[1]; arr[o + 14] = f[2];
        changed = true;
      }
      yPrev[i] = arr[o + 13];
    }
    if (changed) mesh.instanceMatrix.needsUpdate = true;
  }
  function step() {
    const any = flutter.update(CONFETTI.step);
    check();
    return any;
  }

  function doThrow() {
    if (thrown) return false;
    thrown = true;
    const origin = new THREE.Vector3(...CONFETTI.origin);
    const up = new THREE.Vector3(...CONFETTI.axis).normalize();
    flutter.burst(origin, { n, speed: CONFETTI.speed, spread: CONFETTI.spread, up, scale: [0.85, 1.15], colors });
    // punched card is never quite one flat colour: a small value jitter per piece
    if (mesh.instanceColor) {
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        mesh.getColorAt(i, c);
        c.multiplyScalar(1 + rand.range(-0.06, 0.05));
        mesh.setColorAt(i, c);
      }
      mesh.instanceColor.needsUpdate = true;
    }
    last = performance.now();
    acc = 0;
    return true;
  }

  return {
    object: mesh,
    get thrown() { return thrown; },
    get moving() { return flutter.moving; },
    get timeScale() { return timeScale; },
    set timeScale(v) { timeScale = Math.max(0.01, Math.min(1, Number(v) || 1)); },
    throw: doThrow,
    /** Let everything thrown fall now, in fixed steps (the same landing as the live flutter). */
    settle() {
      if (!thrown) doThrow();
      // up to 8 s of falling, then whatever is still in the air is put down where it is
      for (let i = 0; i < 8 / CONFETTI.step && flutter.moving; i++) step();
      if (flutter.moving) { flutter.settle(); check(); }
      acc = 0;
    },
    update() {
      if (disposed || !thrown || !flutter.moving) return false;
      const now = performance.now();
      // wall-clock time, capped (a stalled tab resumes where it was, not with a jump)
      acc = Math.min(acc + Math.min(0.25, (now - last) / 1000) * timeScale, 0.25);
      last = now;
      let any = false;
      while (acc >= CONFETTI.step) { any = step() || any; acc -= CONFETTI.step; }
      return any || flutter.moving;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      mesh.removeFromParent();
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
