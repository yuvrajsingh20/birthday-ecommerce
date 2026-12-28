/**
 * What is written in the sky of the opening: "Save the date" along the arch, the two names, the day.
 *
 *   putWords(ctx, env, t, { top, bottom, wide, ink })   t: ms since the first of them came. They stay between top and
 *   bottom, and are at most so wide. ink: the style's colours for text (movie.js)
 */
import { linear, part } from '../moves.js';
import { FACES, write } from '../text.js';
import { putRow, setNames } from './names.js';

const X = 195;
const CURVE = 330; // the radius of the first line
const LONG_AFTER = 60000;

/** One line along a gentle arch, a letter after the other. */
function arched(ctx, text, { y, size, track, colour }, t) {
  const letters = [...text];
  const widths = letters.map((letter) => (letter === ' ' ? size * 0.42 : write(ctx, letter, { face: FACES.caps, size, dry: true }).w));
  const long = widths.reduce((sum, w) => sum + w + track, -track);
  let run = -long / 2;
  letters.forEach((letter, i) => {
    const turn = (run + widths[i] / 2) / CURVE;
    run += widths[i] + track;
    const p = part(t, i * 45, 520);
    if (letter === ' ' || p <= 0) return;
    ctx.save();
    ctx.translate(X, y + CURVE);
    ctx.rotate(turn);
    write(ctx, letter, { y: -CURVE - (1 - p) * 8, face: FACES.caps, size, colour, alpha: p, leading: 1 });
    ctx.restore();
  });
}

export function putWords(ctx, { gift, still }, t, { top, bottom, wide, ink }) {
  const now = still ? LONG_AFTER : t;
  const { day } = gift;
  const rest = 45 + (day ? 110 : 0);
  const high = bottom - top;
  const { rows, size, line, k } = setNames(ctx, gift.names, { wide, high, size: 51, rest, ink: ink.title, and: ink.accent });
  let y = top + (high - rest * k - line * rows.length) * 0.42;
  arched(ctx, 'SAVE THE DATE', { y, size: 20 * k, track: 5.6 * k, colour: ink.accent }, now);
  y += 45 * k;
  rows.forEach((row, i) => {
    putRow(ctx, row, { x: X, y, size, line, p: part(now, 1000 + i * 700, 1100, linear) });
    y += line;
  });
  if (!day) return;
  const from = rows.length > 1 ? 2700 : 2200;
  const next = (i, text, style) => {
    const p = part(now, from + i * 260, 700);
    write(ctx, text, { x: X, colour: ink.text, alpha: p, y: y + (1 - p) * 10, ...style });
  };
  y += 9 * k;
  next(0, day.weekday, { face: FACES.italic, size: 21 * k, leading: 1.15 });
  y += 25 * k;
  next(1, String(day.day), { face: FACES.caps, size: 53 * k, leading: 1.06 });
  y += 56 * k;
  next(2, `${day.month} ${day.year}`.toUpperCase(), { face: FACES.caps, size: Math.max(11.5, 15 * k), track: 3.4 * k, leading: 1.3 });
}
