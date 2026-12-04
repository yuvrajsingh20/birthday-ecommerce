/**
 * The gift "film": a sequence of full-screen scenes with cinema chrome.
 *
 * SCENE CONTRACT — each file in ./scenes/ default-exports:
 *   {
 *     id: 'cake',                         // unique, also the CSS hook: .scene--cake
 *     backdrop: 'night' | 'dawn' | 'none',// shared background the player shows behind the scene
 *     chrome: 'dark' | 'light',           // top bar contrast (dark = light text on dark scene)
 *     shouldPlay(gift) -> boolean,        // optional; e.g. memories needs photos
 *     preload(gift, ctx) -> void,         // optional; warm images/audio while the previous scene runs
 *     async play(stage, ctx) -> void,     // build into `stage`, resolve when the viewer is done
 *   }
 *
 * `stage` is an empty <section class="scene scene--{id}"> filling the viewport (safe areas padded).
 * Scenes must:
 *   - insert user text ONLY with textContent (names, reasons, captions, letter are raw user input);
 *   - get every UI string from ctx.t(key) and re-render it in ctx.onLang(fn);
 *   - stop all timers/listeners when ctx.signal aborts (use ctx.sleep, ctx.listen, ctx.cleanup);
 *   - work with touch, mouse and keyboard, at 320px wide up to desktop, and with reduced motion.
 *
 * ctx = {
 *   gift            normalised gift (see normaliseGift below)
 *   names           { to, toFirst, from, fromFirst }
 *   preview         true when the creator is previewing
 *   t, lang, onLang i18n (onLang listeners are removed when the scene ends)
 *   audio, fx       core/audio.js and core/fx.js modules
 *   signal          AbortSignal, aborted when the scene is torn down (Back, replay, destroy)
 *   sleep(ms)       abortable delay
 *   listen(el, type, fn, opts)   addEventListener that is removed automatically
 *   cleanup(fn)     run fn when the scene ends or is aborted
 *   tapAnywhere({ label, delay })  shows the "tap anywhere to continue" hint; resolves on tap/Enter
 *   continueButton({ label, variant })  renders the bottom pill button; resolves on press
 *                   (label: a string, or () => ctx.t(key) to follow language changes)
 *   gestureHint(el, 'tap' | 'hold' | 'drag')  pulsing ring over `el`; returns remove() (also
 *                   removed when the scene ends)
 *   setChrome('dark' | 'light')   change top bar contrast mid-scene
 *   setBackdrop('night' | 'dawn' | 'none')
 *   three()         -> Promise<stage scope> (public/js/three/stage.js): the film's shared WebGL
 *                   canvas, drawn under the scene's DOM layer. Everything registered through the scope
 *                   is freed when the scene ends. Rejects with err.code 'no-3d' if WebGL can't start.
 *   wipe(fn)        a kraft paper sheet slides up over everything, runs fn while the frame is covered,
 *                   and slides away (reduced motion: a fade). The player wipes by itself between a 3D
 *                   and a classic scene and on replay.
 *   veil(fn, color) fades a flat layer in the room colour in (250 ms), runs fn, fades out (300 ms): an
 *                   in-scene state change under reduced motion.
 *   world()         -> Promise<film world> (public/js/box/film-world.js): the box, the room and the
 *                   camera, alive for the whole film (handed over by the lock screen, or made on first
 *                   use). 3D scenes add their parts to it; they never call scope.view().
 * }
 *
 * 3D SCENES (public/js/film/scenes3d/<id>.js) follow the same contract and are chosen by loadScenes()
 * when the device can run them. Each carries `fallback()` -> the classic scene module: if a 3D scene
 * fails (no WebGL, a bug), the classic version of that scene plays instead, and once WebGL itself has
 * failed every later 3D scene is swapped for its classic version up front.
 */
