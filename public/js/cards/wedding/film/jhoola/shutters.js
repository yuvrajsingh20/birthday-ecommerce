/**
 * The two carved shutters of the window, and how they turn on their hinges.
 *
 *   HOLE                          the size of the opening they close
 *   PALE                          the tones of their wood
 *   drawings(colour)
 *   putShutter(ctx, art, side, open)   around the middle of the window. side: -1 the left one, 1 the right one.
 *                                 open: 0 closed, 1 wide open, towards us
 */
import { drawing } from '../art.js';
import { marigold } from './flowers.js';
import { mix, pen, short } from './shapes.js';

export const HOLE = { w: 188, h: 322 };
export const PALE = { light: '#fdf5e4', base: '#ecdcc0', shade: '#cbb08a', deep: '#94764f' };
const [W, H] = [HOLE.w / 2, HOLE.h];
const THICK = 5;
const TURN = 2.45; // radians: how far a shutter opens
const EYE = 720; // how far away we stand
const STRIPS = 20;

/** A sunk panel: its upper left edges throw a shadow into it, the lower right ones catch the light. */
const panel = (y, h, fill = PALE.base) => {
  const [x, w] = [12, W - 24];
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/><path d="M${x} ${y}H${x + w}L${x + w - 6} ${y + 6}H${x + 6}V${y + h - 6}L${x} ${y + h}z" fill="${PALE.shade}" opacity=".55"/>
    <path d="M${x} ${y + h}V${y}H${x + w}" fill="none" stroke="${PALE.deep}" stroke-width="1.6" opacity=".7"/><path d="M${x} ${y + h}H${x + w}V${y}" fill="none" stroke="${PALE.light}" stroke-width="2.4"/>`;
};

/** A lattice of eight-pointed stars, with the morning behind it. */
function lattice(light) {
  const [x, y, across, down, size] = [12, 12, 5, 8, (W - 24) / 5];
  const star = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8; const r = (i % 2 ? 0.27 : 0.42) * size; return `${short(Math.cos(a) * r)} ${short(Math.sin(a) * r)}`; }).join('L');
  const dot = `M${short(-size * 0.13)} 0L0 ${short(-size * 0.13)}L${short(size * 0.13)} 0L0 ${short(size * 0.13)}z`;
  const holes = Array.from({ length: across * down }, (_, n) => {
    const [i, j] = [n % across, Math.floor(n / across)];
    const between = i && j ? `<path d="${dot}" transform="translate(${short(x + i * size)} ${short(y + j * size)})"/>` : '';
    return `<path d="M${star}z" transform="translate(${short(x + (i + 0.5) * size)} ${short(y + (j + 0.5) * size)})"/>${between}`;
  }).join('');
  return `<g fill="${PALE.deep}" opacity=".7" transform="translate(-.8 -.8)">${holes}</g><g fill="${light}">${holes}</g>`;
}

/** A round flower, carved in two layers. */
function flower(cx, cy, r, c) {
  const ring = (n, from, to, w, fill, phase = 0) => Array.from({ length: n }, (_, i) => {
    const [low, high] = [short(from + (to - from) * 0.45), short(from + (to - from) * 0.8)];
    return `<path d="M0 ${short(-from)}C${short(w)} ${-low} ${short(w * 0.8)} ${-high} 0 ${short(-to)}C${short(-w * 0.8)} ${-high} ${short(-w)} ${-low} 0 ${short(-from)}z" fill="${fill}" stroke="${PALE.deep}" stroke-opacity=".6" stroke-width=".9" transform="rotate(${((i + phase) * 360) / n})"/>`;
  }).join('');
  return `<g transform="translate(${cx} ${cy})"><circle r="${r}" fill="${PALE.deep}" opacity=".8"/><circle r="${r - 1.5}" cx=".6" cy=".6" fill="${mix(PALE.base, PALE.shade, 0.7)}"/>${ring(12, r * 0.3, r * 0.92, r * 0.17, PALE.base)}${ring(8, r * 0.1, r * 0.6, r * 0.17, PALE.light, 0.5)}<circle r="${short(r * 0.17)}" fill="${c.gold}"/><circle r="${short(r * 0.08)}" cx="-1" cy="-1" fill="${c.goldPale}"/></g>`;
}

/** The grain of the wood, upright. */
const grain = { w: W, h: 107, alpha: 0.6, body: `<filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".32 .012" numOctaves="3" seed="9" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .36  0 0 0 0 .2  1.2 .3 0 0 -.62"/></filter><rect width="${W}" height="107" filter="url(#n)"/>` };
/** The shadow of the beam above. */
const beam = `<linearGradient id="fall" x2="0" y2="1"><stop offset="0" stop-color="#6b4a30" stop-opacity=".42"/><stop offset="1" stop-color="#6b4a30" stop-opacity="0"/></linearGradient><rect width="${W}" height="13" fill="url(#fall)"/>`;

/** From outside. The left one has its ring at the right. */
function outside(c, side) {
  const ring = side < 0 ? W - 7 : 7;
  const niche = `M16 ${H - 18}V${H - 74}C16 ${H - 92} 30 ${H - 88} 34 ${H - 98}C38 ${H - 94} 44 ${H - 100} 47 ${H - 108}C50 ${H - 100} 56 ${H - 94} 60 ${H - 98}C64 ${H - 88} 78 ${H - 92} 78 ${H - 74}V${H - 18}z`;
  const sprig = pen(c.main, 1.4, `47,${H - 24} 47,${H - 80}`) + pen(c.main, 1.1, `47,${H - 40} 36,${H - 50} 33,${H - 60}`) + pen(c.main, 1.1, `47,${H - 40} 58,${H - 50} 61,${H - 60}`)
    + [[42, 40, -38], [52, 46, 38], [42, 58, -38], [52, 64, 38]].map(([x, up, turn]) => `<path d="M0 0C3-2 3.4-6 0-10C-3.4-6-3-2 0 0z" fill="#7f9a5c" transform="translate(${x + 0.2} ${H - up}) rotate(${turn})"/>`).join('');
  const heads = marigold(47, H - 82, 7.5, c.flowers[0]) + marigold(33, H - 62, 5.6, c.flowers[1]) + marigold(61, H - 62, 5.6, c.flowers[1]);
  return `<rect width="${W}" height="${H}" fill="${PALE.base}"/><path d="M0 0H${W}V${H}" fill="none" stroke="${PALE.deep}" stroke-width="1.2"/><path d="M1.5 ${H}V1.5H${W - 1.5}" fill="none" stroke="${PALE.light}" stroke-width="2.4"/>
    ${panel(12, 110, mix(PALE.base, PALE.shade, 0.25))}${lattice('#fff6dc')}${panel(134, 66)}${flower(47, 167, 28, c)}
    ${panel(212, H - 224)}<path d="${niche}" fill="${mix(PALE.base, PALE.light, 0.55)}" stroke="${PALE.deep}" stroke-opacity=".7" stroke-width="1.2"/>${sprig}${heads}<path d="M39 ${H - 32}H55L52 ${H - 20}H42z" fill="${c.gold}"/><path d="M39 ${H - 31.5}H55" stroke="${c.goldPale}" stroke-width="1.4"/>
    ${beam}<circle cx="${ring}" cy="${H * 0.52}" r="3" fill="${c.goldDeep}"/><circle cx="${ring}" cy="${H * 0.52 + 6}" r="5.5" fill="none" stroke="${c.goldDeep}" stroke-width="2.6"/><circle cx="${ring}" cy="${H * 0.52 + 5.7}" r="5.5" fill="none" stroke="${c.gold}" stroke-width="1.6"/>`;
}

/** From inside: boards and battens. */
function inside() {
  const batten = (y) => `<path d="M4 ${y + 17}H${W - 4}" stroke="${PALE.deep}" stroke-width="2.5" opacity=".35"/><rect x="4" y="${y}" width="${W - 8}" height="15" fill="${PALE.base}"/><path d="M4 ${y + 1}H${W - 4}" stroke="${PALE.light}" stroke-width="2"/><path d="M4 ${y + 15}H${W - 4}" stroke="${PALE.shade}" stroke-width="1.6"/>${[14, W - 14].map((x) => `<circle cx="${x}" cy="${y + 7.5}" r="1.8" fill="${PALE.deep}"/>`).join('')}`;
  const boards = [1, 2, 3].map((i) => `<path d="M${short((W / 4) * i)} 128V${H}" stroke="${PALE.shade}" stroke-width="1.4"/>`).join('');
  return `<rect width="${W}" height="${H}" fill="${mix(PALE.base, PALE.shade, 0.2)}"/>${boards}${panel(12, 110, mix(PALE.base, PALE.shade, 0.4))}${lattice(mix(PALE.base, '#ffffff', 0.45))}${batten(130)}${batten(212)}${batten(H - 27)}${beam}<path d="M1 0V${H}" stroke="${PALE.light}" stroke-width="2"/>`;
}

export const drawings = (c) => ({ shutterLeft: drawing(W, H, outside(c, -1), { grain }), shutterRight: drawing(W, H, outside(c, 1), { grain }), shutterIn: drawing(W, H, inside(), { grain }) });

/** A turning shutter is drawn in narrow upright strips, each as large as its distance makes it. */
export function putShutter(ctx, art, side, open) {
  const name = side < 0 ? 'shutterLeft' : 'shutterRight';
  if (!open) { art.put(ctx, name, (side * W) / 2, 0); return; }
  const [sin, cos] = [Math.sin(open * TURN), Math.cos(open * TURN)];
  /** Where a place r from the hinge is seen; in: on the side that is the inner one when it is closed. */
  const at = (r, deep = 0) => {
    const f = EYE / (EYE - r * sin + deep * cos);
    return { x: side * (W - r * cos - deep * sin) * f, h: (H / 2) * f };
  };
  const facing = (at(W).x - at(0).x) * side < 0; // we still see its outer side
  const deep = facing ? 0 : THICK;
  const board = (p, q) => { ctx.beginPath(); ctx.moveTo(p.x, -p.h); ctx.lineTo(q.x, -q.h); ctx.lineTo(q.x, q.h); ctx.lineTo(p.x, p.h); ctx.closePath(); };

  ctx.save();
  board(at(0, deep), at(W, deep));
  ctx.clip();
  for (let i = 0; i < STRIPS; i += 1) {
    const [from, to] = [(i / STRIPS) * W, ((i + 1) / STRIPS) * W];
    const [p, q] = [at(from, deep), at(to, deep)];
    ctx.save();
    ctx.transform((q.x - p.x) / (to - from), 0, 0, Math.max(p.h, q.h) / (H / 2), p.x, 0); // x now runs from the hinge to the ring
    ctx.beginPath();
    ctx.rect(-0.3, -H / 2, to - from + 0.6, H);
    ctx.clip();
    if (side > 0) ctx.scale(-1, 1);
    art.put(ctx, facing ? name : 'shutterIn', side < 0 ? -from : from, 0, { ax: side < 0 ? 0 : 1 });
    ctx.restore();
  }
  // It turns away from the light of the wall, and its inner side towards the morning.
  const dim = facing ? 0.36 * sin * (side < 0 ? 1 : 0.6) : 0.26 * (1 - open);
  if (dim > 0.01) { ctx.fillStyle = `rgba(74, 50, 36, ${dim})`; ctx.fillRect(-W * 3, -H, W * 6, H * 2); }
  ctx.restore();
  board(at(W), at(W, THICK)); // the edge
  ctx.fillStyle = side < 0 ? PALE.shade : mix(PALE.light, PALE.base, 0.55);
  ctx.fill();
}
