/**
 * The tiny door (DESIGN §4.9, §6.5; film only): a pop-up wall section that stands up from the box's inner
 * west panel as it falls open. A rag wall with a kraft skirting strip, an arched doorway (exactly 9:16)
 * with a rag frame round it, a kraft arched door hinged on its left edge with a brass bead knob, and a
 * little lit room behind it: before the door opens, a warm strip of light shows under it.
 *
 *   const door = await createDoor(THREE, kit, { follow: hinge, scope, tier, rand });
 *   mountDoor(THREE, box, door, { layer: 2, side: 3 });      // glued to the panel's inner face
 *   door.update(dt) -> moving      follows the panel (a V-fold: flat against it while the wall stands, upright
 *                                  once it lies open) and runs the knock's rattle (fw.keep calls it per frame)
 *
 * Film verbs
 *   door.rattle()                  the leaf jumps in its frame (one knock from behind); decays in ~150 ms
 *   door.swing(to, { duration, ease, signal }) -> Promise   the leaf to an angle (0 shut … DOOR.open)
 *   door.setLeaf(a)                the same, at once
 *   door.doorway(out)              the doorway's corners in world space, at the frame's front face:
 *                                  [bottom-left, bottom-right, top-left, top-right] (the clip goes there)
 *   door.centre                    an Object3D at the doorway's centre on the frame's front (anchors, shots)
 *   door.wallCentre                an Object3D at the middle of the wall's front
 *   door.normal(out)               the wall's front normal in world space
 *   door.leaf                      the leaf's angle now
 *   door.follow(hinge), door.dispose() (its own geometry, textures and materials; never the kit's)
 *
 * Units: 1 = 10 cm. Door-local: origin on the panel face under the middle of the wall's base, +x along the
 * wall (the viewer's right), +y up, +z out of the wall's front. The arch is the DOM clip's
 * `border-radius: 50% 50% 0 0 / 18% 18% 0 0`: a half ellipse, rx = half the width, ry = 18 % of the height.
 */
import { makeCanvas, paperCanvas } from '../../three/canvas-tex.js';
import { makeRandom } from '../../three/random.js';
import { tween, EASE, clamp, smoothstep } from '../../three/motion.js';

export const DOOR = Object.freeze({
  wallW: 0.6,
  wallH: 0.45,
  wallT: 0.008,         // rag card
  skirtH: 0.035,        // kraft skirting strip along the base
  skirtT: 0.006,
  doorW: 0.1575,        // the doorway: exactly 9:16
  doorH: 0.28,
  archK: 0.18,          // the arch's height as a share of the doorway's (the clip's 18 %)
  doorX: 0.07,          // the doorway's centre, right of the wall's middle (framed off-centre)
  frameW: 0.015,        // rag frame round the doorway
  frameT: 0.006,        // ...standing proud of the wall
  leafT: 0.004,         // the kraft door, extruded
  sideGap: 0.001,
  underGap: 0.006,      // the gap under the door, where the light shows
  open: 1.7,            // fully open (≈97°: clear of the frame, out of the doorway's picture)
  ajar: 0.24,           // after the clip it slaps shut and rebounds to here
  knobR: 0.0055,
  roomW: 0.19,          // the little lit room behind the doorway
  roomH: 0.3,
  roomD: 0.085,
});

const HALF_PI = Math.PI / 2;
const KRAFT = '#B4875B';
const LIGHT = '#FFD9A0';

/** Points along an arch (open at the bottom): up the left side, over the half ellipse, down the right. */
function archPoints(THREE, cx, w, h, ry, { segments = 28, reverse = false } = {}) {
  const rx = w / 2;
  const spring = h - ry; // where the arch springs from the jambs
  const pts = [new THREE.Vector2(cx - rx, 0), new THREE.Vector2(cx - rx, spring)];
  for (let i = 1; i < segments; i++) {
    const a = Math.PI - (i / segments) * Math.PI;
    pts.push(new THREE.Vector2(cx + Math.cos(a) * rx, spring + Math.sin(a) * ry));
  }
  pts.push(new THREE.Vector2(cx + rx, spring), new THREE.Vector2(cx + rx, 0));
  return reverse ? pts.reverse() : pts;
}

/** Extruded card from a closed outline: caps (group 0) at z = front and front - depth, cut sides (group 1). */
function card(THREE, outline, depth, front) {
  // one outline (a list of points) or several (a list of lists)
  const shape = Array.isArray(outline[0]) ? outline.map((o) => new THREE.Shape(o)) : new THREE.Shape(outline);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.translate(0, 0, front - depth);
  return geo;
}

