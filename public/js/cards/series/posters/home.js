/** Posters of things at home: two glasses of tea, a telephone, a pressure cooker, a kite and two birds on a wire. */
import { INK, ball, clipped, dab, disc, group, line, many, oval, path, rect, seeded, stroke, toDown, toRight, toUp } from './kit.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Two glasses of tea and two spoons. */
export function cups({ x, w }) {
  const glass = (id, at) => {
    const shape = `M${at - 35} 196H${at + 35}L${at + 25} 306Q${at} 314 ${at - 25} 306z`;
    return [
      oval(at + 8, 309, 40, 7, INK.wine),
      path(shape, INK.cream),
      clipped(id, shape,
        rect(at - 40, 218, 80, 100, INK.rose),
        dab(id.length * 9 + at, INK.tomato, [at - 36, 218, 72, 94], 2100, (u, v) => (u * 0.75 + v * 0.35) ** 2.2),
        many(range(6), (i) => path(`M${at - 27 + i * 10.6} 236L${at - 22 + i * 8.6} 304H${at - 17 + i * 8.6}L${at - 21 + i * 10.6} 236z`, INK.tomato, { opacity: 0.55 })),
        path(`M${at - 33} 196L${at - 24} 312H${at - 17}L${at - 25} 196z`, INK.cream, { opacity: 0.75 })),
      oval(at, 196, 35, 7.5, INK.cream), oval(at, 197, 31, 5.6, INK.wine), 
      oval(at, 219, 31.5, 6, INK.cream), oval(at, 220, 29, 4.8, INK.rose),
      path(`M${at - 35} 196A35 7.5 0 0 0 ${at + 35} 196L${at + 34} 206A34 7.5 0 0 1 ${at - 34} 206z`, INK.cream, { opacity: 0.5 }),
    ].join('');
  };
  const spoon = group('', oval(0, 0, 17, 10.5, INK.mint), oval(-2, -1.5, 12, 6.5, INK.cream), path('M15 -2.6L78 -3.6Q84 0 78 3.6L15 2.6z', INK.mint), path('M15 0L80 0L78 3.6L15 2.6z', INK.teal));
  return [
    rect(x, 0, w, 270, INK.plum),
    dab(91, INK.black, [x, 0, w, 260], 1500, toUp(1.5)),
    rect(x, 262, w, 98, INK.marigold), dab(92, INK.tomato, [x, 262, w, 98], 900, toDown(1.6)),
    rect(x, 262, w, 4, INK.cream),
    // two plumes that find each other
    path('M78 188C54 168 98 152 86 130C78 116 96 100 118 104C104 110 98 118 104 130C114 152 78 164 92 188z', INK.cream, { opacity: 0.92 }),
    path('M168 188C192 168 146 156 154 134C160 118 140 102 118 104C132 108 142 118 138 130C130 154 166 166 154 188z', INK.rose, { opacity: 0.92 }),
    glass('one', 82), glass('two', 164),
    group('translate(52 336) rotate(-7)', spoon), group('translate(196 330) rotate(190)', spoon),
  ].join('');
}

