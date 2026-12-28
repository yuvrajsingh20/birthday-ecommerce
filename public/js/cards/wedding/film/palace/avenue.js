/**
 * The drive: a sandy avenue between lawns, seen from straight above. The ground comes down the picture, the car stays
 * where it is, and the camera rises a little until the whole courtyard fits in.
 *
 *   avenueDrawings(colour)
 *   drawAvenue(ctx, t, env)  everything on the ground, the car, and the garlands it drives under
 *
 * Places along the way are given as `s`, the distance from where the car starts; x is 0..390 as in the picture, and
 * a little more on both sides for when the camera has risen.
 */
import { drawing } from '../art.js';
import { between, chance, clamp, easeInOutCubic, lerp, part, sway } from '../moves.js';
import { along, blooms, darker, grain, leaf, lighter, petal, put, r, ring, shadow, times, use } from './svg.js';
import { courtDrawings, drawFountain, FOUNTAIN } from './court.js';
import { lamp } from './things.js';

const LAWN = '#a0a75f';
const SAND = '#ecd4a6';
const STONE = '#ead0a4';
const BLACK = '#3b2412';

/* ---------------------------------------------------------------- the way */
const SPEED = 0.2; // units per ms
const BRAKE = [4700, 7500];
const ROAD = SPEED * (BRAKE[0] + (BRAKE[1] - BRAKE[0]) / 2);
/** How far the car has come, and where it is in the picture: { far, zoom, y }. */
function camera(t, high) {
  const u = clamp((t - BRAKE[0]) / (BRAKE[1] - BRAKE[0]), 0, 1);
  const far = t < BRAKE[0] ? SPEED * t : SPEED * (BRAKE[0] + (BRAKE[1] - BRAKE[0]) * (u - u ** 3 + u ** 4 / 2));
  const up = part(t, 3600, 4000, easeInOutCubic);
  return { far, zoom: lerp(1.06, 0.84, up), y: high * lerp(0.66, 0.705, up) };
}

/** The car keeps to the middle, but not like on rails. s: how far it has come. */
const lane = (s) => 195 + Math.sin(s / 98) * 1.8;

/** Where the avenue ends: a little in front of the car once it has stopped. */
const GATE = ROAD + 60;
const TILE = 320;
const LEFT = -46;
const WIDE = 482;

/** `n` things along one length, and once more what lies across its ends: then no joint shows. fn(i, y). */
const allAlong = (n, fn) => times(n + 2, (k) => { const i = (k + n - 1) % n; return fn(i, (k - 1) * (TILE / n)); });

/**
 * One length of the avenue: lawn, kerb, sand, rows of marigolds, lamps. It is laid down again and again, a little over
 * the one before: a picture's last row of pixels is half transparent, and in a small window a unit is less than a pixel.
 */
