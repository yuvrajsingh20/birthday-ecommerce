/**
 * The flip stand (DESIGN §4.7, §6.5): a desk-calendar A-frame of kraft card standing up from the box's
 * inner east panel, the sender's photos hanging from its top edge, bound with three loops of the same
 * red-and-white thread through punched holes. A photo flips over the top on its binding — its back, with
 * the caption written in ballpoint, passes the lens — and lands against the back board.
 *
 *   const stand = await createFlipStand(THREE, kit, { photos: [{ url, caption }], maxSide, scope, fade, onLand, onMove });
 *   mountFlipStand(THREE, box, stand, { layer: 2, side: 1, out: 0.25, along: 0.04, turn });  // glued to a panel
 *   stand.update(dt) -> moving   follows the panel's angle (a V-fold: folded flat while the wall stands,
 *                                upright once it lies open) and runs the flips (fw.keep calls it per frame)
 *
 * Film verbs
 *   stand.drag(p)                p in -1..1: +p lifts the front photo over the top (next), -p brings the last
 *                                flipped photo back over (previous); 0 lets go. The card follows smoothly.
 *   stand.flipTo(i, { fade })    -> Promise: flip until photo i is in front (a 90 ms cascade when several
 *                                cards go), from wherever a drag left the card; resolves when they've landed.
 *                                fade: a 250 ms cross-fade instead (reduced motion; make the stand with fade)
 *   stand.nudge()                the front photo lifts a touch and drops back (a tap on a lone photo)
 *   stand.shrink()               -> Promise: swap every photo texture for a 256 px copy (after the scene)
 *   stand.snapTo(i)              the same state with no animation (settle, a replay)
 * Bench setters (the builder's workbench)
 *   await stand.setPhotos(items) [{ url | preview, caption, status, progress }]: each photo prints onto its
 *                                card top down as it uploads ('processing': a blank card with pencil guides)
 *   stand.showBack(i | null)     hold photo i up over the top, its written back toward the viewer
 * Also: stand.index, stand.count, stand.busy, stand.missing(i), stand.caption(i), stand.frontAnchor /
 * stand.footAnchor / stand.topAnchor (Object3Ds to anchor DOM to), stand.follow(hinge), stand.finish(),
 * stand.onLand = (weight, i) => … (settable), stand.debugState(), stand.dispose() (its own geometry,
 * textures and materials; never the kit's).
 *
 * Units: 1 = 10 cm. Stand-local: origin at the base's centre on the panel face, +y up, +z its front.
 * Every visible random choice comes from `rand` (three/random.js randomFor(gift, ...)).
 */
import { makeCanvas } from '../../three/canvas-tex.js';
import { createPhotoCard } from '../../three/parts/photo.js';
import { twinePlyCanvas } from '../../three/parts/rope.js';
import { makeRandom } from '../../three/random.js';
import { EASE, clamp, lerp, smoothstep, damp } from '../../three/motion.js';

/* ------------------------------------------------------------------ measures (start values, DESIGN §4.7) */
export const STAND = Object.freeze({
  width: 0.48,            // boards (the spec's 0.5, narrowed so the turned stand fits the 0.5-deep panel)
  board: 0.44,            // board length, foot to apex
  lean: (18 * Math.PI) / 180,
  thick: 0.012,           // kraft board
  base: 0.008,            // the base strip (lighter card, glued flat)
  photoWidth: 0.44,
  photoMaxHeight: 0.40,
  strip: 0.044,           // the binding margin above each photo
  rings: [-0.16, 0, 0.16],
  ringR: 0.026,           // the thread loops' radius about the apex
  thread: 0.0055,
  holeR: 0.0105,
  holeY: 0.0175,          // hole centre below a card's top edge
  cardTop: -0.004,        // a card's top edge, relative to the binding axis
  gap: 0.003,             // photos stacked 0.003 apart
  cardThick: 0.0015,
});
const D = STAND.board * Math.sin(STAND.lean);            // feet: ±D from the centre
const APEX = STAND.base + STAND.board * Math.cos(STAND.lean);
const HALF_PI = Math.PI / 2;
const FULL_MS = 640;     // a whole flip (tap, key, auto)
const FINISH_MS = 380;   // past half way it completes (EASE.hinge)
const STAGGER = 90;
const FADE_MS = 250;

