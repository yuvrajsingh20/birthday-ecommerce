/**
 * The mixtape film. A tape starts to play, the year's photos become a wall and then a heart, and from
 * there on it scrolls: Side A (the photos, one after the other), the tape turning over, the letter, the
 * list for next year and the last night of the year.
 *
 *   createFilm({ host, gift, mode, start, onEnded })
 *     host    the element to fill (its size decides the scale)
 *     gift    mixtapeGift() from ./gift.js
 *     mode    'preview': plays and scrolls itself on the whole screen, with a pause button, and starts
 *             again at the end. Scrolling and tapping work too.
 *             'gift': the recipient taps the tape and scrolls, on the whole screen
 *     start   the part to begin with, instead of the tape (tests)
 *     onEnded preview only: the film has played through once
 *   returns { el, play(), pause(), playing(), destroy() }
 *
 * Everything is drawn in stage pixels: a stage is 390 wide (or wider, on a wide screen) and as high as
 * its host allows, and it is scaled as a whole. Parts of the film get their height H from size() and, in
 * their stylesheet, as var(--H).
 *
 * A part is ./<name>.js: export default { id, create(f) }. create returns null when there is nothing to
 * show, or
 *   el          its root element. Every part but the opening is a <section> of the scrolled page
 *   sky         the sky behind it: a name from SKIES, or a function that returns one
 *   scroll      ({ y, H, top }) => {}: the page has moved. y: how far, top: where this part begins
 *   stops       what the preview does here by itself: [{ at({ H, top }), speed, run(auto) }]. It scrolls to
 *               at(), at `speed` pixels a second, and then calls run(), which may be async and waits with
 *               auto.wait(ms): that clock stands still while the preview is paused. Without run() it doesn't
 *               stop, only the speed changes there. After the last one it goes on to the end of the page,
 *               rests there and begins again
 *   gate        true: for a recipient the parts after this one stay hidden until it calls f.pass()
 *   resize      ({ W, H }) => {}
 *   destroy     clean-up (timers made with f.after are cleared for it)
 * The opening has start() instead: it plays until it calls f.opened(), and skip() jumps to its last picture
 * and calls it at once.
 * `f` is described below, where it is made.
 */
import { h, clamp, prefersReducedMotion } from '../../../core/dom.js';
import * as audio from '../../../core/audio.js';
import opening from './opening.js';
import sideA from './side-a.js';
import flip from './flip.js';
import letter from './letter.js';
import list from './list.js';
import ending from './ending.js';

export const SKIES = ['ink', 'rose', 'violet', 'dusk', 'night', 'dawn'];
/** Skies with stars. */
const STARRY = new Set(['ink', 'violet', 'night']);

const STAGE_W = 390;
/** The recipient has no pause button, so a little less height is enough. */
const GIFT_H = 700;
/** The page begins this far above the lower edge: right under the heart of the opening. */
const PAGE_UP = 192;
/** A part's sky takes over once the part begins above this share of the height. */
const SKY_LINE = 0.475;
/** Blocks marked with f.reveal() swing in once they begin above this share of the height. */
const REVEAL_LINE = 0.9;
/** Blocks marked with f.lean() lean back by so many degrees when their middle is at the lower edge of the
 *  screen, and forward at the upper one. It goes on a little over the edges, until they are out of sight. */
const LEAN = 7;
const LEAN_MAX = 1.2;
/** The tape's heart fades while it scrolls away: from this share of the height on, over this many pixels. */
const HUB_FADE = [0.43, 400];
/** The preview's own hand: pixels a second, how it starts and ends a move (ms), and how long it waits after
 *  somebody else's hand. */
const SPEED = 600;
const EASE_MS = 400;
const HAND_MS = 1500;
/** How long the ending stays before the preview begins again, and the fade in between. */
const REST_MS = 4800;
const FADE_MS = 400;

const PARTS = [sideA, flip, letter, list, ending];

/** Stylesheets of the film. The maker's page has them in its <head>; the gift page asks for them here, plus its own. */
export const FILM_CSS = ['film', 'tape', 'opening', 'heart', 'side-a', 'flip', 'letter', 'list', 'ending'].map((n) => `/css/recap/mixtape/${n}.css`);

