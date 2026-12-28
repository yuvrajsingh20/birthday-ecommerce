/**
 * Flowers and leaves for the jhoola style, as SVG markup. Light comes from the upper left.
 *
 *   marigold(x, y, r, tone)            one head of a marigold. tone: its colour
 *   jasmine(line, n, r, salt)          n buds strung along a line (shapes.js points)
 *   leaf(x, y, long, turn, tone)       turn: degrees, 0 points down. tone: 0..2, one of three greens
 *   bougainvillea(spines, { … })       a climbing branch full of it
 *   garland(long, c, kind)             a string that hangs down from (0, 0)
 */
import { between, chance, lerp } from '../moves.js';
import { mix, pen, sample, short } from './shapes.js';

const GREENS = [['#7f9a5c', '#5f7c46'], ['#5f7c46', '#466236'], ['#9db57a', '#7f9a5c']];
const degrees = (turn) => (turn * 180) / Math.PI;
const spot = (x, y, turn = 0, size = 1) => `transform="translate(${short(x)} ${short(y)})${turn ? ` rotate(${Math.round(turn)})` : ''}${size === 1 ? '' : ` scale(${short(size)})`}"`;

/** A round edge of n small petals. */
function ruffle(r, n, phase = 0) {
  const at = (i) => { const a = ((i + phase) / n) * Math.PI * 2; return `${short(Math.cos(a) * r)} ${short(Math.sin(a) * r)}`; };
  const bend = short(r * Math.sin(Math.PI / n) * 1.08);
  return `M${at(0)}${Array.from({ length: n }, (_, i) => `A${bend} ${bend} 0 0 1 ${at(i + 1)}`).join('')}z`;
}

export function marigold(x, y, r, tone) {
  const [shade, light] = [mix(tone, '#8f3500', 0.38), mix(tone, '#fff2b8', 0.55)];
  return `<g ${spot(x, y, chance(Math.round(x * 7 + y * 3)) * 60, r)}><path d="${ruffle(0.92, 13)}" fill="${shade}"/><path d="${ruffle(0.72, 11, 0.5)}" fill="${tone}" transform="translate(-.05 -.06)"/><path d="${ruffle(0.42, 8)}" fill="${light}" transform="translate(-.1 -.12)"/><path d="${ruffle(0.18, 5)}" fill="${tone}" transform="translate(-.1 -.12)"/></g>`;
}

const BUD = 'M0-1C.62-.7.6.5 0 1C-.6.5-.62-.7 0-1z';

export const jasmine = (line, n, r, salt = 0) => sample(line, n).map((p, i) => `<path d="${BUD}" fill="${i % 2 ? '#fffbf2' : '#eee2ce'}" ${spot(p.x, p.y, degrees(p.turn) + (i % 2 ? 50 : 130) + between(i, -12, 12, salt), r * between(i, 0.88, 1.12, salt + 1))}/>`).join('');

export function leaf(x, y, long, turn, tone = 0) {
  const [light, dark] = GREENS[tone];
  return `<g ${spot(x, y, turn, long)}><path d="M0 0C.3.16.34.62 0 1C-.34.62-.3.16 0 0z" fill="${light}"/><path d="M0 0C.3.16.34.62 0 1C.03.62.03.3 0 0z" fill="${dark}"/></g>`;
}

/** Three papery leaves round a tiny white flower. */
function bract(x, y, r, turn, [light, base, shade], salt) {
  const petal = 'M0 0C.5-.16.66-.72 0-1.12C-.66-.72-.5-.16 0 0z';
  return `<g ${spot(x, y, turn, r)}>${[0, 1, 2].map((i) => {
    const own = i * 120 + between(i, -14, 14, salt);
    // stroke-opacity: with opacity every line would get a layer of its own, and a phone would need five times as long.
    const facing = Math.cos((((own + turn) % 360) + 45) * (Math.PI / 180)); // towards the light, or away from it
    return `<path d="${petal}" fill="${facing > 0.45 ? light : facing > -0.4 ? base : shade}" transform="rotate(${Math.round(own)})"/><path d="M0-.1V-.86" stroke="${shade}" stroke-width=".05" stroke-opacity=".7" transform="rotate(${Math.round(own)})"/>`;
  }).join('')}<circle r=".15" fill="#fff6dc"/></g>`;
}

/**
 *   spines    lines its branches follow
 *   n         how many flowers on each; spread: how far from the branch; size: of a flower
 *   tone      their colour
 */
export function bougainvillea(spines, { n, spread, size, tone, leaves = 0.5, seed = 0 }) {
  const tones = [mix(tone, '#fff4ee', 0.42), tone, mix(tone, '#4a0a2a', 0.34)];
  const wood = '#8a6a4c';
  return spines.map((spine, k) => {
    const line = sample(spine, n);
    const spots = line.map((p, i) => {
      const out = between(i, -1, 1, seed + k * 9) * spread * lerp(0.45, 1, Math.sin((i / n) * Math.PI));
      return { x: p.x - Math.sin(p.turn) * out, y: p.y + Math.cos(p.turn) * out, turn: p.turn, i };
    });
    const green = spots.filter(({ i }) => chance(i, seed + k + 1) < leaves).map((p) => leaf(p.x, p.y, size * between(p.i, 1.7, 2.6, seed + 2), degrees(p.turn) - 90 + between(p.i, -80, 80, seed + 3), Math.floor(chance(p.i, seed + 4) * 3)));
    const flowers = spots.map((p) => ({ p, deep: chance(p.i, seed + 5) }))
      .sort((a, b) => a.deep - b.deep)
      .map(({ p, deep }) => bract(p.x + between(p.i, -2, 2, seed + 6), p.y, size * between(p.i, 0.72, 1.12, seed + 7), chance(p.i, seed + 8) * 360, deep < 0.4 ? [tones[1], tones[2], mix(tones[2], '#2a0518', 0.25)] : tones, p.i));
    return pen(wood, 1.6, spine) + green.join('') + flowers.join('');
  }).join('');
}

/** kind 'marigold': heads of marigold with jasmine between them. 'jasmine': a rope of buds with a marigold here and there. */
export function garland(long, c, kind) {
  const tone = c.flowers[1];
  const end = long - 15;
  const tip = leaf(0, end + 1, 12, 34, 0) + leaf(0, end + 1, 12, -34, 1) + leaf(0, end + 2, 14, 0, 2);
  if (kind === 'marigold') {
    const heads = Math.max(2, Math.round((end - 6) / 9.2) + 1);
    return pen('#c9b48a', 0.8, `0,0 0,${end}`) + tip + Array.from({ length: heads }, (_, i) => {
      const y = 6 + i * ((end - 6) / Math.max(1, heads - 1));
      return i % 4 === 3 ? jasmine(`-5,${y} 5,${y}`, 4, 2.7, i) : marigold(0, y, 6, i % 8 > 3 ? mix(tone, '#ffdc62', 0.45) : tone);
    }).join('');
  }
  const row = (x, salt) => jasmine(`${x},3 ${x},${end - 6}`, Math.round((end - 6) / 3.1), 2.7, salt);
  return pen('#c9b48a', 0.8, `0,0 0,${end}`) + tip + row(-1.9, 1) + row(1.9, 4) + Array.from({ length: Math.floor((end - 8) / 26) }, (_, i) => marigold(0, 20 + i * 26, 4.6, tone)).join('') + marigold(0, end - 2, 6.4, tone);
}
