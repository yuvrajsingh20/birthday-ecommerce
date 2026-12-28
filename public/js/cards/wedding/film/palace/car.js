/**
 * The wedding car from straight above: an open tourer that drives up the picture, with garlands over its bonnet and
 * its boot. The two on the back seat sit under a parasol.
 *
 *   carDrawings(colour)     car (104 x 204, its middle is the middle of the car), carShadow, chhatri (the parasol)
 *   parasol(colour, how)    a parasol from above, around (0, 0): the big ones along the avenue are made with it too
 */
import { drawing } from '../art.js';
import { blooms, both, darker, lighter, mix, petal, put, r, ring, rope, sag, soft, times } from './svg.js';

const WOOD = '#8a5730';
const GLASS = '#dcebe8';
const SKIN = '#a06a44';

const BODY = 'M-20 -18C-23.6 -8 -25 8 -25 24C-25 46 -24 62 -19.6 76C-16 86 -8 90 0 90C8 90 16 86 19.6 76C24 62 25 46 25 24C25 8 23.6 -8 20 -18Z';
const BONNET = 'M-11.4 -71C-13.6 -54 -18 -32 -20.4 -15Q0 -22 20.4 -15C18 -32 13.6 -54 11.4 -71Q0 -75 -11.4 -71Z';
/** The right wings; the left ones are their mirror images. */
const FRONT_WING = 'M20.5 -80C29 -83 37 -77 37.4 -64C37.8 -48 34.4 -34 33 -14L24.5 -14C24.4 -32 21.4 -50 17.6 -64C15.6 -72 16.4 -78.4 20.5 -80Z';
const REAR_WING = 'M24.5 32C30.4 29.5 35.4 36 37.4 48C39.4 62 35.4 77 28 84.5C23.4 88 19 83.6 19.8 76.6C22.6 64 24.4 48 24.5 32Z';
const BOARD = 'M24 -16H33L32.6 35H24Z';

const stops = (list) => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');
/** Across something round that lies along the car, from x0 to x1: the sun is on its left. */
const across = (id, x0, x1, colour, { shade = 0.42 } = {}) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x1}" y1="0" y2="0">${stops([[0, darker(colour, shade * 0.2)], [0.2, lighter(colour, 0.42)], [0.42, colour], [0.72, darker(colour, shade * 0.45)], [1, darker(colour, shade)]])}</linearGradient>`;

function wings(c) {
  const side = (paint) => `<path d="${BOARD}" fill="${darker(c.main, 0.5)}"/>${times(10, (i) => `<path d="M26.4 ${r(-11 + i * 4.7)}H31.4" stroke="${c.goldPale}" stroke-width=".9" opacity=".75"/>`)}<g fill="${paint}" stroke="${darker(c.main, 0.6)}" stroke-width=".7"><path d="${FRONT_WING}"/><path d="${REAR_WING}"/></g>`;
  return `<g transform="scale(-1 1)">${side('url(#wingL)')}</g>${side('url(#wingR)')}
    <g fill="none" stroke="#fff" stroke-linecap="round" stroke-width="1.5" opacity=".5"><path d="M-34 -66C-33.6 -73 -30 -77.6 -25.6 -78M-34.6 52C-33.6 42 -31 37 -28.4 35M22 -72C23.6 -76.4 26 -77.6 28.4 -77.4M27.6 36.6C29.6 38 31 41 31.8 45"/></g>`;
}

function front(c) {
  const rail = (y0, bow, half) => `<path d="M${-half} ${y0}Q0 ${y0 + bow} ${half} ${y0}" fill="none" stroke="${c.goldDeep}" stroke-width="4" stroke-linecap="round"/><path d="M${-half} ${y0 - 0.8}Q0 ${y0 + bow - 0.8} ${half} ${y0 - 0.8}" fill="none" stroke="${c.goldPale}" stroke-width="1.7" stroke-linecap="round"/>`;
  const holder = both(`<path d="M8 -84V-70M11 86V93" stroke="${c.goldDeep}" stroke-width="2.4"/>`);
  return `${holder}${rail(-83.4, -6, 33)}${rail(89.6, 5, 28)}`;
}
const lamps = (c) => both(`<g transform="translate(14.6 -77.4)"><path d="M-5 0C-5 7 -2.4 12 0 12C2.4 12 5 7 5 0Z" fill="url(#brass)" stroke="${c.goldDeep}" stroke-width=".5"/><ellipse rx="5" ry="2.5" fill="${GLASS}" stroke="${c.goldDeep}" stroke-width=".9"/></g>`);

