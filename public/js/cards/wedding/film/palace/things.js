/**
 * What is laid out along the avenue, from straight above. Every one is a drawing with its own shadow in it.
 *
 *   thingDrawings(colour)     loungeA, loungeB   carpets with bolsters, cushions and a low table
 *                             parasolA, B, C     big embroidered parasols
 *                             rangoliA, B        powder patterns on a round of stone, with lamps
 *                             urli, tray         brass with water and flowers, with petals and lamps
 *                             drums, potted, palm, banana
 *   lamp(colour)              a small oil lamp on brass, around (0, 0)
 */
import { drawing } from '../art.js';
import { between } from '../moves.js';
import { along, arc, blooms, darker, grain, lighter, lobes, marigold, mix, petal, put, r, ring, shadow, soft, times, use } from './svg.js';
import { parasol } from './car.js';
import { banana, palm, pots } from './plants.js';

const WOOD = '#7d4a28';
const BLACK = '#3b2412';
const CREAM = '#fbf0da';

const stops = (list) => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');
/** Turned brass: the rim shines where it faces the sun, and inside it is the other way round. */
const brassDefs = (c) => `<linearGradient id="rim" x1=".1" y1=".1" x2=".9" y2=".9">${stops([[0, lighter(c.goldPale, 0.5)], [0.35, c.gold], [0.7, c.goldDeep], [1, c.gold]])}</linearGradient><linearGradient id="dish" x1=".1" y1=".1" x2=".9" y2=".9">${stops([[0, c.goldDeep], [0.5, c.gold], [1, c.goldPale]])}</linearGradient>`;
const plate = (radius, rim = 3) => `<circle r="${radius}" fill="url(#rim)"/><circle r="${radius - rim}" fill="url(#dish)"/><circle r="${r(radius - rim - 1.2)}" fill="none" stroke="#fff" stroke-width=".5" opacity=".35"/>`;

export const lamp = (c) => `<circle cx="1.6" cy="2" r="6" fill="${BLACK}" opacity=".26"/><circle r="5.8" fill="${c.goldDeep}"/><circle cx="-.3" cy="-.3" r="5.1" fill="${c.gold}"/><path d="M-3.6 .8C-3.6 -2 -1.6 -3 0 -5C1.6 -3 3.6 -2 3.6 .8A3.6 3.6 0 0 1 -3.6 .8Z" fill="#a4512c"/><circle cy=".9" r="2.3" fill="#e9b64f"/><circle cy="-2.4" r="3.6" fill="#ffe7a1" opacity=".55"/><path d="M0 -5.4C1.7 -3 1.4 -1.2 0 -.8C-1.4 -1.2 -1.7 -3 0 -5.4Z" fill="#fff6d2"/>`;

/* ---------------------------------------------------------------- cloth */
function carpet(c, { w, h, field, edge, ink, pale }) {
  const side = 14;
  const [fw, fh] = [w - 2 * side - 8, h - 2 * side - 8];
  const motif = (i) => (i % 2 ? `<path d="M0 -3.6L3 0L0 3.6L-3 0Z" fill="${c.gold}"/><path d="M0 -1.6L1.3 0L0 1.6L-1.3 0Z" fill="${edge}"/>` : `${ring(6, () => `<path d="${petal(4.4, 3)}" fill="${pale}"/>`)}<circle r="1.3" fill="${c.gold}"/>`);
  const row = (length, at, across) => { const n = Math.round(length / 11.5) | 1; return times(n, (i) => put(...at(((i + 0.5) / n) * length), motif(i), { turn: across ? 90 : 0 })); };
  const mid = side / 2 + 4;
  const fringe = times(Math.floor(w / 3), (i) => `M${r(i * 3 + 1.6)} ${-5}v5.4M${r(i * 3 + 1.6)} ${h - 0.4}v${r(between(i, 4.4, 5.8))}`);
  const buti = times(Math.floor(fh / 10), (j) => times(Math.floor(fw / 12), (i) => `<path d="M${r(6 + i * 12 + (j % 2) * 6)} ${r(6 + j * 10)}m0 -2l1.5 2l-1.5 2l-1.5 -2z"/>`));
  const medal = (k) => `<g transform="scale(${r(k * 0.74)} ${k})"><path d="${lobes(16, 40, 3)}" fill="${c.gold}"/><path d="${lobes(16, 37.6, 3)}" fill="${edge}"/><path d="${lobes(16, 31, 2.6)}" fill="${pale}"/>${ring(8, () => `<path d="${petal(27, 13)}" fill="${ink}"/><path d="${petal(20, 7)}" fill="${pale}"/>`)}<circle r="8" fill="${edge}"/><circle r="4.6" fill="${c.gold}"/></g>`;
  return `<path d="${fringe}" stroke="${CREAM}" stroke-width="1" stroke-linecap="round"/><rect width="${w}" height="${h}" rx="1.4" fill="${c.gold}"/><rect x="2.4" y="2.4" width="${w - 4.8}" height="${h - 4.8}" fill="${edge}"/>
    ${row(w - side, (d) => [d + side / 2, mid - 1], false)}${row(w - side, (d) => [d + side / 2, h - mid + 1], false)}${row(h - side * 2 - 8, (d) => [mid - 1, d + side + 4], true)}${row(h - side * 2 - 8, (d) => [w - mid + 1, d + side + 4], true)}
    <rect x="${side + 1.6}" y="${side + 1.6}" width="${fw + 4.8}" height="${fh + 4.8}" fill="${c.goldPale}"/><rect x="${side + 3}" y="${side + 3}" width="${fw + 2}" height="${fh + 2}" fill="${edge}"/>
    <svg x="${side + 4}" y="${side + 4}" width="${fw}" height="${fh}" viewBox="0 0 ${fw} ${fh}"><rect width="${fw}" height="${fh}" fill="${field}"/><g fill="${ink}" opacity=".5">${buti}</g>${put(fw / 2, fh / 2, medal(0.94))}${[[0, 0], [fw, 0], [0, fh], [fw, fh]].map(([x, y]) => put(x, y, medal(0.62))).join('')}</svg>
    <rect width="${w}" height="${h}" fill="url(#weave)" opacity=".55"/>`;
}

