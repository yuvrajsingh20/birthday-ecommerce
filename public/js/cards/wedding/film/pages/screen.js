/**
 * The sheet a film is shown on: a canvas that always fits its window, whatever the window does.
 *
 *   createScreen({ el, as, still, onMovie, onSize, onFail })
 *     el                the film's element. It gets --wd-x, -y, -w, -h (where the picture is, in px), --wd-k (px per unit)
 *                       and --wd-high (how many units high it is): film.css lays everything else out with them
 *     onMovie(old, timeline)   the new movie is on (timeline: movie.js). onSize({ high, k }): another window.
 *                       onFail(): there is no picture at all
 *   returns {
 *     sheet             the element
 *     movie()           the movie that is on (movie.js), or null as long as there is none
 *     make(gift, first) makes one for this gift. The old picture stays until it is ready, then it fades over. first: a
 *                       promise for what has to be on the screen before, because a phone is busy with the drawings
 *     draw(moment, now) paints it, if anything has changed since the last time. now: the frame's own time
 *     card()            as long as there is no movie: a guest's envelope opens all the same, and this is written on the
 *                       card in it (card.js)
 *     fade()            what is to be seen now goes slowly, over whatever is painted next
 *     settle()          ends that at once
 *     colour(colour)    the paper that waits for the first picture has its ornament in this colour
 *     destroy()
 *   }
 * A link is 390 units wide and 693 to 900 high, so that it fills a phone; the video and the poster keep their shape.
 */
import { h, clamp, debounce, fromHTML } from '../../../../core/dom.js';
import { markup } from '../art.js';
import { loadStyle } from '../styles.js';
import { createCard } from './card.js';
import { ornaments } from './ornaments.js';

/** The film and its drawings are most of what there is to load. The closed envelope is there before them. */
const film = async (gift) => (await Promise.all([import('../movie.js'), loadStyle(gift.style)]))[0];
/** The video's and the poster's shape, and the lowest a link can be (movie.js VIDEO_HIGH). */
const VIDEO_HIGH = (390 * 16) / 9;
const HIGHEST = 900;
/** More pixels than this can't be told apart, but cost time. */
const SHARPEST = 2.5;
const FADE_MS = 420;
/** So long (ms) it takes until what is on the page can also be seen. */
const PAINT_MS = 60;
/** Slower than this (ms a frame) for a second: fewer pixels. After so long without one, nobody was looking. */
const [SLOW, AWAY] = [20, 1200];
/** For so long (ms) the drawings of a film that was closed are kept: in the maker the video, the poster and the link take turns. */
const KEEP_MS = 4000;
let kept = null;

