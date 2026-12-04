/**
 * Scene 9 in 3D: "Closed, kept" (scene id: finale, verb: finale). DESIGN §4.11.
 *
 * 1 Overview (time 'finale', the fan): the camera rises to a diagonal view of the whole open cross where
 *   everything that happened lies in place (fw.catchUp settles every earlier scene; ensureState makes the
 *   cross full), and holds 1.2 s.
 * 2 Fold up: the inner, then the middle, then the outer walls rise (box.raise, 520 ms, 70 ms stagger, one
 *   slap per layer). Pop-ups fold flat with their panels (they follow their hinges), the paper balloons'
 *   springs press flat (setFold), loose scraps on a rising panel (balloon halves, chits) slide down it into
 *   the box once it passes 30°; a part this scene doesn't know is hidden when its panel passes 30°.
 * 3 Lid: an implied hand lifts it off the table, turns it over (its label sweeps past the lens) and seats
 *   it on the box: slap 1, haptic land (900 ms). The secret slip inside is hidden; the camera pushes in to
 *   the closed 3/4 view (1.4 s).
 * 4 Stickers: the four cat cut-outs arrive one by one from above the frame, each on a 500 ms arc with a
 *   corner curled, and are pressed flat onto the lid and the front (thup), 400 ms apart.
 * 5 Confetti: hole-punch card thrown once from above the frame flutters down onto the box and the table.
 * 6 The camera makes one slow 12° arc over 6 s (the gold foil catches the lamp), then stays still.
 *
 * DOM: "HAPPY BIRTHDAY" / "जन्मदिन मुबारक", the first name in haldi, "aka {pet}" (pet-name), the by-line,
 * then the CTA: in preview ctx.finaleCta ({ label, hint, onClick, pulse }, read exactly as the classic
 * finale reads it: label/hint are strings or functions; hint '' hides the hint; pulse false keeps it still);
 * for the recipient "Watch again" (ctx.replay()) and "Make one for someone" (a link to /, new tab).
 * Each sticker is a .bx-hit.fn3-sticker button: a tap (Enter/Space) peels its corner; it snaps back.
 * Enter/Space or a tap on the background before the CTA: everything is put in its finished place at once
 * and the text and the CTA show; after that Enter/Space is the main action.
 *
 * Timing: overview 0–2.8 s → fold 2.8–4.9 → lid 4.9–5.8 → push-in 6.0 → stickers 6.4–8.0 → confetti and
 * title 8.2 → by-line 8.6 → CTA 9.2. The finale never resolves: it stays until the player aborts it.
 * Reduced motion (or a device drawing a slideshow): the overview, then a veil to the closed box with the
 * stickers on and the confetti settled; no arc; the text fades in.
 *
 * Lasting parts (fw.keep): 'stickers', 'confetti'. settle(): nothing (it is the last scene).
 */
import { h, prefersReducedMotion, abortError, isAbort, charLength } from '../../core/dom.js';
import { register, tIn } from '../../core/i18n.js';
import { haptic } from '../../core/haptics.js';
import classicStrings from '../../i18n/scenes/finale.js';
import strings from '../../i18n/scenes3d/finale.js';
import addOnStrings from '../../i18n/addons.js';
import { registerScene, TABLE } from '../../box/film-world.js';
import { createStickers, CATS } from '../../box/parts/stickers.js';
import { createConfetti } from '../../box/parts/confetti.js';
import { loadImage } from '../../three/parts/cutout.js';
import { tween, EASE, clamp, lerp, smoothstep } from '../../three/motion.js';
import { randomFor } from '../../three/random.js';
import { framePace } from './archery.js';

register(classicStrings);
register(strings);
register(addOnStrings);

const HALF_PI = Math.PI / 2;
const DEG = Math.PI / 180;
const PORTRAIT = 0.9; // width / height below which the portrait composition is used (matches the CSS)
const isPortrait = (size) => size.w / Math.max(1, size.h) < PORTRAIT;
const DEVANAGARI = /[ऀ-ॿ]/;

/** Timings in ms from the start of the scene (spec §4.11). */
const T = {
  overview: 1500,   // the camera's rise to the overview
  fold: 2800,       // inner walls (then +700 middle, +1400 outer)
  layerGap: 700,
  lid: 4900,
  lidMs: 900,
  push: 6000,
  pushMs: 1400,
  stickers: 6400,
  stickerGap: 400,
  stickerMs: 500,
  confetti: 8200,
  title: 8200,
  by: 8600,
  cta: 9200,
  arcMs: 6000,
  ctaLock: 900,     // ignore a double activation of the CTA
  reducedHold: 2800,
};

/* Shots. Overview: the spec's start values. Closed: a 3/4 view from the front right, in the room the text
   leaves (portrait: between the greeting and the CTA; wide: right of the text column), the lock and the
   string lying below the box; with the foil balloons, framed in with them on the box's left. The camera
   arcs 12° toward the front from `az` and stays there (the foil on the label catches the lamp). */