function bonnet(c, paint) {
  return `<path d="${BONNET}" fill="url(#body)" stroke="${darker(paint, 0.4)}" stroke-width=".6"/>
    <path d="M-1.1 -72V-18.6H1.1V-72Z" fill="${c.main}" opacity=".9"/><path d="M-5.6 -71.6L-9.4 -18.6M5.6 -71.6L9.4 -18.6" stroke="${darker(paint, 0.34)}" stroke-width=".6"/>
    <path d="M-12.6 -72Q0 -79 12.6 -72L11.6 -67Q0 -73 -11.6 -67Z" fill="url(#brass)" stroke="${c.goldDeep}" stroke-width=".6"/>
    <circle cy="-73.6" r="2.4" fill="${c.goldPale}" stroke="${c.goldDeep}" stroke-width=".7"/>`;
}

/** What one sees because there is no roof: dashboard, wheel, seats, and who is driving. */
function cabin(c) {
  const seat = (y, h, half) => `<rect x="${-half}" y="${y}" width="${half * 2}" height="${h}" rx="4" fill="url(#seat)"/>${times(6, (i) => `<path d="M${r(-half + (half / 3.5) * (i + 1))} ${y + 1.2}V${y + h - 1.2}" stroke="${darker(c.main, 0.45)}" stroke-width=".6" opacity=".8"/>`)}`;
  const cloth = lighter(c.gold, 0.15);
  const turban = `<circle r="7.2" fill="${darker(cloth, 0.4)}"/><circle cx="-.4" cy="-.4" r="6.5" fill="${cloth}"/>
    <g fill="none" stroke="${darker(cloth, 0.36)}" stroke-width=".9"><path d="M-6.2 -1C-3 -5 3 -5.4 5.8 -1.6"/><path d="M-5.8 1.7C-2.6 -2.4 3.4 -2.8 6 1"/><path d="M-4 4.5C-1.6 .8 3 .4 5 3.4"/></g>
    <path d="M-5 -3.4C-3.4 -5.8 -.6 -6.6 1.4 -6.2" fill="none" stroke="${lighter(cloth, 0.7)}" stroke-width="1.2" stroke-linecap="round"/><path d="M4.4 4C8 6 8.4 10 6.4 13L3.6 11.6C5 9 4.4 7 2.4 5.8Z" fill="${cloth}" stroke="${darker(cloth, 0.4)}" stroke-width=".5"/>`;
  return `<path d="M-19 -4C-20.6 8 -20.6 40 -18.6 57H18.6C20.6 40 20.6 8 19 -4Q0 -11 -19 -4Z" fill="#33190f"/>
    <path d="M-19 -4Q0 -11 19 -4L19.4 1.4Q0 -5.2 -19.4 1.4Z" fill="${WOOD}"/><path d="M-19 -3.6Q0 -10.6 19 -3.6" fill="none" stroke="${lighter(WOOD, 0.4)}" stroke-width=".7"/>
    ${seat(10, 12, 18)}${seat(20.5, 6.5, 19)}${seat(34, 12, 18)}${seat(45.5, 7, 19)}
    <ellipse cx="9.6" cy="2.4" rx="7.4" ry="5" fill="none" stroke="#20100a" stroke-width="1.8"/><path d="M2.4 2.4H16.8M9.6 2.4V7" stroke="#20100a" stroke-width="1"/>
    <path d="M1 14.6C1 10 5 8.6 9.6 8.6S18.4 10 18.4 14.6C18.4 18.8 14.4 20 9.6 20S1 18.8 1 14.6Z" fill="#f7eedd"/><path d="M3 12.6C1.8 8 1.8 5 2.6 3M16.4 12.6C17.4 8 17.4 5 16.6 3" fill="none" stroke="#f7eedd" stroke-width="3.8" stroke-linecap="round"/><circle cx="2.7" cy="1.8" r="1.8" fill="${SKIN}"/><circle cx="16.5" cy="1.8" r="1.8" fill="${SKIN}"/>
    ${put(9.6, 13.6, turban)}
    ${put(-9, 14.6, `<circle r="7" fill="${c.goldDeep}"/><circle r="6" fill="${c.gold}"/>${put(-2, -1.2, '<use href="#m0"/>', { k: 0.56 })}${put(2.2, -1.6, '<use href="#m1"/>', { k: 0.54 })}${put(0.2, 2.4, '<use href="#m0"/>', { k: 0.54 })}`)}
    <path d="M-21 -8Q0 -15.4 21 -8L19.8 -2.6Q0 -9.6 -19.8 -2.6Z" fill="${GLASS}" opacity=".5"/><path d="M-21 -8.4Q0 -15.8 21 -8.4" fill="none" stroke="${c.goldDeep}" stroke-width="2.2" stroke-linecap="round"/><path d="M-21 -8.8Q0 -16.2 21 -8.8" fill="none" stroke="${c.goldPale}" stroke-width="1" stroke-linecap="round"/>`;
}

