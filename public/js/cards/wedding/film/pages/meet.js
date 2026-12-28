/** "The two of us": the names, their photo in an arch (or their letters in a ring of flowers), and a line of their own. */
import { putPhoto } from '../art.js';
import { bows } from './bows.js';
import { row } from './column.js';
import { GARLAND } from './ornaments.js';
import { TITLES, heading, ornament } from './parts.js';
import { TYPE, text, hindiSize, onLine } from './type.js';

const FAMILIES = 'Two families, one very long guest list, and you were on it from the start.';

/** Both names in the size in which the longer one fits. */
function namesAt(names, size, max, colour) {
  const at = (name, s) => text(name, { face: TYPE.script, size: hindiSize(name, s), colour, max, lines: name.includes(' ') && name.length > 14 ? 2 : 1, leading: 1.05 });
  const share = (name) => { const set = at(name, size); return set ? set.size / hindiSize(name, size) : 1; };
  const both = size * Math.min(...names.map(share));
  return names.map((name) => at(name, both));
}

/**
 * An arch cut in bows that ends in a point, like the old windows here. (x, y, w, h) is its box, its foot is straight.
 * WHERE: the points between the bows, from the wall to the tip: across (0..1 of half the width) and up (0..1 of the rise).
 */
const WHERE = [[0.92, 0], [0.905, 0.27], [0.8, 0.53], [0.61, 0.73], [0.365, 0.87], [0, 1]];
function arch(x, y, w, h) {
  const [middle, foot] = [x + w / 2, y + w * 0.56];
  const side = (sign) => WHERE.map(([across, up]) => [middle + sign * across * (w / 2), foot - w * 0.56 * up]);
  const [left, right] = [side(-1), side(1).reverse()];
  const [tip, last, first] = [left[5], left[4], right[1]];
  return new Path2D(`M${x} ${y + h}V${foot}H${left[0][0]}${bows(left.slice(0, 5), [middle, foot])}`
    + `C${last[0] + w * 0.05} ${last[1] - w * 0.06} ${tip[0] - w * 0.02} ${tip[1] + w * 0.07} ${tip.join(' ')}`
    + `C${tip[0] + w * 0.02} ${tip[1] + w * 0.07} ${first[0] - w * 0.05} ${first[1] - w * 0.06} ${first.join(' ')}`
    + `${bows(right.slice(1), [middle, foot])}H${x + w}V${y + h}z`);
}

function photoPiece({ photo, ink }, h) {
  const w = h * 0.8;
  return {
    w,
    h,
    pad: 12,
    print(ctx, x, y) {
      const shape = arch(x, y, w, h);
      ctx.lineJoin = 'round';
      // Two gold lines: a wide one, of which all but its outer and inner edge is taken away again.
      for (const [wide, how] of [[15, 'source-over'], [12.6, 'destination-out'], [7.4, 'source-over'], [3.4, 'destination-out']]) {
        [ctx.lineWidth, ctx.globalCompositeOperation, ctx.strokeStyle] = [wide, how, ink.rule];
        ctx.stroke(shape);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.clip(shape);
      putPhoto(ctx, photo, x, y, w, h);
      ctx.restore();
    },
  };
}

/** The first letters with the "&" between them, `size` large or as large as `max` lets them be. */
function lettersPiece([one, two], size, max, { ink }) {
  const at = (s) => onLine([
    text(one, { face: TYPE.caps, size: hindiSize(one, s), colour: ink.title }),
    text('&', { face: TYPE.italic, size: s * 0.62, colour: ink.accent }),
    text(two, { face: TYPE.caps, size: hindiSize(two, s), colour: ink.title }),
  ], s * 0.2);
  const set = at(size);
  return set.w > max ? at((size * max) / set.w) : set;
}

function picture(env, k) {
  const least = 150 * k;
  if (env.photo) {
    return {
      gap: 24 * k,
      h: least,
      tall: 226,
      pieces: (h, box) => {
        const photo = photoPiece(env, h);
        const posy = ornament(env, 'text-posy', Math.min(92, photo.w * 0.62));
        return [
          { ...photo, x: (box.w - photo.w) / 2, y: 0 },
          ...(posy ? [{ ...posy, x: (box.w - posy.w) / 2, y: h - posy.h * 0.48, after: 1 }] : []),
        ];
      },
    };
  }
  return {
    gap: 14 * k,
    h: least,
    tall: 208,
    pieces: (h, box) => {
      const ring = ornament(env, 'text-garland', (GARLAND.w * h) / GARLAND.h);
      if (!ring) return [];
      const scale = ring.w / GARLAND.w;
      const letters = lettersPiece(env.gift.letters, 46 * scale, (GARLAND.r - 16) * 1.84 * scale, env);
      return [
        { ...ring, x: (box.w - ring.w) / 2, y: 0, how: 'grow', middle: [GARLAND.x * scale, GARLAND.y * scale] },
        { ...letters, x: (box.w - letters.w) / 2, y: GARLAND.y * scale - letters.h / 2, after: 2 },
      ];
    },
  };
}

export function meetRows(env) {
  const { gift, ink, box } = env;
  return (k) => {
    const [first, second] = namesAt(gift.names, 64 * k, box.w, ink.title);
    const and = text('&', { face: TYPE.italic, size: 27 * k, colour: ink.accent });
    return [
      heading(TITLES.meet, env, k),
      row(first, 20 * k, { how: 'write' }),
      row(and, 9 * k),
      row(second, 9 * k, { how: 'write' }),
      picture(env, k),
      row(text(gift.line, { face: TYPE.italic, size: 21 * k, colour: ink.text, max: box.w * 0.96, lines: 3, leading: 1.2 }), 22 * k),
      row(text(FAMILIES, { size: 17.6 * k, colour: ink.soft, max: box.w, lines: 2, leading: 1.2 }), 22 * k),
    ];
  };
}

export const readMeet = (gift) => [gift.names.join(' & '), gift.line, FAMILIES].filter(Boolean);
