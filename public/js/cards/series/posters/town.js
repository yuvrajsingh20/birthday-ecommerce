/** Posters of the town: a tea stall in the rain, a scooter under lights, a roof, an old lift and one lit window. */
import { INK, ball, clipped, dab, disc, group, line, many, oval, path, rain, rect, seeded, stroke, toDown, toRight, toUp } from './kit.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
/** What repeats from side to side: the places every `gap` units that show in a sheet from x to x + w. */
const along = (x, w, gap, from = 0) => range(Math.ceil(w / gap) + 2).map((i) => from + (Math.floor((x - from) / gap) + i) * gap);

/** A tea stall in the rain, two glasses on the bench. */
export function tea({ x, w }) {
  const next = seeded(41);
  const glass = (at, y, s = 1) => group(`translate(${at} ${y}) scale(${s})`, path('M-6 -15H6L4.4 0H-4.4z', INK.cream), path('M-5.2 -10H5.2L4 -1.4H-4z', INK.tomato));
  const jar = (at, fill) => [rect(at, 180, 17, 20, INK.cream, 3), rect(at + 2, 186, 13, 12, fill, 2), rect(at + 1, 176, 15, 5, INK.wine, 1.5)].join('');
  const stripes = range(10);
  return [
    rect(x, 0, w, 360, INK.night),
    dab(42, INK.black, [x, 0, w, 220], 1500, toUp(1.8)),
    path(`M${x} 170H-280V140H-226V176H-170V120H-110V160H-62V134H-24V166H14V128H60V150H180V112H222V150H262V132H318V168H380V124H440V158H500V136H540V160H${x + w}V300H${x}z`, INK.plum),
    many(range(Math.round(w / 26)), () => rect(x + next() * w, 176 + next() * 80, 5, 7, INK.marigold, 0, { opacity: 0.55 })),
    rain(43, INK.mint, [x, -10, w, 310], 80),
    // the stall, lit from inside
    rect(30, 150, 180, 72, INK.marigold),
    dab(44, INK.tomato, [30, 150, 180, 66], 700, (u) => Math.abs(u - 0.5) ** 1.4 * 2),
    disc(120, 184, 19, INK.cream),
    line('M120 150V171', INK.black, 1.8), rect(116.5, 169, 7, 7, INK.black, 1),
    rect(30, 200, 64, 4, INK.wine), jar(34, INK.tomato), jar(54, INK.teal), jar(74, INK.plum),
    // the kettle
    line('M160 192C158 168 192 168 190 192', INK.black, 3),
    path('M160 205L143 190L140 193L156 214z', INK.mint),
    path('M156 215C154 200 160 190 175 190C190 190 196 200 194 215z', INK.mint),
    clipped('kettle', 'M156 215C154 200 160 190 175 190C190 190 196 200 194 215z', dab(45, INK.teal, [156, 188, 40, 28], 1500, toRight(2.4))),
    path('M166 191Q175 184 184 191z', INK.teal), disc(175, 185.5, 2.4, INK.black),
    many([106, 118, 130], (at) => glass(at, 215, 0.72)),
    // posts and awning
    rect(30, 150, 5, 150, INK.black), rect(205, 150, 5, 150, INK.black),
    rect(30, 150, 180, 13, INK.black, 0, { opacity: 0.3 }),
    many(stripes, (i) => {
      const [top, foot, fill] = [36 + i * 16.8, 20 + i * 20, i % 2 ? INK.cream : INK.tomato];
      return path(`M${top} 116H${top + 16.8}L${foot + 20} 150A10 10 0 0 1 ${foot} 150z`, fill);
    }),
    clipped('awning', 'M36 116H204L220 160H20z', dab(46, INK.wine, [20, 116, 200, 44], 420, (u, v) => u * 0.4 + v * 0.6)),
    many(range(9), () => line(`M${40 + next() * 160} 113l-2 -5m5 5l2 -4`, INK.mint, 1.2)),
    // the counter
    rect(35, 222, 170, 78, INK.teal),
    dab(47, INK.night, [35, 222, 170, 78], 900, (u, v) => (u * 0.6 + v * 0.4) ** 1.6),
    many([69, 171], (at) => line(`M${at} 226V298`, INK.night, 1.4)),
    disc(120, 260, 25, INK.cream), glass(120, 273, 1.7),
    rect(24, 214, 192, 9, INK.wine), rect(24, 214, 192, 3, INK.rose),
    // the wet street
    rect(x, 298, w, 62, INK.black),
    many(range(Math.round(w / 9)), () => stroke(x + next() * w, 306 + next() * 50, 14 + next() * 26, 1.8, next() > 0.6 ? INK.teal : INK.night)),
    many([[120, 308, 120], [104, 330, 92], [140, 338, 110], [114, 347, 60], [132, 354, 40]], ([at, y, long]) => stroke(at, y, long, 2.6, INK.marigold)),
    // a bench with two glasses
    line('M64 321L60 342M130 321L134 342', INK.wine, 5),
    rect(50, 314, 94, 8, INK.tomato, 1.5), rect(50, 319, 94, 3, INK.wine, 1.5),
    glass(86, 314, 1.15), glass(104, 314, 1.15),
    line('M86 292c-5 -5 4 -8 0 -14M104 292c5 -5 -4 -8 0 -14', INK.cream, 1.6, { opacity: 0.85 }),
  ].join('');
}

