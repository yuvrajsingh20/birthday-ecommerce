/**
 * Lines and blades that bend: what the plant (plant.js) is drawn with. Every function returns numbers or the `d`
 * of an SVG path.
 *
 *   spine({ x, y, length, heading, n })   a line that starts at (x, y). heading(s) is where it points at s = 0..1 of
 *                                         its length, in degrees: 0 is up, 90 to the right. Returns its points
 *   along(points, s)                      { x, y, a } at 0..1 of a spine; a is the heading there
 *   band(points, from, to)                the area between two lines beside the spine. from(s) and to(s) say how far
 *                                         beside it they run: under 0 on its left, over 0 on its right
 *   stroke(points, beside)                one such line
 *   mix(a, b, p)                          the numbers of a, on their way to those of b
 */
const RAD = Math.PI / 180;
const r = (n) => Math.round(n * 100) / 100;

export function spine({ x, y, length, heading, n = 26 }) {
  const step = length / n;
  const points = [{ x, y, a: heading(0) }];
  for (let i = 1; i <= n; i += 1) {
    const a = heading((i - 0.5) / n) * RAD;
    x += Math.sin(a) * step;
    y -= Math.cos(a) * step;
    points.push({ x, y, a: heading(i / n) });
  }
  return points;
}

export function along(points, s) {
  const at = Math.min(Math.max(s, 0), 1) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(at));
  const [from, to, p] = [points[i], points[i + 1], at - i];
  return { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p, a: from.a + (to.a - from.a) * p };
}

const beside = (points, off) => points.map(({ x, y, a }, i) => {
  const d = off(i / (points.length - 1));
  return [x + Math.cos(a * RAD) * d, y + Math.sin(a * RAD) * d];
});

/** A soft curve past the points: each one pulls the line towards itself. */
function curve(list) {
  let d = '';
  for (let i = 1; i < list.length - 1; i += 1) {
    const [x, y] = list[i];
    const last = i === list.length - 2;
    const [nx, ny] = last ? list[i + 1] : [(x + list[i + 1][0]) / 2, (y + list[i + 1][1]) / 2];
    d += `Q${r(x)} ${r(y)} ${r(nx)} ${r(ny)}`;
  }
  return d;
}

export function band(points, from, to) {
  const one = beside(points, from);
  const two = beside(points, to).reverse();
  return `M${r(one[0][0])} ${r(one[0][1])}${curve(one)}L${r(two[0][0])} ${r(two[0][1])}${curve(two)}Z`;
}

export function stroke(points, off = () => 0) {
  const line = beside(points, off);
  return `M${r(line[0][0])} ${r(line[0][1])}${curve(line)}`;
}

export const mix = (a, b, p) => a.map((n, i) => r(n + (b[i] - n) * p));
