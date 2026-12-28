/**
 * The invitation's text: its pages in the link and the video, and the poster. A style (palace.js, jhoola.js) paints
 * what is around it and says where the text goes (env.box) and in which colours (env.ink).
 *
 *   pagesOf(gift)           [{ id, ms, title, … }]: 'meet', then 'events-1' … if there are any, and 'day'. title: what
 *                           the button says that leads there
 *   setPage(page, env)      sets it: every piece of it has its place and is printed into a bitmap of its own (column.js,
 *                           arrive.js). page 'poster' is the poster. Needs loadType() (type.js), and env.density.
 *                           A generator: it goes in steps, or at once with finish() (column.js)
 *     returns { draw(ctx, { t, out }), spots, drop() }
 *       t       ms since the page came up, below 0 while the last one is still leaving. out: 0..1 on its own way out
 *       spots   where its buttons are, in the link only (movie.js spots)
 *       drop    gives the memory of the bitmaps back at once
 *   readPage(page, gift)    its text in lines, for screen readers and for a browser that can't draw it
 *
 * What is on them: pages/meet.js, events.js, day.js and poster.js. A detail the couple hasn't given leaves no gap.
 */
import { columnSteps } from './pages/column.js';
import { print, draw, beatTime } from './pages/arrive.js';
import { TITLES } from './pages/parts.js';
import { meetRows, readMeet } from './pages/meet.js';
import { eventsRows, readEvents } from './pages/events.js';
import { dayRows, readDay } from './pages/day.js';
import { posterRows, readPosterLines } from './pages/poster.js';

const EVENTS_A_PAGE = 3;

export function pagesOf(gift) {
  const of = Math.ceil(gift.events.length / EVENTS_A_PAGE);
  const celebrations = Array.from({ length: of }, (_, i) => {
    const events = gift.events.slice(i * EVENTS_A_PAGE, (i + 1) * EVENTS_A_PAGE);
    return { id: `events-${i + 1}`, ms: 5200 + 900 * events.length, title: i ? 'More festivities' : TITLES.events, events, part: i + 1, of };
  });
  return [{ id: 'meet', ms: 6800, title: TITLES.meet }, ...celebrations, { id: 'day', ms: 8200, title: TITLES.day }];
}

const rowsOf = (page, env) => (page.events ? eventsRows(page, env) : page.id === 'meet' ? meetRows(env) : page.id === 'poster' ? posterRows(env) : dayRows(env));
/** A page with little on it is set larger, but not so large that it shouts. */
const LARGEST = { meet: 1.12, poster: 1.16, day: 1.16 };

export function* setPage(page, env) {
  const largest = LARGEST[page.id] || [1.12, 1.3, 1.1][page.events.length - 1];
  const pieces = yield* columnSteps(env.box, rowsOf(page, env), { largest });
  yield;
  const spots = pieces.filter(({ spot }) => spot).map(({ spot, x, y, w, h, beat }) => ({ ...spot, x, y, w, h, at: beatTime(pieces, beat) }));
  const prints = print(pieces, env.density);
  return {
    spots,
    draw: (ctx, { t, out = 0 }) => draw(ctx, prints, { t, out }),
    drop() { for (const { pixels } of prints) pixels.width = 0; },
  };
}

export function readPage(page, gift) {
  if (page.id === 'meet') return readMeet(gift);
  if (page.id === 'day') return readDay(gift);
  if (page.id === 'poster') return [...readPosterLines(gift), ...readDay(gift), ...readEvents(gift)];
  return readEvents(page);
}
