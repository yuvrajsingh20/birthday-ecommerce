/**
 * Scene 8 · fireworks in 3D → "The night panel" (DESIGN §4.10). Verb: tap-sky. Plays only without a video.
 *
 * Night falls (the crickets start) and the box's inner west wall folds down; a neel card (0.8 × 0.6) stands
 * up with it (box/parts/nightpanel.js). A tap anywhere on the scene (buttons apart) is projected onto the
 * card, clamped onto it, and a burst of pinholes is pricked outward from there over 600 ms: a peony (60
 * holes), a ring (48) or a drooping willow (80), with a run of tiny dry clicks. Light from the lamp behind
 * the card comes through each new hole: it flares warm, then cools to a faint ember, so the bursts collect
 * into a pricked night sky. Without taps one burst goes up every 1.6 s. After six bursts (or at 9 s) the
 * last one pricks the recipient's first name, swept left to right (sparkle); then the headline
 * "Happy Birthday, {name}!" above the card, and "One more thing".
 *
 * Keyboard: Enter / Space on the card's button (.bx-hit.fw3-sky) or anywhere else pricks a burst at a free
 * spot; once the button is up, Enter / Space anywhere presses it (the classic scene's behaviour). If nobody
 * has tapped by 2.6 s, a tap ring pulses three times over the card. Taps that come before the card stands
 * (the world still being made) are kept and pricked once it is up.
 * Reduced motion: the wall is veiled down; holes appear at once with a 300 ms fade, without spreading.
 *
 * Lasting part (fw.keep): 'nightpanel', a child of the inner west panel (it folds with it in the finale);
 * its holes keep their faint glow. settle(fw, gift): the inner west wall open, the card pricked with six
 * bursts and the name, every hole cooled.
 */
