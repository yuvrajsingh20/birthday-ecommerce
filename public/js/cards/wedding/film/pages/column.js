/**
 * A page of text is a column of rows. It is set as large as its box allows, what is left over becomes space between
 * the rows, and then every piece of it is printed into a bitmap once: from there on a page costs a few drawImage()
 * calls a frame, however long its text is.
 *
 *   setColumn(box, rowsAt, { largest, smallest })   returns the pieces, each with its place on the picture
 *   columnSteps(…)          the same as a generator, which stops before every size it tries: the first words in a new size
 *                           take a slow phone long. finish(steps) goes through all of them at once
 *     rowsAt(k)   the rows at size k (1: as designed), null for one there is nothing for: its gap goes with it
 *       gap       the space above it
 *       h, tall   its height; how high it may become if there is room (a picture, the lines of a celebration)
 *       pieces    (h) => [{ w, h, print(ctx, x, y), pad, x, y, how, after }]
 *                 x, y    inside the row: from the box's left edge, and from the row's top
 *                 pad     how far it paints over its edges
 *                 how     the way it arrives, one of HOW in arrive.js
 *                 after   beats after the row's first piece (0). A row begins one beat after the last one ended
 *   row(piece, gap, more)   the usual row: one piece in the middle, or null without a piece
 *   need(rows)              how high these rows are together
 */

/** So much of the box stays free at its foot: the last line stands on it, and its g and y hang below. */
const FOOT = 8;
/** What a row that may grow takes of the space that is left over. */
const GROW = 0.62;
/** Gaps grow by at most this much; the rest of the space goes above and below the column. */
const STRETCH = 0.85;
/** A column looks centred when it stands a little above the middle. */
const ABOVE = 0.46;

export const row = (piece, gap, more = {}) => (piece ? { gap, h: piece.h, pieces: (h, box) => [{ ...piece, x: (box.w - piece.w) / 2, y: 0, ...more }] } : null);

export const need = (rows) => rows.reduce((sum, { h, gap }, i) => sum + h + (i ? gap : 0), 0);

export function* columnSteps(box, rowsAt, { largest = 1.2, smallest = 0.5 } = {}) {
  const at = (k) => rowsAt(k).filter(Boolean);
  const room = box.h - FOOT;
  let rows = at(largest);
  if (need(rows) > room) {
    let [low, high] = [smallest, largest];
    for (let i = 0; i < 6; i += 1) {
      yield;
      const k = (low + high) / 2;
      if (need(at(k)) > room) high = k; else low = k;
    }
    rows = at(low);
  }
  let left = Math.max(0, room - need(rows));
  const wish = rows.reduce((sum, { h, tall = h }) => sum + Math.max(0, tall - h), 0);
  const given = Math.min(wish, left * GROW);
  if (wish) rows = rows.map((one) => ({ ...one, h: one.h + (Math.max(0, (one.tall || one.h) - one.h) * given) / wish }));
  left -= given;
  const gaps = need(rows) - rows.reduce((sum, { h }) => sum + h, 0);
  const stretch = gaps ? Math.min(STRETCH, left / gaps) : 0;
  let y = box.y + (left - gaps * stretch) * ABOVE;
  let beat = 0;
  return rows.flatMap(({ gap, h, pieces }, i) => {
    if (i) y += gap * (1 + stretch);
    const here = pieces(h, box).map(({ x, after = 0, ...piece }) => ({ ...piece, x: box.x + x, y: y + piece.y, beat: beat + after }));
    y += h;
    beat = Math.max(...here.map((piece) => piece.beat)) + 1;
    return here;
  });
}

export function finish(steps) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export const setColumn = (...how) => finish(columnSteps(...how));
