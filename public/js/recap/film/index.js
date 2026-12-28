/**
 * The yearly recap film: names on a spinning record, then three surprises (the memories, our song, a
 * message in words and in photos) and three wishes for next year.
 *
 *   createFilm({ host, gift, mode, playerLayer, start, opened, onEnded })
 *     host         the element to fill (its size decides the scale)
 *     gift         recapGift() from ./gift.js
 *     mode         'preview': plays itself on the whole screen, with a pause button. Taps work too.
 *                  'gift': the recipient taps through it, on the whole screen
 *     playerLayer  where the YouTube player may be drawn (default: the film itself)
 *     start        scene to begin with, and opened: surprises already opened (tests)
 *     onEnded      preview only: the last scene has been seen
 *   returns { el, play(), pause(), playing(), go(id), destroy() }
 *
 * Scenes are ./scenes/<id>.js: export default { id, create(f) } and create returns
 *   { el, auto, destroy }
 *     el        the scene's root element(s), drawn in the 390×845 stage
 *     auto      what the film does by itself in the preview: [[ms, fn], ...] counted from the scene's
 *               start, or a function returning that list. Pause stops it; play runs it again from the
 *               top, so each fn must be safe to repeat.
 *     destroy   optional clean-up (timers made with f.after are cleared for you)
 * `f` is described at the bottom, where it is made.
 */
import { h, prefersReducedMotion } from '../../core/dom.js';
import { icon } from '../../core/ui.js';
import * as audio from '../../core/audio.js';
import { openYouTube } from './youtube.js';
import cover from './scenes/cover.js';
import chooser from './scenes/chooser.js';
import memories from './scenes/memories.js';
import song from './scenes/song.js';
import letter from './scenes/letter.js';
import camera from './scenes/camera.js';
import opened from './scenes/opened.js';
import wish from './scenes/wish.js';

const SCENES = Object.fromEntries([cover, chooser, memories, song, letter, camera, opened, wish].map((s) => [s.id, s]));
const STAGE_W = 390;
const STAGE_H = 845;
/** The recipient has no pause button, so only this much of the stage's height has to fit the screen. */
const GIFT_H = 730;
/** A new scene takes no taps for this long (ms). */
const TAP_REST = 500;

/** Stylesheets of the film. The maker's page has them in its <head>; the gift page asks for them here, plus its own. */
export const FILM_CSS = ['base', 'film', ...Object.keys(SCENES).map((id) => `scene-${id}`)].map((n) => `/css/recap/${n}.css`);

export function loadFilmCss(extra = []) {
  return Promise.all(['/css/recap/fonts.css', ...FILM_CSS, ...extra].map((href) => new Promise((resolve) => {
    if (document.querySelector(`link[rel="stylesheet"][href^="${href}"]`)) { resolve(); return; }
    const link = h('link', { attrs: { rel: 'stylesheet', href } });
    link.onload = resolve;
    link.onerror = resolve;
    document.head.appendChild(link);
  })));
}

const PAUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="5" height="17" rx="1"/><rect x="14" y="3.5" width="5" height="17" rx="1"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>';

