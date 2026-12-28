/**
 * The scroll: paper on cloth between two turned rods. It drops in over the courtyard, unrolls and is read; then it
 * comes close, until there is nothing but paper, and as it is rolled up again the evening is behind it.
 *
 *   scrollDrawings(colour)         mount (the cloth with its paper), hem, rod, roll
 *   drawScroll(ctx, t, env)        t: ms of the opening
 *   SCROLL                         when it does what: { comes, open, read, close, covers, clear }. From `covers` to
 *                                  where it is rolled up it hides everything that is behind it
 */
import { drawing } from '../art.js';
import { clamp, easeInOutCubic, lerp, part, sway } from '../moves.js';
import { darker, grain, lighter, lobes, petal, put, ring } from './svg.js';
import { TYPE } from '../pages/type.js';
import { stack } from './words.js';

export const SCROLL = Object.freeze({ comes: 6850, open: 7400, read: 8550, close: 11100, covers: 11750, clear: 12900 });
const WOOD = '#7a4526';
const BLACK = '#2b150c';
const [CLOTH, SIDE, LONGEST] = [300, 17, 460];
const REPEAT = 442; // one below the other the pieces overlap, and the flowers on the cloth go on (26 x 17)
const ROD = 354;

const stops = (list) => list.map(([at, colour, alpha = 1]) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${alpha}"/>`).join('');
const buti = (c) => `<pattern id="buti" width="17" height="17" patternUnits="userSpaceOnUse"><g transform="translate(8.5 8.5)">${ring(5, () => `<path d="${petal(4, 2.8)}" fill="${c.goldPale}"/>`)}<circle r="1.1" fill="${c.main}"/></g><circle r="1" fill="${c.gold}"/><circle cx="17" r="1" fill="${c.gold}"/><circle cy="17" r="1" fill="${c.gold}"/><circle cx="17" cy="17" r="1" fill="${c.gold}"/></pattern>`;
const weave = '<pattern id="weave" width="2" height="2" patternUnits="userSpaceOnUse"><path d="M0 .5H2" stroke="#000" stroke-width=".5" opacity=".2"/><path d="M0 1.5H2" stroke="#fff" stroke-width=".4" opacity=".12"/></pattern>';

function mount(c) {
  const inner = CLOTH - 2 * SIDE;
  const tall = `y="-4" height="${LONGEST + 8}"`; // past both ends: in a half covered row of pixels a lower layer would show
  return drawing(CLOTH, LONGEST, `<defs>${buti(c)}${weave}${grain('tooth', darker(c.paperEdge, 0.3), { f: 0.55, strong: 0.42, seed: 5 })}<linearGradient id="bend" x1="0" x2="1" y1="0" y2="0">${stops([[0, '#fff', 0.24], [0.2, '#fff', 0], [0.8, BLACK, 0], [1, BLACK, 0.07]])}</linearGradient></defs>
    <rect width="${CLOTH}" ${tall} fill="${c.main}"/><rect width="${CLOTH}" ${tall} fill="url(#buti)"/><rect width="${CLOTH}" ${tall} fill="url(#weave)"/>
    <path d="M1.6 -4V${LONGEST + 4}M${CLOTH - 1.6} -4V${LONGEST + 4}" stroke="${c.gold}" stroke-width="2"/>
    <rect x="${SIDE - 1.6}" width="${inner + 5}" ${tall} fill="${BLACK}" opacity=".28"/><rect x="${SIDE - 2}" width="${inner + 4}" ${tall} fill="${c.gold}"/><rect x="${SIDE}" width="${inner}" ${tall} fill="${c.paper}"/><rect x="${SIDE}" width="${inner}" ${tall} fill="url(#tooth)" opacity=".55"/>
    <path d="M${SIDE + 7} -4V${LONGEST + 4}M${CLOTH - SIDE - 7} -4V${LONGEST + 4}" stroke="${c.gold}" stroke-width="1.2"/><path d="M${SIDE + 10} -4V${LONGEST + 4}M${CLOTH - SIDE - 10} -4V${LONGEST + 4}" stroke="${c.main}" stroke-width=".6" opacity=".6"/>
    <rect width="${CLOTH}" ${tall} fill="url(#bend)"/>`);
}

/** Bare paper, where the lines of the frame make room for an ornament. */
const blank = (c, x, y, w, h) => ['fill="' + c.paper + '"', 'fill="url(#tooth)" opacity=".55"'].map((how) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" ${how}/>`).join('');
/** The cloth and the printed frame at the end of the paper. It hangs down from the upper rod; turned round, it is the lower end. */
const hem = (c) => drawing(CLOTH, 44, `<defs>${buti(c)}${weave}${grain('tooth', darker(c.paperEdge, 0.3), { f: 0.55, strong: 0.42, seed: 5 })}</defs><rect width="${CLOTH}" height="16" fill="${c.main}"/><rect width="${CLOTH}" height="16" fill="url(#buti)"/><rect width="${CLOTH}" height="16" fill="url(#weave)"/><rect y="15" width="${CLOTH}" height="2" fill="${c.gold}"/>
    <path d="M${SIDE + 7} 24H${CLOTH - SIDE - 7}" stroke="${c.gold}" stroke-width="1.2"/><path d="M${SIDE + 10} 27H${CLOTH - SIDE - 10}" stroke="${c.main}" stroke-width=".6" opacity=".6"/>
    ${[SIDE + 7, CLOTH - SIDE - 7].map((x) => put(x, 24, `${blank(c, x < CLOTH / 2 ? -7 : -9, -7, 16, 16)}<path d="${lobes(8, 8, 1.8)}" fill="${c.main}"/>${ring(8, () => `<path d="${petal(6.4, 3.4)}" fill="${c.goldPale}"/>`)}<circle r="1.8" fill="${c.main}"/>`)).join('')}
    ${put(CLOTH / 2, 24, `${blank(c, -24, -7, 48, 15)}<path d="M0 7C-4 4 -4 -3 0 -7C4 -3 4 4 0 7Z" fill="${c.main}"/><path d="M-3 6C-9 5 -12 1 -12 -4C-7 -4 -3 0 -3 6ZM3 6C9 5 12 1 12 -4C7 -4 3 0 3 6Z" fill="${c.gold}"/><path d="M-20 0h4M16 0h4" stroke="${c.gold}" stroke-width="1.2" stroke-linecap="round"/>`)}`);

/** Turned wood, with a brass knob on both ends. */
function rod(c) {
  const half = (flip) => `<g transform="translate(${flip ? ROD - 4 : 4} 15)${flip ? ' scale(-1 1)' : ''}"><path d="M0 0C0 -5 3 -8.4 8 -8.4C12 -8.4 13.4 -5.4 13.4 -5.4V5.4C13.4 5.4 12 8.4 8 8.4C3 8.4 0 5 0 0Z" fill="url(#brass)"/><rect x="13" y="-10" width="4" height="20" rx="1.6" fill="url(#brass)"/><rect x="17" y="-7" width="7" height="14" fill="url(#wood)"/><rect x="23.4" y="-9" width="3.4" height="18" rx="1.4" fill="url(#brass)"/></g>`;
  return drawing(ROD, 30, `<defs><linearGradient id="wood" x1="0" x2="0" y1="0" y2="1">${stops([[0, darker(WOOD, 0.2)], [0.24, lighter(WOOD, 0.42)], [0.5, WOOD], [1, darker(WOOD, 0.62)]])}</linearGradient><linearGradient id="brass" x1="0" x2="0" y1="0" y2="1">${stops([[0, c.gold], [0.24, lighter(c.goldPale, 0.6)], [0.52, c.gold], [1, darker(c.goldDeep, 0.3)]])}</linearGradient></defs><rect x="28" y="8" width="${ROD - 56}" height="14" fill="url(#wood)"/>${half(false)}${half(true)}`);
}
/** The cloth that is still wound around the rod. */
const roll = (c) => drawing(CLOTH + 2, 40, `<defs>${buti(c)}${weave}<linearGradient id="round" x1="0" x2="0" y1="0" y2="1">${stops([[0, BLACK, 0.34], [0.16, '#fff', 0.1], [0.3, '#fff', 0.34], [0.5, BLACK, 0], [1, BLACK, 0.7]])}</linearGradient></defs><rect width="${CLOTH + 2}" height="40" fill="${c.main}"/><rect width="${CLOTH + 2}" height="40" fill="url(#buti)"/><path d="M2.6 0V40M${CLOTH - 0.6} 0V40" stroke="${c.gold}" stroke-width="2"/><rect width="${CLOTH + 2}" height="40" fill="url(#weave)"/><rect width="${CLOTH + 2}" height="40" fill="url(#round)"/>`);

export const scrollDrawings = (c) => ({ mount: mount(c), hem: hem(c), rod: rod(c), roll: roll(c) });

/** How thick the roll is that still holds `rest` units of cloth, around a rod 7 units thick. */
const thick = (rest) => Math.sqrt(49 + Math.max(0, rest) * 0.62);

export function drawScroll(ctx, t, env) {
  if (t < SCROLL.comes || t > SCROLL.clear + 60) return;
  const { art, colour: c, gift, high } = env;
  const long = Math.min(LONGEST, high * 0.487);
  const rest = high * 0.083;
  const air = high > 760 ? 17 : 11;
  const opened = part(t, SCROLL.open, SCROLL.read - SCROLL.open, easeInOutCubic);
  const near = part(t, SCROLL.close, SCROLL.covers - SCROLL.close, easeInOutCubic);
  const gone = part(t, SCROLL.covers + 40, SCROLL.clear - SCROLL.covers - 40, easeInOutCubic);
  const drop = lerp(-90, rest, 1 - (1 - clamp((t - SCROLL.comes) / 600, 0, 1)) ** 3) + sway(t, 3600) * 0.8;

  // Close up it is 1.56 times as large, and it hangs from above the picture to below it.
  const k = lerp(1, 1.56, near);
  const top = lerp(drop, -60, near);
  const whole = lerp(long, (high + 90) / k, near);
  const length = whole * opened * (1 - gone);
  const roller = thick(long * (1 - opened) + whole * gone);

  ctx.save();
  ctx.translate(195, top);
  ctx.scale(k, k);
  ctx.fillStyle = BLACK;
  if (near < 1) for (let i = 0; i < 4; i += 1) { ctx.globalAlpha = 0.07; ctx.fillRect(-CLOTH / 2 + 6 - i * 2, 4, CLOTH + i * 4, length + roller + 12 + i * 2.4); }
  ctx.globalAlpha = 1;

  if (length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-CLOTH / 2, 0, CLOTH, length);
    ctx.clip();
    for (let y = 0; y < length; y += REPEAT) art.put(ctx, 'mount', 0, y, { ay: 0 });
    art.put(ctx, 'hem', 0, 4, { ay: 0 });
    art.put(ctx, 'hem', 0, whole - 2, { ay: 0, turn: Math.PI });
    const alpha = 1 - part(t, SCROLL.close, 320);
    if (alpha > 0) {
      stack(ctx, [
        { text: 'Come and celebrate our wedding with us', face: TYPE.italic, size: 24, colour: c.ink, leading: 1.18, max: 206 },
        { names: gift.names, size: 46, colour: c.main, gap: air * 1.5 },
        ...(gift.day ? [
          { rule: c.gold, gap: air },
          { text: `${gift.day.weekday}, ${gift.day.text}`, face: TYPE.serif, size: 20.5, colour: c.ink, gap: air * 0.75, max: 214, lines: 1 },
        ] : []),
      ], { x: 0, y: 36, h: long - 70, max: 212, alpha });
    }
    // The paper is still a little bent where it leaves the roll.
    const bend = ctx.createLinearGradient(0, length - 26, 0, length);
    bend.addColorStop(0, 'rgba(43,21,12,0)');
    bend.addColorStop(1, 'rgba(43,21,12,.3)');
    ctx.fillStyle = bend;
    ctx.fillRect(-CLOTH / 2, length - 26, CLOTH, 26);
    ctx.restore();
  }
  const spool = (y, radius) => {
    art.put(ctx, 'rod', 0, y);
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(1, (radius * 2) / 40);
    art.put(ctx, 'roll', 0, 0);
    ctx.restore();
  };
  spool(length + roller * 0.7, roller);
  spool(0, 8.4);
  ctx.restore();
}