/** A scooter under strings of lights, a present on the rack. */
export function scooter({ x, w }) {
  const body = 'M40 270C32 232 52 212 86 212H124C132 212 132 224 130 238C128 254 128 264 132 270H158C168 262 170 232 164 196L178 193C190 226 190 258 180 282C178 286 174 287 170 287H124C112 287 106 284 102 276C94 262 76 256 60 262C52 265 47 270 45 274z';
  const wheel = (at) => [disc(at, 288, 21, INK.black), disc(at, 288, 11, INK.cream), disc(at, 288, 4, INK.wine)].join('');
  const string = (y, sag, tones, shift) => {
    const at = (t) => y + sag * 4 * t * (1 - t);
    return many(along(x, w, 240), (from) => [
      line(`M${from} ${y}Q${from + 120} ${y + sag * 2} ${from + 240} ${y}`, INK.black, 1.4),
      many(range(8), (i) => { const t = (i + shift) / 8; return [rect(from + t * 240 - 1.6, at(t), 3.2, 4, INK.black), disc(from + t * 240, at(t) + 7.5, 4.4, tones[i % tones.length])].join(''); }),
    ].join(''));
  };
  return [
    rect(x, 0, w, 360, INK.plum),
    dab(51, INK.black, [x, 0, w, 300], 1300, toUp(1.8)),
    disc(116, 214, 90, INK.cream),
    ball(52, INK.rose, 116, 214, 90, 700),
    string(86, 13, [INK.marigold, INK.rose, INK.cream], 0.5), string(100, 24, [INK.cream, INK.marigold], 0.2),
    rect(x, 308, w, 52, INK.night), dab(53, INK.black, [x, 308, w, 52], 500, toDown(1.6)),
    oval(122, 310, 104, 5, INK.black),
    many([[60, 330, 70], [180, 340, 54], [120, 350, 40], [-120, 332, 80], [340, 336, 80], [-240, 344, 50], [470, 346, 60]], ([at, y, long]) => stroke(at, y, long, 1.8, INK.plum)),
    wheel(68), wheel(184),
    // the present
    line('M38 210H78M46 210L56 222', INK.black, 3.4),
    rect(37, 174, 35, 34, INK.teal, 1.5),
    clipped('present', 'M37 174H72V208H37z', dab(54, INK.night, [37, 174, 35, 34], 1600, toRight(2))),
    rect(51, 174, 7, 34, INK.marigold), rect(37, 187, 35, 6, INK.marigold),
    path('M54.5 175C46 160 36 164 40 170C43 175 50 175 54.5 175zM54.5 175C63 160 73 164 69 170C66 175 59 175 54.5 175z', INK.marigold),
    // the scooter itself
    path(body, INK.tomato),
    clipped('body', body, dab(55, INK.wine, [36, 190, 156, 98], 1100, (u, v) => (v * 0.8 + u * 0.1) ** 2.4)),
    path('M164 196L178 193C190 226 190 258 180 282C182 250 178 220 164 196z', INK.wine),
    path('M160 288C160 268 172 258 186 260C202 262 210 276 209 290L200 288C198 276 190 272 183 272C174 272 170 280 169 288z', INK.tomato),
    line('M52 242C62 230 84 226 112 228', INK.cream, 2.4),
    path('M72 210C70 198 80 195 98 197C116 199 130 200 132 206C132 212 122 213 108 213H82C76 213 73 213 72 210z', INK.black),
    line('M171 196L166 184M150 183L170 181', INK.black, 5),
    line('M158 182L154 162', INK.black, 2.2), oval(152, 159, 6, 7, INK.black), oval(151, 158, 3.8, 4.8, INK.mint),
    path('M164 176C172 172 184 174 187 182C189 190 182 197 172 197C166 196 162 180 164 176z', INK.tomato),
    oval(185, 184, 4.6, 7.4, INK.cream), line('M188 292L196 292', INK.black, 2),
    // two helmets on the seat
    path('M84 197C82 180 96 174 106 180C112 184 113 190 112 197z', INK.marigold), path('M98 184H113C115 190 114 194 113 197H100C97 193 97 188 98 184z', INK.black),
    path('M112 199C111 184 124 178 133 185C138 189 139 194 138 200z', INK.mint), path('M125 188H138C140 193 140 197 138 200H127C124 197 124 192 125 188z', INK.black),
  ].join('');
}

