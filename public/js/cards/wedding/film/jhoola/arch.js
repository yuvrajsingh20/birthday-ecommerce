/**
 * The scalloped stone arch that frames the terrace, with the garlands that hang from its points and the
 * bougainvillea at its shoulders.
 *
 *   drawings(colour), posterDrawings(colour)
 *   putArch(ctx, env, { t, up, strings })   the whole height of the picture. t: ms, for the garlands. up: so many
 *                               units higher. strings: the garlands; FEW are for the poster, whose text begins further up
 *   scallops({ … }), opening()  the same edge for another opening (the window)
 */
import { drawing } from '../art.js';
import { chance, sway } from '../moves.js';
import { bougainvillea, garland } from './flowers.js';
import { mix, sample, short } from './shapes.js';

const STONE = { light: '#f8ecdc', base: '#ead5be', shade: '#cfae90', deep: '#9d775a' };
const MID = 195;
const HALF = 169; // from the middle to the pillars
const TOP_HIGH = 262;
const EYE = 340; // the height we look from: the back edge of the stone shrinks towards it
const DEPTH = 0.962;

/**
 * Where the points between the scallops of an opening are, from the left to the right.
 *   mid, half     its middle, and how far its sides are from it
 *   spring, rise  where the arch begins, and how high it rises from there
 * They stand on a line that is flatter than an ellipse: the text needs the corners. The lowest scallops stay
 * between the sides: the arch begins a small step further in.
 */
export function scallops({ mid, half, spring, rise, n = 9 }) {
  const flat = (v) => Math.sign(v) * Math.abs(v) ** 0.78;
  const inner = half * 0.95;
  return sample(Array.from({ length: 121 }, (_, i) => {
    const a = (i / 120) * Math.PI;
    return { x: mid - inner * flat(Math.cos(a)), y: spring - rise * flat(Math.sin(a)) };
  }), n);
}
/** The edge of that opening as path data, down to `bottom` on both sides. k: so many times as large, seen from `eye`. */
export function opening(points, { mid, half, bottom, eye = 0, k = 1 }) {
  const at = points.map((p) => ({ x: mid + (p.x - mid) * k, y: eye + (p.y - eye) * k }));
  const arcs = at.slice(1).map((p, i) => {
    const r = Math.hypot(p.x - at[i].x, p.y - at[i].y) * 0.54;
    return `A${short(r)} ${short(r)} 0 0 1 ${short(p.x)} ${short(p.y)}`;
  }).join('');
  return `M${short(mid - half * k)} ${bottom}V${short(at[0].y)}H${short(at[0].x)}${arcs}H${short(mid + half * k)}V${bottom}`;
}
const POINTS = scallops({ mid: MID, half: HALF, spring: 186, rise: 130 });
const LOW = TOP_HIGH + 9; // past the end of the drawing: where the edge of the stone and of its opening meet, Safari draws a hairline
const edge = (k) => opening(POINTS, { mid: MID, half: HALF, bottom: LOW, eye: EYE, k });

/** Carved in low relief: the light catches its upper left edges, the lower right ones are dark. */
const carved = (body) => `<g stroke="${STONE.deep}" opacity=".5" transform="translate(.7 .8)">${body}</g><g stroke="${STONE.light}">${body}</g>`;

/** A flower and two leafy stems for the corners above the arch. */
function spandrel() {
  const petal = 'M0-4.5C4.5-8 4.5-13 0-17C-4.5-13-4.5-8 0-4.5z';
  const rose = Array.from({ length: 8 }, (_, i) => `<path d="${petal}" transform="rotate(${i * 45})"/>`).join('');
  const leaves = [[59, 40, 62], [66, 37.5, 142], [75, 33.5, 58], [83, 31, 140], [93, 28.5, 62], [25, 79, 12], [21, 88, -122], [18, 98, 14], [14, 109, -118], [11.5, 120, 18]];
  return `<g fill="none" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><g transform="translate(29 48)">${rose}<circle r="3.2"/><circle r="20.5"/></g>
    <path d="M51 43C66 39 78 31 94 28.5C102 27 109 26 113 23.5M27 70.5C26 84 16 100 12 118C10 127 7 134 5 141"/>${leaves.map(([x, y, turn]) => `<path d="M0 0C3.4-1.6 4-6 0-10.5C-4-6-3.4-1.6 0 0z" transform="translate(${x} ${y}) rotate(${turn})"/>`).join('')}</g>`;
}

