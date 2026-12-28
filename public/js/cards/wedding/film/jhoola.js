/**
 * The jhoola style (movie.js says what a style is): a carved window opens on a terrace, where the two sit on a swing
 * and look out over the lake. Then the camera rises over them, and the sky under the arch is the paper for the text.
 *
 * Its parts are in ./jhoola/: window.js with shutters.js (the first seconds), swing.js with him.js and her.js,
 * terrace.js, arch.js, words.js with names.js (what is written in the opening), thumb.js, flowers.js, and shapes.js:
 * the tools they are drawn with.
 */
import { drawing } from './art.js';
import { easeInOutCubic, falling, lerp, linear, part, sway } from './moves.js';
import * as arch from './jhoola/arch.js';
import * as swing from './jhoola/swing.js';
import * as terrace from './jhoola/terrace.js';
import * as window from './jhoola/window.js';
import { mix } from './jhoola/shapes.js';
import { putWords } from './jhoola/words.js';
import { thumb } from './jhoola/thumb.js';

const OPENING_MS = 10500;
const OPEN = [800, 1200]; // the shutters: when, and for how long
const THROUGH = [1600, 1800]; // the camera goes through the window
const WORDS = 3900; // the first of them
const WORDS_OUT = 340;
const LEAVE = 1250; // the camera rises over the two
const SWING_MS = 4200; // there and back again
const WIDE = [0.038, 0.022]; // how far it goes (radians), at first and when the words are there

/**
 * Where the two are in the opening. In the link a button stands in the lowest 86 units, and they hang above it. On a
 * low phone the swing gets a little smaller, and so do the words over his turban.
 */
const SKY = 110; // here the words begin, below the garlands
const [WORDS_HIGH, TWO_HIGH, HEM] = [212, 346, 137]; // the words at their full size; the two; and of them, what is below the seat
const lowest = ({ as }) => (as === 'link' ? 90 : 14);
const sizeOf = (env) => Math.min(1, (env.high - lowest(env) - SKY - 14) / (WORDS_HIGH + TWO_HIGH));
const seatOf = (env) => env.high - lowest(env) - HEM * sizeOf(env);

/** The foot of the railing there, and on the pages. */
const footOf = (env) => seatOf(env) + 38;
const pageFoot = ({ high, as }) => high - (as === 'link' ? 78 : 38) - (high - 693.33) * 0.3;
/** Between the text of a page and the garlands above it, and the railing below. */
const airOf = ({ high, as }) => (as === 'link' ? 6 + (high - 693.33) * 0.06 : 10);

/** Where the camera is on its way up: 0 in the opening, 1 when it has left the two below. First it goes a little back. */
const rise = (now) => part(now, 0, LEAVE, (p) => p * p * (1.85 * p - 0.85));
const below = (env, e) => (env.high + 420 - seatOf(env)) * e; // so far they have gone down in the picture

/** The two on their swing. e: rise() */
function putCouple(ctx, env, t, e) {
  const { still } = env;
  const [seat, size] = [seatOf(env), sizeOf(env)];
  const wide = still ? 0 : lerp(...WIDE, part(t, 3500, OPENING_MS - 3500, linear));
  const turn = sway(t, SWING_MS) * wide;
  env.art.put(ctx, 'shade', 200 - turn * 300, seat + (HEM + 1) * size, { alpha: 1 - 3 * e, w: 320 * size });
  swing.putSwing(ctx, env, {
    y: seat + below(env, e),
    long: seat - 30,
    turn,
    drag: still ? 0 : -sway(t, SWING_MS, 0.25) * Math.max(wide, 0.018),
    breeze: still ? 0 : sway(t, 3100, 0.3) * 0.008,
    near: size * (1 + sway(t, SWING_MS, 0.25) * wide * 0.4) * lerp(1, 1.9, Math.max(0, e)),
  });
}

/** On the pages everything goes on from where the opening was when the guest left it. */
const lifeOf = (now, { still, stood }) => OPENING_MS + (still ? 0 : stood + now);

/** Petals. Behind the text they are light; in front of it they keep to the sides, so that every word can be read. */
const behind = { n: 7, salt: 2, tones: ['petalLight'] };
const sides = [{ n: 3, salt: 40, wide: [12, 54], drift: 12, tones: ['petal', 'petalGold'] }, { n: 3, salt: 60, wide: [336, 378], drift: 12, tones: ['petalGold', 'petal'] }];
function putPetals(ctx, { art, high, still }, t, groups) {
  if (still) return;
  for (const { tones, ...how } of groups) for (const f of falling(t, { high, ...how })) art.put(ctx, tones[f.i % tones.length], f.x, f.y, { turn: f.turn, w: 9.5 * f.size });
}

/** How far the camera is on its way through the window: 0..1 of the distance to the wall. */
const advance = (t) => 0.74 * part(t, THROUGH[0], THROUGH[1], easeInOutCubic);

