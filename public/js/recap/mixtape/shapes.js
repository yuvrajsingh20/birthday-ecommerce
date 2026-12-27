/**
 * The page behind the mixtape maker's card: small hearts, sparkles, tapes and photos that drift a little.
 * Only decoration (.mt-shapes in css/recap/mixtape/maker.css).
 */
import { h, fromHTML } from '../../core/dom.js';

const DRAWINGS = {
  heart: '<svg viewBox=".8 .8 18.4 17.8" fill="currentColor"><path d="M10 18.6C4.8 14.6.8 11.2.8 6.5.8 3 3.1.8 5.8.8c1.8 0 3.3.9 4.2 2.5C10.9 1.7 12.4.8 14.2.8c2.7 0 5 2.2 5 5.7 0 4.7-4 8.1-9.2 12.1z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0Q14.9 9.1 24 12 14.9 14.9 12 24 9.1 14.9 0 12 9.1 9.1 12 0z"/></svg>',
  tape: '<svg viewBox="0 0 22 13.5" fill="none" stroke="currentColor" stroke-width=".95"><rect x=".5" y=".5" width="21" height="12.5" rx="2"/><circle cx="7.3" cy="5.4" r="1.9"/><circle cx="14.7" cy="5.4" r="1.9"/><path d="M5.3 13l1.5-3.2h8.4l1.5 3.2"/></svg>',
  photo: '<svg viewBox="0 0 22 26" fill="none" stroke="currentColor" stroke-width="1.4"><rect x=".7" y=".7" width="20.6" height="24.6" rx="2.3"/><path d="M4 4h14v13H4z" fill="currentColor" stroke="none" opacity=".24"/></svg>',
};

const LILAC = 'rgb(201, 167, 255)';
const BLUE = 'rgb(138, 208, 255)';
const MAUVE = 'rgb(176, 33, 122)';
const PINK = 'rgb(255, 111, 176)';

/** What, its colour, the place of its middle in % of the screen, its width in px, its turn in degrees. */
const WIDE = [
  ['photo', MAUVE, 29.9, 22, 23.5, 10],
  ['photo', PINK, 70.5, 17, 20.5, 9],
  ['photo', LILAC, 23.6, 35.4, 19.5, 13],
  ['photo', MAUVE, 66.3, 60.1, 22, 15],
  ['photo', PINK, 90.5, 73.4, 21.5, 3],
  ['tape', PINK, 79.2, 23.2, 20, -5],
  ['tape', BLUE, 90.1, 43.6, 21, 17],
  ['tape', LILAC, 32.7, 55, 22, 17],
  ['tape', MAUVE, 17.9, 56.8, 19, 28],
  ['tape', PINK, 95.4, 59.3, 18, 12],
  ['heart', LILAC, 94.9, 16.1, 16.5, 5],
  ['heart', BLUE, 77.8, 35.1, 17.5, 10],
  ['heart', LILAC, 65.7, 39.9, 17, -5],
  ['heart', MAUVE, 9, 59.8, 15.5, -2],
  ['heart', PINK, 82.6, 57.4, 17, 16],
  ['heart', MAUVE, 11.2, 78, 17, -10],
  ['heart', BLUE, 77.6, 82.8, 16, 20],
  ['spark', LILAC, 4.5, 21.5, 19, 17],
  ['spark', LILAC, 15.6, 23.3, 20, 0],
  ['spark', PINK, 11.4, 33.1, 15.5, -12],
  ['spark', PINK, 55.6, 63.2, 16, 0],
  ['spark', MAUVE, 24.9, 82.5, 19.5, -3],
  ['spark', BLUE, 40.1, 80.4, 17.5, 15],
  ['spark', LILAC, 47.6, 77.5, 16.5, 10],
  ['spark', PINK, 61.4, 83.2, 17.5, -12],
  // behind the card: seen while it comes in, and under a short one
  ['spark', BLUE, 42.3, 55.7, 16, 6],
  ['heart', PINK, 41, 31, 17, -8],
  ['photo', LILAC, 48, 21, 20, 6],
  ['tape', BLUE, 57, 35, 21, -9],
  ['heart', LILAC, 52, 49, 16, 12],
  ['spark', MAUVE, 38.5, 43, 18, 0],
  ['tape', MAUVE, 61, 26, 19, 14],
  ['photo', BLUE, 59, 52, 21, -7],
];
const PHONE = [
  ['spark', LILAC, 26.2, 66.5, 17, -12],
  ['spark', BLUE, 40.8, 70.5, 13.5, 0],
  ['heart', MAUVE, 81.3, 69.3, 15, 8],
  ['heart', BLUE, 71.3, 80.4, 16.5, 2],
  ['heart', LILAC, 35.4, 81.7, 14, -3],
  ['spark', LILAC, 70.8, 57.1, 13, 10],
  ['photo', PINK, 33.8, 54.5, 19, 10],
  ['heart', PINK, 60, 29, 15, -6],
  ['tape', LILAC, 24, 38, 20, 14],
  ['photo', MAUVE, 76, 22, 20, 8],
];

function shape([what, color, x, y, width, turn], i) {
  const el = fromHTML(DRAWINGS[what]);
  const seconds = 7 + ((i * 5) % 6); // each at its own pace, 7 to 12 s, and already on its way
  Object.assign(el.style, {
    left: `calc(${x}% - ${width / 2}px)`,
    top: `calc(${y}% - ${width / 2}px)`,
    width: `${width}px`,
    color,
    animationDuration: `${seconds}s`,
    animationDelay: `${-((i * 3.7) % seconds)}s`,
  });
  el.style.setProperty('--turn', `${turn}deg`);
  return el;
}

/** Puts them behind everything else on the page. The sheet shows one of the two groups. */
export function drawShapes() {
  document.body.prepend(h('div', { class: 'mt-shapes', attrs: { 'aria-hidden': 'true' } },
    h('div', { class: 'mt-shapes__wide' }, WIDE.map(shape)),
    h('div', { class: 'mt-shapes__phone' }, PHONE.map(shape))));
}
