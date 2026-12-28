/**
 * In front of the palace at dusk: we stand in a dark pavilion and look out over the water. The windows are lit one
 * after the other, then the strings of lights, then the names stand in the sky. From then on it only breathes.
 *
 *   eveningDrawings(colour)
 *   drawEvening(ctx, t, env, near, doors)
 *       t        ms of the opening
 *       near     how close we have come to the doors, 0..1
 *       doors    draws them from close by, in the units of the picture; called once they are large in it
 *   doorway(high, near)       where the doors are then: { x, floor, w, k }: middle, threshold, width, enlargement
 */
import { drawing } from '../art.js';
import { between, chance, clamp, falling, lerp, part, sway } from '../moves.js';
import { SCROLL } from './scroll.js';
import { LIGHT, PORTAL, WINDOWS, arch, facade, inTheAir, litDrawings, middle, opening, stoneGrain, tones } from './facade.js';
import { doorDrawings } from './doors.js';
import { blooms, darker, leaf, lighter, lobes, mix, petal, put, r, ring, rope, sag, soft, times } from './svg.js';
import { stack } from './words.js';

const BEGIN = SCROLL.covers;
const FLOOR = 122; // the threshold is so far above the lower edge
const WATER = 13; // and the water begins so far below it

/* ---------------------------------------------------------------- drawings */
/** The pavilion we stand in: painted plaster, nearly dark, around a scalloped arch. The left half; it is put twice. */
function frame(c) {
  const [night] = c.sky;
  const wall = mix(c.deep, night, 0.42);
  const lit = mix(c.main, night, 0.16);
  const way = (grow) => `M${24 - grow} 360V152${arch(342 + 2 * grow, 102 + grow, 11, 152, 195)}V360`; // past the edge: there no outline may end
  const vine = `<path d="M34 26C62 22 82 34 104 24S142 14 176 20M34 26C26 40 22 60 20 84" fill="none" stroke="${c.gold}" stroke-width="1" opacity=".8"/>`;
  const sprays = [[52, 24, 40], [70, 27, 150], [88, 31, 60], [110, 21, 160], [130, 17, 40], [152, 16, 150], [27, 44, 200], [22, 64, -20]].map(([x, y, turn]) => put(x, y, `<path d="${leaf(9, 4)}" fill="${c.gold}" opacity=".75"/>`, { turn })).join('');
  const flower = (x, y, k) => put(x, y, `${ring(8, () => `<path d="${petal(11, 6)}" fill="${c.goldPale}"/><path d="${petal(8, 3.6)}" fill="${lit}"/>`)}<circle r="2.4" fill="${c.gold}"/>`, { k });
  return drawing(198, 340, `<path fill-rule="evenodd" d="M0 0H390V360H0Z${way(0)}Z" fill="${wall}"/><path fill-rule="evenodd" d="${way(7)}Z${way(0)}Z" fill="${lit}"/><path d="${way(0)}" fill="none" stroke="${c.goldPale}" stroke-width="1.6"/><path d="${way(7)}" fill="none" stroke="${c.gold}" stroke-width="1"/><path d="${way(10.4)}" fill="none" stroke="${c.gold}" stroke-width=".5" opacity=".7"/>
    ${vine}${sprays}${flower(34, 26, 1.25)}${flower(104, 24, 0.72)}${flower(176, 20, 0.8)}<path d="M0 5.4H390" stroke="${c.gold}" stroke-width="1.2"/><path d="M0 8.6H390" stroke="${c.gold}" stroke-width=".5"/>`);
}
/** The foot of its columns: a collar of lotus petals, a round moulding, a block with a flower. */
function foot(c) {
  const [night] = c.sky;
  const [wall, lit] = [mix(c.deep, night, 0.42), mix(c.main, night, 0.16)];
  const petals = times(5, (i) => put(3 + i * 6.2, 17, `<path d="${leaf(14, 8)}" fill="${i % 2 ? lit : mix(lit, c.bright, 0.4)}" stroke="${c.gold}" stroke-width=".6"/>`));
  return drawing(44, 104, `${petals}<path d="M0 17H31C36 17 36 25 31 25H0Z" fill="${lit}"/><path d="M0 18H31.6" stroke="${c.goldPale}" stroke-width="1.1"/><path d="M0 25H36V104H0Z" fill="${wall}"/><path d="M36 25H41V104H36Z" fill="${lit}"/><path d="M0 25.6H41M0 30H36" stroke="${c.gold}" stroke-width="1.1"/><path d="M0 95H36" stroke="${c.gold}" stroke-width="1.1"/><path d="M5 36H31V89H5Z" fill="none" stroke="${c.gold}" stroke-width=".7" opacity=".8"/>${put(18, 62.5, `${ring(8, () => `<path d="${petal(11, 6)}" fill="${c.goldPale}"/><path d="${petal(8, 3.6)}" fill="${lit}"/>`)}<circle r="2.4" fill="${c.gold}"/>`)}`);
}
/** A brass lamp on a chain, lit. It hangs from (15, 0). */
const lantern = (c) => drawing(30, 92, `<defs><radialGradient id="halo"><stop offset="0" stop-color="${LIGHT.bright}" stop-opacity=".85"/><stop offset=".4" stop-color="${LIGHT.warm}" stop-opacity=".32"/><stop offset="1" stop-color="${LIGHT.warm}" stop-opacity="0"/></radialGradient></defs><path d="M15 0V54" stroke="${c.goldDeep}" stroke-width="1.6" stroke-dasharray="2.4 1.2"/><circle cx="15" cy="68" r="15" fill="url(#halo)"/><path d="M15 50C20 52 22 56 22.4 59H7.6C8 56 10 52 15 50Z" fill="${c.gold}"/><path d="M8.6 59H21.4L19.4 76H10.6Z" fill="${LIGHT.warm}"/><path d="M12 59H18L17 76H13Z" fill="${LIGHT.bright}"/><path d="M8.6 59L10.6 76M21.4 59L19.4 76M13 59L13.8 76M17 59L16.2 76" stroke="${c.goldDeep}" stroke-width=".9"/><path d="M6.6 58.4H23.4M9.4 76.4H20.6" stroke="${c.goldPale}" stroke-width="1.8" stroke-linecap="round"/><path d="M11 77.6H19L15 85Z" fill="${c.gold}"/><circle cx="15" cy="87" r="1.9" fill="${c.goldPale}"/>`);