// (portrait: the centre moves toward the front left so the lid lying there and the foil balloons stay in
// the frame; the far arm tips bleed off instead, as the spec allows)
const OVERVIEW = { center: [0, 0.12, 0], centerPortrait: [-0.3, 0.12, 0.27], dir: [0.55, 0.95, 0.62], portrait: 1.3, wide: 1.55 };
const CLOSED = {
  plain: { az: 34, portrait: { center: [0.12, 0.4, 0.32], radius: 0.92, el: 38 }, wide: { center: [0.17, 0.37, 0.4], radius: 1.0, el: 34 } },
  foil: { az: 20, portrait: { center: [-0.42, 0.46, 0.42], radius: 1.22, el: 35 }, wide: { center: [-0.48, 0.47, 0.42], radius: 1.25, el: 32 } },
  arc: 12 * DEG,
};

/* Dev harness only: ?pace=full plays the full choreography even where frames are slow (QA on software GL);
   ?fn3slow=N plays it N times slower (to look at it frame by frame); ?fn3shot=az,el,radius,cx,cy,cz tunes
   the closed shot. */
const DEV = (() => {
  try {
    if (!location.pathname.startsWith('/dev/')) return {};
    const q = new URLSearchParams(location.search);
    const shot = (q.get('fn3shot') || '').split(',').map(Number);
    const slow = Math.min(20, Math.max(1, Number(q.get('fn3slow')) || 1));
    return { fullPace: q.get('pace') === 'full', slow, shot: shot.length >= 3 && shot.every((x) => Number.isFinite(x)) ? shot : null };
  } catch { return {}; }
})();

/* Scraps slide off a panel once it is 30° up from flat (hinge rotation.x: PI/2 flat … 0 upright). */
const SLIDE_AT = HALF_PI - 30 * DEG;
const SLIDE_MS = 300;
const LID_CENTRE = 0.12;   // the lid's middle, above its origin (the skirt's bottom edge)

/** Parts earlier scenes keep (fw.parts) that this scene knows how to fold away; anything else: generic. */
const KNOWN = new Set([
  'lid', 'thread', 'butter-paper', 'lid-shadow', 'stamp',             // scene 1 + the gate
  'popup', 'lattice',                                                 // scene 2 (the pop-up follows its hinge)
  'cake', 'pattal',                                                   // scene 3
  'balloons', 'balloons-bare', 'foil-balloons',                       // scene 4
  'flipstand', 'memories-bare',                                       // scene 5 (the stand follows its hinge)
  'inland',                                                           // scene 6 (its strips and petals slide)
  'door', 'nightpanel',                                               // scenes 7 / 8 (V-folds: follow their hinge)
  'stickers', 'confetti',                                             // this scene
]);

const v3 = (THREE, a) => new THREE.Vector3(a[0], a[1], a[2]);
const dirAt = (THREE, az, el) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const petOf = (gift) => (gift && gift.addOns && typeof gift.addOns['pet-name'] === 'string' ? gift.addOns['pet-name'].trim() : '');

/* ------------------------------------------------------------------ the parts, once per film world */
const stickersBuilt = new WeakMap(); // fw -> Promise<stickers | null> (the cat images load over the network)
function stickersFor(fw, gift) {
  let p = stickersBuilt.get(fw);
  if (p) return p;
  p = (async () => {
    if (fw.parts.stickers) return fw.parts.stickers;
    try {
      const tier = (fw.scope && fw.scope.tier) || 'mid';
      const st = await createStickers(fw.THREE, fw.kit, { box: fw.box, rand: randomFor(gift, 'stickers'), tier });
      if (fw.parts.stickers) { st.dispose(); return fw.parts.stickers; }
      st.hide();
      fw.keep('stickers', st);
      return st;
    } catch (err) {
      console.warn('[finale3d] stickers', err);
      return null;
    }
  })();
  stickersBuilt.set(fw, p);
  return p;
}
function confettiFor(fw, gift) {
  if (fw.parts.confetti) return fw.parts.confetti;
  const knobs = (fw.scope && fw.scope.knobs) || { particles: 0.75 };
  const count = Math.round(400 * (knobs.particles || 0.75));
  return fw.keep('confetti', createConfetti(fw.THREE, fw.kit, { box: fw.box, count, seed: randomFor(gift, 'confetti').int(1, 99991) }));
}

/**
 * Compile every material in the world now, hidden parts included (renderer.compile walks the whole
 * scene). `onlyParallel`: only where the GPU compiles off the main thread (a preload during the previous
 * scene must not stall it); the overview's hold is still, so a stall there shows least.
 */
function precompile(fw, { onlyParallel = false } = {}) {
  const r = fw.scope && fw.scope.renderer;
  const parallel = !!(r && r.extensions && r.extensions.has('KHR_parallel_shader_compile'));
  if (onlyParallel && !parallel) return Promise.resolve();
  return Promise.resolve(fw.precompile()).catch(() => {});
}

/* The finale is the last scene: nothing comes after it, so it has no finished state to build. */
registerScene('finale', { settle: () => {} });

/* ------------------------------------------------------------------ the scene */
let hintIds = 0;

/** How the viewer last interacted ('key' | 'pointer'), so the main button shows a ring for keys only. */
let lastInput = null;
function trackInput(ctx) {
  if (!ctx || typeof ctx.listen !== 'function') return;
  ctx.listen(document, 'keydown', () => { lastInput = 'key'; }, true);
  ctx.listen(document, 'pointerdown', () => { lastInput = 'pointer'; }, true);
}