import { h, prefersReducedMotion, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { registerScene } from '../../box/film-world.js';
import { createNightPanel, mountNightPanel, NIGHT } from '../../box/parts/nightpanel.js';
import { videoUrl } from '../scenes/index.js';
import classicStrings from '../../i18n/scenes/fireworks.js';
import strings from '../../i18n/scenes3d/fireworks.js';

register(classicStrings);
register(strings);

const HALF_PI = Math.PI / 2;
const MOUNT = { layer: 2, side: 3, out: 0.03, along: 0 };

/** Timings (ms from the scene's start, DESIGN §4.10). */
const T = {
  caption: 1800,
  hint: 2600,        // a tap ring over the card if nobody has tapped yet (the classic scene's)
  firstAuto: 2600,   // with no taps: the first burst by itself...
  autoEvery: 1600,   // ...then one every
  bursts: 6,         // bursts before the name...
  beat: 600,         // ...plus a beat to let the sixth one spread
  nameAt: 9000,      // or at the latest
  sweep: 1200,       // the name, left to right
  headline: 1200,    // after the name starts
  cta: 1200,         // after the headline
  minTap: 30,        // two fingers at once both count
  minKey: 140,       // a held key repeats
  lean: 120,
};

/* The card's bursts when nobody taps (and for settle): kinds in turn, spots that leave the name's band
   (y 0.25…0.41) for the name. Card-local units: x ±0.4, y 0…0.6. */
const KINDS = ['peony', 'willow', 'ring'];
const SPOTS = [[-0.22, 0.46], [0.24, 0.48], [0.27, 0.15], [-0.27, 0.16], [0.01, 0.5], [-0.05, 0.13]];

/* Shot: square-ish on the card from the box's front-left, a little above it. Phones: the card fills the
   width with room above it for the headline; wide screens: the card right of centre, the caption column
   on the left over the dark room. */
const SHOT = { local: [0, 0.28, 0], portrait: { radius: 0.4, dir: [-0.95, 0.22, 0.2] }, wide: { radius: 0.45, dir: [-0.93, 0.2, 0.28] } };
// a fresh world (nothing earlier played in it): the open box from its west side, so the move to this
// scene's shot is one arc of about 35° (never more than 70°)
const OPEN_CROSS = { center: [-0.2, 0.3, 0], radius: 1.25, dir: [-0.55, 0.75, 0.45] };
const PORTRAIT = 0.9;
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';

/* ------------------------------------------------------------------ the card, once per film world */
const built = new WeakMap(); // fw -> panel
function ensurePanel(fw, gift) {
  let panel = built.get(fw);
  if (panel) return panel;
  panel = createNightPanel(fw.THREE, fw.kit, {
    tier: fw.stage ? fw.stage.tier : 'mid',
    rand: randomFor(gift, 'nightpanel'),
    reduced: fw.reduced,
  });
  mountNightPanel(fw.THREE, fw.box, panel, MOUNT);
  fw.keep('nightpanel', panel);
  built.set(fw, panel);
  return panel;
}

/**
 * The scene's finished state: the west wall open, the card standing, six bursts and the name, cooled. With
 * a configured clip this scene never plays (the tiny door takes the wall instead): nothing to settle.
 */
async function settle(fw, gift) {
  if ((await videoUrl()) || fw.parts.door) return;
  const panel = ensurePanel(fw, gift);
  fw.box.walls[MOUNT.layer][MOUNT.side].rotation.x = HALF_PI;
  panel.update(0);
  if (!panel.count) {
    const r = randomFor(gift, 'nightpanel-settle');
    SPOTS.forEach(([x, y], i) => panel.burst({ x: x + r.range(-0.03, 0.03), y: y + r.range(-0.02, 0.02) }, { kind: KINDS[i % KINDS.length], spread: 0, rand: r, scale: r.range(0.9, 1.05) }));
    await panel.prickName(firstName(gift.recipient), { sweep: 0, rand: r });
  }
  panel.settleAll();
  fw.shadowDirty();
  fw.renderOnce();
}

// The film list decides whether this scene is in the film at all (only without a configured video).
registerScene('fireworks', { settle, plays: () => true });

/**
 * A film has the door or the night panel on the west wall, never both. A dev harness that starts later in
 * the film may have settled the other one: take it off the wall.
 */
function clearOther(fw) {
  const other = fw.parts.door;
  if (!other) return;
  try { other.dispose(); } catch { /* gone */ }
  fw.keep('door', null);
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

/** A world point on the card, as it will be once its wall lies open (whatever the wall's angle now). */
function cardPoint(fw, panel, local) {
  const T3 = fw.THREE;
  const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
  const was = hinge.rotation.x;
  hinge.rotation.x = HALF_PI;
  panel.update(0);
  hinge.updateWorldMatrix(true, true);
  const p = panel.object.children[0].localToWorld(new T3.Vector3(...local));
  hinge.rotation.x = was;
  panel.update(0);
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
  id: 'fireworks',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    // Only when the previous scene is a 3D one (the world is up): the card goes onto the west wall now,
    // folded flat and hidden, its shaders compiled before the wall falls.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => {
      if (fw.isDone('fireworks')) return null;
      const panel = ensurePanel(fw, ctx.gift || gift);
      const was = panel.object.visible;
      panel.object.visible = true;
      const p = fw.precompile();
      panel.object.visible = was;
      return p;
    }).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const t0 = performance.now();
    const name = firstName(ctx.gift.recipient) || ctx.names.toFirst || '';

    // Taps that come before the card stands (the world still being made) are kept, and pricked as soon as
    // it is up: none is lost.
    const early = [];
    const offEarly = [
      ctx.listen(stage, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (early.length < 12) early.push({ x: e.clientX, y: e.clientY, via: 'pointer' });
      }),
      ctx.listen(document, 'keydown', (e) => {
        if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
        if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        if (early.length < 12) early.push({ via: 'key' });
      }),
    ];

    const fw = await ctx.world();
    await fw.catchUp('fireworks');
    const fresh = !boxIsOpen(fw);
    // scenes 1-6 leave the lid off, the outer and jaali walls open, the inner N, E and S walls down (§4.0)
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [2, 1, 0] });
    const s = await ctx.three();
    clearOther(fw);
    const panel = ensurePanel(fw, ctx.gift);
    if (signal.aborted) throw abortError();
    const T3 = fw.THREE;
    stage.classList.add('fw3');
    try { if (!ctx.audio.currentMusic()) { const pr = ctx.audio.playMusic('theme'); if (pr && pr.catch) pr.catch(() => {}); } } catch { /* sound is a bonus */ }

    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (signal.aborted) { fail(); return; }
      signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const guard = (p) => Promise.race([p, aborted]);
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, Math.max(0, ms));
      timers.add(id);
      return id;
    };
    const cancel = (id) => { if (id) { clearTimeout(id); timers.delete(id); } };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---- DOM ---- */
    const title = h('h2', { class: 'bx-caption__title' });
    const sub = h('p', { class: 'bx-caption__sub' });
    const caption = h('div', { class: 'bx-caption fw3-caption' }, title, sub);
    const sky = h('button', { class: ['bx-hit', 'fw3-sky'], type: 'button' });
    const headline = h('h2', { class: 'fw3-headline' });
    const pin = h('div', { class: 'fw3-pin' }, headline);
    const art = h('p', { class: 'fw3-sr' });
    stage.append(art, caption, sky, pin);
    sky.hidden = true;
    // (the stage is a live region: the caption and the headline get their words when they appear)
    const shown = { caption: false, headline: false };
    const render = () => {
      title.textContent = shown.caption ? t('fireworks3d.title') : '';
      sub.textContent = shown.caption ? t('fireworks3d.sub') : '';
      sky.setAttribute('aria-label', t('fireworks3d.skyAria'));
      art.textContent = t('fireworks3d.art');
      // the recipient's name goes in through the template as text (textContent), never as markup
      headline.textContent = !shown.headline ? '' : name ? t('fireworks.headline', { name }) : t('fireworks.headlineAnon');
    };
    render();
    ctx.onLang(render);
    const enter = (el) => { el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };
    s.anchor(sky, panel.centre, { size: NIGHT.width, minPx: 88 });
    s.anchor(pin, panel.top, { offsetY: -10 });

    /* ---- framing ---- */
    const rel = (el) => {
      const r = el.getBoundingClientRect();
      const sr = stage.getBoundingClientRect();
      return { top: r.top - sr.top, bottom: r.bottom - sr.top, left: r.left - sr.left, right: r.right - sr.left };
    };
    const captionBottom = () => (caption.isConnected ? rel(caption).bottom : 0);
    const centre = cardPoint(fw, panel, SHOT.local);
    const safe = (size) => {
      const W = size.w;
      const H = size.h;
      if (isPortrait(size)) {
        // room above the card for the headline, room below it for the button
        return { top: Math.round(Math.max(captionBottom() + 56, H * 0.22)), bottom: Math.round(Math.max(H * 0.17, 128)), left: 2, right: 2 };
      }
      return { top: Math.round(Math.max(H * 0.2, 150)), bottom: Math.round(Math.max(H * 0.13, 96)), left: Math.round(Math.min(W * 0.33, 500)), right: Math.round(W * 0.05) };
    };
    const shotFor = (size = s.size) => {
      const c = isPortrait(size) ? SHOT.portrait : SHOT.wide;
      return { center: centre.clone(), radius: c.radius, dir: new T3.Vector3(...c.dir), safe };
    };
    let portrait = isPortrait(s.size);
    s.onResize((size) => {
      if (isPortrait(size) !== portrait) fw.frame(shotFor(size), { duration: 700 });
      portrait = isPortrait(size);
      fw.wake();
    });

    /* ---- 1. night falls; the inner west wall folds down and the card stands up with it ---- */
    if (fresh) {
      fw.world.setTime('lamp', { duration: 0 });
      fw.world.setWindow(0);
      fw.renderOnce();
      fw.frame({ center: new T3.Vector3(...OPEN_CROSS.center), radius: OPEN_CROSS.radius, dir: new T3.Vector3(...OPEN_CROSS.dir) }, { cut: true });
    }
    fw.world.setTime('night', { duration: reduced ? 120 : 2000 });
    nightBy(fw, ctx);
    fw.world.setWindow(0);
    ctx.audio.ambience('crickets');

    /* ---- the bursts: taps, keys, and one by itself every 1.6 s ---- */
    const rand = randomFor(ctx.gift, 'fireworks3d');
    let phase = 'play'; // play -> name -> after -> done
    let bursts = 0;
    let kindAt = 0;
    let spotAt = 0;
    let lastUser = -1e9;
    let lastVia = 'pointer';
    let autoTimer = 0;
    let nameTimer = 0;
    let resolveName;
    const nameDue = new Promise((r) => { resolveName = r; });
    const raycaster = new T3.Raycaster();
    const ndc = new T3.Vector2();

    function nextSpot() {
      const [x, y] = SPOTS[spotAt++ % SPOTS.length];
      return { x: x + rand.range(-0.035, 0.035), y: y + rand.range(-0.025, 0.025) };
    }
    function prick(at) {
      if (phase === 'done' || panel.room <= 0) return false;
      const kind = KINDS[kindAt++ % KINDS.length];
      const n = panel.burst(at, { kind, spread: reduced ? 0 : 0.6, scale: rand.range(0.9, 1.06), rand });
      if (!n) return false;
      ctx.audio.sfx('creak', { duration: 0.5, tension: 0.9 }); // a run of tiny dry clicks
      haptic('tick');
      fw.wake();
      bursts++;
      if (phase === 'play' && bursts >= T.bursts) {
        cancel(nameTimer);
        nameTimer = later(() => resolveName(), T.beat);
      }
      return true;
    }
    function scheduleAuto(ms) {
      cancel(autoTimer);
      autoTimer = 0;
      if (phase !== 'play') return;
      autoTimer = later(() => {
        autoTimer = 0;
        if (phase !== 'play') return;
        if (!document.hidden) prick(nextSpot());
        scheduleAuto(T.autoEvery);
      }, ms);
    }
    let tapped = false;
    let hintOff = null;
    const clearHint = () => { if (hintOff) { hintOff(); hintOff = null; } };
    ctx.cleanup(clearHint);
    function userPrick(at, via) {
      const now = performance.now();
      if (now - lastUser < (via === 'key' ? T.minKey : T.minTap)) return;
      lastUser = now;
      lastVia = via;
      if (!tapped) { tapped = true; clearHint(); }
      if (prick(at) && phase === 'play') scheduleAuto(T.autoEvery);
    }
    /** Where the pointer's ray meets the card (clamped onto it). */
    function cardAt(clientX, clientY) {
      const r = s.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      fw.camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, fw.camera);
      return panel.pointFromRay(raycaster.ray);
    }

    for (const off of offEarly) off();
    // a tap anywhere on the scene's layer, the card's own button included (other buttons do their own thing)
    ctx.listen(stage, 'pointerdown', (e) => {
      if (phase === 'done') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.target instanceof Element ? e.target : null;
      const control = el && el.closest('button, a, input, select, textarea');
      if (control && control !== sky) return;
      ctx.audio.unlock();
      const at = cardAt(e.clientX, e.clientY) || nextSpot();
      userPrick(at, 'pointer');
    });
    // keyboard / assistive tech activation of the card's button (pointer taps are handled above)
    ctx.listen(sky, 'click', (e) => {
      if (e.detail !== 0) return;
      ctx.audio.unlock();
      userPrick(nextSpot(), 'key');
    });
    // Enter / Space anywhere else: a burst, or the button once it is there
    ctx.listen(document, 'keydown', (e) => {
      if (e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select, [contenteditable="true"]')) return;
      e.preventDefault();
      ctx.audio.unlock();
      const cta = stage.querySelector('.film-cta');
      if (cta && !cta.disabled) { cta.click(); return; }
      userPrick(nextSpot(), 'key');
    });

    /* ---- 2. the wall ---- */
    const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
    const raise = async () => {
      if (hinge.rotation.x >= HALF_PI - 0.01) { fw.frame(shotFor(), { duration: reduced ? 0 : 1400 }); return; }
      if (reduced) {
        await ctx.veil(() => {
          hinge.rotation.x = HALF_PI;
          panel.update(0);
          fw.frame(shotFor(), { cut: true });
          fw.shadowDirty();
          fw.renderOnce();
        }, fw.roomColor());
        return;
      }
      const fell = fw.box.drop(MOUNT.layer, {
        order: [MOUNT.side],
        onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); fw.rig.shake(0.0025); fw.shadowDirty(); },
      });
      await ctx.sleep(T.lean);
      framed = fw.frame(shotFor(), { duration: 1400 });
      await guard(fell);
    };
    let framed = Promise.resolve();
    const raised = raise();
    raised.catch(() => {});
    later(() => { sky.hidden = false; }, 300);
    later(() => { shown.caption = true; render(); enter(caption); }, T.caption);
    later(() => { if (!tapped && !early.length && phase === 'play' && !hintOff && !sky.hidden) hintOff = ctx.gestureHint(sky, 'tap'); }, T.hint);
    scheduleAuto(T.firstAuto);
    nameTimer = later(() => resolveName(), T.nameAt);
    await guard(raised);
    fw.shadowDirty();
    if (early.length) {
      // the taps kept from before: from where they were aimed, once the camera has arrived to aim them
      await guard(Promise.race([framed, ctx.sleep(1600)]));
      tapped = true;
      early.splice(0).forEach((tap, i) => later(() => {
        const at = tap.via === 'pointer' ? cardAt(tap.x, tap.y) || nextSpot() : nextSpot();
        lastVia = tap.via;
        if (prick(at) && phase === 'play') scheduleAuto(T.autoEvery);
      }, i * 160));
    }

    /* ---- 3. the name: the last burst pricks it, left to right ---- */
    await untilAbort(nameDue, signal);
    await guard(raised);
    phase = 'name';
    clearHint();
    cancel(autoTimer);
    cancel(nameTimer);
    caption.classList.add('is-out');
    ctx.audio.sfx('sparkle');
    haptic('tick');
    await guard(panel.prickName(name, { sweep: reduced ? 0 : T.sweep / 1000 }));
    fw.wake();
    await ctx.sleep(reduced ? 300 : T.headline);
    shown.headline = true;
    render();
    enter(pin);
    await ctx.sleep(T.cta);
    phase = 'after';
    const pressed = ctx.continueButton({ label: () => t('fireworks3d.next') });
    const cta = stage.querySelector('.film-cta');
    if (cta && (lastVia === 'key' || document.activeElement === sky)) cta.focus({ preventScroll: true });
    await pressed;
    phase = 'done';
    fw.markDone('fireworks');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { ensurePanel, settle, MOUNT, SHOT, SPOTS, T };