/** Marigolds over the doorway, and steps and pots in front of it. */
const toran = (c) => drawing(74, 60, `<defs>${blooms(c)}</defs>${times(9, (i) => put(5 + i * 8, 4 + Math.sin((i / 8) * Math.PI) * 6, `<path d="${leaf(11, 5)}" fill="${i % 2 ? '#4f6d33' : '#6d8a3c'}"/>`, { turn: 180 }))}${rope(sag(3, 3, 71, 3, 7), { of: ['m0', 'm1', 'm0'], size: 2.9, step: 3.7 })}${[[4, 50], [70, 50]].map(([x, y]) => rope(sag(x, 4, x, y, 0), { of: ['m0', 'm0', 'm1'], size: 2.6, step: 4.2 }) + put(x, y + 4, `<path d="${lobes(6, 2.6, 0.6)}" fill="${c.goldPale}"/>`)).join('')}`, { sharp: 3 });
function terrace(c, p) {
  const pot = (x, k, green) => put(x, 12.4 - 8.6 * k, `${[-78, 78, -52, 52, -26, 26, 0].map((turn, i) => put(0, 0, `<path d="${leaf(17 + i * 0.8, 6.4)}" fill="${i % 2 ? green : darker(green, 0.26)}"/><path d="M0 -3V-15" stroke="${lighter(green, 0.3)}" stroke-width=".5"/>`, { turn })).join('')}<path d="M-6 -2H6L4.6 8.6H-4.6Z" fill="${c.gold}"/><path d="M1 -2H6L4.6 8.6H1Z" fill="${c.goldDeep}"/><path d="M-7 -3H7V-.6H-7Z" fill="${c.goldPale}"/>`, { k });
  const flame = (x) => put(x, 12, `<path d="M-1 0V-18H1V0Z" fill="${c.goldDeep}"/><path d="M-5 0H5L3 -2.4H-3Z" fill="${c.gold}"/><path d="M-4.4 -18H4.4L2.4 -15H-2.4Z" fill="${c.goldPale}"/><path d="M0 -26C2 -23 1.8 -20 0 -18.4C-1.8 -20 -2 -23 0 -26Z" fill="#fff3c2"/>`);
  return drawing(390, 44, `<g transform="translate(195 24)"><path d="M-195 0H195V13H-195Z" fill="${p.stone}"/><path d="M-195 0H195V2H-195Z" fill="${p.pale}"/><path d="M-195 11H195V13H-195Z" fill="${p.shade}"/><path d="M-30 -1H30V3H-30Z" fill="${p.pale}"/><path d="M-36 3H36V7.4H-36Z" fill="${p.light}"/><path d="M-42 7.4H42V13H-42Z" fill="${p.pale}"/><path d="M-30 3H30M-36 7.4H36" stroke="${p.shade}" stroke-width=".7"/><path d="M-13 -1H13L18 13H-18Z" fill="${c.main}"/><path d="M-11.4 -1L-16 13M11.4 -1L16 13" stroke="${c.goldPale}" stroke-width=".8"/>
    ${[-50, 50, -126, 126].map((x, i) => pot(x, i < 2 ? 1 : 0.86, '#5f7f45')).join('')}${[-62, 62, -100, 100, -160, 160].map(flame).join('')}</g>`, { sharp: 1.8 });
}
/** The palace upside down in the water: dark, soft, drawn out. */
function mirrored(c, p) {
  const lights = WINDOWS.map(({ name, x, y }) => { const [w, h] = { arcadeLit: [15, 40], jaliLit: [10, 22], bayLit: [52, 16], hallLit: [46, 28], towerLit: [26, 16], nestLit: [32, 18], kioskLit: [20, 16] }[name]; return `<rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" fill="${LIGHT.warm}"/>`; }).join('');
  return drawing(390, 150, `<defs><filter id="wet" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.1 3"/></filter><linearGradient id="deep" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${c.sky[0]}" stop-opacity=".25"/><stop offset="1" stop-color="${c.sky[0]}" stop-opacity=".9"/></linearGradient></defs><g transform="translate(195 0) scale(1 -.5)" filter="url(#wet)">${facade(p)}<rect x="-22" y="-96" width="44" height="96" fill="#8a4f28"/><rect x="-18" y="-60" width="15" height="54" fill="${c.main}"/><rect x="3" y="-60" width="15" height="54" fill="${c.main}"/></g><rect width="390" height="150" fill="url(#deep)"/><g transform="translate(195 0) scale(1 -.5)" filter="url(#wet)" opacity=".62">${lights}</g>`, { sharp: 0.7 });
}
/** A small lamp in a leaf bowl, afloat, with its light under it. */
const floating = (c) => drawing(30, 44, `<defs><radialGradient id="halo"><stop offset="0" stop-color="${LIGHT.warm}" stop-opacity=".75"/><stop offset="1" stop-color="${LIGHT.warm}" stop-opacity="0"/></radialGradient><linearGradient id="trail" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${LIGHT.warm}" stop-opacity=".7"/><stop offset="1" stop-color="${LIGHT.warm}" stop-opacity="0"/></linearGradient></defs><circle cx="15" cy="15" r="14" fill="url(#halo)"/><path d="M13 21H17L16.2 43H13.8Z" fill="url(#trail)"/><ellipse cx="15" cy="20.4" rx="9" ry="3" fill="#3e5a2e"/><path d="M6.6 18.4Q15 23.6 23.4 18.4Q22 22.4 15 22.6Q8 22.4 6.6 18.4Z" fill="#6d8a3c"/>${[9.6, 12.4, 17.6, 20.4].map((x, i) => `<circle cx="${x}" cy="18.8" r="1.7" fill="${c.flowers[i % 2]}"/>`).join('')}<path d="M12.6 18.4H17.4L16.4 20.6H13.6Z" fill="#b5653a"/><path d="M15 9C17 12.4 16.8 15.8 15 17.6C13.2 15.8 13 12.4 15 9Z" fill="${LIGHT.bright}"/>`);
const cloud = (c) => drawing(210, 34, `<defs>${soft('s', 3.4)}</defs><g filter="url(#s)" fill="${mix(c.sky[2], c.sky[3], 0.4)}"><path d="M14 19C50 12 74 17 104 13S168 13 196 18C168 21 140 19 108 22S46 22 14 19Z"/><path d="M60 13C86 7 112 9 134 11C112 14 84 15 60 13Z" opacity=".8"/></g>`, { sharp: 0.6 });

