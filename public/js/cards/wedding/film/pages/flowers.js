/**
 * The flowers and leaves on the text pages and on the closed invitation, as pieces of SVG. Flat tones like a hand-printed
 * card, no outlines; the light comes from the upper left.
 *
 *   mix(a, b, p)                            a colour between two ('#rrggbb')
 *   leaf(x, y, length, turn, { wide })      a mango leaf that grows from (x, y). turn: degrees, 0 points to the right
 *   marigold(x, y, r, colour)               from above: rings of ruffled petals
 *   rose(x, y, r, colour)                   half open, from above
 *   jasmine(x, y, r, { turn })              five white petals
 *   bud(x, y, length, turn, colour)         a closed one on its calyx
 */
const hex = (n) => Math.round(n).toString(16).padStart(2, '0');
const parts = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16));
export function mix(a, b, p) {
  const [from, to] = [parts(a), parts(b)];
  return `#${from.map((v, i) => hex(v + (to[i] - v) * p)).join('')}`;
}
export const lighter = (colour, p) => mix(colour, '#fff6e0', p);
export const darker = (colour, p) => mix(colour, '#3a0f14', p);

const LEAF = { dark: '#3d5c3c', mid: '#56794a', light: '#9db77c' };
const n = (v) => Number(v.toFixed(2));
const at = (x, y, turn) => `transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)})"`;
/** Where the light is: 1 towards the upper left, -1 away from it. */
const lit = (degrees) => Math.cos(((degrees + 135) * Math.PI) / 180);
const ring = (count, draw) => Array.from({ length: count }, (_, i) => draw((i * 360) / count, i)).join('');

export function leaf(x, y, length, turn, { wide = length * 0.17, tones = LEAF } = {}) {
  const half = (side) => `M0 0C${n(length * 0.18)} ${n(side * wide * 1.15)} ${n(length * 0.62)} ${n(side * wide * 1.1)} ${n(length)} 0`;
  // The half that faces the light is the brighter one.
  const upper = lit(turn - 90) > lit(turn + 90);
  return `<g ${at(x, y, turn)}><path d="${half(-1)}z" fill="${upper ? tones.mid : tones.dark}"/><path d="${half(1)}z" fill="${upper ? tones.dark : tones.mid}"/>`
    + `<path d="M${n(length * 0.05)} 0H${n(length * 0.88)}" stroke="${tones.light}" stroke-width="${n(Math.max(0.35, wide * 0.13))}" stroke-linecap="round"/></g>`;
}

/** Petals side by side around the middle; each one gets its tone from where it points. */
function petals(count, r, long, wide, colour, offset = 0) {
  return ring(count, (degrees) => {
    const light = lit(degrees + offset);
    const tone = light > 0 ? lighter(colour, light * 0.3) : darker(colour, -light * 0.26);
    return `<ellipse ${at(0, 0, degrees + offset)} cx="${n(r)}" rx="${n(long)}" ry="${n(wide)}" fill="${tone}"/>`;
  });
}

export function marigold(x, y, r, colour) {
  return `<g transform="translate(${n(x)} ${n(y)})"><circle r="${n(r * 0.9)}" fill="${darker(colour, 0.34)}"/>`
    + petals(13, r * 0.74, r * 0.27, r * 0.19, colour)
    + `<circle r="${n(r * 0.62)}" fill="${darker(colour, 0.24)}"/>`
    + petals(10, r * 0.46, r * 0.23, r * 0.165, lighter(colour, 0.12), 16)
    + `<circle r="${n(r * 0.34)}" fill="${darker(colour, 0.2)}"/>`
    + petals(6, r * 0.19, r * 0.17, r * 0.13, lighter(colour, 0.24), 8)
    + '</g>';
}