/** A long round cushion that lies across the picture, w x 15, or along it (up). */
function bolster(c, w, colour, up = false) {
  const h = 15;
  const end = (x, side) => `<path d="M${x} 1.4C${x + side * 5} 1 ${x + side * 6.4} 5 ${x + side * 6.4} 7.5S${x + side * 5} 14 ${x} 13.6Z" fill="${darker(colour, 0.22)}"/><circle cx="${x + side * 6.2}" cy="7.5" r="1.9" fill="${c.goldPale}" stroke="${c.goldDeep}" stroke-width=".4"/>`;
  const body = `${end(1, -1)}${end(w - 1, 1)}<rect width="${w}" height="${h}" rx="3" fill="${colour}"/><rect width="${w}" height="${h}" rx="3" fill="url(#${up ? 'roundUp' : 'round'})"/>${[5, w - 9].map((x) => `<path d="M${x} .3h4v14.4h-4z" fill="${c.gold}"/><path d="M${x + 2} .6v13.8" stroke="${c.goldPale}" stroke-width=".9" stroke-dasharray="1.4 1.2"/>`).join('')}${times(Math.floor((w - 26) / 9), (i) => `<g transform="translate(${r(17.4 + i * 9)} 7.5)">${ring(4, () => `<path d="${petal(3, 2.2)}" fill="${c.goldPale}"/>`, 45)}</g>`)}`;
  return `<rect x="3" y="4" width="${w + 3}" height="${h}" rx="6" fill="${BLACK}" opacity=".34" filter="url(#near)"${up ? ' transform="translate(2 -4)"' : ''}/>${body}`;
}
const upright = (c, w, colour) => `<g transform="rotate(90)">${bolster(c, w, colour, true)}</g>`;