/** The speckles of the stone. */
const grain = { w: 120, h: 120, alpha: 0.5, body: '<filter id="n" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".5 .7" numOctaves="2" seed="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .52  0 0 0 0 .36  0 0 0 0 .26  1.1 .4 0 0 -.74"/></filter><rect width="120" height="120" filter="url(#n)"/>' };

/** The stone at the head of a pillar. It juts out, because the foot of the arch stands on it. lit: its end faces the light. */
const capital = (lit) => {
  const petals = Array.from({ length: 5 }, (_, i) => `M${i * 7.6 - 2} 187.5C${i * 7.6 - 2} 192 ${short(i * 7.3)} 195.5 ${short(i * 7 + 2)} 197.5C${short(i * 7 + 4)} 195.5 ${short(i * 7.6 + 5.6)} 192 ${short(i * 7.6 + 5.6)} 187.5`).join('');
  const end = lit ? `<path d="M43.2 178V185" stroke="${STONE.light}" stroke-width="1.6"/>` : `<path d="M40 178H44V185.5H43C43 193 37 194 35.5 199.5V206H32V199C33 194 39 192 40 186z" fill="${STONE.deep}" opacity=".32"/>`;
  return `<path d="M0 176H44V185.5H43C43 193 37 194 35.5 199.5V206H0z" fill="${lit ? STONE.base : '#f2e2cf'}"/><path d="${petals}" fill="none" stroke="${STONE.deep}" stroke-width="1" opacity=".45"/>
    <path d="M0 177H43.5" stroke="${STONE.light}" stroke-width="2"/><path d="M0 185.5H43.5M0 199.5H35.5" stroke="${STONE.shade}" stroke-width="1.6"/><path d="M0 201.2H35" stroke="${STONE.light}" stroke-width="1.6"/><path d="M0 206H35.5" stroke="${STONE.deep}" stroke-width="1.2" opacity=".7"/>${end}`;
};

function top() {
  const cuts = POINTS.slice(1, -1).map((p) => `M${short(p.x)} ${short(p.y)}L${short(MID + (p.x - MID) * DEPTH)} ${short(EYE + (p.y - EYE) * DEPTH)}`).join('');
  const petals = Array.from({ length: 26 }, (_, i) => `M${i * 15} 14C${i * 15 + 1} 7 ${i * 15 + 5} 4 ${i * 15 + 7.5} 1.5C${i * 15 + 10} 4 ${i * 15 + 14} 7 ${i * 15 + 15} 14z`).join('');
  const corner = carved(spandrel());
  return `<defs><linearGradient id="in" x1="0" x2="1"><stop offset="0" stop-color="#a9825f"/><stop offset=".45" stop-color="#bd987a"/><stop offset=".8" stop-color="${mix(STONE.base, STONE.shade, 0.3)}"/><stop offset="1" stop-color="${STONE.light}"/></linearGradient>
    <linearGradient id="face" x1="0" x2="1" y1="0" y2=".5"><stop offset="0" stop-color="${STONE.light}"/><stop offset="1" stop-color="${STONE.base}"/></linearGradient></defs>
    <path fill-rule="evenodd" d="${edge(1.01)}z${edge(DEPTH)}z" fill="url(#in)"/><path d="${cuts}" stroke="${STONE.deep}" stroke-width="1" opacity=".6"/>
    <path fill-rule="evenodd" d="M0 0H390V${LOW}H0z${edge(1)}z" fill="url(#face)"/>
    ${corner}<g transform="translate(390 0) scale(-1 1)">${carved(spandrel()).replace('translate(.7 .8)', 'translate(-.7 .8)')}</g>
    <path d="${petals}" fill="${STONE.light}" stroke="${STONE.shade}" stroke-width="1"/><path d="M0 15H390" stroke="${STONE.deep}" stroke-width="1" opacity=".6"/><path d="M0 16.5H390" stroke="${STONE.light}" stroke-width="1.6"/>
    <path d="${edge(1.046)}" fill="none" stroke="${STONE.shade}" stroke-width="1.2"/><path d="${edge(1.024)}" fill="none" stroke="${STONE.shade}" stroke-width="5"/><path d="${edge(1.027)}" fill="none" stroke="${STONE.light}" stroke-width="3.4"/>
    <path d="${edge(1)}" fill="none" stroke="${STONE.deep}" stroke-width=".9" opacity=".7"/>
    ${capital(false)}<g transform="translate(390 0) scale(-1 1)">${capital(true)}</g>`;
}

