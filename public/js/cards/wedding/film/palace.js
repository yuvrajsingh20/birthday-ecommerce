/** The palace style (movie.js says what a style is). */
import { drawing } from './art.js';
import { avenueDrawings, drawAvenue } from './palace/avenue.js';
import { carDrawings } from './palace/car.js';
import { thingDrawings } from './palace/things.js';
import { drawTag, paperDrawings } from './palace/paper.js';
import { SCROLL, drawScroll, scrollDrawings } from './palace/scroll.js';
import { drawEvening, eveningDrawings } from './palace/evening.js';
import { POSTER_BOX, drawPoster, posterDrawings } from './palace/poster.js';
import { OPEN_MS, drawInside, drawPetals, insideDrawings } from './palace/inside.js';
import { thumb } from './palace/thumb.js';
import { darker, lighter, mix } from './palace/svg.js';

/** Rose petals: cupped, a little lighter where they turn up. */
const petals = (c) => Object.fromEntries([c.flowers[0], lighter(c.flowers[0], 0.34), c.flowers[2]].map((colour, i) => [`petal${i}`, drawing(16, 16, `<path d="M8 1.4C12.6 2 14.4 6 13 10C11.8 13.4 9.6 14.8 8 14.6C6 14.8 3.6 13.2 2.8 10C1.8 6 3.6 2 8 1.4Z" fill="${colour}"/><path d="M8 1.4C12.6 2 14.4 6 13 10C12 6.4 9.6 5 5.6 5.4C4.4 5.6 3.4 6.4 2.8 7.4C2.6 4.4 4.4 1.8 8 1.4Z" fill="${lighter(colour, 0.4)}"/><path d="M8 14.4C7.8 11 8 8.6 8.8 6.6" fill="none" stroke="${darker(colour, 0.2)}" stroke-width=".6"/>`)]));

const OPENING_MS = 15000;

export default {
  id: 'palace',
  label: 'Palace',
  openingMs: OPENING_MS,
  knock: 'Open the doors',
  pageDelay: OPEN_MS,
  parts: [petals, avenueDrawings, carDrawings, thingDrawings, paperDrawings, scrollDrawings, eveningDrawings, insideDrawings],
  posterParts: [posterDrawings],
  opening(ctx, t, env) {
    if (t < SCROLL.covers) drawAvenue(ctx, t, env); else drawEvening(ctx, t, env);
    drawTag(ctx, t, env);
    drawScroll(ctx, t, env);
  },
  page(ctx, now, env) { drawInside(ctx, now, { ...env, openingMs: OPENING_MS + env.stood }); },
  front: drawPetals,
  box: (env) => ({ x: 46, y: 84, w: 298, h: env.high - 84 - (env.as === 'link' ? 108 : 48) }),
  posterBox: () => ({ ...POSTER_BOX }),
  // The soft ink a little stronger than in colours.js: this paper has a tone and a tooth of its own.
  ink: (c) => ({ title: c.ink, text: c.ink, soft: mix(c.inkSoft, c.ink, 0.3), accent: c.goldDeep, rule: c.gold }),
  poster: drawPoster,
  thumb,
};
