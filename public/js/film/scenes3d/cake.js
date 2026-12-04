/**
 * Scene 3 · the cake, in the box (DESIGN §4.5). Verbs: light, hold-to-blow, cut.
 *
 * The paper cake has been inside the box all along (preload puts it there during scene 2). The camera
 * looks north over the cake, under the lamp with the fan running, toward scene 2's name pop-up standing
 * on the far end of the north panel. Tap each candle (a DOM .bx-hit.ck-candle button anchored over the
 * wax) to light it; 300 ms after the last one the lamp clicks off and the music box plays; hold anywhere
 * to blow (the flames lean away and go out nearest first, each leaving a glowing wick and a curl of smoke
 * that the breath carries up past their name); 700 ms of dark, the lamp clicks back on; tap the cake
 * (.bx-hit.ck-hit) and the front slice-box slides out onto the sal-leaf plate waiting in the box's corner,
 * which is lifted out of the box toward the viewer. The payoff: "The first slice is yours" over
 * "Happy Birthday, {name}" wiped in, and "tap anywhere" under it.
 *   trick-candle: one candle sputters back 900 ms after the blow ("Ha! Once more."), and they hold again.
 *   cake-name: the top carries "Happy Birthday {firstName}" piped in the gift's language; the slice
 *   takes the end of the name with it.
 *
 * The caption lives over the bare table the opened cross leaves; compose() measures every glyph against
 * the lit card around it for the camera the shot will put in place, and keeps it clear (§2.7 rule 7).
 *
 * The verbs never wait for the GPU: the caption and the buttons are live the moment the scene shows,
 * taps are kept, and the 3D cake follows them as soon as it is in view (at once in a whole film, where
 * the world and the cake already exist; after the world's cold start when the film begins here).
 *
 * Test hooks kept from the classic scene: .ck-candle, .ck-hit (hold, then tap to cut), then .film-tap.
 * The scene section carries data-phase (intro, light, lit, wish, blown, trick, cut, slicing, done).
 * Reduced motion: flames only flicker in opacity, the switch is instant, blowing dims then fades each
 * flame, no smoke, camera cuts, and the slice and plate are veiled into place (no slide, no lift).
 * `internals` (named export) gives look-dev, tests and the gate's prewarm the scene's building blocks.
 */
import { h, holdGesture, prefersReducedMotion, animate, abortError } from '../../core/dom.js';
import { register, tIn } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import { randomFor } from '../../three/random.js';
import { registerScene } from '../../box/film-world.js';
import { createCake, candleCount, CAKE } from '../../box/parts/cake.js';
import { createCameraRig } from '../../box/frame.js';
import { createPattal } from '../../box/parts/pattal.js';
import classicStrings from '../../i18n/scenes/cake.js';
import strings from '../../i18n/scenes3d/cake.js';
import addOnStrings from '../../i18n/addons.js';

register(classicStrings);
register(strings);
register(addOnStrings);

const BLOW_MS = 1200;
/*
 * Composition. DESIGN §4.5 starts the shot at centre (0, 0.22, 0.02), radius 0.42, direction
 * (0.15, 0.82, 0.55): looking north over the cake, toward scene 2's name pop-up standing on the far end of
 * the north panel. The camera keeps that heading (az ~20°, a little steeper) and stands back far enough
 * that the pop-up is in the frame behind the cake for the whole scene, so the signature moment (smoke from
 * the blown candles carried up toward their name) never needs the camera to hunt for it. The cake sits
 * off-centre and low, the name above it on the diagonal, and the caption lives over the bare table the
 * opened cross leaves: above the north arm on a phone held upright, in a column over the back-right
 * corner on wide screens. Every glyph's clearance from lit card is measured (compose(), below), not hoped.
 *   az/el: the camera's heading (degrees from +z toward +x) and height; center/radius: the frame.js sphere
 *   (its radius only grows, until the cake and the pop-up fit the room the text leaves); inset: that room.
 */
const LAYOUT = {
  portrait: {
    az: 18, el: 60, center: [0.03, 0.2, -0.42], radius: 0.44,
    inset: (sz, capBottom) => ({ top: Math.round(Math.max(capBottom + 18, sz.h * 0.2)), right: 8, bottom: Math.round(sz.h * 0.04), left: 8 }),
  },
  wide: {
    az: 22, el: 58, center: [0.03, 0.2, -0.38], radius: 0.52,
    inset: (sz) => ({ top: Math.round(sz.h * 0.05), right: Math.round(sz.w * 0.44), bottom: Math.round(sz.h * 0.04), left: Math.round(sz.w * 0.03) }),
  },
};
const PORTRAIT = 0.9;  // width / height below which the portrait composition is used (matches the CSS)
const layoutOf = (size) => (size.w / Math.max(1, size.h) < PORTRAIT ? 'portrait' : 'wide');
const CLEAR = 24;      // px every caption glyph keeps from lit card (DESIGN §2.7 rule 7)
const LAMP_ON = 0.4;   // how much lit candles light the box while the lamp is on (1 once it is off)
const OPEN_CROSS = { center: [0, 0.35, 0], radius: 1.55, dir: [0.35, 0.85, 0.65] };
// The leaf plate waits in the box's front-right corner, between the cake board and the inner walls, on
// the line of the slice that gets cut. (A plate under r 0.13 can't hold a 2 cm, 45° slice.) Turned so its
// rim, not a stray leaf tip, is what shows over the near wall while it waits.
const PATTAL_R = 0.135;
const PATTAL_REST = [0.266, 0, 0.266];
const PATTAL_YAW = 0.12;

