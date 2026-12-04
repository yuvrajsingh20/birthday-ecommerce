/**
 * Scene 5 · memories in 3D → "The flip stand" (DESIGN §4.7). Verb: swipe.
 *
 * The box's inner east wall folds down (slap), and a desk-calendar A-frame of kraft card stands up from it
 * as it lands (a V-fold pop-up: box/parts/flipstand.js), its front turned toward the front of the box. The
 * sender's photos hang from its top edge, bound with three loops of the red-and-white thread through
 * punched holes. Swipe anywhere (left or up: next; right or down: previous): the front photo follows the
 * finger up and over its binding — its back, with the caption written in ballpoint, passes the lens — and
 * past half way it completes (380 ms) and lands on the back board with a slap; the next photo comes into
 * the lamp's light as the card's shadow slides off it. A tap on the photo (or Enter / Space on it) turns it
 * over too; the arrow keys, Home / End, the wheel and the position dots work as in the classic scene.
 *
 * Kept from the classic scene (its timings and its strings): the photos advance by themselves every 4.5 s
 * until the first touch; after that, an idle swipe hint at 5 s and the Continue button at 15 s; "Keep
 * going" (ctx.continueButton, the .film-cta hook) 1.1 s after every photo has been in front; a single
 * photo just stands, and Continue comes after 2.5 s. With 3+ photos it goes round (the flipped photos
 * come back over the top to the front in one 90 ms cascade); with 2 a swipe stops at the ends.
 *
 * DOM: .bx-caption ("A walk down memory lane"), the photo's caption under the stand (Tiro italic, rag,
 * textContent only), position dots (rag outline circles, the current one filled), a .bx-hit.fs3-photo
 * button anchored over the photo. Reduced motion: the wall is veiled down, photos change by a 250 ms
 * cross-fade (no travel, no slap, no follow-the-finger).
 *
 * After the scene the photo textures shrink to 256 px copies (memory). settle(): the east wall open, the
 * stand standing with photo 1 in front (shrunk). settleBare() (no photos): the east wall open, bare, with
 * a dabu border printed round it. plays(gift): gift.photos.length > 0.
 */
import { h, prefersReducedMotion, animate, abortError } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { clamp } from '../../three/motion.js';
import { registerScene } from '../../box/film-world.js';
import { createFlipStand, mountFlipStand, createBarePrint } from '../../box/parts/flipstand.js';
import classicStrings from '../../i18n/scenes/memories.js';
import strings from '../../i18n/scenes3d/memories.js';

register(classicStrings);
register(strings);

const MAX_PHOTOS = 5;
const HALF_PI = Math.PI / 2;

/** Timings in ms (the classic scene's). */
const T = {
  auto: 4500,        // auto-advance period, until the viewer's first move
  ctaAfterAll: 1100, // every photo has been in front -> the Continue button
  ctaSingle: 2500,   // one photo -> the Continue button
  hint: 1450,        // after the stand is up, before the first swipe hint (classic: 2.4 s after the drop began)
  hintShow: 3200,    // how long a hint stays up
  idleHint: 5000,    // after the viewer stopped the slideshow: idle before a reminder
  idleCta: 15000,    // ...and before the button appears anyway
  wheelGap: 220,     // quiet time that ends one wheel / trackpad gesture
};
const SLOP = 10;     // px before a press becomes a swipe
const FLICK = 0.35;  // px per ms toward the flip: a flick completes it

/* Where the stand is glued: on the inner east panel (layer 2, side 1), a quarter of the way along it,
   its front turned 35° from the panel's outward axis toward the front of the box (DESIGN §4.7). */