/** A telephone that has just begun to ring. */
export function phone({ x, w }) {
  const base = 'M70 216H170C178 216 180 222 184 232L204 292C206 302 200 308 192 308H48C40 308 34 302 36 292L56 232C60 222 62 216 70 216z';
  const coil = range(9).map((i) => `a7 9 0 1 1 ${i % 2 ? 6 : 7} ${2 - i * 0.2}`).join('');
  return [
    rect(x, 0, w, 300, INK.mint),
    dab(101, INK.teal, [x, 0, w, 290], 1500, toUp(1.6)),
    rect(x, 286, w, 74, INK.wine), dab(102, INK.black, [x, 290, w, 70], 900, toDown(1.6)), rect(x, 286, w, 5, INK.rose),
    oval(126, 310, 100, 8, INK.black),
    path(base, INK.tomato),
    clipped('base', base, dab(103, INK.wine, [36, 216, 170, 94], 1500, (u, v) => (u * 0.65 + v * 0.45) ** 2.6), rect(30, 296, 180, 14, INK.wine)),
    line('M66 226C60 240 54 256 49 274', INK.rose, 3),
    // the dial
    disc(120, 258, 37, INK.wine), disc(120, 257, 34, INK.cream),
    many(range(10), (i) => { const a = (-50 - i * 29) * (Math.PI / 180); return disc(120 + Math.cos(a) * 24.5, 257 + Math.sin(a) * 24.5, 5.2, INK.night); }),
    disc(120, 257, 13, INK.tomato), disc(120, 257, 8, INK.cream),
    line('M149 281L141 273', INK.black, 4),
    // the hooks
    rect(76, 200, 12, 18, INK.wine, 2), rect(152, 200, 12, 18, INK.wine, 2), rect(70, 198, 24, 6, INK.black, 2), rect(146, 198, 24, 6, INK.black, 2),
    // the receiver, off its hooks for a moment
    line(`M50 194C40 208 24 214 20 230${coil}`, INK.black, 3),
    group('rotate(-5 120 172)',
      path('M40 188C38 158 60 144 120 144C180 144 202 158 200 188C200 196 194 198 188 198H164C158 198 154 194 156 186C158 176 150 170 120 170C90 170 82 176 84 186C86 194 82 198 76 198H52C46 198 40 196 40 188z', INK.night),
      path('M50 170C56 156 76 151 108 150', 'none', { stroke: INK.mint, 'stroke-width': 3, 'stroke-linecap': 'round' }),
      dab(104, INK.black, [120, 146, 80, 50], 1100, toRight(1.4))),
    line('M30 152C24 160 22 170 23 180M17 142C8 154 4 170 6 186', INK.wine, 3.4),
    line('M208 134C216 142 220 152 220 162M220 122C231 133 237 148 236 164', INK.wine, 3.4),
  ].join('');
}

/** A pressure cooker that has something to say. */
export function cooker({ x, w }) {
  const pot = 'M52 214H188V288C188 302 178 308 166 308H74C62 308 52 302 52 288z';
  const flame = (at, s) => group(`translate(${at} 330) scale(${s})`, path('M-10 0C-14 -10 -5 -13 -3 -24C5 -18 14 -10 10 0z', INK.mint), path('M-4 0C-6 -6 -1 -9 0 -14C4 -9 6 -5 4 0z', INK.cream));
  return [
    rect(x, 0, w, 360, INK.marigold),
    dab(111, INK.tomato, [x, 0, w, 240], 1500, toUp(2)),
    // steam
    path('M115 150C101 139 114 131 106 122C96 113 82 120 72 111C61 100 71 86 86 90C90 78 111 77 117 90C130 87 141 100 133 111C142 123 129 134 128 150z', INK.cream),
    ball(112, INK.rose, 104, 106, 34, 170),
    // the tiles behind
    rect(x, 236, w, 90, INK.teal), dab(113, INK.night, [x, 236, w, 90], 700, toDown(1.4)),
    many(range(Math.ceil(w / 30) + 1), (i) => line(`M${Math.floor(x / 30) * 30 + i * 30} 238V326`, INK.mint, 1.2, { opacity: 0.55 })),
    line(`M${x} 266H${x + w}M${x} 296H${x + w}`, INK.mint, 1.2, { opacity: 0.55 }), rect(x, 232, w, 6, INK.cream),
    // the stove
    rect(x, 330, w, 30, INK.night), rect(x, 330, w, 4, INK.plum),
    many([[72, 0.9], [96, 1.05], [120, 1.1], [144, 1.05], [168, 0.9]], ([at, s]) => flame(at, s)),
    rect(56, 306, 128, 5, INK.black, 2), line('M66 310L58 330M174 310L182 330', INK.black, 5),
    // the pot
    path(pot, INK.mint),
    clipped('pot', pot, dab(114, INK.teal, [52, 214, 136, 96], 2200, (u, v) => (u * 0.95 + v * 0.1) ** 2.6), rect(64, 214, 9, 96, INK.cream, 0, { opacity: 0.9 }), rect(78, 214, 4, 96, INK.cream, 0, { opacity: 0.6 })),
    // handles
    path('M188 216H232C238 216 240 220 238 224L236 230H188z', INK.black), path('M52 222H34C28 222 28 234 34 234H52z', INK.black),
    // the lid
    path('M46 212C46 188 76 172 120 172C164 172 194 188 194 212z', INK.mint),
    clipped('lid', 'M46 212C46 188 76 172 120 172C164 172 194 188 194 212z', dab(115, INK.teal, [46, 172, 148, 42], 1100, (u, v) => (u * 0.9 + v * 0.15) ** 2.2), path('M58 212C60 194 84 182 112 178C92 188 80 198 78 212z', INK.cream, { opacity: 0.85 })),
    rect(42, 208, 156, 9, INK.teal, 3), rect(42, 208, 156, 3, INK.cream, 1.5),
    path('M150 204H234C239 204 240 208 238 211L236 215H150z', INK.black), rect(158, 201, 16, 4, INK.wine, 1),
    rect(113, 162, 14, 12, INK.wine, 1), rect(108, 150, 24, 14, INK.tomato, 3), rect(122, 150, 10, 14, INK.wine, 3),
    line('M88 144L72 136M152 144L168 136', INK.wine, 3),
  ].join('');
}

