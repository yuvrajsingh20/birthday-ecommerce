/**
 * The invitation as a film that is drawn from its time alone. The link, the poster and the video are all made of
 * it. It is a row of shots: the opening of its style, then the pages with the text (pages.js).
 *
 *   createMovie({ gift, high, density, as, still, from, stale, onWay }) gives a promise for
 *     shots           [{ id, ms, title }]: 'opening', 'meet', 'events-1' …, 'day'. ms: how long it plays by itself.
 *                     title: what a button calls the page
 *     knock           what the button says that leads from the opening to the pages
 *     pageDelay       ms until the text of the first page comes, when it opens
 *     high, density, colour   what it was made with; colour: one of COLOURS
 *     draw(ctx, { id, t, before, had, now, stood })
 *         id, t       the shot, and for how long it has been on (ms)
 *         before      the page it came from: its text is still on its way out
 *         had         textTime() of that page when it was left: a guest may go on before all of its text has come
 *         now         ms since the first page came up. What moves around the text goes on from page to page
 *         stood       for how long a guest had looked at the end of the opening by then (ms)
 *     plain(ctx, { id })   the text alone on paper, if the drawings of a style fail
 *     spots(id, before)   [{ id: 'map' | 'reply', x, y, w, h, at, label, href }]: where the link puts its real buttons,
 *                     and when (ms after draw's t = 0)
 *     read(id)        the text of a shot, in lines, for screen readers ('poster' too)
 *     textTime({ t, before })   for how long (ms) the text of a page has been coming
 *     poster(ctx)     the still picture
 *     photo()         the photo it shows, or null: in the link it may come later than everything else
 *     free()          gives the memory of its drawings and its text back at once: it can't be drawn any more. Drawings
 *                     that a later movie has taken over (from) stay as long as that one
 *   gift              film/gift.js toGift()
 *   high              the height of the picture in units; its width is always 390. VIDEO_HIGH for poster and video
 *   density           pixels per unit. ctx has to be scaled already: ctx.setTransform(density, 0, 0, density, 0, 0)
 *   as                'link', 'video' or 'poster'. There is nothing to tap in the last two: they write out who to reply to
 *   still             without movement (prefers-reduced-motion): every shot as it looks once everything has arrived
 *   from              an earlier movie: its drawings and its photo are used again where they are the same
 *   stale             () => true once nobody waits for this movie any more: then it stops working (and gives null)
 *   onWay             is told, again and again, which share of the drawings is ready (0..1)
 *
 *   timeline(movie)   all shots in a row, in one of the lengths there is music for (VIDEO_SECONDS):
 *                     { seconds, row: [{ id, from, ms }], at(ms) → what draw() wants }
 *
 * A STYLE (palace.js, jhoola.js; styles.js loads them) is everything that is not text. env, in all of it: { high, gift, colour, art, photo,
 * as, still }, where colour is one of COLOURS and art its developed drawings (art.js).
 *     id, label
 *     parts                     [(colour) => { name: drawing() }]: its drawings, written one part after the other
 *     posterParts               the same, for what only the poster uses
 *     openingMs, knock          how long the opening takes; the words on the button at its end
 *     opening(ctx, t, env)      the opening. After openingMs it stays as it is and goes on breathing: guests decide
 *                               when to go on
 *     page(ctx, now, env)       what is behind the text. page(ctx, 0) looks like the end of the opening after a guest
 *                               has looked at it for env.stood ms: whatever moves there goes on from that moment
 *     pageDelay                 ms until the first page has opened up enough for its text to come
 *     front(ctx, now, env)      what hangs or falls in front of the text
 *     box(env), posterBox(env)  { x, y, w, h }: the text stays in there
 *     ink(colour)               { title, text, soft, accent, rule }: colours for the text on this style's paper
 *     poster(ctx, env)          the poster without its text
 *     thumb(colour)             a small picture of the style for the maker: SVG markup, 72 x 96
 */
