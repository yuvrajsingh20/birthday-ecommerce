/** Posters of being on the way: the sea, a night train, a hill road and an umbrella in the rain (kit.js is the hand). */
import { INK, ball, clipped, dab, disc, group, line, many, oval, path, rain, rect, seeded, stroke, toDown, toUp } from './kit.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** A deck chair from behind, its feet at 0, 0. */
const deckChair = (id, a, b, hat = '') => {
  const cloth = 'M-22 -96L22 -96L19 -26Q0 -11 -19 -26z';
  return [
    path('M-20 2L22 2L50 34L4 34z', '#c9674f'),
    line('M-18 -28L-25 9M18 -28L25 9', INK.black, 3.4),
    clipped(id, cloth,
      rect(-24, -100, 48, 90, b),
      many([-24, -10, 4, 18], (x) => rect(x, -100, 7, 90, a)),
      path('M-24 -34Q0 -18 24 -34V-8H-24z', INK.black, { opacity: 0.22 })),
    line('M-25 -103L-20 6M25 -103L20 6', INK.black, 3.8),
    line('M-27 -96H27', INK.black, 5),
    hat,
  ].join('');
};

/** Two chairs, one sun. */
export function sea({ x, w }) {
  const next = seeded(5);
  const end = x + w;
  const beach = (y) => path(`M${x} ${y + 6}C-200 ${y - 6} -90 ${y + 12} 16 ${y}S150 ${y - 8} 236 ${y + 2}S420 ${y + 10} ${end} ${y - 2}V360H${x}z`, y < 298 ? INK.cream : INK.rose);
  return [
    rect(x, 0, w, 210, INK.marigold),
    dab(3, INK.tomato, [x, 0, w, 200], 1500, toUp(3)),
    disc(122, 178, 66, INK.cream),
    ball(9, INK.rose, 122, 178, 66, 420),
    rect(x, 200, w, 110, INK.teal),
    dab(4, INK.night, [x, 200, w, 100], 900, toUp(2.4)),
    many([[206, 118], [215, 92], [224, 106], [233, 70], [242, 82], [252, 46], [262, 58], [273, 30]], ([y, long]) => stroke(122 + (next() - 0.5) * 10, y, long, 3.6, INK.cream)),
    many(range(Math.round(w / 34)), () => stroke(x + next() * w, 208 + next() * 78, 18 + next() * 34, 1.6, INK.mint)),
    beach(294), beach(301),
    dab(6, INK.tomato, [x, 306, w, 54], 420, toDown(2)),
    line('M36 118q6 -7 11 0q6 -7 12 -1M62 100q5 -5 9 0q5 -5 9 -1', INK.black, 2.2),
    group('translate(82 332) rotate(-2)', deckChair('a', INK.tomato, INK.cream)),
    group('translate(160 334) rotate(2)', deckChair('b', INK.teal, INK.cream, [
      oval(24, -104, 17, 5.4, INK.cream),
      path('M14 -105C14 -117 34 -117 34 -105z', INK.cream),
      path('M14 -107H34V-104Q24 -101 14 -104z', INK.wine),
    ].join(''))),
  ].join('');
}

