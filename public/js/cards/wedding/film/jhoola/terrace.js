/**
 * The terrace behind the arch: a morning sky, a lake with low hills far away, a wooden railing, the floor and the
 * brass pots.
 *
 *   drawings(colour)
 *   putTerrace(ctx, env, foot, mist)   foot: where the railing stands on the floor. RAIL: how high it is.
 *                                mist: 0..1, over the lake and the hills, where text stands in front of them
 *   putPots(ctx, env)
 *   turned(rows, tones), WOOD    for other things made of wood
 */
import { drawing } from '../art.js';
import { bougainvillea, leaf, marigold } from './flowers.js';
import { brush, mix, paint, short } from './shapes.js';

export const RAIL = 66;
const HORIZON = RAIL + 40; // above the foot of the railing
export const WOOD = { light: '#c89a6a', base: '#a87648', shade: '#7f5431', deep: '#5a3820' };

function sky(c) {
  const [blue, cream, blush] = ['#d3e6ec', '#fbf4e6', mix('#fbdfcb', c.soft, 0.3)];
  return `<defs><linearGradient id="s" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${mix(blue, '#b9d6e2', 0.4)}"/><stop offset=".45" stop-color="${blue}"/><stop offset=".78" stop-color="${cream}"/><stop offset="1" stop-color="${blush}"/></linearGradient>
    <filter id="wash" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".0045 .011" numOctaves="4" seed="11"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 .99  0 0 0 0 .97  1.9 .6 0 0 -.92"/></filter>
    <filter id="tint" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .98  0 0 0 0 .86  0 0 0 0 .82  0 1.6 .4 0 -.86"/></filter></defs>
    <rect width="390" height="670" fill="url(#s)"/><rect width="390" height="670" filter="url(#tint)" opacity=".7"/><rect width="390" height="670" filter="url(#wash)" opacity=".85"/>`;
}

/** The far shore: hills in the haze, a white palace on its island, a boat. All of it is lighter than the text needs. */
function far() {
  const palace = () => {
    const kiosk = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-1 0V-.9H1V0z" fill="#dfe6e0"/><path d="M-1.35-.9H1.35L1-1.15C.9-1.9-.9-1.9-1-1.15zM-1 0h.34V-1h-.34zM1 0h-.34V-1h.34zM-.17 0h.34V-1h-.34z"/></g>`;
    const arcade = (x, y, n, w) => Array.from({ length: n }, (_, i) => `<path d="M${short(x + i * w)} ${y}v${-w * 0.7}q${w * 0.31}${-w * 0.5} ${w * 0.62} 0v${w * 0.7}z"/>`).join('');
    return `<path d="M-56 2.5C-40-2 44-2 62 2.5z" fill="#c6d5c6"/><path d="M-50 1C-54-6-46-9-43-3C-41-7-36-5-37 1zM46 1C44-6 52-9 54-4C58-5 60-1 58 1z" fill="#b9ccba"/>
      <g fill="#faf6ec"><path d="M-36 0V-9H44V0zM-22-9V-17H16V-9z"/>${kiosk(-30, -9, 4.6)}${kiosk(-3, -17, 5.4)}${kiosk(36, -9, 4.6)}${kiosk(12, -17, 3.4)}</g><path d="M16-17V-9H44V0H40V-7H12V-17z" fill="#d5dfda" opacity=".7"/><g fill="#c4d4d4">${arcade(-33, -1, 13, 5.8)}${arcade(-19, -10.5, 6, 5.8)}</g>`;
  };
  const ripples = Array.from({ length: 30 }, (_, i) => { // longer and thicker the nearer they are
    const near = 5 + (i % 15) ** 1.9 * 0.7;
    return `<path d="M${(i * 97) % 380} ${short(50 + near)}h${short(12 + (i % 5) * 7 + near * 0.3)}" stroke="#f6f8f3" stroke-width="${short(0.7 + near * 0.014)}" stroke-linecap="round" opacity=".8"/>`;
  }).join('');
  return `<defs><linearGradient id="h1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#cddbe0"/><stop offset="1" stop-color="#e9ece6"/></linearGradient><linearGradient id="h2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#bdd1d3"/><stop offset="1" stop-color="#dde7e0"/></linearGradient>
    <linearGradient id="w" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ecf0e9"/><stop offset=".22" stop-color="#d8e6e8"/><stop offset="1" stop-color="#bfd8dd"/></linearGradient></defs>
    <path d="M0 24C30 14 52 4 84 10C116 15 128 27 160 25C196 22 214 6 250 8C290 10 306 26 336 24C360 22 376 16 390 14V52H0z" fill="url(#h1)"/>
    <path d="M0 40C34 30 60 26 96 33C130 40 150 44 190 42C236 40 262 28 300 30C340 32 366 40 390 36V54H0z" fill="url(#h2)"/>
    <rect y="50" width="390" height="150" fill="url(#w)"/><path d="M0 50.5H390" stroke="#f9f6ec" stroke-width="1.5"/>
    <g transform="translate(306 53) scale(.8)">${palace()}<path d="M-32 5H42M-24 8.5H30" stroke="#f8f4ea" stroke-width="2.2" stroke-linecap="round" opacity=".7"/></g>${ripples}
    <g transform="translate(84 65) scale(.85)"><path d="M-15 0C-8 5 8 5 16-1C10 1-8 1-15 0z" fill="#a9b9b4"/><path d="M2 0V-19C10-13 11-6 10-2z" fill="#fbf6ea"/><path d="M0 0V-15C-6-10-7-5-7-1z" fill="#eadfca"/><path d="M-13 6.5H15" stroke="#f6f8f3" stroke-width="1.2" stroke-linecap="round"/></g>`;
}

