/**
 * Behind the doors: we walk up to them, they swing open, light falls out, and there is a page of handmade paper with
 * a gold line in the shape of an arch, a branch in flower with a bird on it, and leaves below. The doors stay
 * open at both edges. From then on only the branch, the bird and now and then a petal move.
 *
 *   insideDrawings(colour)
 *   drawInside(ctx, now, env)     now: ms since the guest has knocked. env has openingMs too: from when on the evening
 *                                 goes on behind the doors
 *   drawPetals(ctx, now, env)     what falls in front of it all, to the left and right of the text
 *   OPEN_MS                       when the doors are open enough for the text to come
 */
import { drawing } from '../art.js';
import { clamp, easeInOutCubic, easeOutCubic, falling, lerp, part, sway } from '../moves.js';
import { LIGHT, arch } from './facade.js';
import { LEAF, OPEN, drawLeaf } from './doors.js';
import { doorway, drawEvening } from './evening.js';
import { darker, leaf, lighter, mix, petal, put, r, ring, soft, times } from './svg.js';

export const OPEN_MS = 1300;
const [WALK, SWING, SWINGS] = [1000, 640, 1150];
const GREEN = '#5f7d3f';
const BARK = '#7a5a43';

/* ---------------------------------------------------------------- drawings */
const line = (c, path) => `<path d="${path(0)}" fill="none" stroke="${c.gold}" stroke-width="1.4"/><path d="${path(4.4)}" fill="none" stroke="${c.gold}" stroke-width=".6" opacity=".8"/>`;
const [SIDE, TOP] = [31, 122];
/** The upper and the lower end of the gold line; what is between them is as long as the picture asks for. */
const crown = (c) => drawing(390, 130, `${line(c, (d) => `M${SIDE + d} 130V${TOP}${arch(390 - 2 * (SIDE + d), 80 - d, 11, TOP, 195)}V130`)}${[SIDE + 2.2, 390 - SIDE - 2.2].map((x) => put(x, TOP + 1, `<path d="M0 -6L4 0L0 6L-4 0Z" fill="${c.paper}"/><path d="M0 -4.4L3 0L0 4.4L-3 0Z" fill="${c.gold}"/>`)).join('')}${put(195, 26, `<path d="M0 9C-3.6 6 -3.6 0 0 -5C3.6 0 3.6 6 0 9Z" fill="${c.main}"/><path d="M-2.4 8.6C-8 7.6 -10.6 3.6 -10.6 -1C-6 -1 -2.4 3 -2.4 8.6ZM2.4 8.6C8 7.6 10.6 3.6 10.6 -1C6 -1 2.4 3 2.4 8.6Z" fill="${c.gold}"/>`)}`);
const base = (c) => drawing(390, 40, line(c, (d) => `M${SIDE + d} 0V${14 - d * 0.4}A${14 - d * 0.4} ${14 - d * 0.4} 0 0 0 ${SIDE + 14 + d * 0.6} ${28 - d}H${390 - SIDE - 14 - d * 0.6}A${14 - d * 0.4} ${14 - d * 0.4} 0 0 0 ${390 - SIDE - d} ${14 - d * 0.4}V0`));

/** A champa flower: five petals that overlap like a pinwheel, with a warm heart. */
function champa(c, size) {
  const k = size / 14;
  const blush = mix('#fffaf0', c.flowers[0], 0.42);
  return `<g transform="scale(${r(k)})"><g transform="translate(1.6 2.2)" opacity=".16">${ring(5, () => `<path d="${petal(14.4, 11)}" fill="#35150f"/>`)}</g>${ring(5, () => `<path d="M0 0C6.4 -2.4 9 -9.4 4.6 -14.2C.4 -16 -4 -12.4 -4 -7.4C-3.8 -4 -2 -1.6 0 0Z" fill="#fffaf0" stroke="${blush}" stroke-width=".5"/><path d="M0 0C6.4 -2.4 9 -9.4 4.6 -14.2C6 -9.4 4 -4.6 0 0Z" fill="${blush}"/>`)}<circle r="4.4" fill="#f3c04b" opacity=".75"/><circle r="2.2" fill="#e08a2c"/></g>`;
}
const blade = (long, wide, tone) => `<path d="${leaf(long, wide)}" fill="${tone}"/><path d="M0 0C${r(wide * 0.8)} ${r(-long * 0.22)} ${r(wide * 0.5)} ${r(-long * 0.7)} 0 ${-long}Z" fill="${darker(tone, 0.16)}"/><path d="M0 -1V${r(-long * 0.94)}" stroke="${lighter(tone, 0.5)}" stroke-width=".7"/>${times(5, (i) => `<path d="M0 ${r(-long * (0.16 + i * 0.14))}l${r(wide * 0.3)} ${r(-long * 0.09)}M0 ${r(-long * (0.16 + i * 0.14))}l${r(-wide * 0.3)} ${r(-long * 0.09)}" stroke="${lighter(tone, 0.28)}" stroke-width=".35"/>`)}`;

