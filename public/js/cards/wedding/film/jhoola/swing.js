/**
 * The swing with the two on it, as one pendulum. It is drawn 310 units wide, its seat is at y SEAT; the ropes go up
 * as far as anybody can see. For the poster it hangs in a wooden frame of its own instead, and is shown small.
 *
 *   drawings(colour), coupleDrawings(colour), posterDrawings(colour)
 *   putSwing(ctx, env, { y, long, turn, drag, near, breeze })
 *       y       the height of the seat
 *       long    from the seat up to the point it turns around, turn: how far (radians)
 *       drag    how far the veil and the end of the turban stay behind (radians); breeze: a little more of that
 *       near    how large it is: 1 as it is drawn here, and more when it comes towards us
 *   putStand(ctx, env, { x, y, k })   the swing in its frame, standing on y, k times as large
 */
import { drawing } from '../art.js';
import { jasmine, leaf, marigold } from './flowers.js';
import { mix, paint, pen, short } from './shapes.js';
import { turned, WOOD } from './terrace.js';
import { him, embrace, hand, turban, tail } from './him.js';
import { her, hair, flowers, veil } from './her.js';

export const SEAT = 214;
const STAND = { x: -35, y: -62, w: 380, h: 440, foot: 372 }; // its frame, around the swing
const ROPE = 640;
const at = (x, y, body) => `<g transform="translate(${-x} ${-y})">${body}</g>`;

function rope(c, near) {
  const [base, shade] = near ? ['#cfa25c', '#94692f'] : ['#ac8447', '#7a5626'];
  const twist = Array.from({ length: ROPE / 5 }, (_, i) => `M10.5 ${i * 5}L15.5 ${i * 5 + 3.5}`).join('');
  const wound = Array.from({ length: Math.floor(ROPE / 13) }, (_, i) => jasmine(`8,${i * 13 + 8} 13,${i * 13 + 4} 18,${i * 13}`, 3, near ? 3.3 : 2.8, i)).join('');
  const tufts = near ? Array.from({ length: ROPE / 64 }, (_, i) => leaf(13, i * 64 + 27, 14, 62, 0) + leaf(13, i * 64 + 27, 14, -62, 1) + marigold(13, i * 64 + 26, 6.6, i % 2 ? c.flowers[1] : c.flowers[0])).join('') : '';
  return `<rect x="10.5" width="5" height="${ROPE}" fill="${base}"/><path d="${twist}" stroke="${shade}" stroke-width="1.3"/><rect x="14" width="1.5" height="${ROPE}" fill="${shade}" opacity=".5"/><g${near ? '' : ' opacity=".8"'}>${wound}</g>${tufts}`;
}

function seat(c) {
  const wood = { light: '#b98154', base: '#8d5836', shade: '#673b22', deep: '#452410' };
  const drops = Array.from({ length: 30 }, (_, i) => `M${4 + i * 10.1} 20q5 9 10 0z`).join('');
  const petals = Array.from({ length: 30 }, (_, i) => `M${9 + i * 10.1} 17.5c-4-2-4-6 0-9c4 3 4 7 0 9z`).join('');
  const cap = (x) => `<rect x="${x}" y="4" width="17" height="18" rx="1.5" fill="${c.gold}"/><path d="M${x} 5.5h17" stroke="${c.goldPale}" stroke-width="1.6"/><path d="M${x} 20.5h17" stroke="${c.goldDeep}" stroke-width="1.6"/><circle cx="${x + 8.5}" cy="13" r="3" fill="none" stroke="${c.goldDeep}" stroke-width="1.2"/>`;
  return `<path d="${drops}" fill="${wood.shade}"/><rect x="1" y="5" width="308" height="16" fill="${wood.base}"/><rect x="1" y="2" width="308" height="4" fill="${wood.light}"/><path d="${petals}" fill="${wood.light}" opacity=".8"/><path d="M1 20.5H309" stroke="${wood.deep}" stroke-width="1.2"/>${cap(1)}${cap(292)}
    ${paint(mix(c.soft, '#fff6e6', 0.5), '20,-5! 44,-6.6 60,-4.2 104,-2.8 150,-3 210,-2.8 264,-4.2 276,-6.4 290,-5! 295,-1 292,3! 18,3! 15,-1')}${pen(c.main, 1, '17,1.5 293,1.5')}`;
}
/** What hangs down behind the seat is in its shade. */
const shaded = '<linearGradient id="below" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="234" y2="262"><stop offset="0" stop-color="#2b140b" stop-opacity=".5"/><stop offset="1" stop-color="#2b140b" stop-opacity="0"/></linearGradient><path d="M61 232H277L285 262H58.6z" fill="url(#below)"/>';

