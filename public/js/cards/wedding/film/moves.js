/**
 * Movement for a film that is drawn from its time alone: the same moment always gives the same picture, on a
 * guest's phone, in the poster and in every frame of the video. So nothing here, and nothing in a style, may use
 * Math.random(), a clock, or what an earlier frame has left behind.
 */
import { clamp, easeInOutCubic, easeOutCubic, easeOutBack, lerp } from '../../../core/dom.js';

export { clamp, easeInOutCubic, easeOutCubic, easeOutBack, lerp };
export const linear = (p) => p;

/** 0 before `from` (ms), 1 from `from + ms` on, and on its way in between. */
export const part = (t, from, ms, easing = easeOutCubic) => easing(clamp((t - from) / ms, 0, 1));

/** There and back again for ever, -1..1. phase: 0..1 of a round. */
export const sway = (t, ms, phase = 0) => Math.sin((t / ms + phase) * Math.PI * 2);

/** A number 0..1 that belongs to `i`, always the same one. salt: another number for the same i. */
export function chance(i, salt = 0) {
  let x = Math.imul((i + 1) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(salt + 7, 0xc2b2ae35);
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d);
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39);
  return ((x ^ (x >>> 15)) >>> 0) / 4294967296;
}
/** The same between two numbers. */
export const between = (i, from, to, salt = 0) => from + (to - from) * chance(i, salt);

/**
 * Things that fall for ever, such as petals: falling(now, { n, high, … }) says where each one is.
 *   n, high     how many; the height of the picture
 *   ms          how long one takes to fall, from and to
 *   wide, drift where they fall across, and how far they swing sideways
 *   returns [{ i, x, y, turn, size (0.7..1.2), p (0..1 of its fall) }]
 */
export function falling(now, { n, high, ms = [9000, 15000], wide = [-10, 400], drift = 24, salt = 0, margin = 40 }) {
  return Array.from({ length: n }, (_, i) => {
    const time = between(i, ms[0], ms[1], salt + 1);
    const p = (now / time + chance(i, salt + 2)) % 1;
    return {
      i,
      p,
      x: between(i, wide[0], wide[1], salt + 3) + sway(now, between(i, 3200, 5600, salt + 4), chance(i, salt + 5)) * drift,
      y: lerp(-margin, high + margin, p),
      turn: now / between(i, 900, 2200, salt + 6) * (chance(i, salt + 7) < 0.5 ? -1 : 1) + chance(i, salt + 8) * 6,
      size: between(i, 0.7, 1.2, salt + 9),
    };
  });
}