/** It grows in from the right edge, at (170, 100) of the drawing, and reaches to the left over the arch. */
function branch(c) {
  const wood = (path, w) => `<path d="${path}" fill="none" stroke="${darker(BARK, 0.3)}" stroke-width="${w}" stroke-linecap="round"/><path d="${path}" fill="none" stroke="${lighter(BARK, 0.2)}" stroke-width="${r(w * 0.4)}" stroke-linecap="round" transform="translate(-.5 -.8)"/>`;
  const blush = mix('#fffaf0', c.flowers[0], 0.42);
  const bud = (x, y, size, turn, tone) => put(x, y, `<path d="M0 0C${r(size * 0.5)} ${r(-size * 0.6)} ${r(size * 0.4)} ${r(-size * 1.5)} 0 ${-size * 2}C${r(-size * 0.4)} ${r(-size * 1.5)} ${r(-size * 0.5)} ${r(-size * 0.6)} 0 0Z" fill="${tone}" stroke="${mix('#e9d3bd', c.flowers[0], 0.3)}" stroke-width=".5"/>`, { turn });
  const behind = [[128, 66, 27, 10, -24], [118, 60, 26, 9, 168], [96, 53, 27, 10, 12], [84, 51, 25, 9, 196], [52, 54, 27, 9, -58], [146, 80, 27, 9, 14], [148, 82, 24, 9, 158]];
  const front = [[40, 58, 24, 8, -104], [42, 58, 22, 8, -140], [160, 92, 24, 9, 178], [138, 72, 22, 8, 40]];
  return drawing(174, 140, `${behind.map(([x, y, long, wide, turn], i) => put(x, y, blade(long, wide, i % 2 ? darker(GREEN, 0.2) : GREEN), { turn })).join('')}
    ${wood('M176 104C156 86 136 70 110 58C90 50 64 50 40 58', 4.4)}${wood('M118 61C112 48 106 40 96 34', 2.2)}${wood('M146 78C152 68 154 58 152 46', 2.4)}
    ${front.map(([x, y, long, wide, turn], i) => put(x, y, blade(long, wide, i % 2 ? GREEN : lighter(GREEN, 0.16)), { turn })).join('')}
    ${bud(94, 33, 6, -30, '#fffaf0')}${bud(90, 36, 5, -76, blush)}${bud(36, 59, 6, -88, blush)}${bud(100, 31, 5, 8, '#fffaf0')}
    ${put(151, 38, champa(c, 13.6), { turn: 20 })}${put(134, 50, champa(c, 12), { turn: 50 })}${put(156, 62, champa(c, 12.6), { turn: -14 })}${put(116, 76, champa(c, 11.4), { turn: 34 })}${put(163, 106, champa(c, 11), { turn: 4 })}`, { sharp: 1.15 });
}

