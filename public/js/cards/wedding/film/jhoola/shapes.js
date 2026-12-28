/**
 * How the jhoola style draws: small functions that give SVG markup for art.js drawing(). Points are written as
 * 'x,y x,y …'. The line through them is smooth; a point with ! behind it is a corner.
 *
 *   mix(a, b, p)                  a colour between two others
 *   smooth(points, closed)        the line through the points, as path data
 *   sample(points, n)             n + 1 places on that line, evenly spaced: [{ x, y, turn }]
 *   paint(colour, points, more)   a closed shape. more: other attributes
 *   pen(colour, width, points)    a line of one width
 *   brush(colour, widths, points) a line that swells and tapers like one made with a brush: [start, middle, end]
 *   cloth({ … })                  a piece of cloth in folds, with its pattern and its borders
 *   motif(id, place, size)        a motif of embroidery (motifs()) lying on the cloth: place is what its pattern gets
 */
import { chance, clamp, lerp } from '../moves.js';

export const short = (n) => Math.round(n * 100) / 100;
const far = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

export function mix(a, b, p) {
  const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(lerp(part(a, i), part(b, i), p)).toString(16).padStart(2, '0')).join('')}`;
}

/** 'x,y x,y! …' as [{ x, y, corner }]. A list goes through as it is. */
export const points = (src) => (Array.isArray(src) ? src : src.trim().split(/\s+/).map((one) => {
  const [x, y] = one.replace('!', '').split(',').map(Number);
  return { x, y, corner: one.endsWith('!') };
}));

/** The curves between the points: [from, handle, handle, to]. */
function curves(src, closed) {
  const list = points(src);
  const n = list.length;
  const at = (i) => list[(i + n) % n];
  const sharp = (i) => at(i).corner || (!closed && (i <= 0 || i >= n - 1));
  const lean = (i) => { // the direction of the line in a point: the nearer neighbour counts more
    const [a, p, b] = [at(i - 1), at(i), at(i + 1)];
    const [before, after] = [far(a, p) || 1, far(p, b) || 1];
    const x = ((p.x - a.x) / before) * after + ((b.x - p.x) / after) * before;
    const y = ((p.y - a.y) / before) * after + ((b.y - p.y) / after) * before;
    const size = Math.hypot(x, y) || 1;
    return { x: x / size, y: y / size };
  };
  return Array.from({ length: closed ? n : n - 1 }, (_, i) => {
    const [p, q] = [at(i), at(i + 1)];
    const reach = far(p, q) * 0.36;
    let c = null;
    let d = null;
    if (!sharp(i)) { const v = lean(i); c = { x: p.x + v.x * reach, y: p.y + v.y * reach }; }
    if (!sharp(i + 1)) { const v = lean(i + 1); d = { x: q.x - v.x * reach, y: q.y - v.y * reach }; }
    const half = (from, to) => ({ x: lerp(from.x, to.x, 0.4), y: lerp(from.y, to.y, 0.4) });
    return [p, c || half(p, d || q), d || half(q, c || p), q];
  });
}

export function smooth(src, closed = false) {
  const rows = curves(src, closed);
  const xy = ({ x, y }) => `${short(x)} ${short(y)}`;
  return `M${xy(rows[0][0])}${rows.map(([, c, d, q]) => `C${xy(c)} ${xy(d)} ${xy(q)}`).join('')}${closed ? 'z' : ''}`;
}

export function sample(src, n) {
  const line = curves(src, false).flatMap(([p, c, d, q], k) => Array.from({ length: k ? 12 : 13 }, (_, i) => {
    const t = (k ? i + 1 : i) / 12;
    const u = 1 - t;
    const at = (key) => u * u * u * p[key] + 3 * u * u * t * c[key] + 3 * u * t * t * d[key] + t * t * t * q[key];
    return { x: at('x'), y: at('y') };
  }));
  const run = [0];
  for (let i = 1; i < line.length; i += 1) run.push(run[i - 1] + far(line[i - 1], line[i]));
  let k = 1;
  return Array.from({ length: n + 1 }, (_, i) => {
    const goal = (run[run.length - 1] * i) / n;
    while (k < line.length - 1 && run[k] < goal) k += 1;
    const p = clamp((goal - run[k - 1]) / (run[k] - run[k - 1] || 1), 0, 1);
    const [a, b] = [line[k - 1], line[k]];
    return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), turn: Math.atan2(b.y - a.y, b.x - a.x) };
  });
}

export const paint = (colour, src, more = '') => `<path d="${smooth(src, true)}" fill="${colour}"${more && ` ${more}`}/>`;
export const pen = (colour, width, src, more = '') => `<path d="${smooth(src)}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more && ` ${more}`}/>`;