/** The roof at the end of a day: tanks, washing, an aerial. */
export function roof({ x, w }) {
  const next = seeded(61);
  const end = x + w;
  const skyline = (gap, base, tall, seed) => {
    const go = seeded(seed);
    return `M${x} 330${many(along(x, w, gap), (at) => { const y = base - go() * tall; return `L${at} ${y.toFixed(1)}H${at + gap}`; })}L${end} 330z`;
  };
  const tank = (at) => [
    path(`M${at} 190V160Q${at} 152 ${at + 8} 150L${at + 11} 146H${at + 21}L${at + 24} 150Q${at + 32} 152 ${at + 32} 160V190z`, INK.black),
    many([160, 168, 176, 184], (y) => line(`M${at + 2} ${y}H${at + 13}`, INK.plum, 2)),
  ].join('');
  return [
    rect(x, 0, w, 360, INK.rose),
    dab(62, INK.tomato, [x, 0, w, 210], 1700, toUp(2.4)),
    dab(63, INK.marigold, [x, 90, w, 160], 1200, toDown(1.4)),
    disc(158, 176, 40, INK.cream), ball(64, INK.marigold, 158, 176, 40, 260),
    path(skyline(23, 226, 34, 5), INK.tomato),
    path(skyline(31, 250, 30, 8), INK.wine),
    many(range(Math.round(w / 9)), () => rect(x + next() * w, 236 + next() * 40, 3.4, 4.6, INK.marigold, 0, { opacity: 0.85 })),
    line('M196 92q5 -6 9 0q5 -6 10 -1M176 108q4 -5 7 0q4 -5 8 -1', INK.wine, 2),
    // the aerial
    line('M214 270V128M196 134H232M200 144H228M204 154H224M207 164H221', INK.night, 2.4),
    rect(x, 250, w, 26, INK.plum), rect(x, 250, w, 3, INK.tomato),
    rect(x, 272, w, 88, INK.night), dab(66, INK.black, [x, 272, w, 88], 900, toDown(1.2)),
    // the way up, with its light on
    rect(12, 198, 74, 76, INK.night), dab(65, INK.black, [12, 198, 74, 76], 900, toRight(1.6)),
    rect(6, 190, 86, 9, INK.plum),
    tank(14), tank(51),
    rect(34, 224, 25, 48, INK.marigold), rect(34, 224, 7, 48, INK.cream),
    // washing
    line('M88 206Q152 226 214 200', INK.night, 1.8),
    path('M102 211L110 209L114 213L118 214L128 219L124 226L120 224L119 244L103 242L104 222L99 224L96 216z', INK.cream),
    path('M134 218L158 218L159 251L134 250z', INK.teal), path('M134 243L159 244V247L134 246z', INK.cream),
    path('M168 216L175 214Q179 219 184 213L191 210L198 217L193 222L190 220L191 239L172 241L171 223L167 225L162 220z', INK.marigold),
    // the light from the door, and a string bed for the evening
    path('M34 272H59L92 336H22z', INK.marigold, { opacity: 0.3 }),
    many([[122, 306], [216, 306]], ([at, y]) => rect(at - 2, y, 5, 14, INK.black)),
    path('M118 300H220L232 328H104z', INK.cream),
    clipped('bed', 'M118 300H220L232 328H104z',
      many(range(16), (i) => line(`M${96 + i * 10} 298L${118 + i * 10} 330M${118 + i * 10} 298L${92 + i * 10} 330`, INK.tomato, 1.3)),
      path('M118 298H140L134 330H100z', INK.teal)),
    path('M118 300H220L232 328H104z', 'none', { stroke: INK.wine, 'stroke-width': 5, 'stroke-linejoin': 'round' }),
    many([[104, 326], [232, 326]], ([at, y]) => rect(at - 3.5, y, 7, 20, INK.wine, 1.5)),
  ].join('');
}