/** A train with its lights on, over a viaduct. */
export function train({ x, w }) {
  const next = seeded(11);
  const end = x + w;
  const piers = range(Math.ceil(w / 57) + 1).map((i) => Math.floor(x / 57) * 57 + 12 + i * 57);
  const coach = (at) => [
    path(`M${at} 219V191Q${at} 184 ${at + 7} 184H${at + 81}Q${at + 88} 184 ${at + 88} 191V219z`, INK.tomato),
    path(`M${at} 192V191Q${at} 184 ${at + 7} 184H${at + 81}Q${at + 88} 184 ${at + 88} 191V192z`, INK.wine),
    rect(at, 210, 88, 3.4, INK.cream),
    many(range(6), (i) => rect(at + 7 + i * 12.6, 195, 9, 11, INK.marigold, 1.5)),
    many([12, 24, 64, 76], (d) => disc(at + d, 221, 4, INK.black)),
  ].join('');
  return [
    rect(x, 0, w, 360, INK.night),
    dab(12, INK.black, [x, 0, w, 210], 1500, toUp(2)),
    many(range(Math.round(w / 6)), () => disc(x + next() * w, next() * 165, next() > 0.8 ? 1.5 : 0.8, INK.cream)),
    disc(172, 128, 35, INK.cream),
    ball(13, INK.rose, 172, 128, 35, 260),
    path(`M${x} 232C-250 190 -190 214 -120 196S-20 160 40 192S140 150 196 178S330 214 400 176S520 200 ${end} 180V360H${x}z`, INK.plum),
    dab(14, INK.black, [x, 176, w, 100], 500, toDown(1.6)),
    path(`M${x} 300C-220 270 -120 296 -30 272S90 290 150 268S300 292 380 266S500 284 ${end} 268V360H${x}z`, INK.teal),
    dab(17, INK.night, [x, 270, w, 70], 600, toDown(1.4)),
    path(`M${x} 224H${end}V340H${x}z${many(piers, (p) => `M${p + 8} 340V272A20.5 22 0 0 1 ${p + 49} 272V340z`)}`, INK.wine, { 'fill-rule': 'evenodd' }),
    many(piers, (p) => rect(p - 8, 240, 5, 100, INK.tomato, 0, { opacity: 0.55 })),
    dab(15, INK.black, [x, 227, w, 24], 520, toUp(1.4)),
    rect(x, 222, w, 6, INK.rose),
    rect(x, 336, w, 24, INK.black),
    many([[162, 40], [150, 30], [176, 24]], ([at, long], i) => stroke(at, 342 + i * 6, long, 2, INK.cream)),
    many([20, 46, 84, 110, 214, 236, -40, -90, -180, 300, 360, 430], (at, i) => stroke(at, 341 + (i % 3) * 6, 14, 1.6, INK.marigold)),
    many(range(Math.ceil(w / 92) + 1), (i) => coach(44 + (Math.floor((x - 44) / 92) + i) * 92)),
    // two heads at one window
    path('M77.6 206v-3.4a2.4 2.4 0 1 1 4.4 0v3.4M82.2 206v-4.2a2.3 2.3 0 1 1 4 0v4.2', INK.black),
  ].join('');
}

/** Bends all the way up. */
export function road({ x, w }) {
  const end = x + w;
  const pine = (at, y, s) => group(`translate(${at} ${y}) scale(${s})`, path('M0 -34l7 13h-3l7 12h-4l7 13h-28l7 -13h-4l7 -12h-3z', INK.black));
  return [
    rect(x, 0, w, 360, INK.marigold),
    dab(21, INK.tomato, [x, 0, w, 180], 1500, toUp(3)),
    group('translate(0 24)',
      disc(70, 92, 27, INK.cream),
      ball(22, INK.rose, 70, 92, 27, 150),
      path(`M${x} 168L-250 118L-190 150L-120 96L-60 140L12 98L58 136L128 74L186 122L236 92L300 140L372 86L450 142L520 104L${end} 138V360H${x}z`, INK.mint),
      path('M128 74L146 89L134 92L141 101L124 96L112 102L118 90L108 92zM12 98L26 110L14 111L4 118L2 108z', INK.cream),
      dab(23, INK.teal, [x, 96, w, 110], 900, toDown(2.2)),
      path(`M${x} 214C-240 170 -160 196 -90 172S-10 150 60 176S150 128 216 160S360 196 430 160S540 186 ${end} 170V360H${x}z`, INK.teal),
      dab(24, INK.night, [x, 190, w, 140], 1100, toDown(1.8)),
      path('M150 152C162 160 196 160 200 168C204 177 150 176 112 184C82 190 84 202 108 206C150 212 204 208 212 224C219 240 120 236 74 250C34 262 44 282 88 290C140 299 206 300 214 322C219 338 190 352 168 360H60C110 350 150 338 146 326C140 312 60 316 22 296C-10 278 10 246 56 234C100 223 176 228 176 220C174 213 116 218 84 210C54 202 62 182 104 175C140 169 178 172 178 168C178 164 152 160 146 156z', INK.cream),
      dab(25, INK.rose, [20, 280, 200, 80], 170, toDown(1.4)),
      path(`M${x} 322C-240 300 -120 330 -40 312C-14 306 6 314 30 322C76 336 120 328 128 332C138 338 108 350 60 360H${x}z`, INK.night),
      path(`M${end} 300C480 280 360 296 270 286C240 283 232 304 226 326C221 342 196 352 176 360H${end}z`, INK.night),
      many([[-20, 322, 1.5], [6, 330, 1.1], [246, 306, 1.6], [272, 314, 1.2], [222, 340, 1], [-70, 326, 1.3], [330, 310, 1.5], [420, 304, 1.2], [-160, 330, 1.4], [500, 300, 1.4], [-250, 326, 1.2], [196, 150, 0.45], [208, 154, 0.55], [34, 164, 0.5], [22, 168, 0.6]], (tree) => pine(...tree)),
      // the bus, with somebody's whole flat on its roof
      rect(111, 226, 44, 24, INK.tomato, 4),
      rect(111, 239, 44, 4, INK.cream),
      many([116, 125, 134, 143], (at) => rect(at, 230, 7, 7, INK.night, 1)),
      disc(121, 251, 4.4, INK.black), disc(145, 251, 4.4, INK.black),
      line('M116 224.5H150', INK.black, 2.4),
      rect(120, 217, 11, 7, INK.wine, 1), rect(133, 219, 9, 5, INK.teal, 1),
      // a milestone
      path('M22 360V322A15 15 0 0 1 52 322V360z', INK.cream),
      path('M22 328V322A15 15 0 0 1 52 322V328z', INK.tomato),
      path('M45 360V313A15 15 0 0 1 52 322V360z', INK.black, { opacity: 0.28 }),
      line('M29 338h13M29 345h8', INK.night, 2.2)),
  ].join('');
}