export function brush(colour, [start, middle, end], src, more = '') {
  const n = 10;
  const line = sample(src, n);
  const side = (sign) => line.map((p, i) => {
    const s = i / n;
    const wide = s < 0.5 ? lerp(start, middle, Math.sin(s * Math.PI)) : lerp(end, middle, Math.sin(s * Math.PI));
    return { x: p.x - Math.sin(p.turn) * sign * (wide / 2), y: p.y + Math.cos(p.turn) * sign * (wide / 2), corner: i === 0 || i === n };
  });
  return `<path d="${smooth([...side(1), ...side(-1).reverse()], true)}" fill="${colour}"${more && ` ${more}`}/>`;
}

/**
 * Cloth in folds that run from its upper to its lower edge.
 *   left, right     its two sides, both from the top to the hem: points
 *   folds           how many there are
 *   tones           { deep, shade, base, light }: the creases, the side of a fold away from the light, the cloth, the lit side
 *   seed            which irregularity: no two folds are the same width
 *   drop            how far the hem bulges out between two creases
 *   depth           0..1: how strong the folds are
 *   pattern(at)     more markup, under the shading. at(u, s) is a place on the cloth: u 0..1 across, s 0..1 down,
 *                   with { x, y, across, down }: how the cloth lies there (unit vectors, foreshortened in the folds)
 *   bands           [{ from, to, colour }]: borders along the hem, in s
 *   over(at)        like pattern, but on top of the borders
 */
export function cloth({ left, right, folds, tones, seed = 0, drop = 5, depth = 1, pattern, bands = [], over }) {
  const STEPS = 12;
  const [a, b] = [sample(left, 40), sample(right, 40)];
  const widths = Array.from({ length: folds }, (_, i) => 0.7 + 0.6 * chance(i, seed));
  const all = widths.reduce((x, y) => x + y, 0);
  const edges = [0];
  widths.forEach((w) => edges.push(edges[edges.length - 1] + w / all));
  edges[folds] = 1;
  const foldOf = (u) => clamp(edges.findIndex((e, i) => i < folds && u <= edges[i + 1]), 0, folds - 1);
  const flat = (side, s) => {
    const k = clamp(s, 0, 1) * 40;
    const i = Math.min(39, Math.floor(k));
    return { x: lerp(side[i].x, side[i + 1].x, k - i), y: lerp(side[i].y, side[i + 1].y, k - i) };
  };
  const place = (u, s) => {
    const [p, q] = [flat(a, s), flat(b, s)];
    const i = foldOf(u);
    const v = (u - edges[i]) / (edges[i + 1] - edges[i]);
    // The folds wander a little on their way down, and the hem bulges out between them.
    const wander = Math.sin(s * 3 + i * 1.7 + seed) * 0.012 * Math.sin(Math.PI * u) * s;
    const bulge = Math.sin(Math.PI * clamp(v, 0, 1)) * drop * s * s * (0.7 + 0.6 * chance(i, seed + 5));
    const down = { x: (flat(a, 1).x - flat(a, 0.9).x + flat(b, 1).x - flat(b, 0.9).x) / 2, y: (flat(a, 1).y - flat(a, 0.9).y + flat(b, 1).y - flat(b, 0.9).y) / 2 };
    const size = Math.hypot(down.x, down.y) || 1;
    return { x: lerp(p.x, q.x, u + wander) + (down.x / size) * bulge, y: lerp(p.y, q.y, u + wander) + (down.y / size) * bulge };
  };
  const at = (u, s) => {
    const [e, w, up, low] = [place(u + 0.004, s), place(u - 0.004, s), place(u, s - 0.01), place(u, s + 0.01)];
    const i = foldOf(u);
    const v = (u - edges[i]) / (edges[i + 1] - edges[i]);
    const slim = 0.35 + 0.65 * Math.sin(Math.PI * clamp(v, 0.02, 0.98)); // seen from the side near a crease
    const [ax, ay, dx, dy] = [e.x - w.x, e.y - w.y, low.x - up.x, low.y - up.y];
    const [al, dl] = [Math.hypot(ax, ay) || 1, Math.hypot(dx, dy) || 1];
    return { ...place(u, s), across: { x: (ax / al) * slim, y: (ay / al) * slim }, down: { x: dx / dl, y: dy / dl } };
  };
  // Always the same places on the way down: strips and edges then lie exactly on each other.
  const row = (u, from) => [from, ...Array.from({ length: STEPS }, (_, i) => (i + 1) / STEPS).filter((s) => s > from + 0.03)].map((s) => place(typeof u === 'function' ? u(s) : u, s));
  const hem = (from, to, s) => Array.from({ length: 5 }, (_, i) => place(lerp(from, to, i / 4), s));
  const ends = (list) => list.map((p, i) => ({ ...p, corner: i === 0 || i === list.length - 1 }));
  const closed = (...lists) => smooth(lists.flatMap(ends), true);

  const body = closed(row(0.0001, 0), ...edges.slice(0, -1).map((e, i) => hem(e + 0.0002, edges[i + 1] - 0.0002, 1)), row(0.9999, 0).reverse());
  const strips = bands.map(({ from, to, colour }) => edges.slice(0, -1).map((e, i) => {
    const [l, r] = [e + 0.0002, edges[i + 1] - 0.0002];
    return `<path d="${closed(hem(l, r, from), hem(l, r, to).reverse())}" fill="${colour}"/>`;
  }).join('')).join('');
  const shades = edges.slice(0, -1).map((e, i) => {
    const w = edges[i + 1] - e;
    const start = 0.02 + 0.2 * chance(i, seed + 1);
    const grow = (s) => clamp((s - start) / (0.75 - start), 0, 1) ** 0.7;
    const strip = (from, to, tip) => closed(row((s) => e + w * lerp(tip, from, grow(s)), start), hem(e + w * from, e + w * to, 1), row((s) => e + w * lerp(tip, to, grow(s)), start).reverse());
    const lit = 0.2 + 0.18 * chance(i, seed + 2);
    return [
      `<path d="${strip(0.62 - 0.12 * chance(i, seed + 3), 0.9998, 0.92)}" fill="${tones.shade}" opacity="${short(0.6 * depth)}"/>`,
      `<path d="${strip(0.84, 0.9998, 0.97)}" fill="${tones.deep}" opacity="${short(0.6 * depth)}"/>`,
      `<path d="${strip(0.08, 0.08 + lit, 0.1)}" fill="${tones.light}" opacity="${short(0.3 * depth)}"/>`,
    ].join('');
  }).join('');
  return `<path d="${body}" fill="${tones.base}"/>${pattern ? pattern(at) : ''}${strips}${over ? over(at) : ''}${shades}`;
}