const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';
/** The cake-name line in the gift's language ('Happy Birthday\nAnanya'): the name on its own piped line. */
const pipedText = (gift) => {
  const lang = gift.lang === 'hi' ? 'hi' : 'en';
  const name = firstName(gift.recipient);
  return name ? tIn(lang, 'addon.cake-name.piped', { name: `\n${name}` }) : tIn(lang, 'box.happy');
};

/* ------------------------------------------------------------------ the parts, once per film world */
const built = new WeakMap(); // fw -> Promise<{ cake, pattal }>
function partsFor(fw, gift) {
  let p = built.get(fw);
  if (p) return p;
  p = (async () => {
    const T = fw.THREE;
    const addOns = gift.addOns || {};
    const floor = fw.box.board; // the box floor's top
    const cake = createCake(T, fw.kit, {
      flavour: gift.cake,
      age: gift.age,
      trick: !!addOns['trick-candle'],
      piped: addOns['cake-name'] ? pipedText(gift) : null,
      scope: fw.scope,
      camera: fw.camera,
      light: fw.world.lights.candle,
    });
    cake.object.position.set(0, floor, 0);
    fw.keep('cake', cake);
    const pattal = createPattal(T, fw.kit, { radius: PATTAL_R, scope: fw.scope, rand: randomFor(gift, 'pattal') });
    pattal.setRest({ position: new T.Vector3(PATTAL_REST[0], floor + PATTAL_REST[1], PATTAL_REST[2]), quaternion: new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), PATTAL_YAW) });
    fw.keep('pattal', pattal);
    await cake.ready();
    fw.shadowDirty();
    return { cake, pattal };
  })();
  built.set(fw, p);
  p.catch(() => built.delete(fw));
  return p;
}

/**
 * Scenes 1 and 2 leave the box lidless and opened out (§4.0); fw.catchUp() settles them through their own
 * settle(). A guard for a film that starts here without them: the world's own ensureState() puts the box
 * in that state (the lid where scene 1 lands it, the walls flat), quietly, before the first frame.
 * Returns true when it had to change something (the camera then cuts instead of gliding in).
 */
function ensureBloom(fw) {
  const { box } = fw;
  const lidOn = box.lid.position.distanceTo(box.lidRest.position) < 0.01;
  const shut = [0, 1].some((L) => box.walls[L].some((w) => w.rotation.x < Math.PI / 2 - 0.01));
  if (!lidOn && !shut) return false;
  fw.ensureState({ lidOff: true, open: [0, 1] });
  fw.world.setWindow(0);
  fw.state = 'open2';
  fw.shadowDirty();
  return true;
}

/** The finished state of this scene: candles out, the first slice on the plate, the lamp on. */
async function settle(fw, gift) {
  ensureBloom(fw);
  const { cake, pattal } = await partsFor(fw, gift);
  cake.snapLit(false);
  cake.settleCut(pattal);
  pattal.setPose(0);
  if (fw.world.lights.candle) fw.world.lights.candle.intensity = 0;
  fw.world.setTime('lamp', { duration: 0 });
  fw.shadowDirty();
  fw.renderOnce();
}
registerScene('cake', { settle });

