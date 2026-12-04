/**
 * Scene 7 · video in 3D → "The tiny door" (DESIGN §4.9). Verb: watch.
 *
 * Night falls (the crickets start) and the box's inner west wall folds down; a pop-up wall section stands
 * up with it (box/parts/door.js): rag card with a kraft skirting strip, an arched doorway with a rag frame,
 * a kraft door hinged on its left edge, a brass bead knob, and a line of warm light under the door from
 * the little lit room behind it. At 1.8 s someone knocks (two light slaps, 140 ms apart, the door jumping
 * in its frame); "Someone's at the door"; the door swings open (creak) and the camera dollies into the
 * doorway until it fills the 9:16 space the text leaves. The birthday clip (whose own first shot is a hand
 * knocking at a tiny door in a skirting: a door inside a door) is placed exactly over the doorway's
 * projected rect, inside the same arch, so the paper frame stays round it. The camera holds still while
 * the clip plays (the loop sleeps).
 *
 * The clip's playback is the classic scene's, through mountClip() (scenes/video.js): sound first, the muted
 * fallback with "Tap for sound", "Tap to play", Skip (.vid-skip, the test hook), the stall / start / 24 s
 * safety nets, and the music fading out under it and back after. End or Skip: the clip fades (300 ms), the
 * camera pulls back (1.2 s), and the door swings shut with a slap and settles ajar.
 *
 * Reduced motion: the wall is veiled down; the knock is heard, not seen; a veil to the doorway-filling shot
 * with the door open and the clip placed (no dolly); a veil back to the wall with the door ajar.
 *
 * Lasting part (fw.keep): 'door', a child of the inner west panel (it folds with it in the finale).
 * settle(fw, gift): the inner west wall open, the door ajar.
 */
