/**
 * Everything green, from straight above: what stands along the avenue and in the courtyard. All around (0, 0).
 *
 *   palm({ long, n })      a potted palm; n fronds
 *   banana({ long, n })    a banana plant with broad, torn leaves
 *   tree({ radius, fruit }) a clipped round tree
 *   pots(colour)           flower pots standing together
 */
import { between, chance } from '../moves.js';
import { darker, leaf, lighter, lobes, marigold, mix, put, r, ring, times } from './svg.js';

const LEAF = '#5d7f3a';
const DEEP = '#2f4a26';
const SUNNY = '#a9bd5e';
const CLAY = '#b5653a';

/** 1 for a leaf that points towards the sun (up left), -1 for one that points away from it. */
const sunOn = (degrees) => Math.cos(((degrees + 45) * Math.PI) / 180);
const green = (degrees, i) => {
  const sun = sunOn(degrees) * 0.5 + between(i, -0.14, 0.14, 31);
  return sun > 0 ? mix(LEAF, SUNNY, sun * 0.8) : mix(LEAF, DEEP, -sun * 1.1);
};

/** One frond: a bent rib with narrow leaflets on both sides. It points up. */
function frond(long, bend, colour) {
  const rib = (p) => [bend * p * p, -long * p];
  const blades = times(13, (i) => {
    const p = 0.14 + (i / 12) * 0.86;
    const [x, y] = rib(p);
    const size = long * (0.4 * Math.sin(Math.PI * (0.22 + p * 0.66)) + 0.05);
    const lean = (bend / long) * p * 105;
    return [-1, 1].map((side) => put(x, y, `<path d="M0 0Q${r(size * 0.13)} ${r(-size * 0.4)} 0 ${r(-size)}Q${r(-size * 0.13)} ${r(-size * 0.4)} 0 0Z"/>`, { turn: lean + side * (66 - p * 40) })).join('');
  });
  return `<g fill="${colour}">${blades}</g><path d="M0 0Q0 ${r(-long / 2)} ${r(bend)} ${-r(long)}" fill="none" stroke="${lighter(colour, 0.3)}" stroke-width="1.1" stroke-linecap="round"/>`;
}

export function palm({ long = 50, n = 9, salt = 0 } = {}) {
  const layer = (count, size, from, k) => ring(count, (i, angle) => frond(size * between(i, 0.9, 1.08, salt + k), between(i, -12, 12, salt + k + 1), green(angle, i + k)), from);
  return `<circle r="9" fill="#6f4a1f"/><circle r="7.6" fill="#3f2814"/>${layer(n, long, 8, 40)}${layer(n - 2, long * 0.76, 30, 50)}${layer(5, long * 0.46, 12, 60)}<circle r="2.6" fill="${SUNNY}"/>`;
}

/** A broad leaf in two halves, one in the light, with a pale rib. The wind has torn its edges here and there. */
function broad(long, wide, colour, i) {
  const edge = (p) => wide * 0.5 * Math.sin(Math.PI * p ** 0.8) ** 0.62;
  const half = (side) => {
    const torn = [0, 1].map((k) => between(i * 5 + k + (side + 1) * 3, 0.3 + k * 0.26, 0.5 + k * 0.26, 71));
    const points = times(17, (n) => { const p = (n + 1) / 17; const cut = torn.find((at) => Math.abs(at - p) < 0.03); return `L${r(side * edge(Math.min(p, 0.999)))} ${r(-long * p)}${cut ? `L${r(side * edge(p) * 0.34)} ${r(-long * (p - 0.03))}L${r(side * edge(p + 0.02))} ${r(-long * (p + 0.026))}` : ''}`; });
    return `M0 0${points}Z`;
  };
  const vein = (k) => { const p = 0.2 + k * 0.13; const x = edge(p) * 0.86; const y = r(-long * (p - 0.05)); return `M0 ${y}Q${r(x * 0.6)} ${r(y - 1.6)} ${r(x)} ${r(y - 4)}M0 ${y}Q${r(-x * 0.6)} ${r(y - 1.6)} ${r(-x)} ${r(y - 4)}`; };
  return `<path d="${half(1)}" fill="${darker(colour, 0.12)}"/><path d="${half(-1)}" fill="${lighter(colour, 0.14)}"/><path d="${times(6, vein)}" fill="none" stroke="${darker(colour, 0.2)}" stroke-width=".5" opacity=".6"/><path d="M0 0V${r(-long * 0.97)}" stroke="${lighter(colour, 0.6)}" stroke-width="1.5" stroke-linecap="round"/>`;
}
export function banana({ long = 54, n = 7, salt = 0 } = {}) {
  const layer = (count, size, from, k) => ring(count, (i, angle) => broad(size * between(i, 0.88, 1.06, salt + k), size * 0.52, green(angle, i + k), i + k), from);
  return `${layer(n, long, 20, 80)}${layer(4, long * 0.62, 44, 90)}<circle r="4" fill="${SUNNY}"/><circle r="1.8" fill="${LEAF}"/>`;
}

