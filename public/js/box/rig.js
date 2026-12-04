/**
 * The explosion box: a square base with three nested layers of four hinged walls, and a lid.
 *
 *   const box = createBox(THREE, kit, { size: 1, height: 1 });
 *   scene.add(box.object);                    // base centred on the origin, standing on y = 0
 *   box.walls[layer][side]                    // hinge groups: rotation.x = 0 closed, PI/2 flat open
 *       layer 0 outer (kraft), 1 middle (rag, jaali later), 2 inner (low, rag)
 *       side 0 front (+z), 1 right (+x), 2 back (-z), 3 left (-x)
 *   box.panel(layer, side)                    // the wall's mesh (to add pop-ups etc. as children)
 *   box.lid                                   // group; box.lidRest = its closed transform;
 *                                             // lying lining-up on the table: rotation.x = PI, position.y = box.lidSkirt
 *   box.setOpen(layer, amount 0..1)           // fold a whole layer open (no physics; scenes animate)
 *   box.finish(layer?)                        // settle walls still moving at their target, resolving their promises
 *   box.drop(layer, { stagger, order, gravity, onLand }) -> Promise
 *                                             // the walls fall outward under gravity (an inverted
 *                                             // pendulum: slow start, fast landing), slap, bounce twice
 *   box.raise(layer, { stagger, duration }) -> Promise   // fold back up (scripted, for the finale)
 *   box.update(dt) -> moving                  // advance falling walls; call from scope.onFrame
 *   box.bounds                                // THREE.Box3 of the closed box incl. lid (for thread colliders)
 *
 * Units: 1 = 10 cm. Board is 2 mm (0.02). Every panel shows a lighter cut edge (kit.cutEdge).
 */