/* ------------------------------------------------------------------ the scene */
export default {
  id: 'cake',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    try { ctx.audio.preload('birthday'); } catch { /* best effort */ }
    // Only when the previous scene is a 3D one (the world is up): the cake goes into the box now, and
    // its shaders compile before the first candle, not on it.
    if (!document.querySelector('.film.has-3d')) return;
    ctx.world().then((fw) => partsFor(fw, ctx.gift || gift).then(() => fw.precompile())).catch(() => {});
  },

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    const gift = ctx.gift;
    const addOns = gift.addOns || {};
    try { ctx.audio.preload('birthday'); } catch { /* best effort */ }

    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (ctx.signal.aborted) { fail(); return; }
      ctx.signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => ctx.signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const guard = (p) => Promise.race([p, aborted]);

    let phase = 'intro';
    const setPhase = (p) => { phase = p; stage.dataset.phase = p; };
    setPhase('intro');
    // The verbs never wait for the GPU: the caption and the buttons are live at once, taps are kept,
    // and the 3D cake follows them as soon as it is in the box (at once, when scene 2 put it there).
    const total = candleCount(gift.age);
    const lit = new Array(total).fill(false);
    let cake = null;
    let pattal = null;
    let fw = null;
    let s = null;
    let T = null;

    /* ---------- DOM: the caption over the dark room, the anchored buttons */
    const eyebrow = h('p', { class: 'bx-caption__eyebrow' });
    const title = h('h2', { class: 'bx-caption__title' });
    const sub = h('p', { class: 'bx-caption__sub' });
    const caption = h('div', { class: 'bx-caption ck3-caption' }, eyebrow, title, sub);
    const art = h('p', { class: 'sr-only ck3-art' });
    const hit = h('button', { class: ['bx-hit', 'ck-hit', 'is-waiting'], type: 'button' });
    const candleWrap = h('div', { class: 'ck3-candles is-waiting' });
    const candleBtns = lit.map(() => h('button', { class: ['bx-hit', 'ck-candle'], type: 'button' }));
    candleWrap.append(...candleBtns);
    stage.append(art, caption, hit, candleWrap);

    let cap = { eyebrow: null, title: null, sub: null, vars: {} };
    let capVersion = 0;
    let onCaption = null; // set once the 3D is up: the composition re-measures the caption
    const nameText = () => (ctx.names.toFirst ? ctx.t('cake.happy', { name: ctx.names.toFirst }) : ctx.t('cake.happyAnon'));
    const capText = () => {
      eyebrow.textContent = cap.eyebrow ? ctx.t(cap.eyebrow, cap.vars) : '';
      eyebrow.hidden = !cap.eyebrow;
      title.textContent = cap.title === 'name' ? nameText() : cap.title ? ctx.t(cap.title, cap.vars) : '';
      sub.textContent = cap.sub ? ctx.t(cap.sub, cap.vars) : '';
      sub.hidden = !cap.sub;
      if (onCaption) onCaption();
    };
    /** Swap the caption: out 200 ms (ease-in), in 320 ms with a 2 px rise. */
    function setCaption(titleKey, subKey, vars = {}, eyebrowKey = null) {
      const same = cap.title === titleKey;
      cap = { eyebrow: eyebrowKey, title: titleKey, sub: subKey, vars };
      const v = ++capVersion;
      if (reduced || !title.textContent || same) { capText(); return; }
      animate(caption, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-in' }).then(() => {
        if (v !== capVersion || ctx.signal.aborted) return;
        capText();
        animate(caption, [{ opacity: 0, transform: 'translateY(2px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
      });
    }
    function setSub(subKey, vars = cap.vars) { cap = { ...cap, sub: subKey, vars }; capText(); }

    const digits = Number.isInteger(gift.age) && gift.age > 0 ? String(gift.age).slice(0, 3).split('') : null;
    const hitKey = () => ({ light: 'cake.hitLight', wish: 'cake.hitBlow', trick: 'cake.hitBlow', cut: 'cake.hitCut' }[phase] || 'cake.hitIdle');
    function renderAria() {
      hit.setAttribute('aria-label', ctx.t(hitKey(), { total: phase === 'trick' ? 1 : total }));
      candleBtns.forEach((b, i) => {
        const vars = { i: i + 1, n: total, d: digits ? digits[i] : undefined };
        const key = lit[i] ? 'cake.candleLit' : (digits ? 'cake.candleDigit' : 'cake.candle');
        b.setAttribute('aria-label', ctx.t(key, vars));
      });
      return lit.filter(Boolean).length;
    }
    function renderAll() {
      capText();
      renderAria();
      art.textContent = ctx.t('cake3d.art');
    }
    renderAll();
    ctx.onLang(renderAll);

    /* ---------- gesture hints after a short idle */
    let hintTimer = 0;
    let hintOff = null;
    const clearHint = () => { clearTimeout(hintTimer); hintTimer = 0; if (hintOff) { hintOff(); hintOff = null; } };
    const showHint = (el, kind, delay) => {
      clearHint();
      hintTimer = setTimeout(() => { if (!ctx.signal.aborted && el.isConnected && !el.hidden) hintOff = ctx.gestureHint(el, kind); }, delay);
    };
    ctx.cleanup(clearHint);

    // Keyboard users get the cake focused for them; mouse and touch users never see a focus ring.
    let keyboardMode = false;
    ctx.listen(document, 'keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) keyboardMode = true; }, true);
    ctx.listen(document, 'pointerdown', () => { keyboardMode = false; }, true);
    const nothingFocused = () => !document.activeElement || document.activeElement === document.body;
    const focusHit = () => {
      const a = document.activeElement;
      const inside = a && a !== document.body && stage.contains(a);
      if (inside || (keyboardMode && nothingFocused())) { try { hit.focus({ preventScroll: true }); } catch { /* ignore */ } }
    };

    /* ---------- 2. light the candles (live from the first frame) */
    let resolveLit = null;
    const allLit = new Promise((r) => { resolveLit = r; });
    const nextUnlit = () => lit.findIndex((v) => !v);
    function ignite(i) {
      if (i < 0 || i >= total || lit[i] || phase !== 'light') return;
      // always a tap or a key press: if sound is still locked, this gesture unlocks it (the song later)
      if (!ctx.audio.isUnlocked()) { ctx.audio.unlock(); ctx.audio.ambience('fan'); }
      lit[i] = true;
      if (cake) cake.light(i, { reduced }).catch(() => {});
      ctx.audio.sfx('light');
      haptic('tick');
      candleBtns[i].setAttribute('aria-disabled', 'true');
      const n = renderAria();
      clearHint();
      if (n >= total) {
        setPhase('lit');
        resolveLit();
      } else {
        setSub('cake3d.lightSub', { n: total - n, total });
        const j = nextUnlit();
        if (j >= 0 && cake) showHint(candleBtns[j], 'tap', 2600);
      }
    }
    candleBtns.forEach((btn, i) => ctx.listen(btn, 'click', (e) => {
      e.stopPropagation();
      if (phase === 'light') ignite(lit[i] ? nextUnlit() : i);
    }));

    // the cake itself: lights the next candle, and later cuts (never from a key held over from the blow)
    let lastFreshKey = 0;
    let cutArmedAt = 0;
    let resolveCut = null;
    const cutTapped = new Promise((r) => { resolveCut = r; });
    ctx.listen(hit, 'keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (!e.repeat) lastFreshKey = performance.now();
      else if (phase !== 'light') e.preventDefault();
    });
    const tryCut = () => { if (phase !== 'cut') return; setPhase('slicing'); clearHint(); resolveCut(); };
    ctx.listen(hit, 'click', (e) => {
      if (phase === 'light') { ignite(nextUnlit()); return; }
      if (phase === 'cut') {
        if (e.detail === 0 && lastFreshKey < cutArmedAt) return;
        tryCut();
      }
    });
    // Space / Enter with nothing focused still works: it focuses the cake and acts on it
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== ' ' && e.key !== 'Enter') || !nothingFocused()) return;
      if (!['light', 'wish', 'trick', 'cut'].includes(phase)) return;
      e.preventDefault();
      try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
      if (e.repeat) return;
      lastFreshKey = performance.now();
      if (phase === 'light') ignite(nextUnlit());
      else if (phase === 'cut') tryCut();
      else hit.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true }));
    });

    setPhase('light');
    setCaption('cake3d.light', 'cake3d.lightSub', { n: total, total });
    renderAria();

    /* ---------- 1. the box under the lamp, the cake in it; the camera looks over it toward their name */
    fw = await ctx.world();
    await fw.catchUp('cake');
    s = await ctx.three();
    T = fw.THREE;
    const fresh = ensureBloom(fw);
    ({ cake, pattal } = await partsFor(fw, gift));
    if (ctx.signal.aborted) throw abortError();
    cake.setCalm(reduced);
    cake.setLightScale(LAMP_ON); // the lamp is on: the flames only warm the cake a little
    // the flames follow the taps that came before the cake was in view
    cake.candles.forEach((c, i) => { if (lit[i] && !c.lit) cake.light(i, { reduced }).catch(() => {}); else if (!lit[i] && c.lit) cake.snapLit(false); });
    if (fresh) fw.frame({ ...shotOf(T, OPEN_CROSS) }, { cut: true });
    hit.classList.remove('is-waiting');
    candleWrap.classList.remove('is-waiting');
    s.anchor(hit, cake.hitAnchor, { size: 0.5, minPx: 44 });
    cake.candles.forEach((c, i) => { if (candleBtns[i]) s.anchor(candleBtns[i], c.anchor, { size: 0.06, minPx: 44 }); });

    /* framing: the cake and the name pop-up fit the room the text leaves, and every caption glyph keeps
       clear of lit card (measured against where the camera will be, see compose()) */
    let plan = null;
    const glyphsNow = () => captionGlyphs([eyebrow, title, sub, stage.querySelector('.film-tap__label')], s.canvas.getBoundingClientRect());
    const sameInsets = (a, b) => {
      const sz = { w: s.size.w, h: s.size.h };
      const x = a.shot.safe(sz);
      const y = b.shot.safe(sz);
      return ['top', 'right', 'bottom', 'left'].every((k) => Math.abs(x[k] - y[k]) < 3);
    };
    /** Measure the caption where the CSS puts it, compose, move it (wide screens), re-frame if the shot changed. */
    function recompose({ duration = 700, force = false } = {}) {
      if (!cake || ctx.signal.aborted) return null;
      caption.style.left = caption.style.right = caption.style.top = '';
      const size = { w: s.size.w, h: s.size.h };
      // once the plate is offered it is lit card too: measure it where it is held up
      const offered = phase === 'slicing' || phase === 'done';
      const pose = pattal.pose;
      if (offered) pattal.setPose(1);
      const prefer = plan && plan.layout === layoutOf(size) && plan.size && plan.size.w === size.w && plan.size.h === size.h ? plan.move : null;
      const next = compose(T, fw, cake, { size, glyphs: glyphsNow(), extra: offered ? [pattal.object] : [], prefer });
      next.size = size;
      if (offered) pattal.setPose(pose);
      if (next.move && (next.move.dx || next.move.dy)) {
        caption.style.left = `${caption.offsetLeft + next.move.dx}px`;
        caption.style.right = 'auto';
        caption.style.top = `${caption.offsetTop + next.move.dy}px`;
      }
      const changed = force || !plan || plan.layout !== next.layout || Math.abs(plan.shot.radius - next.shot.radius) > 0.004 || !sameInsets(plan, next);
      if (changed || !plan) plan = next;
      else { plan.move = next.move; plan.size = size; }
      placeTap();
      return changed ? fw.frame(plan.shot, { duration }) : null;
    }
    // the player's "tap anywhere" hint goes under the caption, in the same dark corner (css/scenes3d/cake.css)
    function placeTap() {
      const r = caption.getBoundingClientRect();
      const host = stage.getBoundingClientRect();
      stage.style.setProperty('--ck3-tap-x', `${Math.round(r.left - host.left)}px`);
      stage.style.setProperty('--ck3-tap-y', `${Math.round(r.bottom - host.top + 4)}px`);
    }
    /** The plate's offered pose for the camera the plan puts in place. */
    const reoffer = () => { if (plan) offerPose(T, fw, pattal, cake, plan.cam, s.size); };
    s.onResize(() => {
      recompose({ duration: 700 });
      if (phase === 'slicing' || phase === 'done') { reoffer(); fw.shadowDirty(); }
    });
    // the caption changes (a new step, a language): measure again (a moved caption is moved while it is faded)
    onCaption = () => { recompose({ duration: 900 }); };
    ctx.listen(document.fonts, 'loadingdone', () => recompose({ duration: 900 }));
    fw.world.setTime('lamp');
    fw.world.setWindow(0);
    ctx.audio.ambience('fan');
    const framed = recompose({ duration: 1400, force: true }) || Promise.resolve();
    framed.then(() => { if (phase === 'light') { focusHit(); const j = nextUnlit(); if (j >= 0) showHint(candleBtns[j], 'tap', 1200); } }).catch(() => {});
    await guard(allLit);

    // From here the whole cake (and the whole screen) is the control: retire the candle buttons.
    if (candleWrap.contains(document.activeElement)) { try { hit.focus({ preventScroll: true }); } catch { /* ignore */ } }
    for (const b of candleBtns) b.tabIndex = -1;
    candleWrap.inert = true;
    candleWrap.setAttribute('aria-hidden', 'true');

    /* ---------- 3. lights off for the candles, the song, make a wish */
    await ctx.sleep(300);
    ctx.audio.sfx('ratchet');
    fw.world.setTime('dark', { duration: reduced ? 0 : 120 });
    cake.setLightScale(1); // now they are the only light
    ctx.audio.ambience(null, { fade: 1.5 });
    ctx.audio.playMusic('birthday', { then: 'theme' });
    setPhase('wish');
    setCaption('cake3d.wish', 'cake3d.wishSub');
    renderAria();
    focusHit();
    showHint(hit, 'hold', 900);

    /* ---------- 4. hold anywhere to blow */
    let loop = null;
    const stopLoop = () => { if (loop) { loop.stop(); loop = null; } };
    ctx.cleanup(stopLoop);
    ctx.cleanup(() => cake.blow(0));
    async function holdOnce() {
      // holdGesture (core/dom.js) completes inside an animation frame. Two more ways to complete, so a slow
      // or stalled GPU never swallows a real hold (the flames just lag behind): a wall-clock timer while
      // it is held, and the input events' own timestamps on release (on a blocked main thread the press
      // and the release can be handled back to back, long after they happened).
      const ctrl = new AbortController();
      const parentAbort = () => ctrl.abort();
      ctx.signal.addEventListener('abort', parentAbort, { once: true });
      let heldFrom = 0;
      let timer = 0;
      let downAt = 0;
      let upAt = 0;
      let done = null;
      const elsewhere = new Promise((r) => { done = r; });
      // the clock only counts when it runs on time: if the page was blocked, input queued behind the stall
      // (a release) goes first, and the release's own timestamps decide
      const armClock = (delay) => {
        clearTimeout(timer);
        const due = performance.now() + delay;
        timer = setTimeout(() => {
          if (upAt) return;
          if (performance.now() - due > 60) { armClock(60); return; }
          done('clock');
        }, delay);
      };
      const offs = [
        ctx.listen(stage, 'pointerdown', (e) => { downAt = e.timeStamp; upAt = 0; }, true),
        ctx.listen(stage, 'pointerup', (e) => { upAt = e.timeStamp; }, true),
        ctx.listen(stage, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { downAt = e.timeStamp; upAt = 0; } }, true),
        ctx.listen(stage, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') upAt = e.timeStamp; }, true),
      ];
      stage.classList.add('is-holdable');
      const gesture = holdGesture(stage, {
        ms: BLOW_MS,
        signal: ctrl.signal,
        onStart() {
          clearHint();
          heldFrom = performance.now();
          armClock(BLOW_MS + 40);
          stopLoop();
          loop = ctx.audio.blowLoop();
          setSub('cake3d.blowing');
        },
        onProgress(p) {
          cake.blow(p);
          if (loop) loop.setLevel(p);
        },
        onCancel() {
          clearTimeout(timer);
          const pressed = downAt && upAt > downAt ? upAt - downAt : performance.now() - heldFrom;
          if (pressed >= BLOW_MS) { done('events'); return; } // it was a full hold, handled late
          stopLoop();
          cake.blow(0);
          // a quick tap gets the instruction again, a real try gets "almost"
          if (pressed / BLOW_MS < 0.18) { setSub('cake3d.wishSub'); showHint(hit, 'hold', 300); } else { setSub('cake3d.blowAgain'); showHint(hit, 'hold', 2400); }
        },
      });
      gesture.catch(() => {});
      let how = null;
      try {
        how = await Promise.race([gesture.then(() => 'frame'), elsewhere]);
        if (how !== 'frame') ctrl.abort(); // done: let go of the gesture's listeners
        // a frame that came late (a stalled page) may have run before a quick release was handled:
        // let queued input land, then trust the press's own timestamps
        if (how === 'frame') await ctx.sleep(0);
      } catch (err) {
        if (ctx.signal.aborted) throw err;
      } finally {
        clearTimeout(timer);
        for (const off of offs) off();
        ctx.signal.removeEventListener('abort', parentAbort);
      }
      if (ctx.signal.aborted) throw abortError();
      if (how === 'frame' && downAt && upAt > downAt && upAt - downAt < BLOW_MS * 0.85) {
        stopLoop();
        cake.blow(0);
        setSub('cake3d.wishSub');
        showHint(hit, 'hold', 300);
        return false;
      }
      return true;
    }
    async function holdToBlow() {
      while (!(await holdOnce())) { /* a quick press on a stalled page: wait for a real hold */ }
      stage.classList.remove('is-holdable');
      stopLoop();
      clearHint();
      cake.blow(1);
    }
    async function blowOut() {
      setPhase('blown');
      setSub(null);
      renderAria();
      ctx.audio.sfx('whoosh', { duration: 0.4 });
      // the smoke is carried on toward their name (scene 2's pop-up, behind the cake: §4.5's signature)
      const pop = fw.parts.popup && fw.parts.popup.object;
      const toward = pop ? pop.getWorldPosition(new T.Vector3()) : null;
      await cake.out({ camera: fw.camera, reduced, toward });
    }
    await holdToBlow();
    await blowOut();

    /* ---------- the trick candle comes back */
    if (addOns['trick-candle'] && cake.trickIndex >= 0) {
      await ctx.sleep(900);
      cake.relight(cake.trickIndex, { reduced }).catch(() => {});
      ctx.audio.sfx('light');
      setPhase('trick');
      setCaption('addon.trick-candle.again', 'cake3d.wishSub');
      renderAria();
      focusHit();
      showHint(hit, 'hold', 1400);
      await holdToBlow();
      await blowOut();
    }

    /* ---------- 5. dark, the smoke rises; the lamp clicks back on */
    await ctx.sleep(700);
    ctx.audio.sfx('ratchet');
    fw.world.setTime('lamp', { duration: reduced ? 0 : 120 });
    cake.setLightScale(LAMP_ON);
    ctx.audio.ambience('fan');
    await ctx.sleep(reduced ? 0 : 240);

    /* ---------- 6. cut the first slice */
    setPhase('cut');
    cutArmedAt = performance.now();
    setCaption('cake3d.cut', 'cake3d.cutSub');
    renderAria();
    focusHit();
    showHint(hit, 'tap', 700);
    await guard(cutTapped);
    renderAria();
    ctx.audio.sfx('slice');
    haptic('tick');
    // where the plate is held up: beside the cut cake, toward the viewer, tipped toward the eye
    reoffer();
    if (reduced) {
      await ctx.veil(() => { cake.settleCut(pattal); pattal.setPose(1); fw.shadowDirty(); fw.renderOnce(); }, fw.roomColor());
    } else {
      await cake.cutSlice({ plate: pattal, signal: ctx.signal, onSettle: () => { ctx.audio.sfx('paper'); haptic('land'); fw.shadowDirty(); } });
      await pattal.lift({ duration: 800, signal: ctx.signal });
      fw.shadowDirty();
    }
    if (document.activeElement === hit) hit.blur();
    hit.hidden = true; // nothing left to do with the cake: "tap anywhere" takes over

    /* ---------- 7. the first slice is yours */
    setPhase('done');
    caption.classList.add('is-payoff');
    stage.classList.add('is-done');
    cap = { eyebrow: 'cake3d.done', title: 'name', sub: null, vars: {} };
    capVersion++;
    capText(); // measures again with the plate held up (and places the tap hint under the caption)
    if (!reduced) animate(title, [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], { duration: 900, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
    else animate(caption, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, essential: true });
    ctx.audio.sfx('chime', { notes: 3 });
    await ctx.sleep(reduced ? 300 : 900);
    const tapped = ctx.tapAnywhere({ delay: 200 });
    // once the hint is on screen, its line is measured with the caption's
    ctx.sleep(260).then(() => recompose({ duration: 900 })).catch(() => {});
    await tapped;

    // the plate goes back onto the base, the slice on it (it stays there for the rest of the film). It
    // settles on the world's own clock while the player fades this scene out: the tap moves on at once.
    if (reduced) await ctx.veil(() => { pattal.setPose(0); fw.shadowDirty(); fw.renderOnce(); }, fw.roomColor());
    else pattal.lower({ duration: 600 }).then(() => fw.shadowDirty()).catch(() => {});
    fw.markDone('cake');
  },
};

