/**
 * The ornaments of the text pages (drawings for art.js): they are in every movie, whatever its style.
 *
 *   ornaments(colour)   { 'text-garland', 'text-thread', 'text-rule', 'text-posy' }
 *     text-garland   the ring of flowers around the couple's letters, as the two hang one around each other's neck
 *     text-thread    a string of flowers and mango leaves between two celebrations
 *     text-rule      the divider: a bud between two leaves, in gold, and two lines that run out
 *     text-posy      a few flowers for the foot of the photo's frame
 */
import { drawing } from '../art.js';
import { leaf, marigold, rose, jasmine, bud, mix } from './flowers.js';

const TAU = Math.PI * 2;
/** The ring's middle, and how far its flowers are from it. */
export const GARLAND = Object.freeze({ w: 184, h: 208, x: 92, y: 88, r: 69 });

const flower = (kind, colour) => (x, y, r, i) => {
  const [strong, warm] = colour.flowers;
  if (kind === 'm') return marigold(x, y, r, warm);
  if (kind === 'r') return rose(x, y, r, strong);
  return jasmine(x, y, r, { turn: i * 47 });
};

/** One side of the ring from the bottom to the top: what is strung there, and how large it is. */
const STRING = [
  ['r', 9.6], ['m', 8.4], ['m', 8], ['m', 7.7], ['j', 6.2], ['j', 5.9], ['j', 5.9], ['r', 7.4], ['m', 7.2], ['m', 7], ['j', 5.6], ['j', 5.5], ['r', 6.6],
  ['m', 6.6], ['m', 6.4], ['j', 5.3], ['j', 5.3], ['r', 6.1], ['m', 6.2],
];

function garland(colour) {
  const { x, y, r } = GARLAND;
  const back = [];
  const front = [];
  for (const side of [-1, 1]) {
    let along = 7.5; // from the bottom of the ring
    let last = 10;
    STRING.forEach(([kind, size], i) => {
      along += (last + size) * 0.82;
      last = size;
      const a = Math.PI / 2 + side * (along / r);
      const [px, py] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
      const tangent = (a * 360) / TAU + side * 90; // the way up along this side
      if (kind === 'r' && i < STRING.length - 2) {
        back.push(leaf(px, py, size * 2.9, tangent - side * 44, { wide: size * 0.42 }), leaf(px, py, size * 2.3, tangent + side * 40, { wide: size * 0.36 }));
      } else if (kind === 'j' && STRING[i - 1][0] !== 'j') {
        back.push(bud(px, py, size * 2.5, tangent - side * 58, colour.flowers[0]));
      }
      front.push(flower(kind, colour)(px, py, size, i));
    });
  }
  // What hangs from its foot: a short string of buds, and the threads of a tassel.
  const foot = y + r;
  const threads = [-4.4, -2.6, -0.9, 0.9, 2.6, 4.4].map((dx) => `<path d="M${x + dx * 0.4} ${foot + 27}Q${x + dx * 1.2} ${foot + 34} ${x + dx} ${foot + 44 - Math.abs(dx)}" fill="none" stroke="${dx < 0 ? colour.gold : colour.goldDeep}" stroke-width="1.1" stroke-linecap="round"/>`).join('');
  return drawing(GARLAND.w, GARLAND.h, `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${colour.goldDeep}" stroke-width="1.4"/>${back.join('')}`
    + `${leaf(x, foot, 25, 24, { wide: 4.4 })}${leaf(x, foot, 25, 156, { wide: 4.4 })}${leaf(x, foot, 20, 58, { wide: 3.8 })}${leaf(x, foot, 20, 122, { wide: 3.8 })}`
    + `${threads}${marigold(x, foot + 15, 5.6, colour.flowers[1])}${jasmine(x, foot + 23.5, 4.4, { turn: 18 })}<ellipse cx="${x}" cy="${foot + 28.4}" rx="2.6" ry="2" fill="${colour.gold}"/>`
    + `${front.join('')}${rose(x, foot, 12.5, colour.flowers[0])}`, { sharp: 1.25 });
}