/** One big kite, and the two who hold it. */
export function kite({ x, w }) {
  const next = seeded(121);
  const small = (at, y, turn, a, b) => group(`translate(${at} ${y}) rotate(${turn})`, path('M0 -15L13 0L0 15z', a), path('M0 -15L-13 0L0 15z', b), line('M0 15C2 30 -4 40 2 52', INK.wine, 0.9));
  const person = (at, y, coat, arm) => group(`translate(${at} ${y})`, line('M-3 -12V0M3 -12V0', INK.black, 3.2), path('M-6 -28Q0 -32 6 -28L7 -10H-7z', coat), disc(0, -35, 5.2, INK.black), line(arm, coat, 3.2));
  return [
    rect(x, 0, w, 360, INK.mint),
    dab(122, INK.teal, [x, 0, w, 190], 1500, toUp(1.8)),
    dab(123, INK.cream, [x, 160, w, 180], 1100, toDown(1.2)),
    many([[34, 214, 1], [196, 250, 0.8], [-150, 200, 1.3], [350, 226, 1.2], [470, 150, 0.8], [-270, 260, 0.8]], ([at, y, s]) => group(`translate(${at} ${y}) scale(${s})`, path('M-40 8C-44 -4 -28 -10 -22 -4C-18 -18 6 -20 10 -6C20 -14 38 -6 34 8z', INK.cream))),
    small(204, 104, 24, INK.wine, INK.cream), small(28, 122, -20, INK.teal, INK.cream), small(-90, 130, 14, INK.tomato, INK.marigold), small(330, 120, -16, INK.tomato, INK.cream), small(440, 220, 20, INK.wine, INK.marigold), small(-230, 160, 18, INK.teal, INK.cream),
    // the string first, it runs behind the kite
    path('M128 186C140 226 100 238 85 267', 'none', { stroke: INK.black, 'stroke-width': 1.3 }),
    group('translate(124 160) rotate(17)',
      path('M0 68L-17 92L0 86L17 92z', INK.wine),
      path('M0 -66L62 0L0 70L-62 0z', INK.tomato),
      path('M0 -66L62 0H-62z', INK.marigold),
      clipped('sail', 'M0 -66L62 0L0 70L-62 0z',
        disc(0, 0, 25, INK.cream), disc(0, 0, 15, INK.wine),
        dab(124, INK.wine, [-62, -66, 124, 136], 1300, (u, v) => (u * 0.85 + v * 0.2) ** 3)),
      line('M0 -66V70', INK.black, 2.2), line('M-60 2Q0 -46 60 2', INK.black, 2)),
    // the roof
    path(`M${x} 330H-250V312H-190V336H-140V318H-60V334H22V305H150V322H196V336H240V316H300V334H372V308H440V330H${x + w}V360H${x}z`, INK.night),
    rect(18, 303, 136, 6, INK.plum),
    many(range(Math.round(w / 22)), () => rect(x + next() * w, 338 + next() * 14, 4, 5, INK.marigold)),
    person(76, 304, INK.tomato, 'M5 -26L9 -37'), person(104, 304, INK.marigold, 'M-5 -25L-13 -16'),
    rect(86, 284, 7, 6, INK.wine, 1), disc(85, 266, 2.2, INK.rose),
  ].join('');
}

