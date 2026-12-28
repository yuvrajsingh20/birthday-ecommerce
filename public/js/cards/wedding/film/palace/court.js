/**
 * The end of the avenue from straight above: a walled court with a garden in four parts, water between them, a
 * fountain in the middle, and the palace's roofs at the far end. The car stops at its gate.
 *
 *   courtDrawings(colour)     court (482 x 700; its lower edge joins the avenue)
 *   drawFountain(ctx, t)      the water in the middle, around (0, 0)
 *   FOUNTAIN                  where that is: x as in the picture, and how far above the court's lower edge
 */
import { drawing } from '../art.js';
import { between, chance } from '../moves.js';
import { blooms, darker, grain, lighter, lobes, mix, petal, put, r, ring, shadow, soft, times, use } from './svg.js';
import { tree } from './plants.js';
import { lamp } from './things.js';

const [WIDE, HIGH, LEFT] = [482, 700, 46];
const STONE = '#ecd2a4';
const WALL = '#e2b67e';
const DOME = '#fbf0da';
const HEDGE = '#567538';
const LAWN = '#a0a75f';
const BLACK = '#3b2412';
const GARDEN = { x: 195, y: 298, w: 292, h: 352, path: 15 };
export const FOUNTAIN = { x: GARDEN.x, up: GARDEN.y };

const stops = (list) => list.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('');

/** A ribbed dome on its drum. The sun is on its upper left. */
function dome(c, radius, ribs = 16) {
  const k = radius / 30;
  return `${shadow(9 * k, 12 * k, radius * 1.12, 6, 0.36)}<g transform="scale(${r(k)})"><path d="${lobes(8, 35, 1.6, 22.5)}" fill="${WALL}" stroke="${darker(WALL, 0.36)}" stroke-width="1"/><circle r="31.4" fill="${darker(DOME, 0.28)}"/><circle r="30" fill="url(#dome)"/>${ring(ribs, () => `<path d="M0 -4Q2.6 -17 0 -29.6" fill="none" stroke="${darker(DOME, 0.42)}" stroke-width=".8" opacity=".6"/>`)}${ring(ribs, () => `<path d="${petal(8, 4)}" transform="translate(0 -22)" fill="${c.main}" opacity=".5"/>`, 180 / ribs)}<path d="${lobes(8, 9, 2)}" fill="${c.gold}"/><path d="${lobes(8, 7, 1.6)}" fill="${c.goldPale}"/><circle r="3" fill="${c.goldDeep}"/><circle cx="-.7" cy="-.8" r="1.7" fill="#fff6dc"/></g>`;
}

/** The top of a wall, w x h, with its teeth on the outer side (up, down, left, right). */
function wall(w, h, teeth) {
  const along = teeth === 'up' || teeth === 'down';
  const n = Math.floor((along ? w : h) / 9);
  const tooth = (i) => (along ? `<rect x="${i * 9 + 1.6}" y="${teeth === 'up' ? -1.4 : h - 5}" width="6" height="6.4" rx="1"/>` : `<rect y="${i * 9 + 1.6}" x="${teeth === 'left' ? -1.4 : w - 5}" height="6" width="6.4" rx="1"/>`);
  return `<rect x="8" y="12" width="${w}" height="${h}" fill="${BLACK}" opacity=".34" filter="url(#near)"/><rect width="${w}" height="${h}" fill="${WALL}"/><rect width="${w}" height="${h}" fill="none" stroke="${darker(WALL, 0.4)}" stroke-width=".8"/><rect ${along ? `y="${h / 2 - 2.6}" width="${w}" height="5.2"` : `x="${w / 2 - 2.6}" height="${h}" width="5.2"`} fill="${lighter(WALL, 0.34)}"/><g fill="${lighter(WALL, 0.55)}" stroke="${darker(WALL, 0.34)}" stroke-width=".6">${times(n, tooth)}</g>`;
}

