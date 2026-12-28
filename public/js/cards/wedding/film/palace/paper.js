/**
 * Handmade paper, and what is printed on it.
 *
 *   paperDrawings(colour)     paper (390 x 900): behind the pages, on the poster, in the scroll and the tag
 *                             tag, tagShadow
 *   drawTag(ctx, t, env)      "Save the date" on a gold thread. It swings in, calms down, and is pulled up again
 */
import { drawing } from '../art.js';
import { between, chance, clamp, easeInOutCubic, easeOutCubic, part } from '../moves.js';
import { darker, grain, grainAll, put, r, soft, times } from './svg.js';
import { TYPE } from '../pages/type.js';
import { stack } from './words.js';

const [WIDE, HIGH] = [390, 900];

/** Fibres and a slightly uneven tone, so quiet that a text on it stays easy to read. */
function sheet(c) {
  const fibre = (i, salt) => { const [x, y, a] = [between(i, 0, WIDE, salt), between(i, 0, HIGH, salt + 1), between(i, 0, 6.28, salt + 2)]; const long = between(i, 6, 17, salt + 3); return `M${r(x)} ${r(y)}q${r(Math.cos(a) * long * 0.5 + between(i, -4, 4, salt + 4))} ${r(Math.sin(a) * long * 0.5)} ${r(Math.cos(a) * long)} ${r(Math.sin(a) * long)}`; };
  // Soft by a gradient, not by a filter: over all of the sheet a filter takes a phone half a second.
  const cloud = (i) => `<ellipse cx="${r(between(i, 0, WIDE, 51))}" cy="${r(between(i, 0, HIGH, 52))}" rx="${r(between(i, 60, 130, 53) + 52)}" ry="${r(between(i, 40, 110, 54) + 52)}" fill="url(#${chance(i, 55) < 0.5 ? 'dim' : 'light'})"/>`;
  const fades = (id, tone) => `<radialGradient id="${id}">${[[0, 0.25], [0.3, 0.23], [0.52, 0.16], [0.75, 0.06], [1, 0]].map(([at, alpha]) => `<stop offset="${at}" stop-color="${tone}" stop-opacity="${alpha}"/>`).join('')}</radialGradient>`;
  return drawing(WIDE, HIGH, `<defs>${fades('dim', c.paperEdge)}${fades('light', '#ffffff')}</defs><rect width="${WIDE}" height="${HIGH}" fill="${c.paper}"/>${times(22, cloud)}
    <path d="${times(80, (i) => fibre(i, 61))}" fill="none" stroke="${darker(c.paperEdge, 0.16)}" stroke-width=".5" stroke-linecap="round" opacity=".3"/><path d="${times(70, (i) => fibre(i, 71))}" fill="none" stroke="#fff" stroke-width=".7" stroke-linecap="round" opacity=".5"/>`,
  { grain: grainAll(darker(c.paperEdge, 0.3), 0.5, { f: 0.55, strong: 0.36, seed: 11 }) });
}

/* ---------------------------------------------------------------- the tag */
const TAG = { w: 154, h: 232, cut: 21, hole: 15 };
const outline = ({ w, h, cut }, inset = 0) => `M${cut + inset * 0.42} ${inset}H${r(w - cut - inset * 0.42)}L${w - inset} ${r(cut + inset * 0.42)}V${h - inset}H${inset}V${r(cut + inset * 0.42)}Z`;