/** A small bird, as in an old miniature. Its feet are at (24, 37); the head is a drawing of its own and can turn. */
const bird = (c) => drawing(46, 40, `<path d="M29 25C36 28 41 32 45 38C39 37 32 34 26 30Z" fill="${c.deep}"/><path d="M28 24C35 26 41 29 44.6 34C38 33 32 31 27 28Z" fill="${c.main}"/><path d="M10 17C10 26 16 32.4 24 32C31 31.6 34 27 31 22C28 16.6 20 12.6 14 12.4Z" fill="${lighter(c.soft, 0.3)}"/><path d="M14 27C17 31 21 32.4 25 32C29.6 31.6 32.6 29.6 32.4 26C28 28.6 20 29.6 14 27Z" fill="${c.flowers[1]}" opacity=".75"/><path d="M15 14.6C22 13 30 18.4 34.6 27C27.6 28.4 18.6 25.4 15 14.6Z" fill="${c.main}"/><path d="M17 17.6C23 17.6 28.6 21.4 32.4 26.4M18.4 20.6C22.6 21 26.8 23.4 30 26.8" fill="none" stroke="${c.goldPale}" stroke-width=".7"/><path d="M22 32L22.6 37M26 32L26.2 37M20.6 37.2H24.6M24.4 37.2H28.2" stroke="${darker(BARK, 0.4)}" stroke-width="1" stroke-linecap="round"/>`, { sharp: 1.3 });
const head = (c) => drawing(26, 20, `<path d="M8 9.6L.8 11.8L8.4 13.2Z" fill="${c.goldDeep}"/><path d="M7.4 11C7.4 6 11.4 2.8 15.6 3.6C20.4 4.4 22.6 9 21.4 13.6C20.4 17.6 15 19.4 11.4 17.4C8.6 16 7.4 13.6 7.4 11Z" fill="${c.main}"/><path d="M15 4C17 .8 20 .2 22.6 .8C20.6 2 19.6 4 19.4 6.4Z" fill="${c.main}"/><path d="M8 13.4C9 17 13 19 16.6 17.6C14 16.6 11 15 8 13.4Z" fill="${lighter(c.soft, 0.3)}"/><circle cx="12" cy="9.6" r="2.2" fill="#fffaf0"/><circle cx="11.7" cy="9.7" r="1.35" fill="#2a1712"/><circle cx="11.2" cy="9.2" r=".45" fill="#fff"/>`, { sharp: 1.3 });

/** Broad leaves and a few small flowers, from the lower left corner. */
function below(c) {
  const tone = (i) => [GREEN, darker(GREEN, 0.22), lighter(GREEN, 0.18), mix(GREEN, '#a9bd5e', 0.5)][i % 4];
  const leaves = [[92, 26, 2], [80, 24, 24], [66, 21, 44], [54, 18, 62], [44, 15, 80]];
  return drawing(110, 110, `${leaves.map(([long, wide, turn], i) => put(6 + i * 2, 112, blade(long, wide, tone(i)), { turn })).join('')}${put(38, 92, champa(c, 11), { turn: 10 })}${put(58, 101, champa(c, 9), { turn: 44 })}${put(22, 78, champa(c, 9), { turn: -20 })}`);
}

export function insideDrawings(c) {
  return {
    crown: crown(c), base: base(c), branch: branch(c), bird: bird(c), head: head(c), below: below(c),
    beam: drawing(200, 200, `<defs>${soft('s', 2)}<radialGradient id="g"><stop offset="0" stop-color="#fffdf2"/><stop offset=".35" stop-color="${LIGHT.bright}" stop-opacity=".85"/><stop offset=".7" stop-color="${LIGHT.warm}" stop-opacity=".3"/><stop offset="1" stop-color="${LIGHT.warm}" stop-opacity="0"/></radialGradient></defs><rect width="200" height="200" fill="url(#g)"/>`, { sharp: 0.4 }),
  };
}

/* ---------------------------------------------------------------- the page */
function drawPaper(ctx, now, env) {
  const { art, high, colour: c } = env;
  art.put(ctx, 'paper', 0, 0, { ax: 0, ay: 0 });
  ctx.fillStyle = c.gold;
  for (const x of [SIDE - 0.7, 390 - SIDE - 0.7]) ctx.fillRect(x, 129, 1.4, high - 129 - 50);
  ctx.globalAlpha *= 0.8;
  for (const x of [SIDE + 4.1, 390 - SIDE - 4.7]) ctx.fillRect(x, 129, 0.6, high - 129 - 50);
  ctx.globalAlpha /= 0.8;
  art.put(ctx, 'crown', 0, 0, { ax: 0, ay: 0 });
  art.put(ctx, 'base', 0, high - 51, { ax: 0, ay: 0 });
  const still = env.still ? 0 : 1;
  art.put(ctx, 'below', 14, high, { ax: 0, ay: 1, turn: sway(now, 6400) * 0.012 * still, w: 88 });
  art.put(ctx, 'below', 376, high, { ax: 0, ay: 1, turn: sway(now, 6900, 0.4) * 0.012 * still, w: 80, flip: true });

  // The branch turns around the place where it comes in; the bird sits on it and looks about.
  ctx.save();
  ctx.translate(394, 86);
  ctx.rotate(sway(now, 7200) * 0.014 * still);
  art.put(ctx, 'branch', 0, 0, { ax: 170 / 174, ay: 100 / 140 });
  const beat = (now / 1000) % 7.4;
  const looks = still && beat > 4.6 && beat < 6.1;
  const hop = still && beat > 6.9 ? Math.sin(((beat - 6.9) / 0.5) * Math.PI) * 1.6 : 0;
  ctx.translate(-98, -47.6 - hop);
  art.put(ctx, 'bird', 0, 0, { ax: 24 / 46, ay: 37 / 40 });
  art.put(ctx, 'head', looks ? -8.4 : -10.6, -23.6, { ax: 0.55, ay: 0.6, flip: looks, turn: still * sway(now, 1900) * 0.05 });
  ctx.restore();
}