/** Something turned on a lathe: its radius at every height, as [y, r]. */
export function turned(rows, tones) {
  const side = (k, list = rows) => list.map(([y, r]) => `${short(r * k)},${y}`);
  const shape = (from, to) => [...side(from), ...side(to).reverse()].join(' ');
  return paint(tones.base, shape(-1, 1)) + paint(tones.light, shape(-0.7, -0.2), 'opacity=".9"') + paint(tones.shade, shape(0.3, 1), 'opacity=".85"') + paint(tones.deep, shape(0.74, 1), 'opacity=".7"');
}

function railing() {
  const profile = [[0, 3.6], [3, 3.6], [4.5, 2.2], [8, 2], [10, 3.4], [12, 2.2], [19, 3.2], [27, 5.4], [33, 4.8], [37.5, 2.4], [39.5, 3.8], [41.5, 2.4], [44, 3.9], [48, 3.9]];
  const post = `<g id="post">${turned(profile, WOOD)}</g>`;
  return `<defs>${post}</defs>${Array.from({ length: 17 }, (_, i) => `<use href="#post" x="${10 + i * 21.5}" y="9"/>`).join('')}
    <rect width="364" height="10" rx="3" fill="${WOOD.base}"/><rect y="1" width="364" height="3.6" rx="1.8" fill="${WOOD.light}"/><rect y="7" width="364" height="3" rx="1.5" fill="${WOOD.shade}"/>
    <rect y="56" width="364" height="8" rx="2" fill="${WOOD.base}"/><rect y="56.5" width="364" height="2.6" rx="1.3" fill="${WOOD.light}"/><rect y="61.5" width="364" height="3" fill="${WOOD.shade}"/>`;
}

function floor() {
  const rows = [0, 17, 40, 73, 124];
  const lines = Array.from({ length: 15 }, (_, i) => (i - 7) * 46).map((x) => `M${195 + x} 0L${short(195 + x * ((HORIZON + 200) / HORIZON))} 200`).join('');
  return `<defs><linearGradient id="f" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e2ccb4"/><stop offset=".3" stop-color="#ecdac5"/><stop offset="1" stop-color="#f1e2d0"/></linearGradient><linearGradient id="sh" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#8d6a52" stop-opacity=".5"/><stop offset="1" stop-color="#8d6a52" stop-opacity="0"/></linearGradient></defs>
    <rect width="390" height="200" fill="url(#f)"/><path d="${lines}${rows.map((y) => `M0 ${y}H390`).join('')}" stroke="#cdb096" stroke-width="1" fill="none"/><rect width="390" height="16" fill="url(#sh)"/>`;
}

