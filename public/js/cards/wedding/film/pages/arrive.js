/**
 * The pieces of a page (column.js) as bitmaps, and how they come and go: one after the other, and all together.
 *
 *   print(pieces, density)            prints every piece once
 *   draw(ctx, prints, { t, out })     t: ms since the page came up, out: 0..1 on the way out. The same t always gives
 *                                     the same picture
 *   beatTime(pieces, beat)            when a beat of this page begins, in ms
 */
import { clamp, part, easeOutCubic, easeInOutCubic } from '../moves.js';

/** Between two pieces, and how long all of them may take to begin: a full page has a quicker beat. */
const BEAT = [120, 190];
const ALL_IN = 1900;
const RISE = 12;

/** Each way in gets what is left to do as p, 0..1. */
const HOW = {
  /** Text: a fade and a small rise. */
  rise: { ms: 650, draw: (ctx, { pixels, x, y, w, h }, p) => { ctx.globalAlpha *= p; ctx.drawImage(pixels, x, y + (1 - p) * RISE, w, h); } },
  /** The two names: from the left to the right, as they would be written. */
  write: {
    ms: 1100,
    easing: easeInOutCubic,
    draw(ctx, { pixels, x, y, w, h }, p) {
      const strips = 26;
      const soft = 0.3; // so much of the width is on its way in at the same time
      const step = Math.ceil(pixels.width / strips);
      const unit = w / pixels.width;
      const alpha = ctx.globalAlpha;
      for (let from = 0; from < pixels.width; from += step) {
        const wide = Math.min(step, pixels.width - from);
        ctx.globalAlpha = alpha * clamp((p * (1 + soft) - from / pixels.width) / soft, 0, 1);
        if (ctx.globalAlpha > 0) ctx.drawImage(pixels, from, 0, wide, pixels.height, x + from * unit, y, wide * unit, h);
      }
    },
  },
  /** Lines and strings: from the middle to both sides. */
  open: {
    ms: 900,
    draw(ctx, { pixels, x, y, w, h }, p) {
      const wide = Math.max(2, Math.round((pixels.width * p) / 2) * 2);
      const from = (pixels.width - wide) / 2;
      const unit = w / pixels.width;
      ctx.globalAlpha *= clamp(p * 2, 0, 1);
      ctx.drawImage(pixels, from, 0, wide, pixels.height, x + from * unit, y, wide * unit, h);
    },
  },
  /** The ring of flowers: from its foot, up both sides at once. middle: [x, y] of the ring inside the piece. */
  grow: {
    ms: 1500,
    easing: easeInOutCubic,
    draw(ctx, { pixels, x, y, w, h, middle }, p) {
      if (p < 1) {
        const foot = Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(x + middle[0], y + middle[1]);
        ctx.arc(x + middle[0], y + middle[1], w + h, foot - Math.PI * p, foot + Math.PI * p);
        ctx.clip();
      }
      ctx.drawImage(pixels, x, y, w, h);
    },
  },
};

export const beatTime = (pieces, beat) => beat * clamp(ALL_IN / Math.max(1, ...pieces.map((piece) => piece.beat)), ...BEAT);

export function print(pieces, density) {
  return pieces.filter(({ print: paint }) => paint).map(({ w, h, pad = 2, x, y, beat, how = 'rise', middle, print: paint }) => {
    const edge = Math.ceil(pad * density); // whole pixels: a piece that has arrived is copied one to one, and stays sharp
    const pixels = document.createElement('canvas');
    pixels.width = Math.ceil(w * density) + 2 * edge;
    pixels.height = Math.ceil(h * density) + 2 * edge;
    const ctx = pixels.getContext('2d');
    ctx.setTransform(density, 0, 0, density, edge, edge);
    paint(ctx, 0, 0);
    const over = edge / density;
    return {
      pixels,
      x: Math.round(x * density) / density - over,
      y: Math.round(y * density) / density - over,
      w: pixels.width / density,
      h: pixels.height / density,
      at: beatTime(pieces, beat),
      middle: middle && middle.map((v) => v + over),
      ...HOW[how],
    };
  });
}

export function draw(ctx, prints, { t, out = 0 }) {
  if (out >= 1) return;
  for (const piece of prints) {
    const p = part(t, piece.at, piece.ms, piece.easing || easeOutCubic);
    if (p <= 0 || !piece.pixels.width) continue; // not yet, or not any more: pages.js drop()
    ctx.save();
    ctx.globalAlpha = 1 - out;
    if (out) ctx.translate(0, -8 * out * out);
    piece.draw(ctx, piece, p);
    ctx.restore();
  }
}