const MOUNT = { layer: 2, side: 1, out: 0.25, along: 0.04, turn: (35 * Math.PI) / 180 };
// Shot: DESIGN start values centre (0.72, 0.3, 0.05), radius 0.55, direction (0.82, 0.45, 0.57). Tuned:
//   the centre is taken from the stand itself (half way up its photos, just in front);
//   the radius per screen, so the photo, the precious content, is big (a phone's width is the limit, a wide
//   screen's height);
//   the lens a little lower (24° -> 21° portrait, 16° wide): the photos lean back 18°, so they face it, and
//   on wide screens the far panels sink toward the horizon and leave dark table behind the text column.
const SHOT = { local: [0, 0.26, 0.04], portrait: { radius: 0.3, dir: [0.82, 0.38, 0.57] }, wide: { radius: 0.31, dir: [0.82, 0.28, 0.57] } };
const OPEN_CROSS = { center: [0, 0.35, 0], radius: 1.55, dir: [0.35, 0.85, 0.65] };
const PORTRAIT = 0.9; // width / height below which the portrait composition is used (matches the CSS)
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;

/* ------------------------------------------------------------------ the stand, once per film world */
const built = new WeakMap(); // fw -> Promise<stand>
function partsFor(fw, gift, { small = false } = {}) {
  let p = built.get(fw);
  if (p) return p;
  p = (async () => {
    const T3 = fw.THREE;
    const photos = (gift.photos || []).slice(0, MAX_PHOTOS).map((ph) => ({ url: ph.url, caption: ph.caption || '' }));
    const stand = await createFlipStand(T3, fw.kit, {
      photos,
      maxSide: small ? 256 : fw.stage && fw.stage.tier === 'low' ? 768 : 1024,
      scope: fw.scope,
      fade: fw.reduced,
      tier: fw.stage ? fw.stage.tier : 'mid',
      rand: randomFor(gift, 'flipstand'),
      onMove: () => fw.shadowDirty(),
    });
    mountFlipStand(T3, fw.box, stand, MOUNT);
    fw.keep('flipstand', stand);
    // photo textures go to the GPU now, not on the first frame they are seen
    try { stand.object.traverse((o) => { const ms = o.material ? [].concat(o.material) : []; for (const m of ms) if (m.map && !m.map.userData.shared) fw.scope.renderer.initTexture(m.map); }); } catch { /* best effort */ }
    return stand;
  })();
  built.set(fw, p);
  p.catch(() => built.delete(fw));
  return p;
}

/** The scene's finished state: the east wall open, the stand standing, photo 1 in front, small textures. */
async function settle(fw, gift) {
  const stand = await partsFor(fw, gift, { small: true });
  fw.box.walls[MOUNT.layer][MOUNT.side].rotation.x = HALF_PI;
  stand.finish();
  stand.snapTo(0);
  stand.update(0);
  await stand.shrink();
  fw.shadowDirty();
  fw.renderOnce();
}

/** No photos: the east wall still opens (the finale shows a full cross), bare, with its dabu border. */
function settleBare(fw) {
  fw.box.walls[MOUNT.layer][MOUNT.side].rotation.x = HALF_PI;
  if (!fw.parts['memories-bare']) fw.keep('memories-bare', createBarePrint(fw.THREE, fw.kit, fw.box, { layer: MOUNT.layer, side: MOUNT.side }));
  fw.shadowDirty();
  fw.renderOnce();
}

const plays = (gift) => !!(gift && gift.photos && gift.photos.length > 0);
registerScene('memories', { settle, settleBare, plays });

/* ------------------------------------------------------------------ framing */
function shotOf(T3, s) {
  return { center: new T3.Vector3(...s.center), radius: s.radius, dir: new T3.Vector3(...s.dir) };
}

/** The stand's centre in the world once its wall lies open (whatever the wall's angle right now). */
function standCentre(fw, stand) {
  const T3 = fw.THREE;
  const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
  const was = hinge.rotation.x;
  hinge.rotation.x = HALF_PI;
  hinge.updateWorldMatrix(true, true);
  const c = stand.object.localToWorld(new T3.Vector3(...SHOT.local));
  hinge.rotation.x = was;
  hinge.updateWorldMatrix(true, true);
  return c;
}