/** Regroup a BoxGeometry's six faces into material slots (fewer draw calls); slots[face] = slot. */
function regroup(geo, slots) {
  const idx = geo.index.array;
  const per = new Map();
  for (const g of geo.groups) {
    const m = slots[g.materialIndex];
    if (!per.has(m)) per.set(m, []);
    const list = per.get(m);
    for (let i = g.start; i < g.start + g.count; i++) list.push(idx[i]);
  }
  const out = [];
  geo.clearGroups();
  for (const m of [...per.keys()].sort((a, b) => a - b)) {
    geo.addGroup(out.length, per.get(m).length, m);
    out.push(...per.get(m));
  }
  geo.setIndex(out);
  return geo;
}

/** A kraft board: kraft faces (UVs at the box's print scale: 1 texture per unit), cut-edge sides. */
function boardGeometry(THREE, w, h, d, kraftFaces) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; // px, nx, py, ny, pz, nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
  }
  uv.needsUpdate = true;
  const slots = [1, 1, 1, 1, 1, 1];
  for (const f of kraftFaces) slots[f] = 0;
  return regroup(geo, slots);
}

/**
 * Soft contact shadow under the stand (the low tier has no shadow map; elsewhere it is the paper's own
 * darkening where it meets the panel): black, its alpha falling off outside a rounded rectangle.
 */