/** One pillar, 50 wide. side: -1 the left one, 1 the right one, which has the light on its inner face. */
function pillar(side) {
  const x = (k) => short(side < 0 ? MID - HALF * k : HALF * k - 145);
  const outer = side < 0 ? 0 : 50;
  const wide = Math.abs(x(1) - outer);
  const stem = side < 0 ? 9 : 41;
  // A stem that winds up the pillar, with a leaf on each bend: 40 units, again and again.
  const bend = 'M0 0C-5 7-5 13 0 20C5 27 5 33 0 40M-3.6 10C1 3 5 4 6 1C6 8 2 12-3.6 10M3.6 30C-1 23-5 24-6 21C-6 28-2 32 3.6 30';
  const vine = Array.from({ length: 17 }, (_, i) => `<path d="${bend}" transform="translate(${stem} ${i * 40})"/>`).join('');
  return `<rect x="${Math.min(outer, x(1))}" width="${wide}" height="660" fill="${side < 0 ? '#f2e2cf' : STONE.base}"/>
    <rect x="${Math.min(x(1), x(DEPTH))}" width="${short(HALF * (1 - DEPTH))}" height="660" fill="${side < 0 ? '#a9825f' : STONE.light}"/>
    ${carved(`<g fill="none" stroke-width="1.2">${vine}</g>`)}<path d="M${x(1.046)} 0V660" stroke="${STONE.shade}" stroke-width="1.2"/><path d="M${x(1.024)} 0V660" stroke="${STONE.shade}" stroke-width="5"/><path d="M${x(1.027)} 0V660" stroke="${STONE.light}" stroke-width="3.4"/>
    <path d="M${x(1)} 0V660" stroke="${STONE.deep}" stroke-width=".9" opacity=".7"/>`;
}

/** What hangs from which point of the scallops; the long ones hang on the pillars. */
const hung = (list) => list.map(([i, name]) => ({ name, x: POINTS[i].x, y: POINTS[i].y - 3 })).concat([{ name: 'long', x: 11, y: 150 }, { name: 'long', x: 379, y: 164 }]);
const STRINGS = hung([[3, 'bud'], [4, 'middle'], [5, 'middle'], [6, 'bud']]);
export const FEW = hung([[3, 'short'], [4, 'short'], [5, 'short'], [6, 'short']]);

const hang = (c, long, kind) => drawing(30, long + 6, `<g transform="translate(15 2)">${garland(long, c, kind)}</g>`);

export function drawings(c) {
  const bloom = { n: 30, size: 7, tone: c.flowers[0] };
  return {
    archTop: drawing(390, TOP_HIGH, top(), { grain }),
    pillarLeft: drawing(50, 660, pillar(-1), { grain }),
    pillarRight: drawing(50, 660, pillar(1), { grain }),
    long: hang(c, 170, 'marigold'), middle: hang(c, 40, 'marigold'), bud: hang(c, 34, 'jasmine'),
    // They lie on the stone: further down than the scallops they leave the text its room.
    boughLeft: drawing(110, 260, bougainvillea(['12,252 14,190 14,140 24,104 44,74 72,50', '14,170 30,130 42,112', '16,100 34,72 58,48'], { ...bloom, spread: 11, seed: 3 })),
    boughRight: drawing(110, 220, bougainvillea(['98,212 94,160 94,120 84,88 68,62 53,42', '96,140 82,112 75,98', '94,84 76,54 60,32'], { ...bloom, spread: 11, seed: 21 })),
  };
}

export const posterDrawings = (c) => ({ short: hang(c, 29, 'marigold') });

export function putArch(ctx, { art }, { t = 0, up = 0, strings = STRINGS } = {}) {
  ctx.save();
  ctx.translate(0, -up);
  art.put(ctx, 'pillarLeft', 0, TOP_HIGH - 4, { ax: 0, ay: 0 });
  art.put(ctx, 'pillarRight', 340, TOP_HIGH - 4, { ax: 0, ay: 0 });
  art.put(ctx, 'archTop', 0, 0, { ax: 0, ay: 0 });
  strings.forEach(({ name, x, y }, i) => art.put(ctx, name, x, y, { ay: 0, turn: sway(t, 4200 + i * 260, chance(i)) * (name === 'long' ? 0.016 : 0.03) }));
  art.put(ctx, 'boughLeft', -14, 44, { ax: 0, ay: 0, turn: sway(t, 6400, 0.2) * 0.006 });
  art.put(ctx, 'boughRight', 404, 52, { ax: 1, ay: 0, turn: sway(t, 7000, 0.6) * 0.006 });
  ctx.restore();
}