export function loadFilmCss(extra = []) {
  const sheets = ['/css/recap/fonts.css', '/css/recap/mixtape/fonts.css', '/css/recap/base.css', '/css/recap/mixtape/theme.css', ...FILM_CSS, ...extra];
  return Promise.all(sheets.map((href) => new Promise((resolve) => {
    if (document.querySelector(`link[rel="stylesheet"][href^="${href}"]`)) { resolve(); return; }
    const link = h('link', { attrs: { rel: 'stylesheet', href } });
    link.onload = resolve;
    link.onerror = resolve;
    document.head.appendChild(link);
  })));
}

const PAUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="5" height="17" rx="1"/><rect x="14" y="3.5" width="5" height="17" rx="1"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>';

export function createFilm({ host, gift, mode = 'gift', start = '', onEnded = null }) {
  const preview = mode === 'preview';
  const skies = Object.fromEntries(SKIES.map((name) => [name, h('i', { class: `mx-sky mx-sky--${name}` })]));
  const stars = h('i', { class: 'mx-stars' });
  const page = h('div', { class: 'mx-page' });
  const hub = h('div', { class: 'mx-hub' });
  const scroller = h('div', { class: 'mx-scroll', attrs: { tabindex: '-1' } }, hub, page);
  const stage = h('div', { class: 'mx-stage' },
    h('div', { class: 'mx-skies', attrs: { 'aria-hidden': 'true' } }, Object.values(skies), stars, h('i', { class: 'mx-grain' })),
    scroller);
  const el = h('div', { class: ['mx', `mx--${mode}`] }, stage);

  const stageSize = { W: STAGE_W, H: 884, scale: 1 };
  let playing = preview;
  let dead = false;
  let round = 0; // counts the times the film has begun, so an old round's promises stop
  let parts = []; // { id, view, top }
  let hubView = null;
  let isOpen = false; // the opening is over
  let frozen = []; // animations of the opening that pause() stopped
  let timers = [];
  let frames = [];
  let reveals = []; // { el, top }
  let leans = []; // { el, mid, at }
  let clock = 0; // ms of film time; stands still while the opening is paused
  let sky = '';

  /* ---------------------------------------------------------------- size */
  function fit() {
    const w = el.clientWidth;
    const height = el.clientHeight;
    if (!w || !height) return;
    const scale = Math.min(w / STAGE_W, height / GIFT_H, 1.5);
    const [W, H] = [w / scale, height / scale];
    if (W === stageSize.W && H === stageSize.H && stageSize.scale === scale && stage.style.width) return;
    Object.assign(stageSize, { W, H, scale });
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    stage.style.setProperty('--W', `${W}px`);
    stage.style.setProperty('--H', `${H}px`);
    stage.style.transform = `scale(${scale})`;
    for (const view of views()) if (view.resize) view.resize({ W, H });
    measure();
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(el);

  const views = () => [hubView, ...parts.map((part) => part.view)].filter(Boolean);

  /** Where an element begins on the scrolled page, whatever it is turned or moved by. */
  function topOf(node) {
    let top = 0;
    for (let at = node; at && at !== scroller; at = at.offsetParent) top += at.offsetTop;
    return top;
  }
  function measure() {
    for (const part of parts) part.top = topOf(part.view.el);
    for (const block of reveals) block.top = topOf(block.el);
    for (const block of leans) block.mid = topOf(block.el) + block.el.offsetHeight / 2;
    moved();
  }
  const heights = new ResizeObserver(() => { if (!dead) measure(); });
  heights.observe(page);

  /* ---------------------------------------------------------------- the sky */
  function setSky(name) {
    if (name === sky) return;
    sky = name;
    for (const [id, node] of Object.entries(skies)) node.classList.toggle('is-on', id === name);
    stars.classList.toggle('is-on', STARRY.has(name));
    stage.dataset.sky = name;
  }

  /* ---------------------------------------------------------------- what follows the scrolling */
  function moved() {
    if (!isOpen) return;
    const y = scroller.scrollTop;
    const { H } = stageSize;
    hub.style.opacity = String(clamp(1 - (y - HUB_FADE[0] * H) / HUB_FADE[1], 0, 1));
    for (const block of reveals) if (y + H * REVEAL_LINE > block.top) block.el.classList.add('is-in');
    for (const block of leans) {
      const at = LEAN * clamp((block.mid - y) / (H / 2) - 1, -LEAN_MAX, LEAN_MAX);
      if (at !== block.at) block.el.style.rotate = `x ${at.toFixed(2)}deg`;
      block.at = at;
    }
    let under = null;
    for (const { view, top } of parts) {
      if (view.el.hidden) continue;
      if (view.scroll) view.scroll({ y, H, top });
      if (top - y < H * SKY_LINE) under = view;
    }
    setSky(under ? (typeof under.sky === 'function' ? under.sky() : under.sky) : 'rose');
  }
  scroller.addEventListener('scroll', moved, { passive: true });

  /* ---------------------------------------------------------------- time */
  let last = 0;
  let raf = requestAnimationFrame(function frame(now) {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - (last || now), 100); // a tab that was away does not jump ahead
    last = now;
    if (playing || isOpen || !preview) {
      clock += dt;
      const due = timers.filter((timer) => timer.at <= clock);
      if (due.length) {
        timers = timers.filter((timer) => timer.at > clock);
        for (const timer of due) timer.fn();
      }
      for (const fn of [...frames]) fn(clock, dt);
    }
    if (preview && playing && !dead) glide(dt);
  });

  /* ---------------------------------------------------------------- the preview's own hand */
  let move = null; // { to, speed, through, at, ran, done }
  let rolling = false; // the last move ended at full speed, for the next one to go on
  let waits = []; // { left, done }
  let handAt = -HAND_MS;

  function glide(dt) {
    const mine = waits;
    waits = [];
    for (const wait of mine) {
      wait.left -= dt;
      if (wait.left <= 0) wait.done(); else waits.push(wait);
    }
    if (!move || performance.now() - handAt < HAND_MS) return;
    // By hand it may have gone somewhere else meanwhile.
    if (Math.abs(scroller.scrollTop - move.at) > 2) Object.assign(move, { at: scroller.scrollTop, ran: 0 });
    move.ran += dt;
    const left = move.to - move.at;
    const brake = move.through ? 1 : 0.12 + left / (move.speed * EASE_MS / 1000);
    const pace = Math.min(1, move.ran / EASE_MS, brake); // softly off, softly there
    move.at = Math.min(move.to, move.at + (move.speed * pace * dt) / 1000);
    scroller.scrollTop = move.at;
    if (move.to - move.at < 0.5) {
      const { done } = move;
      rolling = move.through;
      move = null;
      done();
    }
  }
  const scrollTo = (to, speed, { through = false } = {}) => new Promise((done) => {
    const end = Math.min(to, scroller.scrollHeight - scroller.clientHeight);
    if (scroller.scrollTop >= end - 1) { done(); return; }
    move = { to: end, speed, through, at: scroller.scrollTop, ran: rolling ? EASE_MS : 0, done };
    rolling = false;
  });
  const wait = (ms) => new Promise((done) => { waits.push({ left: ms, done }); });
  const hand = () => { handAt = performance.now(); };
  for (const type of ['wheel', 'pointerdown', 'touchstart', 'touchmove', 'keydown']) scroller.addEventListener(type, hand, { passive: true });

  /** From the end of the opening to the last picture, and then all over again. */
  async function playThrough() {
    const mine = round;
    const over = () => dead || mine !== round;
    const { H } = stageSize;
    for (const part of parts) {
      for (const stop of part.view.stops || []) {
        const at = stop.at({ H: stageSize.H, top: part.top });
        if (Number.isFinite(at)) await scrollTo(at, stop.speed || SPEED, { through: !stop.run });
        if (over()) return;
        if (scroller.scrollTop > at + H) continue; // somebody has scrolled past it by hand
        if (stop.run) await stop.run({ wait });
        if (over()) return;
      }
    }
    await scrollTo(Infinity, SPEED);
    if (over()) return;
    await wait(REST_MS);
    if (over()) return;
    if (typeof onEnded === 'function') onEnded();
    stage.classList.add('is-fading');
    await wait(FADE_MS);
    if (over()) return;
    begin();
    stage.classList.remove('is-fading');
  }

  /* ---------------------------------------------------------------- the pause button */
  const pauseBtn = preview ? h('button', { class: 'mx-pause', type: 'button', on: { click: () => (playing ? api.pause() : api.play()) } }) : null;
  function paintPause() {
    if (!pauseBtn) return;
    pauseBtn.innerHTML = playing ? PAUSE : PLAY; // our own icons
    pauseBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  if (pauseBtn) stage.append(pauseBtn);
  paintPause();

  /* ---------------------------------------------------------------- the parts */
  /**
   * What a part gets:
   *   gift, preview, reduced   the mixtape; true in the maker's phone; prefers-reduced-motion
   *   size()                   { W, H } of the stage
   *   after(ms, fn)            a timer that dies with the film; returns a function that cancels it
   *   frame(fn)                calls fn(time, dt) before every picture; returns a function that stops it.
   *                            Like after(), it stands still while the opening is paused
   *   sky(name)                change the sky now (the opening; the other parts have `sky`)
   *   reveal(el)               a block that swings in when it is scrolled to (.mx-rv in film.css)
   *   lean(el)                 a block that leans with its place on the screen; its parent has a perspective
   *   opened()                 the opening is over: the page appears and scrolling begins
   *   pass()                   opens the gate this part has closed
   *   refresh()                call it when what `sky` or `scroll` depend on has changed without scrolling
   *   sfx(name)                a soft sound (core/audio.js), silent when the page is muted
   *   music()                  start the music (call it inside a tap)
   */
  const f = {
    gift,
    preview,
    reduced: prefersReducedMotion(),
    size: () => ({ W: stageSize.W, H: stageSize.H }),
    after(ms, fn) {
      const timer = { at: clock + ms, fn };
      timers.push(timer);
      return () => { timers = timers.filter((other) => other !== timer); };
    },
    frame(fn) {
      frames.push(fn);
      return () => { frames = frames.filter((other) => other !== fn); };
    },
    sky: setSky,
    reveal(node) { node.classList.add('mx-rv'); reveals.push({ el: node, top: Infinity }); return node; },
    lean(node) { if (!f.reduced) leans.push({ el: node, mid: Infinity, at: null }); return node; },
    opened() {
      if (isOpen || dead) return;
      isOpen = true;
      page.classList.add('is-on');
      scroller.classList.remove('is-locked');
      if (!preview) scroller.setAttribute('aria-label', 'The rest of our year. Scroll down.');
      scroller.tabIndex = 0;
      measure();
      if (preview) playThrough();
    },
    pass() { shut(false); },
    refresh: () => moved(),
    sfx: (name) => audio.sfx(name),
    music: () => { audio.unlock(); if (!audio.currentMusic()) audio.playMusic('theme'); },
  };

  /** The parts behind a gate are not there yet: the page ends with the gate. */
  function shut(on) {
    let behind = false;
    for (const { view } of parts) {
      view.el.hidden = on && behind;
      behind = behind || Boolean(view.gate);
    }
    measure();
  }

  function clear() {
    round += 1;
    for (const view of views()) if (view.destroy) view.destroy();
    hub.replaceChildren();
    page.replaceChildren();
    parts = [];
    hubView = null;
    [timers, frames, waits, reveals, leans, frozen, move, rolling] = [[], [], [], [], [], [], null, false];
    isOpen = false;
  }

  function begin() {
    clear();
    page.classList.remove('is-on');
    scroller.classList.add('is-locked');
    scroller.scrollTop = 0;
    hub.style.opacity = '';
    setSky('ink');
    hubView = opening.create(f);
    hub.append(hubView.el);
    parts = PARTS.map(({ id, create }) => ({ id, view: create(f), top: Infinity })).filter(({ view }) => view);
    page.append(...parts.map(({ view }) => view.el));
    if (!preview) shut(true);
    for (const view of views()) if (view.resize) view.resize({ W: stageSize.W, H: stageSize.H });
    measure();
    hubView.start();
  }

  const api = {
    el,
    playing: () => playing,
    play() {
      playing = true;
      for (const animation of frozen) if (animation.playState === 'paused') animation.play(); // others have ended by hand
      frozen = [];
      paintPause();
    },
    /** In the opening everything stands still. Later only the scrolling does: it can still be done by hand. */
    pause() {
      if (!playing) return; // the pay sheet pauses too: what the button has stopped must not be forgotten
      playing = false;
      if (!isOpen) {
        frozen = hub.getAnimations({ subtree: true }).filter((animation) => animation.playState === 'running');
        for (const animation of frozen) animation.pause();
      }
      paintPause();
    },
    destroy() {
      if (dead) return;
      clear();
      dead = true;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      heights.disconnect();
      el.remove();
    },
  };

  host.appendChild(el);
  fit();
  begin();
  if (start) {
    hubView.skip();
    shut(false);
    const part = parts.find(({ id }) => id === start);
    if (part) scroller.scrollTop = part.top;
  }
  return api;
}
