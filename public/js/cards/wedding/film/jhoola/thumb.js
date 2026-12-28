/**
 * thumb(colour): the style as a tiny picture for the maker, the arch and the two on the swing. SVG markup, 72 x 96, in
 * flat tones and without ids: several of them stand in one page.
 */
import { opening, scallops } from './arch.js';
import { brush, mix, paint, pen, short } from './shapes.js';

const STONE = ['#f5e8d8', '#dcc1a6', '#a9825f'];
const WOOD = ['#a87648', '#7f5431'];
const COAT = ['#f0e2c2', '#cdb384'];
const HAIR = '#2b1a17';
const POINTS = scallops({ mid: 36, half: 28, spring: 37, rise: 25, n: 7 });
const edge = (k) => opening(POINTS, { mid: 36, half: 36 - POINTS[0].x, bottom: 97, eye: 52, k }); // the pillars go straight down from its foot

const dot = (x, y, r, tone) => `<circle cx="${short(x)}" cy="${short(y)}" r="${r}" fill="${tone}"/>`;

/** In the units of the large drawing (swing.js), with as little as a silhouette needs. */
const couple = (c) => [
  pen('#c39a55', 9, '14,-250 14,210'), pen('#c39a55', 9, '296,-250 296,210'),
  ...[0, 1, 2, 3, 4].flatMap((i) => [dot(14, i * 62 - 130, 12, c.flowers[1]), dot(296, i * 62 - 130, 12, c.flowers[1])]),
  paint(c.deep, '84,300! 102,300! 102,330 92,338 82,330'), paint(c.deep, '107,300! 125,300! 125,333 115,341 105,333'),
  paint('#c58e67', '158,104 190,104 214,128 214,150! 160,150!'), paint(c.deep, '158,140! 214,134! 218,170! 160,170!'),
  paint(c.main, '172,166! 216,166! 246,190 272,220 286,266 300,346! 126,346! 140,250 150,200'),
  paint(c.gold, '129,322! 298,322! 299,333! 127.5,333!'),
  paint(COAT[0], '107,86! 69,100 62,114 75,150 74,190 61,222 57,297! 153,297! 153,214 152,165 168,118 160,98 130,86!'),
  paint(COAT[1], '118,100! 158,98 168,118 152,165 153,214 153,297! 106,297! 114,200!', 'opacity=".55"'),
  paint(WOOD[1], '2,206! 308,206! 308,230! 2,230!'),
  paint(COAT[0], '82,97! 56,109 32,143! 21,118! 5,124! 14,158 28,179 52,160 78,128!'), dot(13, 113, 10, '#a56e48'),
  paint(HAIR, '163,65 186,75 191,92 184,110 165,112 150,94 152,76'), brush(HAIR, [18, 17, 7], '180,106 190,140 193,172 190,212 183,246'),
  paint(mix(c.bright, c.main, 0.25), '164,66! 186,68 200,84 209,106 234,124 252,150 264,190 284,244 306,316! 236,327! 224,250 212,190 204,138 190,98'),
  paint(COAT[1], '150,94! 172,115 180,153 215,168! 214,187! 172,179 152,150!'), dot(224, 178, 10, '#a56e48'),
  paint(HAIR, '99,56! 140,56! 136,75 119,79 103,75'), paint('#a56e48', '107,76! 131,76! 134,90! 104,90!'),
  paint(mix(c.main, c.bright, 0.35), '88,56 96,31 121,19 145,31 152,55 135,71 104,72'), paint(c.bright, '110,26! 97,4! 126,1! 121,26!'),
  pen(c.deep, 4, '96,58 120,52 148,36'), pen(c.deep, 4, '92,46 116,34 140,28'),
  paint(c.bright, '100,64! 117,66! 106,146 102,208! 79,206! 87,110'),
].join('');

/** Bougainvillea over a shoulder of the arch. side: -1 left, 1 right. */
const BLOOMS = [[21, 9.5], [25, 8], [27.5, 11.5], [30, 9], [31.5, 13], [28, 15], [33.5, 17], [30, 19], [34.5, 21.5], [31, 24], [33.5, 27], [30.5, 29], [34.5, 32], [32, 35.5], [34.5, 39], [33, 43], [35, 47]];
const bough = (c, side) => BLOOMS.map(([out, y], i) => {
  const [x, tone] = [36 + side * out, [c.flowers[0], mix(c.flowers[0], '#4a0a2a', 0.3), mix(c.flowers[0], '#fff4ee', 0.35)][(i * 2) % 3]];
  return `${i % 4 === 1 ? dot(x - side * 2.2, y + 1.6, 1.7, '#7f9a5c') : ''}${dot(x, y, i % 2 ? 1.9 : 2.3, tone)}`;
}).join('');

const pot = (c, x, tone) => `${dot(x - 3.4, 82, 2.6, tone)}${dot(x + 3.4, 82.5, 2.6, tone)}${dot(x, 80, 3, tone)}${paint(c.gold, `${x - 3},84! ${x + 3},84! ${x + 5.6},89 ${x + 2.6},94! ${x - 2.6},94! ${x - 5.6},89`)}`;

export const thumb = (c) => `<svg viewBox="0 0 72 96" aria-hidden="true"><path d="M0 0H72V96H0z" fill="#cfe2e9"/><path d="M0 34C20 30 40 38 72 32V70H0z" fill="#e3edef"/><path d="M0 60C14 53 24 55 36 58C48 61 58 54 72 57V66H0z" fill="#b7cdd3"/><path d="M0 63H72V80H0z" fill="#cadde1"/>
  <path d="M0 79H72V96H0z" fill="#ead6bf"/><path d="M6 69.5H66M6 79H66" stroke="${WOOD[0]}" stroke-width="2"/><path d="M12 70V79M18 70V79M24 70V79M48 70V79M54 70V79M60 70V79" stroke="${WOOD[0]}" stroke-width="2.2"/>
  <g transform="translate(12.9 35) scale(.149)">${couple(c)}</g>
  <path fill-rule="evenodd" d="M0-1H72V97H0z${edge(0.95)}z" fill="${STONE[2]}"/><path fill-rule="evenodd" d="M0-1H72V97H0z${edge(1)}z" fill="${STONE[0]}"/><path d="${edge(1.07)}" fill="none" stroke="${STONE[1]}" stroke-width="1"/>
  ${[2, 3, 4, 5].map((i) => dot(POINTS[i].x, POINTS[i].y + 1.6, 1.7, c.flowers[1]) + dot(POINTS[i].x, POINTS[i].y + 4.6, 1.7, c.flowers[1])).join('')}${bough(c, -1)}${bough(c, 1)}${pot(c, 7, c.flowers[0])}${pot(c, 65, c.flowers[1])}</svg>`;
