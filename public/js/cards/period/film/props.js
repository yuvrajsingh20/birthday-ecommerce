/**
 * What the bottle wears, holds and lets off in each of its states (bottle.js). Each is a piece like the bottle's own:
 *   PROPS[name](c) => { shapes, art, cls, at }    c: the bottle's colours
 *     shapes   what gets the outline, the rim and the shadow: [[path, width of a line or 0, transform]]
 *     art      its colours, drawn over the outline
 *     at       'back' behind the bottle, 'front' over its arms; otherwise over its body and under its arms
 * INK is the film's outline colour, HEART its small heart, 18 wide around (0, 0), PAW a mitten that points up.
 */
export const INK = '#2b1023';
export const HEART = 'M0 6C-9-1-8-8-3.4-8Q0-8 0-4Q0-8 3.4-8C8-8 9-1 0 6Z';

const PAPER = '#fffdf7';
const PAPER_SHADE = '#e6dcd2';

const FORK = 'M-97 140L-97 84';
const FORK_HEAD = 'M-110 50L-110 68Q-110 82-97 82Q-84 82-84 68L-84 50M-97 50L-97 80';
const SPOON = 'M97 140L97 84';
const SPOON_BOWL = 'M97 38C109 38 113 52 111 64C109 76 103 84 97 84C91 84 85 76 83 64C81 52 85 38 97 38Z';
const CROWN = 'M-32 48L-38 10L-19 26L0-2L19 26L38 10L32 48Q0 55-32 48Z';
const CAPE = 'M-36 90C-86 98-106 178-110 252Q-54 268 0 262Q54 268 110 252C106 178 86 98 36 90Z';
const FUR = 'M-110 244Q-98 236-86 248Q-72 240-59 253Q-45 244-31 255Q-14 246 0 256Q14 246 31 255Q45 244 59 253Q72 240 86 248Q98 236 110 244Q116 258 106 262Q54 275 0 271Q-54 275-106 262Q-116 258-110 244Z';
const RUFF = 'M-39 76Q-52 78-49 88Q-46 99-33 97Q-24 106-12 101Q0 110 12 101Q24 106 33 97Q46 99 49 88Q52 78 39 76Q0 86-39 76Z';
const CUP = 'M78 112L112 112L108 136Q106 143 99 143L91 143Q84 143 82 136Z';
const CUP_EAR = 'M111 118Q120 118 118 126Q116 133 109 131';
const CUP_STEAM = 'M95 99C88 92 102 86 95 77';
const CAP = 'M-37 46C-40 10-16-15 16-12C54-8 76 18 84 56C74 44 58 37 36 46Q0 54-37 46Z';
const CAP_BAND = 'M-38 40Q0 52 38 40Q44 42 43 50Q42 58 36 59Q0 68-36 59Q-42 58-43 50Q-44 42-38 40Z';
const POMPOM = 'M74 68A12 12 0 1 1 98 68A12 12 0 1 1 74 68Z';
const BLANKET = 'M-94 212Q-72 200-46 208Q0 218 46 208Q72 200 94 212Q104 244 102 274Q50 284 0 280Q-50 284-102 274Q-104 244-94 212Z';
const FOLD = 'Q-72 200-46 208Q0 218 46 208Q72 200 94 212L97 227Q74 216 46 224Q0 234-46 224Q-74 216-97 227Z';
const PUDDLE = 'M-88 276Q-94 264-70 265Q-44 257 0 261Q48 256 70 265Q96 264 90 276Q82 285 0 284Q-80 286-88 276Z';
const CURL = 'M2 5C-15-5 13-16-2-29';
const PUFF = 'M0 0C-3-9 6-15 12-11C15-20 30-20 32-10C41-13 48-3 41 4C46 13 34 20 27 14C21 22 9 19 9 11C2 12-3 6 0 0Z';
export const PAW = 'M-12 4C-15-8-13-20 0-20C13-20 15-8 12 4Z';
const BIG_Z = 'M90 16L106 16L90 34L106 34';
const SMALL_Z = 'M104-12L115-12L104 0L115 0';

const drawn = (d, colour, width, move = '') => `<path d="${d}"${move && ` transform="${move}"`} fill="none" stroke="${colour}" stroke-width="${width}"/>`;
const filled = (d, colour, move = '') => `<path d="${d}"${move && ` transform="${move}"`} fill="${colour}"/>`;
const steel = (d) => drawn(d, '#c3ced9', 7) + drawn(d, '#f6fafc', 2.6, 'translate(-1.6 0)');
/** An outline inside a piece, where one part of it lies over another. */
const edge = (d) => drawn(d, INK, 8);

