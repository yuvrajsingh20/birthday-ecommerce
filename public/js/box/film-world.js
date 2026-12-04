/**
 * The film-lifetime box world: ONE per visit, from the lock screen to the finale, so the box never
 * cuts away. It owns the room (world.js), the box (rig.js), the string (thread.js), the lid label and
 * the 'from' tag (label.js), the brass lock, the camera rig (frame.js), and every part a scene adds
 * (the cake, balloons, photo card, letter...): parts stay, so the finale can show everything at once.
 *
 *   const fw = await createFilmWorld(stage, gift, { lang, set });   // stage: three/stage.js stage
 *     set: 'room' (film, lock, gate) | 'bench' (the builder's workbench: cutting mat, daylight)
 *   fw.THREE, fw.world, fw.box, fw.tie, fw.label, fw.tag, fw.lock, fw.camera, fw.rig, fw.parts
 *   fw.state                         'closed' | 'unlocked' | 'lidoff' | 'open1' | 'open2' (outer/middle walls)
 *   await fw.catchUp(sceneId)        put every earlier 3D scene's parts in their finished state
 *   fw.markDone(sceneId)
 *   fw.frame(shot, { duration, cut }) -> Promise   camera move (frame.js shot: center, radius, dir, safe)
 *   fw.setLang(lang)                 repaint the label's/tag's UI words (names are never translated)
 *   await fw.dropLock()              after lock.open(): the lock slides down the string and lands on the
 *                                    table, where it stays for the whole film (state -> 'unlocked')
 *   fw.setGift(gift)                 the full gift after the PIN (the lock screen only knows the public
 *                                    meta: names + PIN length); repaints the label's age stamp
 *   fw.dispose()
 *
 * Scenes: `registerScene(id, { settle(fw, gift) })` at import time. settle() builds the scene's parts
 * in their finished state without animation (used when a later scene starts first: dev harness,
 * a classic fallback mid-film, a replay that starts later). Scenes add parts with fw.keep(name, obj).
 * Scenes never call scope.view(): the film world owns the view and keeps drawing between scenes.
 */
import { createWorld } from './world.js';
import { createBox } from './rig.js';
import { createTie } from './thread.js';
import { createLabel, createTag } from './label.js';
import { createCameraRig } from './frame.js';
import { createLidExtras } from './lid.js';
import { createNumberLock } from '../three/parts/numlock.js';
import { prefersReducedMotion, vibrate } from '../core/dom.js';
import * as audio from '../core/audio.js';
import { tween, EASE } from '../three/motion.js';
import { register, tIn } from '../core/i18n.js';
import boxStrings from '../i18n/box.js';

register(boxStrings);

/** The scenes in film order (kept in step with film/scenes/index.js SCENE_IDS). */
export const ORDER = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'video', 'fireworks', 'finale'];

/**
 * Where things come to rest on the table once scene 1 has played (box space: the box sits at the
 * origin; x right, z toward the camera). The walls fall outward in scene 2 as a cross (|x| < 0.5 strips
 * out to about 1.6), so everything left behind lies in the free corners. One layout for every scene's
 * settle(), ensureState() and the finale overview: import it, never copy the numbers.
 */
export const TABLE = Object.freeze({
  lid: Object.freeze({ x: -1.3, z: 1.1, yaw: 0.1 }),        // front-left, lying lining-up
  heap: Object.freeze({ x: 0.88, z: 0.78 }),                 // the string, front-right
  tab: Object.freeze({ x: 1.12, z: 1.02, yaw: -0.5 }),
  lock: Object.freeze({ x: 0.66, z: 1.12, yaw: 0.55 }),      // lying open on its back
  butter: Object.freeze({ x: 0.12, z: 1.84, yaw: 0.42 }),    // lid-photo's butter paper, in front of the box
});

const registry = new Map();
/**
 * Called by each 3D scene module at import time.
 *   settle(fw, gift)      the scene's parts in their finished state (it played, or would have)
 *   settleBare(fw, gift)  the scene can't play for this gift (no reasons / no photos): open its wall
 *                         bare, so the finale still shows a full cross
 *   plays(gift)           optional: same rule as the scene's shouldPlay (default: true)
 */
export function registerScene(id, { settle, settleBare, plays } = {}) {
  registry.set(id, { settle: settle || null, settleBare: settleBare || null, plays: plays || null });
}