function boot(c, paint) {
  const fold = (y, bow) => `M-22.8 ${y}Q0 ${y + bow} 22.8 ${y}`;
  const hood = lighter(c.main, 0.12);
  return `<path d="${fold(53.6, 3)}L23.2 63.6Q0 69 -23.2 63.6Z" fill="${hood}"/><path d="${fold(56.6, 3.6)}${fold(59.8, 4.2)}" fill="none" stroke="${darker(hood, 0.4)}" stroke-width="1"/><path d="${fold(54.4, 3)}${fold(57.6, 3.6)}${fold(60.8, 4.2)}" fill="none" stroke="${lighter(hood, 0.4)}" stroke-width=".8"/>
    <path d="M-20.8 68Q0 73.4 20.8 68" fill="none" stroke="${darker(paint, 0.35)}" stroke-width=".7"/><path d="M-1.1 71.4H1.1V89.6H-1.1Z" fill="${c.main}" opacity=".9"/>`;
}

function garlands() {
  const flower = { size: 3.4, step: 4.5 };
  const buds = { of: ['j'], size: 3, step: 4.6 };
  const v = (x0, y0, x1, y1, bow) => (p) => [x0 + (x1 - x0) * p + Math.sin(p * Math.PI) * bow, y0 + (y1 - y0) * p];
  return both(rope(v(2, -66, 19.6, -17, 1.4), { of: ['m0', 'm0', 'm1'], ...flower, salt: 3 }) + rope(v(1.8, -57, 11, -19.6, 0.6), { ...buds, salt: 5 }))
    + rope(sag(-19.4, -17, 19.4, -17, -6.6), { of: ['m0', 'm0', 'm1'], ...flower, salt: 9 })
    + put(0, -62.6, `${ring(6, () => `<path d="${petal(9, 5)}" fill="#64803a"/>`, 30)}<use href="#r0" transform="scale(1.1)"/>`)
    + rope(sag(-21, 66, 21, 66, 7), { of: ['m0', 'm0', 'm1'], ...flower, salt: 21 })
    + rope(sag(-19.4, 68.6, 19.4, 68.6, 13), { ...buds, salt: 23 })
    + rope(sag(-18, 72, 18, 72, 15.4), { of: ['m0', 'm1', 'm0'], ...flower, salt: 25 })
    + put(0, 74.4, '<use href="#r0" transform="scale(.86)"/>');
}

function car(c) {
  const paint = mix(c.paper, c.paperEdge, 0.35);
  return `<defs>${blooms(c)}${across('body', -25, 25, paint, { shade: 0.34 })}${across('wingR', 17, 38, c.main)}
      <linearGradient id="wingL" gradientUnits="userSpaceOnUse" x1="17" x2="38" y1="0" y2="0">${stops([[0, darker(c.main, 0.42)], [0.3, darker(c.main, 0.16)], [0.55, c.main], [0.8, lighter(c.main, 0.42)], [1, darker(c.main, 0.08)]])}</linearGradient>
      <linearGradient id="seat" x1="0" y1="0" x2="1" y2="1">${stops([[0, c.bright], [1, darker(c.main, 0.24)]])}</linearGradient>
      <linearGradient id="brass" x1="0" y1="0" x2="1" y2=".3">${stops([[0, c.goldPale], [0.5, c.gold], [1, c.goldDeep]])}</linearGradient></defs>
    ${put(52, 102, `<path d="M-24 -66H24L25 80H-25Z" fill="${darker(c.main, 0.74)}"/>${front(c)}${wings(c)}<path d="${BODY}" fill="url(#body)" stroke="${darker(paint, 0.42)}" stroke-width=".6"/>${bonnet(c, paint)}${lamps(c)}${cabin(c)}${boot(c, paint)}${garlands()}`)}`;
}

/**
 * A round parasol from above, like a flower with n panels of cloth.
 *   cloth, trim   the colour of the panels and of the frill
 *   motif, ink    what is embroidered on every panel ('bud' or 'flower'), and in which colour
 */