/**
 * The shot for this screen. Portrait: the caption on top, the photo's slip and the button below: the stand
 * fills the width between, with headroom for a photo going over the top. Wide: the stand stands left of
 * centre (the upright south wall, the lid and the lock fall out of the frame on its left) with its slip under
 * it; the caption and the button make a column on the right, over the far table the lamp leaves dark.
 */
function shotFor(fw, stand, captionBottom) {
  const T3 = fw.THREE;
  const centre = standCentre(fw, stand);
  const safe = (sz) => {
    const W = sz.w;
    const H = sz.h;
    if (!isPortrait(sz)) {
      // the stand left of centre, the caption column (and later the button) on the right over the far table
      return { top: Math.round(H * 0.08), bottom: Math.round(Math.max(H * 0.2, 120)), left: Math.round(W * 0.04), right: Math.round(Math.min(W * 0.42, 620)) };
    }
    // headroom above the stand: a photo turned over the top stands up there for a moment
    const cb = Math.max(0, Number(captionBottom()) || 0);
    return { top: Math.round(Math.max(cb + 18, H * 0.17) + H * 0.1), bottom: Math.round(Math.max(H * 0.25, 205)), left: 6, right: 6 };
  };
  return (size) => {
    const c = isPortrait(size) ? SHOT.portrait : SHOT.wide;
    return { center: centre.clone(), radius: c.radius, dir: new T3.Vector3(...c.dir), safe };
  };
}