function contactCanvas(size = 128) {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const inner = size * 0.3;   // half-size of the solid core
  const soft = size * 0.18;   // falloff width
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = Math.max(0, Math.abs(x + 0.5 - size / 2) - inner);
      const dy = Math.max(0, Math.abs(y + 0.5 - size / 2) - inner);
      const t = Math.min(1, Math.hypot(dx, dy) / soft);
      const a = 1 - t * t * (3 - 2 * t);
      img.data[(y * size + x) * 4 + 3] = Math.round(255 * a);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function createFlipStand(THREE, kit, {
  photos = [], maxSide = 1024, scope = null, fade = false, tier = 'mid', rand = null,
  onLand = null, onMove = null, follow = null, seed = 5,
} = {}) {
  const r = rand || makeRandom(4801 + seed * 17);
  const object = new THREE.Group();
  object.name = 'flip-stand';
  object.visible = !follow;

  /* ---- the card: base strip, two boards hinged at their feet ---- */
  const kraftMats = [kit.kraft, kit.cutEdge];
  const baseGeo = boardGeometry(THREE, STAND.width, STAND.base, 2 * D + STAND.thick, [2, 3]);
  baseGeo.translate(0, STAND.base / 2, 0);
  const base = new THREE.Mesh(baseGeo, kraftMats);
  base.receiveShadow = true;
  base.castShadow = true;
  object.add(base);

  const boardGeo = boardGeometry(THREE, STAND.width, STAND.board, STAND.thick, [4, 5]);
  boardGeo.translate(0, STAND.board / 2, 0);   // the foot at the origin, the top at y = board
  const frontFoot = new THREE.Group();
  const backFoot = new THREE.Group();
  const frontBoard = new THREE.Mesh(boardGeo, kraftMats);
  const backBoard = new THREE.Mesh(boardGeo, kraftMats);
  for (const m of [frontBoard, backBoard]) { m.castShadow = true; m.receiveShadow = true; }
  frontFoot.add(frontBoard);
  backFoot.add(backBoard);
  object.add(frontFoot, backFoot);

  /* ---- the binding: three loops of red-and-white thread round the apex ---- */
  const twine = new THREE.CanvasTexture(twinePlyCanvas({ rand: makeRandom(37 + seed) }));
  twine.colorSpace = THREE.SRGBColorSpace;
  twine.wrapS = twine.wrapT = THREE.RepeatWrapping;
  twine.anisotropy = 4;
  const loopLen = 2 * Math.PI * STAND.ringR;
  twine.repeat.set(Math.max(1, Math.round(loopLen / (STAND.thread * 9))), 1);
  const loops = STAND.rings.map((x) => {
    const pts = [];
    const tilt = r.range(-0.12, 0.12);       // tied by hand: no two loops quite alike
    const squash = r.range(0.9, 1.04);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      pts.push(new THREE.Vector3(x + Math.sin(a) * 0.0035 + tilt * Math.cos(a) * 0.01, Math.cos(a) * STAND.ringR * squash, Math.sin(a) * STAND.ringR));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    return new THREE.TubeGeometry(curve, 28, STAND.thread, 6, true);
  });
  const ringGeo = THREE.mergeGeometries(loops);
  loops.forEach((g) => g.dispose());
  const ringMat = new THREE.MeshStandardMaterial({ map: twine, roughness: 0.85 });
  const rings = new THREE.Mesh(ringGeo, ringMat);
  rings.castShadow = true;
  object.add(rings);

  /* ---- a soft contact shadow round the foot ---- */
  const contactTex = new THREE.CanvasTexture(contactCanvas());
  const contactMat = new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: tier === 'low' ? 0.5 : 0.26 });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(STAND.width * 1.22, (2 * D + STAND.thick) * 1.5), contactMat);
  contact.rotation.x = -HALF_PI;
  contact.position.y = 0.0007;
  contact.renderOrder = 1;
  object.add(contact);

  /* ---- anchors for the DOM (stand-local) ---- */
  const frontAnchor = new THREE.Object3D();
  const footAnchor = new THREE.Object3D();
  const topAnchor = new THREE.Object3D();
  object.add(frontAnchor, footAnchor, topAnchor);
  footAnchor.position.set(0, 0, D + 0.05);
  topAnchor.position.set(0, APEX + STAND.ringR, 0);

  /* ---- the photos ---- */
  // card entry: { card, pivot, key, f (0 front … 1 back), rest (the side it last lay on), anim, dragF, holdF,
  //               opacity, fadeAnim }
  let cards = [];
  let index = 0;
  let erect = -1;            // 0 folded flat … 1 standing
  let follower = follow;
  let lastU = -1;
  const frontTop = new THREE.Vector3();
  const backTop = new THREE.Vector3();
  let beta = STAND.lean;
  let disposed = false;
  let landCb = onLand;
  const wake = () => { if (scope) scope.start(); };
  const BASE_OFF = STAND.thick / 2 + STAND.cardThick / 2 + 0.001;
  const offsetFront = (j) => BASE_OFF + (cards.length - 1 - j) * STAND.gap;
  const offsetBack = (j) => BASE_OFF + j * STAND.gap;
  const cardSeed = () => 1 + Math.floor(r.next() * 1e6);
  const cardOpts = (extra) => ({
    width: STAND.photoWidth,
    maxHeight: STAND.photoMaxHeight,
    maxSide,
    turnBack: true,
    transparent: fade,
    allowMissing: true,
    bind: { strip: STAND.strip, holes: STAND.rings, r: STAND.holeR, y: STAND.holeY },
    ...extra,
  });

  function makeEntry(card, key) {
    const pivot = new THREE.Group();
    pivot.add(card.object);
    object.add(pivot);
    return { card, pivot, key, f: 0, rest: 0, anim: null, dragF: null, holdF: null, opacity: 1, fadeAnim: null };
  }

  /** The boards for a panel angle u (0 wall standing … 1 lying open): feet hinged on the base strip. */
  function setErect(u) {
    const e = smoothstep(0.05, 0.92, u);
    if (Math.abs(e - erect) < 1e-5) return false;
    erect = e;
    beta = lerp(HALF_PI, STAND.lean, e);
    // folded, the back board lies over the front one and its photos
    const lift = (1 - e) * (STAND.thick + STAND.gap * Math.max(1, cards.length) + 0.006);
    frontFoot.position.set(0, STAND.base, D);
    frontFoot.rotation.x = -beta;
    backFoot.position.set(0, STAND.base + lift, -D);
    backFoot.rotation.x = beta;
    frontTop.set(0, STAND.base + STAND.board * Math.cos(beta), D - STAND.board * Math.sin(beta));
    backTop.set(0, STAND.base + lift + STAND.board * Math.cos(beta), -D + STAND.board * Math.sin(beta));
    rings.position.copy(frontTop).lerp(backTop, 0.5);
    rings.visible = e > 0.85;
    contact.scale.setScalar(0.4 + 0.6 * e);
    contactMat.opacity = (tier === 'low' ? 0.5 : 0.26) * e;
    // the photo-centre anchor: on the front board, 0.2 down from the apex, just in front of the stack
    const down = 0.2;
    frontAnchor.position.set(0, frontTop.y - Math.cos(beta) * down + Math.sin(beta) * 0.02, frontTop.z + Math.sin(beta) * down + Math.cos(beta) * 0.02);
    for (let j = 0; j < cards.length; j++) pose(j);
    return true;
  }

  /** Follow the panel's hinge (V-fold): hidden while the wall stands, rising as it falls open. */
  function applyFollow() {
    if (!follower) {
      object.visible = true;
      return setErect(1);
    }
    const u = clamp(follower.rotation.x / HALF_PI, 0, 1);
    if (Math.abs(u - lastU) <= 1e-4) return false;
    lastU = u;
    object.visible = u > 0.03;
    return setErect(u);
  }

  /** Card j at flip f (0 on the front board … 1 on the back board), turning about the binding at the apex. */
  function pose(j) {
    const c = cards[j];
    const f = c.f;
    const k = clamp(f, 0, 1);
    c.pivot.position.lerpVectors(frontTop, backTop, k);
    c.pivot.rotation.x = lerp(-beta, beta - Math.PI * 2, f);
    c.card.object.position.set(0, STAND.cardTop - c.card.height / 2, lerp(offsetFront(j), -offsetBack(j), k));
  }

  function setOpacity(c, a) {
    c.opacity = a;
    c.card.front.opacity = a;
    c.card.back.opacity = a;
    c.card.object.visible = a > 0.002;
  }

  /* ---- animation: wall-clock driven from update(), finished by a timer if frames stop ---- */
  function endAnim(c, snap) {
    const a = c.anim;
    if (!a) return;
    c.anim = null;
    clearTimeout(a.timer);
    if (snap) c.f = a.end;
    if (c.f === 0 || c.f === 1) c.rest = c.f;
    for (const fn of a.done) fn();
  }
  const BOUNCE_MS = 150;
  /** Animate card c's flip toward `to` (lerp by ease); it rests at `end` (default `to`) once landed. */
  function animate(c, to, { duration = FULL_MS, delay = 0, ease = EASE.hinge, land = 0.3, bounce = true, end = to } = {}) {
    if (c.anim) endAnim(c, false);
    c.dragF = null;
    const from = c.f;
    return new Promise((resolve) => {
      if (Math.abs(to - from) < 1e-4 && end === to) { c.f = to; if (to === 0 || to === 1) c.rest = to; resolve(); return; }
      const a = { from, to, end, t0: performance.now() + delay, duration: Math.max(1, duration), ease, land, bounce, landed: false, landAt: 0, timer: 0, done: [resolve] };
      a.timer = setTimeout(() => {
        if (c.anim !== a) return;
        endAnim(c, true);
        const j = cards.indexOf(c);
        if (j >= 0) pose(j);
        if (onMove) onMove();
      }, delay + duration + (bounce ? BOUNCE_MS : 0) + 260);
      c.anim = a;
      wake();
    });
  }
  /** Advance a card's flip; true while it moves or waits for its turn in a cascade (keeps the loop awake). */
  function stepAnim(c, now) {
    const a = c.anim;
    const t = (now - a.t0) / a.duration;
    if (t < 0) return true;
    if (t < 1) { c.f = lerp(a.from, a.to, a.ease(t)); return true; }
    if (!a.landed) {
      a.landed = true;
      a.landAt = now;
      if (a.land && landCb) { try { landCb(a.land, cards.indexOf(c)); } catch (err) { console.error(err); } }
    }
    // it lands on the board (or the stack) and comes up off it a hair once
    const dir = Math.sign(a.to - a.from) || 1;
    const k = a.bounce && Math.abs(a.to - a.from) > 0.2 ? (now - a.landAt) / BOUNCE_MS : 1;
    if (k < 1) { c.f = a.end - dir * 0.016 * Math.sin(Math.PI * k) * (1 - k * 0.4); return true; }
    c.f = a.end;
    endAnim(c, false);
    return true;
  }

  function stepFade(c, now) {
    const a = c.fadeAnim;
    const t = clamp((now - a.t0) / a.duration, 0, 1);
    setOpacity(c, lerp(a.from, a.to, t));
    if (t >= 1) { c.fadeAnim = null; clearTimeout(a.timer); a.resolve(); }
    return true;
  }
  function endFade(c) {
    const a = c.fadeAnim;
    if (!a) return;
    c.fadeAnim = null;
    clearTimeout(a.timer);
    setOpacity(c, a.to);
    a.resolve();
  }
  function fadeTo(c, to, duration = FADE_MS) {
    endFade(c);
    return new Promise((resolve) => {
      const a = { from: c.opacity, to, t0: performance.now(), duration, resolve, timer: 0 };
      a.timer = setTimeout(() => { if (c.fadeAnim === a) endFade(c); }, duration + 240);
      c.fadeAnim = a;
      wake();
    });
  }

  /** Lay every card where `index` says, no motion. */
  function layAll() {
    cards.forEach((c, j) => {
      if (c.anim) endAnim(c, false);
      c.dragF = null;
      c.f = c.holdF != null ? c.holdF : j < index ? 1 : 0;
      if (c.f === 0 || c.f === 1) c.rest = c.f;
      pose(j);
    });
  }

  /** Reduced motion: the old front photo fades off the stack, or the new one fades onto it. Nothing travels. */
  async function crossFade(from, to) {
    const n = cards.length;
    for (const c of cards) { if (c.anim) endAnim(c, false); endFade(c); setOpacity(c, 1); }
    if (from === to) { layAll(); if (onMove) onMove(); wake(); return; }
    const ticket = ++fadeTicket;
    if (to > from) {
      // the cards between go to the back unseen (under the old one); the old one fades off the top
      const old = cards[from];
      cards.forEach((c, j) => { if (j !== from) { c.f = j < to ? 1 : 0; c.rest = c.f; pose(j); } });
      old.f = 0; pose(from);
      await fadeTo(old, 0);
      if (ticket !== fadeTicket) return;
      old.f = 1; old.rest = 1; pose(from);
      setOpacity(old, 1);
    } else {
      // the new one fades in on top; the cards between follow it to the front once it hides them
      const neu = cards[to];
      neu.f = 0; neu.rest = 0; pose(to);
      setOpacity(neu, 0);
      await fadeTo(neu, 1);
      if (ticket !== fadeTicket) return;
      cards.forEach((c, j) => { if (j !== to) { c.f = j < to ? 1 : 0; c.rest = c.f; pose(j); } });
    }
    if (onMove) onMove();
    wake();
  }
  let fadeTicket = 0;

  /**
   * Flip until photo i is in front. Each card that has to change sides goes: the outermost first, 90 ms
   * apart. A card a drag left in the air either completes (it was taken past its own side's half: 380 ms,
   * EASE.hinge) or falls back onto the side it came from (short, eased out).
   */
  function flipTo(i, { fade: useFade = fade, stagger = STAGGER } = {}) {
    const n = cards.length;
    if (!n || disposed) return Promise.resolve();
    const target = clamp(Math.round(i), 0, n - 1);
    const from = index;
    index = target;
    for (const c of cards) { c.dragF = null; c.holdF = null; }
    if (useFade) return crossFade(from, target);
    const jobs = [];
    const order = [];
    for (let j = 0; j < target; j++) order.push(j);              // to the back: front-most first
    for (let j = n - 1; j >= target; j--) order.push(j);         // to the front: back-most first
    let kFwd = 0;
    let kBack = 0;
    for (const j of order) {
      const c = cards[j];
      const to = j < target ? 1 : 0;
      if (c.anim && c.anim.to === to) { jobs.push(new Promise((res) => c.anim.done.push(res))); continue; }
      if (!c.anim && c.f === to) continue;
      const span = Math.abs(to - c.f);
      const inFlight = c.f > 1e-3 && c.f < 1 - 1e-3;
      if (inFlight && c.rest === to) {
        // let go before the top: it falls back onto its own side
        jobs.push(animate(c, to, { duration: 150 + 460 * span, ease: EASE.outCubic, land: span > 0.1 ? 0.18 : 0, bounce: span > 0.25 }));
        continue;
      }
      const duration = inFlight ? (span <= 0.5 ? FINISH_MS : Math.max(FINISH_MS, FULL_MS * span)) : FULL_MS;
      // every card going the same way takes its place in the cascade; one already in the air goes now
      const slot = to === 1 ? kFwd++ : kBack++;
      jobs.push(animate(c, to, { duration, delay: inFlight ? 0 : slot * stagger, ease: EASE.hinge, land: 0.3 }));
    }
    wake();
    return Promise.all(jobs).then(() => {});
  }

  function snapTo(i) {
    const n = cards.length;
    index = n ? clamp(Math.round(i), 0, n - 1) : 0;
    fadeTicket++;
    cards.forEach((c) => { c.holdF = null; endFade(c); setOpacity(c, 1); });
    layAll();
    if (onMove) onMove();
    wake();
  }

  /* ---- photos in ---- */
  cards = await Promise.all(photos.slice(0, 5).map((p) => {
    const sd = cardSeed();
    return createPhotoCard(THREE, cardOpts({ url: p.url || null, caption: p.caption || '', seed: sd })).then((card) => makeEntry(card, p.url || ''));
  }));
  erect = -1;
  applyFollow();
  snapTo(0);

  /* ---- bench: photos printing onto their cards as they upload ---- */
  let setTicket = 0;
  async function setPhotos(items = []) {
    const ticket = ++setTicket;
    const list = (items || []).slice(0, 5).map((it) => ({
      src: (it && (it.preview || it.url)) || '',
      caption: (it && it.caption) || '',
      printed: !it ? 0 : it.status === 'uploading' ? clamp(Number(it.progress) || 0, 0, 1)
        : (it.status === 'done' || (!it.status && (it.url || it.preview))) ? 1 : 0,
    }));
    const kept = new Set();
    const next = [];
    for (const it of list) {
      let e = cards.find((c) => c.key && c.key === it.src && !kept.has(c) && !c.card.shrunk); // a shrunk print can't be repainted
      if (e) {
        e.card.setPrinted(it.printed);
        await e.card.setCaption(it.caption);
      } else {
        const card = await createPhotoCard(THREE, cardOpts({ url: it.src || null, caption: it.caption, printed: it.printed, keepSource: true, seed: cardSeed() }));
        e = makeEntry(card, it.src);
        e.fresh = true;
      }
      kept.add(e);
      next.push(e);
      if (ticket !== setTicket || disposed) break;
    }
    if (ticket !== setTicket || disposed) {
      for (const e of next) if (e.fresh) { e.pivot.removeFromParent(); e.card.dispose(); }
      return;
    }
    for (const c of cards) if (!kept.has(c)) { if (c.anim) endAnim(c, true); endFade(c); c.pivot.removeFromParent(); c.card.dispose(); }
    for (const e of next) delete e.fresh;
    cards = next;
    const at = index;
    erect = -1;
    lastU = -1;
    applyFollow();
    snapTo(Math.min(at, Math.max(0, cards.length - 1)));
  }

  /** Bench: hold photo i up over the top, its written back toward the viewer (null: let it down again). */
  function showBack(i) {
    if (i == null || !cards[i]) {
      if (!cards.some((c) => c.holdF != null)) return Promise.resolve();
      for (const c of cards) c.holdF = null;
      return flipTo(index);
    }
    if (index !== i) snapTo(i);
    cards.forEach((c, j) => { c.holdF = j === i ? 0.56 : null; });
    wake();
    return Promise.resolve();
  }

  const stand = {
    object,
    frontAnchor,
    footAnchor,
    topAnchor,
    get index() { return index; },
    get count() { return cards.length; },
    get busy() { return cards.some((c) => c.anim || c.fadeAnim || c.dragF != null); },
    get erect() { return Math.max(0, erect); },
    missing: (i) => !!(cards[i] && cards[i].card.missing),
    caption: (i) => (cards[i] ? cards[i].card.caption : ''),
    cardSize: (i) => (cards[i] ? { width: cards[i].card.width, height: cards[i].card.height } : null),
    setScope(s) { scope = s; },
    /** (weight, i) => …: a card touched down (sound, haptics). Settable: the film sets it per scene. */
    get onLand() { return landCb; },
    set onLand(fn) { landCb = typeof fn === 'function' ? fn : null; },
    follow(hinge) { follower = hinge || null; lastU = -1; erect = -1; applyFollow(); },
    /**
     * p in -1..1 (+ next, − previous; 0 lets go). Returns the p the card really follows: 0 where there is
     * nothing to bring over (the last photo only lifts a little against the finger, the first one shivers).
     */
    drag(p) {
      const n = cards.length;
      if (!n || fade) return 0;
      const v = clamp(Number(p) || 0, -1, 1);
      for (const c of cards) c.dragF = null;
      if (v === 0) return 0;
      let c;
      let f;
      let real = v;
      if (v > 0) {
        c = cards[index];
        if (index < n - 1) f = v;
        else { f = 0.14 * (v / (1 + v)); real = 0; }
      } else if (index > 0) {
        c = cards[index - 1];
        f = 1 + v;
      } else {
        c = cards[index];
        f = 0.05 * (-v / (1 - v));
        real = 0;
      }
      if (c.anim) endAnim(c, false);
      c.dragF = f;
      wake();
      return real;
    },
    flipTo,
    /** A dragged card goes back where it belongs; the photo in front stays. */
    settleDrag: () => flipTo(index),
    snapTo,
    /** A lone photo touched: it lifts on its binding and drops back. */
    nudge() {
      const c = cards[index];
      if (!c || c.anim || fade) return Promise.resolve();
      const lift = (t) => Math.sin(Math.PI * Math.min(1, t * 1.15)) * (t < 0.87 ? 1 : 0);
      return animate(c, 0.055, { duration: 420, ease: lift, land: 0.15, bounce: false, end: 0 });
    },
    async shrink() {
      for (const c of cards) c.card.shrink(256);
    },
    setPhotos,
    showBack,
    /** For tests and look-dev: where every card is (f 0 front … 1 back), its last side, its opacity. */
    debugState: () => ({ index, erect, visible: object.visible, cards: cards.map((c) => ({ f: c.f, rest: c.rest, opacity: c.opacity, anim: !!c.anim, drag: c.dragF, hold: c.holdF, missing: c.card.missing })) }),
    /** Complete every running flip, fade and drag now (a scene torn down mid-flip). */
    finish() {
      fadeTicket++;
      for (const c of cards) { if (c.anim) endAnim(c, true); endFade(c); setOpacity(c, 1); c.dragF = null; }
      layAll();
      if (onMove) onMove();
    },
    update(dt = 0) {
      if (disposed) return false;
      let moving = applyFollow();
      const now = performance.now();
      for (let j = 0; j < cards.length; j++) {
        const c = cards[j];
        const before = c.f;
        if (c.anim) moving = stepAnim(c, now) || moving;
        else if (c.dragF != null || c.holdF != null) {
          const goal = c.dragF != null ? c.dragF : c.holdF;
          c.f = Math.abs(goal - c.f) < 2e-4 ? goal : damp(c.f, goal, 22, Math.max(dt, 1 / 120));
          if (c.f !== goal) moving = true;
        }
        if (c.fadeAnim) moving = stepFade(c, now) || moving;
        if (c.f !== before) { pose(j); moving = true; }
      }
      if (moving && onMove) onMove();
      return moving;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const c of cards) { if (c.anim) endAnim(c, true); endFade(c); c.card.dispose(); }
      cards = [];
      baseGeo.dispose();
      boardGeo.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      twine.dispose();
      contact.geometry.dispose();
      contactMat.dispose();
      contactTex.dispose();
      object.removeFromParent();
    },
  };
  return stand;
}

