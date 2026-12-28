/**
 * The first seconds: a carved window in a lime-washed wall. Its shutters open towards us and the camera goes
 * through. Above it, on two cords, a painted board with the two names.
 *
 *   drawings(colour)
 *   putWindow(ctx, env, { open, near, light, t })
 *     open   [left, right] shutter: 0 closed, 1 wide open
 *     near   1, or how much larger the wall is: the camera comes closer
 *     light  0..1: the morning in the opening
 */
import { drawing } from '../art.js';
import { sway } from '../moves.js';
import { opening, scallops } from './arch.js';
import { bougainvillea } from './flowers.js';
import { putRow, setNames } from './names.js';
import { HOLE, PALE, drawings as shutters, putShutter } from './shutters.js';
import { mix, motifs, short } from './shapes.js';

const WALL = { w: 390, h: 960, y: 500 }; // y: the middle of the window
const [LEFT, TOP] = [195 - HOLE.w / 2, WALL.y - HOLE.h / 2];
const [RIGHT, LOW] = [LEFT + HOLE.w, TOP + HOLE.h];
const FRAME = { x: LEFT - 48, y: TOP - 56, w: HOLE.w + 96, h: HOLE.h + 102 }; // the window with its painted border
const DADO = { y: LOW + 68, h: 60 };

/** Where the middle of the window is in the picture. */
export const windowY = (high) => high * 0.55;

const row = (n, at) => Array.from({ length: n }, (_, i) => at(i)).join('');

/** What is cut out of the wall: narrower than the shutters, so that they lie against its edge. */
const cut = () => {
  const [mid, half] = [195, HOLE.w / 2 - 9];
  return opening(scallops({ mid, half, spring: TOP + 64, rise: 50, n: 7 }), { mid, half, bottom: LOW - 4 });
};

/** A turned post at the side of the window. */
const post = (x) => `<rect x="${x}" y="${TOP - 6}" width="15" height="${HOLE.h + 12}" fill="url(#round)"/>${row(9, (i) => {
  const y = TOP + 8 + i * 37;
  return `<path d="M${x} ${y + 8}h15" stroke="${PALE.deep}" stroke-width="3" opacity=".3"/><rect x="${x - 2}" y="${y}" width="19" height="6.5" rx="3" fill="url(#round)"/><path d="M${x - 0.5} ${y + 1.4}h15" stroke="${PALE.light}" stroke-width="1.4" stroke-linecap="round"/><path d="M${x} ${y + 6.3}h15" stroke="${PALE.deep}" stroke-width=".9" opacity=".7"/>`;
})}`;

/** The beam above it with its carved leaves, and the sill below. */
const beams = () => `<path d="M${LEFT - 26} ${TOP - 6}L${LEFT - 32} ${TOP - 30}H${RIGHT + 32}L${RIGHT + 26} ${TOP - 6}z" fill="${PALE.base}"/><path d="M${LEFT - 32} ${TOP - 29}H${RIGHT + 32}" stroke="${PALE.light}" stroke-width="3"/><path d="M${LEFT - 26} ${TOP - 6}H${RIGHT + 26}" stroke="${PALE.deep}" stroke-width="2" opacity=".8"/>
    ${row(17, (i) => `<g transform="translate(${short(LEFT - 22 + i * 13.7)} ${TOP - 9})"><path d="M0 0c0-8 3-11 6.85-15c3.85 4 6.85 7 6.85 15z" fill="${PALE.light}" stroke="${PALE.deep}" stroke-opacity=".6" stroke-width="1"/><path d="M6.85-14.5V-1M6.85-1C4-4 3.5-7 4-9M6.85-1C9.7-4 10.2-7 9.7-9" fill="none" stroke="${PALE.shade}" stroke-width="1"/></g>`)}
    <rect x="${LEFT - 34}" y="${LOW + 4}" width="${HOLE.w + 68}" height="16" fill="${PALE.base}"/><path d="M${LEFT - 34} ${LOW + 5.5}H${RIGHT + 34}" stroke="${PALE.light}" stroke-width="3"/><path d="M${LEFT - 34} ${LOW + 19.2}H${RIGHT + 34}" stroke="${PALE.deep}" stroke-width="1.8" opacity=".7"/>${row(22, (i) => `<path d="M${short(LEFT - 28 + i * 11.6)} ${LOW + 13}l3-3l3 3l-3 3z" fill="${PALE.shade}"/>`)}`;