/**
 * Merge non-indexed geometries into one whose groups follow materials: slots[i][g] is the material slot
 * of geometry i's group g. One draw call per material instead of one per piece.
 */
function mergeBySlot(THREE, parts, slotCount) {
  const buckets = Array.from({ length: slotCount }, () => ({ pos: [], nor: [], uv: [] }));
  for (const { geo, slots } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const P = g.attributes.position.array;
    const N = g.attributes.normal.array;
    const U = g.attributes.uv.array;
    const groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) {
      const b = buckets[slots[gr.materialIndex] ?? 0];
      for (let v = gr.start; v < gr.start + gr.count; v++) {
        b.pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
        b.nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
        b.uv.push(U[v * 2], U[v * 2 + 1]);
      }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  const pos = [];
  const nor = [];
  const uv = [];
  let start = 0;
  buckets.forEach((b, slot) => {
    const n = b.pos.length / 3;
    if (!n) return;
    pos.push(...b.pos); nor.push(...b.nor); uv.push(...b.uv);
    out.addGroup(start, n, slot);
    start += n;
  });
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return out;
}

/** The door's kraft: plain card (no print), its fibres, and a scored panel line pressed into it. */
function leafCanvas(rand, w, h, inset) {
  const H = 512;
  const W = Math.round((H * w) / h);
  const { canvas, ctx } = makeCanvas(W, H);
  const tile = paperCanvas({ size: 256, base: KRAFT, fibres: 150, fibreDark: 0.12, fibreLight: 0.08, mottle: 0.06, specks: 16, speckColor: '#3b2a1c', rand });
  for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) ctx.drawImage(tile, x, y);
  // the scored panel: an arch inset from the edge, a dark hairline with a light one beside it (a fold
  // line pressed in with a bone folder), slightly off true like a hand-scored line
  const px = W / w;
  const ix = inset * px;
  const rx = W / 2 - ix;
  const ry = (DOOR.archK * DOOR.doorH - inset * 0.6) * px;
  const bottom = H - inset * 1.4 * px;
  const spring = inset * px + ry;
  const path = (dx, dy) => {
    ctx.beginPath();
    ctx.moveTo(ix + dx, bottom + dy);
    ctx.lineTo(ix + dx, spring + dy);
    ctx.ellipse(W / 2 + dx, spring + dy, rx, ry, 0, Math.PI, 0, false);
    ctx.lineTo(W - ix + dx, bottom + dy);
    ctx.closePath();
  };
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(58,38,20,0.34)';
  path(rand.range(-0.6, 0.6), rand.range(-0.6, 0.6));
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,238,214,0.22)';
  path(1.6, 1.6);
  ctx.stroke();
  return canvas;
}