/** One of the four beds: a hedge around it, a carpet of flowers in it, a tree in the middle. */
function bed(c, w, h, i) {
  const flower = (x, y, id, k = 0.72) => use(id, x, y, { k, turn: chance(Math.round(x * 7 + y), i) * 90 });
  const [cx, cy] = [w / 2, h / 2];
  const rows = [];
  const step = (length) => (length - 25) / Math.round((length - 25) / 8.4);
  for (let y = 12.5; y < h - 12; y += step(h)) {
    for (let x = 12.5; x < w - 12; x += step(w)) {
      const far = Math.abs(x - cx) / (cx - 6) + Math.abs(y - cy) / (cy - 6);
      const round = Math.hypot(x - cx, y - cy);
      if (round < 21) continue;
      const id = far < 0.5 ? 'j' : far < 0.78 ? 'm0' : far < 1.02 ? 'r0' : far < 1.3 ? 'm0' : 'm2';
      rows.push(flower(x + between(rows.length, -0.6, 0.6, i), y + between(rows.length, -0.6, 0.6, i + 3), id, id === 'j' ? 1.05 : 0.68));
    }
  }
  const hedge = `M0 0H${w}V${h}H0Z`;
  return `<rect x="-3" y="-3" width="${w + 6}" height="${h + 6}" rx="2" fill="${darker(STONE, 0.3)}"/><rect x="-2" y="-2" width="${w + 4}" height="${h + 4}" rx="1.4" fill="${lighter(STONE, 0.4)}"/><rect width="${w}" height="${h}" fill="${darker(HEDGE, 0.42)}"/><rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="#6f8a45"/>${rows.join('')}
    <path d="${hedge}" fill="none" stroke="${darker(HEDGE, 0.3)}" stroke-width="7" stroke-linejoin="round" transform="translate(4 4) scale(${r((w - 8) / w)} ${r((h - 8) / h)})"/><path d="${hedge}" fill="none" stroke="${lighter(HEDGE, 0.14)}" stroke-width="4.4" stroke-dasharray="3.4 1.2" transform="translate(3.6 3.4) scale(${r((w - 8) / w)} ${r((h - 8) / h)})"/>
    ${put(cx, cy, `${shadow(7, 9, 20, 2.6, 0.4)}${tree({ radius: 20, fruit: i % 2 ? '#e9912e' : '', salt: i * 5 })}`)}`;
}

function garden(c) {
  const { w, h, path } = GARDEN;
  const [bw, bh] = [w / 2 - path - 11, h / 2 - path - 11];
  const channel = (length, along) => `<g${along ? '' : ' transform="rotate(90)"'}><rect x="-9" y="${-length / 2}" width="18" height="${length}" fill="${lighter(STONE, 0.5)}" stroke="${darker(STONE, 0.3)}" stroke-width=".7"/><rect x="-6" y="${-length / 2 + 3}" width="12" height="${length - 6}" fill="url(#water)"/><rect x="-6" y="${-length / 2 + 3}" width="2" height="${length - 6}" fill="#24595c" opacity=".5"/>${times(Math.floor(length / 26), (i) => { const y = -length / 2 + 16 + i * 26; return `<circle cy="${r(y)}" r="2.6" fill="#fff" opacity=".5"/><circle cy="${r(y)}" r="1.2" fill="#fff"/>`; })}</g>`;
  const pad = (x, y, i) => put(x, y, `<path d="M0 0L2.6 -2.4A3.6 3.6 0 1 1 3.6 -.2Z" fill="${i % 2 ? '#6f9a55' : '#5b8549'}"/>${i % 3 ? '' : `<path d="${lobes(6, 2.4, 0.8)}" fill="${c.flowers[2]}"/>`}`, { turn: i * 53 });
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  return `<rect x="${-w / 2 - 6}" y="${-h / 2 - 6}" width="${w + 12}" height="${h + 12}" fill="${darker(STONE, 0.24)}"/><rect x="${-w / 2 - 5}" y="${-h / 2 - 5}" width="${w + 10}" height="${h + 10}" fill="${lighter(STONE, 0.36)}"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="none" stroke="${c.main}" stroke-width="1.2" stroke-dasharray="5 2.6" opacity=".8"/>
    ${channel(h, true)}${channel(w, false)}${times(10, (i) => pad(between(i, -3, 3, 5), (i % 2 ? 1 : -1) * between(i, 50, 160, 6), i))}
    ${corners.map(([sx, sy], i) => put(sx < 0 ? -w / 2 + 6 : path + 5, sy < 0 ? -h / 2 + 6 : path + 5, bed(c, bw, bh, i))).join('')}
    ${shadow(3, 4, 42, 2.6, 0.25)}<path d="${lobes(8, 43, 5, 22.5)}" fill="${darker(STONE, 0.26)}"/><path d="${lobes(8, 41.6, 5, 22.5)}" fill="${lighter(STONE, 0.5)}"/><path d="${lobes(8, 33, 4, 22.5)}" fill="url(#pool)"/><path d="${lobes(8, 33, 4, 22.5)}" fill="none" stroke="#24595c" stroke-width="1.6" opacity=".5"/>${ring(8, () => `<g transform="translate(0 -37.4) scale(.78)">${lamp(c)}</g>`)}`;
}