/** An old lift with a folding gate, waiting. */
export function lift({ x, w }) {
  const arch = (l, r, top, foot) => `M${l} ${foot}V${top}Q${l} ${top - (r - l) / 2} ${(l + r) / 2} ${top - (r - l) / 2}Q${r} ${top - (r - l) / 2} ${r} ${top}V${foot}z`;
  const inside = arch(66, 174, 186, 300);
  const gate = range(5);
  const leaf = (turn, long) => group(`translate(208 268) rotate(${turn}) scale(${long})`, path('M0 0C-9 -16 -8 -40 0 -58C8 -40 9 -16 0 0z', INK.teal), line('M0 0V-50', INK.night, 1.2));
  return [
    rect(x, 0, w, 300, INK.mint),
    dab(71, INK.teal, [x, 0, w, 300], 1500, toUp(1.6)),
    rect(x, 236, w, 64, INK.teal), rect(x, 232, w, 6, INK.wine),
    many(along(x, w, 34, 5), (at) => line(`M${at} 244V294`, INK.night, 1.4, { opacity: 0.6 })),
    // the frame
    path(arch(48, 192, 186, 300), INK.wine), path(arch(54, 186, 186, 300), INK.tomato),
    dab(72, INK.wine, [54, 120, 132, 180], 700, toRight(2.4)),
    clipped('lift', inside,
      rect(60, 120, 120, 190, INK.marigold),
      dab(73, INK.tomato, [60, 120, 120, 190], 900, (u, v) => Math.max(0, Math.hypot(u - 0.5, v - 0.3) - 0.25)),
      rect(60, 262, 120, 40, INK.wine), rect(60, 258, 120, 4, INK.black),
      oval(120, 206, 21, 28, INK.wine), oval(120, 206, 17, 24, INK.cream), path('M108 222L128 184M116 227L134 194', 'none', { stroke: INK.mint, 'stroke-width': 3, 'stroke-linecap': 'round' }),
      line('M120 130V146', INK.black, 2), path('M110 154Q120 138 130 154z', INK.black), disc(120, 156, 5, INK.cream),
      path('M60 300L78 282H162L180 300z', INK.black),
      // the gate, half open
      many(gate, (i) => line(`M${68 + i * 9} 130V300`, INK.black, 2.4)),
      many(range(9), (i) => many(gate.slice(1), (n) => line(`M${59 + n * 9} ${128 + i * 20}L${68 + n * 9} ${138 + i * 20}L${59 + n * 9} ${148 + i * 20}`, INK.black, 1.5)))),
    // which floor
    path('M88 114A32 32 0 0 1 152 114z', INK.wine), path('M92 111A28 28 0 0 1 148 111z', INK.cream),
    many([-68, -34, 0, 34, 68], (turn) => group(`translate(120 111) rotate(${turn})`, line('M0 -24V-20', INK.night, 2.2))),
    group('translate(120 111) rotate(50)', path('M-2.4 0L0 -21L2.4 0z', INK.tomato)), disc(120, 111, 4, INK.black),
    // the button
    rect(20, 184, 15, 28, INK.wine, 2), disc(27.5, 192, 4, INK.marigold), disc(27.5, 204, 4, INK.black),
    // the floor
    rect(x, 300, w, 60, INK.cream),
    many(range(3), (row) => many(range(41), (i) => {
      const [y0, y1] = [[300, 312], [312, 331], [331, 360]][row];
      const at = (n, y) => (120 + (n - 20) * 24 * (1 + (y - 300) / 42)).toFixed(1);
      return (i + row) % 2 ? '' : path(`M${at(i, y0)} ${y0}H${at(i + 1, y0)}L${at(i + 1, y1)} ${y1}H${at(i, y1)}z`, INK.wine);
    })),
    dab(74, INK.night, [x, 300, w, 60], 500, toDown(1.6)),
    path('M78 300H162L186 330H54z', INK.marigold, { opacity: 0.4 }),
    // a plant
    many([[-52, 0.8], [46, 0.86], [-26, 1.05], [24, 1.1], [0, 1.25]], ([turn, long]) => leaf(turn, long)),
    path('M190 268H227L221 312H196z', INK.night), path('M214 268H227L221 312H212z', INK.black), rect(187, 264, 43, 8, INK.plum, 1.5),
  ].join('');
}