import { h, prefersReducedMotion, animate, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { EASE } from '../../three/motion.js';
import { registerScene } from '../../box/film-world.js';
import { createDoor, mountDoor, DOOR } from '../../box/parts/door.js';
import { mountClip, clipSrc, preloadClip, releaseClip } from '../scenes/video.js';
import { videoUrl } from '../scenes/index.js';
import classicStrings from '../../i18n/scenes/video.js';
import strings from '../../i18n/scenes3d/video.js';

register(classicStrings);
register(strings);

const HALF_PI = Math.PI / 2;
const MOUNT = { layer: 2, side: 3, out: 0.03, along: 0 };

/** Timings in ms from the scene's start (DESIGN §4.9), and the moves' lengths. */
const T = {
  knock: 1800,       // the first knock (at least `afterLand` after the wall lands)
  afterLand: 500,
  knockGap: 140,
  eyebrow: 320,      // after the knock
  open: 700,         // after the knock: the door swings open
  openMs: 900,
  lean: 120,         // the camera leans in this long after the mechanism it follows
  dolly: 1400,
  clipIn: 280,
  clipOut: 300,
  pullBack: 1200,
  shutAfter: 420,    // into the pull-back, the door swings shut
  shutMs: 600,
  rebound: 420,
};

/* Shots (frame.js): the wall square-on in plan from the box's front-left (DESIGN start values: centre
   (-0.72, 0.3, 0.05), radius 0.55, direction (-0.82, 0.42, 0.57)), tuned: the centre is the door wall itself,
   a phone's width binds, so the radius is tighter there, the lens is lower (24° -> 15°), so the wall hides
   the busy middle of the box and the night room is what lies above it, under the eyebrow, and it is 25°
   off square (35° in the spec) so the lid lying front-left stays out of the frame. Wide screens keep the
   caption column on the left. */
const WALL = { local: [0.02, 0.23, 0.05], portrait: { radius: 0.31, dir: [-0.88, 0.27, 0.41] }, wide: { radius: 0.38, dir: [-0.88, 0.22, 0.41] } };
// a fresh world (nothing earlier played in it): the open box from its west side, so the move to this
// scene's shot is one arc of about 35° (never more than 70°)
const OPEN_CROSS = { center: [-0.2, 0.3, 0], radius: 1.25, dir: [-0.55, 0.75, 0.45] };
const PORTRAIT = 0.9;
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;

/** The doorway with its frame and a sliver of wall round it, as multiples of the doorway's own size. */
const AROUND = {
  w: (DOOR.doorW + 2 * (DOOR.frameW + 0.012)) / DOOR.doorW,
  above: (DOOR.frameW + 0.012) / DOOR.doorH,
  below: 0.035 / DOOR.doorH,   // a little of the panel floor in front of the threshold
};

/* ------------------------------------------------------------------ the door, once per film world */
const built = new WeakMap(); // fw -> Promise<door>
function ensureDoor(fw, gift) {
  let p = built.get(fw);
  if (p) return p;
  p = createDoor(fw.THREE, fw.kit, { scope: fw.scope, tier: fw.stage ? fw.stage.tier : 'mid', rand: randomFor(gift, 'door') })
    .then((door) => {
      mountDoor(fw.THREE, fw.box, door, MOUNT);
      fw.keep('door', door);
      return door;
    });
  built.set(fw, p);
  p.catch(() => built.delete(fw));
  return p;
}

/**
 * The scene's finished state: the inner west wall open, the door standing on it, ajar. Without a configured
 * clip this scene never plays (the night panel takes the wall instead): nothing to settle.
 */
async function settle(fw, gift) {
  if (!(await videoUrl()) || fw.parts.nightpanel) return;
  const door = await ensureDoor(fw, gift);
  fw.box.walls[MOUNT.layer][MOUNT.side].rotation.x = HALF_PI;
  door.update(0);
  door.setLeaf(DOOR.ajar);
  fw.shadowDirty();
  fw.renderOnce();
}

// The film list decides whether this scene is in the film at all (only with a configured video).
registerScene('video', { settle, plays: () => true });

/* ------------------------------------------------------------------ helpers */
/**
 * A film has the door or the night panel on the west wall, never both. A dev harness that starts later in
 * the film may have settled the other one: take it off the wall.
 */
function clearOther(fw) {
  const other = fw.parts.nightpanel;
  if (!other) return;
  try { other.dispose(); } catch { /* gone */ }
  fw.keep('nightpanel', null);
}

/**
 * Night falls over 2 s; the room's light eases on the frame clock, so a device drawing a frame a second
 * would take a minute to get there. Past 2.3 s of wall-clock time it simply is night.
 */
function nightBy(fw, ctx, ms = 2300) {
  ctx.sleep(ms).then(() => {
    if (fw.roomColor().toLowerCase() !== '#0e111d') { fw.world.setTime('night', { duration: 0 }); fw.wake(); }
  }).catch(() => {});
}
/** Earlier scenes opened the box (the outer walls lie flat)? Else this world is fresh. */
const boxIsOpen = (fw) => fw.box.walls[0].every((w) => w.rotation.x > HALF_PI - 0.01);

/** A world point on the door, as it will be once its wall lies open (whatever the wall's angle now). */
function doorPoint(fw, door, local) {
  const T3 = fw.THREE;
  const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
  const was = hinge.rotation.x;
  hinge.rotation.x = HALF_PI;
  door.update(0);
  hinge.updateWorldMatrix(true, true);
  const sheet = door.object.children[0];
  const p = sheet.localToWorld(new T3.Vector3(...local));
  hinge.rotation.x = was;
  door.update(0);
  hinge.updateWorldMatrix(true, true);
  return p;
}

/** Resolve with `p`, or reject as soon as the scene is torn down. */
function untilAbort(p, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    p.then((v) => { signal.removeEventListener('abort', onAbort); resolve(v); }, (err) => { signal.removeEventListener('abort', onAbort); reject(err); });
  });
}

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'video',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    preloadClip(); // the clip buffers while the letter is read
    // Only when the previous scene is a 3D one (the world is up): the door goes onto the west wall now,
    // folded flat and hidden, its shaders compiled before the wall falls.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => ensureDoor(fw, ctx.gift || gift).then((door) => {
      if (fw.isDone('video')) return null;
      const was = door.object.visible;
      door.object.visible = true;
      const p = fw.precompile();
      door.object.visible = was;
      return p;
    })).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const src = await clipSrc();
    if (!src || signal.aborted) return;
    const t0 = performance.now();

    const fw = await ctx.world();
    await fw.catchUp('video');
    const fresh = !boxIsOpen(fw);
    // scenes 1-6 leave the lid off, the outer and jaali walls open, the inner N, E and S walls down (§4.0)
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [2, 1, 0] });
    const s = await ctx.three();
    clearOther(fw);
    const door = await ensureDoor(fw, ctx.gift);
    if (signal.aborted) throw abortError();
    const T3 = fw.THREE;
    stage.classList.add('v3d');

    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (signal.aborted) { fail(); return; }
      signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const guard = (p) => Promise.race([p, aborted]);
    const at = (ms) => ctx.sleep(Math.max(0, t0 + ms - performance.now()));

    /* ---- DOM: the eyebrow over the room, a description of the picture for screen readers ---- */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow' });
    const caption = h('div', { class: 'bx-caption v3d-caption' }, eyebrow);
    const art = h('p', { class: 'v3d-sr' });
    stage.append(art, caption);
    // (the stage is a live region: the eyebrow gets its words when it appears, not before)
    let eyebrowOn = false;
    const render = () => {
      eyebrow.textContent = eyebrowOn ? t('video3d.eyebrow') : '';
      art.textContent = t('video3d.art');
    };
    render();
    ctx.onLang(render);
    const enter = (el) => { el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };

    /* ---- shots ---- */
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      const sr = stage.getBoundingClientRect();
      return { top: r.top - sr.top, bottom: r.bottom - sr.top, left: r.left - sr.left, right: r.right - sr.left, width: r.width, height: r.height };
    };
    const captionBottom = () => (caption.isConnected ? rel(caption).bottom : 0);
    const wallCentre = doorPoint(fw, door, WALL.local);
    const wallSafe = (size) => {
      const W = size.w;
      const H = size.h;
      if (isPortrait(size)) return { top: Math.round(Math.max(captionBottom() + 16, H * 0.14)), bottom: Math.round(H * 0.12), left: 4, right: 4 };
      return { top: Math.round(H * 0.1), bottom: Math.round(H * 0.1), left: Math.round(Math.min(W * 0.3, 460)), right: Math.round(W * 0.05) };
    };
    const wallShot = (size = s.size) => {
      const c = isPortrait(size) ? WALL.portrait : WALL.wide;
      return { center: wallCentre.clone(), radius: c.radius, dir: new T3.Vector3(...c.dir), safe: wallSafe };
    };
    // The doorway shot: square-on, at the doorway's height, its width fitted exactly to the 9:16 rect that
    // the text leaves (with the frame and a sliver of wall round it); the rig fits the doorway's half width.
    let skipEl = null;
    const doorRect = (size) => {
      const W = size.w;
      const H = size.h;
      const portrait = isPortrait(size);
      const top = Math.max(captionBottom() + 14, portrait ? 92 : 76);
      const skipTop = skipEl && skipEl.isConnected ? rel(skipEl).top : H - 70;
      const bottom = Math.min(H - 12, skipTop - 10);
      const left = portrait ? 8 : Math.round(Math.min(W * 0.3, 460));
      const right = portrait ? W - 8 : W - Math.round(W * 0.06);
      const aw = Math.max(60, right - left);
      const ah = Math.max(100, bottom - top);
      const tall = 1 + AROUND.above + AROUND.below;
      const w = Math.min(aw / AROUND.w, ((ah / tall) * 9) / 16);
      const hgt = (w * 16) / 9;
      const x0 = left + (aw - w) / 2;
      const y0 = top + (ah - hgt * tall) / 2 + hgt * AROUND.above;
      return { x0, y0, w, h: hgt };
    };
    const doorCentre = doorPoint(fw, door, [DOOR.doorX, DOOR.doorH / 2, DOOR.frameT]);
    const doorNormal = (() => {
      const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
      const was = hinge.rotation.x;
      hinge.rotation.x = HALF_PI;
      door.update(0);
      const n = door.normal(new T3.Vector3());
      hinge.rotation.x = was;
      door.update(0);
      n.y = 0;
      return n.normalize();
    })();
    const doorShot = () => ({
      center: doorCentre.clone(),
      radius: DOOR.doorW / 2,
      dir: doorNormal.clone(),
      margin: 1,
      safe: (size) => {
        const r = doorRect(size);
        return { left: r.x0, top: r.y0, right: size.w - (r.x0 + r.w), bottom: size.h - (r.y0 + r.h) };
      },
    });
    let shotKind = 'wall';
    let portrait = isPortrait(s.size);
    s.onResize((size) => {
      // the rig re-fits the safe rect by itself; a new orientation also changes the wall shot's lens
      if (shotKind === 'wall' && isPortrait(size) !== portrait) fw.frame(wallShot(size), { duration: 700 });
      portrait = isPortrait(size);
      fw.wake();
    });

    /* ---- 1. night falls; the inner west wall folds down and the door wall stands up with it ---- */
    if (fresh) {
      // nothing earlier played in this world (the dev harness, a partly classic film): start from the lamp,
      // the box open, and ease into the night from there
      fw.world.setTime('lamp', { duration: 0 });
      fw.world.setWindow(0);
      fw.renderOnce(); // a world made just now: let the camera rig learn the screen size before the cut
      fw.frame({ center: new T3.Vector3(...OPEN_CROSS.center), radius: OPEN_CROSS.radius, dir: new T3.Vector3(...OPEN_CROSS.dir) }, { cut: true });
    }
    fw.world.setTime('night', { duration: reduced ? 120 : 2000 });
    nightBy(fw, ctx);
    fw.world.setWindow(0);
    ctx.audio.ambience('crickets');
    door.setLeaf(0);
    const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
    let landedAt = performance.now();
    if (hinge.rotation.x < HALF_PI - 0.01) {
      if (reduced) {
        await ctx.veil(() => {
          hinge.rotation.x = HALF_PI;
          door.update(0);
          fw.frame(wallShot(), { cut: true });
          fw.shadowDirty();
          fw.renderOnce();
        }, fw.roomColor());
      } else {
        const fell = fw.box.drop(MOUNT.layer, {
          order: [MOUNT.side],
          onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); fw.rig.shake(0.0025); fw.shadowDirty(); },
        });
        await ctx.sleep(T.lean);
        fw.frame(wallShot(), { duration: 1400 });
        await guard(fell);
      }
      landedAt = performance.now();
    } else {
      fw.frame(wallShot(), { duration: reduced ? 0 : 1400 });
    }
    if (signal.aborted) throw abortError();
    fw.shadowDirty();

    /* ---- 2. a knock at the door ---- */
    await at(Math.max(T.knock, landedAt - t0 + T.afterLand));
    for (let i = 0; i < 2; i++) {
      if (!reduced) door.rattle();
      ctx.audio.sfx('slap', { weight: 0.2 });
      haptic('knock');
      if (i === 0) await ctx.sleep(T.knockGap);
    }
    await ctx.sleep(T.eyebrow);
    eyebrowOn = true;
    render();
    enter(caption);

    /* ---- 3. the door swings open ---- */
    await ctx.sleep(T.open - T.eyebrow);
    ctx.audio.sfx('creak', { duration: 0.6, tension: 0.4 });
    if (!reduced) await guard(door.swing(DOOR.open, { duration: T.openMs, ease: EASE.hinge }));

    /* ---- 4. the clip, mounted now (the music starts to fade under it), placed over the doorway ---- */
    let fade = Promise.resolve();
    const clip = mountClip(ctx, {
      src,
      onClose: () => { fade = animate(clip.el, [{ opacity: Number(getComputedStyle(clip.el).opacity) || 1 }, { opacity: 0 }], { duration: T.clipOut, easing: 'ease-in', essential: true }); },
    });
    clip.el.classList.add('v3d-clip');
    clip.el.style.opacity = '0';
    skipEl = clip.skip;
    stage.append(clip.el, clip.skip);

    // the clip sits exactly over the doorway's projected rect (frame front), every frame the camera moves
    const corners = [];
    const pt = {};
    let placed = '';
    const placeClip = () => {
      fw.camera.updateMatrixWorld();
      door.doorway(corners);
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const c of corners) {
        s.toScreen(c, pt);
        x0 = Math.min(x0, pt.x); x1 = Math.max(x1, pt.x);
        y0 = Math.min(y0, pt.y); y1 = Math.max(y1, pt.y);
      }
      const r = (v) => Math.round(v * 2) / 2;
      const key = `${r(x0)},${r(y0)},${r(x1 - x0)},${r(y1 - y0)}`;
      if (key === placed) return false;
      placed = key;
      clip.el.style.transform = `translate(${r(x0)}px, ${r(y0)}px)`;
      clip.el.style.width = `${r(x1 - x0)}px`;
      clip.el.style.height = `${r(y1 - y0)}px`;
      return false; // it moves nothing in 3D: never keeps the loop awake
    };
    const offPlace = s.onFrame(placeClip);

    shotKind = 'door';
    caption.classList.add('is-out');
    if (reduced) {
      await ctx.veil(() => {
        door.setLeaf(DOOR.open);
        fw.frame(doorShot(), { cut: true });
        fw.renderOnce();
        placeClip();
      }, fw.roomColor());
    } else {
      await ctx.sleep(T.lean);
      await guard(fw.frame(doorShot(), { duration: T.dolly }));
    }
    if (signal.aborted) throw abortError();
    placeClip();
    await animate(clip.el, [{ opacity: 0 }, { opacity: 1 }], { duration: T.clipIn, easing: 'ease-out', essential: true });
    clip.el.style.opacity = '';
    clip.start();
    ctx.audio.ambience(null, { fade: 0.8 }); // the crickets step back for the clip's own sound

    /* ---- 5. the clip plays (the camera still); it ends, or is skipped ---- */
    const reason = await clip.closed;
    if (reason === 'abort' || signal.aborted) throw abortError();
    await fade;
    offPlace();
    clip.el.remove();
    clip.skip.remove();
    releaseClip();
    ctx.audio.ambience('crickets', { fade: 1.2 });

    /* ---- 6. the camera pulls back; the door swings shut, slaps, and settles ajar ---- */
    shotKind = 'wall';
    if (reduced) {
      await ctx.veil(() => {
        door.setLeaf(DOOR.ajar);
        fw.frame(wallShot(), { cut: true });
        fw.shadowDirty();
        fw.renderOnce();
      }, fw.roomColor());
    } else {
      const back = fw.frame(wallShot(), { duration: T.pullBack });
      await ctx.sleep(T.shutAfter);
      await guard(door.swing(0, { duration: T.shutMs, ease: EASE.inCubic }));
      ctx.audio.sfx('slap', { weight: 0.3 });
      haptic('land');
      fw.shadowDirty();
      await guard(door.swing(DOOR.ajar, { duration: T.rebound, ease: EASE.settle }));
      await guard(back);
    }
    fw.shadowDirty();
    fw.markDone('video');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { ensureDoor, settle, MOUNT, WALL, T };
