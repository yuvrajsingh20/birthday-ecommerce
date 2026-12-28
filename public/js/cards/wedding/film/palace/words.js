/**
 * Words in the opening: rows one under the other, as large as wanted and smaller where they have to be.
 *
 *   stack(ctx, rows, { x, y, h, max, alpha })   the rows in the middle of a box: x is its middle, y its top. If they are
 *                                               higher than h, all of them get smaller together
 *     a row is     what write() of text.js wants, with its text
 *                  { names: [a, b], size, colour }   the two names: in one line, or in more if that would make them small
 *                  { rule: colour }                  a fine line with a diamond
 *     and gap      the room above it
 *
 * The faces come from the pages (type.js), so that figures and the "&" look the same before and behind the doors.
 */
import { write } from '../text.js';
import { TYPE, hindiSize } from '../pages/type.js';

/** Names that one line makes smaller than this part of the wanted size go into two; and from two into up to four. */
const [ONE_LINE, TWO_LINES] = [0.8, 0.62];
const LEADING = 1.12;

/** Script words and an italic "&" on one baseline. */
function inLine(ctx, words, size) {
  const space = size * 0.23;
  const parts = words.map((word) => {
    const how = word === '&' ? { face: TYPE.italic, size: size * 0.54, leading: 1 } : { face: TYPE.script, size: hindiSize(word, size), leading: 1 };
    return { word, how, w: write(ctx, word, { ...how, dry: true }).w };
  });
  return { parts, space, w: parts.reduce((sum, { w }) => sum + w, space * (words.length - 1)) };
}

/** 'Siddharth Raghavendra Iyer' as ['Siddharth', 'Raghavendra Iyer']: where both parts are as short as they can be. */
function halves(name) {
  const words = name.split(/\s+/);
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  const longest = ([a, b]) => Math.max(a.length, b.length);
  return cuts.length ? cuts.reduce((best, cut) => (longest(cut) < longest(best) ? cut : best)) : [name];
}

function namesBlock(ctx, { names: [one, two], size: wanted, colour }, k, max) {
  const size = wanted * k;
  const fit = (lines) => Math.min(1, ...lines.map((words) => max / inLine(ctx, words, size).w));
  const broken = () => { const first = halves(one); return [...first.slice(0, -1).map((words) => [words]), [first[first.length - 1], '&'], ...halves(two).map((words) => [words])]; };
  let lines = [[one, '&', two]];
  if (fit(lines) < ONE_LINE) lines = [[one, '&'], [two]];
  if (lines.length === 2 && fit(lines) < TWO_LINES && fit(broken()) > fit(lines)) lines = broken();
  const real = size * fit(lines);
  const tall = real * LEADING;
  return {
    h: tall * lines.length,
    draw(x, y, alpha) {
      lines.forEach((words, i) => {
        const { parts, space, w } = inLine(ctx, words, real);
        const base = y + tall * i + tall / 2 + real * 0.31;
        let left = x - w / 2;
        for (const { word, how, w: wide } of parts) {
          // write() wants the top of the line: its letters stand 0.81 sizes below it.
          write(ctx, word, { ...how, x: left, y: base - how.size * (/[\u0900-\u097F]/.test(word) ? 1.035 : 0.81), align: 'left', colour, alpha });
          left += wide + space;
        }
      });
    },
  };
}

function ruleBlock(ctx, { rule }, k, max) {
  const wide = Math.min(max, 118);
  return {
    h: 8 * k,
    draw(x, y, alpha) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.fillStyle = rule;
      ctx.translate(x, y + 4 * k);
      ctx.fillRect(-wide / 2, -0.4, wide / 2 - 9, 0.8);
      ctx.fillRect(9, -0.4, wide / 2 - 9, 0.8);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
      ctx.restore();
    },
  };
}

function textBlock(ctx, { gap, ...row }, k, max) {
  const how = { max, ...row, size: row.size * k, track: (row.track || 0) * k };
  return { h: write(ctx, row.text, { ...how, dry: true }).h, draw: (x, y, alpha) => write(ctx, row.text, { ...how, x, y, alpha }) };
}

export function stack(ctx, rows, { x, y, h, max, alpha = 1 }) {
  const wanted = rows.filter((row) => row.rule || row.names || row.text);
  const set = (k) => wanted.map((row, i) => ({ gap: i ? (row.gap || 0) * k : 0, ...(row.names ? namesBlock : row.rule ? ruleBlock : textBlock)(ctx, row, k, max) }));
  const tall = (blocks) => blocks.reduce((sum, block) => sum + block.gap + block.h, 0);
  let blocks = set(1);
  for (let k = 0.95; tall(blocks) > h && k > 0.5; k -= 0.05) blocks = set(k);
  let at = y + (h - tall(blocks)) / 2;
  for (const block of blocks) {
    at += block.gap;
    block.draw(x, at, alpha);
    at += block.h;
  }
}
