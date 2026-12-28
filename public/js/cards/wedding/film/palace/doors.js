/**
 * The two carved doors, from close by: teak with brass, and painted panels in the colour of the invitation.
 *
 *   doorDrawings(colour)     leaf: the left one, 195 x 892, its hinge is on the left. door: both, closed, as small as
 *                            they are in the palace's front. ajar: the left one once it stands open
 *   LEAF                     { w, h, behind }: a door is wider than its doorway; so much of it, in widths of a leaf,
 *                            is behind the stone on its side
 *   OPEN                     how it stands then: { turn, reach (from the eye down to the floor), w (what is seen) }
 *   drawLeaf(ctx, art, { side, x, y, w, turn, mid, dim, tall })
 *       side     -1 the left one, 1 the right one
 *       x, y     where its hinge meets the floor
 *       w        how wide it is when it is closed
 *       turn     how far it has swung inwards: 0 closed, 1 at a right angle, and a little more is possible
 *       mid      the height of the eye
 *       dim      how much shade it is in, 0..1
 *       tall     how much higher it is than LEAF says; 1: as it is
 */
import { drawing } from '../art.js';
import { PORTAL, arch, lattice, opening } from './facade.js';
import { darker, grain, leaf as blade, lighter, lobes, petal, put, r, ring, times } from './svg.js';

const TEAK = '#74401f';
const DARK = '#2b140b';
export const LEAF = Object.freeze({ w: 195, h: 892, behind: 0.09 });

