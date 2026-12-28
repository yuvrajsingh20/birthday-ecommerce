/**
 * The invitation on a screen: what a guest opens, and what the maker shows in its phone.
 *
 *   createFilm({ host, gift, mode, as })
 *     host   the element to fill
 *     gift   film/gift.js toGift()
 *     mode   'gift' (a guest taps through it) or 'preview' (plays by itself, and again from the beginning)
 *     as     'link', 'video' or 'poster': in the maker's phone, the three things a buyer gets
 *   returns { el, play(), pause(), playing(), restart(), change(gift), destroy() }
 *     change   the same film with other colours, another style or other text, without starting over. A promise: it is on
 *   el.dataset.scene is what is on: 'cover' (pages/cover.js), 'opening', then the pages; or 'poster'
 *
 * TIME. `clock` is the film's own time. It stands still while the preview is paused, and with it every animation of
 * the envelope and the buttons. In a tab that nobody sees there are no frames, so nothing is drawn there.
 * A preview that is paused goes on for whoever taps into it; only its own finger rests (byHand).
 */
import { h, prefersReducedMotion } from '../../../core/dom.js';
import * as audio from '../../../core/audio.js';
import { COLOURS } from './colours.js';
import { createCover } from './pages/cover.js';
import { cloth, CLOTH } from './pages/envelope.js';
import { createKeys } from './pages/keys.js';
import { plainPage } from './pages/plain.js';
import { createScreen } from './pages/screen.js';

/** The preview: how long the envelope stays closed, and how long the opening's end stays. */
const [CLOSED_MS, KNOCK_MS] = [1900, 1300];
/**
 * A guest's phone may still be busy with the drawings when the flap lifts (so long after the tap). Then the card comes out
 * with the names and the day on it (pages/card.js), and stays at least so long once it is out.
 */
const [FLAP_MS, CARD_MS] = [420, 900];
/** For so long the preview's finger is on a button. */
const PRESS_MS = 170;
/** Right after a change a tap doesn't count (ms): it was meant for what was there before. While the first page opens, none does. */
const TAP_REST = 380;
/** So far (px) a finger has to go for a swipe. */
const SWIPE = 42;
const SOUNDS = { skip: 'swoosh', knock: 'thud', back: 'paper', next: 'paper', again: 'whoosh' };