export function createFilm({ host, gift, mode = 'gift', playerLayer = null, start = 'cover', opened: openedBefore = 0, onEnded = null }) {
  const preview = mode === 'preview';
  const items = gift.song ? ['memories', 'song', 'message'] : ['memories', 'message'];
  const done = new Set(items.slice(0, openedBefore));
  const looks = Object.keys(SCENES).map((id) => h('i', { class: `rf-look rf-look--${id}` }));
  const stage = h('div', { class: 'rf-stage' });
  const el = h('div', { class: ['rf', `rf--${mode}`] }, h('div', { class: 'rf-back', attrs: { 'aria-hidden': 'true' } }, looks), stage);
  let current = null; // { id, view, root }
  let playing = preview;
  let sceneTimers = new Set();
  let autoTimers = [];
  let tube = null;
  let dead = false;

  /* ---------- size */
  function fit() {
    const w = el.clientWidth;
    const height = el.clientHeight;
    if (!w || !height) return;
    const scale = Math.min(w / STAGE_W, height / GIFT_H, 1.4);
    stage.style.transform = `scale(${scale})`;
    if (tube) tube.place();
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(el);

  /* ---------- the preview's own hand */
  function stopAuto() {
    autoTimers.forEach(clearTimeout);
    autoTimers = [];
  }
  function runAuto() {
    stopAuto();
    if (!playing || dead || !current) return;
    const { auto } = current.view;
    const list = typeof auto === 'function' ? auto() : auto;
    autoTimers = (list || []).map(([ms, fn]) => setTimeout(fn, ms));
  }

  const pauseBtn = preview ? h('button', { class: 'rf-pause', type: 'button' }) : null;
  function paintPause() {
    if (!pauseBtn) return;
    pauseBtn.innerHTML = playing ? PAUSE : PLAY; // our own icons
    pauseBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  if (pauseBtn) {
    paintPause();
    pauseBtn.addEventListener('click', () => (playing ? api.pause() : api.play()));
    el.appendChild(pauseBtn);
  }

  /* ---------- scenes */
  function leave() {
    stopAuto();
    if (tube) tube.close();
    sceneTimers.forEach(clearTimeout);
    sceneTimers = new Set();
    if (!current) return;
    if (current.view.destroy) current.view.destroy();
    current.root.remove();
    current = null;
  }

  /** dir: 'fwd' slides in from the right, 'back' from the left, 'fade' stays where it is. */
  function go(id, dir = 'fwd') {
    if (dead || !SCENES[id]) return;
    const hadFocus = Boolean(current && current.root.contains(document.activeElement));
    leave();
    el.dataset.scene = id;
    const root = h('section', { class: `rf-scene rf-${id} is-${dir}`, attrs: { tabindex: '-1' } });
    current = { id, root, view: { el: null } };
    const view = SCENES[id].create(f);
    current.view = view;
    root.append(...[view.el].flat());
    stage.appendChild(root);
    // The second tap of a double tap would hit whatever the new scene has in the same place.
    root.style.pointerEvents = 'none';
    f.after(TAP_REST, () => { root.style.pointerEvents = ''; });
    if (hadFocus) root.focus({ preventScroll: true });
    fit();
    runAuto();
  }

  /** A surprise has been opened: back to the three of them, or on to the ending after the last one. */
  function finish(item) {
    done.add(item);
    if (items.every((x) => done.has(x))) go('opened');
    else go('chooser', 'back');
  }

  /**
   * What a scene gets:
   *   gift, preview, reduced   the recap; true in the maker's phone; prefers-reduced-motion
   *   items, done              ['memories','song','message'] (no 'song' without one) and the Set of opened ones
   *   go(id, dir)              show a scene
   *   finish(item)             mark a surprise as opened and move on
   *   after(ms, fn)            a timer that dies with the scene; returns a function that cancels it
   *   head({ eyebrow, title, sub })  the heading. title: strings and { em: 'word' } in order
   *   nav({ next, onNext, onBack, backLabel })  the round back button and the red pill
   *   openSong(anchor, onClose)  the YouTube player over `anchor`; null when the song has no link
   *   sfx(name)                a soft sound (core/audio.js), silent when the page is muted
   *   music()                  start the film's music (call it inside a tap)
   *   ended()                  the preview has played through: the maker may show the pay button
   */
  const f = {
    gift,
    preview,
    reduced: prefersReducedMotion(),
    items,
    done,
    go,
    finish,
    after(ms, fn) {
      const timers = sceneTimers;
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
      return () => { clearTimeout(id); timers.delete(id); };
    },
    head({ eyebrow, title, sub, className = '' }) {
      return h('header', { class: ['rf-head', className] },
        h('p', { class: 'rf-eyebrow', text: eyebrow }),
        h('h2', { class: 'rf-title' }, title.map((part) => (typeof part === 'string' ? part : h('em', { text: part.em })))),
        sub ? h('p', { class: 'rf-sub', text: sub }) : null);
    },
    nav({ next, onNext, onBack, backLabel = 'Back to the surprises' }) {
      return h('nav', { class: 'rf-nav', attrs: { 'aria-label': 'Film' } },
        h('button', { class: 'rf-nav__back', type: 'button', attrs: { 'aria-label': backLabel }, on: { click: onBack } }, icon('arrowLeft')),
        h('button', { class: 'rf-nav__next', type: 'button', text: next, on: { click: onNext } }));
    },
    openSong(anchor, onClose = () => {}) {
      if (!gift.song || !gift.song.id) return null;
      api.pause(); // the preview must not walk away from a song someone is listening to
      if (tube) tube.close();
      const mine = openYouTube({
        layer: playerLayer || el,
        anchor,
        id: gift.song.id,
        title: gift.song.title,
        onClose: () => { if (tube === mine) tube = null; onClose(); },
      });
      tube = mine;
      return mine;
    },
    sfx: (name) => audio.sfx(name),
    music: () => { audio.unlock(); if (!audio.currentMusic()) audio.playMusic('theme'); },
    ended() { if (preview && !dead && typeof onEnded === 'function') onEnded(); },
  };

  const api = {
    el,
    playing: () => playing,
    play() { playing = true; paintPause(); if (tube) tube.close(); runAuto(); },
    pause() { playing = false; paintPause(); stopAuto(); },
    go,
    destroy() {
      if (dead) return;
      leave();
      dead = true;
      sizes.disconnect();
      el.remove();
    },
  };
  host.appendChild(el);
  go(start, 'fade');
  return api;
}