export default {
  id: 'finale',
  backdrop: 'none',
  chrome: 'dark',

  preload(gift, ctx) {
    trackInput(ctx); // ctx is the scene before us; its listeners go when it ends
    for (const url of CATS) loadImage(url).catch(() => {});
    // Only when the previous scene is a 3D one (the world is up): the stickers and the confetti are made
    // now, hidden, and their shaders compiled before their beat.
    if (!document.querySelector('.film.has-3d') || !ctx || typeof ctx.world !== 'function') return;
    ctx.world().then((fw) => {
      const g = (ctx && ctx.gift) || gift;
      confettiFor(fw, g);
      return stickersFor(fw, g).then(() => precompile(fw, { onlyParallel: true }));
    }).catch(() => {});
  },

  async play(stage, ctx) {
    const { t, signal, names } = ctx;
    const gift = ctx.gift;
    const reducedPref = prefersReducedMotion();
    const cta = ctx.preview && ctx.finaleCta ? ctx.finaleCta : null;
    const toName = names.toFirst || '';
    const fromName = names.fromFirst || '';
    const pet = petOf(gift);
    trackInput(ctx);

    /* ---- timers that die with the scene ---- */
    const timers = new Set();
    const later = (fn, ms) => {
      const id = setTimeout(() => { timers.delete(id); if (!signal.aborted) fn(); }, Math.max(0, ms));
      timers.add(id);
      return id;
    };
    ctx.cleanup(() => { for (const id of timers) clearTimeout(id); timers.clear(); });

    /* ---------------- DOM first (laid out but unseen: the closed shot is framed round it) */
    stage.classList.add('fn3');
    const art = h('p', { class: 'fn3-sr' });
    const titleEl = h('span', { class: 'fn3-title' });
    const nameEl = h('span', { class: ['fn3-name', DEVANAGARI.test(toName) && 'is-deva'] });
    const akaEl = pet ? h('span', { class: ['fn3-aka', DEVANAGARI.test(pet) && 'is-deva'] }) : null;
    const heading = h('h2', { class: 'fn3-heading' }, titleEl, nameEl, akaEl);
    const head = h('div', { class: 'fn3-head' }, heading);
    const byEl = h('p', { class: 'fn3-by' });
    let primary = null;
    let ctaBtn = null;
    let ctaLabel = null;
    let hintEl = null;
    let againBtn = null;
    let makeLink = null;
    let actions;
    if (cta) {
      ctaLabel = h('span', { class: 'fn3-cta__label' });
      ctaBtn = h('button', { class: 'fn3-cta', type: 'button' }, ctaLabel);
      hintEl = h('p', { class: 'fn3-hint', attrs: { id: `fn3-hint-${++hintIds}` } });
      ctaBtn.setAttribute('aria-describedby', hintEl.id);
      actions = h('div', { class: 'fn3-actions is-preview' }, ctaBtn, hintEl);
      primary = ctaBtn;
    } else {
      againBtn = h('button', { class: 'fn3-cta fn3-again', type: 'button' });
      makeLink = h('a', { class: 'fn3-make', attrs: { href: '/', target: '_blank', rel: 'noopener' } });
      actions = h('div', { class: 'fn3-actions is-recipient' }, againBtn, makeLink);
      primary = againBtn;
    }
    actions.inert = true; // not focusable or clickable until it has faded in
    const foot = h('div', { class: 'fn3-foot' }, byEl, actions);
    const col = h('div', { class: 'fn3-col' }, head, foot);
    const hits = h('div', { class: 'fn3-hits' });
    stage.append(art, hits, col);

    /* ---- the name: as big as the CSS allows, shrunk until it fits one line (never below 28 px) ---- */
    const fitName = () => {
      if (signal.aborted || !nameEl.isConnected) return;
      nameEl.style.fontSize = '';
      nameEl.style.whiteSpace = 'nowrap';
      const need = nameEl.scrollWidth;
      const have = nameEl.clientWidth;
      nameEl.style.whiteSpace = '';
      if (!need || !have || need <= have) return;
      const base = parseFloat(getComputedStyle(nameEl).fontSize) || 0;
      if (base) nameEl.style.fontSize = `${Math.max(28, Math.floor(base * (have / need) * 0.97))}px`;
    };
    ctx.listen(window, 'resize', fitName);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName, () => {});

    /* ---- strings (re-rendered on a language change) ---- */
    const labelFrom = (v) => (typeof v === 'function' ? v() : v);
    let stickerBtns = [];
    const render = () => {
      titleEl.textContent = t('finale3d.title');
      nameEl.textContent = toName || t('finale.nameAnon');
      if (akaEl) akaEl.textContent = t('addon.pet-name.aka', { pet });
      fitName();
      byEl.textContent = fromName ? t('finale3d.by', { from: fromName }) : t('finale.byAnon');
      art.textContent = t('finale3d.art');
      if (cta) {
        const custom = labelFrom(cta.label);
        const label = custom || (toName ? t('finale.cta', { name: toName }) : t('finale.ctaAnon'));
        ctaLabel.textContent = label;
        ctaBtn.classList.toggle('is-long', charLength(label) > 24);
        const hint = cta.hint == null ? t('finale.ctaHint') : labelFrom(cta.hint);
        hintEl.textContent = hint || '';
        hintEl.hidden = !hint;
      } else {
        againBtn.textContent = t('finale.replay');
        againBtn.setAttribute('aria-label', t('finale.replayAria'));
        makeLink.textContent = t('finale.makeOwn');
        makeLink.setAttribute('aria-label', t('finale.makeOwnAria'));
      }
      stickerBtns.forEach((b, i) => b.setAttribute('aria-label', t('finale3d.sticker', { n: i + 1, total: stickerBtns.length })));
    };
    render();
    ctx.onLang(render);

    /* ---- music: keep whatever is playing; start the theme if the film began here ---- */
    try { if (!ctx.audio.currentMusic()) { const pr = ctx.audio.playMusic('theme'); if (pr && pr.catch) pr.catch(() => {}); } } catch { /* sound is a bonus */ }

    /* ---------------- the panel (by-line + actions), and the keys and taps that bring it early */
    let panelShown = false;
    let resolveSkip;
    const skipped = new Promise((res) => { resolveSkip = res; });
    let skippedNow = false;
    const skip = () => { if (!skippedNow) { skippedNow = true; resolveSkip(); } };
    const isControl = (el) => el instanceof Element && !!el.closest('button, a, input, textarea, select, [contenteditable="true"]');
    const filmRoot = stage.closest('.film');
    // the builder opens its checkout / share sheet (a modal on <body>) over the running finale: keys
    // typed there belong to the sheet, never to the CTA behind it
    const overlayOpen = () => !!document.querySelector('[aria-modal="true"], dialog[open]');
    const forTheFilm = (el) => el === document.body || el === document.documentElement || (!!filmRoot && filmRoot.contains(el));
    ctx.listen(document, 'keydown', (e) => {
      if (e.repeat || e.defaultPrevented || (e.key !== 'Enter' && e.key !== ' ')) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (isControl(e.target) || !forTheFilm(e.target) || overlayOpen()) return;
      e.preventDefault();
      if (!panelShown) skip();
      else if (primary && !primary.disabled) primary.click();
    });
    ctx.listen(stage, 'pointerdown', (e) => {
      if (panelShown || isControl(e.target)) return;
      skip();
    });
    if (cta) {
      let busy = false;
      ctx.listen(ctaBtn, 'click', () => {
        if (busy || !panelShown) return;
        busy = true;
        later(() => { busy = false; }, T.ctaLock);
        try {
          const res = cta.onClick ? cta.onClick() : null;
          if (res && typeof res.catch === 'function') res.catch((err) => console.error('[finale3d] CTA failed', err));
        } catch (err) {
          console.error('[finale3d] CTA failed', err);
        }
      });
    } else {
      ctx.listen(againBtn, 'click', () => {
        if (!panelShown || againBtn.disabled) return;
        againBtn.disabled = true;
        ctx.audio.sfx('tap');
        ctx.replay(); // aborts this scene; the kraft sheet covers the film starting again
      });
      ctx.listen(makeLink, 'click', () => ctx.audio.sfx('tap'));
    }

    const enter = (el) => { if (el && !el.classList.contains('is-in')) el.classList.add('is-in'); };
    let titleShown = false;
    const showTitle = () => { if (titleShown) return; titleShown = true; enter(head); fitName(); };
    const showBy = () => enter(byEl);
    const showPanel = () => {
      showTitle();
      showBy();
      if (panelShown) return;
      panelShown = true;
      actions.inert = false;
      enter(actions);
      ctx.audio.sfx('chime', { notes: 2, spread: 0.08 });
      if (ctaBtn && cta.pulse !== false) later(() => ctaBtn.classList.add('is-pulse'), 900);
      // keyboard and screen-reader users land on the main action; the ring only shows after keys
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) primary.focus({ preventScroll: true, focusVisible: lastInput === 'key' });
    };

    /* ---------------- the world */
    const fw = await ctx.world();
    const s = await ctx.three();
    const THREE = fw.THREE;
    const { box } = fw;
    const pace = framePace(s, fw.stage);
    if (location.pathname.startsWith('/dev/')) window.__finale3d = { fw, stage };   // dev harness inspection
    await fw.catchUp('finale');
    if (signal.aborted) throw abortError();
    // the cross is always full: every wall that no scene opened lies open, bare
    fw.ensureState({ lidOff: true, open: [0, 1], inner: [0, 1, 2, 3] });
    const confetti = confettiFor(fw, gift);
    if (DEV.slow > 1) confetti.timeScale = 1 / DEV.slow;
    const stickersP = stickersFor(fw, gift);
    let stickers = null;
    stickersP.then((st) => { stickers = st; }, () => {});
    await ensureExtras(fw, gift, ctx.lang());
    if (signal.aborted) throw abortError();
    const lx = fw.parts.lid || null;
    const foil = fw.parts['foil-balloons'] || null;
    const bl = fw.parts.balloons || null;
    ctx.onLang((lang) => { stampAka(fw, pet, lang || ctx.lang()); });

    /* ---- framing: the subject fits the room the text leaves ---- */
    const overviewShot = (size) => {
      const portrait = isPortrait(size);
      return {
        center: v3(THREE, portrait ? OVERVIEW.centerPortrait : OVERVIEW.center),
        radius: portrait ? OVERVIEW.portrait : OVERVIEW.wide,
        dir: v3(THREE, OVERVIEW.dir),
        safe: (sz) => (isPortrait(sz) ? { top: 56, bottom: 8, left: 4, right: 4 } : { top: 60, bottom: 16, left: 16, right: 16 }),
      };
    };
    const closedSafe = (sz) => {
      const sr = stage.getBoundingClientRect();
      if (isPortrait(sz)) {
        const hb = head.getBoundingClientRect().bottom - sr.top;
        const ft = foot.getBoundingClientRect().top - sr.top;
        return { top: Math.round(Math.max(hb + 6, sz.h * 0.16)), bottom: Math.round(Math.max(sz.h - ft + 6, sz.h * 0.12)), left: 6, right: 6 };
      }
      const cr = col.getBoundingClientRect().right - sr.left;
      return { top: 60, bottom: 22, left: Math.round(Math.min(cr + 20, sz.w * 0.5)), right: 20 };
    };
    // the foil balloons float off the box's front-left corner (tied to it): frame them in with the box
    const withFoil = !!(foil && foil.count && foil.object && foil.object.visible !== false);
    const closedShot = (size, azOff = 0) => {
      const set = withFoil ? CLOSED.foil : CLOSED.plain;
      const s0 = isPortrait(size) ? set.portrait : set.wide;
      if (DEV.shot) {
        const [az, el, r, cx = s0.center[0], cy = s0.center[1], cz = s0.center[2]] = DEV.shot;
        return { center: new THREE.Vector3(cx, cy, cz), radius: r, dir: dirAt(THREE, az * DEG - azOff, el * DEG), safe: closedSafe };
      }
      return { center: v3(THREE, s0.center), radius: s0.radius, dir: dirAt(THREE, set.az * DEG - azOff, s0.el * DEG), safe: closedSafe };
    };
    const reframe = { shot: null };
    s.onResize((size) => {
      if (!reframe.shot) return;
      fw.frame(reframe.shot(size), { cut: true });
    });

    /* ---------------- the scene's own per-frame work: folding parts, sliding scraps */
    let folding = null; // set while the walls rise
    s.onFrame(() => {
      if (!folding) return false;
      return folding.step();
    });

    /* ---------------- choreography */
    const t0 = performance.now();
    const K = DEV.slow || 1;            // (1 outside the dev harness)
    const ms = (x) => x * K;
    if (window.__finale3d && window.__finale3d.fw === fw) window.__finale3d.t0 = t0;   // dev harness: the clock's start
    let stopped = false;
    const STOPPED = { stopped: true };
    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (signal.aborted) { fail(); return; }
      signal.addEventListener('abort', fail, { once: true });
      ctx.cleanup(() => signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const stopP = skipped.then(() => { throw STOPPED; });
    stopP.catch(() => {});
    const guard = (p) => Promise.race([p, aborted, stopP]);
    const at = async (when) => {
      await guard(ctx.sleep(Math.max(0, t0 + ms(when) - performance.now())));
      if (stopped) throw STOPPED;
    };

    fw.world.setTime('finale', { duration: ms(2000) });
    fw.world.setWindow(0);
    try { ctx.audio.ambience('fan'); } catch { /* sound is a bonus */ }
    if (foil && foil.setBreeze) foil.setBreeze(0);
    reframe.shot = overviewShot;

    const slow = () => reducedPref || (pace.slow && !DEV.fullPace);

    /** Everything in its finished place, at once (the reduced path, a skip, an error). */
    let finished = false;
    const finishNow = () => {
      if (finished) return;
      finished = true;
      survey();
      if (folding) folding.finish();
      folding = null;
      for (const L of [2, 1, 0]) { box.raise(L, { duration: 1, stagger: 0 }); for (const w of box.walls[L]) w.rotation.x = 0; }
      foldParts(true);
      seatLidNow();
      if (stickers) { stickers.settle(); mountStickerButtons(stickers, { all: true }); }
      // (stickers still loading: they are pressed on as soon as they arrive)
      else stickersP.then((st) => { if (st && !signal.aborted) { st.settle(); mountStickerButtons(st, { all: true }); fw.wake(); } }).catch(() => {});
      confetti.settle();
      if (lx && lx.glint) lx.glint(0, fw.world.envFactor());
      reframe.shot = closedShot;
      fw.frame(closedShot(s.size), { cut: true });
      fw.shadowDirty();
      fw.renderOnce();
    };

    /* ---- the fold: what happens to the parts as their walls rise ---- */
    const hinges = new Set(box.walls.flat());
    const hingeOf = (obj) => { for (let o = obj; o; o = o.parent) if (hinges.has(o)) return o; return null; };
    const unknown = [];      // { part, hinge, done }
    const inside = [];       // parts that end up shut in the box (hidden once the lid is on)
    let surveyed = false;
    function survey() {
      if (surveyed) return;
      surveyed = true;
      const tmpBox = new THREE.Box3();
      const c = new THREE.Vector3();
      for (const [name, part] of Object.entries(fw.parts)) {
        if (KNOWN.has(name) || !part || !part.object || !part.object.visible) continue;
        const obj = part.object;
        const hinge = hingeOf(obj);
        if (hinge) { unknown.push({ part, hinge, done: false }); continue; }
        obj.traverse((o) => { if (o.isInstancedMesh) o.boundingBox = null; });
        tmpBox.setFromObject(obj);
        if (tmpBox.isEmpty()) continue;
        tmpBox.getCenter(c);
        const ax = Math.abs(c.x);
        const az = Math.abs(c.z);
        if (ax < 0.45 && az < 0.45) { inside.push(part); continue; }
        let side = -1;
        let dist = 0;
        if (ax < 0.5 && az >= 0.45) { side = c.z > 0 ? 0 : 2; dist = az; } else if (az < 0.5 && ax >= 0.45) { side = c.x > 0 ? 1 : 3; dist = ax; }
        if (side < 0) continue;  // a corner: it lies on the table and stays
        const layer = dist < 0.93 ? 2 : dist < 1.36 ? 1 : dist < 1.5 ? 0 : -1;
        if (layer < 0) continue;
        // it lies on that panel: it rides up with it (and is put away when the panel passes 30°)
        box.panel(layer, side).attach(obj);
        unknown.push({ part, hinge: box.walls[layer][side], done: false });
      }
    }
    /**
     * Loose scraps, each group with the hinge of the panel it lies on and the direction (in its parent's
     * frame) that runs down that panel toward the hinge: the balloon halves and chits on the inner north
     * panel (the balloons' deck: +z toward the hinge), the letter's torn strips and petals on the inner
     * south panel (the letter's deck: -z toward the hinge). The open letter itself stays: the pocket holds it.
     */
    function scrapSlides() {
      const list = [];
      const add = (hinge, objs, dir, delay) => {
        const o = objs.filter((x) => x && x.visible !== false);
        if (o.length) list.push({ hinge, objs: o, dir, delay, t0: 0, z0: null, done: false });
      };
      if (bl && bl.scraps) {
        const sc = bl.scraps;
        add(box.walls[2][2], [sc.halves, sc.rims], 1, 0);
        add(box.walls[2][2], sc.chits || [], 1, 70);
      }
      const letter = fw.parts.inland;
      if (letter && letter.object) {
        const hinge = hingeOf(letter.object) || box.walls[2][0];
        add(hinge, [letter.object.getObjectByName('inland-strips')], -1, 0);
        add(hinge, [letter.object.getObjectByName('inland-petals')], -1, 60);
      }
      return list;
    }
    /** One frame of the fold (or all of it at once: `now`). */
    function foldParts(now = false) {
      const north = box.walls[2][2];
      if (bl && bl.setFold) bl.setFold(now ? 1 : clamp(1 - north.rotation.x / HALF_PI));
      if (fw.parts.lattice && fw.parts.lattice.set) fw.parts.lattice.set(0, { now });
      for (const u of unknown) {
        if (u.done) continue;
        if (now || u.hinge.rotation.x < SLIDE_AT) { u.done = true; u.part.object.visible = false; }
      }
    }

    function startFold() {
      survey();
      if (bl && bl.setBreeze) bl.setBreeze(0);
      const slides = scrapSlides();
      folding = {
        step() {
          const tNow = performance.now();
          foldParts(false);
          let busy = false;
          for (const sl of slides) {
            if (sl.done) continue;
            busy = true;
            if (!sl.t0) {
              if (sl.hinge.rotation.x >= SLIDE_AT) continue;
              sl.t0 = tNow + ms(sl.delay);
              sl.z0 = sl.objs.map((o) => o.position.z);
            }
            const k = clamp((tNow - sl.t0) / ms(SLIDE_MS));
            // down the panel toward its hinge, gathering speed, then over the edge into the box
            sl.objs.forEach((o, i) => { o.position.z = sl.z0[i] + sl.dir * 0.6 * k * k; });
            if (k >= 1) { sl.done = true; for (const o of sl.objs) o.visible = false; }
          }
          fw.shadowDirty();
          return busy || box.walls.some((row) => row.some((w) => w.rotation.x > 1e-4));
        },
        finish() {
          for (const sl of slides) { sl.done = true; for (const o of sl.objs) o.visible = false; }
        },
      };
    }

    /** The insides can't be seen once the lid is on: stop drawing them (fewer draw calls, forever). */
    function hideInside() {
      for (const L of [1, 2]) for (const w of box.walls[L]) w.visible = false;
      for (const name of ['cake', 'pattal', 'lattice']) { const p = fw.parts[name]; if (p && p.object) p.object.visible = false; }
      for (const p of inside) if (p.object) p.object.visible = false;
      if (fw.parts.pattal && fw.parts.pattal.setPose) fw.parts.pattal.setPose(0);
    }

    function seatLidNow() {
      box.lid.position.copy(box.lidRest.position);
      box.lid.quaternion.copy(box.lidRest.quaternion);
      // the secret was for the lid's inside: once it is back on, the slip is put away
      if (lx && lx.secret) lx.secret(null).catch(() => {});
      hideInside();
    }

    /** The implied hand: lifts the lid off the table, turns it over in front of the box, seats it. */
    function flipLid() {
      const lid = box.lid;
      const cLocal = new THREE.Vector3(0, LID_CENTRE, 0);
      const q0 = lid.quaternion.clone();
      const C0 = lid.position.clone().add(cLocal.clone().applyQuaternion(q0));
      const flip0 = new THREE.Vector3(0, 1, 0).applyQuaternion(q0).y < 0 ? Math.PI : 0;
      const xw = new THREE.Vector3(1, 0, 0).applyQuaternion(q0);
      const yaw0 = Math.atan2(-xw.z, xw.x);
      const C1 = box.lidRest.position.clone().add(cLocal);
      const H = C1.clone().add(new THREE.Vector3(0, 0.31, 0.05));
      // slide out from under the foil balloons, rise in front of the box and turn over there (the front
      // edge comes up and over, the label sweeps past the lens), then over the box and down onto it
      const curve = new THREE.CatmullRomCurve3([
        C0,
        new THREE.Vector3(lerp(C0.x, -0.04, 0.5), Math.max(C0.y, 0.25), lerp(C0.z, 1.13, 0.5)),
        new THREE.Vector3(-0.03, 0.56, 1.14),
        new THREE.Vector3(0, 1.1, 0.9),
        H,
      ], false, 'centripetal');
      const qx = new THREE.Quaternion();
      const qy = new THREE.Quaternion();
      const X = new THREE.Vector3(1, 0, 0);
      const Y = new THREE.Vector3(0, 1, 0);
      const C = new THREE.Vector3();
      const off = new THREE.Vector3();
      const TRAVEL = 0.8;
      return tween(s, {
        duration: ms(T.lidMs), ease: EASE.linear, signal,
        onUpdate: (e) => {
          if (stopped) return;
          let flip;
          let yaw;
          if (e < TRAVEL) {
            const u = EASE.inOutCubic(e / TRAVEL);
            curve.getPoint(u, C);
            flip = flip0 * (1 - smoothstep(0.45, 0.78, u));
            yaw = yaw0 * (1 - smoothstep(0, 0.5, u));
          } else {
            // let go above the box: it drops the last 3 cm onto the walls
            const k = (e - TRAVEL) / (1 - TRAVEL);
            C.lerpVectors(H, C1, k * k);
            flip = 0;
            yaw = 0;
          }
          qx.setFromAxisAngle(X, flip);
          qy.setFromAxisAngle(Y, yaw);
          lid.quaternion.copy(qy).multiply(qx);
          lid.position.copy(C).sub(off.copy(cLocal).applyQuaternion(lid.quaternion));
          fw.shadowDirty();
        },
      });
    }

    /** A point above the top of the frame, at the depth of `target` (where the hand comes from). */
    const offFrame = (target, dx = 0) => {
      const cam = fw.camera;
      cam.updateMatrixWorld();
      const ndc = target.clone().project(cam);
      return new THREE.Vector3(clamp(ndc.x + dx, -0.95, 0.95), 1.4, ndc.z).unproject(cam);
    };

    /* ---- the stickers' buttons (a tap peels the corner) ---- */
    const mounted = new Set();
    function mountStickerButtons(stickers, { all = false, only = -1 } = {}) {
      if (!stickers) return;
      if (!stickerBtns.length) {
        stickerBtns = stickers.items.map((it, i) => {
          const b = h('button', { class: 'bx-hit fn3-sticker', type: 'button' });
          b.hidden = true;
          hits.appendChild(b);
          ctx.listen(b, 'click', () => {
            const ok = stickers.peel(i, { onSnap: () => { if (!signal.aborted) ctx.audio.sfx('thup'); } });
            if (!ok) return;
            ctx.audio.sfx('tear', { duration: 0.12 });
            haptic('tick');
            fw.wake();
          });
          return b;
        });
        render();
      }
      stickers.items.forEach((it, i) => {
        if (mounted.has(i) || (!all && i !== only) || !it.placed) return;
        mounted.add(i);
        const b = stickerBtns[i];
        b.hidden = false;
        s.anchor(b, it.anchor, { size: 0.2, minPx: 44 });
      });
    }

    const showAll = () => {
      showTitle();
      later(showBy, slow() ? 300 : 400);
      later(showPanel, slow() ? 700 : 1000);
    };

    async function playFull() {
      // 1. the overview
      fw.frame(overviewShot(s.size), { duration: ms(T.overview) });
      // compile now, while the overview holds still (where the GPU can't compile off-thread, this is the
      // moment a stall shows least); the stickers get until then to arrive, and are skipped if they can't
      await at(T.overview + 100);
      await guard(Promise.race([stickersP, ctx.sleep(Math.max(0, t0 + ms(T.fold - 300) - performance.now()))]).catch((err) => { if (isAbort(err)) throw err; }));
      if (stopped) throw STOPPED;
      await guard(precompile(fw));
      if (slow()) return playReduced();

      // 2. the fold: inner, middle, outer
      await at(T.fold);
      startFold();
      const layer = (L, weight, delay) => at(T.fold + delay).then(() => guard(box.raise(L, { stagger: ms(70), duration: ms(520) }))).then(() => {
        if (stopped) return;
        ctx.audio.sfx('slap', { weight });
        if (L === 0) haptic('land');
        if (foil && foil.nudge) foil.nudge(0.35 + 0.15 * (2 - L));
        fw.rig.shake(0.0012 + 0.0008 * (2 - L));
        fw.shadowDirty();
      });
      const layers = Promise.all([layer(2, 0.45, 0), layer(1, 0.55, T.layerGap), layer(0, 0.7, T.layerGap * 2)]);
      layers.catch(() => {}); // (awaited below; a stop or an abort is handled there)

      // 3. the lid
      await at(T.lid);
      await guard(flipLid());
      if (stopped) throw STOPPED;
      seatLidNow();
      ctx.audio.sfx('slap', { weight: 1 });
      haptic('land');
      fw.rig.shake(0.003);
      if (foil && foil.nudge) foil.nudge(0.6);
      fw.shadowDirty();
      await guard(layers);
      if (folding) { folding.finish(); folding = null; }
      foldParts(true);

      // the camera leans in to the closed box
      await at(T.push);
      reframe.shot = closedShot;
      fw.frame(closedShot(s.size), { duration: ms(T.pushMs) });

      // 4. the stickers, one by one from above the frame
      const placing = [];
      if (stickers) {
        const st = stickers;
        mountStickerButtons(st, { all: false });
        for (let i = 0; i < st.count; i++) {
          await at(T.stickers + i * T.stickerGap);
          const it = st.items[i];
          const from = offFrame(it.position, (i % 2 ? 0.22 : -0.22));
          placing.push(st.place(i, {
            from, duration: ms(T.stickerMs),
            onPress: () => { if (!signal.aborted && !stopped) { ctx.audio.sfx('thup'); haptic('tick'); fw.shadowDirty(); } },
          }).then(() => { if (!stopped && !signal.aborted) mountStickerButtons(st, { only: i }); }));
        }
      }

      // 5. the confetti and the title; 6. the slow arc
      await at(T.confetti);
      confetti.throw();
      ctx.audio.sfx('confetti');
      fw.wake();
      showTitle();
      arc();
      await at(T.by);
      showBy();
      await at(T.cta);
      showPanel();
      await guard(Promise.all(placing));
      finished = true;
    }

    /** One slow 12° arc round the closed box, then still (the foil catches the lamp on the way). */
    function arc() {
      const env = () => fw.world.envFactor();
      return tween(s, {
        duration: ms(T.arcMs), ease: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x), signal,
        onUpdate: (e) => {
          if (stopped) return;
          const shot = (size) => closedShot(size, CLOSED.arc * e);
          reframe.shot = shot;
          fw.frame(shot(s.size), { cut: true });
          if (lx && lx.glint) lx.glint(Math.sin(Math.PI * e) * 0.85, env());
        },
      }).catch(() => {});
    }

    async function playReduced() {
      // the overview holds (a cut under reduced motion), then a veil to the closed box
      await at(T.reducedHold);
      await guard(ctx.veil(() => { finishNow(); }, fw.roomColor()));
      if (stopped) throw STOPPED;
      showAll();
    }

    const run = playFull().catch((err) => {
      if (isAbort(err)) throw err;
      if (err !== STOPPED) console.error('[finale3d]', err);
      stopped = true;
      finishNow();
      showAll();
    });
    run.catch(() => {});
    // a tap or Enter/Space before the panel: everything in place now, the text and the CTA with it
    skipped.then(() => {
      if (signal.aborted) return;
      if (!finished) { stopped = true; finishNow(); }
      showTitle();
      showBy();
      showPanel();
    }).catch(() => {});

    // The end of the film: stay here until the player tears the scene down.
    await aborted;
  },
};

