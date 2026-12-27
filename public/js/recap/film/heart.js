/**
 * The pixel heart of the ending, drawn here square by square. The three surprises fill it (opened.js),
 * it grows and glows, and then it shrinks to the foot of the wishes (wish.js).
 *
 *   heartArt({ empty })     the heart, 13 by 11 squares; empty: only its outline
 *   fillHeart(heart, share) fills an empty one from the bottom up, row by row (share 0..1)
 *   heartGlow()             the light close around it, to be laid behind it
 *
 * Both drawings are SVG strings for fromHTML(), to be put in a .rf-heart. Its size, colours and wide halo
 * are in scene-opened.css.
 */

/** o outline, # inside, l the light corner, d the darker lower edge. */
const SQUARES = [
  '..ooo...ooo..',
  '.oll#o.o###o.',
  'ol####o####do',
  'o##########do',
  'o##########do',
  '.od#######do.',
  '..od#####do..',
  '...od###do...',
  '....od#do....',
  '.....odo.....',
  '......o......',
];
const KIND = { o: 'line', '#': 'body', l: 'light', d: 'edge' };
/** One row after the other, not all at once. */
const ROW_MS = 70;

/** Neighbours of one kind become one rectangle, so no seams show between them at any size. */
function squares(line, y, kinds, attrs = (kind) => ` class="rf-heart__${KIND[kind]}"`) {
  return [...line.matchAll(/(.)\1*/g)]
    .filter(([, kind]) => kinds.includes(kind))
    .map((run) => `<rect${attrs(run[1])} x="${run.index}" y="${y}" width="${run[0].length}" height="1"/>`)
    .join('');
}

export function heartArt({ empty = false } = {}) {
  const outline = SQUARES.map((line, y) => squares(line, y, 'o')).join('');
  const inside = SQUARES.map((line, y) => squares(line, y, '#ld')).filter(Boolean)
    .map((row) => `<g class="rf-heart__row${empty ? '' : ' is-full'}">${row}</g>`).join('');
  return `<svg class="rf-heart__art" viewBox="0 0 13 11" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${inside}${outline}</svg>`;
}

export function fillHeart(heart, share) {
  const rows = [...heart.querySelectorAll('.rf-heart__row')].reverse();
  const already = rows.filter((row) => row.classList.contains('is-full')).length;
  rows.slice(already, Math.round(rows.length * share)).forEach((row, i) => {
    row.style.transitionDelay = `${i * ROW_MS}ms`;
    row.classList.add('is-full');
  });
}

let glows = 0; // two hearts can be on one page, so each blur has its own id

/** The blur is painted once, with the drawing: a CSS filter would be worked out again on every beat. */
export function heartGlow() {
  glows += 1;
  const shape = SQUARES.map((line, y) => squares(line.replace(/[^.]/g, 'o'), y, 'o', () => '')).join('');
  return `<svg class="rf-heart__glow" viewBox="-8 -8 29 27" aria-hidden="true" focusable="false">
    <filter id="rf-glow-${glows}" filterUnits="userSpaceOnUse" x="-8" y="-8" width="29" height="27" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2.7"/></filter>
    <g filter="url(#rf-glow-${glows})">${shape}</g>
  </svg>`;
}