export function eveningDrawings(c) {
  const p = tones(c);
  return {
    palace: drawing(360, 304, `<g transform="translate(180 300)">${inTheAir(p, facade(p))}</g>`, { grain: stoneGrain(p) }),
    middle: drawing(96, 304, `<g transform="translate(48 300)">${inTheAir(p, middle(p), { x: -48, w: 96 })}</g>`, { sharp: 3, grain: stoneGrain(p) }),
    ...litDrawings(c),
    ...doorDrawings(c),
    frame: frame(c), foot: foot(c), lantern: lantern(c), toran: toran(c), terrace: terrace(c, p), mirrored: mirrored(c, p), floating: floating(c), cloud: cloud(c),
    glow: drawing(80, 80, `<defs><radialGradient id="g"><stop offset="0" stop-color="${LIGHT.warm}" stop-opacity=".8"/><stop offset=".5" stop-color="${LIGHT.warm}" stop-opacity=".22"/><stop offset="1" stop-color="${LIGHT.warm}" stop-opacity="0"/></radialGradient></defs><rect width="80" height="80" fill="url(#g)"/>`, { sharp: 0.5 }),
  };
}

/* ---------------------------------------------------------------- the scene */
/** Once the doorway is so wide in the picture, the doors are drawn as what they are from close by. */
const CLOSE = 170;
const WAY = opening(PORTAL.w, PORTAL.high, PORTAL.rise, 11);
export function doorway(high, near = 0) {
  // At the end the doors fill the picture: as wide as it is, and from the floor to where the arch begins as high.
  const whole = Math.max(390 / PORTAL.w, (high + 16) / PORTAL.high);
  const k = Math.exp(Math.log(whole) * near);
  return { x: 195, floor: lerp(high - FLOOR, high + 14, near ** 1.4), w: PORTAL.w * k, k };
}

