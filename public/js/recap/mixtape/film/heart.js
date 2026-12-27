/**
 * "The moments we shared.": sparks burst out under the title, fly together and become the 27 photos of a
 * heart. Three of them glow: the memories. Each opens up close with its caption and goes back again.
 *
 *   createHeart(f, { onDone })   f as in ./index.js; onDone is called once, when all three were seen
 *   returns { el, start(), skip(), destroy() }
 *
 * In the preview the memories open and close by themselves (tapping works too). The recipient taps them, in
 * any order; a tap anywhere, Escape or scrolling on puts the open one away. The heart stays on the page
 * afterwards, and its memories can be opened again.
 */
import { h, fromHTML, clamp, lerp, easeInOutCubic } from '../../../core/dom.js';
import { photoImg } from '../../film/photo.js';
import { HEART_PRINTS } from '../../film/samples.js';

/* The timeline, in ms from start(). */
const BURST = { at: 420, takes: 950 };
const FLIGHT = { at: 1570, each: 3.3, takes: 1300 }; // the sparks leave one after the other
const SPARKS_FADE = { at: 3200, takes: 500 };
const TILES_POP = { at: 3310, each: 18 };
const HINT_AT = 4500;
/** The preview's own hand: opens the first memory at `at`, leaves each one open, rests between two. */
const SHOW = { at: 5250, open: 1920, rest: 630 };
const LAST_LOOK = 1400; // from the end of the last memory to onDone()
const NO_SPARKS = 2400; // with reduced motion there is nothing to wait for: everything comes this much sooner

/** A tap this soon after a memory opened or closed is the second half of a double tap. */
const DOUBLE_TAP = 400;
/** Scrolling on by this many pixels puts the open memory away. */
const SCROLLED_ON = 60;

/* The heart: the columns that have a tile, row by row. Places are in stage pixels from the middle of the
   stage; heart.css has the same sizes. */