import { h, sleep, isAbort, animate, on, prefersReducedMotion, abortError } from '../core/dom.js';
import * as i18n from '../core/i18n.js';
import * as audio from '../core/audio.js';
import * as fx from '../core/fx.js';
import { icon } from '../core/ui.js';
import filmStrings from '../i18n/film.js';

i18n.register(filmStrings);

export function firstName(name) {
  const s = String(name || '').trim();
  return s.split(/\s+/)[0] || s;
}

/** Turn a draft or a server gift into the shape scenes use. */
export function normaliseGift(src) {
  const reasons = (src.reasons || []).map((r) => String(r || '').trim()).filter(Boolean);
  const photos = (src.photos || [])
    .filter((p) => p && p.url)
    .map((p) => ({ url: p.url, caption: String(p.caption || '').trim(), w: p.w || 0, h: p.h || 0 }));
  const age = Number(src.age);
  // Paid extras: id -> true, or a short text the sender typed (raw user text: textContent only).
  const addOns = {};
  if (src.addOns && typeof src.addOns === 'object' && !Array.isArray(src.addOns)) {
    for (const [id, v] of Object.entries(src.addOns)) {
      if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) continue;
      if (v === true) addOns[id] = true;
      else if (typeof v === 'string' && v.trim()) addOns[id] = v.trim().slice(0, 400);
    }
  }
  return {
    recipient: String(src.recipient || '').trim(),
    sender: String(src.sender || '').trim(),
    age: Number.isInteger(age) && age > 0 ? age : null,
    cake: ['chocolate', 'strawberry', 'vanilla'].includes(src.cake) ? src.cake : 'chocolate',
    reasons,
    photos,
    letter: String(src.letter || '').trim(),
    lang: src.lang === 'hi' ? 'hi' : 'en',
    addOns,
  };
}

/**
 * createPlayer({ gift, scenes, preview, onExit, onFinaleCta })
 *   gift      normalised gift
 *   scenes    array of scene modules in order
 *   preview   creator preview (shows PREVIEW badge + Back)
 *   onExit    called when Back is pressed (preview) — the player is already destroyed
 *   finaleCta { label, hint, onClick } passed through to the finale scene via ctx.finaleCta
 * returns { root, start(), destroy(), replay() }
 */