/** For look-dev and tests: the scene's building blocks. */
export const internals = { partsFor, ensureBloom, settle, compose, offerPose, goalCamera, captionGlyphs, LAYOUT, CLEAR, PATTAL_REST, PATTAL_R };

function shotOf(T, s) {
  return { center: new T.Vector3(...s.center), radius: s.radius, dir: new T.Vector3(...s.dir) };
}

function dirOf(T, az, el) {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

/** A camera standing where `shot` puts the film's camera once it settles (frame.js does the maths). */
function goalCamera(T, fw, shot, size) {
  const cam = fw.camera.clone();
  cam.aspect = size.w / Math.max(1, size.h);
  cam.updateProjectionMatrix();
  const rig = createCameraRig(T, cam);
  rig.update(0, size);
  rig.frame(shot, { cut: true });
  cam.updateMatrixWorld(true);
  return cam;
}

/** World point -> CSS px over the canvas, for a camera. */
function projector(T, cam, size) {
  const v = new T.Vector3();
  return (p) => {
    v.copy(p).project(cam);
    return { x: (v.x * 0.5 + 0.5) * size.w, y: (-v.y * 0.5 + 0.5) * size.h, ok: v.z > -1 && v.z < 1 };
  };
}

function cornersOf(T, b) {
  // an empty box, or one a not-yet-built geometry left non-finite, adds nothing
  if (b.isEmpty() || ![b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite)) return [];
  const out = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new T.Vector3(x, y, z));
  return out;
}
const cornersOfObject = (T, o) => cornersOf(T, new T.Box3().setFromObject(o));