/** The painted border around it. */
function border(c) {
  const [l, r, t, b] = [LEFT - 46, RIGHT + 46, TOP - 54, LOW + 44];
  const across = (y, size) => row(18, (i) => `<use href="#lotus" transform="translate(${short(l + 9 + (i * (r - l - 18)) / 17)} ${y}) scale(9 ${size})"/>`);
  const down = (x) => row(26, (i) => `<use href="#bud" transform="translate(${x} ${short(t + 22 + (i * (b - t - 44)) / 25)}) scale(9)"/>`);
  return `<g opacity=".86"><g fill="none" stroke="${c.main}"><rect x="${l}" y="${t}" width="${r - l}" height="${b - t}" stroke-width="1.6"/><rect x="${l + 17}" y="${t + 17}" width="${r - l - 34}" height="${b - t - 34}" stroke-width="1"/></g>${across(t + 8.5, 9)}${across(b - 8.5, -9)}${down(l + 8.5)}${down(r - 8.5)}</g>`;
}

/** The plaster: washed in the colour of the card below. It is soft, so it needs fewer pixels than what is on it. */
function plaster(c) {
  const lime = mix('#f8f1e4', c.pale, 0.45);
  const all = `width="${WALL.w}" height="${WALL.h}"`;
  const low = DADO.y + 2;
  return `<defs><filter id="lime" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 .62  0 0 0 0 .5  0 0 0 0 .42  .9 .5 0 0 -.62"/></filter>
      <linearGradient id="day" x2="1" y2="1"><stop offset="0" stop-color="#fffdf6" stop-opacity=".8"/><stop offset=".5" stop-color="#fffdf6" stop-opacity="0"/><stop offset="1" stop-color="#8a6a5a" stop-opacity=".16"/></linearGradient>
      <mask id="cut"><rect ${all} fill="#fff"/><rect x="${LEFT - 12}" y="${TOP - 3}" width="${HOLE.w + 24}" height="${HOLE.h}" fill="#000"/></mask></defs>
    <g mask="url(#cut)"><rect ${all} fill="${lime}"/><rect y="${low}" width="${WALL.w}" height="${WALL.h - low}" fill="${mix(lime, c.main, 0.2)}"/><rect ${all} filter="url(#lime)" opacity=".5"/><rect ${all} fill="url(#day)"/></g>`;
}

/** Two lines and a row of large flowers, printed along the edge of that wash. */
const dado = (c) => `<defs>${motifs(c.main)}</defs><path d="M0 2H390" stroke="${c.main}" stroke-width="2.4" opacity=".8"/><path d="M0 7H390" stroke="${c.main}" stroke-width=".9" opacity=".8"/>
    <g opacity=".5">${row(9, (i) => `<use href="#lotus" transform="translate(${17 + i * 44.5} 36) scale(27)"/><use href="#bud" transform="translate(${39.25 + i * 44.5} 38) scale(15)"/>`)}</g>`;

function frame(c) {
  const hole = cut();
  return `<defs>${motifs(c.main)}
      <linearGradient id="fall" x2="0" y2="1"><stop offset="0" stop-color="#7a5a48" stop-opacity=".36"/><stop offset="1" stop-color="#7a5a48" stop-opacity="0"/></linearGradient>
      <linearGradient id="round" x2="1"><stop offset="0" stop-color="${PALE.shade}"/><stop offset=".28" stop-color="${PALE.light}"/><stop offset=".55" stop-color="${PALE.base}"/><stop offset="1" stop-color="${mix(PALE.shade, PALE.deep, 0.45)}"/></linearGradient>
      <mask id="cut"><rect width="${WALL.w}" height="${WALL.h}" fill="#fff"/><path d="${hole}z" fill="#000"/></mask></defs>
    <g transform="translate(${-FRAME.x} ${-FRAME.y})"><g mask="url(#cut)">${border(c)}
    <rect x="${LEFT - 20}" y="${LOW + 20}" width="${HOLE.w + 56}" height="20" fill="url(#fall)"/><path d="M${RIGHT + 21} ${TOP - 26}l11 12V${LOW + 12}h-11z" fill="#7a5a48" opacity=".2"/>
    <rect x="${LEFT - 20}" y="${TOP - 8}" width="${HOLE.w + 40}" height="${HOLE.h + 12}" fill="${PALE.base}"/>${post(LEFT - 18)}${post(RIGHT + 3)}${beams()}</g>
    <path d="${hole}" fill="none" stroke="${PALE.deep}" stroke-width="1.2" opacity=".7"/></g>`;
}