function tag(c) {
  const { w, h, hole } = TAG;
  return drawing(w + 8, h + 8, `<defs>${grain('tooth', darker(c.paperEdge, 0.3), { f: 0.55, strong: 0.5, seed: 5 })}<linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="${c.paperEdge}" stop-opacity=".6"/></linearGradient></defs>
    ${put(4, 4, `<path d="${outline(TAG)}" transform="translate(1.4 1.8)" fill="${darker(c.paperEdge, 0.3)}"/><path d="${outline(TAG)}" fill="${c.paper}"/><path d="${outline(TAG)}" fill="url(#tooth)" opacity=".6"/><path d="${outline(TAG)}" fill="url(#sun)"/>
      <path d="${outline(TAG, 7)}" fill="none" stroke="${c.gold}" stroke-width="1.5"/><path d="${outline(TAG, 10.4)}" fill="none" stroke="${c.main}" stroke-width=".6" opacity=".7"/>
      ${[[16, h - 16], [w - 16, h - 16]].map(([x, y]) => `<path d="M${x} ${y - 4}L${x + 4} ${y}L${x} ${y + 4}L${x - 4} ${y}Z" fill="${c.gold}"/>`).join('')}
      <circle cx="${w / 2 + 0.7}" cy="${hole + 1}" r="7" fill="${darker(c.paperEdge, 0.4)}" opacity=".6"/><circle cx="${w / 2}" cy="${hole}" r="6.4" fill="${c.goldDeep}"/><circle cx="${w / 2 - 0.4}" cy="${hole - 0.4}" r="5.4" fill="${c.goldPale}"/><circle cx="${w / 2}" cy="${hole}" r="3.4" fill="#2b170e"/>`)}`, { sharp: 1.1 });
}

export function paperDrawings(c) {
  return {
    paper: sheet(c),
    tag: tag(c),
    tagShadow: drawing(TAG.w + 50, TAG.h + 50, `<defs>${soft('s', 7)}</defs><path d="${outline(TAG)}" transform="translate(25 25)" fill="#3b2412" filter="url(#s)"/>`, { sharp: 0.4 }),
  };
}

/** When it comes and when it goes (ms); where it hangs, from how high above the picture, and how far down. */
const [COMES, GOES] = [1700, 6350];
const [AT, PIVOT, DOWN] = [296, -150, 40];

export function drawTag(ctx, t, env) {
  if (t < COMES || t > GOES + 760) return;
  const { art, colour: c, gift } = env;
  const since = t - COMES;
  // Before it is pulled up it gives way a little, like everything on a thread.
  const gone = clamp((t - GOES) / 760, 0, 1);
  const lift = gone < 0.3 ? easeInOutCubic(gone / 0.3) * 9 : 9 - ((gone - 0.3) / 0.7) ** 2 * 420;
  const down = -330 * (1 - part(since, 0, 900, easeOutCubic)) + lift;
  const calm = Math.exp(-since / 1250);
  const swing = 0.17 * calm * Math.cos(since / 330) + Math.sin(since / 900) * 0.008 + (gone > 0.3 ? (gone - 0.3) * 0.08 : 0);
  const twist = 1 - 0.16 * Math.abs(Math.sin(since / 520 + 0.6)) * calm;
  ctx.save();
  ctx.translate(AT, PIVOT + down);
  ctx.rotate(swing);
  const top = DOWN - PIVOT;
  art.put(ctx, 'tagShadow', 17, top + TAG.h / 2 + 24, { alpha: 0.3 });
  ctx.strokeStyle = c.goldDeep;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, top + TAG.hole);
  ctx.stroke();
  ctx.strokeStyle = c.goldPale;
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.scale(twist, 1);
  art.put(ctx, 'tag', 0, top - 4, { ay: 0 });
  ctx.fillStyle = c.goldPale;
  ctx.fillRect(-0.8, top + 7, 1.6, TAG.hole - 7);
  const { day } = gift;
  stack(ctx, [
    { text: day ? 'SAVE THE DATE' : 'YOU ARE INVITED', face: TYPE.caps, size: 11.4, track: 2, colour: c.goldDeep, lines: 1 },
    ...(day ? [
      { text: day.month, face: TYPE.serif, size: 22, colour: c.ink, gap: 7, leading: 1.1, lines: 1 },
      { text: String(day.day), face: TYPE.caps, size: 60, colour: c.main, gap: 1, leading: 0.96 },
      { text: String(day.year), face: TYPE.caps, size: 15, track: 2.4, colour: c.ink, gap: -1, leading: 1.2 },
      { text: day.weekday, face: TYPE.italic, size: 18, colour: c.ink, gap: 1, leading: 1.1, lines: 1 },
    ] : []),
    { rule: c.gold, gap: day ? 7 : 12 },
    { names: gift.names, size: day ? 25 : 38, colour: c.main, gap: day ? 3 : 8 },
  ], { x: 0, y: top + 27, h: TAG.h - 43, max: TAG.w - 36 });
  ctx.restore();
}