export function createPlayer({ gift, scenes, preview = false, onExit, finaleCta = null, onScene = null, mountInto = document.body, stage3d: adopted = null, world: adoptedWorld = null }) {
  const names = {
    to: gift.recipient,
    toFirst: firstName(gift.recipient),
    from: gift.sender,
    fromFirst: firstName(gift.sender),
  };

  const sky = h('div', { class: 'film-backdrop', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'film-backdrop__night' }, h('canvas', { class: 'film-stars' })),
    h('div', { class: 'film-backdrop__dawn' }));
  const layer3d = h('div', { class: 'film-3d', attrs: { 'aria-hidden': 'true' } });
  const stageHost = h('main', { class: 'film-stage', attrs: { 'aria-live': 'polite' } });
  const veilEl = h('div', { class: 'film-veil', attrs: { 'aria-hidden': 'true' } });
  const sheetEl = h('div', { class: 'film-sheet', attrs: { 'aria-hidden': 'true' } });

  const backBtn = preview
    ? h('button', { class: 'film-back', type: 'button' }, h('span', { attrs: { 'aria-hidden': 'true' }, text: '←' }), h('span', { class: 'film-back__label' }))
    : null;
  const badge = preview ? h('div', { class: 'film-badge' }, h('span', { class: 'film-badge__label' })) : null;
  const right = h('div', { class: 'film-chrome__right' });
  const chrome = h('header', { class: 'film-chrome' },
    h('div', { class: 'film-chrome__left' }, backBtn),
    h('div', { class: 'film-chrome__center' }, badge),
    right);
  const root = h('div', { class: ['film', preview && 'is-preview', (adopted || adoptedWorld) && 'has-3d'], attrs: { role: 'region' } }, sky, layer3d, stageHost, veilEl, sheetEl, chrome);

  const langSwitch = i18n.mountLangSwitch(right, { dark: true });
  const muteBtn = audio.mountMuteButton(right, () => ({ mute: i18n.t('common.mute'), unmute: i18n.t('common.unmute') }));

  const renderChrome = () => {
    root.setAttribute('aria-label', i18n.t('film.region', { name: names.to }));
    if (backBtn) {
      backBtn.querySelector('.film-back__label').textContent = i18n.t('film.back');
      backBtn.setAttribute('aria-label', i18n.t('film.backAria'));
    }
    if (badge) badge.querySelector('.film-badge__label').textContent = i18n.t('film.previewBadge');
    muteBtn.refreshLabel();
  };
  renderChrome();
  const offLang = i18n.onLangChange(renderChrome);

  let destroyed = false;
  let runAbort = null;
  const stars = startStars(sky.querySelector('.film-stars'));

  /* The shared WebGL stage, kept for the whole film (one context, not one per scene). It is either
     made here on first use, or adopted from the page (`stage3d`: a stage or a promise of one, e.g. the
     lock screen's), in which case its canvas moves into the film and the page stays its owner.
     threeBroken: WebGL failed once, so later 3D scenes play their classic versions. */
  let stage3d = null;
  let threeBroken = false;
  const ownsStage = !adopted;
  function getStage3d() {
    if (!stage3d) {
      const made = adopted
        ? Promise.resolve(adopted).then((st) => { if (!st) throw new Error('no stage'); st.mount(layer3d); return st; })
        : import('../three/stage.js').then(({ createStage }) => createStage(layer3d, { className: 'film-3d__canvas' }));
      stage3d = made.catch((err) => {
        threeBroken = true;
        throw Object.assign(new Error(`3D unavailable: ${err && err.message}`), { code: 'no-3d' });
      });
    }
    return stage3d;
  }
  if (adopted) getStage3d().catch(() => {}); // bring the canvas over now, under the first scene

  /* The film world (the box and its room). The player owns it: one handed over by the lock screen,
     or one made on first use; replay builds a fresh one (the box closes again). */
  let worldP = adoptedWorld ? Promise.resolve(adoptedWorld) : null;
  function getWorld() {
    if (!worldP) {
      worldP = getStage3d().then((st) => import('../box/film-world.js').then(({ createFilmWorld }) => createFilmWorld(st, gift, { lang: i18n.getLang() })));
      worldP.catch(() => { worldP = null; });
    }
    return worldP;
  }
  function dropWorld() {
    if (!worldP) return;
    const w = worldP;
    worldP = null;
    w.then((fw) => fw && fw.dispose()).catch(() => {});
  }
  const offWorldLang = i18n.onLangChange((lang) => { if (worldP) worldP.then((fw) => fw && fw.setLang(lang)).catch(() => {}); });

  /* The kraft sheet (wipe) and the room-colour veil. */
  const EASE_SHEET = 'cubic-bezier(0.65, 0, 0.35, 1)';
  let sheetDepth = 0;
  async function sheetCover() {
    sheetDepth++;
    if (sheetDepth > 1) return;
    sheetEl.classList.add('is-on');
    const reduced = prefersReducedMotion();
    await animate(sheetEl, reduced ? [{ opacity: 0, transform: 'none' }, { opacity: 1, transform: 'none' }] : [{ transform: 'translateY(105%)' }, { transform: 'translateY(0%)' }], { duration: reduced ? 200 : 640, easing: EASE_SHEET, essential: true });
  }
  async function sheetUncover() {
    sheetDepth = Math.max(0, sheetDepth - 1);
    if (sheetDepth > 0) return;
    const reduced = prefersReducedMotion();
    await animate(sheetEl, reduced ? [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'none' }] : [{ transform: 'translateY(0%)' }, { transform: 'translateY(-105%)' }], { duration: reduced ? 250 : 560, easing: EASE_SHEET, essential: true });
    if (sheetDepth === 0) sheetEl.classList.remove('is-on');
  }
  async function wipe(fn) {
    await sheetCover();
    try {
      if (fn) await fn();
      await sleep(120);
    } finally {
      sheetUncover();
    }
  }
  async function veil(fn, color) {
    veilEl.style.background = color || '#21150E';
    veilEl.classList.add('is-on');
    await animate(veilEl, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, essential: true });
    try {
      if (fn) await fn();
    } finally {
      await animate(veilEl, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, essential: true });
      veilEl.classList.remove('is-on');
    }
  }

  function setBackdrop(kind) {
    root.dataset.backdrop = kind || 'none';
    stars.setActive(root.dataset.backdrop === 'night'); // the star field only twinkles while it shows
  }
  function setChrome(kind) {
    root.dataset.chrome = kind === 'light' ? 'light' : 'dark';
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      audio.sfx('tap');
      destroy();
      if (onExit) onExit();
    });
  }

  function makeCtx(scene, stage, signal) {
    const cleanups = [];
    const langOffs = [];
    const ctx = {
      gift,
      names,
      preview,
      finaleCta,
      t: i18n.t,
      lang: i18n.getLang,
      onLang(fn) { const off = i18n.onLangChange(fn); langOffs.push(off); return off; },
      audio,
      fx,
      signal,
      sleep: (ms) => sleep(ms, signal),
      listen(el, type, fn, opts) { const off = on(el, type, fn, opts); cleanups.push(off); return off; },
      cleanup(fn) { cleanups.push(fn); },
      setChrome,
      setBackdrop,
      replay: () => replay(),
      tapAnywhere: (opts) => tapAnywhere(stage, signal, opts),
      continueButton: (opts) => continueButton(stage, signal, opts),
      // The ring (and its resize listeners) goes away with the scene even if the scene forgets it.
      gestureHint: (el, kind) => { const off = gestureHint(el, kind); cleanups.push(off); return off; },
      wipe: (fn) => wipe(fn),
      veil: (fn, color) => veil(fn, color),
      async world() {
        const fw = await getWorld();
        if (signal.aborted) throw abortError();
        if (fw.setFilm) fw.setFilm(scenes.map((sc) => sc.id));
        root.classList.add('has-3d');
        return fw;
      },
      async three() {
        const stage = await getStage3d();
        if (signal.aborted) throw abortError();
        const scope = stage.scope();
        cleanups.push(() => scope.end());
        // Stays on into the next scene when that one is 3D too (runScene decides), so consecutive
        // 3D scenes don't fade the canvas out and back in.
        root.classList.add('has-3d');
        return scope;
      },
      _dispose() {
        for (const off of langOffs.splice(0)) off();
        for (const fn of cleanups.splice(0).reverse()) { try { fn(); } catch (err) { console.error(err); } }
      },
    };
    return ctx;
  }

  async function runScene(scene, index, signal) {
    const stage = h('section', { class: ['scene', `scene--${scene.id}`], dataset: { scene: scene.id } });
    root.dataset.scene = scene.id;
    // A classic scene hides the 3D layer; a 3D one keeps whatever the last 3D scene left on it.
    if (!scene.fallback) root.classList.remove('has-3d');
    if (onScene) { try { onScene(scene.id); } catch { /* ignore */ } }
    setBackdrop(scene.backdrop || 'none');
    setChrome(scene.chrome || 'dark');
    stageHost.appendChild(stage);
    const ctx = makeCtx(scene, stage, signal);
    const next = scenes.slice(index + 1).find((s) => !s.shouldPlay || s.shouldPlay(gift));
    if (next && next.preload) { try { next.preload(gift, ctx); } catch { /* best effort */ } }
    if (next && next.fallback && !threeBroken) getStage3d().catch(() => {}); // warm the GPU for it
    await animate(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'ease-out' });
    // Back / replay / destroy during the fade-in: don't let the scene start (music, confetti…).
    if (signal.aborted) { ctx._dispose(); throw abortError(); }
    try {
      await scene.play(stage, ctx);
    } catch (err) {
      if (!isAbort(err)) stage.remove(); // a failed scene leaves nothing behind for its replacement
      throw err;
    } finally {
      ctx._dispose();
    }
    if (signal.aborted) throw abortError();
    await animate(stage, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-in' });
    stage.remove();
  }

  async function start(fromId) {
    if (runAbort) runAbort.abort();
    const ctrl = new AbortController();
    runAbort = ctrl;
    stageHost.replaceChildren();
    fx.clearFx();
    let list = scenes.filter((s) => !s.shouldPlay || s.shouldPlay(gift));
    if (fromId) {
      const i = list.findIndex((s) => s.id === fromId);
      if (i > 0) list = list.slice(i);
    }
    let prevKind = null;
    try {
      for (let i = 0; i < list.length; i++) {
        if (ctrl.signal.aborted || destroyed) return;
        const index = scenes.indexOf(list[i]);
        let scene = list[i];
        if (threeBroken && scene.fallback) scene = await scene.fallback();
        // Between a 3D and a classic scene (either way) a kraft sheet covers the change.
        const kind = scene.fallback ? '3d' : 'classic';
        const covered = prevKind && prevKind !== kind;
        prevKind = kind;
        if (covered) await sheetCover();
        if (covered) setTimeout(() => sheetUncover(), 260);
        try {
          await runScene(scene, index, ctrl.signal);
        } catch (err) {
          if (isAbort(err) || scene !== list[i] || !list[i].fallback) throw err;
          console.error(`[film] 3D scene "${scene.id}" failed; playing the classic one`, err);
          fx.clearFx();
          await sheetCover();
          const classic = await list[i].fallback();
          prevKind = 'classic';
          if (ctrl.signal.aborted || destroyed) { sheetUncover(); return; }
          setTimeout(() => sheetUncover(), 260);
          await runScene(classic, index, ctrl.signal);
        }
      }
      root.dataset.scene = 'ended';
      if (onScene) { try { onScene('ended'); } catch { /* ignore */ } }
    } catch (err) {
      if (!isAbort(err)) console.error('[film] scene failed', err);
    }
  }

  function replay() {
    audio.stopMusic({ fade: 0.6 });
    if (audio.ambience) audio.ambience(null, { fade: 0.4 });
    wipe(async () => {
      if (runAbort) runAbort.abort();
      dropWorld(); // the box closes again: a fresh one is built when the first 3D scene asks
      stageHost.replaceChildren();
      await sleep(60);
    }).then(() => { if (!destroyed) start(); });
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (runAbort) runAbort.abort();
    stars.stop();
    offWorldLang();
    dropWorld();
    if (stage3d && ownsStage) stage3d.then((st) => st.dispose()).catch(() => {});
    offLang();
    langSwitch.dispose();
    muteBtn.dispose();
    fx.clearFx();
    audio.stopMusic({ fade: 0.5 });
    if (audio.ambience) audio.ambience(null, { fade: 0.4 });
    document.documentElement.classList.remove('film-open');
    animate(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 }).then(() => root.remove());
  }

  mountInto.appendChild(root);
  document.documentElement.classList.add('film-open');
  setBackdrop('none');
  setChrome('dark');

  return { root, start, destroy, replay, names };
}