/** Two parakeets on a wire, a little too close. */
export function wire({ x, w }) {
  const y = (at) => 226 - at * 0.13;
  const wires = (up) => line(`M${x} ${y(x) + up}L${x + w} ${y(x + w) + up}`, INK.black, 1.8);
  const bird = (seed) => [
    path('M-10 -10L-17 50L-9 47L-1 52L4 -4z', INK.night), path('M-7 -10L-13 44L-6 42L0 -4z', INK.teal),
    path('M4 -58C18 -58 22 -46 19 -32C17 -12 9 3 -4 3C-15 3 -18 -10 -14 -26C-11 -40 -10 -58 4 -58z', INK.mint),
    clipped(`b${seed}`, 'M4 -58C18 -58 22 -46 19 -32C17 -12 9 3 -4 3C-15 3 -18 -10 -14 -26C-11 -40 -10 -58 4 -58z', dab(seed, INK.teal, [-18, -58, 40, 62], 1700, (u, v) => Math.max(0, 1 - u) ** 1.4 * (0.3 + v * 0.7))),
    path('M-13 -32C-17 -12 -17 4 -15 20C-4 10 4 -8 3 -28C-1 -37 -9 -38 -13 -32z', INK.teal),
    line('M-10 -40Q4 -34 19 -39', INK.tomato, 3),
    path('M16 -56C26 -57 28 -46 22 -40C21 -45 18 -47 14 -47z', INK.tomato),
    disc(10, -51, 3.2, INK.cream), disc(10.5, -51, 1.9, INK.black),
    line('M-2 2V6M4 1V6', INK.black, 2),
  ].join('');
  return [
    rect(x, 0, w, 360, INK.tomato),
    dab(131, INK.wine, [x, 0, w, 200], 1500, toUp(1.6)),
    dab(132, INK.marigold, [x, 150, w, 200], 1000, toDown(1.4)),
    disc(124, 176, 84, INK.cream), ball(133, INK.marigold, 124, 176, 84, 900),
    many([[-40, 268, 100], [230, 262, 120], [60, 284, 90], [420, 270, 130], [-220, 276, 110]], ([at, h, long]) => stroke(at, h, long, 7, INK.rose)),
    wires(-26), wires(0), wires(22),
    // the pole
    rect(216, 126, 8, 234, INK.black), rect(200, 152, 40, 6, INK.black), rect(204, 174, 32, 6, INK.black),
    many([204, 212, 228, 236], (at) => rect(at - 2.5, 144, 5, 8, INK.night, 1)), many([208, 232], (at) => rect(at - 2.5, 166, 5, 8, INK.night, 1)),
    group(`translate(97 ${y(97) - 3}) rotate(6)`, bird(134)),
    group(`translate(150 ${y(150) - 3}) scale(-1 1) rotate(8)`, bird(135)),
    // the trees below
    path(`M${x} 334C-300 300 -270 326 -240 310C-210 292 -190 326 -160 316C-130 300 -110 330 -80 314C-54 298 -36 326 -10 318C10 300 34 306 44 320C60 304 86 306 96 322C112 310 134 312 142 326C160 312 182 312 192 324C210 306 236 308 250 320C280 300 300 326 330 312C360 298 380 326 410 314C440 300 470 326 500 310C520 302 540 310 ${x + w} 318V360H${x}z`, INK.wine),
    dab(136, INK.black, [x, 316, w, 44], 700, toDown(1.4)),
  ].join('');
}
