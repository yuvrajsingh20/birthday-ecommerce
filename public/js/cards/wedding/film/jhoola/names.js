/**
 * The two names in script, with a small "&" of another face between them, as on the pages. They stand in one row. Long
 * ones stand in two, if they are clearly larger then and what is around them doesn't get too small.
 *
 *   setNames(ctx, names, { wide, high, size, rest, ink, and })
 *     wide, high   the room they have
 *     size    as large as this; rest: how much of the height everything else needs that stands with them. If there is
 *             not enough of it, all of that gets smaller: k times
 *     ink     their colour; and: the colour of the "&"
 *   returns { rows, size, line, k }   line: the height of a row
 *   putRow(ctx, row, { x, y, size, line, p })   one of these rows around x. y: its top. p: 0..1, how much is written
 */
import { FACES, write } from '../text.js';

const SPACE = 0.2; // on both sides of the "&", in sizes
const LINE = 1.12;
const SOFT = 46; // the edge while it is written
const [ENOUGH, CLEARLY] = [0.7, 1.1]; // one row is large enough at so much of the size; so much better two have to be

/** Hindi letters fill their line, script doesn't: next to each other they look alike at this size. */
const own = ({ text, face }, size) => (face === FACES.italic || /[\u0900-\u097F]/.test(text) ? size * 0.72 : size);

function measure(ctx, row, size) {
  const widths = row.map((piece) => write(ctx, piece.text, { face: piece.face, size: own(piece, size), dry: true }).w);
  return { widths, w: widths.reduce((sum, w) => sum + w, 0) + (row.length - 1) * SPACE * size };
}

export function setNames(ctx, [first, second], { wide, high, size, rest = 0, ink, and }) {
  const [a, b, c] = [{ text: first, face: FACES.script, colour: ink }, { text: '&', face: FACES.italic, colour: and }, { text: second, face: FACES.script, colour: ink }];
  const set = (rows) => {
    const widest = Math.min(...rows.map((row) => (size * wide) / measure(ctx, row, size).w)); // the size that fills the width
    const k = Math.min(1, high / (rest + rows.length * LINE * size));
    if (size * k <= widest) return { rows, size: size * k, line: size * k * LINE, k };
    const line = widest * LINE; // they are narrow and low: there is more room for all the rest
    // Something of that room stays empty: the names are still the main thing.
    return { rows, size: widest, line, k: Math.min(0.62 + 0.38 * (widest / size), (high - rows.length * line) / (rest || 1)) };
  };
  const [one, two] = [set([[a, b, c]]), set([[a], [b, c]])];
  const good = (way) => way.size * (rest ? way.k : 1);
  return one.size < size * ENOUGH && good(two) > good(one) * CLEARLY ? two : one;
}

export function putRow(ctx, row, { x, y, size, line, p = 1 }) {
  if (p <= 0) return;
  const { widths, w } = measure(ctx, row, size);
  const edge = x - w / 2 - 12 + (w + 24 + SOFT) * p;
  let left = x - w / 2;
  row.forEach((piece, i) => {
    const wide = own(piece, size);
    let ink = piece.colour;
    if (p < 1) {
      ink = ctx.createLinearGradient(edge - SOFT, 0, edge, 0);
      ink.addColorStop(0, piece.colour);
      ink.addColorStop(1, `${piece.colour}00`);
    }
    // text.js centres a line by its size: all of them come down to the baseline of the largest.
    write(ctx, piece.text, { x: left, y: y + (size - wide) * 0.31, face: piece.face, size: wide, leading: line / wide, align: 'left', colour: ink });
    left += widths[i] + SPACE * size;
  });
}