/**
 * Glue the stand to a box panel's inner face (box/rig.js): panel-local x runs along the hinge, y from the
 * hinge outward, the inner face at z = -board/2. `out` = distance from the hinge, `along` = toward the
 * box's front (panel -x for the east wall), `turn` = the stand's front turned from the panel's outward
 * axis toward the box's front (radians). The stand then follows that wall's hinge (a V-fold pop-up).
 */
export function mountFlipStand(THREE, box, stand, { layer = 2, side = 1, out = 0.25, along = 0.04, turn = (35 * Math.PI) / 180 } = {}) {
  const panel = box.panel(layer, side);
  const Z = new THREE.Vector3(-Math.sin(turn), Math.cos(turn), 0);
  const Y = new THREE.Vector3(0, 0, -1);
  const X = new THREE.Vector3().crossVectors(Y, Z);
  stand.object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  stand.object.position.set(-along, out, -box.board / 2);
  panel.add(stand.object);
  stand.follow(box.walls[layer][side]);
  return stand;
}

/**
 * A bare panel (its scene can't play: no photos): rag with a dabu border printed round it, so the
 * finale's open cross never shows a blank wall (DESIGN §4.0). One plane on the panel's inner face; the
 * dabu print is the kit's (shared, never freed here), the border mask is this part's own.
 */