/** What has to be in the frame: the cake with its flames, and scene 2's name pop-up (when it's there). */
function keyPoints(T, fw, cake) {
  const pts = [];
  const base = cake.object.getWorldPosition(new T.Vector3());
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    pts.push(new T.Vector3(Math.sin(a) * CAKE.boardR, 0, Math.cos(a) * CAKE.boardR).add(base));
  }
  pts.push(base.clone().add(new T.Vector3(0, CAKE.top + 0.22, -0.05))); // over the flame tips
  const pop = fw.parts.popup;
  if (pop && pop.object) pts.push(...cornersOfObject(T, pop.object));
  return pts;
}

/** Convex hull of 2D points (monotone chain). */
function convexHull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [];
  for (const x of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], x) <= 0) lo.pop(); lo.push(x); }
  const up = [];
  for (let i = p.length - 1; i >= 0; i--) { const x = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], x) <= 0) up.pop(); up.push(x); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/**
 * Lit card and things on the table, as screen polygons: the opened arms (the jaali lies on the outer
 * ones), the inner box, the name pop-up, the lid, the lock, the butter paper, and `extra` (the offered
 * plate). The bare table between them is where the caption may go.
 */
function litHulls(T, fw, project, extra = []) {
  const hulls = [];
  const add = (pts) => {
    const sp = [];
    for (const p of pts) { const q = project(p); if (!q.ok) return; sp.push([q.x, q.y]); }
    if (sp.length >= 3) hulls.push(convexHull(sp));
  };
  const { box } = fw;
  for (let side = 0; side < 4; side++) add(cornersOfObject(T, box.panel(0, side)));
  const inner = new T.Box3();
  for (let side = 0; side < 4; side++) inner.union(new T.Box3().setFromObject(box.panel(2, side)));
  add(cornersOf(T, inner));
  const things = [fw.parts.popup && fw.parts.popup.object, box.lid, fw.lock && fw.lock.object, fw.parts['butter-paper'] && fw.parts['butter-paper'].object, ...extra];
  for (const o of things) if (o) add(cornersOfObject(T, o));
  return hulls;
}

function insidePoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy || 1;
  const u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l));
  return Math.hypot(px - ax - u * dx, py - ay - u * dy);
}
/** Distance in px from a rect to a convex polygon (negative when they overlap). */
function rectPolyDist(r, poly) {
  const corners = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]];
  for (const [x, y] of corners) if (insidePoly(x, y, poly)) return -1;
  let d = Infinity;
  for (const [x, y] of poly) {
    const ox = Math.max(r.left - x, 0, x - r.right);
    const oy = Math.max(r.top - y, 0, y - r.bottom);
    if (!ox && !oy) return -1;
    d = Math.min(d, Math.hypot(ox, oy));
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    for (const [x, y] of corners) d = Math.min(d, segDist(x, y, a[0], a[1], b[0], b[1]));
  }
  return d;
}
function clearance(rects, hulls, dx = 0, dy = 0) {
  let d = Infinity;
  for (const r0 of rects) {
    const r = { left: r0.left + dx, right: r0.right + dx, top: r0.top + dy, bottom: r0.bottom + dy };
    for (const h of hulls) { d = Math.min(d, rectPolyDist(r, h)); if (d < 0) return d; }
  }
  return d;
}

/** The boxes of the caption's (and the tap hint's) glyphs, in CSS px over the canvas. */
function captionGlyphs(els, origin) {
  const out = [];
  for (const el of els) {
    if (!el || el.hidden || !el.isConnected || !el.textContent) continue;
    const range = document.createRange();
    range.selectNodeContents(el);
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      out.push({ left: r.left - origin.left, right: r.right - origin.left, top: r.top - origin.top, bottom: r.bottom - origin.top });
    }
  }
  return out;
}