function cushion(c, size, colour, turn = 0) {
  const s = size / 2;
  const shape = `M${-s} ${-s}Q0 ${-s * 0.8} ${s} ${-s}Q${s * 0.8} 0 ${s} ${s}Q0 ${s * 0.8} ${-s} ${s}Q${-s * 0.8} 0 ${-s} ${-s}Z`;
  return `<g transform="rotate(${turn})"><path d="${shape}" transform="translate(3 4)" fill="${BLACK}" opacity=".32" filter="url(#near)"/><path d="${shape}" fill="${colour}" stroke="${c.goldPale}" stroke-width="1"/><path d="M${-s} ${-s}Q0 ${-s * 0.8} ${s} ${-s}L0 0Z" fill="#fff" opacity=".2"/><path d="M${s} ${s}Q0 ${s * 0.8} ${-s} ${s}L0 0Z" fill="${BLACK}" opacity=".22"/><path d="M${s} ${-s}Q${s * 0.8} 0 ${s} ${s}L0 0Z" fill="${BLACK}" opacity=".1"/>${ring(8, () => `<path d="${petal(s * 0.62, s * 0.34)}" fill="${c.goldPale}"/>`)}<circle r="${r(s * 0.17)}" fill="${c.gold}"/>${[[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${c.gold}"/>`).join('')}</g>`;
}

/** Tea for a few: a carved low table with a brass tray, cups, sweets and marigolds. */
function table(c) {
  const cup = (x, y) => `<circle cx="${x + 1}" cy="${y + 1.3}" r="3.8" fill="${BLACK}" opacity=".25"/><circle cx="${x}" cy="${y}" r="3.7" fill="${CREAM}"/><circle cx="${x}" cy="${y}" r="2.6" fill="#9a5a2c"/><path d="M${x - 1.8} ${y - 1.2}a2.2 2.2 0 0 1 2 -1" stroke="#fff" stroke-width=".6" fill="none"/>`;
  return `<path d="${lobes(8, 24, 2.4, 22.5)}" transform="translate(5 7)" fill="${BLACK}" opacity=".36" filter="url(#near)"/><path d="${lobes(8, 24, 2.4, 22.5)}" fill="${darker(WOOD, 0.3)}"/><path d="${lobes(8, 22.4, 2.2, 22.5)}" fill="${lighter(WOOD, 0.12)}"/><path d="${lobes(8, 20.4, 2, 22.5)}" fill="none" stroke="${c.goldPale}" stroke-width=".9"/>
    <g transform="translate(-3 -3)">${plate(13, 2)}${put(0, 0, `<circle r="5" fill="${c.goldDeep}"/>${ring(5, () => `<g transform="translate(0 -3.4)">${marigold(c.flowers[1], 3)}</g>`)}${marigold(c.flowers[0], 3.2)}`)}</g>
    ${cup(12.6, -9)}${cup(14, 3.4)}${cup(-13.6, 11.6)}<circle cx="5.6" cy="14" r="6" fill="url(#rim)"/><circle cx="5.6" cy="14" r="5" fill="${CREAM}"/>${[[3.4, 12.6], [7.4, 12.4], [5.5, 15.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.9" fill="#e59a2e"/><circle cx="${x - 0.5}" cy="${y - 0.6}" r=".7" fill="#ffd98a"/>`).join('')}`;
}

const clothDefs = (c) => `<pattern id="weave" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><path d="M0 .6H2.4" stroke="${BLACK}" stroke-width=".5" opacity=".28"/><path d="M0 1.8H2.4" stroke="#fff" stroke-width=".4" opacity=".16"/></pattern>
  <linearGradient id="round" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".26" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${BLACK}" stop-opacity=".5"/></linearGradient>
  <linearGradient id="roundUp" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".26" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${BLACK}" stop-opacity=".5"/></linearGradient>${soft('near', 2)}${brassDefs(c)}`;

function lounge(c, second) {
  const cloth = second
    ? { field: mix(c.paper, c.goldPale, 0.45), edge: c.bright, ink: c.main, pale: c.goldPale }
    : { field: c.main, edge: c.deep, ink: c.bright, pale: c.goldPale };
  const [w, h] = [122, 190];
  const soft2 = second ? c.main : mix(c.soft, c.paper, 0.35);
  const laid = second
    ? `${put(14, 14, bolster(c, 44, c.main))}${put(64, 14, bolster(c, 44, c.main))}${put(29, 58, upright(c, 42, c.gold))}${put(29, 106, upright(c, 42, c.gold))}${put(101, 60, cushion(c, 23, c.bright, 12))}${put(98, 142, cushion(c, 22, c.main, -14))}${put(66, 96, table(c))}${put(28, 166, cushion(c, 20, c.bright, 30))}`
    : `${put(14, 161, bolster(c, 44, soft2))}${put(64, 161, bolster(c, 44, soft2))}${put(108, 30, upright(c, 42, c.gold))}${put(108, 80, upright(c, 42, c.gold))}${put(27, 33, cushion(c, 23, soft2, -10))}${put(60, 27, cushion(c, 21, c.gold, 16))}${put(56, 92, table(c))}${put(24, 136, cushion(c, 21, c.bright, 24))}`;
  return drawing(w + 24, h + 28, `<defs>${clothDefs(c)}</defs><rect x="12" y="13" width="${w}" height="${h}" fill="${BLACK}" opacity=".3" filter="url(#near)"/><g transform="translate(8 10)">${carpet(c, { w, h, ...cloth })}${laid}</g>`);
}

/* ---------------------------------------------------------------- on the ground */
function rangoli(c, second) {
  const powder = second ? [c.bright, c.flowers[2], c.flowers[1], c.main] : [c.flowers[0], c.flowers[1], '#fffaf0', c.main];
  const n = second ? 12 : 8;
  const petals = (far, long, wide, colour, from = 0) => ring(n, () => `<g transform="translate(0 ${-far})"><path d="${petal(long, wide)}" fill="${colour}"/></g>`, from);
  const dots = (far, count, size, colour, from = 0) => ring(count, () => `<circle cy="${-far}" r="${size}" fill="${colour}"/>`, from);
  return `<circle r="40" fill="${powder[3]}"/><circle r="37.6" fill="${powder[2]}"/>${petals(17, 21, second ? 11 : 16, powder[0])}${petals(20, 14, second ? 6 : 9, powder[1])}${petals(21, 9, 4, powder[2])}${dots(35, n, 1.8, powder[1], 180 / n)}<circle r="18.6" fill="${powder[2]}"/><circle r="17.4" fill="${powder[1]}"/>${petals(4, 13, second ? 6 : 8.4, powder[3], 180 / n)}${petals(4, 9.6, 3.6, powder[2], 180 / n)}<circle r="6" fill="${powder[0]}"/><circle r="3" fill="${powder[2]}"/>${dots(43.4, n * 3, 1.3, powder[0])}`;
}
/** Powder never has a clean edge. */
const DUSTY = `<filter id="dusty" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/></filter>`;

function onStone(c, second) {
  const lamps = ring(8, () => `<g transform="translate(0 -51) scale(.82)">${lamp(c)}</g>`, 22.5);
  return drawing(128, 128, `<defs>${DUSTY}${grain('stone', '#8a5a34', { strong: 0.5 })}</defs>${put(64, 64, `<circle cx="2" cy="2.6" r="60" fill="${BLACK}" opacity=".24"/><circle r="60" fill="#cda673"/><circle r="58.4" fill="#efd9b2"/>${ring(24, () => '<path d="M0 -58.4V-46.4" stroke="#cda673" stroke-width=".8"/>')}<circle r="46.4" fill="#f4e3c2" stroke="#cda673" stroke-width=".9"/><circle r="60" fill="url(#stone)" opacity=".5"/><g filter="url(#dusty)">${rangoli(c, second)}</g>${lamps}`)}`);
}

function urli(c) {
  const afloat = [['m0', -9, -10, 1.15], ['r0', 9, -12, 1.1], ['m1', 14, 4, 1.05], ['m0', 3, 13, 1.1], ['r0', -12, 7, 1.15], ['j', 0, -1, 1.6], ['j', -18, -2, 1.3], ['j', 8, -2, 1.2], ['j', -4, 19, 1.2]];
  return drawing(82, 82, `<defs>${blooms(c)}${brassDefs(c)}<radialGradient id="deep" cx=".42" cy=".4" r=".62">${stops([[0, '#86b7ad'], [0.75, '#4d8a86'], [1, '#2c5f60']])}</radialGradient></defs>${put(38, 37, `${shadow(5, 7, 32, 2.4, 0.42)}<path d="${lobes(20, 34, 1.4)}" fill="url(#rim)"/><circle r="30.4" fill="${c.goldDeep}"/><circle r="28.8" fill="url(#dish)"/><circle r="26.4" fill="url(#deep)"/><path d="M-19 -13A23 23 0 0 1 -4 -22.6" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>${times(16, (i) => `<path d="${petal(4.4, 3)}" fill="${c.flowers[i % 3]}" transform="translate(${r(between(i, -17, 17, 3))} ${r(between(i, -17, 17, 4))}) rotate(${i * 47})"/>`)}${afloat.map(([id, x, y, k]) => use(id, x, y, { k, turn: x * 9 })).join('')}`)}`);
}

function tray(c) {
  const heap = times(46, (i) => { const a = i * 2.4; const far = Math.sqrt(i / 46) * 12.6; return `<path d="${petal(5.4, 3.8)}" fill="${[c.flowers[0], lighter(c.flowers[0], 0.3), c.flowers[2], darker(c.flowers[0], 0.16)][i % 4]}" transform="translate(${r(Math.cos(a) * far)} ${r(Math.sin(a) * far)}) rotate(${r(i * 71)})"/>`; });
  const lamps = [0, 120, 240].map((a) => { const [x, y] = arc(0, 0, 17.4, 17.4, a, a)(0); return put(x, y, lamp(c), { k: 0.74, turn: a }); }).join('');
  return drawing(64, 64, `<defs>${blooms(c)}${brassDefs(c)}</defs>${put(30, 29, `${shadow(4, 5.4, 25, 1.8, 0.4)}${plate(26, 2.6)}${ring(26, () => `<circle cy="-24.7" r=".7" fill="${c.goldDeep}"/>`)}${heap}${lamps}${along(arc(0, 0, 17.4, 17.4, 30, 90), 9).map(({ x, y }) => use('m0', x, y, { k: 0.66 })).join('')}${along(arc(0, 0, 17.4, 17.4, 150, 210), 9).map(({ x, y }) => use('m0', x, y, { k: 0.66 })).join('')}${along(arc(0, 0, 17.4, 17.4, 270, 330), 9).map(({ x, y }) => use('m0', x, y, { k: 0.66 })).join('')}`)}`);
}

/** Two kettle drums: hide stretched over a bowl, laced all round, and a pair of sticks. */
function drums(c) {
  const one = (size) => {
    const lacing = ring(18, () => `<path d="M0 ${-size - 4.6}L${r(size * 0.17)} ${-size + 0.6}" stroke="${CREAM}" stroke-width="1" stroke-linecap="round"/><path d="M0 ${-size - 4.6}L${r(-size * 0.17)} ${-size + 0.6}" stroke="${CREAM}" stroke-width="1" stroke-linecap="round"/>`);
    return `${shadow(6, 8, size + 4, 2.6, 0.42)}<circle r="${size + 5.4}" fill="${darker(c.main, 0.36)}"/><circle cx="-.6" cy="-.7" r="${size + 4.4}" fill="${c.main}"/>${lacing}<circle r="${size}" fill="${darker('#e8d2a8', 0.34)}"/><circle cx="-.4" cy="-.5" r="${size - 1.2}" fill="url(#hide)"/><circle r="${r(size * 0.72)}" fill="none" stroke="#b78e5a" stroke-width=".7" opacity=".7"/><circle r="${r(size * 0.34)}" fill="#6b3c22" opacity=".82"/><circle r="${r(size * 0.34)}" cx="-.6" cy="-.8" fill="#8a5230" opacity=".6"/><path d="M${r(-size * 0.62)} ${r(-size * 0.42)}A${r(size * 0.76)} ${r(size * 0.76)} 0 0 1 ${r(-size * 0.1)} ${r(-size * 0.74)}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`;
  };
  const stick = (turn) => `<g transform="rotate(${turn})"><path d="M-22 1.4H17" stroke="${BLACK}" stroke-width="2.6" opacity=".3" stroke-linecap="round" transform="translate(2 3)"/><path d="M-22 0H17" stroke="#6d3f20" stroke-width="2.6" stroke-linecap="round"/><path d="M-22 -.6H15" stroke="#b67c4c" stroke-width=".8" stroke-linecap="round"/><circle cx="19" r="3.5" fill="${c.bright}"/><circle cx="18.2" cy="-.9" r="1.3" fill="#fff" opacity=".5"/></g>`;
  return drawing(116, 74, `<defs><radialGradient id="hide" cx=".38" cy=".34" r=".8">${stops([[0, '#fff6e0'], [0.7, '#ecd5aa'], [1, '#c9a671']])}</radialGradient></defs>${put(35, 34, one(24))}${put(83, 36, one(20))}${put(52, 34, stick(-28))}${put(64, 44, stick(16))}`);
}

export function thingDrawings(c) {
  const shaded = (size, radius, how) => drawing(size, size, put(size / 2 - 6, size / 2 - 8, `${shadow(13, 17, radius, 4, 0.4)}${parasol(c, { radius, ...how })}`));
  const plant = (size, body) => drawing(size, size, `<defs>${soft('soft', 2.4)}<filter id="dark"><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .13  0 0 0 0 .06  0 0 0 .42 0"/><feGaussianBlur stdDeviation="2.2"/></filter></defs>${put(size / 2 - 4, size / 2 - 5, `<g transform="translate(9 12)" filter="url(#dark)">${body}</g>${body}`)}`);
  return {
    loungeA: lounge(c, false),
    loungeB: lounge(c, true),
    parasolA: shaded(150, 58, { n: 18, cloth: c.main, trim: c.goldPale, motif: 'bud', ink: c.goldPale }),
    parasolB: shaded(116, 43, { n: 14, cloth: mix(c.paper, c.goldPale, 0.3), trim: c.bright, motif: 'flower', ink: c.main, shade: 0.24 }),
    parasolC: shaded(126, 47, { n: 16, cloth: c.flowers[1], trim: c.main, motif: 'bud', ink: c.deep }),
    rangoliA: onStone(c, false),
    rangoliB: onStone(c, true),
    urli: urli(c),
    tray: tray(c),
    drums: drums(c),
    potted: drawing(76, 70, put(36, 34, pots(c))),
    palm: plant(150, palm({ long: 54, n: 9 })),
    banana: plant(140, banana({ long: 58, n: 7 })),
  };
}
