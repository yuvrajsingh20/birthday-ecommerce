/**
 * Scene 2 in 3D: "The bloom" (scene id: tree, verb: watch-bloom-tap). Spec §4.4.
 *
 * The lidless box opens itself. The light goes golden and low; the window's lattice fades as the four
 * outer kraft walls fall in a 90 ms cascade (slap on each landing), showing their dabu insides; then the
 * four jaali walls fall slowly (gravity 14, damping 1.4), the golden light through their lattice sliding
 * over the inner walls. On the far end of the middle north panel the recipient's first name, die-cut in
 * sindoor card, rises with its panel (a V-fold) and stands upright as the panel lands. A rag strip at the
 * lower left: "Happy Birthday, {name}" and the age line. Tap to go on; an early tap fast-forwards (the
 * walls and the pop-up snap to their final state).
 *
 * The pop-up is not seen before its wall moves (it would give the name away inside the open box while
 * the lid hops off): it shows as the jaali walls start to fall, and the camera leans in, low, onto the
 * north panel to watch it stand up; once the strip is in, it eases back to the whole open box.
 *
 * Reduced motion: a veil from the lidless closed box to the fully open box, the name standing.
 * Low tier (no shadow map): a pre-blurred lattice decal (dark, at most 35 %) fades in on the inner floor
 * as the jaali walls land, and fades with the golden light when a later scene changes the light; the
 * name's own shadow is baked onto its panel (popup.bakeShadow), so the letters still read as standing.
 *
 * Lasting parts (fw.keep): 'popup' (the name pop-up, a child of the middle north panel), 'lattice' (low).
 * settle(fw, gift): outer + middle walls open, pop-up standing, window lattice 0, time golden.
 */
import { h, prefersReducedMotion } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import classicStrings from '../../i18n/scenes/tree.js';
import strings from '../../i18n/scenes3d/tree.js';
import { registerScene } from '../../box/film-world.js';
import { createPopup } from '../../box/parts/popup.js';
import { jaaliMask } from '../../box/tex.js';
import { makeCanvas } from '../../three/canvas-tex.js';
import { tween, EASE, clamp, damp } from '../../three/motion.js';
import { haptic } from '../../core/haptics.js';
import { settleArchery, framePace } from './archery.js';

register(classicStrings);
register(strings);

// The open box once the strip is in (spec start: the open cross, centre (0, 0.35, 0), radius 1.55, dir
// (0.35, 0.85, 0.65)), drawn in toward the north panel so the standing name still reads at phone size.
const SHOT = {
  portrait: { center: [0, 0.25, -0.45], radius: 1.05, dir: [0.3, 0.75, 0.6] },
  wide: { center: [0.04, 0.32, -0.25], radius: 1.32, dir: [0.35, 0.8, 0.63] },
};
// Leaning in to look, lower, onto the far end of the north panel where the name stands up (its base
// lies about 1.08 behind the box's centre once the jaali wall is down), over the inner walls.
const LEAN = {
  portrait: { center: [0.02, 0.2, -1.0], radius: 0.55, dir: [0.24, 0.7, 0.67] },
  wide: { center: [0.04, 0.2, -0.95], radius: 0.6, dir: [0.3, 0.64, 0.7] },
};
const POP_AT = 0.62;        // the pop-up's base line, from the middle north panel's hinge (spec 0.62–0.85)
const GOLDEN_DIR = [-3.6, 1.6, 1.6];

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';
const lowTier = (fw) => !(fw.scope && fw.scope.knobs && fw.scope.knobs.shadows);
const lidOn = (fw) => fw.state === 'closed' || fw.state === 'unlocked';
const middleOpen = (fw) => fw.box.walls[1][2].rotation.x > 0.05;

/** The name pop-up, made once per world (preload, play and settle may all ask for it). */
const popups = new WeakMap();
function ensurePopup(fw, gift) {
  if (fw.parts.popup) return Promise.resolve(fw.parts.popup);
  if (!popups.has(fw)) {
    popups.set(fw, (async () => {
      const name = firstName(gift && gift.recipient);
      if (!name) return null;
      const hinge = fw.box.walls[1][2];
      const pop = await createPopup(fw.THREE, fw.kit, { name, height: 0.22, maxWidth: 0.78, follow: hinge });
      // glued along its base to the panel's inner face. It stays unseen while its wall stands (from the
      // front, over the open box, it would give the name away before it stands up): play() shows it as
      // the jaali walls start to fall, settle() once they lie open.
      pop.object.position.set(0, POP_AT, -fw.box.board / 2 - 0.0016);
      pop.object.visible = middleOpen(fw);
      fw.box.panel(1, 2).add(pop.object);
      if (lowTier(fw)) {
        // no shadow map: the letters' shadow is baked onto the panel, following the key light
        const key = fw.world.lights.key;
        const dir = new fw.THREE.Vector3();
        pop.bakeShadow(() => dir.subVectors(key.target.position, key.position), { strength: 0.42, level: () => key.intensity / 2.4 });
      }
      fw.keep('popup', pop);
      return pop;
    })().catch((err) => { console.error('[tree3d] pop-up', err); popups.delete(fw); return null; }));
  }
  return popups.get(fw);
}