/** A soft contact shade along a standing card's foot (an alphaMap, white = dark): densest at the card. */
export function footShadeCanvas() {
  const { canvas, ctx } = makeCanvas(64, 32);
  const img = ctx.createImageData(64, 32);
  for (let y = 0; y < 32; y++) {
    const k = Math.pow(1 - y / 31, 2.2);
    for (let x = 0; x < 64; x++) {
      const e = Math.min(1, Math.min(x, 63 - x) / 6); // soft ends
      const v = Math.round(255 * k * e);
      const i = (y * 64 + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function createDoor(THREE, kit, { follow = null, scope = null, tier = 'mid', rand = makeRandom(7) } = {}) {
  const D = DOOR;
  const object = new THREE.Group();
  object.name = 'tiny-door';
  const sheet = new THREE.Group(); // stays plumb: its rotation undoes the panel's (a V-fold)
  object.add(sheet);
  const own = { geos: [], mats: [], texs: [] };
  const mine = (kind, x) => { own[kind].push(x); return x; };

  const cx = D.doorX;
  const ry = D.archK * D.doorH;

  /* ---- the wall, its frame and its skirting: one mesh, three materials ---- */
  const wallOutline = [
    new THREE.Vector2(-D.wallW / 2, 0),
    ...archPoints(THREE, cx, D.doorW, D.doorH, ry),
    new THREE.Vector2(D.wallW / 2, 0),
    new THREE.Vector2(D.wallW / 2, D.wallH),
    new THREE.Vector2(-D.wallW / 2, D.wallH),
  ];
  const wallGeo = card(THREE, wallOutline, D.wallT, 0);
  const f = D.frameW;
  const frameOutline = [
    ...archPoints(THREE, cx, D.doorW + f * 2, D.doorH + f, ry + f),
    ...archPoints(THREE, cx, D.doorW, D.doorH, ry, { reverse: true }),
  ];
  const frameGeo = card(THREE, frameOutline, D.frameT, D.frameT);
  const skirtL = [
    new THREE.Vector2(-D.wallW / 2, 0), new THREE.Vector2(cx - D.doorW / 2 - f, 0),
    new THREE.Vector2(cx - D.doorW / 2 - f, D.skirtH), new THREE.Vector2(-D.wallW / 2, D.skirtH),
  ];
  const skirtR = [
    new THREE.Vector2(cx + D.doorW / 2 + f, 0), new THREE.Vector2(D.wallW / 2, 0),
    new THREE.Vector2(D.wallW / 2, D.skirtH), new THREE.Vector2(cx + D.doorW / 2 + f, D.skirtH),
  ];
  const skirtGeo = card(THREE, [skirtL, skirtR], D.skirtT, D.skirtT);
  // the room's outside (seen from behind the wall): rag, like the wall
  const R = { w: D.roomW, h: D.roomH, d: D.roomD, z0: -D.wallT };
  const shell = new THREE.BoxGeometry(R.w + 0.004, R.h + 0.002, R.d);
  shell.translate(cx, (R.h + 0.002) / 2, R.z0 - R.d / 2);
  // keep the sides, the back and the top (BoxGeometry groups: +x, -x, +y, -y, +z, -z): drop the floor
  // and the face against the wall
  const keepFaces = (geo, keep) => {
    const src = geo.toNonIndexed();
    geo.dispose();
    const P = src.attributes.position.array;
    const N = src.attributes.normal.array;
    const U = src.attributes.uv.array;
    const pos = [];
    const nor = [];
    const uv = [];
    for (const g of src.groups) {
      if (!keep.includes(g.materialIndex)) continue;
      for (let v = g.start; v < g.start + g.count; v++) {
        pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
        nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
        uv.push(U[v * 2] * 0.2, U[v * 2 + 1] * 0.3);
      }
    }
    src.dispose();
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.addGroup(0, pos.length / 3, 0);
    return out;
  };
  const shellGeo = keepFaces(shell, [0, 1, 2, 5]);

  const kraftTile = mine('texs', new THREE.CanvasTexture(paperCanvas({ size: 256, base: KRAFT, fibres: 150, fibreDark: 0.12, fibreLight: 0.08, mottle: 0.06, specks: 16, speckColor: '#3b2a1c', rand })));
  kraftTile.colorSpace = THREE.SRGBColorSpace;
  kraftTile.wrapS = kraftTile.wrapT = THREE.RepeatWrapping;
  kraftTile.repeat.set(4, 4);
  kraftTile.anisotropy = 4;
  const kraftMat = mine('mats', new THREE.MeshStandardMaterial({ map: kraftTile, roughness: 0.88, envMap: kit.env, envMapIntensity: 0.12 }));

  // the frame is cut from the brightest rag (rag light #FBF6EC), so its band reads against the wall
  const frameMat = mine('mats', new THREE.MeshStandardMaterial({ map: kit.textures.ragMap, bumpMap: kit.textures.ragBump, bumpScale: 0.6, roughness: 0.95, envMap: kit.env, envMapIntensity: 0.15 }));
  frameMat.color.setRGB(1.08, 1.12, 1.2);

  const wallGeoAll = mine('geos', mergeBySlot(THREE, [
    { geo: wallGeo, slots: [0, 1] },
    { geo: frameGeo, slots: [3, 1] },
    { geo: skirtGeo, slots: [2, 1] },
    { geo: shellGeo, slots: [0] },
  ], 4));
  const wall = new THREE.Mesh(wallGeoAll, [kit.rag, kit.cutEdge, kraftMat, frameMat]);
  wall.castShadow = true;
  wall.receiveShadow = true;
  sheet.add(wall);

  /* ---- the lit room behind the doorway: lamp-warm paper, brightest at the back, darker at the opening ---- */
  {
    const x0 = cx - R.w / 2;
    const x1 = cx + R.w / 2;
    const zf = R.z0;            // the opening, at the wall's back face
    const zb = R.z0 - R.d;      // the back of the room
    const y0 = 0.0004;
    const y1 = R.h;
    const pos = [];
    const col = [];
    const uv = [];
    const shade = (z, base) => base * (0.62 + 0.38 * ((zf - z) / R.d)); // deeper in: nearer the lamp
    const quad = (a, b, c, d, base, uvs) => {
      for (const [p, t] of [[a, uvs[0]], [b, uvs[1]], [c, uvs[2]], [a, uvs[0]], [c, uvs[2]], [d, uvs[3]]]) {
        pos.push(p[0], p[1], p[2]);
        const s = shade(p[2], base);
        col.push(s, s * 0.97, s * 0.93);
        uv.push(t[0], t[1]);
      }
    };
    const U = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => [u * 0.3, v * 0.4]);
    quad([x0, y0, zb], [x1, y0, zb], [x1, y1, zb], [x0, y1, zb], 1.0, U);          // back (faces +z)
    quad([x0, y0, zf], [x0, y0, zb], [x0, y1, zb], [x0, y1, zf], 0.78, U);          // left (faces +x)
    quad([x1, y0, zb], [x1, y0, zf], [x1, y1, zf], [x1, y1, zb], 0.74, U);          // right (faces -x)
    quad([x0, y1, zb], [x1, y1, zb], [x1, y1, zf], [x0, y1, zf], 0.58, U);          // ceiling (faces -y)
    quad([x0, y0, zf], [x1, y0, zf], [x1, y0, zb], [x0, y0, zb], 0.92, U);          // floor (faces +y)
    const g = mine('geos', new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const roomMat = mine('mats', new THREE.MeshBasicMaterial({ map: kit.textures.ragMap, color: LIGHT, vertexColors: true }));
    const room = new THREE.Mesh(g, roomMat);
    sheet.add(room);
  }

  /* ---- the warm strip under the door ---- */
  const stripMat = mine('mats', new THREE.MeshStandardMaterial({ color: '#000000', emissive: LIGHT, emissiveIntensity: 0.6, roughness: 1 }));
  const stripGeo = mine('geos', new THREE.PlaneGeometry(D.doorW - 0.002, D.underGap + 0.003));
  stripGeo.translate(cx, (D.underGap + 0.003) / 2, -D.leafT - 0.0012);
  const strip = new THREE.Mesh(stripGeo, stripMat);
  sheet.add(strip);

  /* ---- the door: kraft, extruded, an arched top, a scored panel; hinged on its left edge ---- */
  const lw = D.doorW - D.sideGap * 2;
  const lh = D.doorH - D.underGap - D.sideGap;
  const lry = ry - D.sideGap;
  const leafGeo = mine('geos', card(THREE, archPoints(THREE, lw / 2, lw, lh, lry), D.leafT, 0));
  // the caps map the whole painted canvas onto the leaf (the score line follows the edge)
  {
    const P = leafGeo.attributes.position;
    const UV = leafGeo.attributes.uv;
    const g0 = leafGeo.groups.find((g) => g.materialIndex === 0);
    for (let v = g0.start; v < g0.start + g0.count; v++) UV.setXY(v, P.getX(v) / lw, P.getY(v) / lh);
    UV.needsUpdate = true;
  }
  const leafTex = mine('texs', new THREE.CanvasTexture(leafCanvas(rand, lw, lh, 0.016)));
  leafTex.colorSpace = THREE.SRGBColorSpace;
  leafTex.anisotropy = 4;
  const leafMat = mine('mats', new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.86, envMap: kit.env, envMapIntensity: 0.12 }));
  const leafMesh = new THREE.Mesh(leafGeo, [leafMat, kit.cutEdge]);
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  const knobGeo = mine('geos', new THREE.SphereGeometry(D.knobR, 24, 16));
  const knob = new THREE.Mesh(knobGeo, kit.brass);
  knob.position.set(lw - 0.021, 0.124, -D.leafT / 2);
  knob.castShadow = true;
  const leafPivot = new THREE.Group();
  leafPivot.position.set(cx - D.doorW / 2 + D.sideGap, D.underGap, -0.0005);
  leafPivot.add(leafMesh, knob);
  sheet.add(leafPivot);

  /* ---- contact shade along the foot of the wall (stays on the panel once the wall stands) ---- */
  const contactTex = mine('texs', new THREE.CanvasTexture(footShadeCanvas()));
  const contactMat = mine('mats', new THREE.MeshBasicMaterial({ color: '#000000', alphaMap: contactTex, transparent: true, depthWrite: false, opacity: tier === 'low' ? 0.42 : 0.3 }));
  const contactGeo = mine('geos', new THREE.PlaneGeometry(D.wallW + 0.04, 0.05));
  contactGeo.rotateX(-HALF_PI);
  contactGeo.translate(0, 0.0004, 0.025);
  const contact = new THREE.Mesh(contactGeo, contactMat);
  contact.renderOrder = 1;
  sheet.add(contact);

  /* ---- anchors ---- */
  const centre = new THREE.Object3D();
  centre.position.set(cx, D.doorH / 2, D.frameT);
  const wallCentre = new THREE.Object3D();
  wallCentre.position.set(0, D.wallH * 0.42, 0);
  sheet.add(centre, wallCentre);
  const corners = [
    new THREE.Vector3(cx - D.doorW / 2, 0, D.frameT),
    new THREE.Vector3(cx + D.doorW / 2, 0, D.frameT),
    new THREE.Vector3(cx - D.doorW / 2, D.doorH, D.frameT),
    new THREE.Vector3(cx + D.doorW / 2, D.doorH, D.frameT),
  ];

  /* ---- state ---- */
  let follower = follow;
  let lastV = -1;
  let erect = 1;
  let leaf = 0;
  let shownLeaf = -1;
  let rattleT = -1;
  let disposed = false;
  const wake = () => { if (scope) scope.start(); };

  function applyLeaf() {
    let a = leaf * erect;                       // the door folds shut with the pop-up
    if (rattleT >= 0) {
      const t = (performance.now() - rattleT) / 1000;
      if (t > 0.18) rattleT = -1;
      else a += 0.016 * Math.exp(-t / 0.045) * Math.cos(t * Math.PI * 2 * 24) * erect;
    }
    if (Math.abs(a - shownLeaf) < 1e-5) return false;
    shownLeaf = a;
    leafPivot.rotation.y = -a;                  // the free edge swings out toward the viewer
    strip.visible = a < 0.5;
    return true;
  }

  function applyFollow() {
    const v = follower ? clamp(follower.rotation.x, 0, HALF_PI) : HALF_PI;
    if (Math.abs(v - lastV) <= 1e-5) return false;
    lastV = v;
    const u = v / HALF_PI;
    sheet.rotation.x = -v;                      // plumb: the panel's fall undone
    object.visible = u > 0.03;
    erect = smoothstep(0.05, 0.92, u);
    contactMat.opacity = (tier === 'low' ? 0.42 : 0.3) * smoothstep(0.9, 1, u);
    contact.visible = u > 0.9;
    return true;
  }
  applyFollow();
  applyLeaf();

  const door = {
    object,
    get leaf() { return leaf; },
    centre,
    wallCentre,
    setLeaf(a) { leaf = clamp(a, 0, D.open); applyLeaf(); wake(); },
    swing(to, { duration = 900, ease = EASE.hinge, signal } = {}) {
      const from = leaf;
      const target = clamp(to, 0, D.open);
      if (!scope || duration <= 0) { door.setLeaf(target); return Promise.resolve(); }
      return tween(scope, { duration, ease, signal, onUpdate: (e) => { leaf = from + (target - from) * e; applyLeaf(); } });
    },
    rattle() { rattleT = performance.now(); wake(); },
    /** The doorway's corners in world space (frame front): bottom-left, bottom-right, top-left, top-right. */
    doorway(out = []) {
      sheet.updateWorldMatrix(true, false);
      for (let i = 0; i < 4; i++) {
        out[i] = (out[i] || new THREE.Vector3()).copy(corners[i]).applyMatrix4(sheet.matrixWorld);
      }
      return out;
    },
    normal(out = new THREE.Vector3()) {
      sheet.updateWorldMatrix(true, false);
      return out.set(0, 0, 1).transformDirection(sheet.matrixWorld);
    },
    follow(hinge) { follower = hinge || null; lastV = -1; applyFollow(); applyLeaf(); },
    update() {
      if (disposed) return false;
      let moving = applyFollow();
      moving = applyLeaf() || moving;
      return moving || rattleT >= 0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      object.removeFromParent();
      for (const g of own.geos) g.dispose();
      for (const m of own.mats) m.dispose();
      for (const t of own.texs) t.dispose();
    },
  };
  return door;
}

/**
 * Glue the door to a panel's inner face (default: the inner west wall), `out` from its hinge, `along` it.
 * The wall faces out of the box; it follows that wall's hinge.
 */
export function mountDoor(THREE, box, door, { layer = 2, side = 3, out = 0.03, along = 0 } = {}) {
  const panel = box.panel(layer, side);
  door.object.position.set(along, out, -box.board / 2 - 0.0016);
  panel.add(door.object);
  door.follow(box.walls[layer][side]);
  return door;
}
