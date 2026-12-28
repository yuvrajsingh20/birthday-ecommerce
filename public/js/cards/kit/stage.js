/**
 * The stage the cards' films play on: a few scenes, one after the other, drawn 390 wide and scaled as a whole.
 *
 *   createStage({ host, name, gift, mode, scenes, chrome, start, onEnded })
 *     host     the element to fill: the maker's preview, or the recipient's whole window
 *     name     the film's own class, e.g. 'ap': its colours and type hang off it
 *     gift     what the scenes read (each card's film/gift.js)
 *     mode     'preview': plays itself on the whole screen, with a pause button, and begins again at the end.
 *              Taps by hand work too. 'gift': the recipient taps through it, on the whole screen
 *     scenes   [{ id, create(f), when(gift) }] in the order they play; without `when`, always
 *     chrome   (f) => ({ el, show(id, index, count) }): what stays over every scene, such as a progress line. It
 *              has no timers of its own: f's belong to a scene
 *     start    the scene to begin with, instead of the first (the dev page and tests)
 *     onEnded  preview only: the last scene has been seen, before the film begins again
 *   returns { el, play(), pause(), playing(), go(id), scene(), scenes, destroy() }
 *
 * SIZE. Scenes are drawn in stage pixels: always 390 wide, and as high as the window allows, between 690 (a small
 * phone, a laptop) and about 900. The height is f.size().h, and var(--h) in CSS. A wide window has room on both
 * sides of the stage: var(--side) on each. A scene never paints a full background itself: that is its "look", an
 * <i class="cs-look <name>-look--<id>"> behind the stage that fills the whole window. In the preview the pause
 * button lies over the lowest 84 px, and for a recipient the sound button over the upper right 52 px.
 *
 * SCENES. create(f) returns
 *     el       its root element(s). They go into <section class="cs-scene <name>-<id>">
 *     enter    () => {}: it is on the page and can be measured
 *     auto     async (hand) => {}: what the preview does here by itself (`hand` below). It has to leave the scene as
 *              a finger would, by tapping the scene's own button. When it is over and the scene is still there, the
 *              next one follows. By hand everything may already be done: whatever auto taps must stand a second tap
 *     resize   ({ h, side }) => {}
 *     destroy  clean-up; everything made with f… is cleared for you
 *
 * TIME. The film has its own clock, and it stands still while the preview is paused, together with every CSS
 * animation, transition and element.animate() in the film. Use f.after, f.frame, f.tween and f.type, never
 * setTimeout or requestAnimationFrame: those go on in a pause, and in a scene that is long gone. A promise from
 * f or from hand never resolves once its scene has been left, so nothing has to be checked after an await.
 *
 * `f` and `hand` are described below, where they are made.
 */
import { h, clamp, easeInOutCubic, easeOutCubic, prefersReducedMotion } from '../../core/dom.js';
import * as audio from '../../core/audio.js';
import { letters } from './letters.js';

export { letters };

export const STAGE_W = 390;
export const STAGE_MIN_H = 690;
const MAX_SCALE = 1.5;
/** A new scene takes no taps for this long (ms): the second tap of a double tap belongs to the last one. */
const TAP_REST = 420;
/** How long (ms) a scene that is left stays on the page, in a browser that can't say when its way out is over (leave()). */
const OUT_MS = 380;
/** The preview's last picture, before the film begins again. */
const REST_MS = 3000;
/** The preview's hand waits this long after somebody else has scrolled. */
const HAND_REST = 1500;
/** The pointer id of the preview's own hand. */
const HAND_ID = 77;

const PAUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="5" height="17" rx="1"/><rect x="14" y="3.5" width="5" height="17" rx="1"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 5l12 7-12 7z"/></svg>';