const stops = (list) => list.map(([at, colour, alpha = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${alpha}"/>`).join('');

/** A panel sunk into the wood: dark where the sun can't reach it, light on the far edge. */
const sunk = (x, y, w, h, fill, inside = '') => `<path d="M${x} ${y}h${w}v${h}h${-w}z" fill="${darker(TEAK, 0.55)}"/><path d="M${x + w} ${y}v${h}h${-w}l4 -4h${w - 8}v${-h + 8}z" fill="${lighter(TEAK, 0.3)}"/><rect x="${x + 4}" y="${y + 4}" width="${w - 8}" height="${h - 8}" fill="${fill}"/><g transform="translate(${x + w / 2} ${y + h / 2})">${inside}</g>`;
const stud = (c, x, y, size = 4) => `<g transform="translate(${r(x)} ${r(y)})"><circle cx="1" cy="1.6" r="${size}" fill="${DARK}" opacity=".5"/><path d="${lobes(8, size, size * 0.16)}" fill="${c.goldDeep}"/><circle r="${r(size * 0.7)}" fill="${c.gold}"/><circle cx="${r(-size * 0.22)}" cy="${r(-size * 0.26)}" r="${r(size * 0.28)}" fill="${lighter(c.goldPale, 0.6)}"/></g>`;

/** A flowering plant, as they are painted and carved all over the old palaces. */
function plant(c, k) {
  const flower = (x, y, size, turn = 0) => put(x, y, `${ring(5, () => `<path d="${petal(9, 7)}" fill="${c.flowers[2]}"/><path d="${petal(6, 4)}" fill="${c.flowers[0]}"/>`)}<circle r="2" fill="${c.goldPale}"/>`, { k: size, turn });
  const stem = 'M0 34C-1 20 1 6 0 -20M0 22C-9 16 -14 8 -15 -4M0 22C9 16 14 8 15 -4M0 6C-5 1 -8 -6 -9 -14M0 6C5 1 8 -6 9 -14';
  const leaves = [[-4, 20, -58], [4, 20, 58], [-10, 10, -84], [10, 10, 84], [-2, 2, -40], [2, 2, 40], [0, 34, -76], [0, 34, 76], [0, 34, -108], [0, 34, 108]];
  return `<g transform="scale(${k})"><path d="${stem}" fill="none" stroke="${c.goldPale}" stroke-width="1.5" stroke-linecap="round"/>${leaves.map(([x, y, turn]) => put(x, y, `<path d="${blade(12, 5)}" fill="${c.gold}"/>`, { turn })).join('')}${flower(0, -25, 1.15)}${flower(-15, -8, 0.85, 20)}${flower(15, -8, 0.85, -20)}<path d="M-11 40Q0 34 11 40Q0 45 -11 40Z" fill="${c.gold}"/></g>`;
}

const medal = (c) => `<path d="${lobes(16, 52, 3)}" fill="${c.goldDeep}"/><path d="${lobes(16, 49.6, 3)}" fill="${c.goldPale}"/><path d="${lobes(16, 47, 3)}" fill="${c.main}"/>${ring(16, () => `<path d="${petal(43, 11)}" fill="${c.bright}"/>`, 11.25)}${ring(16, () => `<path d="${petal(37, 9)}" fill="${c.goldPale}"/><path d="${petal(32, 5)}" fill="${c.main}"/>`)}<circle r="17" fill="${c.goldDeep}"/><circle r="15.6" fill="${c.deep}"/>${ring(8, () => `<path d="${petal(14, 8)}" fill="${c.goldPale}"/><path d="${petal(9, 4)}" fill="${c.flowers[0]}"/>`)}<circle r="3.4" fill="${c.gold}"/>`;

function body(c) {
  const { w, h } = LEAF;
  const lace = { y: 214, w: 129, h: 180 };
  const corner = (x, y, turn) => put(x, y, `<path d="${blade(26, 13)}" fill="${c.gold}"/><path d="${blade(17, 6)}" fill="${c.main}"/>`, { turn });
  const ringPlate = put(168, 556, `<circle cx="2" cy="3" r="15" fill="${DARK}" opacity=".5"/><path d="${lobes(12, 15, 2)}" fill="${c.goldDeep}"/><path d="${lobes(12, 13, 2)}" fill="${c.gold}"/>${ring(8, () => `<path d="${petal(10, 5)}" fill="${c.goldPale}"/>`)}<circle r="4" fill="${c.goldDeep}"/><circle cx="1.6" cy="18" r="13" fill="none" stroke="${DARK}" stroke-width="4" opacity=".4"/><circle cy="15.6" r="13" fill="none" stroke="${c.goldDeep}" stroke-width="4.6"/><path d="M-12.6 12.6A13 13 0 0 1 -4 3.6M-12 21A13 13 0 0 0 6 27.2" fill="none" stroke="${c.goldPale}" stroke-width="2" stroke-linecap="round"/><circle r="3.2" cx="-.6" cy="-.6" fill="${c.goldPale}"/>`);
  return `<defs>${grain('wood', '#1c0b05', { f: 0.55, stretch: 0.05, strong: 0.75, seed: 6 })}${lattice('lace', darker(TEAK, 0.12), 17, 5)}${lattice('laceShine', lighter(TEAK, 0.34), 17, 1)}
      <linearGradient id="board" x1="0" x2="1" y1="0" y2="0">${stops([[0, darker(TEAK, 0.34)], [0.12, lighter(TEAK, 0.1)], [0.6, TEAK], [1, darker(TEAK, 0.2)]])}</linearGradient><linearGradient id="brass" x1="0" x2="1" y1="0" y2="0">${stops([[0, c.goldDeep], [0.3, lighter(c.goldPale, 0.35)], [0.6, c.gold], [1, c.goldDeep]])}</linearGradient>
      <linearGradient id="inside" x1="0" x2="0" y1="0" y2="1">${stops([[0, '#7a3d1a'], [0.6, '#e09a48'], [1, '#ffd98c']])}</linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#board)"/>
    <rect x="15" width="5" height="${h}" fill="url(#brass)"/><rect x="${w - 38}" width="4" height="${h}" fill="url(#brass)" opacity=".9"/>
    ${sunk(26, 20, lace.w, 174, c.main, `${put(0, 8, medal(c), { k: 0.94 })}${corner(-58, 80, 45)}${corner(58, 80, -45)}`)}
    ${sunk(26, lace.y, lace.w, lace.h, 'url(#inside)', `<g transform="translate(${-lace.w / 2 + 4} ${-lace.h / 2 + 4})"><rect width="${lace.w - 8}" height="${lace.h - 8}" fill="url(#lace)"/><rect width="${lace.w - 8}" height="${lace.h - 8}" fill="url(#laceShine)" transform="translate(-1 -1.4)"/></g><path d="M-60.5 86H-55V0${arch(110, 60, 9)}V86H60.5V-86H-60.5Z" fill="${TEAK}"/><path d="M-55 86V0${arch(110, 60, 9)}V86" fill="none" stroke="${c.gold}" stroke-width="3"/><path d="M-55 86V0${arch(110, 60, 9)}V86" fill="none" stroke="${c.goldPale}" stroke-width="1"/>${put(-45, -70, `<path d="${lobes(8, 9, 1.6)}" fill="${c.goldPale}"/><path d="${lobes(8, 6, 1.4)}" fill="${c.main}"/>`)}${put(45, -70, `<path d="${lobes(8, 9, 1.6)}" fill="${c.goldPale}"/><path d="${lobes(8, 6, 1.4)}" fill="${c.main}"/>`)}`)}
    ${sunk(26, 412, lace.w, 116, c.deep, put(0, 0, medal(c), { k: 0.92 }) + corner(-58, -52, 135) + corner(58, -52, 225) + corner(-58, 52, 45) + corner(58, 52, -45))}
    ${[546, 684].map((y) => [26, 93.5].map((x) => sunk(x, y, 61.5, 124, c.main, plant(c, 1.12))).join('')).join('')}
    <rect y="826" width="${w}" height="66" fill="url(#brass)"/><rect y="826" width="${w}" height="66" fill="${c.goldDeep}" opacity=".35"/><path d="M0 829H${w}M0 888H${w}" stroke="${lighter(c.goldPale, 0.4)}" stroke-width="1.4"/>${times(5, (i) => put(20 + i * 39, 859, `<path d="${lobes(8, 15, 2.4)}" fill="${c.goldDeep}"/>${ring(8, () => `<path d="${petal(12.6, 6)}" fill="${c.goldPale}"/>`)}<circle r="3" fill="${c.goldDeep}"/>`))}
    ${[10, 203, 403, 537, 677, 817].map((y) => times(4, (i) => stud(c, 39 + i * 34.4, y + 0.5, 4.4))).join('')}
    <rect width="${w}" height="${h}" fill="url(#wood)" opacity=".5"/>
    <rect x="${w - 25}" width="25" height="${h}" fill="${darker(TEAK, 0.18)}"/><rect x="${w - 25}" width="3" height="${h}" fill="${lighter(TEAK, 0.35)}"/><rect x="${w - 25}" width="25" height="${h}" fill="url(#wood)" opacity=".5"/>${times(23, (i) => stud(c, w - 11, 20 + i * 39, 5))}
    ${ringPlate}<rect x="${w - 1.6}" width="1.6" height="${h}" fill="${DARK}"/><rect width="9" height="${h}" fill="${DARK}" opacity=".4"/>`;
}

/* ---------------------------------------------------------------- the open leaf */
const DISTANCE = 3.6; // of the eye, in widths of a leaf
export const OPEN = Object.freeze({ turn: 1.085, reach: 464, w: 24 });

/** It stands so steeply that slices of the picture would show their edges. So it is drawn as the eye sees it. */
function ajar(c) {
  const a = (OPEN.turn * Math.PI) / 2;
  const { w, h } = LEAF;
  const seen = (u, v) => { const f = (DISTANCE * w) / (DISTANCE * w + u * Math.sin(a)); return `${r(195 + (u * Math.cos(a) - 195) * f)} ${r(OPEN.reach + ((v / h) * 2 - 1) * OPEN.reach * f)}`; };
  const shape = (points, fill, more = '') => `<path d="M${points.map(([u, v]) => seen(u, v)).join('L')}Z" fill="${fill}"${more}/>`;
  const flat = (u, v, wide, high, fill, more) => shape([[u, v], [u + wide / 2, v], [u + wide, v], [u + wide, v + high], [u + wide / 2, v + high], [u, v + high]], fill, more);
  const round = (u, v, radius, fill, wave = 0) => shape(Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2; const far = radius * (1 + wave * Math.cos(t * 16)); return [u + Math.cos(t) * far, v + Math.sin(t) * far]; }), fill);
  const wheel = (u, v, k) => round(u, v, 52 * k, c.goldPale, 0.04) + round(u, v, 47 * k, c.main, 0.04) + times(16, (i) => { const t = (i / 16) * Math.PI * 2; return round(u + Math.cos(t) * 28 * k, v + Math.sin(t) * 28 * k, 4.4 * k, c.goldPale); }) + round(u, v, 16 * k, c.goldPale) + round(u, v, 8 * k, c.main);
  const panel = (u, v, wide, high, fill) => flat(u, v, wide, high, darker(TEAK, 0.6)) + flat(u + 5, v + 5, wide - 5, high - 5, lighter(TEAK, 0.2)) + flat(u + 5, v + 5, wide - 10, high - 10, fill);
  const lace = times(9, (i) => times(6, (j) => round(40 + j * 20, 232 + i * 18, 6, i > 4 ? '#e0a552' : '#a5642c')));
  const flowers = (u, v) => shape([[u - 1.6, v + 34], [u - 1.6, v - 20], [u + 1.6, v - 20], [u + 1.6, v + 34]], c.goldPale) + round(u, v - 26, 10, c.flowers[2]) + round(u - 15, v - 8, 7, c.flowers[2]) + round(u + 15, v - 8, 7, c.flowers[2]) + round(u - 8, v + 18, 6, c.gold) + round(u + 8, v + 18, 6, c.gold);
  return drawing(OPEN.w, OPEN.reach * 2, `<defs><linearGradient id="turned" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${DARK}" stop-opacity=".62"/><stop offset=".7" stop-color="${DARK}" stop-opacity=".22"/><stop offset="1" stop-color="${DARK}" stop-opacity=".3"/></linearGradient></defs>${flat(0, 0, w, h, TEAK)}${flat(14, 0, 6, h, c.gold)}${flat(157, 0, 5, h, c.gold)}
    ${panel(26, 20, 129, 174, c.main)}${wheel(90, 115, 0.94)}${panel(26, 214, 129, 180, darker(TEAK, 0.2))}${lace}${panel(26, 412, 129, 116, c.deep)}${wheel(90, 470, 0.92)}
    ${[546, 684].map((v) => [26, 93.5].map((u) => panel(u, v, 61.5, 124, c.main) + flowers(u + 31, v + 62)).join('')).join('')}${flat(0, 826, w - 25, 66, c.gold)}${flat(0, 828, w - 25, 3, c.goldPale)}${times(4, (i) => round(24 + i * 40, 860, 13, c.goldPale))}
    ${flat(w - 25, 0, 25, h, darker(TEAK, 0.25))}${times(23, (i) => round(w - 12, 20 + i * 39, 5.4, c.goldPale))}${round(166, 566, 12, c.goldPale)}${flat(0, 0, w, h, 'url(#turned)')}<path d="M${seen(w, 0)}L${seen(w, h)}" stroke="${lighter(TEAK, 0.4)}" stroke-width=".7"/>`, { sharp: 1.2 });
}

export function doorDrawings(c) {
  const leafBody = body(c);
  const { w, high, rise } = PORTAL;
  const [wide, tall] = [w + 6, r(high + rise * 1.13)];
  const k = (w / 2) * (1 / (1 - LEAF.behind)) / LEAF.w;
  return {
    leaf: drawing(LEAF.w, LEAF.h, leafBody),
    ajar: ajar(c),
    door: drawing(wide, tall, `<clipPath id="way"><path d="${opening(w, high, rise, 11)}" transform="translate(${wide / 2} ${tall})"/></clipPath><g clip-path="url(#way)"><g transform="translate(${wide / 2} ${tall}) scale(${k.toFixed(5)}) translate(${-LEAF.w} ${-LEAF.h})"><g id="one">${leafBody}</g><use href="#one" transform="translate(${LEAF.w * 2} 0) scale(-1 1)"/></g><path d="M0 0H${wide}V20H0Z" fill="${DARK}" opacity=".3"/></g>`, { sharp: 3 }),
  };
}

/** The leaf in upright strips, each as narrow and as low as the eye sees it: the free edge swings away into the depth. */
export function drawLeaf(ctx, art, { side, x, y, w, turn, mid, dim = 0, tall = 1 }) {
  const a = (turn * Math.PI) / 2;
  const h = ((w * LEAF.h) / LEAF.w) * tall;
  const see = (u) => {
    const f = DISTANCE / (DISTANCE + u * Math.sin(a));
    return { x: 195 + (x - side * u * w * Math.cos(a) - 195) * f, f };
  };
  const [hinge, edge] = [see(0), see(1)];
  const level = (v, f) => mid + (y - h + v * h - mid) * f;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hinge.x - side * -1, level(0, 1));
  for (const [p, v] of [[edge, 0], [edge, 1], [hinge, 1]]) ctx.lineTo(p === hinge ? p.x - side * -1 : p.x, level(v, p.f));
  ctx.clip();
  const strips = turn < 0.002 ? 1 : Math.min(80, Math.ceil(24 + turn * 60)); // the further it is turned, the more they differ
  for (let i = 0; i < strips; i += 1) {
    const [p, q] = [see(i / strips), see((i + 1) / strips)];
    const wide = Math.abs(q.x - p.x);
    if (wide < 0.03) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(Math.min(p.x, q.x) - 1.5, -20, wide + 3, 960); // they overlap: in a small window a unit is less than a pixel
    ctx.clip();
    // The strip's own part of the leaf, squeezed to its width.
    ctx.translate(p.x, mid + (y - mid) * p.f);
    ctx.scale((q.x - p.x) / (w / strips), p.f * tall);
    ctx.translate((-i * w) / strips, 0);
    art.put(ctx, 'leaf', 0, 0, { w, ax: 0, ay: 1 });
    ctx.restore();
  }
  if (dim > 0) {
    const shade = ctx.createLinearGradient(hinge.x, 0, edge.x, 0);
    shade.addColorStop(0, `rgba(43,20,11,${(dim * 0.62).toFixed(3)})`);
    shade.addColorStop(1, `rgba(43,20,11,${(dim * 0.26).toFixed(3)})`);
    ctx.fillStyle = shade;
    ctx.fillRect(Math.min(hinge.x, edge.x) - 1, -20, Math.abs(edge.x - hinge.x) + 2, 960);
  }
  ctx.restore();
}
