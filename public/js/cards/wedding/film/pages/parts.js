/**
 * What several pages have in common. Every function gives a piece ({ w, h, print }) or a row (column.js) at size k, and
 * null when there is nothing to show: the row's gap closes with it.
 */
import { row } from './column.js';
import { TYPE, text, hindiSize, onLine } from './type.js';

/** What we say on the pages. Everything else on them is the couple's. */
export const TITLES = Object.freeze({ meet: 'The two of us', events: 'The festivities', day: 'The wedding day' });

/** A line of the printer's: it lies on whole pixels, so that it stays sharp. */
export function hairline(ctx, x, y, w, colour, thick = 0.9) {
  const scale = ctx.getTransform().a;
  ctx.fillStyle = colour;
  ctx.fillRect(x, Math.round(y * scale) / scale, w, Math.max(1, Math.round(thick * scale)) / scale);
}

/** One of ornaments.js, `w` wide. */
export function ornament({ art }, name, w) {
  const own = art.size(name);
  return own.w ? { w, h: (own.h * w) / own.w, print: (ctx, x, y) => art.put(ctx, name, x, y, { w, ax: 0, ay: 0 }) } : null;
}

export const heading = (words, { ink, box }, k) => row(text(words.toUpperCase(), { face: TYPE.caps, size: 14 * Math.min(k, 1.1), track: 3 * Math.min(k, 1.1), colour: ink.accent, max: box.w, lines: 1 }), 0);
export const divider = (env, gap, w = 150) => row(ornament(env, 'text-rule', w), gap, { how: 'open' });

/** The names' size, and the smallest one in which both still stand in one line. */
const [SCRIPT, SCRIPT_LEAST] = [56, 46];
/**
 * Both names on the poster and on the closed invitation: in one line, or in two when that would make them small. The
 * "&" is an italic one: the script's own looks like a knot.
 */
export function namesRows([one, two], { ink, box }, gap, k) {
  const script = (string, size) => text(string, { face: TYPE.script, size: hindiSize(string, size), colour: ink.title });
  const withAnd = (string, size) => [script(string, size), text('&', { face: TYPE.italic, size: size * 0.52, colour: ink.accent })];
  const inOne = (size) => onLine([...withAnd(one, size), script(two, size)], size * 0.24);
  const inTwo = (size) => [onLine(withAnd(one, size), size * 0.24), script(two, size)];
  /** `size`, or as much less as the box asks for. */
  const fit = (size, widest) => Math.min(size, (size * box.w) / widest);
  const single = fit(SCRIPT * k, inOne(SCRIPT * k).w);
  if (single >= Math.min(SCRIPT_LEAST, SCRIPT * k)) return [row(inOne(single), gap * k)];
  const large = SCRIPT * 1.06 * k;
  const [first, second] = inTwo(fit(large, Math.max(...inTwo(large).map(({ w }) => w))));
  return [row(first, gap * k), row(second, 11 * k)];
}

/** A hanger with a scarf over it: what to wear. 18 x 15 units at size 1. */
function hanger(ctx, x, y, size, { ink, colour }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  [ctx.lineCap, ctx.lineJoin, ctx.lineWidth, ctx.strokeStyle, ctx.fillStyle] = ['round', 'round', 1.25, ink.accent, colour.flowers[0]];
  ctx.fill(new Path2D('M10.2 9.6h5.4v4.6q-1.4 1.1-2.7 0t-2.7 0z'));
  ctx.stroke(new Path2D('M7 2.6a2 2 0 113 1.8Q9 5 9 6.2L1.6 10.4q-1 1 .4 1.2h14q1.4-.2.4-1.2L9 6.2'));
  ctx.restore();
}

/** The dress code, with its sign in front. */
export function dress(words, env, { size, max, colour, lines = 2 }) {
  const [sign, space] = [size * 1.02, size * 0.42];
  const set = text(words, { face: TYPE.italic, size, colour, max: max - sign - space, lines, align: 'left' });
  if (!set) return null;
  return {
    w: sign + space + set.w,
    h: set.h,
    pad: set.pad,
    print(ctx, x, y) {
      hanger(ctx, x, y - size * 0.16, sign / 18, env);
      set.print(ctx, x + sign + space, y);
    },
  };
}

/** The month, the day, the year. The day is large, the other two stand at its sides between fine lines, both the same size. */
export function dateRow({ day, month, year }, gap, { size, ink, box, side = size * 0.155, reach = size }) {
  const number = text(String(day), { face: TYPE.caps, size, colour: ink.title });
  const room = Math.min(reach, (box.w - number.w) / 2 - size * 0.16);
  const set = (words, s) => text(words, { face: TYPE.caps, size: s, track: s * 0.16, colour: ink.text, max: room - side * 0.5, lines: 1 });
  const sides = [month.toUpperCase(), String(year)];
  const both = Math.min(...sides.map((words) => set(words, side).size));
  const air = side * 0.8;
  const cell = (words) => {
    const own = set(words, both);
    return {
      w: room,
      h: own.h + 2 * air,
      pad: own.pad,
      print(ctx, x, y) {
        hairline(ctx, x, y, room, ink.rule);
        hairline(ctx, x, y + own.h + 2 * air, room, ink.rule);
        own.print(ctx, x + (room - own.w) / 2, y + air);
      },
    };
  };
  const [left, right] = sides.map(cell);
  return {
    gap: gap + (/6/.test(day) ? size * 0.08 : 0), // the tip of this face's 6 stands higher than the other figures
    h: number.h,
    pieces: () => [
      { ...number, x: (box.w - number.w) / 2, y: 0 },
      { ...left, x: (box.w - number.w) / 2 - size * 0.16 - room, y: (number.h - left.h) / 2, after: 1 },
      { ...right, x: (box.w + number.w) / 2 + size * 0.16, y: (number.h - right.h) / 2, after: 1 },
    ],
  };
}