/** The page behind the doors, the light in the gap between them, and the two leaves. */
function drawDoors(ctx, now, env, near, open) {
  const { art, high } = env;
  const mid = high / 2;
  if (open > 0) {
    ctx.save();
    ctx.fillStyle = env.colour.paper;
    ctx.fillRect(0, 0, 390, high);
    const closer = lerp(0.93, 1, part(now, SWING, SWINGS + 300, easeOutCubic));
    if (closer < 1) { ctx.translate(195, mid); ctx.scale(closer, closer); ctx.translate(-195, -mid); }
    drawPaper(ctx, now, env);
    ctx.restore();
    // At first there is only light in the gap.
    const light = 1 - part(now, SWING + 260, 900, easeInOutCubic);
    if (light > 0) { ctx.globalAlpha = light; ctx.fillStyle = LIGHT.bright; ctx.fillRect(0, 0, 390, high); ctx.globalAlpha = 1; }
  }
  if (open >= 1) return;
  const { x, floor, w } = doorway(high, near);
  const hidden = (w / 2) * (LEAF.behind / (1 - LEAF.behind)); // the part of a leaf that is behind the stone
  const [left, wide] = [lerp(x - w / 2 - hidden, 0, open), lerp(w + 2 * hidden, 390, open)];
  const [down, tall] = [lerp(floor, mid + OPEN.reach, open), lerp(1, (OPEN.reach * 2) / LEAF.h, open)];
  for (const side of [-1, 1]) drawLeaf(ctx, art, { side, x: side < 0 ? left : left + wide, y: down, w: wide / 2, turn: open * OPEN.turn, mid, dim: open, tall });
}

export function drawInside(ctx, now, env) {
  const { art, high } = env;
  const mid = high / 2;
  const near = part(now, 0, WALK, (p) => (1 - Math.cos(Math.PI * p)) / 2); // gently: we walk, we aren't thrown at the doors
  const open = part(now, SWING, SWINGS, easeInOutCubic);
  const doors = () => drawDoors(ctx, now, env, near, open);
  if (near < 1) drawEvening(ctx, env.openingMs + now, env, near, doors); else doors();
  const settled = clamp((open - 0.9) / 0.1, 0, 1);
  if (settled > 0) {
    for (const flip of [false, true]) {
      const shade = ctx.createLinearGradient(flip ? 368 : 22, 0, flip ? 356 : 34, 0);
      shade.addColorStop(0, `rgba(60,32,16,${(0.3 * settled).toFixed(3)})`);
      shade.addColorStop(1, 'rgba(60,32,16,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(flip ? 356 : 0, 0, 34, high);
      art.put(ctx, 'ajar', flip ? 390 : 0, mid, { ax: 0, alpha: settled, flip });
    }
  }
  const glow = Math.sin(clamp((now - SWING) / 1000, 0, 1) * Math.PI);
  if (glow > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; art.put(ctx, 'beam', 195, high * 0.52, { w: 760, alpha: glow * 0.5 }); ctx.restore(); }
}

/** Beside the text, along the open doors: a petal on a word would look like a blot. */
const LANES = [{ wide: [26, 34], salt: 60 }, { wide: [355, 363], salt: 70 }];

export function drawPetals(ctx, now, env) {
  if (env.still) return;
  const shown = part(now, 2600, 1500);
  for (const lane of LANES) for (const f of falling(now, { ...lane, n: 2, high: env.high, ms: [19000, 25000], drift: 5, margin: 280 })) env.art.put(ctx, `petal${f.i}`, f.x, f.y, { turn: f.turn, w: 10 * f.size, alpha: shown * 0.95 });
}