function ground(c) {
  const all = TILE + 4;
  const tall = `y="-4" height="${all + 8}"`; // the layers go on past the edge, or a lower one would show in that row
  const flowers = (x, colours, salt) => allAlong(27, (i, y) => use(colours[i % colours.length], x + between(i, -0.7, 0.7, salt), y + 6 + between(i, -0.8, 0.8, salt + 1), { turn: chance(i, salt + 2) * 90, k: between(i, 1, 1.18, salt + 3) }));
  const buds = (x, salt) => allAlong(27, (i, y) => use('j', x + between(i, -0.6, 0.6, salt), y, { turn: i * 31, k: 0.92 }));
  const kerb = (x) => `<rect x="${x + 1.4}" width="20" ${tall} fill="${BLACK}" opacity=".2"/><rect x="${x}" width="18" ${tall} fill="${STONE}"/><path d="M${x + 0.5} -4V${all + 4}M${x + 17.5} -4V${all + 4}" stroke="${darker(STONE, 0.34)}" stroke-width="1"/><path d="M${x + 3} -4V${all + 4}M${x + 15} -4V${all + 4}" stroke="${c.main}" stroke-width="1" opacity=".75"/>${allAlong(16, (i, y) => `<g transform="translate(${x + 9} ${y + 10})"><path d="M0 -6.4L4 0L0 6.4L-4 0Z" fill="${c.main}" opacity=".86"/><path d="M0 -3.4L2.1 0L0 3.4L-2.1 0Z" fill="${c.goldPale}"/><circle cy="-10" r="1.5" fill="${c.gold}"/></g>`)}`;
  const rake = allAlong(20, (i, at) => { const y = at + 3; return `<path d="M121 ${y + 3}Q158 ${y - 2 + between(i, -1, 1, 5)} 195 ${y - 3}T269 ${y + 3}"/>`; });
  const sprig = (x, y, i) => (i % 3 ? `<path d="M${x} ${y}l-2.4 -3.4M${x} ${y}v-4.6M${x} ${y}l2.4 -3.4"/>` : '');
  const lawn = (from) => times(8, (i) => times(17, (row) => { const j = row % 16; return sprig(r(from + 6 + i * 16 + (j % 2) * 8 + between(i + j * 9, -2, 2, 8)), r(9 + row * 20 + between(i + j * 9, -3, 3, 9)), i + j * 2); }));
  const loose = times(26, (i) => { const side = i % 2; return `<path d="${petal(5.4, 3.6)}" fill="${c.flowers[i % 3]}" transform="translate(${r(side ? between(i, 226, 272, 41) : between(i, 120, 160, 41))} ${r(between(i, 10, TILE - 8, 42))}) rotate(${i * 67})"/>`; });
  return drawing(WIDE, all, `<defs>${blooms(c)}${grain('sand', '#8a5a2c', { strong: 0.42, size: 160 })}${grain('turf', '#4c5a22', { strong: 0.5, seed: 9, size: 160 })}<linearGradient id="bed" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${darker(SAND, 0.2)}"/><stop offset=".16" stop-color="${SAND}"/><stop offset=".5" stop-color="${lighter(SAND, 0.4)}"/><stop offset=".84" stop-color="${SAND}"/><stop offset="1" stop-color="${darker(SAND, 0.14)}"/></linearGradient></defs>
    <rect width="${WIDE}" ${tall} fill="${LAWN}"/>${times(5, (i) => `<rect y="${i * 80}" width="${WIDE}" height="40" fill="#fff" opacity=".07"/>`)}<rect width="${WIDE}" ${tall} fill="url(#turf)" opacity=".5"/>
    <g transform="translate(${-LEFT} 0)"><g fill="none" stroke="${darker(LAWN, 0.3)}" stroke-width="1" stroke-linecap="round" opacity=".6">${lawn(LEFT)}${lawn(304)}</g>
      <rect x="100" width="190" ${tall} fill="url(#bed)"/><g fill="none" stroke="#b88a52" stroke-width="1.1" opacity=".36">${rake}</g><g transform="translate(0 1.4)" fill="none" stroke="#fff8e4" stroke-width="1" opacity=".5">${rake}</g><rect x="100" width="190" ${tall} fill="url(#sand)" opacity=".55"/>
      ${loose}${kerb(84)}${kerb(288)}
      <g opacity=".28" fill="${BLACK}"><rect x="107" width="13" ${tall} rx="0"/><rect x="273" width="13" ${tall}/></g>${buds(118, 11)}${buds(272, 13)}${flowers(110, ['m0', 'm0', 'm1'], 21)}${flowers(280, ['m0', 'm0', 'm1'], 25)}
      ${times(5, (i) => put(93, 32 + i * 64, lamp(c), { turn: 90 }) + put(297, 14 + i * 64, lamp(c), { turn: -90 }))}</g>`);
}