export function createBox(THREE, kit, { size = 1, height = 1, board = 0.02, lidSkirt = 0.24 } = {}) {
  const t = board;
  /**
   * A BoxGeometry draws once per face (6 draw calls, and 6 more in the shadow pass). Board panels use
   * one material for their four cut edges, so make the faces that share a material contiguous in the
   * index and give each material one group: 3 draw calls per panel (2 for the jaali), same look.
   * The material arrays are unchanged, so swapping a whole array (lid.js ghosts) still works.
   */
  function compact(geo, mats) {
    if (!Array.isArray(mats) || !geo.index || !geo.groups.length) return geo;
    const byMat = new Map();
    for (const g of geo.groups) {
      const m = mats[g.materialIndex];
      if (!byMat.has(m)) byMat.set(m, { mi: g.materialIndex, ranges: [] });
      byMat.get(m).ranges.push(g);
    }
    if (byMat.size === geo.groups.length) return geo;
    const src = geo.index.array;
    const out = new src.constructor(src.length);
    let k = 0;
    geo.clearGroups();
    for (const { mi, ranges } of byMat.values()) {
      const start = k;
      for (const g of ranges) { out.set(src.subarray(g.start, g.start + g.count), k); k += g.count; }
      geo.addGroup(start, k - start, mi);
    }
    geo.setIndex(new THREE.BufferAttribute(out, 1));
    return geo;
  }
  const boardMesh = (geo, mats) => new THREE.Mesh(compact(geo, mats), mats);
  const object = new THREE.Group();
  object.name = 'pitaara';

  // floor
  const floor = boardMesh(new THREE.BoxGeometry(size, t, size), [kit.cutEdge, kit.cutEdge, kit.kraftInside, kit.kraft, kit.cutEdge, kit.cutEdge]);
  floor.position.y = t / 2;
  floor.receiveShadow = true;
  floor.castShadow = false; // 2 mm on the table: its shadow is invisible
  object.add(floor);

  // three nested layers of walls
  const layers = [
    { inset: 0, h: height, outer: kit.kraft, inner: kit.dabu }, // outer layer lined with dabu indigo
    { inset: t + 0.012, h: height * 0.9, outer: kit.rag, inner: kit.rag },
    { inset: (t + 0.012) * 2, h: height * 0.5, outer: kit.rag, inner: kit.rag },
  ];
  const walls = [];
  const panels = [];
  layers.forEach((L, li) => {
    const half = size / 2 - L.inset;
    const row = [];
    const prow = [];
    for (let side = 0; side < 4; side++) {
      const sideGroup = new THREE.Group();
      sideGroup.rotation.y = side * (Math.PI / 2);
      // walls on sides 1/3 sit inside sides 0/2 so the corners overlap like real board
      const w = side % 2 === 0 ? half * 2 : half * 2 - t * 2;
      const hinge = new THREE.Group();
      // each layer's base square sits on the one below, so open layers lie stacked, not coplanar
      hinge.position.set(0, t + li * t, half - t / 2);
      const geo = new THREE.BoxGeometry(w, L.h, t);
      geo.translate(0, L.h / 2, 0);
      let mats = kit.board(L.outer, L.inner);
      let depthMat = null;
      if (li === 1 && kit.jaali) {
        // middle layer: cut-paper jaali on both faces; its shadow carries the lattice
        const j = kit.jaali(w, L.h);
        mats = [kit.cutEdge, kit.cutEdge, kit.cutEdge, kit.cutEdge, j.face, j.face];
        depthMat = j.depth;
      }
      const panel = boardMesh(geo, mats);
      if (depthMat) panel.customDepthMaterial = depthMat;
      panel.castShadow = true;
      panel.receiveShadow = true;
      hinge.add(panel);
      sideGroup.add(hinge);
      object.add(sideGroup);
      hinge.userData = { layer: li, side, width: w, height: L.h };
      row.push(hinge);
      prow.push(panel);
    }
    walls.push(row);
    panels.push(prow);
  });

  // lid: top panel + skirt, a touch larger than the base; the lining is dabu indigo print
  const lidSize = size + t * 2 + 0.012;
  const lid = new THREE.Group();
  lid.name = 'lid';
  const top = boardMesh(new THREE.BoxGeometry(lidSize, t, lidSize), [kit.cutEdge, kit.cutEdge, kit.kraft, kit.dabu, kit.cutEdge, kit.cutEdge]);
  top.position.y = lidSkirt - t / 2;
  top.castShadow = true;
  top.receiveShadow = true;
  lid.add(top);
  for (let side = 0; side < 4; side++) {
    const g = new THREE.Group();
    g.rotation.y = side * (Math.PI / 2);
    const w = side % 2 === 0 ? lidSize : lidSize - t * 2;
    // only the lid's top panel is lined with dabu; the skirt's inside is plain kraft (a printed
    // skirt read as stripes at the title-card angle when the lid lies lining-up)
    const skirt = boardMesh(new THREE.BoxGeometry(w, lidSkirt - t, t), kit.board(kit.kraft, kit.kraftInside));
    skirt.position.set(0, (lidSkirt - t) / 2, lidSize / 2 - t / 2);
    skirt.castShadow = true;
    skirt.receiveShadow = true;
    g.add(skirt);
    lid.add(g);
  }
  const lidY = height + t - lidSkirt + t * 0.5;
  lid.position.y = lidY;
  object.add(lid);
  const lidRest = { position: lid.position.clone(), quaternion: lid.quaternion.clone() };

  const bounds = new THREE.Box3(new THREE.Vector3(-lidSize / 2, 0, -lidSize / 2), new THREE.Vector3(lidSize / 2, lidY + lidSkirt, lidSize / 2));

  /* ---- falling walls: an inverted pendulum per wall, theta 0 = upright, PI/2 = flat on the table ---- */
  const falling = new Map(); // hinge -> { vel, bounces, onLand, resolve }
  const HALF_PI = Math.PI / 2;
  let gravityK = 26; // units/s^2, slowed from real 98 so the fall reads (a 10 cm wall falls in ~0.6 s)
  /**
   * One pending motion per wall: a newer command (drop, raise, setOpen, finish) on the same wall first
   * ends the older one, clearing its timers and resolving its promise, so no caller ever waits on an
   * orphaned move and no staggered start fires after the wall was told to do something else.
   */
  const motion = new Map(); // hinge -> { resolve, timers, target: 'open' | 'closed' }
  function endMotion(hinge, snap = false) {
    const m = motion.get(hinge);
    if (!m) return;
    motion.delete(hinge);
    for (const id of m.timers) clearTimeout(id);
    falling.delete(hinge);
    hinge.userData.raise = null;
    if (snap) hinge.rotation.x = m.target === 'open' ? HALF_PI : 0;
    m.resolve();
  }
  function begin(hinge, target, resolve) {
    endMotion(hinge);
    const m = { resolve, timers: [], target };
    motion.set(hinge, m);
    const done = () => {
      if (motion.get(hinge) !== m) return;
      motion.delete(hinge);
      for (const id of m.timers) clearTimeout(id);
      resolve();
    };
    return { m, done };
  }
  function drop(layer, { stagger = 90, order = [0, 1, 2, 3], gravity = 26, damping = 0.6, restitution = 0.25, onLand = null, nudge = 0.7 } = {}) {
    gravityK = gravity;
    const hinges = walls[layer];
    return Promise.all(order.map((side, i) => new Promise((resolve) => {
      const hinge = hinges[side];
      const { m, done } = begin(hinge, 'open', resolve);
      m.timers.push(setTimeout(() => {
        if (motion.get(hinge) === m) falling.set(hinge, { vel: nudge, bounces: 0, damping, restitution, onLand, resolve: done, side, layer });
      }, i * stagger));
      // safety: never hang if frames stop (hidden tab, lost context)
      m.timers.push(setTimeout(() => {
        if (motion.get(hinge) === m) { falling.delete(hinge); hinge.rotation.x = HALF_PI; done(); }
      }, i * stagger + 2600));
    })));
  }
  function raise(layer, { stagger = 70, duration = 520, order = [0, 1, 2, 3] } = {}) {
    const hinges = walls[layer];
    return Promise.all(order.map((side, i) => new Promise((resolve) => {
      const hinge = hinges[side];
      const { m, done } = begin(hinge, 'closed', resolve);
      const start = hinge.rotation.x;
      const t0 = performance.now() + i * stagger;
      hinge.userData.raise = { start, t0, duration, resolve: done };
      m.timers.push(setTimeout(() => {
        if (motion.get(hinge) === m) { hinge.rotation.x = 0; hinge.userData.raise = null; done(); }
      }, i * stagger + duration + 400));
    })));
  }
  /** Settle every wall still moving (or waiting to start) at its target now; resolves their promises. */
  function finish(layer = null) {
    for (const row of walls) for (const hinge of row) {
      if (layer === null || hinge.userData.layer === layer) endMotion(hinge, true);
    }
  }

  /*
   * Shadow casters: a 2 mm board lying flat on the table casts nothing worth a draw call, and a wall
   * standing behind another standing wall of an outer layer casts its shadow inside the closed box.
   * Only exposed upright walls (and the lid) cast; the shadow pass drops by about half.
   */
  const UPRIGHT = 1.35; // rad: about 77 deg from upright counts as lying down
  const OPENED = 1.2;
  function shadowCasters() {
    for (let li = 0; li < walls.length; li++) {
      for (let side = 0; side < 4; side++) {
        const hinge = walls[li][side];
        const exposed = li === 0 || walls[li - 1][side].rotation.x > OPENED;
        panels[li][side].castShadow = hinge.rotation.x < UPRIGHT && exposed;
      }
    }
  }

  function update(dt) {
    let moving = false;
    for (const [hinge, f] of falling) {
      moving = true;
      const L = hinge.userData.height;
      const acc = (1.5 * gravityK / L) * Math.sin(Math.max(0.02, hinge.rotation.x)) - f.damping * f.vel;
      f.vel += acc * dt;
      hinge.rotation.x += f.vel * dt;
      if (hinge.rotation.x >= HALF_PI) {
        hinge.rotation.x = HALF_PI;
        const impact = Math.abs(f.vel);
        if (f.onLand && f.bounces === 0) { try { f.onLand(f.side, f.layer, impact); } catch (err) { console.error(err); } }
        f.vel = -f.vel * f.restitution;
        f.bounces++;
        if (f.bounces > 2 || Math.abs(f.vel) < 0.3) { falling.delete(hinge); f.resolve(); }
      }
    }
    for (const row of walls) for (const hinge of row) {
      const r = hinge.userData.raise;
      if (!r) continue;
      moving = true;
      const k = Math.min(1, Math.max(0, (performance.now() - r.t0) / r.duration));
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      hinge.rotation.x = r.start * (1 - e);
      if (k >= 1) { hinge.userData.raise = null; r.resolve(); }
    }
    shadowCasters();
    return moving;
  }
  shadowCasters();

  return {
    object,
    floor,
    walls,
    drop,
    raise,
    update,
    lid,
    lidRest,
    lidSize,
    lidTop: lidY + lidSkirt,
    lidSkirt,
    size,
    height,
    board: t,
    bounds,
    panel: (layer, side) => panels[layer][side],
    finish,
    setOpen(layer, amount) {
      for (const hinge of walls[layer]) { endMotion(hinge); hinge.rotation.x = amount * (Math.PI / 2); }
      shadowCasters();
    },
  };
}