function thread(colour) {
  const [w, h] = [300, 26];
  const n = 6; // swags
  const step = w / n;
  let string = `M0 5`;
  const hung = [];
  for (let i = 0; i < n; i += 1) {
    string += `Q${(i + 0.5) * step} 13 ${(i + 1) * step} 5`;
    const middle = (i + 0.5) * step;
    hung.push(leaf(middle - 1, 8, 12, 118, { wide: 2 }), leaf(middle + 1, 8, 12, 62, { wide: 2 }), leaf(middle, 8.5, 14, 90, { wide: 2.3 }), marigold(middle, 9, 4.4, colour.flowers[1]));
    if (i) hung.push(rose(i * step, 5.4, 3.7, colour.flowers[0]));
    for (const k of [0.17, 0.32, 0.68, 0.83]) hung.push(jasmine((i + k) * step, 5 + 16 * k * (1 - k), 2.7, { turn: i * 31 + k * 200 }));
  }
  return drawing(w, h, `<path d="${string}" fill="none" stroke="${colour.goldDeep}" stroke-width="0.8"/>${hung.join('')}`, { sharp: 1.15 });
}

function rule(colour) {
  const [w, h, x, y] = [150, 18, 75, 9];
  const { gold, goldDeep, goldPale } = colour;
  const tones = { dark: goldDeep, mid: gold, light: goldPale };
  const line = (side) => `<path d="M${x + side * 24} ${y - 0.75}L${x + side * 74} ${y}L${x + side * 24} ${y + 0.75}z" fill="${gold}"/><circle cx="${x + side * 21}" cy="${y}" r="1.5" fill="${goldDeep}"/>`;
  return drawing(w, h, `${line(-1)}${line(1)}${leaf(x - 2, y + 1.5, 15.5, 188, { wide: 3.1, tones })}${leaf(x + 2, y + 1.5, 15.5, -8, { wide: 3.1, tones })}`
    + `<path d="M${x} 1C${x + 4.6} ${y - 3.4} ${x + 4.6} ${y + 2.6} ${x} ${y + 5.6}C${x - 4.6} ${y + 2.6} ${x - 4.6} ${y - 3.4} ${x} 1z" fill="${colour.flowers[0]}"/>`
    + `<path d="M${x} 1C${x - 4.6} ${y - 3.4} ${x - 4.6} ${y + 2.6} ${x} ${y + 5.6}C${x - 1.7} ${y + 1.6} ${x - 1.7} ${y - 3} ${x} 1z" fill="${mix(colour.flowers[0], '#fff6e0', 0.36)}"/>`, { sharp: 1.25 });
}

function posy(colour) {
  const [w, h, x, y] = [92, 40, 46, 22];
  const [strong, warm] = colour.flowers;
  return drawing(w, h, `${leaf(x - 8, y, 34, 190, { wide: 5.4 })}${leaf(x + 8, y, 34, -10, { wide: 5.4 })}${leaf(x - 10, y + 3, 26, 162, { wide: 4.6 })}${leaf(x + 10, y + 3, 26, 18, { wide: 4.6 })}${bud(x - 12, y - 3, 21, 208, strong)}${bud(x + 12, y - 3, 21, -28, strong)}`
    + `${jasmine(x - 23, y + 1, 6.6, { turn: 12 })}${jasmine(x + 23, y + 1, 6.6, { turn: 50 })}${marigold(x - 12.5, y + 1.5, 9.4, warm)}${marigold(x + 12.5, y + 1.5, 9.4, warm)}${rose(x, y - 1.5, 12, strong)}`, { sharp: 1.15 });
}

export const ornaments = (colour) => ({ 'text-garland': garland(colour), 'text-thread': thread(colour), 'text-rule': rule(colour), 'text-posy': posy(colour) });