/** A round crown of leaves in three heights, each a little further towards the sun. */
export function tree({ radius = 24, fruit = '', salt = 0 } = {}) {
  const k = radius / 24;
  const clumps = (n, far, size, colour, seed) => times(n, (i) => {
    const angle = (i / n) * Math.PI * 2 + between(i, -0.3, 0.3, salt + seed);
    const at = far * between(i, 0.7, 1.05, salt + seed + 1);
    return `<path d="${lobes(7, size * between(i, 0.85, 1.15, salt + seed + 2), size * 0.16, i * 23)}" fill="${colour}" transform="translate(${r(Math.sin(angle) * at)} ${r(-Math.cos(angle) * at)})"/>`;
  });
  const fruits = fruit ? times(9, (i) => `<circle cx="${r(between(i, -15, 13, salt + 21))}" cy="${r(between(i, -15, 13, salt + 22))}" r="1.9" fill="${fruit}"/><circle cx="${r(between(i, -15, 13, salt + 21) - 0.5)}" cy="${r(between(i, -15, 13, salt + 22) - 0.6)}" r=".7" fill="#fff3cf"/>`) : '';
  return `<g transform="scale(${r(k)})"><path d="${lobes(14, 23, 2.6)}" fill="${DEEP}"/>${clumps(11, 17, 7.4, mix(DEEP, LEAF, 0.55), 1)}<g transform="translate(-2 -2.4)">${clumps(9, 12.4, 7, LEAF, 5)}</g><g transform="translate(-4 -4.6)">${clumps(7, 8.6, 5.4, mix(LEAF, SUNNY, 0.45), 9)}</g><g transform="translate(-6 -6.6)">${clumps(5, 5, 3.6, mix(LEAF, SUNNY, 0.85), 13)}</g>${fruits}</g>`;
}

/** Clay pots with marigolds and roses in them, standing together. */
export function pots(c) {
  const one = (x, y, size, colour, i) => put(x, y, `<circle cx="3" cy="4" r="${size}" fill="#3b2412" opacity=".3"/><circle r="${size}" fill="${darker(CLAY, 0.25)}"/><circle cx="-.5" cy="-.6" r="${r(size * 0.92)}" fill="${lighter(CLAY, 0.16)}"/><circle r="${r(size * 0.76)}" fill="#4a2a1a"/>${ring(9, (n, a) => `<path d="${leaf(size * 1.16, size * 0.44)}" fill="${green(a, n + i)}"/>`, i * 17)}${times(6, (n) => { const a = (n / 5) * Math.PI * 2 + i; const far = n === 5 ? 0 : size * 0.56; return put(Math.cos(a) * far, Math.sin(a) * far, marigold(colour, size * 0.36)); })}`);
  const { flowers } = c;
  return one(-16, -12, 12, flowers[1], 1) + one(11, -15, 10.5, flowers[0], 2) + one(-9, 13, 11, flowers[0], 3) + one(17, 9, 12.5, flowers[1], 4) + one(chance(1) * 2, -1, 8, flowers[2], 5);
}