export const PROPS = {
  steam: () => {
    const at = ['translate(-45 28)', 'translate(45 28) scale(-1 1)'];
    return { cls: 'pc-b__steam', at: 'back', shapes: at.map((move) => [CURL, 6, move]), art: at.map((move) => drawn(CURL, '#fff', 6, move)).join('') };
  },
  jets: () => {
    const at = ['translate(36 26) rotate(-24)', 'translate(-36 26) scale(-1 1) rotate(-24)'];
    return { cls: 'pc-b__steam', at: 'back', shapes: at.map((move) => [PUFF, 0, move]), art: at.map((move) => filled(PUFF, PAPER, move)).join('') };
  },
  tears: () => ({
    cls: 'pc-b__tears',
    at: 'front',
    shapes: [],
    art: ['M-35 150C-40 164-43 178-42 194', 'M35 150C40 164 43 178 42 194'].map((d) => drawn(d, INK, 15) + drawn(d, '#7cc6f2', 9) + drawn(d, '#d9f0fd', 2.6, 'translate(-1.6 2)')).join(''),
  }),
  puddle: () => ({ at: 'back', shapes: [[PUDDLE]], art: filled(PUDDLE, '#7cc6f2') + drawn('M-76 273Q-70 270-60 271', '#d9f0fd', 4) }),
  fork: () => ({ at: 'back', shapes: [[FORK, 7], [FORK_HEAD, 7]], art: steel(FORK) + steel(FORK_HEAD) }),
  spoon: () => ({ at: 'back', shapes: [[SPOON, 7], [SPOON_BOWL]], art: steel(SPOON) + filled(SPOON_BOWL, '#c3ced9') + drawn('M92 47C88 54 89 63 91 70', '#f6fafc', 5) }),
  cape: () => ({
    at: 'back',
    shapes: [[CAPE], [FUR]],
    art: filled(CAPE, '#d9294b') + filled('M36 90C86 98 106 178 110 252L80 258C84 190 68 120 36 90Z', '#a5163a')
      + edge(FUR) + filled(FUR, PAPER) + drawn('M-92 256L-92 259M-62 262L-62 265M62 262L62 265M92 256L92 259', INK, 5),
  }),
  ruff: () => ({ shapes: [[RUFF]], art: filled(RUFF, PAPER) + filled('M49 88Q46 99 33 97Q24 106 12 101Q6 106-2 105Q12 102 24 96Q40 92 48 82Z', PAPER_SHADE) + drawn('M-28 87L-28 90M-4 92L-4 95M20 89L20 92', INK, 4.5) }),
  crown: () => ({
    shapes: [[CROWN]],
    art: filled(CROWN, '#ffdc55') + filled('M38 10L32 48Q22 51 8 52Q20 42 19 26Z', '#eeb62b') + drawn('M-30 17L-27 36', '#fff3b8', 4)
      + '<circle cx="0" cy="36" r="6" fill="#d9294b"/><circle cx="-19" cy="38" r="4" fill="#4a8fd6"/><circle cx="19" cy="38" r="4" fill="#4a8fd6"/><circle cx="-1.6" cy="34" r="1.8" fill="#ffb3c0"/>',
  }),
  cup: () => ({
    at: 'back',
    shapes: [[CUP_EAR, 5], [CUP], [CUP_STEAM, 5]],
    art: drawn(CUP_EAR, PAPER, 5) + edge(CUP) + filled(CUP, PAPER) + filled('M112 112L108 136Q106 143 99 143L93 143Q102 132 102 112Z', PAPER_SHADE) + drawn('M80 121L110 121', '#4a8fd6', 4) + drawn(CUP_STEAM, '#fff', 5),
  }),
  cap: () => ({
    at: 'front',
    shapes: [[CAP], [CAP_BAND], [POMPOM]],
    art: filled(CAP, '#6fb6ee') + filled('M16-12C54-8 76 18 84 56C74 44 58 37 36 46C50 24 40 0 16-12Z', '#4a8fd6') + drawn('M-26 28C-24 10-13-2 1-4', '#c9e6fb', 5)
      + edge(POMPOM) + filled(POMPOM, PAPER) + edge(CAP_BAND) + filled(CAP_BAND, PAPER) + filled('M38 40Q44 42 43 50Q42 58 36 59Q16 64 0 63Q30 56 38 40Z', PAPER_SHADE),
  }),
  blanket: (c) => ({
    at: 'front',
    shapes: [[BLANKET]],
    art: filled(BLANKET, '#ff9db5') + filled('M94 212Q104 244 102 274Q50 284 0 280Q60 272 74 250Q84 230 80 206Z', '#f27f9d')
      + filled(`M-94 212${FOLD}`, PAPER) + drawn('M-97 227Q-74 216-46 224Q0 234 46 224Q74 216 97 227', INK, 4)
      + [[-66, 248], [-24, 258], [20, 256], [62, 246]].map(([x, y]) => filled(HEART, PAPER, `translate(${x} ${y}) scale(1.2)`)).join('')
      + [-1, 1].map((side) => { const move = `translate(${side * 44} 209) scale(${side} 1) rotate(180)`; return `<g transform="${move}"><path d="${PAW}" fill="${INK}" stroke="${INK}" stroke-width="9"/>${filled(PAW, c.rubber)}${drawn('M-5-6L-5-13M5-6L5-13', c.deep, 3)}</g>`; }).join(''),
  }),
  zzz: () => ({ cls: 'pc-b__zzz', at: 'front', shapes: [[BIG_Z, 6], [SMALL_Z, 5]], art: drawn(BIG_Z, PAPER, 6) + drawn(SMALL_Z, PAPER, 5) }),
};