import { COLOURS } from './colours.js';
import { develop, loadPhoto } from './art.js';
import { clamp } from './moves.js';
import { loadFaces } from './text.js';
import { pagesOf, setPage, readPage } from './pages.js';
import { finish } from './pages/column.js';
import { loadType } from './pages/type.js';
import { ornaments } from './pages/ornaments.js';
import { loadStyle } from './styles.js';

export const VIDEO_HIGH = (390 * 16) / 9;
/** The lengths of the video: there is a track with a proper ending for each of them (scripts/card-music.mjs). */
export const VIDEO_SECONDS = Object.freeze([32, 40, 48, 56]);
/** The text of the page before is gone after so many ms, and only then the new one comes. */
const TEXT_OUT = 320;
/** The video's last picture stays a little longer. */
const LAST_MS = 1500;
/** Long after everything has arrived. */
const SETTLED = 60000;
/** A guest doesn't wait longer (ms) for the photo: it is put in when it comes. */
const PHOTO_WAIT = 1500;
/** So many pixels of drawings are made in one go, or one drawing: between them a tap is answered. */
const GO = 1e5;
/** What a drawing takes besides its pixels, in pixels: only for the share that is ready. */
const EACH = 6e4;
/** With more letters than this a drawing has thousands of shapes, and a slow phone can't answer for half a second. */
const HEAVY = 1.5e5;
/**
 * For a guest: a phone that needs longer than this (ms) for the largest drawing gets the others less sharp, by as much as
 * it is slower, but never with fewer pixels per unit than this.
 */
const [QUICK, COARSEST] = [200, 1.5];

const wordsIn = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(wordsIn) : []);
/** A break for whatever else the page has to do. Unlike a timer it isn't slowed down in a tab in the background. */
const breath = () => new Promise((done) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); done(); };
  port2.postMessage(0);
});

/**
 * develop() in steps: the closed invitation has to answer a tap while the drawings behind it are made. The largest take
 * a while and come first, as long as the guest is still looking at the envelope. The heavy ones come last: by then most
 * guests have tapped, and the envelope opens by itself.
 */
async function developAll(drawings, density, { stale, guest, onWay }) {
  const list = Object.entries(drawings).map(([name, d]) => ({ name, d, pixels: d.w * d.h * (density * d.sharp) ** 2 })).sort((a, b) => (a.d.body.length > HEAVY) - (b.d.body.length > HEAVY) || b.pixels - a.pixels);
  const all = list.reduce((sum, { pixels }) => sum + pixels + EACH, 0);
  const made = {};
  let sharp = density;
  let ready = 0;
  let [some, size] = [[], 0];
  const step = async () => {
    const began = performance.now();
    const art = await develop(Object.fromEntries(some.map(({ name, d }) => [name, d])), sharp);
    for (const { name } of some) if (art.has(name)) made[name] = art;
    if (guest && !ready) {
      const ctx = document.createElement('canvas').getContext('2d');
      art.put(ctx, some[0].name, 0, 0);
      ctx.getImageData(0, 0, 1, 1); // only now it is painted for certain
      sharp = clamp((density * QUICK) / (performance.now() - began), Math.min(COARSEST, density), density);
    }
    ready += some.reduce((sum, { pixels }) => sum + pixels + EACH, 0);
    onWay(ready / all);
    [some, size] = [[], 0];
    await breath();
  };
  for (const one of list) {
    some.push(one);
    size += one.pixels;
    if (size > GO) await step();
    if (stale()) { for (const art of new Set(Object.values(made))) art.drop(); return null; }
  }
  if (some.length) await step();
  return {
    has: (name) => Boolean(made[name]),
    size: (name) => (made[name] ? made[name].size(name) : { w: 0, h: 0 }),
    put(ctx, name, ...how) { if (made[name]) made[name].put(ctx, name, ...how); },
    drop() { for (const art of new Set(Object.values(made))) art.drop(); },
  };
}
/** How many movies draw with the same drawings: the last one gives them back. */
const users = new WeakMap();
const hold = (art) => { users.set(art, (users.get(art) || 0) + 1); return art; };
const letGo = (art) => { users.set(art, users.get(art) - 1); if (!users.get(art)) art.drop(); };