/** Everybody sleeps, one window is lit. */
export function window({ x, w }) {
  const dark = (l, t) => [
    rect(l - 4, t - 4, 74, 88, INK.plum), rect(l, t, 66, 80, INK.black),
    path(`M${l + 6} ${t + 46}L${l + 28} ${t + 6}H${l + 40}L${l + 6} ${t + 66}z`, INK.night), line(`M${l + 33} ${t}V${t + 80}`, INK.plum, 4),
    rect(l - 9, t + 82, 84, 7, INK.plum),
  ].join('');
  const columns = along(x, w, 104, 87);
  return [
    rect(x, 0, w, 360, INK.night),
    dab(81, INK.black, [x, 0, w, 360], 1500, toUp(1.2)),
    many(columns, (l) => [l === 87 ? '' : dark(l, 142), dark(l, 268)].join('')),
    rect(x, 110, w, 8, INK.plum), rect(x, 118, w, 4, INK.black),
    // the light that falls out of it
    dab(82, INK.marigold, [48, 122, 144, 150], 1300, (u, v) => Math.max(0, 1 - Math.hypot(u - 0.5, (v - 0.46) * 1.05) * 1.9) ** 0.8),
    rect(74, 130, 92, 106, INK.wine), rect(80, 136, 80, 96, INK.marigold),
    dab(83, INK.tomato, [80, 136, 80, 96], 1100, (u, v) => ((1 - u) * 0.5 + v * 0.5) ** 2.4),
    // the lamp
    line('M134 136V152', INK.black, 2), path('M120 170L128 152H140L148 170z', INK.tomato), path('M124 170H144L142 175H126z', INK.cream),
    // a curtain
    path('M80 136H110C108 164 104 184 84 196C88 208 87 220 86 232H80z', INK.cream),
    path('M88 136H94C93 164 92 182 82 194L80 190V184C87 172 88 156 88 136zM102 136H107C106 160 102 180 88 192C98 172 102 158 102 136z', INK.rose),
    line('M81 197L92 191', INK.wine, 3),
    // somebody is waiting up
    path('M129 232C126 220 128 210 134 205C132 198 133 193 134 187L139 192H145L150 187C151 193 152 199 150 204C156 211 157 222 155 232z', INK.black),
    rect(66, 230, 108, 8, INK.cream), rect(66, 236, 108, 4, INK.rose),
    path('M99 230H117L115 214H101z', INK.tomato), path('M110 230H117L115 214H110z', INK.wine),
    path('M108 215C99 211 96 203 98 197C104 199 107 206 108 212C107 202 109 195 114 190C118 197 115 207 109 215z', INK.teal),
    line('M150 229C159 230 160 240 157 248C155 255 160 259 165 256', INK.black, 5),
    dab(84, INK.marigold, [66, 244, 108, 40], 300, toUp(2)),
  ].join('');
}
