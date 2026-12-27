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
 * }
 */
import { h, sleep, isAbort, animate, on, prefersReducedMotion, abortError } from '../core/dom.js';
import * as i18n from '../core/i18n.js';
import * as audio from '../core/audio.js';
import * as fx from '../core/fx.js';
import { icon } from '../core/ui.js';
import filmStrings from '../i18n/film.js';
import { startSnow } from './snow.js';
import christmasStrings from '../i18n/christmas.js';
import recapStrings from '../i18n/recap.js';
import { CHRISTMAS, RECAP, BIRTHDAY, TREES, TREE_LIGHTS, giftName } from '../core/occasion.js';
import { youtubeWatchUrl } from '../core/youtube.js';

i18n.register(filmStrings);
i18n.register(christmasStrings);
i18n.register(recapStrings);

export function firstName(name) {
  const s = String(name || '').trim();
  return s.split(/\s+/)[0] || s;
}

/** Turn a draft or a server gift into the shape scenes use. */
export function normaliseGift(src) {
  const tree = TREES.includes(src.tree) ? src.tree : TREES[0];
  const reasons = (src.reasons || []).map((r) => String(r || '').trim()).filter(Boolean);
  const photos = (src.photos || [])
    .filter((p) => p && p.url)
    .map((p) => ({ url: p.url, caption: String(p.caption || '').trim(), w: p.w || 0, h: p.h || 0 }));
  const age = Number(src.age);
  return {
    recipient: String(src.recipient || '').trim(),
    sender: String(src.sender || '').trim(),
    age: Number.isInteger(age) && age > 0 ? age : null,
    cake: ['chocolate', 'strawberry', 'vanilla'].includes(src.cake) ? src.cake : 'chocolate',
    reasons,
    photos,
    letter: String(src.letter || '').trim(),
    lang: src.lang === 'hi' ? 'hi' : 'en',
    occasion: src.occasion === CHRISTMAS ? CHRISTMAS : src.occasion === RECAP ? RECAP : BIRTHDAY,
    moments: (src.moments || []).map((m) => String(m || '').trim()).filter(Boolean).slice(0, 3),
    wishes: (src.wishes || []).map((w) => String(w || '').trim()).filter(Boolean).slice(0, 3),
    songTitle: String(src.songTitle || '').trim(),
    songUrl: youtubeWatchUrl(src.songUrl) || '',
    // Christmas only. lit: start with the tree already lit (the /christmas page's live tree).
    tree,
    lights: TREE_LIGHTS[tree],
    lit: !!src.lit,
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
export function createPlayer({ gift, scenes, preview = false, onExit, finaleCta = null, onScene = null, mountInto = document.body }) {
  const xmas = gift.occasion === CHRISTMAS;
  const recap = gift.occasion === RECAP;
  const shortName = xmas || recap ? giftName : firstName;
  const names = {
    to: gift.recipient,
    toFirst: shortName(gift.recipient),
    from: gift.sender,
    fromFirst: shortName(gift.sender),
  };

  const sky = h('div', { class: 'film-backdrop', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'film-backdrop__night' }, h('canvas', { class: 'film-stars' })),
    h('div', { class: 'film-backdrop__dawn' }));
  const stageHost = h('main', { class: 'film-stage', attrs: { 'aria-live': 'polite' } });

  const backBtn = preview
    ? h('button', { class: 'film-back', type: 'button' }, h('span', { attrs: { 'aria-hidden': 'true' }, text: '←' }), h('span', { class: 'film-back__label' }))
    : null;
  const badge = preview ? h('div', { class: 'film-badge' }, icon('eye', 'film-badge__icon'), h('span', { class: 'film-badge__label' })) : null;
  const right = h('div', { class: 'film-chrome__right' });
  const chrome = h('header', { class: 'film-chrome' },
    h('div', { class: 'film-chrome__left' }, backBtn),
    h('div', { class: 'film-chrome__center' }, badge),
    right);
  const root = h('div', { class: ['film', preview && 'is-preview'], attrs: { role: 'region' } }, sky, stageHost, chrome);

  const langSwitch = i18n.mountLangSwitch(right, { dark: true });
  const muteBtn = audio.mountMuteButton(right, () => ({ mute: i18n.t('common.mute'), unmute: i18n.t('common.unmute') }));

  // "<key>@christmas" wherever that string exists, else the shared one. i18n does this by itself on
  // Christmas pages; here it follows the gift, so a film shown anywhere has its own words.
  const say = (key, vars) => {
    const tag = xmas ? CHRISTMAS : recap ? RECAP : '';
    return i18n.t(tag && i18n.has(`${key}@${tag}`) ? `${key}@${tag}` : key, vars);
  };
  const renderChrome = () => {
    root.setAttribute('aria-label', say('film.region', { name: names.to }));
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
  renderChrome();
  const stars = startStars(sky.querySelector('.film-stars'));
  root.dataset.occasion = gift.occasion;
  const snow = xmas ? startSnow(root, stageHost) : null;

  function setBackdrop(kind) {
    root.dataset.backdrop = kind || 'none';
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
      t: say,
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
      _dispose() {
        for (const off of langOffs.splice(0)) off();
        for (const fn of cleanups.splice(0).reverse()) { try { fn(); } catch (err) { console.error(err); } }
      },
    };
    return ctx;
  }

  /*
   * Christmas cross-fade. A birthday scene fades out to the backdrop and the next one fades in. In the
   * Christmas film a finished scene stays on screen (still drawn, but inert and hidden from screen
   * readers) and the next one starts at once and fades in OVER it; only when the new one is fully in
   * does the old one go. So no frame between two scenes is ever empty, black or purple.
   *   held(stage)          a finished scene, kept under the next one
   *   overlap(prev, stage) both become their own layer (z-index 0, in DOM order), so every part of the
   *                        new scene draws over every part of the old one while they overlap
   *   retire(prev)         the new scene is in: the old one fades out under it (seen only where the new
   *                        scene is see-through, e.g. the clip's or the finale's sky), then is removed
   * Back / replay / destroy during the overlap: replay empties the stage host and destroy removes the
   * whole film, so both scenes go; reduced motion makes every step instant (dom.js animate).
   */
  function held(stage) {
    stage.inert = true;
    stage.setAttribute('aria-hidden', 'true');
    stage.style.pointerEvents = 'none';
  }
  function overlap(prev, stage) {
    prev.style.zIndex = '0';
    stage.style.zIndex = '0';
  }
  function retire(prev) {
    animate(prev, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-out' }).then(() => prev.remove());
  }

  /**
   * One scene: in, play, out. `prev` (Christmas) is the scene before, still on screen; `keep`
   * (Christmas, when another scene follows): leave this one on screen for the next. Returns the stage
   * it kept, or null.
   */
  async function runScene(scene, index, signal, prev = null, keep = false) {
    const stage = h('section', { class: ['scene', `scene--${scene.id}`], dataset: { scene: scene.id } });
    root.dataset.scene = scene.id;
    if (onScene) { try { onScene(scene.id); } catch { /* ignore */ } }
    setBackdrop(scene.backdrop || 'none');
    setChrome(scene.chrome || 'dark');
    if (prev) overlap(prev, stage);
    stageHost.appendChild(stage);
    const ctx = makeCtx(scene, stage, signal);
    const next = scenes.slice(index + 1).find((s) => !s.shouldPlay || s.shouldPlay(gift));
    if (next && next.preload) { try { next.preload(gift, ctx); } catch { /* best effort */ } }
    // Over a previous scene the new one builds and starts now, so it fades in with its own picture
    // (an empty stage fading in over the old one would be a blank frame of its own).
    const playing = prev ? Promise.resolve().then(() => scene.play(stage, ctx)) : null;
    if (playing) playing.catch(() => { /* settled below */ });
    await animate(stage, [{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: 'ease-out' });
    if (prev) {
      stage.style.zIndex = '';
      retire(prev);
    }
    // Back / replay / destroy during the fade-in: don't let the scene start (music, confetti…). A scene
    // already playing under a cross-fade stops itself on the abort (ctx.signal), and replay / destroy
    // stop the music and clear the effects as always.
    if (signal.aborted && !playing) { ctx._dispose(); throw abortError(); }
    try {
      await (playing || scene.play(stage, ctx));
    } finally {
      ctx._dispose();
    }
    if (signal.aborted) throw abortError();
    if (keep) {
      held(stage);
      return stage;
    }
    await animate(stage, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, easing: 'ease-in' });
    stage.remove();
    return null;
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
    try {
      let prev = null;
      for (let i = 0; i < list.length; i++) {
        if (ctrl.signal.aborted || destroyed) return;
        prev = await runScene(list[i], scenes.indexOf(list[i]), ctrl.signal, prev, xmas && i < list.length - 1);
      }
      root.dataset.scene = 'ended';
      if (onScene) { try { onScene('ended'); } catch { /* ignore */ } }
    } catch (err) {
      if (!isAbort(err)) console.error('[film] scene failed', err);
    }
  }

  function replay() {
    // Christmas: the song goes back to 0:00 inside the "Watch again" tap (iOS allows play() there).
    // Birthday (no song set): the same as stopMusic(), so its music starts again where it always did.
    audio.restartMusic({ fade: 0.6 });
    start();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (runAbort) runAbort.abort();
    stars.stop();
    if (snow) snow.stop();
    offLang();
    langSwitch.dispose();
    muteBtn.dispose();
    fx.clearFx();
    audio.stopMusic({ fade: 0.5 });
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
  function loop(t) {
    if (!running) return;
    if (!document.hidden) draw(t);
    raf = requestAnimationFrame(loop);
  }
  resize();
  window.addEventListener('resize', resize);
  if (!reduced) raf = requestAnimationFrame(loop);
  return {
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    },
  };
}