function gatehouse(c) {
  const [w, h] = [132, 54];
  return `<rect x="${-w / 2 + 9}" y="14" width="${w}" height="${h}" fill="${BLACK}" opacity=".42" filter="url(#soft)"/><rect x="${-w / 2}" width="${w}" height="${h}" fill="${WALL}" stroke="${darker(WALL, 0.4)}" stroke-width="1"/><rect x="${-w / 2 + 5}" y="5" width="${w - 10}" height="${h - 10}" fill="${lighter(STONE, 0.2)}" stroke="${darker(WALL, 0.3)}" stroke-width=".7"/>
    <g fill="${lighter(WALL, 0.55)}" stroke="${darker(WALL, 0.34)}" stroke-width=".6">${times(14, (i) => `<rect x="${r(-w / 2 + 2.4 + i * 9.4)}" y="${h - 5}" width="6" height="6.4" rx="1"/><rect x="${r(-w / 2 + 2.4 + i * 9.4)}" y="-1.4" width="6" height="6.4" rx="1"/>`)}</g>
    ${put(-46, h / 2, dome(c, 14, 12))}${put(46, h / 2, dome(c, 14, 12))}
    <path d="M-27 10Q0 4 27 10V${h - 10}Q0 ${h - 4} -27 ${h - 10}Z" transform="translate(5 8)" fill="${BLACK}" opacity=".32" filter="url(#near)"/><path d="M-27 10Q0 4 27 10V${h - 10}Q0 ${h - 4} -27 ${h - 10}Z" fill="${darker(DOME, 0.16)}"/><path d="M-27 10Q0 4 27 10L27 ${h / 2}H-27Z" fill="${DOME}"/>${times(8, (i) => `<path d="M${-24 + i * 6.9} ${r(9 - Math.sin(((i + 0.5) / 8) * Math.PI) * 2.4)}V${r(h - 9 + Math.sin(((i + 0.5) / 8) * Math.PI) * 2.4)}" stroke="${darker(DOME, 0.4)}" stroke-width=".6" opacity=".6"/>`)}<path d="M-28 ${h / 2}H28" stroke="${c.gold}" stroke-width="2.4" stroke-linecap="round"/>${[-20, 0, 20].map((x) => `<circle cx="${x}" cy="${h / 2}" r="3" fill="${c.goldPale}" stroke="${c.goldDeep}" stroke-width=".7"/>`).join('')}`;
}

function palace(c) {
  const step = (w, y) => `<rect x="${-w / 2 + 3}" y="${y + 3}" width="${w}" height="6" fill="${BLACK}" opacity=".22"/><rect x="${-w / 2}" y="${y}" width="${w}" height="6" fill="${lighter(STONE, 0.5)}" stroke="${darker(STONE, 0.28)}" stroke-width=".6"/>`;
  return `<rect x="-173" y="-170" width="346" height="172" transform="translate(8 14)" fill="${BLACK}" opacity=".4" filter="url(#soft)"/>${step(150, 14)}${step(132, 8)}${step(114, 2)}
    <rect x="-177" y="-172" width="354" height="176" fill="${lighter(WALL, 0.12)}" stroke="${darker(WALL, 0.4)}" stroke-width="1"/><g fill="${lighter(WALL, 0.55)}" stroke="${darker(WALL, 0.34)}" stroke-width=".6">${times(39, (i) => `<rect x="${-175 + i * 9.1}" y="-2" width="6" height="6.4" rx="1"/>`)}</g>
    <rect x="-168" y="-164" width="336" height="156" fill="${STONE}" stroke="${c.main}" stroke-width="1.2" stroke-opacity=".6"/>${times(5, (j) => times(11, (i) => `<path d="M${-150 + i * 30} ${-146 + j * 30}l7 -7l7 7l-7 7z" fill="${darker(STONE, 0.16)}"/>`))}
    ${put(-142, -28, dome(c, 20, 12))}${put(142, -28, dome(c, 20, 12))}${put(-78, -40, dome(c, 15, 12))}${put(78, -40, dome(c, 15, 12))}${put(0, -76, dome(c, 48, 24))}`;
}

