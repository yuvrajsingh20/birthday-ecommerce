/**
 * The red-and-white string tied round the closed box (static geometry for the closed state; the pull
 * in scene 1 swaps the bow's tail for a verlet rope from three/parts/rope.js).
 *
 *   const tie = createTie(THREE, box, { crossX: 0.2, crossZ: -0.18 });
 *   box.object.add(tie.object);
 *   tie.knot          Vector3 (box-local): where the strings cross and the bow sits
 *   tie.frontDrop     { x, top, bottom, z }: the string running down the front face (the lock hangs here)
 *   tie.tailEnd       Vector3: end of the long tail (the pull-tab sits here)
 *   tie.paths         { loopX, loopZ, bowA, bowB, tailShort, tailLong }: the point lists (box-local) each
 *                     tube follows, so scene 1 can lay verlet ropes (three/parts/rope.js) along them
 *   tie.meshes        the same keys -> their tube meshes; tie.knotMesh
 *   tie.reveal(t)     0..1: draw the string on along its length (builder step 6 tying it)
 *   tie.setVisible(b) hide/show the whole static tie (scene 1 hides it when the knot slips)
 *   tie.radius, tie.material(key) -> the tube's material (twine texture)
 *
 * The strings cross off-centre (toward the back right) so the lid label keeps the larger front-left
 * area. Thread radius 0.005 (1 mm string on a 10 cm box): fine enough that the two plies read as
 * twine, not a barber pole.
 */
import { twinePlyCanvas } from '../three/parts/rope.js';

function tubeAlong(THREE, points, radius, material, { closed = false, segments = 0, tension = 0.0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', tension);
  const len = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, segments || Math.max(16, Math.round(len / (radius * 2.2))), radius, 6, closed);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  // twist pitch follows the real length of this piece
  mesh.userData.length = len;
  return mesh;
}

/** Points along a loop that hugs the box: over the lid, down the sides, under the base (hidden). */
function wrapLoop(THREE, axis, offset, box, r) {
  const hx = box.lidSize / 2 + r;
  const top = box.lidTop + r;
  const lidBottom = box.lid.position.y;
  const wallX = box.size / 2 + r;
  const below = -r * 4;
  const c = r * 2.5; // corner rounding
  // profile in (u, y), u along the loop's axis
  const prof = [
    [-hx + c, top], [-hx * 0.5, top], [0, top + r * 0.3], [hx * 0.5, top], [hx - c, top],
    [hx, top - c], [hx, lidBottom + c], [hx, lidBottom - r * 0.5],
    [wallX, lidBottom - r * 3], [wallX, box.height * 0.5], [wallX, r * 2], [wallX - c, below],
    [-wallX + c, below], [-wallX, r * 2], [-wallX, box.height * 0.5], [-wallX, lidBottom - r * 3],
    [-hx, lidBottom - r * 0.5], [-hx, lidBottom + c], [-hx, top - c],
  ];
  return prof.map(([u, y]) => (axis === 'x' ? new THREE.Vector3(u, y, offset) : new THREE.Vector3(offset, y, -u)));
}

export function createTie(THREE, box, { crossX = 0.2, crossZ = -0.18, radius = 0.0065, colors = ['#B8361F', '#F2E8D5'] } = {}) {
  const tex = new THREE.CanvasTexture(twinePlyCanvas({ a: colors[0], b: colors[1] }));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  const object = new THREE.Group();
  object.name = 'tie';
  const mats = [];
  const paths = {};
  const meshes = {};
  const make = (points, opts, key) => {
    if (key) paths[key] = points.map((p) => p.clone());
    const m = tubeAlong(THREE, points, radius, null, opts);
    if (key) meshes[key] = m;
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(Math.max(1, Math.round(m.userData.length / (radius * 9))), 1);
    m.material = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
    mats.push(m.material);
    object.add(m);
    return m;
  };

  // the two loops: one runs along x at z = crossZ, the other along z at x = crossX
  make(wrapLoop(THREE, 'x', crossZ, box, radius), { closed: true }, 'loopX');
  make(wrapLoop(THREE, 'z', crossX, box, radius * 1.02), { closed: true }, 'loopZ');

  const top = box.lidTop + radius * 2;
  const knot = new THREE.Vector3(crossX, top + radius * 0.6, crossZ);

  // knot: a small squashed bead of wrapped string
  const knotMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 3.4, 14, 10), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
  knotMesh.scale.set(1.15, 0.7, 1);
  knotMesh.position.copy(knot);
  knotMesh.castShadow = true;
  object.add(knotMesh);
  mats.push(knotMesh.material);

  // bow: two loops standing up a little, two tails lying on the lid
  const lift = (x, z, y) => new THREE.Vector3(knot.x + x, top + y, knot.z + z);
  const loopPts = (dir, len, wid, rise) => {
    const c = Math.cos(dir);
    const s = Math.sin(dir);
    const p = (a, b, y) => lift(a * c - b * s, a * s + b * c, y);
    // a teardrop that stands up a little in the middle, like a real loop of stiff string
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const u = (1 - Math.cos(a)) / 2;               // 0 at the knot, 1 at the far end
      const side = Math.sin(a) * wid * 0.5 * Math.pow(Math.sin(u * Math.PI * 0.92 + 0.08), 0.9);
      pts.push(p(u * len, side, 0.003 + rise * Math.sin(u * Math.PI) * (0.75 + 0.25 * Math.cos(a))));
    }
    return pts;
  };
  make(loopPts(Math.PI * 0.86, 0.24, 0.13, 0.06), {}, 'bowA');
  make(loopPts(-Math.PI * 0.14, 0.23, 0.12, 0.055), {}, 'bowB');
  // short tail toward the back
  make([lift(0, 0, 0.002), lift(-0.05, -0.06, 0.001), lift(-0.1, -0.15, 0), lift(-0.12, -0.24, 0)], {}, 'tailShort');
  // long tail: across the lid and over the front edge, ending in the pull tab position
  const fx = box.lidSize / 2;
  const tailPts = [lift(0, 0, 0.002), lift(0.02, 0.08, 0.001), lift(0.01, 0.2, 0), new THREE.Vector3(knot.x + 0.02, top, fx - radius * 3), new THREE.Vector3(knot.x + 0.03, top - radius * 3, fx + radius * 1.2), new THREE.Vector3(knot.x + 0.04, box.lid.position.y + 0.06, fx + radius * 1.5), new THREE.Vector3(knot.x + 0.05, box.lid.position.y - 0.06, fx + radius * 1.2)];
  make(tailPts, {}, 'tailLong');
  const tailEnd = tailPts[tailPts.length - 1].clone();

  const all = () => [...Object.values(meshes), knotMesh];
  return {
    object,
    knot,
    tailEnd,
    paths,
    meshes,
    knotMesh,
    radius,
    material: (key) => (meshes[key] ? meshes[key].material : null),
    frontDrop: { x: crossX, top: box.lid.position.y, bottom: radius * 2, z: box.size / 2 + radius },
    texture: tex,
    reveal(t) {
      const k = Math.max(0, Math.min(1, t));
      for (const m of Object.values(meshes)) {
        const count = m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
        const n = Math.floor((count * k) / 6) * 6;
        m.geometry.setDrawRange(0, k >= 1 ? Infinity : n);
      }
      knotMesh.visible = k > 0.95;
    },
    setVisible(v) { for (const m of all()) m.visible = v; },
    dispose() { tex.dispose(); mats.forEach((m) => { if (m.map && m.map !== tex) m.map.dispose(); m.dispose(); }); },
  };
}