export function createStage({ host, name, gift, mode = 'gift', scenes: all, chrome: makeChrome = null, start = '', onEnded = null }) {
  const preview = mode === 'preview';
  const scenes = all.filter((s) => !s.when || s.when(gift));
  const order = scenes.map((s) => s.id);
  const looks = h('div', { class: 'cs-looks', attrs: { 'aria-hidden': 'true' } }, order.map((id) => h('i', { class: ['cs-look', `${name}-look--${id}`], dataset: { look: id } })));
  const floor = h('div', { class: 'cs-scenes' });
  const effects = h('div', { class: 'cs-fx', attrs: { 'aria-hidden': 'true' } });
  const finger = h('i', { class: 'cs-finger' });
  const stage = h('div', { class: 'cs-stage' }, floor, effects, finger);
  const el = h('div', { class: ['cs', `cs--${mode}`, name] }, looks, stage);

  const size = { h: STAGE_MIN_H, side: 0, scale: 0 }; // 0: not measured yet
  let dead = false;
  let scene = null; // { id, root, view }: also the token everything that belongs to a scene is marked with
  let playing = preview;
  let byHand = false; // paused, and somebody goes on by hand: the clock runs, the preview's own hand rests
  let frozen = []; // the animations a pause has stopped
  let clock = 0; // ms of film time
  let timers = []; // { at, fn, scene }
  let frames = []; // { fn, from, scene }
  let waits = []; // the hand's: { left, done, scene }
  let scrolledAt = -HAND_REST;

  /* ---------------------------------------------------------------- size */
  function fit() {
    const w = el.clientWidth;
    const height = el.clientHeight;
    if (!w || !height) return;
    const scale = Math.min(w / STAGE_W, height / STAGE_MIN_H, MAX_SCALE);
    const side = (w / scale - STAGE_W) / 2;
    if (size.scale === scale && size.h === height / scale && size.side === side) return;
    Object.assign(size, { scale, h: height / scale, side });
    el.style.setProperty('--h', `${size.h}px`);
    el.style.setProperty('--side', `${side}px`);
    el.style.setProperty('--scale', String(scale));
    stage.style.height = `${size.h}px`;
    stage.style.transform = `translate(${side * scale}px, 0) scale(${scale})`;
    if (scene && scene.view && scene.view.resize) scene.view.resize({ h: size.h, side });
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(el);

  /** Where a point of an element is on the stage. at: 0..1 of its width and height. */
  function place(node, at = { x: 0.5, y: 0.5 }) {
    const box = node.getBoundingClientRect();
    const base = stage.getBoundingClientRect();
    return { x: (box.left + box.width * at.x - base.left) / size.scale, y: (box.top + box.height * at.y - base.top) / size.scale };
  }

  /* ---------------------------------------------------------------- time */
  let last = 0;
  let raf = requestAnimationFrame(function tick(now) {
    if (dead) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(now - (last || now), 100); // a tab that was away does not jump ahead
    last = now;
    if (preview && !playing && !byHand) return;
    clock += dt;
    const due = timers.filter((x) => x.at <= clock).sort((a, b) => a.at - b.at);
    if (due.length) timers = timers.filter((x) => x.at > clock);
    for (const x of due) if (x.scene === scene) x.fn();
    for (const x of [...frames]) if (x.scene === scene && !x.off) x.fn(clock - x.from, dt);
    if (!playing || !preview) return;
    const mine = waits;
    waits = [];
    for (const x of mine) {
      x.left -= dt;
      if (x.scene !== scene) continue;
      if (x.left > 0) waits.push(x);
      else x.done(dt);
    }
  });

  function freeze() {
    frozen = el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running');
    for (const a of frozen) a.pause();
    el.classList.add('is-paused');
  }
  function thaw() {
    for (const a of frozen) if (a.playState === 'paused') a.play(); // others have ended or left the page
    frozen = [];
    el.classList.remove('is-paused');
  }

  /* ---------------------------------------------------------------- scenes */
  function leave() {
    const old = scene;
    scene = null;
    [timers, frames, waits] = [[], [], []];
    finger.className = 'cs-finger';
    if (!old) return;
    if (old.view && old.view.destroy) old.view.destroy();
    const gone = () => old.root.remove();
    if (el.classList.contains('is-fading')) { gone(); return; } // the film begins again, and has faded out already
    old.root.classList.add('is-out');
    old.root.inert = true;
    // As long as its animation in stage.css, which a pause holds.
    const way = old.root.getAnimations && old.root.getAnimations().find((a) => a.animationName === 'cs-out');
    if (way) way.finished.then(gone, gone); else setTimeout(gone, OUT_MS);
  }

  /** dir: 'fwd' comes in from the right, 'back' from the left, 'fade' stays where it is. */
  function go(id, dir = 'fwd') {
    const next = scenes.find((s) => s.id === id);
    if (dead || !next) return;
    const hadFocus = Boolean(scene && scene.root.contains(document.activeElement));
    leave();
    el.classList.remove('is-fading');
    el.dataset.scene = id;
    for (const look of looks.children) look.classList.toggle('is-on', look.dataset.look === id);
    const root = h('section', { class: ['cs-scene', `${name}-${id}`, `is-${dir}`], attrs: { tabindex: '-1' } });
    const mine = { id, root, view: null };
    scene = mine;
    const view = next.create(f);
    if (scene !== mine) return; // it went on by itself
    mine.view = view;
    root.append(...[view.el].flat());
    floor.append(root);
    if (chrome) chrome.show(id, order.indexOf(id), order.length);
    root.classList.add('is-new');
    setTimeout(() => root.classList.remove('is-new'), TAP_REST);
    if (hadFocus) root.focus({ preventScroll: true });
    if (view.enter) view.enter();
    if (preview && scene === mine) playScene(mine);
  }

  const beside = (step) => order[order.indexOf(scene ? scene.id : '') + step];
  function goBy(step, dir) {
    const id = beside(step);
    if (id) go(id, dir);
  }

  /** The preview: the scene plays itself, then the next one, and after the last one the film begins again. */
  async function playScene(mine) {
    const hand = handFor(mine);
    try {
      if (mine.view.auto) await mine.view.auto(hand);
      else await hand.wait(3500);
    } catch (err) {
      console.error(err); // the preview goes on with the next scene
    }
    if (scene !== mine) return;
    await hand.wait(500);
    if (beside(1)) { goBy(1, 'fwd'); return; }
    await hand.wait(REST_MS);
    if (typeof onEnded === 'function') onEnded();
    el.classList.add('is-fading');
    await hand.wait(450);
    go(order[0], 'fade');
  }

  /* ---------------------------------------------------------------- the preview's own hand */
  /**
   * What `auto` gets. Every promise stands still while the preview is paused.
   *   wait(ms)
   *   tap(target)            shows a fingertip on it and clicks it. target: an element, or a function that finds it
   *                          at that moment. One that is gone, hidden or disabled is passed over, here and below
   *   hold(target, ms)       keeps it pressed for so long (what f.hold listens to)
   *   drag(target, points, ms)  presses and moves along points: [[x, y], …] in 0..1 of the target's box (f.drag)
   *   slide(input, value, ms)   moves an <input type="range"> there, with its input events
   *   scroll(node, to, { speed, across })   scrolls it softly to `to` px, a number or a function. speed: px a
   *                          second (420). across: sideways
   */
  function handFor(mine) {
    const wait = (ms) => new Promise((done) => { waits.push({ left: ms, done, scene: mine }); });
    const lift = () => { finger.className = 'cs-finger'; };
    const find = (target) => {
      const node = typeof target === 'function' ? target() : target;
      return node && node.isConnected && !node.disabled && node.getClientRects().length ? node : null;
    };
    const point = ({ x, y }) => { finger.style.transform = `translate(${x}px, ${y}px)`; };
    async function reach(target, at) {
      const node = find(target);
      if (!node) return null;
      point(place(node, at));
      finger.className = 'cs-finger is-on';
      await wait(300);
      return find(node);
    }
    const press = (type, node, at) => {
      const box = node.getBoundingClientRect();
      node.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: HAND_ID, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: box.left + box.width * at.x, clientY: box.top + box.height * at.y }));
    };
    const MIDDLE = { x: 0.5, y: 0.5 };
    return {
      wait,
      async tap(target) {
        const node = await reach(target, MIDDLE);
        if (!node) { lift(); return; }
        finger.classList.add('is-down');
        await wait(140);
        if (find(node)) node.click();
        await wait(160);
        lift();
      },
      async hold(target, ms) {
        const node = await reach(target, MIDDLE);
        if (!node) { lift(); return; }
        finger.classList.add('is-down');
        press('pointerdown', node, MIDDLE);
        await wait(ms);
        if (node.isConnected) press('pointerup', node, MIDDLE);
        lift();
      },
      async drag(target, points, ms) {
        const path = points.map(([x, y]) => ({ x, y }));
        const node = await reach(target, path[0]);
        if (!node) { lift(); return; }
        finger.classList.add('is-down');
        press('pointerdown', node, path[0]);
        for (let gone = 0; gone < ms;) {
          gone += await wait(0);
          if (!node.isConnected) break;
          const along = clamp(gone / ms, 0, 1) * (path.length - 1);
          const i = Math.min(path.length - 2, Math.floor(along));
          const at = { x: path[i].x + (path[i + 1].x - path[i].x) * (along - i), y: path[i].y + (path[i + 1].y - path[i].y) * (along - i) };
          point(place(node, at));
          press('pointermove', node, at);
        }
        if (node.isConnected) press('pointerup', node, path[path.length - 1]);
        lift();
      },
      async slide(input, value, ms) {
        const [min, max, from] = [Number(input.min || 0), Number(input.max || 100), Number(input.value)];
        const at = () => ({ x: (Number(input.value) - min) / (max - min || 1), y: 0.5 });
        if (!await reach(input, at())) { lift(); return; }
        finger.classList.add('is-down');
        for (let gone = 0; gone < ms;) {
          gone += await wait(0);
          input.value = String(from + (value - from) * easeInOutCubic(clamp(gone / ms, 0, 1)));
          point(place(input, at()));
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
        input.dispatchEvent(new Event('change', { bubbles: true }));
        lift();
      },
      async scroll(node, to, { speed = 420, across = false } = {}) {
        const key = across ? 'scrollLeft' : 'scrollTop';
        const goal = () => clamp(typeof to === 'function' ? to() : to, 0, across ? node.scrollWidth - node.clientWidth : node.scrollHeight - node.clientHeight);
        for (;;) {
          const from = node[key];
          const way = goal() - from;
          if (Math.abs(way) < 1) return;
          const ms = Math.max(350, (Math.abs(way) / speed) * 1000 + 250);
          let set = from;
          let gone = 0;
          let alone = true;
          while (gone < ms && alone) {
            gone += await wait(0);
            alone = Math.abs(node[key] - set) < 3 && performance.now() - scrolledAt > HAND_REST;
            if (alone) { node[key] = from + way * softly(clamp(gone / ms, 0, 1)); set = node[key]; }
          }
          if (alone) return;
          await wait(HAND_REST); // somebody has scrolled by hand: go on from there
        }
      },
    };
  }

  /* ---------------------------------------------------------------- what a scene gets */
  const reduced = prefersReducedMotion();
  /** A listener that is gone with the scene. */
  function on(target, type, fn, options) {
    const mine = scene;
    const call = (e) => { if (!mine || scene === mine) fn(e); };
    target.addEventListener(type, call, options);
  }
  const after = (ms, fn) => {
    const timer = { at: clock + ms, fn, scene };
    timers.push(timer);
    return () => { timers = timers.filter((x) => x !== timer); };
  };
  const frame = (fn) => {
    const x = { fn, from: clock, scene, off: false };
    frames.push(x);
    return () => { x.off = true; frames = frames.filter((y) => y !== x); };
  };
  const tween = (ms, fn, { easing = easeInOutCubic, delay = 0 } = {}) => new Promise((done) => {
    const run = () => {
      if (reduced || ms <= 0) { fn(1); done(); return; }
      const stop = frame((t) => {
        const p = clamp(t / ms, 0, 1);
        fn(easing(p));
        if (p === 1) { stop(); done(); }
      });
    };
    if (delay) after(delay, run); else run();
  });

  /**
   *   gift, preview, reduced     what the film shows; true in the maker's phone; prefers-reduced-motion
   *   size()                     { h, side } of the stage in stage px (its width is always 390)
   *   go(id, dir), next(), back(), again()   show a scene; the one after this one; the one before it; the first one
   *   after(ms, fn)              once, in so many ms. Returns a function that cancels it
   *   wait(ms)                   the same as a promise
   *   frame(fn)                  fn(t, dt) before every picture. t: ms since this call. Returns a function that stops it
   *   tween(ms, fn, { easing, delay })   fn(p) with p from 0 to 1; a promise for its end
   *   type(node, text, { cps, delay, caret })   writes the text into the node letter by letter, with the short breaks
   *                              a hand makes, and nothing on the page moves while it does. A promise for its end.
   *                              It is read out as a whole. cps: letters a second (24)
   *   hold(node, { ms, onStart, onProgress(p), onCancel, onDone })   press and hold, by finger, mouse or keyboard.
   *                              Let go too early, and it slowly runs back
   *   drag(node, { onStart(at), onMove(at), onEnd(at) })   at: { x, y, w, h } in stage px, inside the node
   *   burst(from, { n, make(i), spread, rise, fall, ms, spin })   small things that fly up from an element, or from a
   *                              point { x, y } on the stage, and fall: a tap that did something. make returns an
   *                              element or our own SVG as a string
   *   place(node, at)            where it is on the stage: { x, y } of its middle
   *   on(target, type, fn)       an event listener that is silent once the scene has been left
   *   sfx(name)                  a soft sound (core/audio.js), silent when the page is muted
   *   music()                    starts the music. A browser allows it only inside a tap
   */
  const f = {
    gift,
    preview,
    reduced,
    size: () => ({ h: size.h, side: size.side }),
    go,
    next: () => goBy(1, 'fwd'),
    back: () => goBy(-1, 'back'),
    again() {
      if (preview && typeof onEnded === 'function') onEnded(); // a film that begins again from a scene of its own has been seen too
      go(order[0], 'fade');
    },
    after,
    wait: (ms) => new Promise((done) => { after(ms, done); }),
    frame,
    tween,
    place,
    on,
    type(node, text, { cps = 24, delay = 0, caret = true } = {}) {
      const all = letters(String(text));
      const shown = h('span', { attrs: { 'aria-hidden': 'true' } });
      const rest = h('span', { class: 'cs-type__rest', text, attrs: { 'aria-hidden': 'true' } });
      const mark = caret ? h('i', { class: 'cs-caret' }) : null;
      node.classList.add('cs-type');
      node.replaceChildren(h('span', { class: 'sr-only', text }), shown, ...(mark ? [mark] : []), rest);
      return new Promise((done) => {
        const end = () => {
          shown.textContent = text;
          rest.remove();
          if (mark) after(900, () => mark.classList.add('is-gone'));
          done();
        };
        if (reduced || !all.length) { after(delay, end); return; }
        let i = 0;
        let due = delay;
        const stop = frame((t) => {
          const before = i;
          while (i < all.length && t >= due) {
            const letter = all[i];
            i += 1;
            const pause = /[.!?…।\n]/.test(letter) ? 260 : /[,;:]/.test(letter) ? 130 : 0;
            due += (1000 / cps) * (letter === ' ' ? 1.25 : 1) + pause;
          }
          if (i === before) return;
          shown.textContent = all.slice(0, i).join('');
          rest.textContent = all.slice(i).join('');
          if (i === all.length) { stop(); end(); }
        });
      });
    },
    hold(node, { ms = 1200, onStart = () => {}, onProgress = () => {}, onCancel = () => {}, onDone = () => {} } = {}) {
      let down = false;
      let done = false;
      let p = 0;
      const press = (e) => {
        if (done || down || (e.button || 0) > 0) return;
        down = true;
        if (e.cancelable) e.preventDefault();
        if (e.pointerId != null) try { node.setPointerCapture(e.pointerId); } catch { /* the preview's hand has no real pointer */ }
        onStart();
      };
      const release = () => {
        if (!down || done) return;
        down = false;
        onCancel();
      };
      const isKey = (e) => e.key === ' ' || e.key === 'Enter';
      node.classList.add('cs-hold');
      on(node, 'pointerdown', press);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) on(node, type, release);
      on(node, 'keydown', (e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) press(e); } });
      on(node, 'keyup', (e) => { if (isKey(e)) { e.preventDefault(); release(); } });
      // A screen reader, a switch or a voice can only activate it: that counts as held to the end.
      on(node, 'click', (e) => { if (e.detail === 0) { press(e); after(ms * 1.2, release); } });
      on(node, 'contextmenu', (e) => e.preventDefault());
      const stop = frame((t, dt) => {
        const to = clamp(p + (down ? dt / ms : -dt / (ms * 0.7)), 0, 1);
        if (to !== p) { p = to; onProgress(p); }
        if (p < 1) return;
        done = true;
        stop();
        onDone();
      });
      return { done: () => done };
    },
    drag(node, { onStart = () => {}, onMove = () => {}, onEnd = () => {} } = {}) {
      let id = null;
      const at = (e) => {
        const box = node.getBoundingClientRect();
        return { x: (e.clientX - box.left) / size.scale, y: (e.clientY - box.top) / size.scale, w: box.width / size.scale, h: box.height / size.scale };
      };
      node.classList.add('cs-drag');
      on(node, 'pointerdown', (e) => {
        if ((id != null && id !== HAND_ID) || (e.button || 0) > 0) return; // a real finger takes it from the preview's hand
        id = e.pointerId;
        if (e.cancelable) e.preventDefault();
        try { node.setPointerCapture(id); } catch { /* as above */ }
        onStart(at(e));
      });
      on(node, 'pointermove', (e) => { if (e.pointerId === id) onMove(at(e)); });
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null;
        onEnd(at(e));
      };
      for (const type of ['pointerup', 'pointercancel']) on(node, type, end);
    },
    burst(from, { n = 12, make, spread = 120, rise = 150, fall = 220, ms = 1100, spin = 240 } = {}) {
      if (!make) return;
      const { x, y } = from instanceof Element ? place(from) : from;
      const count = reduced ? Math.min(3, n) : n;
      for (let i = 0; i < count; i += 1) {
        const made = make(i);
        const piece = h('i', { class: 'cs-piece' });
        if (typeof made === 'string') piece.innerHTML = made; // our own drawings
        else piece.append(made);
        effects.append(piece);
        const side = ((i + 0.5) / count) * 2 - 1 + (Math.random() - 0.5) * 0.5;
        const [dx, up, turn, size0] = [side * spread * (0.6 + Math.random() * 0.6), rise * (0.55 + Math.random() * 0.6), (Math.random() - 0.5) * 2 * spin, 0.75 + Math.random() * 0.45];
        const steps = Array.from({ length: 13 }, (_, k) => k / 12);
        const flight = piece.animate(steps.map((p) => ({
          // thrown up and pulled down again: at the end it is `fall` px under where it began
          transform: `translate(${x + dx * easeOutCubic(p)}px, ${y - up * 4 * p * (1 - p) * 0.9 + fall * p * p}px) rotate(${turn * p}deg) scale(${size0 * Math.min(1, 0.3 + p * 6)})`,
          opacity: p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3,
        })), { duration: ms * (0.85 + Math.random() * 0.35), easing: 'linear', fill: 'both' });
        flight.onfinish = () => piece.remove();
      }
    },
    sfx: (sound) => audio.sfx(sound),
    music: () => { audio.unlock(); if (!audio.currentMusic()) audio.playMusic('theme'); },
  };

  /* ---------------------------------------------------------------- the pause button */
  const pauseBtn = preview ? h('button', { class: 'cs-pause', type: 'button', on: { click: () => (playing ? api.pause() : api.play()) } }) : null;
  function paintPause() {
    if (!pauseBtn) return;
    pauseBtn.innerHTML = playing ? PAUSE : PLAY; // our own icons
    pauseBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }
  if (pauseBtn) {
    stage.append(pauseBtn);
    paintPause();
    // Paused, and a tap by hand, or the key that is one: the film goes on for that hand.
    const byThatHand = (e) => {
      if (playing || byHand || !e.isTrusted || pauseBtn.contains(e.target)) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      byHand = true;
      thaw();
    };
    for (const type of ['pointerdown', 'keydown']) stage.addEventListener(type, byThatHand, { capture: true });
  }
  for (const type of ['wheel', 'touchmove']) el.addEventListener(type, () => { scrolledAt = performance.now(); }, { passive: true, capture: true });

  const api = {
    el,
    scenes: order,
    scene: () => (scene ? scene.id : ''),
    playing: () => playing,
    play() {
      if (!preview || playing || dead) return;
      playing = true;
      byHand = false;
      thaw();
      paintPause();
    },
    pause() {
      if (!playing || dead) return;
      playing = false;
      byHand = false;
      freeze();
      paintPause();
    },
    go: (id) => go(id, 'fade'),
    destroy() {
      if (dead) return;
      leave();
      dead = true;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      el.remove();
    },
  };

  const chrome = makeChrome ? makeChrome(f) : null;
  if (chrome) floor.after(chrome.el);
  host.appendChild(el);
  fit();
  go(order.includes(start) ? start : order[0], 'fade');
  return api;
}

/** A scroll's pace: soft at both ends, even in between. */
function softly(p) {
  const k = 0.18;
  const v = 1 / (1 - k);
  if (p < k) return (v / (2 * k)) * p * p;
  if (p > 1 - k) return 1 - (v / (2 * k)) * (1 - p) * (1 - p);
  return v * (p - k / 2);
}