/**
 * Wide screens: the smallest move of the caption that keeps every glyph CLEAR of lit card, or null.
 * `prefer` (the move already applied) wins while it still works, so a new sub-line never nudges it.
 */
function placeCaption(glyphs, hulls, size, prefer = null) {
  if (prefer && (prefer.dx || prefer.dy) && glyphs.length && clearance(glyphs, hulls, prefer.dx, prefer.dy) >= CLEAR) return { dx: prefer.dx, dy: prefer.dy };
  if (!glyphs.length || clearance(glyphs, hulls) >= CLEAR) return { dx: 0, dy: 0 };
  const b = glyphs.reduce((a, r) => ({ left: Math.min(a.left, r.left), right: Math.max(a.right, r.right), top: Math.min(a.top, r.top), bottom: Math.max(a.bottom, r.bottom) }), { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
  const STEP = 12;
  const cands = [];
  // never under the chrome (lang switch, sound) and never off screen
  for (let dy = Math.min(0, 64 - b.top); dy <= size.h - 16 - b.bottom; dy += STEP) {
    for (let dx = 16 - b.left; dx <= size.w - 16 - b.right; dx += STEP) cands.push([dx, dy, Math.abs(dx) + 1.4 * Math.abs(dy)]);
  }
  cands.sort((p, q) => p[2] - q[2]);
  for (const [dx, dy] of cands) if (clearance(glyphs, hulls, dx, dy) >= CLEAR) return { dx: Math.round(dx), dy: Math.round(dy) };
  return null;
}

/**
 * The shot for this screen, and where the caption goes. The frame.js sphere's radius grows from the
 * layout's until the cake (with its flames) and the name pop-up are inside the room the text leaves.
 * Then every caption glyph is measured against the lit card around it: an upright phone lowers the box
 * until the caption clears it; a wide screen moves the caption (as little as possible) over the bare
 * table, or, if there's no such place, moves the box left and tries again.
 *   glyphs: captionGlyphs() of the caption as the CSS places it; extra: more lit things (the plate);
 *   prefer: the caption move already applied (kept while it still clears).
 *   -> { shot, cam (the camera once it has arrived), move ({ dx, dy } for the caption, wide only), clear, layout }
 */
function compose(T, fw, cake, { size, glyphs = [], extra = [], prefer = null }) {
  const layout = layoutOf(size);
  const L = LAYOUT[layout];
  fw.scene.updateMatrixWorld();
  const pts = keyPoints(T, fw, cake);
  const capBottom = glyphs.reduce((m, r) => Math.max(m, r.bottom), 0);
  let ins = L.inset(size, capBottom);
  let best = null;
  const keep = (next) => { if (!best || next.clear > best.clear) best = next; };
  for (let round = 0; round < 6; round++) {
    const frozen = { ...ins };
    const shot = {
      center: new T.Vector3(...L.center), dir: dirOf(T, L.az, L.el), radius: L.radius,
      // frame.js re-solves on resize: this screen's room, or the layout's own for another size
      safe: (sz) => (sz.w === size.w && sz.h === size.h ? frozen : L.inset(sz, capBottom)),
    };
    let cam = goalCamera(T, fw, shot, size);
    const fits = (c) => {
      const P = projector(T, c, size);
      return pts.every((p) => { const q = P(p); return q.ok && q.x >= frozen.left + 4 && q.x <= size.w - frozen.right - 4 && q.y >= frozen.top + 4 && q.y <= size.h - frozen.bottom - 4; });
    };
    for (let i = 0; i < 16 && !fits(cam); i++) { shot.radius *= 1.06; cam = goalCamera(T, fw, shot, size); }
    const hulls = litHulls(T, fw, projector(T, cam, size), extra);
    if (layout === 'portrait') {
      const c = clearance(glyphs, hulls);
      keep({ shot, cam, move: null, clear: c, layout });
      if (c >= CLEAR) break;
      ins = { ...ins, top: Math.round(ins.top + Math.max(12, CLEAR - c)) };
    } else {
      const m = placeCaption(glyphs, hulls, size, prefer);
      keep({ shot, cam, move: m || { dx: 0, dy: 0 }, clear: m ? clearance(glyphs, hulls, m.dx, m.dy) : clearance(glyphs, hulls), layout });
      if (m) break;
      ins = { ...ins, right: ins.right + Math.round(size.w * 0.05) };
    }
  }
  return best; // the clearest of the tries (a tiny screen may not reach CLEAR: it gets the most room there is)
}

/**
 * The plate's offered pose (DESIGN §4.5: "the pattal lifts toward the camera, offering the first bite"):
 * lifted out of its corner, clear of the inner walls, and held toward the viewer beside the cut cake: to
 * the right of the notch (never over it), never on the line of the near corner's edge (or the plate reads
 * as a lollipop on a stick), and about 0.72× the cake's size on screen (the cake stays the subject, and
 * the piping on the slice isn't magnified into a smear). Found along `cam`'s own rays (the camera where
 * the shot puts it), so it lands in the same place in the frame on every screen.
 */
function offerPose(T, fw, pattal, cake, cam, size) {
  const P = projector(T, cam, size);
  cam.updateMatrixWorld();
  const eye = cam.getWorldPosition(new T.Vector3());
  const base = cake.object.getWorldPosition(new T.Vector3());
  const top = base.clone().add(new T.Vector3(0, CAKE.top, 0));
  const C = P(top);
  const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const E = P(top.clone().addScaledVector(right, CAKE.boardR));
  const rc = Math.max(8, Math.hypot(E.x - C.x, E.y - C.y));     // the cake's radius on screen
  const RATIO = 0.76;
  const rp = rc * RATIO;                                         // the plate's radius on screen
  const dPlate = (eye.distanceTo(top) * (pattal.radius / CAKE.boardR)) / RATIO;
  const half = Math.PI / 4;
  const notch = P(base.clone().add(new T.Vector3(Math.sin(half) * 0.12, CAKE.top, Math.cos(half) * 0.12)));
  const inset = 2 * (fw.box.board + 0.012) + fw.box.board / 2;
  const cornerXZ = fw.box.size / 2 - inset;
  const kTop = P(new T.Vector3(cornerXZ, fw.box.height * 0.5 + 0.06, cornerXZ));
  const wallTop = fw.box.height * 0.5 + 0.06 + pattal.radius * 0.7;
  // lower right of the cake: toward the viewer (down the frame) and off the cut (the notch faces right)
  const tgt = { x: C.x + rc * 1.45, y: C.y + rc * 0.95 };
  let pos = null;
  for (let i = 0; i < 12; i++) {
    // keep it on screen
    tgt.x = Math.min(size.w - rp - 14, Math.max(rp + 14, tgt.x));
    tgt.y = Math.min(size.h - rp * 0.7 - 14, Math.max(rp + 70, tgt.y));
    const ray = new T.Vector3((tgt.x / size.w) * 2 - 1, -((tgt.y / size.h) * 2 - 1), 0.5).unproject(cam).sub(eye).normalize();
    pos = eye.clone().addScaledVector(ray, dPlate);
    let moved = false;
    if (pos.y < wallTop) { tgt.y -= rc * 0.15; moved = true; }                       // over the walls
    const dn = Math.hypot(tgt.x - notch.x, tgt.y - notch.y);
    if (dn < rp + 10) { tgt.x += rp + 10 - dn; moved = true; }                       // off the notch
    if (Math.abs(tgt.x - kTop.x) < rp * 0.55 && tgt.y < kTop.y + rp) {               // off the corner's edge
      tgt.x = kTop.x + (tgt.x >= kTop.x ? 1 : -1) * rp * 0.6; moved = true;
    }
    if (!moved) break;
  }
  const toEye = eye.clone().sub(pos).normalize();
  const up = new T.Vector3(0, 1, 0);
  const normal = up.clone().lerp(toEye, 0.45).normalize(); // tipped toward the eye: the slice is presented
  const q = new T.Quaternion().setFromUnitVectors(up, normal).multiply(new T.Quaternion().setFromAxisAngle(up, 0.35));
  pattal.setOffer({ position: pos, quaternion: q });
  return { position: pos, quaternion: q };
}