export function rose(x, y, r, colour) {
  const curl = (size, turn, p) => {
    const a = r * size;
    return `<path ${at(0, 0, turn)} d="M${n(-a)} 0C${n(-a)} ${n(-a * 1.15)} ${n(a * 0.85)} ${n(-a * 1.2)} ${n(a)} ${n(-a * 0.1)}C${n(a * 0.6)} ${n(-a * 0.62)} ${n(-a * 0.35)} ${n(-a * 0.75)} ${n(-a)} 0z" fill="${p > 0 ? lighter(colour, p) : darker(colour, -p)}"/>`;
  };
  return `<g transform="translate(${n(x)} ${n(y)})">${ring(6, (d) => `<circle ${at(0, 0, d + 12)} cx="${n(r * 0.48)}" r="${n(r * 0.5)}" fill="${lit(d + 12) > 0 ? lighter(colour, lit(d + 12) * 0.2) : darker(colour, -lit(d + 12) * 0.24)}"/>`)}`
    + `<circle r="${n(r * 0.7)}" fill="${colour}"/>${curl(0.72, -20, 0.16)}${curl(0.7, 160, -0.22)}<circle r="${n(r * 0.47)}" fill="${darker(colour, 0.14)}"/>`
    + `${curl(0.5, 60, 0.2)}${curl(0.46, 235, -0.3)}<circle r="${n(r * 0.24)}" fill="${darker(colour, 0.36)}"/>${curl(0.26, -10, 0.26)}</g>`;
}

export function jasmine(x, y, r, { turn = 0, petal = '#fffaf0', shade = '#d9c7a4', heart = '#d9a441' } = {}) {
  const one = (d, fill, k) => `<path ${at(0, 0, d)} d="M0 0C${n(r * 0.3 * k)} ${n(-r * 0.46 * k)} ${n(r * 0.86 * k)} ${n(-r * 0.36 * k)} ${n(r * k)} 0C${n(r * 0.86 * k)} ${n(r * 0.36 * k)} ${n(r * 0.3 * k)} ${n(r * 0.46 * k)} 0 0z" fill="${fill}"/>`;
  return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)})">${ring(5, (d) => one(d, shade, 1.08))}${ring(5, (d) => one(d, petal, 0.94))}`
    + `${ring(5, (d) => `<path ${at(0, 0, d)} d="M${n(r * 0.16)} 0H${n(r * 0.6)}" stroke="${shade}" stroke-width="${n(r * 0.07)}" stroke-linecap="round"/>`)}<circle r="${n(r * 0.17)}" fill="${heart}"/></g>`;
}

export function bud(x, y, length, turn, colour) {
  const w = length * 0.3;
  return `<g ${at(x, y, turn)}><path d="M${n(length * 0.1)} 0C${n(length * 0.2)} ${n(-w)} ${n(length * 0.64)} ${n(-w)} ${n(length)} 0C${n(length * 0.64)} ${n(w)} ${n(length * 0.2)} ${n(w)} ${n(length * 0.1)} 0z" fill="${colour}"/>`
    + `<path d="M${n(length * 0.2)} ${n(-w * 0.2)}C${n(length * 0.34)} ${n(-w * 0.86)} ${n(length * 0.7)} ${n(-w * 0.6)} ${n(length)} 0C${n(length * 0.7)} ${n(-w * 0.2)} ${n(length * 0.4)} ${n(-w * 0.2)} ${n(length * 0.2)} ${n(-w * 0.2)}z" fill="${lighter(colour, 0.38)}"/>`
    + `<path d="M0 0C${n(length * 0.05)} ${n(-w * 0.8)} ${n(length * 0.2)} ${n(-w * 0.75)} ${n(length * 0.34)} ${n(-w * 0.62)}L${n(length * 0.2)} 0L${n(length * 0.34)} ${n(w * 0.62)}C${n(length * 0.2)} ${n(w * 0.75)} ${n(length * 0.05)} ${n(w * 0.8)} 0 0z" fill="${LEAF.mid}"/></g>`;
}