export function createBarePrint(THREE, kit, box, { layer = 2, side = 1, band = 0.032, inset = 0.026 } = {}) {
  const hinge = box.walls[layer][side];
  const { width: w, height: hgt } = hinge.userData;
  const S = 512;
  const H = Math.round((S * hgt) / w);
  const { canvas, ctx } = makeCanvas(S, H);
  const px = S / w;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, S, H);
  ctx.fillStyle = '#fff';
  const o = inset * px;
  const b = band * px;
  ctx.fillRect(o, o, S - o * 2, H - o * 2);
  ctx.fillStyle = '#000';
  ctx.fillRect(o + b, o + b, S - (o + b) * 2, H - (o + b) * 2);
  const mask = new THREE.CanvasTexture(canvas);
  mask.channel = 1;
  const geo = new THREE.PlaneGeometry(w, hgt);
  const uv = geo.attributes.uv;
  geo.setAttribute('uv1', uv.clone());
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * hgt); // the print at the lid's scale
  uv.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: kit.dabu.map, alphaMap: mask, alphaTest: 0.5, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, envMap: kit.env, envMapIntensity: 0.12 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  // on the inner face (panel-local z = -board/2), facing out of it
  mesh.rotation.y = Math.PI;
  mesh.position.set(0, hgt / 2, -box.board / 2 - 0.0004);
  box.panel(layer, side).add(mesh);
  return {
    object: mesh,
    update: () => false,
    dispose() { geo.dispose(); mat.dispose(); mask.dispose(); mesh.removeFromParent(); },
  };
}