/** The wooden frame: two turned posts, a carved beam with a garland along it, and four short ropes. */
function stand(c) {
  const post = `<g id="post">${turned([[0, 5], [6, 7], [10, 4.5], [18, 8], [26, 5], [60, 6.5], [150, 8], [230, 6], [240, 9], [248, 6], [300, 8], [340, 9.5], [352, 7], [362, 11], [372, 11]], WOOD)}</g>`;
  const [l, r, beam] = [6, 374, 22];
  const scallops = Array.from({ length: 16 }, (_, i) => `M${l + 12 + i * 21.5} ${beam + 22}q10.75 17 21.5 0z`).join('');
  const buds = Array.from({ length: 24 }, (_, i) => `M${l + 22 + i * 14.6} ${beam + 19}c-6-3-6-9 0-14c6 5 6 11 0 14z`).join('');
  const finial = (x) => `<g transform="translate(${x} ${beam})"><path d="M-7 0C-12-8-4-12 0-22C4-12 12-8 7 0z" fill="${c.gold}"/><path d="M-4-1C-8-7-3-11 0-19C-1-11-2-6-1-1z" fill="${c.goldPale}"/></g>`;
  const swags = Array.from({ length: 5 * 9 }, (_, i) => { // five, of nine heads each
    const u = (i % 9) / 8;
    return marigold(l + 13 + (Math.floor(i / 9) + u) * 68.8, beam + 22 + Math.sin(u * Math.PI) * 24, 6.4, i % 9 % 3 ? c.flowers[1] : c.flowers[0]);
  }).join('');
  const rope = (x) => `<rect x="${x - 2.5}" y="${beam + 20}" width="5" height="${SEAT - STAND.y - beam - 22}" fill="#cfa25c"/>${Array.from({ length: 18 }, (_, i) => jasmine(`${x - 5},${beam + 40 + i * 13} ${x},${beam + 36 + i * 13} ${x + 5},${beam + 32 + i * 13}`, 3, 3.2, i)).join('')}`;
  return `<defs>${post}</defs><path d="M${l - 4} 432L${l + 13} 402L${l + 30} 432M${r - 30} 432L${r - 13} 402L${r + 4} 432" stroke="${WOOD.shade}" stroke-width="9" fill="none" stroke-linejoin="round"/>
    <use href="#post" x="${l + 13}" y="${beam + 14}"/><use href="#post" x="${r - 13}" y="${beam + 14}"/>${[10, 19, 291, 300].map((x) => rope(x - STAND.x)).join('')}
    <path d="${scallops}" fill="${WOOD.shade}"/><rect x="${l}" y="${beam}" width="${r - l}" height="23" rx="3" fill="${WOOD.base}"/><rect x="${l}" y="${beam + 1}" width="${r - l}" height="4" rx="2" fill="${WOOD.light}"/><rect x="${l}" y="${beam + 20}" width="${r - l}" height="3" fill="${WOOD.shade}"/><path d="${buds}" fill="${WOOD.light}" opacity=".85"/>${finial(l + 13)}${finial(r - 13)}${swags}`;
}

export function drawings(c) {
  return {
    rope: drawing(26, ROPE, rope(c, true)),
    ropeFar: drawing(26, ROPE, rope(c, false)),
    seat: drawing(310, 40, `<g transform="translate(0 6)">${seat(c)}</g>`),
    shade: drawing(300, 30, `<defs><radialGradient id="d"><stop offset="0" stop-color="#6b4a36" stop-opacity=".5"/><stop offset=".6" stop-color="#6b4a36" stop-opacity=".26"/><stop offset="1" stop-color="#6b4a36" stop-opacity="0"/></radialGradient></defs><ellipse cx="150" cy="15" rx="150" ry="15" fill="url(#d)"/>`, { sharp: 0.5 }),
  };
}
export function coupleDrawings(c) {
  return {
    couple: drawing(310, 360, him(c) + her(c) + embrace(c) + shaded),
    braid: drawing(64, 196, at(146, 60, hair(c) + flowers(c))),
    veil: drawing(160, 280, at(154, 56, veil(c))),
    hand: drawing(40, 30, at(206, 162, hand())),
    tail: drawing(48, 160, at(74, 58, tail(c))),
    turban: drawing(76, 82, at(82, -4, turban(c))),
  };
}

export const posterDrawings = (c) => ({ stand: drawing(STAND.w, STAND.h, stand(c), { sharp: 0.6 }) }); // it is shown small

/** We see them from behind: the seat's edge is in front of them, and her braid and her veil fall over it. */
function putTwo(ctx, art, { drag = 0, breeze = 0 }) {
  art.put(ctx, 'couple', 0, 0, { ax: 0, ay: 0 });
  art.put(ctx, 'seat', 155, SEAT - 8, { ay: 0 });
  art.put(ctx, 'braid', 146, 60, { ax: 0, ay: 0 });
  art.put(ctx, 'veil', 164, 68, { ax: 10 / 160, ay: 12 / 280, turn: drag * 0.45 + breeze * 0.4 });
  art.put(ctx, 'hand', 206, 162, { ax: 0, ay: 0 });
  art.put(ctx, 'tail', 108, 64, { ax: 34 / 48, ay: 6 / 160, turn: drag * 1.3 + breeze });
  art.put(ctx, 'turban', 82, -4, { ax: 0, ay: 0 });
}

export function putSwing(ctx, { art }, { y, long, turn = 0, near = 1, ...cloth }) {
  ctx.save();
  ctx.translate(195, y - long);
  ctx.rotate(turn);
  ctx.translate(0, long);
  ctx.scale(near, near);
  ctx.translate(-155, -SEAT);
  art.put(ctx, 'ropeFar', 19, SEAT - 8, { ay: 1 });
  art.put(ctx, 'ropeFar', 291, SEAT - 8, { ay: 1 });
  art.put(ctx, 'rope', 10, SEAT + 2, { ay: 1 });
  art.put(ctx, 'rope', 300, SEAT + 2, { ay: 1 });
  putTwo(ctx, art, cloth);
  ctx.restore();
}

export function putStand(ctx, { art }, { x, y, k }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.translate(-155, -STAND.foot);
  art.put(ctx, 'stand', STAND.x, STAND.y, { ax: 0, ay: 0 });
  putTwo(ctx, art, {});
  ctx.restore();
}