/* ------------------------------------------------------------------ shared scene helpers */

/** A helper's label: a string, or a function so it follows language changes (default: `key`). */
function liveLabel(el, label, key) {
  const paint = () => { el.textContent = (typeof label === 'function' ? label() : label) || i18n.t(key); };
  paint();
  return i18n.onLangChange(paint);
}

function tapAnywhere(stage, signal, { label, delay = 0 } = {}) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const text = h('span', { class: 'film-tap__label' });
    const hint = h('button', { class: 'film-tap', type: 'button' },
      h('span', { class: 'film-tap__dot', attrs: { 'aria-hidden': 'true' } }),
      text);
    const offLang = liveLabel(text, label, 'film.tapAnywhere');
    let armed = false;
    const timer = setTimeout(() => { armed = true; stage.appendChild(hint); }, delay);
    const done = (e) => {
      if (!armed) return;
      if (e && e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e && e.cancelable) e.preventDefault();
      cleanup();
      audio.sfx('tap');
      hint.classList.add('is-leaving');
      setTimeout(() => hint.remove(), 260);
      resolve();
    };
    const onAbort = () => { cleanup(); hint.remove(); reject(abortError()); };
    const cleanup = () => {
      clearTimeout(timer);
      offLang();
      stage.removeEventListener('click', done);
      document.removeEventListener('keydown', done);
      signal.removeEventListener('abort', onAbort);
    };
    stage.addEventListener('click', done);
    document.addEventListener('keydown', done);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function continueButton(stage, signal, { label, variant = 'primary', className = '' } = {}) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const btn = h('button', { class: ['film-cta', `film-cta--${variant}`, className], type: 'button' });
    const offLang = liveLabel(btn, label, 'film.continue');
    const wrap = h('div', { class: 'film-cta-wrap' }, btn);
    stage.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('is-in'));
    const onAbort = () => { offLang(); wrap.remove(); reject(abortError()); };
    signal.addEventListener('abort', onAbort, { once: true });
    btn.addEventListener('click', () => {
      offLang();
      signal.removeEventListener('abort', onAbort);
      audio.sfx('tap');
      btn.disabled = true;
      wrap.classList.remove('is-in');
      setTimeout(() => wrap.remove(), 300);
      resolve();
    }, { once: true });
  });
}