/** A brass pot, 80 wide and 104 high; its rim is at y 50. */
function pot(c, flowers) {
  const brass = { glint: mix(c.goldPale, '#ffffff', 0.6), light: c.goldPale, base: c.gold, shade: c.goldDeep, deep: mix(c.goldDeep, '#2c1a06', 0.5) };
  const body = 'M22 50C22 55 28 56 28 60C17 64 11 71 11 79C11 90 22 96 30 98L27 103H53L50 98C58 96 69 90 69 79C69 71 63 64 52 60C52 56 58 55 58 50z';
  const petals = Array.from({ length: 11 }, (_, i) => { // round its belly: narrower towards the sides
    const turn = ((i - 5) / 5.6) * 1.45;
    const [x, w] = [40 + Math.sin(turn) * 29, Math.max(1.2, 3.4 * Math.cos(turn))];
    const [l, m, r] = [x - w, x, x + w].map(short);
    return `M${l} 84C${l} 79 ${m} 76 ${m} 74.5C${m} 76 ${r} 79 ${r} 84z`;
  }).join('');
  return `<defs><radialGradient id="g"><stop offset="0" stop-color="#5d402c" stop-opacity=".55"/><stop offset="1" stop-color="#5d402c" stop-opacity="0"/></radialGradient><clipPath id="b"><path d="${body}"/></clipPath>
      <linearGradient id="m" x1="0" x2="1"><stop offset="0" stop-color="${brass.shade}"/><stop offset=".12" stop-color="${brass.base}"/><stop offset=".3" stop-color="${brass.light}"/><stop offset=".48" stop-color="${brass.base}"/><stop offset=".78" stop-color="${brass.shade}"/><stop offset=".92" stop-color="${brass.deep}"/><stop offset="1" stop-color="${brass.shade}"/></linearGradient></defs>
    <ellipse cx="45" cy="102" rx="38" ry="5.5" fill="url(#g)"/><ellipse cx="40" cy="50" rx="18" ry="4.4" fill="${brass.deep}"/>${flowers.behind}
    <path d="${body}" fill="url(#m)"/><g clip-path="url(#b)"><path d="M8 71C24 77 56 77 72 71M8 86C24 92 56 92 72 86" fill="none" stroke="${brass.deep}" stroke-width="1" opacity=".7"/><path d="M8 72.3C24 78.3 56 78.3 72 72.3M8 87.3C24 93.3 56 93.3 72 87.3" fill="none" stroke="${brass.light}" stroke-width=".9" opacity=".8"/>
      <path d="${petals}" fill="${brass.deep}" opacity=".45" transform="translate(0 2.5)"/><path d="M28 60.5C35 63 45 63 52 60.5" fill="none" stroke="${brass.deep}" stroke-width="1.2" opacity=".8"/>${brush(brass.glint, [0, 3.4, 0], '23,66 18,73 17.5,81 21,89', 'opacity=".9"')}${brush(brass.glint, [0, 1.6, 0], '27,65 23,71 22,77', 'opacity=".7"')}<path d="M27 100H53" stroke="${brass.deep}" stroke-width="1" opacity=".7"/></g>
    <path d="M22 50C28 54 52 54 58 50" fill="none" stroke="${brass.light}" stroke-width="2" stroke-linecap="round"/>${flowers.front}`;
}

export function drawings(c) {
  const greens = (turns, long) => turns.map((a, i) => leaf(40, 50, long, a, i % 3)).join('');
  const heads = [[22, 44], [31, 35], [43, 32], [54, 37], [60, 46], [27, 25], [38, 21], [50, 25], [37, 43], [48, 45]].map(([x, y], i) => marigold(x, y, 7.6, i % 3 ? c.flowers[1] : mix(c.flowers[1], '#ffdc62', 0.5))).join('');
  const sprays = bougainvillea(['34,50 28,38 14,24 8,28', '40,50 42,32 38,10', '46,50 54,34 66,20 73,26'], { n: 11, spread: 8, size: 6.2, tone: c.flowers[0], seed: 5, leaves: 0.45 });
  const spill = bougainvillea(['22,50 40,54 58,49'], { n: 8, spread: 5, size: 5.4, tone: c.flowers[0], seed: 9, leaves: 0.3 });
  return {
    sky: drawing(390, 670, sky(c), { sharp: 0.2 }), // it is soft, and so is the mist
    far: drawing(390, 200, far()),
    mist: drawing(390, 190, `<defs><linearGradient id="m" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbf1e6" stop-opacity="0"/><stop offset=".22" stop-color="#fbf1e6" stop-opacity=".62"/><stop offset=".62" stop-color="#f6f1e8" stop-opacity=".66"/><stop offset="1" stop-color="#eef0ea" stop-opacity="0"/></linearGradient></defs><rect width="390" height="190" fill="url(#m)"/>`, { sharp: 0.25 }),
    railing: drawing(364, 66, railing()),
    floor: drawing(390, 200, floor()),
    potFlowers: drawing(84, 108, pot(c, { behind: greens([150, 172, 196, 214], 34) + sprays, front: spill })),
    potMarigold: drawing(84, 108, pot(c, { behind: greens([118, 136, 158, 180, 202, 224, 242], 42) + heads, front: '' })),
  };
}

export function putTerrace(ctx, { art }, foot, mist = 0) {
  art.put(ctx, 'sky', 0, foot - RAIL + 10, { ax: 0, ay: 1 });
  art.put(ctx, 'far', 0, foot - HORIZON - 50, { ax: 0, ay: 0 });
  art.put(ctx, 'mist', 0, foot - 2, { ax: 0, ay: 1, alpha: mist });
  art.put(ctx, 'floor', 0, foot - 2, { ax: 0, ay: 0 });
  art.put(ctx, 'railing', 195, foot - RAIL, { ay: 0 });
}

/** The pots stand in front, at the feet of the arch. */
export function putPots(ctx, { art, high }) {
  art.put(ctx, 'potFlowers', 40, high - 8, { ay: 1, w: 84 });
  art.put(ctx, 'potMarigold', 356, high - 4, { ay: 1, w: 84 });
}