/** Two people, one umbrella. */
export function umbrella({ x, w }) {
  const rim = 'Q191 160 168 176Q144 160 120 178Q96 160 72 176Q49 160 26 178';
  const boot = (at, y, fill) => path(`M${at} ${y - 34}h17v24c4 3 12 3 13 10h-30z`, fill);
  return [
    rect(x, 0, w, 360, INK.teal),
    dab(31, INK.night, [x, 0, w, 306], 2000, toUp(2)),
    rain(32, INK.mint, [x, -10, w, 310], 90),
    rect(x, 306, w, 54, INK.night),
    dab(33, INK.black, [x, 306, w, 54], 500, toDown(1.4)),
    many([[-250, 338, 60], [-120, 326, 44], [330, 334, 60], [470, 324, 50]], ([at, y, long]) => stroke(at, y, long, 2, INK.mint)),
    group('translate(16 48) scale(0.865)',
      // the puddle
      oval(122, 336, 92, 14, INK.mint), oval(122, 337, 82, 11, INK.teal),
      many([[104, 336, 60], [150, 341, 40], [84, 342, 30]], ([at, y, long]) => stroke(at, y, long, 1.6, INK.cream)),
      // legs and boots
      rect(83, 250, 11, 60, INK.black), rect(104, 250, 11, 60, INK.black), rect(137, 240, 10, 66, INK.wine), rect(157, 240, 10, 66, INK.wine),
      boot(78, 332, INK.tomato), boot(100, 334, INK.tomato), boot(132, 330, INK.cream), boot(153, 332, INK.cream),
      // two coats, shoulder to shoulder
      path('M126 150C122 190 122 222 124 256H182C182 220 176 184 168 150z', INK.marigold),
      clipped('coat', 'M126 150C122 190 122 222 124 256H182C182 220 176 184 168 150z', dab(36, INK.tomato, [124, 170, 60, 88], 1500, (u, v) => (u ** 2.4) * (0.4 + v * 0.6))),
      path('M76 150C66 186 62 226 60 270H126C130 226 128 188 122 150z', INK.night),
      clipped('coat2', 'M76 150C66 186 62 226 60 270H126C130 226 128 188 122 150z', dab(37, INK.black, [60, 170, 70, 102], 1900, (u) => u ** 2.2)),
      line('M93 194v68M153 194v54', INK.black, 1.4, { opacity: 0.6 }),
      // the handle, held by both
      line('M121 150V232C121 243 108 243 108 233', INK.black, 4),
      oval(121, 210, 8, 6, INK.rose), oval(123, 220, 8, 6, INK.cream),
      // the shade under it
      path('M26 178Q49 160 72 176Q96 160 120 178Q144 160 168 176Q191 160 214 178C200 190 170 196 120 197C70 196 40 190 26 178z', INK.black, { opacity: 0.8 }),
      clipped('dome', `M26 178C30 104 74 62 120 60C166 62 210 104 214 178${rim}z`,
        rect(0, 40, 240, 160, INK.tomato),
        path('M120 60C92 84 74 122 72 180L120 184z', INK.wine),
        path('M120 60C148 84 166 122 168 180L230 184V60z', INK.wine),
        dab(34, INK.black, [26, 60, 190, 124], 900, (u, v) => (u * 0.75 + v * 0.25) ** 4),
        dab(35, INK.rose, [26, 60, 110, 90], 420, (u, v) => Math.max(0, 1 - Math.hypot(u - 0.55, v - 0.3) * 1.9) ** 1.4)),
      line('M120 60C92 84 74 122 72 176M120 60C148 84 166 122 168 176M120 60V178', INK.black, 1.3, { opacity: 0.7 }),
      line('M120 60V48', INK.black, 4)),
  ].join('');
}