export function courtDrawings(c) {
  const at = (x, up, body) => put(x, HIGH - up, body);
  const outside = (x, up, radius, i) => at(x, up, `${shadow(radius * 0.4, radius * 0.5, radius, 6, 0.36)}${tree({ radius, salt: i * 7 })}`);
  const clipped = times(8, (i) => [36, 354].map((x) => at(x, 128 + i * 49, `${shadow(4, 5, 9.6, 2.6, 0.34)}${tree({ radius: 9.6, salt: i })}`)).join(''));
  const end = HIGH + 8; // past the lower edge: in a half covered row of pixels a lower layer would show
  return {
    court: drawing(WIDE, HIGH, `<defs>${blooms(c)}${soft('soft', 6)}${soft('near', 2.6)}${grain('stone', '#8a5a34', { strong: 0.5 })}${grain('turf', '#4c5a22', { strong: 0.5, seed: 9 })}
        <radialGradient id="dome" cx=".34" cy=".3" r=".8">${stops([[0, '#ffffff'], [0.35, DOME], [0.75, mix(DOME, '#c99a66', 0.5)], [1, '#a9764a']])}</radialGradient>
        <linearGradient id="water" x1="0" x2="1" y1="0" y2="0">${stops([[0, '#4f9995'], [1, '#7fbdb4']])}</linearGradient><radialGradient id="pool">${stops([[0, '#a9d8cf'], [0.6, '#5fa9a4'], [1, '#3a807f']])}</radialGradient></defs>
      <rect width="${WIDE}" height="${end}" fill="${LAWN}"/><rect width="${WIDE}" height="${end}" fill="url(#turf)" opacity=".5"/>
      <g transform="translate(${LEFT} 0)">
        <rect x="-46" y="${HIGH - 78}" width="482" height="86" fill="${STONE}"/><path d="M-46 ${HIGH - 1}H84M306 ${HIGH - 1}H436" stroke="${darker(STONE, 0.34)}" stroke-width="2"/>${times(18, (i) => `<path d="M${-46 + i * 28} ${HIGH - 78}V${end}" stroke="${darker(STONE, 0.22)}" stroke-width=".8"/>`)}<path d="M-46 ${HIGH - 26}H436M-46 ${HIGH - 52}H436" stroke="${darker(STONE, 0.22)}" stroke-width=".8"/>
        <rect x="4" y="0" width="382" height="${HIGH - 78}" fill="${STONE}"/><rect x="4" y="0" width="482" height="${end}" fill="url(#stone)" opacity=".5"/>
        ${put(GARDEN.x, HIGH - GARDEN.y, garden(c))}${clipped}
        ${at(195, 506, palace(c))}
        ${at(4, 512, wall(18, 434, 'left'))}${at(368, 512, wall(18, 434, 'right'))}${at(10, 82, wall(120, 18, 'down'))}${at(260, 82, wall(120, 18, 'down'))}
        ${put(195, HIGH - 58, `<rect x="-21" y="0" width="42" height="62" fill="${BLACK}" opacity=".2" transform="translate(2 2)"/><rect x="-21" y="0" width="42" height="62" fill="${c.main}"/><rect x="-18" y="0" width="36" height="62" fill="none" stroke="${c.goldPale}" stroke-width="1.4"/>`)}
        ${at(195, 100, gatehouse(c))}${at(13, 73, dome(c, 23))}${at(377, 73, dome(c, 23))}
        ${outside(-22, 40, 19, 1)}${outside(-26, 150, 24, 2)}${outside(-20, 262, 20, 3)}${outside(-28, 372, 25, 4)}${outside(-22, 486, 21, 5)}${outside(-26, 600, 24, 6)}${outside(416, 46, 20, 7)}${outside(412, 166, 23, 8)}${outside(418, 280, 21, 9)}${outside(412, 398, 24, 10)}${outside(417, 512, 20, 11)}${outside(412, 620, 24, 12)}
      </g>`),
  };
}

/** Rings that run outwards, and the jet that makes them. */
export function drawFountain(ctx, t) {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  for (let i = 0; i < 3; i += 1) {
    const p = (t / 2600 + i / 3) % 1;
    ctx.globalAlpha = 0.6 * (1 - p) * Math.min(1, p * 5);
    ctx.lineWidth = 1.6 - p;
    ctx.beginPath();
    ctx.arc(0, 0, 5 + p * 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 12; i += 1) {
    const p = (t / 900 + chance(i, 1)) % 1;
    const a = (i / 12) * Math.PI * 2;
    ctx.globalAlpha = 0.95 * (1 - p * 0.6);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * p * 13, Math.sin(a) * p * 13, 1.5 - p * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