/* ------------------------------------------------------------------ the extras, as they should look now */

/** The 'aka {pet}' stamp on the label, in the language of the box's words. */
function stampAka(fw, pet, lang) {
  if (!pet || !fw.label || !fw.label.repaint) return Promise.resolve();
  const words = tIn(lang === 'hi' ? 'hi' : 'en', 'box.aka', { pet });
  if (fw.label.state && fw.label.state.aka === words) return Promise.resolve();
  return fw.label.repaint({ aka: words }).then(() => fw.renderOnce()).catch(() => {});
}

/**
 * The extras visible in the finale (§5.1), whatever ran before: the gold-foil name, the 'aka' stamp, photo 1
 * in the lid window (its butter paper off on the table), the secret slip (hidden later, with the lid on).
 */
async function ensureExtras(fw, gift, lang) {
  const add = (gift && gift.addOns) || {};
  const lx = fw.parts.lid;
  try {
    if (lx && add['gold-foil-name'] && !lx.foilOn) await lx.foil(true);
    if (lx && add['lid-photo']) {
      lx.windowOn(true);
      const url = gift.photos && gift.photos[0] && gift.photos[0].url;
      if (url && lx.photoUrl !== url) lx.windowPhoto(url).then(() => fw.wake()).catch(() => {});
      if (lx.butter) {
        // still on the window (scene 1 never ran in this world): it lies on the table where it would have
        const T = fw.THREE;
        const paper = lx.detachButter();
        if (paper) {
          paper.position.set(TABLE.butter.x, 0.0018, TABLE.butter.z);
          paper.quaternion.setFromAxisAngle(new T.Vector3(0, 1, 0), TABLE.butter.yaw);
          fw.keep('butter-paper', { object: paper, update: () => false, dispose() { if (paper.userData.dispose) paper.userData.dispose(); } });
        }
      }
    }
  } catch (err) { console.warn('[finale3d] lid extras', err); }
  await stampAka(fw, petOf(gift), lang);
}