/** The drawings that `paint(art)` uses. The poster is larger than the film and needs only a few of a style's. */
function usedBy(paint, drawings) {
  const used = new Set();
  const look = (name) => { used.add(name); return drawings[name]; };
  try {
    paint({ has: (name) => Boolean(look(name)), size: (name) => { const d = look(name); return d ? { w: d.w, h: d.h } : { w: 0, h: 0 }; }, put: (ctx, name) => { look(name); } });
  } catch { return drawings; }
  return Object.fromEntries(Object.entries(drawings).filter(([name]) => used.has(name)));
}

export async function createMovie({ gift, high = VIDEO_HIGH, density = 2, as = 'link', still = false, from = null, stale = () => false, onWay = () => {} }) {
  const old = from && from.kept;
  // At once if the earlier movie has it: that one may be freed while this one waits.
  const style = old && old.style.id === gift.style ? old.style : await loadStyle(gift.style);
  if (stale()) return null;
  const colour = COLOURS[gift.colour] || COLOURS.maroon;
  const env = { high, gift, colour, art: null, photo: null, as, still, density, stood: 0 };
  const scratch = document.createElement('canvas').getContext('2d');

  /** Writing them all takes a slow phone more than half a second: a tap is answered between two parts. */
  async function drawings() {
    const all = {};
    for (const part of as === 'poster' ? [...style.parts, ...style.posterParts] : style.parts) {
      Object.assign(all, part(colour));
      await breath();
    }
    return { ...(as === 'poster' ? usedBy((art) => style.poster(scratch, { ...env, art }), all) : all), ...ornaments(colour) };
  }
  // Drawings a little too large or too small for a window that has changed are still good.
  const sameArt = old && old.style === style && old.colour === colour && (old.as === 'poster') === (as === 'poster') && Math.abs(old.density / density - 1) < 0.16;
  const url = gift.couple ? gift.couple.url : '';
  const photo = old && old.url === url ? old.photo : loadPhoto(gift.couple);
  const soon = as === 'link' ? Promise.race([photo, new Promise((done) => { setTimeout(done, PHOTO_WAIT, null); })]) : photo;
  // Held at once: the earlier movie may be freed while this one still waits for its photo.
  const making = sameArt ? hold(old.art) : drawings().then((all) => developAll(all, density, { stale, guest: as === 'link', onWay })).then((made) => made && hold(made));
  const [art, first] = await Promise.all([making, soon, loadFaces(wordsIn(gift)), loadType(wordsIn(gift))]);
  if (!art) return null;
  Object.assign(env, { art, photo: first });

  const pages = pagesOf(gift);
  const pageOf = (id) => pages.find((page) => page.id === id);
  const sets = new Map();
  const stepsOf = (page) => setPage(page, { ...env, box: page.id === 'poster' ? style.posterBox(env) : style.box(env), ink: style.ink(colour) });
  /** The text of a page, set once. */
  function setOf(page) {
    if (!sets.has(page.id)) sets.set(page.id, finish(stepsOf(page)));
    return sets.get(page.id);
  }
  /** The same with breaks: a page that has to look for its size takes a slow phone half a second. */
  async function setInSteps(page) {
    const shown = env.photo;
    const steps = stepsOf(page);
    let step = steps.next();
    while (!step.done) { await breath(); step = steps.next(); }
    if (page.id !== 'meet' || env.photo === shown) { sets.set(page.id, step.value); return; }
    step.value.drop(); // the photo has come meanwhile
    await setInSteps(page);
  }
  function drop(id) {
    if (sets.has(id)) sets.get(id).drop();
    sets.delete(id);
  }
  let freed = false;
  function free() {
    if (freed) return;
    freed = true;
    letGo(art);
    for (const id of [...sets.keys()]) drop(id);
  }
  if (as === 'link') photo.then((img) => { if (img !== env.photo) { env.photo = img; drop('meet'); } });
  if (as !== 'poster') for (const page of stale() ? [] : pages) { await setInSteps(page); await breath(); }
  if (stale()) { free(); return null; }
  /** When the text of a page begins: from another page the old one goes first, from the opening the page opens up first. */
  const textFrom = (before) => (pageOf(before) ? TEXT_OUT : style.pageDelay);
  const textTime = ({ t, before }) => t - textFrom(before);
  /** Where a drawing ends a hair before the edge, a file would show a black line: this is paper all over. */
  const ground = (ctx) => { ctx.fillStyle = colour.paper; ctx.fillRect(-1, -1, 392, high + 2); };

  return {
    high,
    density,
    colour,
    knock: style.knock,
    pageDelay: style.pageDelay,
    shots: [{ id: 'opening', ms: style.openingMs, title: 'The beginning' }, ...pages.map(({ id, ms, title }, i) => ({ id, ms: ms + (i ? TEXT_OUT : style.pageDelay), title }))],
    kept: { style, colour, as: sameArt ? old.as : as, density: sameArt ? old.density : density, art, url, photo },

    draw(ctx, { id, t, before = '', had = SETTLED, now = t, stood = 0 }) {
      env.stood = stood;
      ground(ctx);
      const page = pageOf(id);
      if (!page) { style.opening(ctx, still ? style.openingMs : t, env); return; }
      const gone = pageOf(before);
      const time = still ? SETTLED : now;
      style.page(ctx, time, env);
      if (gone && !still && t < TEXT_OUT) setOf(gone).draw(ctx, { t: had, out: t / TEXT_OUT });
      else setOf(page).draw(ctx, { t: still ? SETTLED : textTime({ t, before }) });
      style.front(ctx, time, env);
    },
    plain(ctx, { id }) {
      ground(ctx);
      setOf(pageOf(id) || pages[0]).draw(ctx, { t: SETTLED });
    },

    spots: (id, before = '') => (pageOf(id) ? setOf(pageOf(id)).spots.map((spot) => ({ ...spot, at: spot.at + textFrom(before) })) : []),
    read: (id) => (id === 'poster' || pageOf(id) ? readPage(pageOf(id) || { id }, gift) : [gift.names.join(' & '), 'Save the date', ...(gift.day ? [`${gift.day.weekday}, ${gift.day.text}`] : [])]),

    textTime,
    photo: () => env.photo,
    free,
    poster(ctx) {
      ground(ctx);
      style.poster(ctx, { ...env, as: 'poster', still: true });
      setOf({ id: 'poster' }).draw(ctx, { t: SETTLED });
    },
  };
}

export function timeline(movie) {
  const { shots } = movie;
  const need = shots.reduce((ms, shot) => ms + shot.ms, LAST_MS);
  const seconds = VIDEO_SECONDS.find((s) => s * 1000 >= need) || VIDEO_SECONDS[VIDEO_SECONDS.length - 1];
  // The opening takes its own time; the pages share what is left.
  const share = (seconds * 1000 - need) / (shots.length - 1);
  let from = 0;
  const row = shots.map((shot, i) => {
    const ms = shot.ms + (i ? share : 0) + (i === shots.length - 1 ? LAST_MS : 0);
    const one = { id: shot.id, from, ms };
    from += ms;
    return one;
  });
  return {
    seconds,
    row,
    at(ms) {
      let i = row.length - 1;
      while (i > 0 && ms < row[i].from) i -= 1;
      return { id: row[i].id, t: ms - row[i].from, before: i > 0 ? row[i - 1].id : '', now: ms - (row[1] ? row[1].from : 0) };
    },
  };
}