const ROWS = [[1, 2, 4, 5], [0, 1, 2, 3, 4, 5, 6], [0, 1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [2, 3, 4], [3]];
const CELLS = ROWS.flatMap((columns, row) => columns.map((column) => ({ column, row })));
const MEMORY_CELLS = [5, 9, 24];
const PITCH = 48;
const HEART = { scale: 0.9, y: 62 };
const placeOf = ({ column, row }) => ({ x: (column - 3) * PITCH * HEART.scale, y: HEART.y + (row - 2.5) * PITCH * HEART.scale });

/* A photo up close fills this frame as long as no more than a seventh of it is cut off. A longer one, lying or
   standing, keeps (nearly) its own shape instead. */
const FRAME = { w: 310, h: 272 };
const KEEP = 0.855;
const NOTE_SIZES = [22, 20, 18, 16, 14, 12];
const NOTE_MAX = 110; // four lines of the largest

const ARROW = '<svg viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 1.5v10.6M1.9 8.2L6 12.3l4.1-4.1"/></svg>';

/* ---------------------------------------------------------------- the sparks */
const COLOURS = ['rgb(255, 95, 180)', 'rgb(201, 167, 255)', 'rgb(110, 195, 255)', 'rgb(255, 209, 234)', '#fff'];
const SPARK = 5;
const GLOW = 32; // a spark with its glow around it
const BURST_Y = -14; // they start this far above the middle of the stage
const SPREAD = 900; // nothing flies further out than half of this

/** Between 0 and 1, the same for the same numbers: the burst is composed and looks right every time. */
function chance(i, what) {
  const x = Math.sin(i * 127.1 + what * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const SPARKS = Array.from({ length: 150 }, (_, i) => {
  const angle = i * 2.4; // about the golden angle: even all around
  const far = lerp(40, 230, chance(i, 7));
  const home = placeOf(CELLS[i % CELLS.length]);
  return {
    x: Math.cos(angle) * far,
    y: Math.sin(angle) * far,
    depth: 1 - 1 / lerp(0.7, 2.1, chance(i, 8)), // what flies towards us gets up to 2.1 times as big and as far out
    leaves: FLIGHT.at + i * FLIGHT.each,
    homeX: home.x + lerp(-6, 6, chance(i, 9)),
    homeY: home.y - BURST_Y + lerp(-6, 6, chance(i, 10)),
  };
});

const share = (t, { at, takes }) => clamp((t - at) / takes, 0, 1);
/** Slowly off, fast in the middle, softly there: close to cubic-bezier(.5, 0, .2, 1). */
const fly = (x) => easeInOutCubic(x ** 0.73);

/** One glowing square, painted once per colour: a shadow for every spark in every picture is too slow. */
function glowing(colour, k) {
  const canvas = h('canvas', { width: GLOW * k, height: GLOW * k });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 8 * k;
  ctx.fillRect(((GLOW - SPARK) / 2) * k, ((GLOW - SPARK) / 2) * k, SPARK * k, SPARK * k);
  return canvas;
}

/** Plays the sparks on a canvas in `host` and takes it away again. Returns a function that does so at once. */
function sparkle(f, host) {
  const { W, H } = f.size();
  const width = Math.min(W, SPREAD);
  const k = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = h('canvas', { class: 'mx-heart-sparks', width: Math.round(width * k), height: Math.round(H * k), style: { width: `${width}px`, height: `${H}px` }, attrs: { 'aria-hidden': 'true' } });
  const ctx = canvas.getContext('2d');
  const squares = COLOURS.map((colour) => glowing(colour, k * 2));
  host.append(canvas);
  let t = 0;
  const stop = f.frame((now, dt) => {
    t += dt;
    if (t > SPARKS_FADE.at + SPARKS_FADE.takes) { end(); return; }
    if (t < BURST.at) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2 + BURST_Y * k);
    ctx.globalAlpha = (1 - share(t, SPARKS_FADE)) ** 2;
    const out = 1 - (1 - share(t, BURST)) ** 2.2;
    SPARKS.forEach((spark, i) => {
      const back = fly(share(t, { at: spark.leaves, takes: FLIGHT.takes }));
      const near = 1 / (1 - spark.depth * out * (1 - back));
      const size = GLOW * near * out;
      const x = lerp(spark.x * out, spark.homeX, back) * near;
      const y = lerp(spark.y * out, spark.homeY, back) * near;
      ctx.drawImage(squares[i % squares.length], x - size / 2, y - size / 2, size, size);
    });
  });
  function end() {
    stop();
    canvas.remove();
  }
  return end;
}

/* ---------------------------------------------------------------- a photo up close */
function sizeUpClose({ w, h: tall }) {
  const own = w > 0 && tall > 0 ? w / tall : FRAME.w / FRAME.h;
  const ratio = clamp(FRAME.w / FRAME.h, own * KEEP, own / KEEP);
  const width = Math.min(FRAME.w, FRAME.h * ratio);
  return { w: width, h: width / ratio };
}

export function createHeart(f, { onDone }) {
  const { moments, pictures } = f.gift;
  // Around the memories are the photos of Side A. The memories' own join in only when those are too few.
  const isMemory = (picture) => moments.some(({ photo }) => photo === picture);
  const others = pictures.filter((picture) => !isMemory(picture));
  const around = others.length > 2 ? others : [...others, ...pictures.filter(isMemory)];

  const tiles = CELLS.map(({ column, row }, i) => {
    const place = { left: `${column * PITCH}px`, top: `${row * PITCH}px` };
    const m = MEMORY_CELLS.indexOf(i);
    const { url } = m < 0 ? around[i % around.length] : moments[m].photo;
    const img = photoImg(url, { attrs: { decoding: 'async' }, instead: HEART_PRINTS[i % HEART_PRINTS.length].url });
    return m < 0
      ? h('span', { class: 'mx-heart-tile', style: place }, img)
      : h('button', { class: 'mx-heart-tile is-memory', type: 'button', style: place, attrs: { 'aria-label': `Open memory ${m + 1}` }, on: { click: () => { if (!isDoubleTap()) show(m, true); } } }, img);
  });
  const memories = MEMORY_CELLS.map((i) => tiles[i]);
  const hint = f.preview ? null : h('p', { class: 'mx-sub mx-heart-hint', text: 'Tap the glowing photos' });
  const scene = h('section', { class: 'mx-heart-scene', attrs: { 'aria-label': 'The moments we shared.' } },
    h('h2', { class: 'mx-h mx-heart-title' }, h('span', { text: 'The moments' }), h('br'), 'we shared.'),
    h('div', { class: 'mx-heart-tiles' }, tiles),
    hint);

  const card = h('div', { class: 'mx-heart-card' });
  const back = h('button', { class: 'mx-heart-back', type: 'button', attrs: { 'aria-label': 'Close the photo' }, on: { click: () => { if (!isDoubleTap()) hide(); } } });
  const pop = h('div', { class: 'mx-heart-pop', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Memory' }, on: { keydown: onKey } }, back, card);

  const el = h('div', { class: 'mx-heart' }, h('i', { class: 'mx-heart-dark' }), scene, pop);

  const seen = moments.map(() => false);
  let open = -1; // the memory that is up close
  let done = false;
  let changed = -DOUBLE_TAP; // when a memory was last opened or closed
  let stopSparks = () => {};
  let stopHand = () => {};
  let stopWatching = () => {};

  const isDoubleTap = () => performance.now() - changed < DOUBLE_TAP;
  const next = () => seen.indexOf(false);
  /** The memory to open next stands out. */
  const mark = () => memories.forEach((tile, m) => tile.classList.toggle('is-next', open < 0 && m === next()));

  /** The preview's own hand: after `ms` it puts the open memory away, or opens the next one. */
  function goOn(ms) {
    stopHand();
    if (f.preview && !done) stopHand = f.after(ms, () => (open < 0 ? show(next()) : hide()));
  }

  function fill({ photo, caption }, m) {
    const size = sizeUpClose(photo);
    const { src } = memories[m].querySelector('img'); // the photo, or the print if it never arrived
    const note = caption ? h('p', { class: 'mx-heart-note', text: caption, style: { minWidth: `${size.w}px` } }) : null;
    card.replaceChildren(
      h('span', { class: 'mx-heart-photo', style: { width: `${size.w}px`, height: `${size.h}px` } },
        photoImg(src, { attrs: { decoding: 'sync' }, instead: HEART_PRINTS[m].url })),
      ...(note ? [note] : []));
    for (const px of note ? NOTE_SIZES : []) {
      note.style.fontSize = `${px}px`;
      if (note.offsetHeight <= NOTE_MAX) break;
    }
    // it grows out of its tile and goes back into it
    const { x, y } = placeOf(CELLS[MEMORY_CELLS[m]]);
    card.style.transformOrigin = `calc(50% + ${x}px) calc(50% + ${y}px)`;
  }

  function show(m, byHand = false) {
    if (open >= 0) return;
    open = m;
    changed = performance.now();
    fill(moments[m], m);
    el.classList.add('is-open');
    mark();
    watchScrolling();
    if (hint && !done) hint.classList.remove('is-on');
    if (byHand) { // the preview's own hand leaves the focus and the speakers alone
      back.focus({ preventScroll: true });
      f.sfx('pop');
    }
    scene.inert = true;
    goOn(SHOW.open);
  }

  function hide() {
    if (open < 0) return;
    const m = open;
    const hadFocus = pop.contains(document.activeElement);
    open = -1;
    changed = performance.now();
    seen[m] = true;
    stopWatching();
    scene.inert = false;
    el.classList.remove('is-open');
    memories[m].classList.add('is-seen');
    if (hadFocus) memories[m].focus({ preventScroll: true });
    if (next() < 0 && !done) {
      finish();
      f.after(LAST_LOOK, onDone);
    }
    mark();
    goOn(SHOW.rest);
  }

  /** Later the page can be scrolled: it comes back up to an open memory, and scrolling on puts that away. */
  function watchScrolling() {
    const page = el.closest('.mx-scroll');
    if (page.scrollTop > 0) page.scrollTo({ top: 0, behavior: f.reduced ? 'auto' : 'smooth' });
    let highest = page.scrollTop;
    const moved = () => {
      highest = Math.min(highest, page.scrollTop);
      if (page.scrollTop > highest + SCROLLED_ON) hide();
    };
    page.addEventListener('scroll', moved, { passive: true });
    stopWatching = () => page.removeEventListener('scroll', moved);
  }

  function onKey(e) {
    if (e.key === 'Escape') hide();
    else if (e.key === 'Tab') e.preventDefault(); // while a photo is open there is nothing else to go to
  }

  /** All three were seen: the heart beats. */
  function finish() {
    done = true;
    el.classList.add('is-done');
    if (!hint) return;
    hint.replaceChildren('Scroll down ', fromHTML(ARROW));
    hint.classList.add('is-on');
  }

  return {
    el,
    start() {
      const sooner = f.reduced ? NO_SPARKS : 0;
      el.classList.add('is-on');
      if (!f.reduced) stopSparks = sparkle(f, el);
      tiles.forEach((tile, i) => f.after(TILES_POP.at - sooner + i * TILES_POP.each, () => tile.classList.add('is-in')));
      mark();
      if (hint) f.after(HINT_AT - sooner, () => { if (open < 0 && !seen.includes(true)) hint.classList.add('is-on'); });
      goOn(SHOW.at - sooner);
    },
    skip() {
      stopSparks();
      stopHand();
      el.classList.add('is-on');
      for (const tile of tiles) tile.classList.add('is-in');
      for (const tile of memories) tile.classList.add('is-seen');
      seen.fill(true);
      finish();
      mark();
    },
    destroy: () => stopWatching(),
  };
}