/** Earlier scenes opened the box (the outer and jaali walls lie flat)? Else this world is fresh. */
const boxIsOpen = (fw) => fw.box.walls[0].every((w) => w.rotation.x > HALF_PI - 0.01);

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
  id: 'memories',
  backdrop: 'none',
  chrome: 'dark',

  shouldPlay: plays,

  preload(gift, ctx) {
    // Only when the previous scene is a 3D one (the world is up): the stand goes onto the east wall now,
    // folded flat and hidden, its photos decoded and uploaded, its shaders compiled before it is seen.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => partsFor(fw, ctx.gift || gift).then(() => fw.precompile())).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal } = ctx;
    const reduced = prefersReducedMotion();
    const gift = ctx.gift;
    const n = Math.min(MAX_PHOTOS, gift.photos.length);
    if (!n) return;
    const loop = n >= 3;

    const fw = await ctx.world();
    await fw.catchUp('memories');
    const fresh = !boxIsOpen(fw);
    // scenes 1-4 leave the lid off, the outer and jaali walls open and the inner north wall down (§4.0)
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [2] });
    const s = await ctx.three();
    const built0 = built.has(fw);
    const stand = await partsFor(fw, gift);
    if (signal.aborted) throw abortError();
    // made just now (no 3D scene before this one ran preload): compile its shaders off the main thread
    // first where the GPU can (KHR_parallel_shader_compile), but never wait on it for more than a moment
    const parallel = (() => { try { return s.renderer.extensions.has('KHR_parallel_shader_compile'); } catch { return false; } })();
    if (!built0 && parallel) await Promise.race([fw.precompile(), new Promise((r) => setTimeout(r, 1200))]);
    if (signal.aborted) throw abortError();
    stand.finish();
    stand.snapTo(0); // a replayed scene starts from photo 1
    stand.update(0);
    if (fresh) {
      // nothing earlier played in this world (the dev harness, a partly classic film): the lamp is already
      // on by now (scene 3 switched it), so start there instead of easing out of the lock screen's light
      fw.world.setTime('lamp', { duration: 0 });
      fw.world.setWindow(0);
      fw.renderOnce(); // a world made just now: let the camera rig learn the screen size before the cut
      fw.frame(shotOf(fw.THREE, OPEN_CROSS), { cut: true });
    }

    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (signal.aborted) { fail(); return; }
      signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const guard = (p) => Promise.race([p, aborted]);

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, Math.max(0, ms));
      timers.add(id);
      return id;
    };
    const cancel = (id) => { if (id) { clearTimeout(id); timers.delete(id); } };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---- DOM ---- */
    stage.classList.add('fs3');
    const title = h('h2', { class: 'bx-caption__title' });
    const sub = h('p', { class: 'bx-caption__sub' });
    const caption = h('div', { class: 'bx-caption fs3-caption' }, title, sub);
    const art = h('p', { class: 'fs3-sr' });
    const hit = h('button', { class: ['bx-hit', 'fs3-photo'], type: 'button' });
    const capText = h('p', { class: 'fs3-cap' });
    const dotsWrap = n > 1 ? h('div', { class: 'fs3-dots', attrs: { role: 'group' } }) : null;
    const dots = dotsWrap ? Array.from({ length: n }, () => {
      const b = h('button', { class: 'fs3-dot', type: 'button' }, h('span', { class: 'fs3-dot__pip', attrs: { 'aria-hidden': 'true' } }));
      dotsWrap.appendChild(b);
      return b;
    }) : [];
    const under = h('div', { class: 'bx-slip fs3-under' }, capText, dotsWrap);
    const pin = h('div', { class: 'fs3-pin' }, under);
    stage.append(art, caption, hit, pin);
    hit.hidden = true;
    s.anchor(hit, stand.frontAnchor, { size: 0.34, minPx: 56 });
    s.anchor(pin, stand.footAnchor, { offsetY: 6 });

    let index = 0;
    const photoAt = (i) => gift.photos[i] || {};
    const renderText = () => {
      title.textContent = t('memories.title');
      sub.textContent = t('memories3d.sub', { n });
      art.textContent = t('memories3d.art');
      const missing = stand.missing(index) ? ` ${t('memories.missing')}` : '';
      hit.setAttribute('aria-label', `${t('memories3d.photo', { n: index + 1, total: n })}${missing}`);
      if (dotsWrap) dotsWrap.setAttribute('aria-label', t('memories.dotsAria'));
      dots.forEach((b, i) => b.setAttribute('aria-label', t('memories.dotAria', { n: i + 1 })));
    };
    let shownCap = null;
    const paintCaption = () => {
      const text = String(photoAt(index).caption || '').trim();
      shownCap = index;
      capText.textContent = text; // the sender's words: textContent only
      capText.classList.toggle('is-empty', !text);
      under.classList.toggle('is-bare', !text && !dotsWrap); // a lone photo without words: no slip at all
    };
    let capTimer = 0;
    /** The photo in front changed: dots and labels now; the caption's words when the new face shows. */
    const settleCaption = () => {
      if (capText.getAnimations) for (const a of capText.getAnimations()) a.cancel();
      capText.style.opacity = '';
    };
    const syncPhoto = (delay = 0) => {
      dots.forEach((b, i) => { if (i === index) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      renderText();
      clearTimeout(capTimer);
      if (!delay || shownCap === index) {
        if (shownCap !== index) paintCaption();
        settleCaption();
        return;
      }
      animate(capText, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-in' });
      capTimer = later(() => {
        paintCaption();
        settleCaption();
        animate(capText, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out', fill: 'none' });
      }, delay);
    };
    ctx.cleanup(() => clearTimeout(capTimer));
    syncPhoto();
    ctx.onLang(renderText);
    const enter = (el) => { el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };

    /* ---- framing: the subject fits the room the text leaves ---- */
    const captionBottom = () => caption.getBoundingClientRect().bottom - stage.getBoundingClientRect().top;
    const shotAt = shotFor(fw, stand, captionBottom);
    let portrait = isPortrait(s.size);
    s.onResize((size) => {
      if (isPortrait(size) === portrait) return;
      portrait = isPortrait(size);
      fw.frame(shotAt(size), { duration: 700 });
    });
    // wide screens: the Continue button joins the caption's column (css/scenes3d/memories.css reads these)
    const placeColumn = () => {
      const sr = stage.getBoundingClientRect();
      const cr = caption.getBoundingClientRect();
      stage.style.setProperty('--fs3-col-left', `${Math.round(cr.left - sr.left)}px`);
      stage.style.setProperty('--fs3-cta-top', `${Math.round(cr.bottom - sr.top + 22)}px`);
    };
    placeColumn();
    const ro = new ResizeObserver(() => placeColumn());
    ro.observe(caption);
    ro.observe(stage);
    ctx.cleanup(() => ro.disconnect());

    /* ---- 1. the lamp, the fan; the inner east wall folds down and the stand stands up with it ---- */
    fw.world.setTime('lamp');
    fw.world.setWindow(0);
    ctx.audio.ambience('fan');
    enter(caption);
    const hinge = fw.box.walls[MOUNT.layer][MOUNT.side];
    if (hinge.rotation.x < HALF_PI - 0.01) {
      if (reduced) {
        await ctx.veil(() => {
          hinge.rotation.x = HALF_PI;
          stand.update(0);
          fw.frame(shotAt(s.size), { cut: true });
          fw.shadowDirty();
          fw.renderOnce();
        }, fw.roomColor());
      } else {
        const fell = fw.box.drop(MOUNT.layer, {
          order: [MOUNT.side],
          onLand: () => { ctx.audio.sfx('slap', { weight: 0.5 }); haptic('land'); fw.rig.shake(0.0025); fw.shadowDirty(); },
        });
        await ctx.sleep(120); // the camera leans in just after the mechanism it follows
        fw.frame(shotAt(s.size), { duration: 1400 });
        await guard(fell);
      }
    } else {
      fw.frame(shotAt(s.size), { duration: 1400 });
    }
    if (signal.aborted) throw abortError();
    hit.hidden = false;
    enter(under);

    /* ---- seen photos, the button ---- */
    const seen = new Set();
    let done = false;
    let ctaQueued = false;
    let ctaShown = false;
    let lastVia = 'pointer';
    let resolveReady;
    const ready = new Promise((r) => { resolveReady = r; });

    let hintOff = null;
    let hintTimer = 0;
    function clearHint() {
      cancel(hintTimer);
      hintTimer = 0;
      if (hintOff) { hintOff(); hintOff = null; }
    }
    function showHint() {
      if (hintOff || ctaShown || done || n < 2) return;
      hintOff = ctx.gestureHint(hit, 'drag');
      hintTimer = later(clearHint, T.hintShow);
    }
    ctx.cleanup(clearHint);

    let autoOn = n > 1;
    let autoTimer = 0;
    let idleHintTimer = 0;
    let idleCtaTimer = 0;

    function openCta() {
      if (ctaShown || done) return;
      ctaShown = true;
      clearHint();
      cancel(idleHintTimer);
      cancel(idleCtaTimer);
      resolveReady();
    }
    function markSeen(i) {
      if (seen.has(i)) return;
      seen.add(i);
      if (seen.size === n && !ctaQueued) {
        ctaQueued = true;
        cancel(idleHintTimer);
        cancel(idleCtaTimer);
        later(openCta, n === 1 ? T.ctaSingle : T.ctaAfterAll);
      }
    }

    /* ---- auto-advance, stopped for good by the viewer's first move ---- */
    function scheduleAuto() {
      cancel(autoTimer);
      if (autoOn) autoTimer = later(autoTick, T.auto);
    }
    function autoTick() {
      if (!autoOn || done) return;
      if (!document.hidden && !drag) go(index + 1, 'auto');
      scheduleAuto();
    }
    function interact() {
      if (autoOn) { autoOn = false; cancel(autoTimer); }
      clearHint();
      cancel(idleHintTimer);
      cancel(idleCtaTimer);
      if (ctaQueued || ctaShown || n < 2) return;
      idleHintTimer = later(showHint, T.idleHint);
      idleCtaTimer = later(openCta, T.idleCta);
    }

    /* ---- turning photos over ---- */
    function go(next, via) {
      if (done) return;
      const user = via !== 'auto';
      if (user) { lastVia = via === 'key' ? 'key' : 'pointer'; interact(); }
      // round and round with 3+ photos; with 2, only the slideshow and a tap go back to the first
      const wrap = loop || via === 'auto' || via === 'tap';
      let target = next;
      if (target > n - 1) target = wrap ? 0 : n - 1;
      if (target < 0) target = wrap ? n - 1 : 0;
      if (target === index) { stand.settleDrag(); return; }
      const steps = Math.abs(target - index);
      index = target;
      stand.flipTo(target, { fade: reduced }).catch(() => {});
      if (!user) clearHint(); // the ring would sit over a photo that is turning away
      markSeen(index);
      // the words change as the new face comes up: half a turn in, or at the cross-fade's end
      syncPhoto(reduced ? 120 : via === 'drag' ? 160 : 300 + (steps - 1) * 90);
    }
    function nextUnseen() {
      for (let k = 1; k <= n; k++) {
        const j = (index + k) % n;
        if (!seen.has(j)) return j;
      }
      return (index + 1) % n;
    }

    /* ---- swipe: anywhere on the scene, in any direction ---- */
    let drag = null;
    let suppressClick = false;
    const span = () => clamp(s.pixelsPerUnit(stand.frontAnchor) * 0.36, 120, 360); // px for a whole turn
    ctx.listen(stage, 'pointerdown', (e) => {
      suppressClick = false;
      if (done || drag || n < 2) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const el = e.target instanceof Element ? e.target : null;
      const control = el && el.closest('button, a, input, select, textarea');
      if (control && control !== hit) return; // the dots and the Continue button do their own thing
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, axis: 'x', dir: 1, p: 0, samples: [[e.timeStamp, e.clientX, e.clientY]] };
      if (e.pointerType === 'mouse') e.preventDefault(); // no text selection
    });
    ctx.listen(stage, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      const dy = e.clientY - drag.y0;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < SLOP) return;
        drag.moved = true;
        drag.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        drag.dir = (drag.axis === 'x' ? dx : dy) < 0 ? 1 : -1; // left or up: next; right or down: previous
        try { stage.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
        stage.classList.add('is-dragging');
        interact();
        lastVia = 'pointer';
      }
      if (e.cancelable) e.preventDefault();
      drag.samples.push([e.timeStamp, e.clientX, e.clientY]);
      if (drag.samples.length > 12) drag.samples.shift();
      const along = drag.axis === 'x' ? dx : dy;
      drag.p = clamp((-along * drag.dir) / span(), 0, 1);
      if (!reduced) stand.drag(drag.dir * drag.p);
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      stage.classList.remove('is-dragging');
      if (!d.moved) return; // a tap: the photo button's click (if it was on the photo)
      suppressClick = true;
      later(() => { suppressClick = false; }, 400);
      const released = e.type === 'pointerup';
      const k = d.axis === 'x' ? 1 : 2;
      const recent = d.samples.filter(([ts]) => e.timeStamp - ts <= 110);
      const v = recent.length ? (-((d.axis === 'x' ? e.clientX : e.clientY) - recent[0][k]) * d.dir) / Math.max(16, e.timeStamp - recent[0][0]) : 0;
      const dist = d.p * span();
      const commit = released && (reduced ? dist >= 40 || v >= FLICK : d.p >= 0.5 || (v >= FLICK && d.p >= 0.04));
      if (commit) go(index + d.dir, 'drag');
      else stand.settleDrag();
    };
    ctx.listen(stage, 'pointerup', endDrag);
    ctx.listen(stage, 'pointercancel', endDrag);
    ctx.listen(stage, 'lostpointercapture', (e) => { if (drag && drag.moved && e.pointerId === drag.id) endDrag(e); });
    ctx.cleanup(() => { if (drag) { drag = null; stand.settleDrag(); } });

    /* ---- a tap on the photo (or Enter / Space on its button) turns it over ---- */
    ctx.listen(hit, 'click', (e) => {
      if (suppressClick) { suppressClick = false; return; }
      if (done) return;
      if (n === 1) { stand.nudge(); return; }
      go(index + 1, e.detail === 0 ? 'key' : 'tap');
    });

    /* ---- wheel / trackpad: one photo per gesture ---- */
    let wheelAcc = 0;
    let wheelLocked = false;
    let wheelTimer = 0;
    ctx.listen(stage, 'wheel', (e) => {
      if (done || n < 2) return;
      const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!delta) return;
      e.preventDefault();
      cancel(wheelTimer);
      wheelTimer = later(() => { wheelLocked = false; wheelAcc = 0; }, T.wheelGap);
      if (wheelLocked) return;
      wheelAcc += e.deltaMode === 1 ? delta * 16 : delta;
      if (Math.abs(wheelAcc) >= 36) {
        wheelLocked = true;
        go(index + Math.sign(wheelAcc), 'wheel');
        wheelAcc = 0;
      }
    }, { passive: false });

    /* ---- dots + keyboard ---- */
    dots.forEach((b, i) => ctx.listen(b, 'click', (e) => go(i, e.detail === 0 ? 'key' : 'dot')));
    ctx.listen(document, 'keydown', (e) => {
      if (done || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target instanceof Element ? e.target : null;
      const control = el && el.closest('button, a, input, textarea, select, [contenteditable="true"]');
      const onDot = !!(control && control.classList.contains('fs3-dot'));
      const onPhoto = control === hit;
      const k = e.key;
      if (['ArrowRight', 'ArrowLeft', 'Home', 'End', 'PageDown', 'PageUp'].includes(k)) {
        if ((control && !onDot && !onPhoto) || n < 2) return;
        e.preventDefault();
        if (k === 'Home') go(0, 'key');
        else if (k === 'End') go(n - 1, 'key');
        else go(index + (k === 'ArrowRight' || k === 'PageDown' ? 1 : -1), 'key');
        if (onDot) dots[index].focus({ preventScroll: true });
        return;
      }
      if ((k === 'Enter' || k === ' ') && !control) {
        e.preventDefault();
        if (e.repeat) return;
        lastVia = 'key';
        if (ctaShown) {
          const cta = stage.querySelector('.film-cta');
          if (cta && !cta.disabled) cta.click();
        } else if (n > 1) go(nextUnseen(), 'key');
        else stand.nudge();
      }
    });

    /* ---- the photos land with a slap; the slideshow starts; hints ---- */
    if (!reduced) {
      // a photo lands on the board (or back on the stack): sound and a tick on contact, never at the start
      stand.onLand = (weight) => { ctx.audio.sfx('slap', { weight }); haptic('tick'); };
      ctx.cleanup(() => { stand.onLand = null; });
    }
    markSeen(0);
    if (n > 1) {
      scheduleAuto();
      later(() => { if (autoOn) showHint(); }, T.hint);
    }

    /* ---- the end ---- */
    await untilAbort(ready, signal);
    const pressed = ctx.continueButton({ label: () => t('memories.next') });
    if (lastVia === 'key') {
      const cta = stage.querySelector('.film-cta');
      if (cta) cta.focus({ preventScroll: true });
    }
    await pressed;
    done = true;
    autoOn = false;
    clearHint();
    // the photos stay on their stand for the rest of the film, at a quarter of the texture size
    stand.shrink().catch(() => {});
    fw.markDone('memories');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { partsFor, settle, settleBare, shotFor, standCentre, MOUNT, SHOT, T };