export function createScreen({ el, as, still, onMovie, onSize = () => {}, onFail }) {
  const canvas = h('canvas', { class: 'wd-canvas', attrs: { 'aria-hidden': 'true' } });
  const ghost = h('canvas', { class: 'wd-canvas wd-ghost', attrs: { 'aria-hidden': 'true' } });
  const card = as === 'link' ? createCard() : null;
  const wait = card ? card.el : h('div', { class: 'wd-wait', attrs: { 'aria-hidden': 'true' } });
  const sheet = h('div', { class: 'wd-sheet' }, canvas, wait, ghost);
  const ctx = canvas.getContext('2d', { alpha: false });

  const size = { k: 0, high: VIDEO_HIGH, density: 1 };
  let gift = null;
  let movie = null;
  let making = 0;
  let dead = false;
  let failed = false;
  let drawn = null; // what the canvas shows: { movie, moment, photo }
  let going = null; // the ghost's animation

  /* ---------------------------------------------------------------- size */
  function fit() {
    const [w, high] = [el.clientWidth, el.clientHeight];
    if (!w || !high) return false;
    const dpr = window.devicePixelRatio || 1;
    const k = Math.min(w / 390, high / VIDEO_HIGH);
    const tall = as === 'link' ? clamp(high / k, VIDEO_HIGH, HIGHEST) : VIDEO_HIGH;
    const whole = (px) => Math.round(px * dpr) / dpr; // on whole pixels, or everything gets a little soft
    const same = size.k === k && Math.abs(size.high - tall) < 0.5;
    Object.assign(size, { k, high: tall, density: Math.min(SHARPEST, k * dpr) });
    const place = { x: (w - 390 * k) / 2, y: (high - tall * k) / 2, w: 390 * k, h: tall * k };
    for (const [name, px] of Object.entries(place)) el.style.setProperty(`--wd-${name}`, `${whole(px)}px`);
    el.style.setProperty('--wd-k', k);
    el.style.setProperty('--wd-high', tall);
    onSize({ high: tall, k });
    return !same;
  }
  const remake = debounce(() => { if (gift) make(gift); }, 160);
  const sizes = new ResizeObserver(() => { if (fit()) remake(); }); // until then the old picture is scaled (film.css)
  sizes.observe(el);

  /* ---------------------------------------------------------------- the movie */
  async function make(other, first = null) {
    gift = other;
    if (dead || (!size.k && !fit())) return; // not on the page yet: the observer comes back
    remake.cancel();
    const mine = (making += 1);
    const { high, density } = size;
    let next = null;
    let timeline = null;
    try {
      if (!ctx) throw new Error('This browser has no canvas.');
      const [movies] = await Promise.all([film(gift), first && first.then(() => new Promise((done) => { setTimeout(done, PAINT_MS); }))]);
      timeline = movies.timeline;
      next = await movies.createMovie({ gift, high, density, as, still, from: movie || kept, stale: () => dead || mine !== making, onWay: card ? card.done : undefined });
    } catch (err) {
      console.error('The invitation could not be drawn.', err);
      if (!dead && !movie && mine === making) onFail();
      return;
    }
    if (!next) return;
    const old = movie;
    if (old) fade();
    movie = next;
    pace.warm = false;
    pace.reset();
    onMovie(old, timeline);
    if (old) old.free(); // what is to be seen of it is on the ghost
  }

  /* ---------------------------------------------------------------- the picture */
  /** A phone that is too slow for all the pixels gets fewer, unless that doesn't make it any faster. */
  const pace = {
    share: 1, // of the pixels
    tried: 0, // how slow it was before the last step down
    settled: false, // it isn't the pixels: leave it
    times: [], ms: 0, last: 0, warm: false,
    reset() { [this.times, this.ms, this.last] = [[], 0, 0]; },
    count(now) {
      const ms = now - (this.last || now);
      this.last = now;
      if (this.settled || ms <= 0 || ms > AWAY) return;
      this.times.push(ms);
      this.ms += ms;
      if (this.ms < 1000 || this.times.length < 4) return;
      const usual = this.times.sort((a, b) => a - b)[this.times.length >> 1]; // one that hangs says nothing about the others
      [this.times, this.ms] = [[], 0];
      if (!this.warm) { this.warm = true; return; } // the first second is never a fair one
      if (this.tried && usual > this.tried * 0.9) {
        this.share /= 0.75;
        this.settled = true;
      } else if (usual > SLOW && this.share > 0.5) {
        this.tried = usual;
        this.share *= 0.75;
      } else this.tried = 0;
    },
  };

  function paint(moment) {
    const density = Math.max(Math.min(1, movie.density), movie.density * pace.share);
    const [w, high] = [Math.round(390 * density), Math.round(movie.high * density)];
    if (canvas.width !== w || canvas.height !== high) Object.assign(canvas, { width: w, height: high });
    ctx.setTransform(w / 390, 0, 0, high / movie.high, 0, 0);
    ctx.globalAlpha = 1;
    try {
      if (as === 'poster') movie.poster(ctx); else movie.draw(ctx, moment);
    } catch (err) {
      if (!failed) console.error('A moment of the invitation could not be drawn.', err);
      failed = true;
      canvas.width = w; // forgets whatever the drawing had half done
      ctx.setTransform(w / 390, 0, 0, high / movie.high, 0, 0);
      movie.plain(ctx, moment);
    }
  }

  function draw(moment, now) {
    if (!movie) return;
    const photo = movie.photo();
    const stays = still || as === 'poster';
    if (drawn && drawn.movie === movie && drawn.photo === photo && drawn.moment.id === moment.id && (stays || (drawn.moment.t === moment.t && drawn.moment.now === moment.now))) { pace.reset(); return; }
    pace.count(now);
    if (drawn && drawn.movie === movie && drawn.photo !== photo && moment.id === 'meet') fade(); // it has only come now
    paint(moment);
    if (!drawn) sheet.classList.add('is-drawn');
    drawn = { movie, moment, photo };
  }

  function fade() {
    if (!drawn || !ghost.animate) return;
    const over = ghost.getContext('2d');
    // In the middle of another one: exactly the mixture that is to be seen now.
    const left = going ? Number(getComputedStyle(ghost).opacity) : 0;
    if (!going || ghost.width !== canvas.width || ghost.height !== canvas.height) Object.assign(ghost, { width: canvas.width, height: canvas.height });
    over.globalAlpha = 1 - left;
    over.drawImage(canvas, 0, 0);
    settle();
    const mine = ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease' });
    going = mine;
    mine.onfinish = () => { if (going === mine) settle(); };
  }
  function settle() {
    if (going) going.cancel(); // without it the ghost can't be seen (film.css)
    going = null;
  }

  return {
    sheet,
    movie: () => movie,
    make,
    draw,
    fade,
    settle,
    colour(colour) { if (!card) wait.replaceChildren(fromHTML(markup(ornaments(colour)['text-rule']))); },
    card(colour) { card.show({ gift, colour, high: size.high, density: size.density }).catch(() => {}); }, // without it: only the paper
    destroy() {
      dead = true;
      sizes.disconnect();
      remake.cancel();
      settle();
      for (const one of [canvas, ghost]) one.width = 0; // Safari would keep them for a while
      if (!movie) return;
      const mine = movie;
      kept = mine;
      setTimeout(() => { if (kept === mine) kept = null; mine.free(); }, KEEP_MS);
    },
  };
}