function gestureHint(el, kind = 'tap') {
  const ring = h('span', { class: ['film-gesture', `is-${kind}`], attrs: { 'aria-hidden': 'true' } }, h('span', { class: 'film-gesture__ring' }));
  const host = el.closest('.scene') || el.parentElement;
  const place = () => {
    const r = el.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    ring.style.left = `${r.left - hr.left + r.width / 2}px`;
    ring.style.top = `${r.top - hr.top + r.height / 2}px`;
  };
  host.appendChild(ring);
  place();
  const ro = new ResizeObserver(place);
  ro.observe(host);
  window.addEventListener('resize', place);
  return () => {
    ro.disconnect();
    window.removeEventListener('resize', place);
    ring.remove();
  };
}

/** Twinkling star field for the night backdrop (one canvas shared by all dark scenes). */
function startStars(canvas) {
  const ctx = canvas.getContext('2d');
  let stars = [];
  let raf = 0;
  let running = true;
  const reduced = prefersReducedMotion();
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((window.innerWidth * window.innerHeight) / 9000);
    stars = Array.from({ length: Math.min(260, n) }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 1.3 + 0.3,
      p: Math.random() * Math.PI * 2,
      s: 0.6 + Math.random() * 1.6,
    }));
    if (reduced) draw(0);
  }
  function draw(t) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const st of stars) {
      const a = reduced ? 0.6 : 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(st.p + (t / 1000) * st.s));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6ea';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Drawn only while the night backdrop shows (setActive): a full-screen redraw every frame behind the
  // paper scenes would be pure main-thread cost on a budget phone.
  let active = false;
  function loop(t) {
    raf = 0;
    if (!running || !active) return;
    if (!document.hidden) draw(t);
    raf = requestAnimationFrame(loop);
  }
  resize();
  window.addEventListener('resize', resize);
  return {
    setActive(on) {
      active = !!on;
      if (!active || !running) return;
      if (reduced) draw(0);
      else if (!raf) raf = requestAnimationFrame(loop);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    },
  };
}