function board(c) {
  const shape = (k) => `M${14 + k} ${10 + k}H${146 - k}C${146 - k} 15 ${150 - k} 19 ${156 - k} 19V${57}C${150 - k} 57 ${146 - k} 61 ${146 - k} ${66 - k}H${14 + k}C${14 + k} 61 ${10 + k} 57 ${4 + k} 57V19C${10 + k} 19 ${14 + k} 15 ${14 + k} ${10 + k}z`;
  const field = mix(c.deep, c.main, 0.45);
  return `<path d="${shape(0)}" fill="#6b4a38" opacity=".22" transform="translate(4 5)"/><path d="${shape(0)}" fill="${c.gold}"/><path d="${shape(1.6)}" fill="${field}"/><path d="${shape(4.5)}" fill="none" stroke="${c.gold}" stroke-width="1"/><path d="M14 11.2H146" stroke="${c.goldPale}" stroke-width="1.4" opacity=".9"/>
    ${[22, 138].map((x) => `<circle cx="${x}" cy="10" r="3.4" fill="${c.goldDeep}"/><circle cx="${x}" cy="9.5" r="2.2" fill="${c.goldPale}"/>`).join('')}`;
}

/** Bougainvillea, from the foot of the wall up to the board: thick below, with long loose shoots at its top. */
function climber(c) {
  const bloom = { tone: c.flowers[0] };
  return bougainvillea(['146,760 156,640 148,520 156,400 150,290 146,190 122,112 84,72', '150,330 138,250 96,150 44,104', '154,430 134,360 124,280'], { ...bloom, n: 34, spread: 19, size: 7.6, seed: 31, leaves: 0.75 })
    + bougainvillea(['160,700 150,560 158,430 152,320 156,230', '158,560 144,500 134,420'], { ...bloom, n: 46, spread: 17, size: 8.2, seed: 12, leaves: 0.7 })
    + bougainvillea(['152,640 140,590 132,540', '147,740 160,690 158,640', '150,240 160,180 156,120 164,70'], { ...bloom, n: 14, spread: 13, size: 7, seed: 8, leaves: 0.8 });
}

export function drawings(c) {
  return {
    ...shutters(c),
    wall: drawing(WALL.w, WALL.h, plaster(c), { sharp: 0.25 }),
    dado: drawing(WALL.w, DADO.h, dado(c)),
    frame: drawing(FRAME.w, FRAME.h, frame(c)),
    board: drawing(160, 74, board(c)),
    climber: drawing(170, 760, climber(c)),
  };
}

export function putWindow(ctx, { art, high, gift, colour }, { open = [0, 0], near = 1, light = 0, t = 0 }) {
  ctx.save();
  ctx.translate(195, windowY(high));
  ctx.scale(near, near);
  if (light > 0) { // the morning, before our eyes are used to it. It comes from the upper left
    const glare = ctx.createLinearGradient(-HOLE.w / 2, -HOLE.h / 2, HOLE.w / 2, HOLE.h / 2);
    glare.addColorStop(0, `rgba(255, 249, 232, ${light})`);
    glare.addColorStop(1, `rgba(255, 244, 222, ${0.55 * light})`);
    ctx.fillStyle = glare;
    ctx.fillRect(-HOLE.w / 2 - 2, -HOLE.h / 2 - 2, HOLE.w + 4, HOLE.h + 4);
  }
  art.put(ctx, 'wall', 0, 0, { ay: WALL.y / WALL.h });
  art.put(ctx, 'dado', 0, DADO.y - WALL.y, { ay: 0 });
  art.put(ctx, 'frame', 0, FRAME.y - WALL.y, { ay: 0 });
  putShutter(ctx, art, -1, open[0]);
  putShutter(ctx, art, 1, open[1]);
  art.put(ctx, 'climber', 198, 424, { ax: 1, ay: 1, turn: sway(t, 6800, 0.1) * 0.003 });

  // The board on its two cords, which go up out of the picture.
  const y = -HOLE.h / 2 - 34 - (windowY(high) - HOLE.h / 2 - 34) * 0.5;
  const top = -windowY(high) - 20;
  ctx.translate(0, top);
  ctx.rotate(sway(t, 5200) * 0.008);
  ctx.strokeStyle = colour.goldDeep;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const side of [-1, 1]) { ctx.moveTo(side * 52, 0); ctx.lineTo(side * 58, y - top - 28); }
  ctx.stroke();
  art.put(ctx, 'board', 0, y - top, {});
  const { rows, size, line } = setNames(ctx, gift.names, { wide: 126, high: 39, size: 25, ink: mix(colour.goldPale, '#ffffff', 0.35), and: colour.goldPale });
  rows.forEach((row, i) => putRow(ctx, row, { x: 0, y: y - top + (i - rows.length / 2) * line, size, line }));
  ctx.restore();
}