/** Embroidery, one unit high, standing on its lower end: to be put into the drawing's <defs>. */
export const motifs = (colour) => `
  <g id="bud" fill="${colour}"><path d="M0-.5C.2-.3.2-.06 0 .08C-.2-.06-.2-.3 0-.5z"/><path d="M.05.1C.12-.12.34-.24.48-.2C.46.02.28.16.05.1z"/><path d="M-.05.1C-.12-.12-.34-.24-.48-.2C-.46.02-.28.16-.05.1z"/><path d="M-.035.08h.07L.02.5h-.04z"/></g>
  <g id="paisley" fill="none" stroke="${colour}" stroke-width=".075" stroke-linecap="round"><path d="M.02.46C-.3.46-.4.12-.24-.1C-.1-.3.14-.24.2-.48C.36-.2.38.46.02.46z"/><path d="M.02.3C-.14.3-.18.12-.1.02C0-.1.12-.06.16-.16C.22.02.2.3.02.3z" fill="${colour}" stroke="none"/></g>
  <g id="lotus" fill="${colour}"><path d="M0-.5C.16-.28.18.02 0 .3C-.18.02-.16-.28 0-.5z"/><path d="M.08.3C.12.02.26-.2.44-.28C.48 0 .34.24.08.3z"/><path d="M-.08.3C-.12.02-.26-.2-.44-.28C-.48 0-.34.24-.08.3z"/><path d="M-.44.4C-.2.32.2.32.44.4C.2.5-.2.5-.44.4z"/></g>`;

export const motif = (id, { x, y, across, down }, size) => `<use href="#${id}" transform="matrix(${[across.x * size, across.y * size, down.x * size, down.y * size, x, y].map((n) => Math.round(n * 1000) / 1000).join(' ')})"/>`;