/** The words printed on the box, in one language (i18n/box.js). */
function wordsFor(lang) {
  const l = lang === 'hi' ? 'hi' : 'en';
  return {
    for: tIn(l, 'box.for'),
    forPos: l === 'hi' ? 'after' : 'before',
    turning: (n) => tIn(l, 'box.turning', { n }),
    from: (name) => tIn(l, 'box.from', { name }),
    aka: (pet) => tIn(l, 'box.aka', { pet }),
  };
}

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

export async function createFilmWorld(stage, gift, { lang = 'en', set = 'room' } = {}) {
  const scope = stage.scope();            // long-lived: never ended until dispose()
  const THREE = scope.THREE;
  const world = createWorld(THREE, scope.renderer, { tier: stage.tier, set });
  const { scene, camera, kit } = world;
  // The kit (shared materials) lives as long as the stage, across worlds (replay, bench -> preview).
  if (!kit._stageTracked) { stage.track(kit); kit._stageTracked = true; }
  const rig = createCameraRig(THREE, camera, { getSize: () => scope.size });
  const reduced = prefersReducedMotion();

  const box = createBox(THREE, kit);
  scene.add(box.object);
  const tie = createTie(THREE, box, { crossX: 0.22, crossZ: -0.2 });
  box.object.add(tie.object);

  let words = wordsFor(lang);
  const label = await createLabel(THREE, kit, {
    name: gift.recipient || '',
    forLine: words.for,
    forPos: words.forPos,
    stamp: gift.age ? words.turning(gift.age) : '',
    width: 0.56,
    depth: 0.32,
  });
  label.object.position.set(-0.17, box.lidTop + 0.0015, 0.2);
  label.object.rotation.y = 0.025;
  box.lid.add(label.object);
  label.object.position.y -= box.lid.position.y; // lid-local

  const tag = await createTag(THREE, kit, { text: words.from(firstName(gift.sender)) });
  tag.object.position.set(0.37, box.lidTop + 0.004 - box.lid.position.y, 0.06);
  tag.object.rotation.set(0, -1.25, 0.04);
  box.lid.add(tag.object);

  const lock = await createNumberLock(THREE, {
    digits: gift.pinLength === 6 ? 6 : 4,
    envMap: kit.env,
    seed: 3,
    onClick: () => audio.sfx('ratchet'),
    onClunk: (open) => { audio.sfx('clunk', { open }); vibrate(open ? 14 : [18, 30, 18]); },
  });
  lock.object.scale.setScalar(0.3);
  lock.object.position.set(tie.frontDrop.x + 0.01, box.lidTop - 0.255, box.lidSize / 2 + 0.06);
  lock.object.rotation.set(-0.1, 0.02, 0.05);
  scene.add(lock.object);

  // The stage sleeps when nothing moves (battery): anything that starts a movement wakes it first.
  const wake = () => scope.start();
  const wrap = (obj, names) => {
    for (const n of names) {
      const fn = obj[n];
      if (typeof fn === 'function') obj[n] = (...args) => { wake(); return fn.apply(obj, args); };
    }
  };
  wrap(lock, ['setDigit', 'setDigits', 'reset', 'jerk', 'open', 'snap']);
  wrap(box, ['drop', 'raise', 'setOpen']);
  wrap(world, ['setTime', 'setWindow']);

  const parts = {};
  const done = new Set();
  let filmIds = null; // the scene ids this film contains (video OR fireworks, never both)
  let state = 'closed';

  // Exterior extras show from the lock screen on (from flags only, before the PIN): the gold-foil name
  // and the lid's photo window under butter paper (blank rag until the photo is known after the PIN).
  async function ensureLidExtras() {
    const flags = gift.addOns || {};
    if (!flags['gold-foil-name'] && !flags['lid-photo']) return parts.lid || null;
    let lx = parts.lid;
    if (!lx) {
      lx = createLidExtras(THREE, kit, { box, label, tier: stage.tier, seed: 3 });
      box.lid.add(lx.object);
      parts.lid = lx;
    }
    try {
      if (flags['gold-foil-name'] && !lx.foilOn) await lx.foil(true);
      if (flags['lid-photo']) {
        lx.windowOn(true);
        const url = gift.photos && gift.photos[0] && gift.photos[0].url;
        if (url && lx.photoUrl !== url) await lx.windowPhoto(url);
      }
    } catch (err) { console.error('[world] lid extras', err); }
    return lx;
  }
  await ensureLidExtras();
  let disposed = false;

  scope.view(scene, camera);
  rig.frame({ center: new THREE.Vector3(0.05, 0.72, 0.12), radius: 0.95, dir: new THREE.Vector3(0.3, 0.75, 0.8) }, { cut: true });
  scope.onFrame((dt) => {
    let moving = world.update(dt);
    moving = rig.update(dt, scope.size) || moving;
    world.fogFor(rig.distance);
    moving = lock.update(dt) || moving;
    moving = box.update(dt) || moving;
    for (const p of Object.values(parts)) if (p && typeof p.update === 'function') moving = p.update(dt) || moving;
    return moving;
  });
  scope.start();

  const fw = {
    THREE,
    stage,
    scope,
    world,
    kit,
    scene,
    camera,
    rig,
    box,
    tie,
    label,
    tag,
    lock,
    parts,
    gift,
    reduced,
    get state() { return state; },
    set state(v) { state = v; },
    get lang() { return lang; },
    set,
    /** Exterior add-on flags (booleans only; safe before the PIN): e.g. { 'gold-foil-name': true }. */
    get exterior() {
      const a = gift.addOns || {};
      return { 'gold-foil-name': !!a['gold-foil-name'], 'lid-photo': !!a['lid-photo'] };
    },
    roomColor: () => world.roomColor(),
    /** Compile every material in the scene now (call in preloads/the gate, so nothing stalls later). */
    precompile() {
      try {
        const r = scope.renderer;
        // compileAsync only helps (and only stays quiet) with parallel shader compilation
        if (r.compileAsync && r.extensions && r.extensions.has('KHR_parallel_shader_compile')) return r.compileAsync(scene, camera).catch(() => {});
        r.compile(scene, camera);
      } catch { /* best effort */ }
      return Promise.resolve();
    },
    /** A shadow caster moved this frame (shadows update automatically today; keep calling it). */
    shadowDirty() { scope.renderer.shadowMap.needsUpdate = true; wake(); },
    /** Keep a part in the world for the rest of the film (and dispose it with the world). */
    keep(name, part) {
      wake();
      if (parts[name] && parts[name] !== part && parts[name].object) {
        parts[name].object.removeFromParent();
      }
      parts[name] = part;
      if (part && part.object && !part.object.parent) scene.add(part.object);
      // a part added in the dark (or at night) takes the room's current reflection level
      if (part && part.object && world.applyEnv) world.applyEnv(part.object);
      return part;
    },
    frame(shot, opts = {}) {
      wake();
      return rig.frame(shot, { ...opts, cut: opts.cut || reduced });
    },
    /** Wake the loop after changing something yourself (a part's state, a material). */
    wake,
    markDone(id) { done.add(id); },
    /**
     * A guard after catchUp(): make sure the box is at least in this state, snapping (no animation)
     * whatever an earlier scene's settle() didn't do. lidOff: the lid lies lining-up front-left, the
     * string is gone, the lock lies open; open: outer/middle wall layers [0, 1] flat; inner: inner wall
     * sides (0 front, 1 right, 2 back, 3 left) already folded down.
     */
    ensureState({ lidOff = false, open = [], inner = [] } = {}) {
      if (lidOff) {
        if (state === 'closed') fw.unlockNow();
        const lid = box.lid;
        if (lid.position.distanceTo(box.lidRest.position) < 0.01) {
          // the same pose scene 1 lands it in (scenes3d/archery.js LANDING.lid): yaw 0.1 after the flip
          lid.position.set(TABLE.lid.x, box.lidSkirt, TABLE.lid.z);
          lid.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), TABLE.lid.yaw)
            .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));
        }
        tie.setVisible(false);
        // the lock lies where unlockNow()/dropLock() left it, inside the front wall's landing zone:
        // put it where scene 1's string drags it (scenes3d/archery.js LANDING.lock), clear of the walls
        // (idempotent: a lock already at that spot is left alone, and the pose is set, not added to)
        const lo = lock.object;
        const atSpot = Math.hypot(lo.position.x - TABLE.lock.x, lo.position.z - TABLE.lock.z) < 0.05;
        if (!atSpot && Math.abs(lo.position.x) < 0.68 && lo.position.z > 0.32 && lo.position.z < 1.68) {
          lo.position.set(TABLE.lock.x, 0.055, TABLE.lock.z);
          lo.quaternion.setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.06, 0, 0.25))
            .premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), TABLE.lock.yaw));
        }
        if (state === 'closed' || state === 'unlocked') state = 'lidoff';
      }
      for (const L of open) if (box.walls[L] && box.walls[L][0].rotation.x < Math.PI / 2 - 0.01) box.setOpen(L, 1);
      for (const side of inner) { const w = box.walls[2][side]; if (w && w.rotation.x < Math.PI / 2 - 0.01) w.rotation.x = Math.PI / 2; }
      wake();
    },
    /** The player tells the world which scenes this film has (catchUp settles only those). */
    setFilm(ids) { filmIds = new Set(ids); },
    isDone(id) { return done.has(id); },
    /** Settle every earlier scene that hasn't played (in film order), so `id` starts from the right state. */
    async catchUp(id) {
      const idx = ORDER.indexOf(id);
      // A film that starts later than scene 1 (the dev harness's scene=X, a replay from a later scene)
      // still needs everything before its first scene settled: only ids missing AFTER it are skipped.
      let first = 0;
      if (filmIds) {
        const idxs = [...filmIds].map((x) => ORDER.indexOf(x)).filter((i) => i >= 0);
        if (idxs.length) first = Math.min(...idxs);
      }
      for (let i = 0; i < idx; i++) {
        const prev = ORDER[i];
        if (done.has(prev)) continue;
        if (filmIds && !filmIds.has(prev) && i > first) { done.add(prev); continue; }
        let reg = registry.get(prev);
        if (!reg) {
          // Not loaded in this film (the dev harness, a classic fallback): its 3D module registers its
          // settle() when imported. A scene with no 3D module yet is simply skipped.
          try { await import(`../film/scenes3d/${prev}.js`); } catch { /* none */ }
          reg = registry.get(prev);
        }
        if (reg) {
          const plays = reg.plays ? reg.plays(gift) : true;
          const fn = plays ? reg.settle : reg.settleBare;
          if (fn) { try { await fn(fw, gift); } catch (err) { console.error(`[world] settle ${prev} failed`, err); } }
        }
        done.add(prev);
      }
    },
    /** Already unlocked (the creator re-watching, a remembered PIN): the lock lies open on the table. */
    unlockNow() {
      const o = lock.object;
      lock.snap({ open: true });
      o.rotation.set(-Math.PI / 2 + 0.06, 0, 0.25);
      o.position.set(tie.frontDrop.x + 0.01, 0.055, box.lidSize / 2 + 0.3);
      state = 'unlocked';
      scope.renderOnce();
    },
    async dropLock() {
      const o = lock.object;
      const from = o.position.clone();
      const rx = o.rotation.x;
      const rz = o.rotation.z;
      const standY = 0.16;   // body resting on the table, still upright against the box
      const lieY = 0.055;    // lying on its back
      if (!reduced) {
        // down the string, gathering speed
        await tween(scope, { duration: 520, ease: EASE.inCubic, onUpdate: (e) => { o.position.y = from.y + (standY - from.y) * e; } });
        audio.sfx('thud');
        vibrate(16);
      }
      // tips forward onto its back, a small bounce, dials facing up
      await tween(scope, {
        duration: reduced ? 0 : 520,
        ease: EASE.settle,
        onUpdate: (e) => {
          o.rotation.x = rx + (-Math.PI / 2 + 0.06 - rx) * e;
          o.rotation.z = rz + (0.25 - rz) * e;
          o.position.y = standY + (lieY - standY) * e;
          o.position.z = from.z + 0.24 * e;
        },
      });
      if (!reduced) audio.sfx('slap', { weight: 0.3 });
      state = 'unlocked';
    },
    async setGift(next) {
      if (!next) return;
      fw.gift = gift = { ...gift, ...next };
      await label.repaint({ name: gift.recipient || '', stamp: gift.age ? words.turning(gift.age) : '' });
      await ensureLidExtras(); // the photo shows faintly through the butter paper now
      if (parts.lid && parts.lid.foilOn && parts.lid.refreshFoil) { try { await parts.lid.refreshFoil(); } catch { /* keep the old decal */ } }
      scope.renderOnce();
    },
    async setLang(next) {
      lang = next === 'hi' ? 'hi' : 'en';
      words = wordsFor(lang);
      await label.repaint({ forLine: words.for, forPos: words.forPos, stamp: gift.age ? words.turning(gift.age) : '' });
      await tag.repaint({ text: words.from(firstName(gift.sender)) });
      scope.renderOnce();
    },
    renderOnce: () => scope.renderOnce(),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const p of Object.values(parts)) { try { if (p && p.dispose) p.dispose(); } catch { /* ignore */ } }
      label.dispose();
      tag.dispose();
      tie.dispose();
      scope.end();
      world.dispose();
    },
  };
  return fw;
}