/**
 * Low tier: the golden light's lattice, baked: a soft dark khatam pattern on the inner floor. Its
 * strength follows how golden the key light is, so it fades with the light when a later scene changes it.
 */
function createLatticeDecal(fw) {
  const T = fw.THREE;
  const box = fw.box;
  const inset = 2 * (box.board + 0.012) + box.board;   // inside the inner walls
  const side = box.size - inset * 2 - 0.004;
  const S = 256;
  const src = jaaliMask(S, S, { cells: 5, border: 0.1 });
  const { canvas, ctx } = makeCanvas(S);
  ctx.filter = 'blur(5px)';
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.NoColorSpace;
  const geo = new T.PlaneGeometry(side, side);
  geo.rotateX(-Math.PI / 2);
  const mat = new T.MeshBasicMaterial({ color: '#1b0f07', alphaMap: tex, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new T.Mesh(geo, mat);
  mesh.position.set(0, box.board + 0.0016, 0);
  mesh.rotation.y = 0.18;      // the low sun comes in from the front left, the pattern skews with it
  mesh.renderOrder = 1;
  mesh.visible = false;
  const golden = new T.Vector3(...GOLDEN_DIR).normalize();
  const dir = new T.Vector3();
  let amount = 0;             // how far it has faded in (the jaali walls landing)
  let goal = 0;
  let shown = -1;
  return {
    object: mesh,
    set(v, { now = false } = {}) { goal = clamp(v); if (now) amount = goal; },
    update(dt) {
      amount = damp(amount, goal, 3.5, dt || 0.016);
      if (Math.abs(amount - goal) < 0.003) amount = goal;
      const key = fw.world.lights.key;
      dir.copy(key.position).normalize();
      const g = clamp((dir.dot(golden) - 0.9) / 0.09);
      const o = 0.35 * amount * g;
      if (Math.abs(o - shown) < 0.002) return amount !== goal;
      shown = o;
      mat.opacity = o;
      mesh.visible = o > 0.003;
      return true;
    },
    dispose() { tex.dispose(); geo.dispose(); mat.dispose(); },
  };
}
function ensureDecal(fw) {
  if (!lowTier(fw)) return null;
  return fw.parts.lattice || fw.keep('lattice', createLatticeDecal(fw));
}

/** Scene 2 finished, without animation. */
async function settleTree(fw, gift) {
  if (lidOn(fw)) await settleArchery(fw, gift);
  const pop = await ensurePopup(fw, gift);
  fw.box.setOpen(0, 1);
  fw.box.setOpen(1, 1);
  if (pop) { pop.setAngle(Math.PI / 2); pop.object.visible = true; }
  fw.world.setWindow(0);
  fw.world.setTime('golden', { duration: 0 });
  const decal = ensureDecal(fw);
  if (decal) decal.set(1, { now: true });
  fw.state = 'open2';
  fw.shadowDirty();
  fw.renderOnce();
}

registerScene('tree', { settle: settleTree, plays: () => true });

export default {
  id: 'tree',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    // Build the pop-up now (unseen, flat against its wall) and compile it, but only while a 3D scene is
    // up: asking for the world marks the film .has-3d, which would fade the box in under a classic
    // scene 1. A 3D scene 1 with no world from the lock screen yet (the dev harness) asks for it in its
    // first moments, so look once more a little later.
    if (!ctx || typeof ctx.world !== 'function') return;
    const is3d = () => !!document.querySelector('.film.has-3d');
    const warm = () => ctx.world().then((fw) => ensurePopup(fw, ctx.gift || gift).then((pop) => {
      // without parallel compile, three compiles synchronously (and warns): it would stall scene 1
      // as much as it saves later, so leave it to the first frame
      const r = fw.scope && fw.scope.renderer;
      if (!pop || !(r && r.extensions && r.extensions.has('KHR_parallel_shader_compile'))) return;
      const was = pop.object.visible;
      pop.object.visible = true;          // compile() only looks at visible things
      fw.precompile();
      pop.object.visible = was;
    })).catch(() => {});
    if (is3d()) warm();
    else ctx.sleep(1500).then(() => { if (is3d()) warm(); }).catch(() => {});
  },

  async play(stage, ctx) {
    const { signal } = ctx;
    const reduced = prefersReducedMotion();
    const t0 = performance.now();

    /* ---------------- DOM: the strip waits (laid out, invisible) so the shot can avoid it */
    const eyebrow = h('p', { class: 'bx-strip__eyebrow' });
    const title = h('h2', { class: 'bx-strip__title' });
    const sub = h('p', { class: 'bx-strip__sub' });
    const strip = h('div', { class: 'bx-strip tr3-strip' }, eyebrow, title, sub);
    const art = h('p', { class: 'tr3-sr' });
    stage.append(art, strip);
    const name = ctx.names.toFirst;
    const renderText = () => {
      eyebrow.textContent = ctx.t('tree.eyebrow');
      title.textContent = name ? ctx.t('tree.title', { name }) : ctx.t('tree.titleNoName');
      sub.textContent = ctx.gift.age ? ctx.t('tree3d.age', { n: ctx.gift.age }) : ctx.t('tree3d.noAge');
      art.textContent = ctx.t('tree3d.art');
    };
    renderText();
    ctx.onLang(renderText);

    /* ---------------- an early tap (or Enter/Space) fast-forwards */
    let resolveFF;
    const ff = new Promise((res) => { resolveFF = res; });
    let fastForwarded = false;
    const early = () => { if (!fastForwarded) { fastForwarded = true; resolveFF(); } };
    const offClick = ctx.listen(stage, 'click', early);
    const offKey = ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
      const el = e.target;
      if (el && el.closest && el.closest('button, a, input, textarea, select')) return;
      e.preventDefault();
      early();
    });
    const stopEarly = () => { offClick(); offKey(); };

    /* ---------------- the world */
    const fw = await ctx.world();
    const s = await ctx.three();
    const pace = framePace(s, fw.stage);
    await fw.catchUp('tree');
    const T = fw.THREE;
    const { box, world } = fw;
    const gift = ctx.gift;
    if (lidOn(fw)) await settleArchery(fw, gift);   // scene 1 wasn't part of this film (dev harness)
    const pop = await ensurePopup(fw, gift);
    const decal = ensureDecal(fw);
    if (signal.aborted) return;
    try { const pr = ctx.audio.playMusic('theme'); if (pr && pr.catch) pr.catch(() => {}); } catch { /* sound is a bonus */ }

    const safe = (size) => {
      const r = strip.getBoundingClientRect();
      const host = s.canvas.getBoundingClientRect();
      if (size.w >= 900) {
        // the strip sits lower left: the open box takes the room to its right, off-centre
        return { top: 64, right: 24, bottom: 36, left: Math.min(size.w * 0.5, Math.max(0, r.right - host.left) + 16) };
      }
      return { top: 60, right: 0, bottom: Math.max(120, host.bottom - r.top + 8), left: 0 };
    };
    // portrait screens (phones) get their own, closer framings, so the standing name reads
    const portrait = s.size.w / Math.max(1, s.size.h) < 0.8;
    const final = portrait ? SHOT.portrait : SHOT.wide;
    const shot = { center: new T.Vector3(...final.center), radius: final.radius, dir: new T.Vector3(...final.dir), safe };
    const lean = portrait ? LEAN.portrait : LEAN.wide;
    const leanShot = { center: new T.Vector3(...lean.center), radius: lean.radius, dir: new T.Vector3(...lean.dir), safe };
    let ended = false;   // the scene is over: nothing scheduled here may move the camera any more
    ctx.cleanup(() => { ended = true; });
    if (location.pathname.startsWith('/dev/')) window.__tree3d = { fw, shot, leanShot, pop };   // dev harness inspection

    const showStrip = () => {
      if (strip.classList.contains('is-in')) return;
      strip.classList.add('is-in');
      ctx.audio.sfx('chime', { notes: 2 });
    };
    const showPop = () => { if (pop) pop.object.visible = true; };
    const finish = async () => {
      fw.state = 'open2';
      fw.markDone('tree');
    };

    // already open (a restart in the same world): the finished state, the strip, the tap
    if (fw.isDone('tree') || fw.state === 'open2') {
      await settleTree(fw, gift);
      fw.frame(shot, { cut: true });
      stopEarly();
      showStrip();
      await ctx.tapAnywhere({ delay: 900 });
      await finish();
      return;
    }

    world.setTime('golden', { duration: reduced ? 0 : 2000 });

    if (reduced) {
      await ctx.sleep(500);
      await ctx.veil(async () => {
        box.setOpen(0, 1);
        box.setOpen(1, 1);
        if (pop) pop.setAngle(Math.PI / 2);
        showPop();
        world.setWindow(0);
        if (decal) decal.set(1, { now: true });
        await fw.frame(shot, { cut: true });
        fw.shadowDirty();
        fw.renderOnce();
      }, fw.roomColor());
      stopEarly();
      showStrip();
      fw.state = 'open2';
      await ctx.tapAnywhere({ delay: 2000 });
      await finish();
      return;
    }

    /* ---------------- the opening */
    const at = (ms) => Promise.race([ctx.sleep(Math.max(0, t0 + ms - performance.now())), ff]);
    // 0–1.2 s: the camera tilts back up from the lid to the whole box (one move)
    fw.frame(shot, { duration: 1200 });

    let quiet = false;
    const northMid = box.walls[1][2];
    let paperDone = false;
    let lastAngles = '';
    // walls swinging cast moving shadows; the pop-up's paper sound when it is 70 % up
    s.onFrame(() => {
      let sig = '';
      for (let L = 0; L < 2; L++) for (let k = 0; k < 4; k++) sig += box.walls[L][k].rotation.x.toFixed(3);
      const moved = sig !== lastAngles;
      lastAngles = sig;
      if (moved) fw.shadowDirty();
      if (!paperDone && northMid.rotation.x > 0.7 * (Math.PI / 2)) {
        paperDone = true;
        if (!quiet) ctx.audio.sfx('paper');
      }
      return moved;
    });

    await at(1200);
    // A cold world (this film's first 3D scene) may only just be drawing: give the pace a moment more
    // to show itself. The camera is moving, so fewer than 4 frames in a second is a slideshow as well.
    const starved = () => !!(pace.starved && pace.starved(1000));
    for (let i = 0; i < 4 && !fastForwarded && !pace.known && pace.gaps.length < 3 && !starved(); i++) await Promise.race([ctx.sleep(250), ff]);
    if ((pace.slow || starved()) && !fastForwarded) {
      // a slideshow device: the box opens through a veil rather than in a handful of stills
      await ctx.veil(async () => {
        box.setOpen(0, 1);
        box.setOpen(1, 1);
        if (pop) pop.setAngle(Math.PI / 2);
        showPop();
        world.setWindow(0);
        if (decal) decal.set(1, { now: true });
        fw.shadowDirty();
        fw.renderOnce();
      }, fw.roomColor());
      stopEarly();
      showStrip();
      fw.state = 'open2';
      await ctx.tapAnywhere({ delay: 1200 });
      await finish();
      return;
    }
    let outer = null;
    let middle = null;
    if (!fastForwarded) {
      // the window's lattice gives way as the walls open (stepped: each step repaints the cookie)
      tween(s, { duration: 1200, ease: EASE.linear, signal, onUpdate: (e) => world.setWindow(Math.round((1 - e) * 8) / 8) }).catch(() => {});
      let landed = 0;
      outer = box.drop(0, {
        stagger: 90, order: [0, 1, 2, 3], gravity: 26, damping: 0.6,
        onLand: () => {
          landed++;
          if (quiet) return;
          ctx.audio.sfx('slap', { weight: 0.8 });
          if (landed === 1) { haptic('land'); fw.rig.shake(0.0025); } else if (landed === 4) haptic('land');
        },
      });
    }
    await at(2300);
    if (!fastForwarded) {
      // the name shows only now, glued flat to the far jaali wall as it starts to go
      showPop();
      ctx.audio.sfx('creak', { duration: 1.0, tension: 0.3 });
      let landed = 0;
      middle = box.drop(1, {
        stagger: 120, order: [0, 3, 1, 2], gravity: 14, damping: 1.4, nudge: 0.13,
        onLand: () => {
          landed++;
          if (decal) decal.set(landed / 4);
          if (!quiet) ctx.audio.sfx('slap', { weight: 0.4 });
        },
      });
      // the camera leans in to look, low over the front (120 ms after the walls go), and arrives on the
      // far panel as its jaali wall lands and the name stands up in the golden light
      at(2420).then(() => { if (!fastForwarded && !ended) fw.frame(leanShot, { duration: 1300 }); }).catch(() => {});
    }
    // the walls land (each drop has its own timeout); the strip no earlier than 3.9 s
    await Promise.race([Promise.all([outer, middle]), ff]);
    await at(3900);

    if (fastForwarded) {
      // snap to the finished state (whatever was still falling lands now, silently)
      quiet = true;
      box.setOpen(0, 1);
      box.setOpen(1, 1);
      if (pop) pop.setAngle(Math.PI / 2);
      showPop();
      world.setWindow(0);
      if (decal) decal.set(1, { now: true });
      ctx.audio.sfx('slap', { weight: 0.6 });
      fw.shadowDirty();
      fw.wake();
      fw.frame(shot, { duration: 700 });
    }
    if (decal) decal.set(1);
    stopEarly();
    showStrip();
    fw.state = 'open2';
    if (!fastForwarded) {
      // a beat on the name with the strip in, then back to the whole open box
      ctx.sleep(1000).then(() => { if (!ended) fw.frame(shot, { duration: 1600 }); }).catch(() => {});
    }
    await ctx.tapAnywhere({ delay: fastForwarded ? 700 : 2000 });
    await finish();
  },
};