/** When each window is lit: from below to above, not in rows, and never two at once. */
const LIT = WINDOWS.map((w, i) => ({ ...w, at: BEGIN + 620 + -w.y * 7.4 + between(i, 0, 520, 3) }));

/** Strings of lights from the dome to the towers and on to the frame: [x, y] from the middle of the threshold. */
const STRINGS = [[-30, -206, -149, -196, 26], [30, -206, 149, -196, 26], [-149, -196, -176, -238, 10], [149, -196, 176, -238, 10], [-128, -142, -41, -142, 9], [41, -142, 128, -142, 9]]
  .map(([x0, y0, x1, y1, deep]) => { const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 6.4); return Array.from({ length: n + 1 }, (_, i) => sag(x0, y0, x1, y1, deep)(i / n)); });

function drawSky(ctx, t, env) {
  const { colour: c, high } = env;
  const horizon = high - FLOOR + 4;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  c.sky.forEach((colour, i) => sky.addColorStop([0, 0.42, 0.78, 1][i], colour));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 390, horizon + 40);
  env.art.put(ctx, 'cloud', 92 + ((t / 260) % 40), high - 372, { alpha: 0.55 });
  env.art.put(ctx, 'cloud', 318 - ((t / 330) % 30), high - 322, { alpha: 0.42, w: 170, flip: true });
  ctx.fillStyle = '#fff8e8';
  for (let i = 0; i < 44; i += 1) {
    const y = between(i, 30, Math.max(200, high - 420), 5);
    ctx.globalAlpha = clamp((t - BEGIN - 900 - i * 26) / 500, 0, 1) * (0.62 + 0.38 * sway(t, between(i, 1700, 3600, 6), chance(i, 7))) * (1 - (y / high) * 0.9);
    const size = between(i, 0.5, 1.4, 8);
    ctx.beginPath();
    ctx.arc(between(i, 34, 356, 9), y, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWater(ctx, t, env) {
  const { colour: c, high, art } = env;
  const top = high - FLOOR + WATER;
  const deep = ctx.createLinearGradient(0, top, 0, high);
  deep.addColorStop(0, mix(c.sky[2], c.sky[1], 0.45));
  deep.addColorStop(1, darker(c.sky[0], 0.25));
  ctx.fillStyle = deep;
  ctx.fillRect(0, top, 390, high - top);
  art.put(ctx, 'mirrored', 195, top, { ay: 0, alpha: clamp((t - BEGIN - 900) / 1400, 0.45, 1) });
  // Ripples: thin bright and dark lines that run to and fro, wider the nearer they are.
  for (let i = 0; i < 26; i += 1) {
    const p = i / 25;
    const y = top + 3 + p ** 1.35 * (high - top - 6);
    const wide = lerp(16, 74, p) * between(i, 0.6, 1.3, 11);
    const x = between(i, 26, 364, 12) + sway(t, between(i, 4200, 7600, 13), chance(i, 14)) * lerp(5, 15, p);
    ctx.globalAlpha = 0.16 + 0.12 * sway(t, between(i, 2100, 3900, 15), chance(i, 16));
    ctx.fillStyle = i % 3 ? c.sky[3] : darker(c.sky[0], 0.3);
    ctx.beginPath();
    ctx.ellipse(x, y, wide / 2, lerp(0.5, 1.2, p), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i += 1) {
    const [x, y, w] = [[74, 40, 19], [312, 33, 17], [262, 62, 24], [118, 74, 26], [342, 84, 28]][i];
    art.put(ctx, 'floating', x + sway(t, 9000, i * 0.23) * 5, top + y + sway(t, 3100, i * 0.31) * 0.8, { w, ay: 0.45, turn: sway(t, 3700, i * 0.4) * 0.04, alpha: clamp((t - BEGIN - 1500 - i * 160) / 500, 0, 1) });
  }
}

function drawLights(ctx, t, on) {
  const left = clamp((t - on) / 900, 0, 1);
  if (left <= 0) return;
  STRINGS.forEach((points, k) => {
    const shown = Math.ceil(points.length * left);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#3a1c18';
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.stroke();
    points.slice(0, shown).forEach(([x, y], i) => {
      ctx.globalAlpha = 0.72 + 0.28 * sway(t, between(i, 900, 2600, 21 + k), chance(i, 23 + k));
      ctx.fillStyle = LIGHT.warm;
      ctx.beginPath();
      ctx.arc(x, y + 1, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbe8';
      ctx.beginPath();
      ctx.arc(x, y + 1, 0.85, 0, Math.PI * 2);
      ctx.fill();
    });
  });
  ctx.globalAlpha = 1;
}

export function drawEvening(ctx, t, env, near = 0, doors = null) {
  const { art, high, colour: c, gift } = env;
  const { x, floor, w, k } = doorway(high, near);
  const threshold = high - FLOOR;
  ctx.save();
  if (near > 0) { ctx.translate(x, floor); ctx.scale(k, k); ctx.translate(-195, -threshold); }
  if (near < 0.97) {
    drawSky(ctx, t, env);
    drawWater(ctx, t, env);
  }
  ctx.save();
  ctx.translate(195, threshold);
  art.put(ctx, 'palace', 0, 0, { ay: 300 / 304 });
  if (near > 0) art.put(ctx, 'middle', 0, 0, { ay: 300 / 304, alpha: clamp(near / 0.1, 0, 1) });
  for (let i = 0; i < LIT.length; i += 1) {
    const { name, x: wx, y: wy, at } = LIT[i];
    if ((Math.abs(wx) - 28) * k > 195) continue; // out of the picture
    // A lamp that is lit flares up, dips and then burns quietly.
    const p = clamp((t - at) / 420, 0, 1);
    const alpha = p < 1 ? (p < 0.4 ? p * 2.5 : 1 - Math.sin(((p - 0.4) / 0.6) * Math.PI) * 0.45) : 0.95 + 0.05 * sway(t, between(i, 1300, 2900, 25), chance(i, 26));
    if (alpha > 0) art.put(ctx, name, wx, wy, { ay: 1, alpha });
  }
  if (w < CLOSE) {
    art.put(ctx, 'door', 0, 0, { ay: 1 });
  } else { // behind the arch, and behind the garland that hangs from it
    ctx.save();
    ctx.clip(new Path2D(WAY));
    ctx.scale(1 / k, 1 / k);
    ctx.translate(-x, -floor);
    doors();
    ctx.restore();
  }
  art.put(ctx, 'glow', 0, -40, { w: 150, alpha: 0.26 * part(t, BEGIN + 1500, 1200) });
  art.put(ctx, 'toran', 0, -104, { ay: 0 });
  drawLights(ctx, t, BEGIN + 1700);
  art.put(ctx, 'terrace', 0, 0, { ay: 24 / 44 });
  ctx.restore();

  // Petals fall behind the names, and none in the colour of the letters: every one of them stays as it is.
  const shown = env.still ? 0 : part(t, BEGIN + 1100, 900) * clamp(1 - near / 0.13, 0, 1);
  if (shown > 0) for (const f of falling(t, { n: 14, high, wide: [30, 360], salt: 40 })) art.put(ctx, `petal${f.i % 2}`, f.x, f.y, { turn: f.turn, w: 9 * f.size, alpha: shown });

  // Between the lanterns and the highest dome. They are gone before the edge of the picture reaches them.
  const names = part(t, BEGIN + 1450, 900);
  if (names > 0 && near < 0.13) {
    const [from, to] = [138, high - FLOOR - 296];
    stack(ctx, [{ names: gift.names, size: 52, colour: '#fff3d6' }], { x: 195, y: from + (1 - names) * 10, h: (to - from) * 0.9, max: 276, alpha: names * (1 - near / 0.13) });
  }
  ctx.restore();

  // The pavilion is closer than all of it: it leaves the picture first.
  const out = Math.exp(near * 3.2);
  if (out < 9) {
    ctx.save();
    ctx.translate(195, high * 0.56);
    ctx.scale(out, out);
    ctx.translate(-195, -high * 0.56);
    const wall = mix(c.deep, c.sky[0], 0.42);
    art.put(ctx, 'lantern', 55, 62, { ay: 0, w: 27, turn: sway(t, 4100) * 0.035 });
    art.put(ctx, 'lantern', 335, 62, { ay: 0, w: 27, turn: sway(t, 4100, 0.3) * 0.035 });
    for (const side of [0, 1]) {
      ctx.save();
      if (side) { ctx.translate(390, 0); ctx.scale(-1, 1); }
      // The columns go on below the drawing: the walls from behind it, the thin lines from where it ends.
      ctx.fillStyle = wall;
      ctx.fillRect(0, 330, 17, high - 330);
      ctx.fillStyle = mix(c.main, c.sky[0], 0.16);
      ctx.fillRect(16, 330, 8, high - 330);
      ctx.fillStyle = c.goldPale;
      ctx.fillRect(23.2, 339.6, 1.6, high - 339.6);
      ctx.fillStyle = c.gold;
      ctx.fillRect(16.5, 339.6, 1, high - 339.6);
      ctx.globalAlpha = 0.7;
      ctx.fillRect(13.35, 339.6, 0.5, high - 339.6);
      ctx.globalAlpha = 1;
      art.put(ctx, 'frame', 0, 0, { ax: 0, ay: 0 });
      art.put(ctx, 'foot', 0, high, { ax: 0, ay: 1 });
      ctx.restore();
    }
    ctx.restore();
  }
}