/** Four hands of garland. A row of them makes an arch, bent as the camera sees it. */
function swag(c) {
  const wide = 34;
  const row = (y, of, size, salt) => along((p) => [wide * p, y], size * 1.42).map(({ x, i }) => use(of[i % of.length], x, y + between(i, -0.5, 0.5, salt), { k: (size / 6) * between(i, 0.94, 1.08, salt + 1), turn: chance(i, salt + 2) * 80 })).join('');
  return drawing(46, 34, `<defs>${blooms(c)}</defs><g transform="translate(6 17)">${times(6, (i) => put(3 + i * 5.8, i % 2 ? -9 : 9, `<path d="${leaf(9.4, 4)}" fill="${i % 3 ? '#5d7f3a' : '#7d9a47'}"/>`, { turn: (i % 2 ? -1 : 1) * between(i, 14, 40, 3) + (i % 2 ? 0 : 180) }))}${row(8.6, ['j'], 7.4, 3)}${row(-8.6, ['j'], 7.4, 7)}${row(5.4, ['m0', 'm0', 'm1'], 5.8, 11)}${row(-5.4, ['m0', 'm1', 'm0'], 5.8, 15)}${row(0, ['m1', 'm0', 'm0', 'm0'], 6.2, 19)}</g>`);
}
const post = (c) => drawing(64, 64, `<defs>${blooms(c)}<radialGradient id="pot" cx=".36" cy=".34" r=".72"><stop offset="0" stop-color="${lighter(c.goldPale, 0.4)}"/><stop offset=".5" stop-color="${c.gold}"/><stop offset="1" stop-color="${c.goldDeep}"/></radialGradient></defs>${put(31, 30, `${shadow(5, 7, 17, 2.2, 0.42)}${ring(10, (i) => `<path d="${leaf(26, 9)}" fill="${['#5d7f3a', '#7d9a47', '#4a6a30'][i % 3]}"/><path d="M0 -3V-23" stroke="#c4d08a" stroke-width=".7"/>`, 9)}<circle r="13" fill="url(#pot)" stroke="${c.goldDeep}" stroke-width=".8"/>${ring(9, (i) => `<g transform="translate(0 -8.4) scale(.8)"><use href="#m${i % 3 ? 0 : 1}"/></g>`)}${use('r0', 0, 0, { k: 1.1 })}`)}`);

export function avenueDrawings(c) {
  return { ground: ground(c), swag: swag(c), post: post(c), ...courtDrawings(c) };
}

/* ---------------------------------------------------------------- what stands where */
const THINGS = [
  ['rangoliA', 34, -190], ['palm', 350, -238], ['potted', 340, -132],
  ['loungeB', 358, 14], ['parasolA', 20, 0], ['parasolB', 66, 92], ['urli', 18, 108],
  ['banana', 8, 206], ['drums', 340, 160], ['parasolC', 372, 262], ['tray', 330, 330],
  ['loungeA', 28, 372], ['palm', 376, 398, 1], ['rangoliB', 352, 504], ['potted', 46, 516],
  ['parasolB', 18, 596], ['parasolC', 60, 676], ['urli', 342, 612], ['banana', 384, 672, 1],
  ['loungeB', 26, 826], ['parasolA', 368, 796], ['parasolB', 324, 884], ['tray', 66, 966],
  ['palm', 10, 1020], ['loungeA', 364, 1040], ['drums', 40, 1122], ['parasolC', 6, 1204], ['urli', 346, 1190], ['potted', 58, 1216],
];
const ARCHES = [300, 706, 1096];
/** What stands higher is nearer to us and goes by a little faster than the ground. */
const TALL = { parasolA: 0.07, parasolB: 0.05, parasolC: 0.06, palm: 0.05, banana: 0.035 };

