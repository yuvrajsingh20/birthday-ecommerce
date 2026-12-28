/**
 * The hand all of the series card's posters are painted in: flat shapes in a few inks, shaded with dots as if
 * the colour had been dabbed on with a sponge, and small flecks where the paper shows through. No outlines.
 *
 *   INK                         the inks. A poster takes three to five of them
 *   rect, disc, oval, path, line, group, clipped, many   the shapes, as SVG text
 *   stroke(x, y, w, h, fill)    one flat brush stroke: pointed at both ends
 *   dab(seed, fill, [x, y, w, h], n, weight, more)   dots in a box, n of them for every 240 units it is wide.
 *                               weight(u, v) says how likely one is there (0..1)
 *   toDown, toUp, toRight(power)    weights: thicker towards that side
 *   ball(seed, fill, x, y, r, n)            the side of something round that is away from the light (top left)
 *   rain(seed, fill, [x, y, w, h], n)       slanting rain, n like dab's
 *   sheet(draw, w)              the finished picture as an address for an <img>, 360 high: the poster (240 wide), or
 *                               more of the same on both sides, up to 1300, for a cover. draw({ x, w }) paints it:
 *                               what goes from side to side begins at x and is w wide
 */
export const INK = Object.freeze({
  black: '#15121f',
  night: '#1e2145',
  plum: '#4b2143',
  wine: '#7d1b2a',
  tomato: '#d9442e',
  rose: '#ee9c82',
  marigold: '#f3a93c',
  cream: '#f8e8ca',
  teal: '#1d6668',
  mint: '#92c4b5',
});

const short = (v) => Math.round(v * 10) / 10;
const attrs = (more) => Object.entries(more).map(([k, v]) => ` ${k}="${v}"`).join('');

/** Always the same numbers for the same seed: a poster looks the same every time it is drawn. */
export function seeded(seed) {
  let s = (seed * 7919) % 2147483647 || 1;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

export const many = (list, draw) => list.map((item, i) => draw(item, i)).join('');
export const rect = (x, y, w, h, fill, r = 0, more = {}) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"${attrs(more)}/>`;
export const disc = (x, y, r, fill, more = {}) => `<circle cx="${short(x)}" cy="${short(y)}" r="${r}" fill="${fill}"${attrs(more)}/>`;
export const oval = (x, y, rx, ry, fill, more = {}) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"${attrs(more)}/>`;
export const path = (d, fill, more = {}) => `<path d="${d}" fill="${fill}"${attrs(more)}/>`;
export const line = (d, colour, width, more = {}) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${attrs(more)}/>`;
export const group = (transform, ...inside) => `<g transform="${transform}">${inside.join('')}</g>`;
export const clipped = (id, d, ...inside) => `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inside.join('')}</g>`;
export const stroke = (x, y, w, h, fill) => path(`M${short(x - w / 2)} ${short(y)}Q${short(x)} ${short(y - h)} ${short(x + w / 2)} ${short(y)}Q${short(x)} ${short(y + h)} ${short(x - w / 2)} ${short(y)}z`, fill);

export const toDown = (power = 2) => (u, v) => v ** power;
export const toUp = (power = 2) => (u, v) => (1 - v) ** power;
export const toRight = (power = 2) => (u) => u ** power;

/** Dots of three sizes. Each size is one path: lines of no length, with round ends. */
const SIZES = [[0.8, 0, 6], [1.3, 6, 9], [1.9, 9, 10]];
const dots = (points, fill, more) => many(SIZES, ([size, from, to]) => {
  const d = points.filter((_, n) => (n * 7) % 10 >= from && (n * 7) % 10 < to).map(([x, y]) => `M${short(x)} ${short(y)}h.1`).join('');
  return d ? line(d, fill, size, more) : '';
});

/** n points of a box from 0 to 1, thrown away where the weight says so. */
function scatter(seed, n, weight) {
  const next = seeded(seed);
  const points = [];
  for (let tries = n * 30; points.length < n && tries > 0; tries -= 1) {
    const [u, v] = [next(), next()];
    if (next() < weight(u, v)) points.push([u, v]);
  }
  return points;
}

export const dab = (seed, fill, [x, y, w, h], n, weight = () => 1, more = {}) => (
  dots(scatter(seed, Math.round((n * w) / 240), weight).map(([u, v]) => [x + u * w, y + v * h]), fill, more));

export const ball = (seed, fill, x, y, r, n, more = {}) => dots(scatter(seed, n, (u, v) => {
  const [a, b] = [u * 2 - 1, v * 2 - 1];
  return a * a + b * b > 0.96 ? 0 : Math.max(0, (a * 0.72 + b * 0.69 + 0.1) / 1.1) ** 2.6;
}).map(([u, v]) => [x + (u * 2 - 1) * r, y + (v * 2 - 1) * r]), fill, more);

export function rain(seed, fill, [x, y, w, h], n, { long = 18, width = 1.3, opacity = 0.75 } = {}) {
  const next = seeded(seed);
  const d = Array.from({ length: Math.round((n * w) / 240) }, () => {
    const l = long * (0.6 + next() * 0.8);
    return `M${short(x + next() * w)} ${short(y + next() * h)}l${short(-l * 0.26)} ${short(l)}`;
  }).join('');
  return line(d, fill, width, { opacity });
}

/** w: how much of the scene. 240 is the poster, whose middle is the middle of every other width too. */
export function sheet(draw, w = 240) {
  const x = 120 - w / 2;
  const flecks = dab(77, INK.cream, [x, 0, w, 360], 90, undefined, { opacity: 0.4 }); // where the ink did not take
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="720" viewBox="${x} 0 ${w} 360">${draw({ x, w })}${flecks}</svg>`;
  // Only what a data: address can't hold is escaped, which keeps it a third smaller.
  return `data:image/svg+xml,${svg.replace(/"/g, "'").replace(/[%#<>]/g, (c) => encodeURIComponent(c))}`;
}