function shutters(t) {
  return [0, 90].map((late) => {
    const back = part(t, OPEN[0] + OPEN[1] + late - 120, 600, linear); // they strike the wall and come back a little
    return part(t, OPEN[0] + late, OPEN[1], easeInOutCubic) - Math.sin(back * Math.PI * 2) * (1 - back) * 0.02;
  });
}

/** The words of the opening: between the garlands and his turban, also while the swing moves. */
const putText = (ctx, env, t) => putWords(ctx, env, t - WORDS, { top: SKY, bottom: seatOf(env) - swing.SEAT * sizeOf(env) - 9, wide: 240 * sizeOf(env), ink: inkOf(env.colour) });

/** The text's colours, a little stronger than in colours.js: they stand on a sky, not on paper. */
const inkOf = (c) => ({ title: c.ink, text: c.ink, soft: mix(c.inkSoft, c.ink, 0.52), accent: mix(c.goldDeep, '#3a2408', 0.2), rule: c.gold });

/** Petals of the bougainvillea, some of them pale, and of marigolds. */
function petals(c) {
  const petal = (tone) => drawing(16, 16, `<path d="M8 1C13 3 14 9 8 15C2 9 3 3 8 1z" fill="${tone}"/><path d="M8 1C6 6 6 10 8 15C2 9 3 3 8 1z" fill="#ffffff" opacity=".28"/>`);
  return { petal: petal(c.flowers[0]), petalLight: petal(mix(c.flowers[0], '#ffffff', 0.7)), petalGold: petal(c.flowers[1]) };
}

const style = {
  id: 'jhoola',
  label: 'Jhoola',
  openingMs: OPENING_MS,
  knock: 'Meet us',
  pageDelay: 1000,

  parts: [window.drawings, terrace.drawings, arch.drawings, swing.drawings, swing.coupleDrawings, petals],
  posterParts: [arch.posterDrawings, swing.posterDrawings],

  opening(ctx, t, env) {
    const { high, still } = env;
    const life = still ? 0 : t;
    const gone = advance(t);
    const near = 1 / (1 - gone);
    const inside = still || t >= THROUGH[0] + THROUGH[1];
    // Nothing of the words shows yet. But setting them for the first time takes a moment: here nothing waits for it.
    if (t < OPEN[0]) putText(ctx, env, t);
    if (t > OPEN[0]) {
      ctx.save();
      if (!inside) { // what is further away grows less, and has its full size before the window's frame has passed
        const y = window.windowY(high);
        const k = 1 - 0.2 * (1 - Math.min(1, gone / 0.5)) ** 2;
        ctx.translate(195, y);
        ctx.scale(k, k);
        ctx.translate(-195, -y);
      }
      terrace.putTerrace(ctx, env, footOf(env));
      if (inside) {
        putPetals(ctx, env, life, [behind]);
        putText(ctx, env, t);
      }
      putCouple(ctx, env, t, 0);
      if (near > 1.25 || still) { // before that the wall hides them
        arch.putArch(ctx, env, { t: life });
        terrace.putPots(ctx, env);
      }
      if (inside) putPetals(ctx, env, life, sides);
      ctx.restore();
    }
    if (!inside) window.putWindow(ctx, env, { open: shutters(t), near, light: 1 - part(t, OPEN[0] + 700, 1500), t: life });
  },

  page(ctx, now, env) {
    const { still } = env;
    const t = lifeOf(now, env);
    const e = still ? 1 : rise(now);
    const sink = still ? 1 : part(now, 0, LEAVE + 250, easeInOutCubic);
    terrace.putTerrace(ctx, env, lerp(footOf(env), pageFoot(env), sink), sink);
    putPetals(ctx, env, t, [behind]);
    const words = still ? 0 : 1 - part(now, 0, WORDS_OUT, linear);
    if (words > 0) {
      ctx.save();
      ctx.globalAlpha *= words;
      ctx.translate(0, below(env, e)); // his turban would touch them
      putText(ctx, env, t);
      ctx.restore();
    }
    if (e < 1) putCouple(ctx, env, t, e);
    arch.putArch(ctx, env, { t });
    terrace.putPots(ctx, env);
  },
  front(ctx, now, env) { putPetals(ctx, env, lifeOf(now, env), sides); },

  box(env) {
    const y = 96 + airOf(env);
    return { x: 52, y, w: 286, h: pageFoot(env) - terrace.RAIL - airOf(env) - y };
  },
  posterBox: () => ({ x: 50, y: 80, w: 290, h: 430 }),
  ink: inkOf,

  poster(ctx, env) {
    terrace.putTerrace(ctx, env, pageFoot(env));
    env.art.put(ctx, 'shade', 195, env.high - 14, { w: 210 });
    swing.putStand(ctx, env, { x: 195, y: env.high - 9, k: 0.385 });
    arch.putArch(ctx, env, { up: 22, strings: arch.FEW });
    terrace.putPots(ctx, env);
  },
  thumb,
};

export default style;