/** A garland from post to post, as a camera above sees it: what is higher is further from the middle of the picture. */
function drawArch(ctx, s, view, env) {
  const { far, zoom, y } = view;
  const mid = env.high / 2;
  const base = y - (s - far) * zoom;
  const lift = ((base - mid) / env.high) * 0.42;
  const point = (p) => { const up = Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2)); return [195 + (lerp(93, 297, p) - 195) * zoom * (1 + up * 0.05), base + lift * up * 118, up]; };
  // Its shadow lies over the sand and over the car.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = BLACK;
  ctx.beginPath();
  for (let i = 0; i <= 16; i += 1) { const [x, py, up] = point(i / 16); ctx.lineTo(x + up * 26 * zoom, py + (base - py) + up * 30 * zoom); }
  for (const [w, alpha] of [[26, 0.07], [20, 0.08], [13, 0.1]]) { ctx.lineWidth = w * zoom; ctx.globalAlpha = alpha; ctx.stroke(); }
  ctx.restore();
  const n = 7;
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [point(i / n), point((i + 1) / n)];
    env.art.put(ctx, 'swag', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { w: Math.hypot(b[0] - a[0], b[1] - a[1]) * (46 / 34) * 1.08, turn: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  env.art.put(ctx, 'post', 195 - 102 * zoom, base, { w: 64 * zoom });
  env.art.put(ctx, 'post', 195 + 102 * zoom, base, { w: 64 * zoom, turn: 0.6 });
}

/** What the wheels have left in the sand, from the car to the lower edge of the picture. */
function drawTracks(ctx, { far, zoom, y }, high) {
  const long = (high - y) / zoom + 10;
  for (const side of [-34, 34]) {
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) { const back = (long * i) / 12; ctx.lineTo(lane(far - back) + side, back - far); }
    for (const [w, alpha, dash] of [[8.4, 0.13, []], [5, 0.2, [2.2, 2.6]]]) {
      ctx.setLineDash(dash);
      ctx.lineDashOffset = -far;
      ctx.lineWidth = w;
      ctx.strokeStyle = `rgba(122,78,36,${alpha})`;
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}

/** Petals in the air between us and the road: the wind takes them across, the drive lets them go by. */
function drawBreeze(ctx, t, far, env) {
  const [wide, tall] = [470, env.high + 120];
  for (let i = 0; i < 11; i += 1) {
    const height = between(i, 1.1, 1.5, 91); // the nearer to us, the faster and the larger
    const x = ((between(i, 0, wide, 92) + t * 0.034 * height + sway(t, between(i, 2600, 4200, 93), chance(i, 94)) * 16) % wide) - 40;
    const y = ((between(i, 0, tall, 95) + far * height + t * 0.012) % tall) - 60;
    const turn = t / between(i, 700, 1500, 96) + i;
    const w = 9.5 * height * between(i, 0.8, 1.15, 97);
    const flat = 0.62 + 0.38 * sway(t, between(i, 900, 1700, 98), chance(i, 99)); // it tumbles
    for (const shade of [1, 0]) {
      ctx.save();
      ctx.translate(x + shade * 15 * height, y + shade * 20 * height);
      ctx.rotate(turn);
      ctx.scale(1, flat);
      if (shade) { ctx.globalAlpha = 0.16; ctx.fillStyle = BLACK; ctx.beginPath(); ctx.arc(0, 0, w * 0.4, 0, Math.PI * 2); ctx.fill(); } else env.art.put(ctx, `petal${i % 3}`, 0, 0, { w });
      ctx.restore();
    }
  }
}

/** The sun stands to the upper left. */
function drawSun(ctx, high) {
  const sun = ctx.createRadialGradient(40, -60, 60, 120, high * 0.3, high * 1.05);
  sun.addColorStop(0, 'rgba(255,248,220,.2)');
  sun.addColorStop(0.45, 'rgba(255,248,220,0)');
  sun.addColorStop(0.6, 'rgba(74,34,18,0)');
  sun.addColorStop(1, 'rgba(74,34,18,.24)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 390, high);
}

export function drawAvenue(ctx, t, env) {
  const { art, high } = env;
  const view = camera(t, high);
  const { far, zoom, y } = view;
  const [top, bottom] = [far + y / zoom, far - (high - y) / zoom]; // what the picture shows, as distances
  ctx.save();
  ctx.translate(195, y);
  ctx.scale(zoom, zoom);
  ctx.translate(-195, far);
  for (let k = Math.floor(bottom / TILE); k * TILE < Math.min(top, GATE + 8); k += 1) art.put(ctx, 'ground', LEFT, -(k + 1) * TILE, { ax: 0, ay: 0 }); // on below the edge of the court
  if (top > GATE) {
    art.put(ctx, 'court', LEFT, -GATE, { ax: 0, ay: 1 });
    ctx.save();
    ctx.translate(FOUNTAIN.x, -GATE - FOUNTAIN.up);
    drawFountain(ctx, t);
    ctx.restore();
  }
  for (const [name, x, s, turn = 0] of THINGS) {
    const half = art.size(name).h * 0.75;
    const nearer = ((y - high / 2) / zoom - (s - far)) * (TALL[name] || 0);
    if (s + half > bottom && s - half < top) art.put(ctx, name, x, nearer - s, { turn });
  }
  drawTracks(ctx, view, high);
  ctx.restore();

  const wobble = sway(t, 2300) * 0.008 * (1 - part(t, BRAKE[1] - 900, 1100));
  ctx.save();
  ctx.translate(195 + (lane(far) - 195) * zoom, y);
  ctx.scale(zoom, zoom);
  ctx.rotate(wobble);
  art.put(ctx, 'carShadow', 9, 11);
  art.put(ctx, 'car', 0, 0);
  art.put(ctx, 'carShadow', 4, 52, { w: 46, alpha: 0.5 });
  art.put(ctx, 'chhatri', -1, 42, { turn: sway(t, 5200) * 0.12 });
  ctx.restore();

  for (const s of ARCHES) if (s + 90 > bottom && s - 90 < top) drawArch(ctx, s, view, env);
  drawSun(ctx, high);
  drawBreeze(ctx, t, far, env);
}