export function parasol(c, { radius = 50, n = 16, cloth = c.main, trim = c.goldPale, motif = 'bud', ink = c.goldPale, shade = 0.42 } = {}) {
  const wide = Math.tan(Math.PI / n);
  const lit = (angle) => Math.cos(((angle + 45) * Math.PI) / 180); // 1 towards the sun, -1 away from it
  const toned = (colour, angle, dark) => (lit(angle) > 0 ? lighter(colour, lit(angle) * 0.3) : darker(colour, -lit(angle) * dark));
  const marks = {
    bud: `<path d="M0 -40C3.4 -36 3.6 -31.4 0 -27.6C-3.6 -31.4 -3.4 -36 0 -40Z" fill="${ink}"/><path d="M0 -37.4C1.5 -35 1.5 -32.6 0 -30.6C-1.5 -32.6 -1.5 -35 0 -37.4Z" fill="${darker(cloth, 0.1)}"/><path d="M0 -27.6V-22.6M0 -24.6C2 -24.8 3 -26 3.4 -27.4M0 -24.6C-2 -24.8 -3 -26 -3.4 -27.4" fill="none" stroke="${ink}" stroke-width=".8"/>`,
    flower: `<g transform="translate(0 -33.4)">${ring(6, () => `<path d="${petal(4.6, 3)}" fill="${ink}"/>`)}<circle r="1.3" fill="${c.gold}"/></g><path d="M0 -26.6L1.6 -24L0 -21.4L-1.6 -24Z" fill="${ink}"/>`,
  };
  const panel = (i, angle) => {
    const x = r(50 * wide);
    return `<path d="M0 0L${-x} -50Q0 -48.4 ${x} -50Z" fill="${toned(cloth, angle, shade)}"/><path d="M0 0L0 -49.2L${x} -50Z" fill="#35150f" opacity=".07"/>${marks[motif]}<circle cy="-45.4" r="1.3" fill="${ink}"/><path d="M0 0L${-x} -50" stroke="${darker(cloth, 0.5)}" stroke-width=".8" opacity=".55"/>`;
  };
  const frill = (i, angle) => {
    const x = 54.6 * wide;
    return `<path d="M${r(-x)} -49.6Q${r(-x * 0.9)} -56.6 0 -56.8Q${r(x * 0.9)} -56.6 ${r(x)} -49.6Z" fill="${toned(trim, angle, 0.34)}"/><path d="M${r(-x * 0.7)} -54.4Q0 -57.6 ${r(x * 0.7)} -54.4" fill="none" stroke="${c.goldDeep}" stroke-width=".8"/><circle cx="${r(-x)}" cy="-52.4" r="1.7" fill="${c.gold}" stroke="${c.goldDeep}" stroke-width=".4"/>`;
  };
  const band = (at, w, colour) => `<circle r="${at}" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
  return `<g transform="scale(${r(radius / 50)})">${ring(n, frill)}${ring(n, panel)}${band(43, 0.7, ink)}${band(47.6, 1, ink)}${band(18.4, 2.6, darker(cloth, shade * 0.7))}${band(20, 0.6, ink)}${band(16.8, 0.6, ink)}${ring(n, () => `<circle cy="-18.4" r=".9" fill="${ink}"/>`)}
    ${ring(8, () => `<path d="${petal(14, 6.6)}" fill="none" stroke="${ink}" stroke-width=".8"/>`)}<circle r="4.4" fill="${c.goldDeep}"/><circle cx="-.4" cy="-.4" r="3.6" fill="${c.gold}"/><circle cx="-1.2" cy="-1.2" r="1.3" fill="${lighter(c.goldPale, 0.5)}"/></g>`;
}

export function carDrawings(c) {
  const outline = `<path d="${BODY}"/><path d="${BONNET}"/>${both(`<path d="${FRONT_WING}"/><path d="${REAR_WING}"/><path d="${BOARD}"/>`)}`;
  return {
    car: drawing(104, 204, car(c), { sharp: 1.15 }),
    carShadow: drawing(124, 220, `<defs>${soft('s', 4)}</defs><g filter="url(#s)" fill="#3b2412" opacity=".5" transform="translate(62 110)">${outline}</g>`, { sharp: 0.5 }),
    chhatri: drawing(66, 66, put(33, 33, parasol(c, { radius: 26, n: 14, cloth: c.bright, trim: c.goldPale, motif: 'flower', ink: c.goldPale })), { sharp: 1.15 }),
  };
}
