/**
 * Building blocks for the palace's drawings: SVG markup as strings (art.js makes the pictures). The light comes
 * from the top left in all of them, shadows fall to the lower right.
 *
 *   r, mix, times, ring, put, use     numbers, colours, repeats and places
 *   lobes, petal, leaf                paths of the shapes everything is made of
 *   along, sag, arc                   points at even distances on a curve, for garlands and beads
 *   soft, grain                       <defs>: a blur for shadows, a texture to fill with
 *   shadow                            of something round, without a blur
 *   marigold                          a flower seen from above, around (0, 0)
 *   blooms(colour)                    <defs> with these flowers in the invitation's colour, for `use`
 *   rope                              a garland along a curve, made of them
 */
import { between, chance } from '../moves.js';

/** Two decimals are enough, and a drawing has thousands of numbers. */
export const r = (v) => Math.round(v * 100) / 100;
export const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');

/** p of colour b in colour a, both '#rrggbb'. */
export function mix(a, b, p) {
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * p).toString(16).padStart(2, '0')).join('')}`;
}
export const lighter = (colour, p) => mix(colour, '#fff6e4', p);
export const darker = (colour, p) => mix(colour, '#35150f', p);

/** The markup at (x, y), turned by degrees and scaled. */
export const put = (x, y, body, { turn = 0, k = 1, flip = false } = {}) => `<g transform="translate(${r(x)} ${r(y)})${turn ? ` rotate(${r(turn)})` : ''}${k !== 1 || flip ? ` scale(${flip ? -r(k) : r(k)} ${r(k)})` : ''}">${body}</g>`;
export const use = (id, x, y, how) => put(x, y, `<use href="#${id}"/>`, how);
/** n copies around (0, 0): fn(i, degrees) draws one that points up. */
export const ring = (n, fn, from = 0) => times(n, (i) => `<g transform="rotate(${r(from + (i * 360) / n)})">${fn(i, from + (i * 360) / n)}</g>`);
/** A drawing and its mirror image at the vertical through 0. */
export const both = (body) => `${body}<g transform="scale(-1 1)">${body}</g>`;

/** A circle with n round lobes. */
export function lobes(n, radius, depth, turn = 0) {
  const at = (i, far) => { const a = ((i / n) * 360 + turn) * (Math.PI / 180); return `${r(Math.sin(a) * far)} ${r(-Math.cos(a) * far)}`; };
  return `M${at(0, radius - depth)}${times(n, (i) => `Q${at(i + 0.5, radius + depth)} ${at(i + 1, radius - depth)}`)}Z`;
}
/** From (0, 0) up to (0, -long): a round petal, and a pointed leaf. */
export const petal = (long, wide) => `M0 0C${r(wide * 0.75)} ${r(-long * 0.25)} ${r(wide * 0.7)} ${r(-long * 0.95)} 0 ${r(-long)}C${r(-wide * 0.7)} ${r(-long * 0.95)} ${r(-wide * 0.75)} ${r(-long * 0.25)} 0 0Z`;
export const leaf = (long, wide) => `M0 0C${r(wide * 0.8)} ${r(-long * 0.22)} ${r(wide * 0.5)} ${r(-long * 0.7)} 0 ${r(-long)}C${r(-wide * 0.5)} ${r(-long * 0.7)} ${r(-wide * 0.8)} ${r(-long * 0.22)} 0 0Z`;

/** Points on a curve, `step` units apart: [{ x, y, turn, i, p }]. curve: 0..1 → [x, y]. turn: its direction, degrees. */
export function along(curve, step) {
  const fine = Array.from({ length: 121 }, (_, i) => curve(i / 120));
  const far = [0];
  for (let i = 1; i < fine.length; i += 1) far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const whole = far[far.length - 1];
  const n = Math.max(1, Math.round(whole / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const want = (whole * i) / n;
    const k = Math.min(fine.length - 2, Math.max(0, far.findIndex((d) => d >= want) - 1));
    const p = (want - far[k]) / (far[k + 1] - far[k] || 1);
    const [a, b] = [fine[k], fine[k + 1]];
    return { x: a[0] + (b[0] - a[0]) * p, y: a[1] + (b[1] - a[1]) * p, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) * (180 / Math.PI), i, p: i / n };
  });
}
/** What hangs between two points, and a part of an ellipse (degrees, 0 is up, clockwise). */
export const sag = (x0, y0, x1, y1, deep) => (p) => [x0 + (x1 - x0) * p, y0 + (y1 - y0) * p + 4 * deep * p * (1 - p)];
export const arc = (x, y, rx, ry, from, to) => (p) => { const a = (from + (to - from) * p) * (Math.PI / 180); return [x + Math.sin(a) * rx, y - Math.cos(a) * ry]; };

export const soft = (id, amount) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${amount}"/></filter>`;
/** How dark a blurred edge is, from the inside to the outside: at so many times the blur's amount from the edge. */
const FALL = [[-2.5, 1], [-2, 0.977], [-1.5, 0.933], [-1, 0.841], [-0.5, 0.692], [0, 0.5], [0.5, 0.309], [1, 0.159], [1.5, 0.067], [2, 0.023], [2.5, 0]];
/** What soft() makes of a circle, as a gradient: a phone takes its time for every blur, and there are dozens. */
export function shadow(x, y, radius, amount, dark) {
  const edge = Math.sqrt(radius ** 2 - amount ** 2);
  const far = edge + 2.5 * amount;
  const id = `s${Math.round(radius * 100)}-${Math.round(amount * 100)}`; // equal ones share it
  const stops = FALL.map(([k, share]) => [(edge + k * amount) / far, share]).filter(([at]) => at > 0).map(([at, share]) => `<stop offset="${at.toFixed(3)}" stop-color="#3b2412" stop-opacity="${share}"/>`).join('');
  return `<radialGradient id="${id}">${stops}</radialGradient><circle cx="${r(x)}" cy="${r(y)}" r="${r(far)}" fill="url(#${id})" opacity="${dark}"/>`;
}
/** Fine noise in one tone. f: how fine, strong: 0..1. stretch: longer one way (cloth, wood). */
function noise(id, tone, { f = 0.8, strong = 0.5, stretch = 1, seed = 4 }) {
  const [red, green, blue] = [0, 1, 2].map((i) => r(parseInt(tone.slice(1 + i * 2, 3 + i * 2), 16) / 255));
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${f} ${r(f * stretch)}" numOctaves="2" seed="${seed}" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${red}  0 0 0 0 ${green}  0 0 0 0 ${blue}  0 0 0 ${r(3.2 * strong)} ${r(-1.35 * strong)}"/></filter>`;
}
/** A texture to fill a shape with. */
export const grain = (id, tone, { size = 120, ...how } = {}) => `${noise(`${id}f`, tone, how)}<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><rect width="${size}" height="${size}" filter="url(#${id}f)"/></pattern>`;
/** The same all over a drawing (../art.js: grain). */
export const grainAll = (tone, alpha, how) => ({ w: 120, h: 120, alpha, body: `${noise('n', tone, how)}<rect width="120" height="120" filter="url(#n)"/>` });

/* ---------------------------------------------------------------- flowers, from above */
export function marigold(colour, size = 6) {
  const k = size / 6;
  return `<path d="${lobes(11, 5.6 * k, 0.75 * k)}" fill="${darker(colour, 0.3)}"/><path d="${lobes(10, 4.7 * k, 0.75 * k, 12)}" fill="${colour}" transform="translate(${r(-0.3 * k)} ${r(-0.35 * k)})"/><path d="${lobes(8, 3.1 * k, 0.65 * k, 30)}" fill="${lighter(colour, 0.28)}" transform="translate(${r(-0.55 * k)} ${r(-0.6 * k)})"/><path d="${lobes(6, 1.5 * k, 0.4 * k)}" fill="${darker(colour, 0.14)}" transform="translate(${r(-0.5 * k)} ${r(-0.5 * k)})"/>`;
}
function rose(colour, size = 6) {
  const k = size / 6;
  return `<path d="${lobes(5, 5.4 * k, 1 * k)}" fill="${darker(colour, 0.34)}"/><path d="${lobes(5, 4.4 * k, 0.9 * k, 36)}" fill="${colour}" transform="translate(${r(-0.3 * k)} ${r(-0.3 * k)})"/><path d="${lobes(4, 2.9 * k, 0.7 * k, 20)}" fill="${lighter(colour, 0.24)}" transform="translate(${r(-0.4 * k)} ${r(-0.5 * k)})"/><path d="M${r(-1.6 * k)} ${r(-0.2 * k)}a${r(1.4 * k)} ${r(1.3 * k)} 0 1 1 ${r(2 * k)} ${r(0.6 * k)}a${r(1 * k)} ${r(0.9 * k)} 0 0 1 ${r(-1.3 * k)} ${r(-0.6 * k)}" fill="none" stroke="${darker(colour, 0.34)}" stroke-width="${r(0.7 * k)}" stroke-linecap="round"/>`;
}
const jasmine = (size = 3) => `${ring(5, () => `<path d="${petal(size, size * 0.8)}"/>`)}<circle r="${r(size * 0.22)}" fill="#e3c35c"/>`;

const GREEN = '#6d8a3c';
/** m0: marigold, m1: the strong flower as a marigold, r0: the same as a rose, j: jasmine, l: a leaf that points up. */
export const blooms = ({ flowers }) => `<g id="m0">${marigold(flowers[1])}</g><g id="m1">${marigold(flowers[0])}</g><g id="m2">${marigold(flowers[2])}</g><g id="r0">${rose(flowers[0])}</g><g id="j" fill="#fffaf0">${jasmine()}</g><g id="l"><path d="${leaf(9, 3.6)}" fill="${GREEN}"/><path d="M0 -0.8V-7.6" stroke="${lighter(GREEN, 0.35)}" stroke-width=".4"/></g>`;

/** A garland along a curve: flowers close together, a leaf here and there. of: which blooms, one after the other. */
export function rope(curve, { of = ['m0'], size = 6, step = size * 1.5, leaf: every = 0, salt = 1 } = {}) {
  const points = along(curve, step);
  const green = every ? points.filter(({ i }) => i % every === 0).map(({ x, y, turn, i }) => use('l', x, y, { turn: turn + (i % (2 * every) ? 12 : 168), k: size / 6.5 })).join('') : '';
  return green + points.map(({ x, y, i }) => use(of[i % of.length], x + between(i, -0.3, 0.3, salt), y + between(i, -0.3, 0.3, salt + 1), { turn: chance(i, salt + 2) * 90, k: (size / 6) * between(i, 0.92, 1.08, salt + 3) })).join('');
}