export function createFilm({ host, gift: first, mode = 'gift', as = 'link' }) {
  const preview = mode === 'preview';
  const link = as === 'link';
  const still = prefersReducedMotion();
  let gift = first;
  let playing = preview;
  let byHand = false;
  let frozen = []; // the animations a pause has stopped
  let dead = false;

  let clock = 0;
  let opened = 0; // when the first page came up
  let stood = 0; // and for how long the opening had been over by then
  let shot = { id: '', from: 0, before: '', had: 0 };
  let row = null; // the video's timeline
  let cover = null;
  let late = false; // the card is out, or on its way: until the film begins nothing is painted over it
  let readUntil = 0;
  let leaving = null; // the cover that comes while the last page still goes: nothing else is painted until that is over
  let kind = null; // which buttons are there; null: ask again
  let restAt = 0;

  const read = h('div', { class: 'sr-only', attrs: preview ? {} : { 'aria-live': 'polite' } });
  const el = h('div', { class: ['wd', `wd--${mode}`, `is-${as}`], attrs: { tabindex: '-1', role: 'group' } }, read);
  const screen = createScreen({ el, as, still, onMovie, onSize: () => { if (cover) cover.fit(size()); }, onFail });
  const keys = link ? createKeys({ onTap }) : null;
  const movie = screen.movie;
  const size = () => ({ high: Number(el.style.getPropertyValue('--wd-high')), k: Number(el.style.getPropertyValue('--wd-k')) });
  const shots = () => (movie() ? movie().shots : []);
  const at = () => shots().findIndex(({ id }) => id === shot.id);
  const time = () => clock - shot.from;

  /** Whose it is, and in which colour. */
  function dress() {
    const colour = COLOURS[gift.colour] || COLOURS.maroon;
    el.setAttribute('aria-label', `Invitation from ${gift.names.join(' & ')}`);
    const set = (name, value) => el.style.setProperty(`--wd-${name}`, value);
    for (const [name, value] of Object.entries({ main: colour.main, deep: colour.deep, bright: colour.bright, gold: colour.gold, 'gold-deep': colour.goldDeep, 'gold-pale': colour.goldPale, paper: colour.paper, 'paper-edge': colour.paperEdge, ink: colour.ink })) set(name, value);
    set('cloth', cloth(colour));
    set('tile', `${CLOTH}px`);
    host.style.setProperty('--card-mute-ink', colour.ink); // the shop's sound button lies beside the film
    screen.colour(colour);
  }

  /* ---------------------------------------------------------------- from shot to shot */
  /** from: how far (ms) into the shot it begins. */
  function go(id, { from = 0, fade = still } = {}) {
    if (fade) screen.fade();
    const [old, page] = [shot, id !== 'opening'];
    const came = page && at() > 0; // from page to page
    if (page && !came) [opened, stood] = [clock, old.id === 'opening' ? Math.max(0, clock - old.from - shots()[0].ms) : 0];
    shot = { id, from: clock - from, before: came ? old.id : '', had: came ? movie().textTime({ t: clock - old.from, before: old.before }) : 0 };
    restAt = performance.now() + (page && !came && !still ? movie().pageDelay : TAP_REST);
    arrive();
  }

  function arrive() {
    el.dataset.scene = shot.id;
    if (!movie()) return;
    read.textContent = shot.id === 'cover' ? '' : movie().read(shot.id).map((line) => (/[.!?…।]$/.test(line) ? line : `${line}.`)).join(' ');
    kind = null;
    offer();
  }

  /** The buttons that belong to this moment. */
  function offer() {
    if (!keys) return;
    const i = at();
    const now = shot.id === 'cover' ? '' : shot.id === 'opening' ? (still || time() >= shots()[0].ms ? 'knock' : 'opening') : shots()[i + 1] ? 'page' : 'last';
    if (now === kind) return;
    kind = now;
    const page = i > 0;
    const spots = page ? movie().spots(shot.id, shot.before).map((spot) => ({ ...spot, at: still ? 0 : spot.at })) : [];
    const wait = still ? 0 : kind === 'opening' ? 900 : page && !shot.before ? movie().pageDelay + 300 : 0;
    keys.show({ kind, wait, spots, knock: movie().knock, back: page ? shots()[i - 1].title : '', next: page && shots()[i + 1] ? shots()[i + 1].title : '' });
  }

  /** Where a button, a swipe or a key leads. */
  function step(name) {
    const i = at();
    if (i < 0) return;
    if (name === 'skip') go('opening', { from: shots()[0].ms, fade: true });
    else if (name === 'back' && i === 1) go('opening', { from: shots()[0].ms, fade: true });
    else if (name === 'back' && i > 1) go(shots()[i - 1].id);
    else if (name !== 'back' && shots()[i + 1]) go(shots()[i + 1].id);
    else if (name !== 'back') go('opening', { fade: true });
  }

  function onTap(name) {
    if (performance.now() < restAt) return;
    audio.sfx(SOUNDS[name === 'next' && kind === 'last' ? 'again' : name]);
    step(name);
  }

  /* ---------------------------------------------------------------- the closed invitation */
  function close(fade) {
    const old = cover;
    cover = createCover({ gift, colour: COLOURS[gift.colour] || COLOURS.maroon, still, onTap: () => { audio.unlock(); audio.playMusic('theme'); open(true); } });
    const mine = cover;
    el.prepend(cover.back);
    screen.sheet.after(cover.front);
    if (size().k) cover.fit(size());
    if (old) old.remove(320); // the same in another colour
    else for (const layer of [cover.back, cover.front]) layer.classList.add('is-fresh');
    if (!old && fade) {
      // The last page goes, and the envelope lies there again.
      cover.back.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease' });
      cover.front.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease' });
      leaving = mine;
      screen.sheet.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease' }).finished.catch(() => {}).then(() => {
        if (leaving === mine) leaving = null;
        if (cover === mine && !opening) el.classList.add('is-closed');
      });
      return;
    }
    el.classList.add('is-closed');
  }

  let opening = false;
  async function open(tapped) {
    if (opening || !cover) return;
    opening = true;
    const mine = cover;
    el.classList.remove('is-closed');
    const names = () => {
      if (dead || late || cover !== mine || movie()) return;
      screen.card(COLOURS[gift.colour] || COLOURS.maroon);
      cardOut(true);
    };
    setTimeout(names, still ? 0 : FLAP_MS);
    await mine.open(screen.sheet, tapped ? audio.sfx : undefined);
    if (cover !== mine) return;
    names(); // a phone can be so busy that its timer is later than the card
    if (mine.front.contains(document.activeElement)) el.focus({ preventScroll: true });
    mine.remove();
    cover = null;
    opening = false;
    readUntil = performance.now() + CARD_MS;
    start();
  }

  function cardOut(on) {
    late = on;
    el.classList.toggle('is-late', on);
  }

  /** The film begins as soon as the envelope is open and the film is there. The names on the card can be read first. */
  function start() {
    if (dead || cover || shot.id !== 'cover' || !movie()) return;
    const left = late ? readUntil - performance.now() : 0;
    if (left > 0) { setTimeout(start, left); return; }
    cardOut(false);
    go('opening', { fade: false });
  }

  /* ---------------------------------------------------------------- movies */
  function onMovie(old, timeline) {
    const now = movie();
    dress();
    row = as === 'video' ? timeline(now) : null;
    if (!link) {
      if (row && old) { // the same moment of the same page
        const [was, i] = [timeline(old), Math.max(0, row.row.findIndex(({ id }) => id === shot.id))];
        const p = Math.min(1, (clock - (was.row.find(({ id }) => id === shot.id) || { from: clock }).from) / was.row[Math.min(i, was.row.length - 1)].ms);
        clock = row.row[i].from + p * row.row[i].ms;
      }
      return;
    }
    if (shot.id === 'cover') {
      if (cover && !opening && old) close(false);
      start();
      return;
    }
    if (shot.id === 'opening') shot.from = clock - (time() / old.shots[0].ms) * now.shots[0].ms;
    else if (at() < 0) shot = { ...shot, id: now.shots[Math.min(old.shots.findIndex(({ id }) => id === shot.id), now.shots.length - 1)].id };
    arrive();
  }

  function onFail() {
    if (cover) cover.remove();
    cover = null;
    screen.sheet.remove();
    if (keys) keys.el.remove();
    el.classList.remove('is-closed');
    el.append(plainPage(gift));
  }

  function begin(fade) {
    [clock, opened, stood] = [0, 0, 0];
    if (cover) cover.remove();
    [cover, opening] = [null, false];
    cardOut(false);
    if (fade && !link) screen.fade();
    shot = { id: link ? 'cover' : as === 'poster' ? 'poster' : 'opening', from: 0, before: '', had: 0 };
    if (link) close(fade);
    arrive();
  }

  /* ---------------------------------------------------------------- time */
  /** The preview goes through it at the pace of somebody who reads, and presses the buttons itself. */
  function lead() {
    if (shot.id === 'cover') {
      if (time() > CLOSED_MS && movie()) open(false);
      return;
    }
    const left = shots()[at()].ms + (shot.id === 'opening' ? KNOCK_MS : 0) - time();
    keys.press(left < PRESS_MS && left > 0);
    if (left > 0) return;
    if (kind === 'last') begin(true); else step('next');
  }

  let last = 0;
  let raf = requestAnimationFrame(function tick(now) {
    if (dead) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(now - (last || now), 100); // a tab that was away doesn't jump ahead
    last = now;
    const runs = !preview || playing || byHand;
    if (runs) clock += dt;
    if (link && preview && playing) lead();
    if (!movie() || leaving || late) return;
    if (row) {
      if (clock >= row.seconds * 1000) { screen.fade(); clock = 0; }
      const moment = row.at(clock);
      if (moment.id !== shot.id) { shot = { ...shot, id: moment.id }; arrive(); }
      screen.draw(moment, now);
      return;
    }
    if (runs) offer();
    screen.draw({ id: shot.id === 'cover' ? 'opening' : shot.id, t: shot.id === 'cover' ? 0 : time(), before: shot.before, had: shot.had, now: clock - opened, stood }, now);
  });

  function freeze() {
    screen.settle();
    frozen = el.getAnimations({ subtree: true }).filter((one) => one.playState === 'running');
    for (const one of frozen) {
      const now = one.currentTime;
      one.pause();
      one.currentTime = now; // at once: a pause alone waits for the next frame
    }
  }
  function thaw() {
    for (const one of frozen) if (one.playState === 'paused') one.play(); // others have ended or left the page
    frozen = [];
  }

  /* ---------------------------------------------------------------- fingers and keys */
  let down = null;
  let swiped = false;
  el.addEventListener('pointerdown', (e) => {
    [down, swiped] = [{ x: e.clientX, y: e.clientY, id: e.pointerId }, false];
    if (!preview || playing || byHand || !e.isTrusted) return;
    byHand = true;
    thaw();
  }, { capture: true });
  el.addEventListener('pointerup', (e) => {
    if (!down || down.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - down.x, e.clientY - down.y];
    down = null;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.4 || !link) return;
    swiped = true; // the click that follows belongs to it
    turn(dx < 0);
  });
  el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('click', (e) => {
    if (!swiped) return;
    swiped = false;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true });

  /** A swipe or an arrow key: like the buttons, but never back to the beginning, and nothing while the film opens. */
  function turn(on) {
    if (on ? kind === 'page' || kind === 'knock' : kind === 'page' || kind === 'last') onTap(!on ? 'back' : kind === 'knock' ? 'knock' : 'next');
  }
  const keysFrom = preview ? el : document;
  function onKey(e) {
    if (!link || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault();
    turn(e.key === 'ArrowRight');
  }
  keysFrom.addEventListener('keydown', onKey);

  el.append(...[screen.sheet, keys && keys.el].filter(Boolean));
  dress();
  host.appendChild(el);
  begin(false);
  screen.make(gift, cover && cover.ready);
  if (!preview) el.focus({ preventScroll: true });

  return {
    el,
    playing: () => playing,
    play() {
      if (!preview || playing || dead) return;
      [playing, byHand] = [true, false];
      thaw();
    },
    pause() {
      if (!playing || !preview || dead) return;
      [playing, byHand] = [false, false];
      freeze();
    },
    restart() { begin(true); },
    change(other) {
      gift = other;
      return screen.make(gift);
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(raf);
      keysFrom.removeEventListener('keydown', onKey);
      screen.destroy();
      el.remove();
    },
  };
}
