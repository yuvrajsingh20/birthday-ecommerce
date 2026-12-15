/**
 * Scene "cake": the interactive birthday cake.
 *
 *   1. A three-layer cake (flavour from gift.cake) builds itself on a cake stand (~1.6 s).
 *   2. Number candles spell the age (or 5 thin candles). Tap a candle, or the cake, to light one.
 *   3. All lit: the music-box song plays, the room dims, "make a wish".
 *   4. Press & hold the cake (1.2 s) to blow them out; the flames lean with the breath.
 *   5. Smoke, confetti, "wish locked in". Then tap the cake to cut the first slice onto a plate.
 *   6. "Happy Birthday, {name}" writes itself under the cake.
 *   7. Tap anywhere: the slice flies up at the viewer, like a bite being offered, then the film moves on.
 *
 * At Christmas it is a plum cake: hold to pour the icing, slide across the candles (they stay lit),
 * then Santa flies in with a reindeer sleigh and delivers the reasons as gifts to tap open. After
 * that, slide the knife down — the first slice has a lucky coin in it. Every one of these also works
 * with plain taps, or Enter / Space.
 *
 * All art is inline SVG drawn here (no image files). The cake lives in one SVG whose user units
 * are the "stage units" below; the moving slice is a second SVG with the same viewBox on top (so it
 * animates as a compositor transform), and candles, flames, the hold ring and the hit area are HTML
 * laid over it in percentages of the same box, so everything scales together.
 */
import { h, fromHTML, animate, holdGesture, prefersReducedMotion, vibrate, abortError, charLength } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/cake.js';

register(strings);

/* ------------------------------------------------------------------ geometry (stage units) */
const W = 340;                 // viewBox width
const H = 372;                 // viewBox height
const CX = 170;                // cake centre line
const R = 120;                 // cake radius (half the drawn width)
const RY = 28;                 // vertical radius of the top ellipse (seen from a little above)
const YT = 140;                // centre of the top ellipse
const HC = 115;                // height of the cake's side
const YB = YT + HC;            // centre of the bottom ellipse
const CREAM = 7;               // thickness of the frosting cap on the side
const ALPHA = (26 * Math.PI) / 180;           // half-angle of the first slice
const WEDGE_W = R * Math.sin(ALPHA);          // half-width of the slice at the rim
const WEDGE_DY = RY * Math.cos(ALPHA);        // rim corners sit this far below the centre
const SKEW = (Math.atan2(WEDGE_DY, WEDGE_W) * 180) / Math.PI;
const PIVOT = { x: CX, y: 214 };              // visual centre of the slice while it is in the cake
const PLATE = { x: 246, y: 345 };             // the small plate on the table, in front of the stand
const SIDE_CX = 5.5;                          // centre of the side-view slice drawing (local units)
const SIDE_HALF = 72.5;                       // half its height
const SLICE_SCALE = 0.54;                     // size of the slice once it is on the plate
const SLICE_REST = { x: PLATE.x + SIDE_CX * SLICE_SCALE, y: PLATE.y - 1 - SIDE_HALF * SLICE_SCALE, rot: -3 }; // centre + tilt of the slice on the plate
const FEED_SCALE = 2.7;                       // how big the slice gets as it is held out to the viewer
const HIT = { x0: CX - R - 8, y0: 8, x1: CX + R + 8, y1: YB + RY + 8 };   // candles + flames + cake
const ANCHOR = { x: CX, y: YT + RY + 52 };    // centre of the cake's front, for gesture hints
const HEAD = 24;               // room above a candle's art for its flame
const BLOW_MS = 1200;

/* side bands measured down from the top rim: [kind, from, to] */
const BANDS = [['cream', 0, CREAM], ['sponge', 7, 37], ['fill', 37, 46], ['sponge', 46, 76], ['fill', 76, 85], ['sponge', 85, 115]];
/* drop-in groups, bottom first: [[kind, from, to], ...] */
const DROPS = [
  [['sponge', 85, 115], ['fill', 76, 85]],
  [['sponge', 46, 76], ['fill', 37, 46]],
  [['sponge', 7, 37]],
];
/* frosting drips along the front: u = position across the cake (-1..1), length, width */
const DRIPS = [
  { u: -0.93, len: 14, w: 9 }, { u: -0.8, len: 27, w: 12 }, { u: -0.63, len: 17, w: 14 },
  { u: -0.46, len: 36, w: 15 }, { u: -0.27, len: 21, w: 15 }, { u: -0.08, len: 31, w: 16 },
  { u: 0.12, len: 15, w: 15 }, { u: 0.3, len: 40, w: 16 }, { u: 0.49, len: 22, w: 15 },
  { u: 0.66, len: 33, w: 13 }, { u: 0.82, len: 18, w: 11 }, { u: 0.94, len: 11, w: 8 },
];

const FLAVOURS = {
  chocolate: {
    sponge: { dark: '#2c130a', mid: '#4f2617', light: '#743d27', top: '#5f321e', crumb: '#1c0a04' },
    fill: { dark: '#94603e', mid: '#bf8b63', light: '#e0b78f', top: '#cf9f77' },
    cream: { dark: '#140602', mid: '#2b120a', light: '#4f2617', top: '#36170c', topHi: '#6a371f' },
    inner: { cream: '#2b120a', sponge: '#5a2d1b', fill: '#c99670', crumb: '#2a1208' },
    gloss: 'rgba(255, 224, 204, 0.62)',
    lip: 'rgba(255, 214, 186, 0.34)',
    dollop: '#33150b',
    dollopHi: 'rgba(255, 220, 200, 0.5)',
    topping: 'gold',
    wax: [2, 0, 1],
  },
  strawberry: {
    sponge: { dark: '#cc5f7e', mid: '#ec8fa7', light: '#fab9c9', top: '#f2a2b6', crumb: '#bb4a6b' },
    fill: { dark: '#e5ccce', mid: '#fff0ed', light: '#ffffff', top: '#fff5f3' },
    cream: { dark: '#e0cbd1', mid: '#fff4f6', light: '#ffffff', top: '#fff8f9', topHi: '#ffffff' },
    inner: { cream: '#fff4f6', sponge: '#f4a6b9', fill: '#fff0ed', crumb: '#d56685' },
    gloss: 'rgba(255, 255, 255, 0.85)',
    lip: 'rgba(255, 255, 255, 0.9)',
    dollop: '#fff8f9',
    dollopHi: 'rgba(255, 255, 255, 0.9)',
    topping: 'strawberry',
    wax: [1, 2, 3],
  },
  vanilla: {
    sponge: { dark: '#be8536', mid: '#e4b866', light: '#f7d898', top: '#edc67e', crumb: '#b07a2b' },
    fill: { dark: '#e6d1b5', mid: '#fff3e0', light: '#ffffff', top: '#fff6e8' },
    cream: { dark: '#e3d2bd', mid: '#fff7ec', light: '#ffffff', top: '#fffaf2', topHi: '#ffffff' },
    inner: { cream: '#fff7ec', sponge: '#efc97f', fill: '#fff3e0', crumb: '#c4913f' },
    gloss: 'rgba(255, 255, 255, 0.85)',
    lip: 'rgba(255, 255, 255, 0.9)',
    dollop: '#fffaf2',
    dollopHi: 'rgba(255, 255, 255, 0.9)',
    topping: 'cherry',
    wax: [0, 1, 4],
  },
  plum: {
    sponge: { dark: '#2a1209', mid: '#5b2d18', light: '#8a4a2a', top: '#6b371e', crumb: '#f0b64a' },
    fill: { dark: '#4a1f12', mid: '#7a3a22', light: '#a65a38', top: '#86422a' },
    cream: { dark: '#d9d3e6', mid: '#fbf9ff', light: '#ffffff', top: '#fdfcff', topHi: '#ffffff' },
    inner: { cream: '#fbf9ff', sponge: '#6a351d', fill: '#8c4429', crumb: '#f2a93b' },
    gloss: 'rgba(255, 255, 255, 0.9)',
    lip: 'rgba(255, 255, 255, 0.95)',
    dollop: '#ffffff',
    dollopHi: 'rgba(214, 205, 232, 0.9)',
    topping: 'holly',
    wax: [2, 0, 3],
  },
};

/* candle wax colours: light, base, dark */
const WAX = [
  ['#ffd9e5', '#ff8fb2', '#cf4d78'],   // pink
  ['#d6f1ff', '#79c5ef', '#3889ba'],   // sky
  ['#fff1c4', '#ffc94f', '#cf8d1f'],   // gold
  ['#dcf8ec', '#8edbb8', '#43a47e'],   // mint
  ['#eee3ff', '#b99bff', '#7a56cc'],   // lilac
];

/* Digit centre-lines for number candles, drawn on a 28 x 44 grid and stroked thick. */
const DIGITS = {
  0: 'M14 0C22.6 0 27 9.2 27 22S22.6 44 14 44 1 34.8 1 22 5.4 0 14 0Z',
  1: 'M4.5 10.5 15 1V44',
  2: 'M2.6 10.6C3.6 4.2 8.2 0 14.6 0 21.4 0 26.4 4.6 26.4 11.4 26.4 18 22 22.6 2.6 44H27.6',
  3: 'M3.2 5.4C5.8 1.9 9.6 0 14 0 21 0 26 4 26 10.6S21 21.2 12.8 21.2C22 21.2 27.6 25.6 27.6 32.6S22 44 14 44C8.6 44 4.6 42 2 38.4',
  4: 'M21 44V0L1.2 30H28',
  5: 'M25.6 1H6.2L3.6 20.4C6.6 18.2 9.8 17.2 13.6 17.2 21.6 17.2 27.2 22.2 27.2 30.4S21.6 44 13.6 44C8.6 44 4.6 42 2 38.4',
  6: 'M24.6 4.2C22.2 1.5 19 0 15.4 0 7 0 1.6 8.6 1.6 23.4 1.6 36 6.6 44 14.6 44S27.6 38.6 27.6 31.2 22.2 18.6 14.6 18.6C8.6 18.6 4.2 21.4 1.8 26',
  7: 'M1 1H27C18.6 12.2 13.2 26 11.2 44',
  8: 'M14 21.2C7.6 21.2 3 17.2 3 11S8 0 14 0 25 5 25 11 20.6 21.2 14 21.2C6.6 21.2 1.6 26 1.6 32.6S7 44 14 44 26.4 39 26.4 32.6 21.4 21.2 14 21.2Z',
  9: 'M26.8 18.4C24.4 23 20 25.4 14 25.4 6.6 25.4 1.2 20.4 1.2 13S6.6 0 14 0C22.6 0 27.6 7.6 27.6 20.6 27.6 35 22.2 44 13.6 44 9.6 44 6.2 42.6 3.6 39.6',
};
const DIGIT_WICK = { 0: 14, 1: 15, 2: 14.6, 3: 14, 4: 21, 5: 15.6, 6: 15.4, 7: 14, 8: 14, 9: 14 };

/* ------------------------------------------------------------------ small helpers */
const n = (v) => Math.round(v * 100) / 100;
const pct = (v, of) => `${n((v / of) * 100)}%`;
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeIn = (t) => t * t * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Deterministic pseudo-random numbers, so the sprinkles land in the same place every time. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** y of the front (lower) arc of an ellipse centred on the cake axis at yc. */
function frontY(x, yc, ry = RY) {
  const u = (x - CX) / R;
  return yc + ry * Math.sqrt(Math.max(0, 1 - u * u));
}

/** A ring of the cylinder: front face between two heights, as seen from the front. */
function band(y0, y1, rx = R, ry = RY, cx = CX) {
  return `M${n(cx - rx)} ${n(y0)}V${n(y1)}A${rx} ${ry} 0 0 0 ${n(cx + rx)} ${n(y1)}V${n(y0)}A${rx} ${ry} 0 0 1 ${n(cx - rx)} ${n(y0)}Z`;
}

/**
 * The frosting cap's side: a thin band with drips hanging off it, sampled as a polyline.
 * While icing is being poured, run(i) is how far drip i has run (0..1) and `thick` how deep the band is.
 */
function dripPath(run = null, thick = 1) {
  const pts = [];
  const drips = run ? DRIPS.map((d, i) => ({ ...d, len: d.len * run(i) })) : DRIPS;
  for (let x = CX + R; x >= CX - R - 1e-6; x -= 0.5) {
    let d = 0;
    for (const dr of drips) {
      const xi = CX + dr.u * R;
      const r = Math.min(dr.w / 2, dr.len);
      const dist = Math.abs(x - xi);
      const flare = r * 0.6;
      let v = 0;
      if (dist <= r) v = dr.len - r + Math.sqrt(r * r - dist * dist);
      else if (dist < r + flare) v = (dr.len - r) * (1 - (dist - r) / flare) ** 3;
      if (v > d) d = v;
    }
    pts.push(`${n(x)} ${n(frontY(x, YT + CREAM * thick) + d)}`);
  }
  return `M${CX - R} ${YT}H${CX + R}L${pts.join('L')}Z`;
}

function dripGloss() {
  return DRIPS.filter((d) => d.len >= 20).map((d) => {
    const xi = CX + d.u * R;
    const x = xi - d.w * 0.2;
    return `M${n(x)} ${n(frontY(x, YT + CREAM) + 5)}V${n(frontY(xi, YT + CREAM) + d.len - d.w * 0.42)}`;
  }).join('');
}

function sideGradient(id, c) {
  return `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0">
    <stop offset="0" stop-color="${c.dark}"/><stop offset=".13" stop-color="${c.mid}"/>
    <stop offset=".36" stop-color="${c.light}"/><stop offset=".66" stop-color="${c.mid}"/>
    <stop offset="1" stop-color="${c.dark}"/></linearGradient>`;
}

function crumbs(rand, y0, y1, color, count = 12) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const x = CX + (rand() * 2 - 1) * R * 0.86;
    const top = frontY(x, YT + y0) + 3.5;
    const bottom = frontY(x, YT + y1) - 3.5;
    const y = lerp(top, bottom, rand());
    out += `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(0.7 + rand() * 0.9)}" ry="${n(0.6 + rand() * 0.6)}" fill="${color}" opacity="${n(0.25 + rand() * 0.3)}"/>`;
  }
  return out;
}

/* ------------------------------------------------------------------ toppings */
function strawberry(id) {
  return `<ellipse cx="0" cy="8.6" rx="8.4" ry="2.4" fill="rgba(90, 20, 36, 0.28)"/>
    <path d="M0 10C-4.8 8.3-8.6 3.9-8.6-1.3-8.6-5.6-5.2-8-1.6-7.6-.9-7.5-.4-7.3 0-7.1.4-7.3.9-7.5 1.6-7.6 5.2-8 8.6-5.6 8.6-1.3 8.6 3.9 4.8 8.3 0 10Z" fill="url(#${id}-berry)"/>
    <g fill="#ffe7a6" opacity=".9"><ellipse cx="-4.2" cy="-1.6" rx=".55" ry=".85"/><ellipse cx="-.6" cy="-3.4" rx=".55" ry=".85"/><ellipse cx="3.6" cy="-2" rx=".55" ry=".85"/><ellipse cx="-2.8" cy="2.6" rx=".55" ry=".85"/><ellipse cx="1.6" cy="1.4" rx=".55" ry=".85"/><ellipse cx="5" cy="2.2" rx=".55" ry=".85"/><ellipse cx="-.4" cy="5.8" rx=".55" ry=".85"/></g>
    <ellipse cx="-3.6" cy="-3.2" rx="1.4" ry="2.6" fill="#fff" opacity=".42" transform="rotate(-24 -3.6 -3.2)"/>
    <path d="M-6.4-6.6-2.4-8.4-1.2-11.8 0-8.8 1.2-11.8 2.4-8.4 6.4-6.6 2.6-6.2 0-4.8-2.6-6.2Z" fill="#3c9b4c"/>
    <path d="M0-8.6V-12.8" stroke="#2f7d3c" stroke-width="1.3" stroke-linecap="round"/>`;
}

function cherry(id, f) {
  return `<ellipse cx="0" cy="4.4" rx="11.6" ry="3.4" fill="rgba(110, 70, 40, 0.18)"/>
    <ellipse cx="0" cy="1.6" rx="11" ry="5.6" fill="${f.dollop}"/>
    <path d="M-8.4 1.6C-6.4-2.8 5.8-3 8.2 1.2M-6 3.4C-3.4 0 4 0 6 3.2" fill="none" stroke="${f.cream.dark}" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>
    <circle cx="0" cy="-5.2" r="7" fill="url(#${id}-cherry)"/>
    <ellipse cx="-2.6" cy="-8" rx="2" ry="1.3" fill="#fff" opacity=".75" transform="rotate(-25 -2.6 -8)"/>
    <path d="M.8-11.6C2-14.8 4.6-17.2 8.4-18" fill="none" stroke="#5d3a1f" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M6.6-17.6C9.4-20.6 13-20.2 14.6-18 11.8-16.2 8.8-16.4 6.6-17.6Z" fill="#4fa35a"/>`;
}

/** Three berries on two holly leaves. */
function holly(id) {
  const leaf = 'M0 0C3-7 8-6 10-10 13-7 17-9 20-13 22-8 27-8 31-8 28-4 30 0 33 3 27 3 25 7 22 9 18 6 14 8 11 10 9 6 4 5 0 0Z';
  return `<ellipse cx="0" cy="6" rx="30" ry="5" fill="rgba(60, 40, 90, 0.2)"/>
    <g transform="rotate(-14) scale(.92)"><path d="${leaf}" fill="#1f7a47"/><path d="M2 0C11-3 21-3 30-2" fill="none" stroke="#7fd3a0" stroke-width="1"/></g>
    <g transform="scale(-1 1) rotate(-10) scale(.92)"><path d="${leaf}" fill="#2a9158"/><path d="M2 0C11-3 21-3 30-2" fill="none" stroke="#9be3b8" stroke-width="1"/></g>
    ${[[-5, -2, 5.4], [5, -1, 5.2], [0, -8.5, 5.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id}-cherry)"/><ellipse cx="${x - 1.7}" cy="${y - 2}" rx="1.5" ry="1" fill="#fff" opacity=".8"/>`).join('')}`;
}

function dragee(id, x, y, r = 2.3) {
  return `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="url(#${id}-gold)"/><circle cx="${n(x - r * 0.35)}" cy="${n(y - r * 0.4)}" r="${n(r * 0.32)}" fill="#fffbe6" opacity=".9"/>`;
}

function sprinkles(rand, colors, count, { rx = R * 0.84, ry = RY * 0.8, cy = YT } = {}) {
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    const x = CX + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const rot = Math.round(rand() * 180);
    out += `<rect x="-2.6" y="-.85" width="5.2" height="1.7" rx=".85" fill="${colors[i % colors.length]}" transform="translate(${n(x)} ${n(y)}) rotate(${rot}) scale(1 .78)"/>`;
  }
  return out;
}

/** Things on top of the cake. Each is wrapped so it can pop in. */
function toppingsMarkup(id, f) {
  const rand = seeded(7);
  const items = [];
  const at = (deg, rr) => {
    const t = (deg * Math.PI) / 180;
    return { x: CX + Math.sin(t) * R * rr, y: YT + Math.cos(t) * RY * rr };
  };
  if (f.topping === 'gold') {
    items.push(`<g class="ck-pop">${sprinkles(rand, ['#f7cf63', '#ffe39a', '#e3a737'], 40)}</g>`);
    const front = at(0, 0.5);
    items.push(`<g transform="translate(${n(front.x)} ${n(front.y)})"><g class="ck-pop">${dragee(id, -6, 1.5, 2.6)}${dragee(id, 5.5, 2.5, 2.3)}${dragee(id, 0, -3.5, 2.1)}${dragee(id, 10, -2, 1.7)}</g></g>`);
    for (const [deg, rr] of [[62, 0.7], [-70, 0.66], [120, 0.72], [-128, 0.7]]) {
      const p = at(deg, rr);
      items.push(`<g transform="translate(${n(p.x)} ${n(p.y)})"><g class="ck-pop">${dragee(id, 0, 0, 2.2)}</g></g>`);
    }
  } else if (f.topping === 'holly') {
    items.push(`<g class="ck-pop">${sprinkles(rand, ['#e23b54', '#f3b64a', '#2a9158'], 26)}</g>`);
    const p = at(0, 0.62);
    items.push(`<g transform="translate(${n(p.x)} ${n(p.y)}) scale(1.12)"><g class="ck-pop">${holly(id)}</g></g>`);
  } else if (f.topping === 'strawberry') {
    for (const [deg, rr, s] of [[138, 0.78, 0.92], [-138, 0.78, 0.92], [40, 0.74, 1], [-40, 0.74, 1], [0, 0.6, 1.08]]) {
      const p = at(deg, rr);
      items.push(`<g transform="translate(${n(p.x)} ${n(p.y - 4)}) scale(${s})"><g class="ck-pop">${strawberry(id)}</g></g>`);
    }
  } else {
    items.push(`<g class="ck-pop">${sprinkles(rand, ['#ff7fa6', '#6cc7f2', '#ffd166', '#8edb9f', '#b896ff'], 34)}</g>`);
    const p = at(0, 0.8);
    items.push(`<g transform="translate(${n(p.x)} ${n(p.y - 2.5)})"><g class="ck-pop">${cherry(id, f)}</g></g>`);
  }
  return items.join('');
}

/* Piped dollops along the back half of the top rim. */
function dollops(f) {
  let out = '';
  for (let i = 0; i < 11; i++) {
    const t = ((96 + i * 16.8) * Math.PI) / 180;
    const x = CX + Math.sin(t) * R * 0.9;
    const y = YT + Math.cos(t) * RY * 0.86 - 1.5;
    out += `<g transform="translate(${n(x)} ${n(y)})"><ellipse cx="0" cy="1.4" rx="7.4" ry="3.6" fill="rgba(0,0,0,.14)"/><path d="M-6.6 1.2C-6.6-2.6-3.4-5-.2-6.2 1.6-4.6 6.6-3 6.6 1.2 6.6 3.4 3.6 4.4 0 4.4S-6.6 3.4-6.6 1.2Z" fill="${f.dollop}"/><path d="M-3.6-.4C-2.6-2.6-.6-3.8.8-4.2" fill="none" stroke="${f.dollopHi}" stroke-width="1.3" stroke-linecap="round"/></g>`;
  }
  return out;
}

/* ------------------------------------------------------------------ the cake SVG */
function wedgePath() {
  const l = CX - WEDGE_W;
  const r = CX + WEDGE_W;
  const y = YT + WEDGE_DY;
  return `M${CX} ${YT}L${n(l)} ${n(y)}V${n(y + HC)}A${R} ${RY} 0 0 0 ${n(r)} ${n(y + HC)}V${n(y)}Z`;
}

/** One cut face of the remaining cake (inside the notch), drawn flat then skewed into place. */
function cutFace(id, f, side, rand) {
  const sign = side === 'left' ? -1 : 1;
  const x0 = side === 'left' ? -WEDGE_W : 0;
  let rows = '';
  for (const [kind, a, b] of BANDS) rows += `<rect x="${n(x0)}" y="${a}" width="${n(WEDGE_W)}" height="${b - a}" fill="${f.inner[kind]}"/>`;
  let dots = '';
  for (const [kind, a, b] of BANDS) {
    if (kind !== 'sponge') continue;
    for (let i = 0; i < 7; i++) {
      dots += `<circle cx="${n(x0 + 3 + rand() * (WEDGE_W - 6))}" cy="${n(a + 3 + rand() * (b - a - 6))}" r="${n(0.6 + rand() * 0.8)}" fill="${f.inner.crumb}" opacity="${n(0.3 + rand() * 0.3)}"/>`;
    }
  }
  return `<g transform="translate(${CX} ${YT}) skewY(${n(sign * SKEW)})">${rows}${dots}<rect x="${n(x0)}" y="0" width="${n(WEDGE_W)}" height="${HC}" fill="url(#${id}-shade-${side})"/></g>`;
}

/** The slice seen from its side, standing on the plate. Local origin: bottom-centre of the cut face. */
function sliceSide(id, f) {
  const L = 60;
  let face = '';
  for (const [kind, a, b] of BANDS) face += `<rect x="${-L}" y="${-HC + a}" width="${2 * L}" height="${b - a}" fill="${f.inner[kind]}"/>`;
  const rand = seeded(11);
  let dots = '';
  for (const [kind, a, b] of BANDS) {
    if (kind !== 'sponge') continue;
    for (let i = 0; i < 12; i++) dots += `<circle cx="${n(-L + 4 + rand() * (2 * L - 8))}" cy="${n(-HC + a + 3 + rand() * (b - a - 6))}" r="${n(0.7 + rand() * 0.9)}" fill="${f.inner.crumb}" opacity="${n(0.3 + rand() * 0.3)}"/>`;
  }
  let crust = '';
  for (const [kind, a, b] of BANDS) crust += `<rect x="0" y="${-HC + a}" width="11" height="${b - a}" fill="${f[kind].mid}"/>`;
  const cy = -HC - 11 * Math.tan((24 * Math.PI) / 180);
  const topD = `M${-L} ${-HC}L${L} ${-HC}L${L + 11} ${n(cy)}Q${L + 2} ${-HC - 27} 8 ${-HC - 30}Z`;
  let topping = '';
  if (f.topping === 'strawberry') topping = `<g transform="translate(34 ${-HC - 11}) scale(1.05)">${strawberry(id)}</g>`;
  else if (f.topping === 'cherry') topping = `<g transform="translate(32 ${-HC - 9})">${cherry(id, f)}</g>`;
  else if (f.topping === 'holly') topping = `<g transform="translate(30 ${-HC - 9}) scale(.8)">${holly(id)}</g>`;
  else {
    topping = `<g>${dragee(id, 24, -HC - 11, 2.6)}${dragee(id, 35, -HC - 9, 2.3)}${dragee(id, 29, -HC - 16, 2.1)}</g>
      <g fill="#f7cf63"><rect x="-2.6" y="-.85" width="5.2" height="1.7" rx=".85" transform="translate(8 ${-HC - 8}) rotate(20)"/><rect x="-2.6" y="-.85" width="5.2" height="1.7" rx=".85" transform="translate(-14 ${-HC - 4}) rotate(-35)"/><rect x="-2.6" y="-.85" width="5.2" height="1.7" rx=".85" transform="translate(48 ${-HC - 5}) rotate(70)" fill="#ffe39a"/><rect x="-2.6" y="-.85" width="5.2" height="1.7" rx=".85" transform="translate(-30 ${-HC - 2}) rotate(10)" fill="#e3a737"/></g>`;
  }
  return `<g transform="translate(${n(PIVOT.x - SIDE_CX)} ${n(PIVOT.y + SIDE_HALF)})">
    <g transform="translate(${L} 0) skewY(-24)">${crust}<rect x="0" y="${-HC}" width="11" height="${HC}" fill="rgba(0,0,0,.16)"/>
      <rect x="2.6" y="${-HC + 3}" width="5.2" height="23" rx="2.6" fill="${f.cream.mid}"/><rect x="0" y="${-HC}" width="11" height="${CREAM}" fill="${f.cream.mid}"/></g>
    ${face}${dots}
    <rect x="${-L}" y="${-HC}" width="${2 * L}" height="${HC}" fill="url(#${id}-sideshade)"/>
    <path d="${topD}" fill="url(#${id}-top)"/>
    <path d="M${-L + 4} ${-HC + 1.1}H${L - 2}" stroke="${f.lip}" stroke-width="1.6" stroke-linecap="round"/>
    ${topping}
  </g>`;
}

function cakeSvg(id, f) {
  const rand = seeded(3);
  const layers = DROPS.map((group) => {
    let g = '';
    for (const [kind, a, b] of group) {
      const c = f[kind];
      g += `<path d="${band(YT + a, YT + b)}" fill="url(#${id}-${kind})"/>`;
      if (kind === 'sponge') g += crumbs(rand, a, b, c.crumb);
      else g += `<path d="M${n(CX - R * 0.92)} ${n(frontY(CX - R * 0.92, YT + a) + 1.6)}Q${CX} ${n(YT + a + RY + 3.4)} ${n(CX + R * 0.92)} ${n(frontY(CX + R * 0.92, YT + a) + 1.6)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1.2"/>`;
      g += `<ellipse cx="${CX}" cy="${YT + a}" rx="${R}" ry="${RY}" fill="${c.top}"/>`;
    }
    return `<g class="ck-layer">${g}</g>`;
  }).join('');

  const lip = [];
  for (let x = CX - R * 0.82; x <= CX - R * 0.12; x += 4) lip.push(`${n(x)} ${n(frontY(x, YT) + 2.2)}`);

  const cap = `<g class="ck-layer ck-cap">
      <g class="ck-drips"><path d="${dripPath()}" fill="url(#${id}-cream)"/>
        <path d="${dripGloss()}" fill="none" stroke="${f.gloss}" stroke-width="1.7" stroke-linecap="round" opacity=".5"/></g>
      <ellipse cx="${CX}" cy="${YT}" rx="${R + 1}" ry="${RY + 0.6}" fill="url(#${id}-top)"/>
      <path d="M${lip.join('L')}" fill="none" stroke="${f.lip}" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M${CX - 82} ${YT - 8}Q${CX - 34} ${YT - 24} ${CX + 30} ${YT - 21.5}" fill="none" stroke="${f.gloss}" stroke-width="3" stroke-linecap="round" opacity=".42"/>
      <g class="ck-pop">${dollops(f)}</g>
      ${toppingsMarkup(id, f)}
    </g>`;

  const l = CX - WEDGE_W;
  const r = CX + WEDGE_W;
  const wy = YT + WEDGE_DY;
  const plateY = YB + 4;
  const faceRand = seeded(5);

  return `<svg class="ck-art" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">
  <defs>
    ${sideGradient(`${id}-sponge`, f.sponge)}
    ${sideGradient(`${id}-fill`, f.fill)}
    ${sideGradient(`${id}-cream`, f.cream)}
    <radialGradient id="${id}-top" cx=".4" cy=".34" r=".75"><stop offset="0" stop-color="${f.cream.topHi}"/><stop offset=".55" stop-color="${f.cream.top}"/><stop offset="1" stop-color="${f.cream.dark}"/></radialGradient>
    <linearGradient id="${id}-shade-left" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
    <linearGradient id="${id}-shade-right" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity=".06"/></linearGradient>
    <linearGradient id="${id}-sideshade" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".08"/></linearGradient>
    <radialGradient id="${id}-berry" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ff6f7f"/><stop offset=".6" stop-color="#e8263f"/><stop offset="1" stop-color="#a5122a"/></radialGradient>
    <radialGradient id="${id}-cherry" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#ff5d6c"/><stop offset=".6" stop-color="#d0122e"/><stop offset="1" stop-color="#7c0618"/></radialGradient>
    <radialGradient id="${id}-gold" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff3bf"/><stop offset=".5" stop-color="#f3c14d"/><stop offset="1" stop-color="#b8801c"/></radialGradient>
    <radialGradient id="${id}-porcelain" cx=".45" cy=".38" r=".7"><stop offset="0" stop-color="#fffdfd"/><stop offset=".7" stop-color="#f6ebf0"/><stop offset="1" stop-color="#e3d0da"/></radialGradient>
    <linearGradient id="${id}-porcelain-side" x1="0" x2="1"><stop offset="0" stop-color="#cdb2c0"/><stop offset=".3" stop-color="#f7eef3"/><stop offset=".62" stop-color="#e9dbe3"/><stop offset="1" stop-color="#bfa2b2"/></linearGradient>
    <radialGradient id="${id}-blush" cx=".45" cy=".38" r=".72"><stop offset="0" stop-color="#fff8fa"/><stop offset=".65" stop-color="#fbe3ea"/><stop offset="1" stop-color="#eec3d0"/></radialGradient>
    <linearGradient id="${id}-blush-side" x1="0" x2="1"><stop offset="0" stop-color="#d79bb0"/><stop offset=".3" stop-color="#f8dfe7"/><stop offset=".65" stop-color="#efc9d6"/><stop offset="1" stop-color="#c98aa1"/></linearGradient>
    <radialGradient id="${id}-table" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#0d0309" stop-opacity=".55"/><stop offset="1" stop-color="#0d0309" stop-opacity="0"/></radialGradient>
    <clipPath id="${id}-wedge"><path d="${wedgePath()}"/></clipPath>
    <clipPath id="${id}-notch"><path clip-rule="evenodd" d="M-20 -20H${W + 20}V${H + 20}H-20Z${wedgePath()}"/></clipPath>
  </defs>

  <g class="ck-stand">
    <ellipse cx="${CX}" cy="331" rx="116" ry="11" fill="url(#${id}-table)"/>
    <path d="${band(316, 320, 54, 9.5)}" fill="url(#${id}-porcelain-side)"/>
    <ellipse cx="${CX}" cy="316" rx="54" ry="9.5" fill="url(#${id}-porcelain)"/>
    <path d="M${CX - 24} 293C${CX - 16} 298 ${CX - 12} 301 ${CX - 12} 305C${CX - 12} 309 ${CX - 20} 312 ${CX - 33} 314H${CX + 33}C${CX + 20} 312 ${CX + 12} 309 ${CX + 12} 305C${CX + 12} 301 ${CX + 16} 298 ${CX + 24} 293Z" fill="url(#${id}-porcelain-side)"/>
    <path d="${band(plateY, plateY + 7, 150, 33)}" fill="url(#${id}-porcelain-side)"/>
    <ellipse cx="${CX}" cy="${plateY}" rx="150" ry="33" fill="url(#${id}-porcelain)"/>
    <ellipse cx="${CX}" cy="${plateY}" rx="140" ry="30" fill="none" stroke="#e8b85a" stroke-width="1.6" opacity=".85"/>
    <ellipse cx="${CX}" cy="${YB + 3}" rx="${R + 7}" ry="${RY + 3.5}" fill="#5a2032" opacity=".22"/>
  </g>

  <g class="ck-bodywrap"><g id="${id}-body">${layers}${cap}</g></g>

  <g class="ck-faces" style="display:none">
    <path d="M${n(l)} ${n(wy + HC)}L${CX} ${YB}L${n(r)} ${n(wy + HC)}A${R} ${RY} 0 0 1 ${n(l)} ${n(wy + HC)}Z" fill="#5a2032" opacity=".25"/>
    ${cutFace(id, f, 'left', faceRand)}
    ${cutFace(id, f, 'right', faceRand)}
    <path d="M${CX} ${YT + 1}V${YB}" stroke="#000" stroke-opacity=".22" stroke-width="1"/>
  </g>

  <g class="ck-cutlines" style="display:none" fill="none" stroke="#fff8ee" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="100 120" stroke-dashoffset="100">
    <path pathLength="100" d="M${n(l)} ${n(wy)}L${CX} ${YT}L${n(r)} ${n(wy)}"/>
    <path pathLength="100" d="M${n(l)} ${n(wy)}V${n(wy + HC)}"/>
    <path pathLength="100" d="M${n(r)} ${n(wy)}V${n(wy + HC)}"/>
  </g>

  <g class="ck-plate" style="display:none">
    <ellipse cx="${PLATE.x}" cy="${PLATE.y + 9}" rx="74" ry="13" fill="url(#${id}-table)"/>
    <path d="${band(PLATE.y, PLATE.y + 4, 64, 16, PLATE.x)}" fill="url(#${id}-blush-side)"/>
    <ellipse cx="${PLATE.x}" cy="${PLATE.y}" rx="64" ry="16" fill="url(#${id}-blush)"/>
    <ellipse cx="${PLATE.x}" cy="${PLATE.y + 0.8}" rx="45" ry="10.4" fill="#f1cbd6" opacity=".7"/>
    <ellipse cx="${PLATE.x}" cy="${PLATE.y}" rx="56" ry="13.6" fill="none" stroke="#e8b85a" stroke-width="1.3" opacity=".9"/>
    <ellipse class="ck-plate__shadow" cx="${PLATE.x - 2}" cy="${PLATE.y + 0.6}" rx="36" ry="6" fill="#5a2032" opacity="0"/>
  </g>
</svg>`;
}

/**
 * The first slice lives in its own SVG laid exactly over the cake (same viewBox), so moving it is a
 * compositor transform on that element instead of a repaint of the whole cake every frame. It
 * reuses the cake's body, clip paths and gradients by id (ids are document-wide).
 */
function sliceSvg(id, f) {
  return `<svg class="ck-slice-art" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">
  <g class="ck-slice__front"><use href="#${id}-body" clip-path="url(#${id}-wedge)"/></g>
  <g class="ck-slice__side" style="opacity:0">${sliceSide(id, f)}</g>
</svg>`;
}

/* ------------------------------------------------------------------ Christmas: the jug, the knife, the coin */
const SPOUT = { x: CX + 5, y: 62 };            // the jug pours from here
const COIN_REST = { x: PLATE.x - 45, y: PLATE.y + 6 };

/** Icing on top of the cake, spreading from the middle to the rim (s: 0..1). */
function puddle(s) {
  const rough = 0.13 * (1 - s);
  const pts = [];
  for (let deg = 0; deg < 360; deg += 6) {
    const a = (deg * Math.PI) / 180;
    const r = s * (1 + rough * Math.sin(3 * a + 1) + rough * 0.7 * Math.sin(5 * a));
    pts.push(`${n(CX + Math.cos(a) * (R + 1) * r)} ${n(lerp(YT + 6, YT, s) + Math.sin(a) * (RY + 0.6) * r)}`);
  }
  return `M${pts.join('L')}Z`;
}

/** Same viewBox as the cake, on top of it. Each thing is drawn around the point it is moved by. */
function propsSvg(id) {
  return `<svg class="ck-props" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-enamel" x1="0" x2="1"><stop offset="0" stop-color="#d9d0de"/><stop offset=".3" stop-color="#fffdf8"/><stop offset=".7" stop-color="#f4eef2"/><stop offset="1" stop-color="#c9bccf"/></linearGradient>
    <linearGradient id="${id}-steel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#aeb6c6"/><stop offset=".5" stop-color="#e9edf5"/><stop offset=".52" stop-color="#cfd6e3"/><stop offset="1" stop-color="#f8faff"/></linearGradient>
    <radialGradient id="${id}-coin" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#f2bd45"/><stop offset="1" stop-color="#b0761a"/></radialGradient>
  </defs>
  <path class="ck-stream" fill="#fbf9ff"/>
  <g class="ck-jug" style="display:none">
    <path d="M47 14C70 8 74 46 49 50" fill="none" stroke="#c62f43" stroke-width="8" stroke-linecap="round"/>
    <path d="M47 14C70 8 74 46 49 50" fill="none" stroke="#fffaf4" stroke-width="4" stroke-linecap="round"/>
    <path d="M0 0L11 2H51C53 20 57 38 55 54 54 63 49 66 42 66H20C13 66 8 63 7 54 6 38 9 24 8 13Z" fill="url(#${id}-enamel)"/>
    <path d="M7.400 57Q31 63 54.600 57" fill="none" stroke="#c62f43" stroke-width="3"/>
    <path d="M0 0L11 2H51" fill="none" stroke="#c62f43" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <g class="ck-knife" style="display:none"><g class="ck-knife__bob"><g transform="rotate(-57)">
    <path d="M0 0C20-9 60-11 116-10V6H14C8 6 3 4 0 0Z" fill="url(#${id}-steel)"/>
    <path d="M3 2.500C8 5 12 6 18 6H116" fill="none" stroke="#fff" stroke-width="1.200" opacity=".9"/>
    <rect x="113" y="-11.500" width="7" height="19" rx="2" fill="#e8b85a"/>
    <path d="M120-9.500H160C168-9.500 172-5 172-1.500S168 6 160 6H120Z" fill="#a8243a"/>
    <path d="M122-6.500H160C164-6.500 166-5 167-3.500" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>
    <circle cx="131" cy="-1.500" r="2" fill="#e8b85a"/><circle cx="151" cy="-1.500" r="2" fill="#e8b85a"/>
  </g></g></g>
  <g class="ck-coin" style="display:none">
    <circle cy="1.600" r="11" fill="#8f5c12"/><circle r="11" fill="url(#${id}-coin)"/>
    <circle r="8.600" fill="none" stroke="#9a6616" stroke-opacity=".6" stroke-width="1"/>
    <path d="M0-6.400 1.900-2.300 6.300-1.800 3 1.200 3.900 5.600 0 3.400-3.900 5.600-3 1.200-6.300-1.800-1.900-2.300Z" fill="#9a6616" opacity=".75"/>
    <path d="M-7.500-5.500A9.300 9.300 0 01-1-9.200" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.500" stroke-linecap="round"/>
  </g>
</svg>`;
}

/* ------------------------------------------------------------------ candles */
function candleSpecs(age, cake) {
  const f = FLAVOURS[cake] || FLAVOURS.chocolate;
  if (age && age < 1000) {
    const digits = String(age).split('').map(Number);
    const k = [1.42, 1.3, 1.06][digits.length - 1];
    const gap = 40 * k + 5;
    return digits.map((d, i) => ({ kind: 'digit', d, k, x: CX + (i - (digits.length - 1) / 2) * gap, y: YT - 6, wax: WAX[f.wax[i % f.wax.length]] }));
  }
  const dx = [-80, -40, 0, 40, 80];
  const dy = [2, -7, -10, -7, 2];
  return dx.map((x, i) => ({ kind: 'thin', k: 1, x: CX + x, y: YT + dy[i], wax: cake === 'plum' ? [['#fffdf6', '#f7ead2', '#d3b98c'], ['#ff9aa5', '#dc3149', '#97132a']][i % 2] : WAX[i] }));
}

/* Art box for each candle kind (stage units): x0, y0, w, h, and the point that stands on the cake. */
const ART = {
  digit: { x0: -9, y0: -18, w: 46, h: 70, baseX: 14, baseY: 50, flameW: 17, flameH: 30 },
  thin: { x0: -14, y0: -18, w: 36, h: 70, baseX: 4, baseY: 50, flameW: 15, flameH: 27 },
};

function candleArt(id, spec, i) {
  const [light, base, dark] = spec.wax;
  const a = ART[spec.kind];
  const grad = `<defs><linearGradient id="${id}-wax${i}" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <pattern id="${id}-stripes${i}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(36)"><rect width="2.8" height="7" fill="#fff"/></pattern></defs>`;
  let body;
  let wick;
  if (spec.kind === 'digit') {
    const p = DIGITS[spec.d];
    const wx = DIGIT_WICK[spec.d];
    body = `<ellipse cx="14" cy="50" rx="17" ry="3.4" fill="rgba(40, 12, 20, 0.3)"/>
      <path d="${p}" fill="none" stroke="${dark}" stroke-width="13.6" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${p}" fill="none" stroke="url(#${id}-wax${i})" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${p}" fill="none" stroke="url(#${id}-stripes${i})" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".62"/>
      <path d="${p}" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".5" transform="translate(-2.2 -1.9)"/>`;
    wick = { x: wx, y: -5, tip: -13 };
  } else {
    body = `<ellipse cx="4" cy="50" rx="8.6" ry="2.6" fill="rgba(40, 12, 20, 0.3)"/>
      <rect x="0" y="4" width="8" height="46" rx="3" fill="url(#${id}-wax${i})" stroke="${dark}" stroke-width=".9"/>
      <rect x="0" y="4" width="8" height="46" rx="3" fill="url(#${id}-stripes${i})" opacity=".6"/>
      <rect x="1.5" y="6.5" width="1.7" height="40" rx=".85" fill="#fff" opacity=".55"/>`;
    wick = { x: 4, y: 5, tip: -4 };
  }
  const svg = `<svg class="ck-candle__art" viewBox="${a.x0} ${a.y0} ${a.w} ${a.h}" aria-hidden="true" focusable="false">${grad}${body}
    <path d="M${wick.x} ${wick.y}C${wick.x + 1.3} ${wick.y - 3} ${wick.x - 1} ${wick.y - 5.5} ${wick.x + 0.4} ${wick.tip}" fill="none" stroke="#3a2824" stroke-width="1.8" stroke-linecap="round"/>
    <circle class="ck-ember" cx="${wick.x + 0.4}" cy="${wick.tip}" r="1.5" fill="#ff8a3d" opacity="0"/></svg>`;
  return { svg, wick };
}

const FLAME_SVG = (id) => `<svg class="ck-flame__fire" viewBox="0 0 20 34" aria-hidden="true" focusable="false">
  <path d="M10 1C13.6 7.6 18.6 13 18.6 21.2 18.6 28.4 14.8 33 10 33S1.4 28.4 1.4 21.2C1.4 13 6.4 7.6 10 1Z" fill="url(#${id}-fl-o)"/>
  <path d="M10 10.6C12.1 14.6 14.6 18 14.6 23 14.6 27.6 12.6 30.6 10 30.6S5.4 27.6 5.4 23C5.4 18 7.9 14.6 10 10.6Z" fill="url(#${id}-fl-i)"/>
  <ellipse cx="10" cy="29" rx="2.8" ry="3.4" fill="url(#${id}-fl-c)"/></svg>`;

const FLAME_DEFS = (id) => `<svg class="ck-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>
  <radialGradient id="${id}-fl-o" cx=".5" cy=".72" r=".62"><stop offset="0" stop-color="#fff1a8"/><stop offset=".42" stop-color="#ffb347"/><stop offset=".78" stop-color="#ff7a2e"/><stop offset="1" stop-color="#ff5a24" stop-opacity=".0"/></radialGradient>
  <radialGradient id="${id}-fl-i" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#fff6c8"/><stop offset="1" stop-color="#ffd76e"/></radialGradient>
  <radialGradient id="${id}-fl-c" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#8fb8ff" stop-opacity=".85"/><stop offset="1" stop-color="#8fb8ff" stop-opacity="0"/></radialGradient>
</defs></svg>`;

const SMOKE_SVG = `<svg class="ck-smoke" viewBox="0 0 24 50" aria-hidden="true" focusable="false" fill="none" stroke-linecap="round">
  <path pathLength="100" d="M12 49C6.5 43 17.5 37 12 31 6.5 25 16.5 19 12 12.5 9.5 8.6 11.4 4.6 13.6 2" stroke="rgba(236, 228, 238, 0.22)" stroke-width="7"/>
  <path pathLength="100" d="M12 49C6.5 43 17.5 37 12 31 6.5 25 16.5 19 12 12.5 9.5 8.6 11.4 4.6 13.6 2" stroke="rgba(246, 240, 246, 0.92)" stroke-width="2.6"/>
  <path pathLength="100" d="M12.6 49C18 44 8.4 38.4 13.4 32.4 18.4 26.4 9.6 21 13.8 14.6" stroke="rgba(240, 232, 240, 0.6)" stroke-width="1.8"/></svg>`;

const STAR_PATH = 'M7 0C7.6 4.6 9.4 6.4 14 7 9.4 7.6 7.6 9.4 7 14 6.4 9.4 4.6 7.6 0 7 4.6 6.4 6.4 4.6 7 0Z';
const WIND_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M3 8.5h10.5a2.6 2.6 0 1 0-2.6-2.6"/><path d="M3 12.5h15a2.8 2.8 0 1 1-2.8 2.8"/><path d="M3 16.5h7"/></svg>`;

function graphemes(text, lang) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return Array.from(new Intl.Segmenter(lang === 'hi' ? 'hi' : 'en', { granularity: 'grapheme' }).segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

/** rAF tween that stops when the scene is torn down. fn(t) gets 0..1. */
function tween(signal, ms, fn) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(abortError()); return; }
    if (ms <= 0) { fn(1); resolve(); return; }
    let raf = 0;
    const t0 = performance.now();
    const onAbort = () => { cancelAnimationFrame(raf); reject(abortError()); };
    signal.addEventListener('abort', onAbort, { once: true });
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      fn(t);
      if (t < 1) raf = requestAnimationFrame(step);
      else { signal.removeEventListener('abort', onAbort); resolve(); }
    };
    raf = requestAnimationFrame(step);
  });
}

/** Santa, two reindeer and a gift-laden sleigh — one continuous SVG for the Christmas fly-by. */
function santaSleighMarkup(id) {
  return `<svg class="ck-santa__art" viewBox="0 0 420 140" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b4518"/><stop offset="1" stop-color="#5a2d0c"/></linearGradient>
    <linearGradient id="${id}-red" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e23b4a"/><stop offset="1" stop-color="#9c1524"/></linearGradient>
    <linearGradient id="${id}-gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe7a6"/><stop offset="1" stop-color="#f4a63a"/></linearGradient>
  </defs>
  <!-- harness -->
  <path d="M248 78H168M168 78C150 72 132 70 112 74M112 74C94 70 76 72 58 78" fill="none" stroke="#5a2d0c" stroke-width="2.2" stroke-linecap="round"/>
  <!-- lead reindeer -->
  <g transform="translate(18 48)">
    <ellipse cx="36" cy="42" rx="28" ry="16" fill="#8b5a2b"/>
    <ellipse cx="58" cy="28" rx="12" ry="10" fill="#8b5a2b"/>
    <circle cx="64" cy="26" r="2.2" fill="#2a1408"/>
    <path d="M52 18l-4-14M52 18l6-12M60 16l2-12" stroke="#5a3a1a" stroke-width="2" stroke-linecap="round" fill="none"/>
    <path d="M18 48l-8 18M40 50l4 18M28 50l-2 20" stroke="#6b4420" stroke-width="3.2" stroke-linecap="round"/>
    <ellipse cx="8" cy="22" rx="5" ry="3" fill="#c47840" transform="rotate(-20 8 22)"/>
  </g>
  <!-- second reindeer -->
  <g transform="translate(88 52)">
    <ellipse cx="36" cy="42" rx="26" ry="15" fill="#7a4e26"/>
    <ellipse cx="56" cy="28" rx="11" ry="9" fill="#7a4e26"/>
    <circle cx="62" cy="26" r="2" fill="#2a1408"/>
    <path d="M50 18l-3-12M50 18l5-11M57 16l2-10" stroke="#5a3a1a" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <path d="M16 48l-7 16M38 50l3 16M26 50l-2 18" stroke="#6b4420" stroke-width="3" stroke-linecap="round"/>
  </g>
  <!-- sleigh -->
  <g transform="translate(240 55)">
    <path d="M8 48C8 48 4 62 18 64H118C132 64 138 52 132 44L118 28H28C12 28 8 40 8 48Z" fill="url(#${id}-red)"/>
    <path d="M28 28h90l8 12H22z" fill="#fff6ea" opacity="0.35"/>
    <path d="M12 64C4 72 0 78 8 82H128c10 0 14-8 6-14" fill="none" stroke="url(#${id}-gold)" stroke-width="3.5" stroke-linecap="round"/>
    <rect x="22" y="34" width="22" height="18" rx="3" fill="#2f6b4f"/>
    <rect x="48" y="30" width="20" height="22" rx="3" fill="#c41e3a"/>
    <rect x="72" y="36" width="18" height="16" rx="3" fill="#f4a63a"/>
    <circle cx="33" cy="40" r="3" fill="#ffe7a6"/>
    <circle cx="58" cy="38" r="3" fill="#ffe7a6"/>
    <circle cx="81" cy="42" r="2.5" fill="#fff"/>
  </g>
  <!-- Santa -->
  <g transform="translate(300 28)">
    <circle cx="28" cy="22" r="14" fill="#f3c7a6"/>
    <path d="M14 18c2-16 26-16 28 0" fill="url(#${id}-red)"/>
    <path d="M14 18h28" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <circle cx="42" cy="8" r="4" fill="#fff"/>
    <ellipse cx="28" cy="34" rx="16" ry="10" fill="#fff"/>
    <path d="M12 40c4 18 28 18 32 0" fill="url(#${id}-red)"/>
    <circle cx="22" cy="22" r="1.6" fill="#2a1408"/><circle cx="34" cy="22" r="1.6" fill="#2a1408"/>
    <path d="M24 28c2 2 6 2 8 0" fill="none" stroke="#c45a40" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M40 48l18-6" stroke="#f3c7a6" stroke-width="5" stroke-linecap="round"/>
  </g>
</svg>`;
}

const SANTA_PAPER = ['#ffc4dd', '#aeeadd', '#d9cdff', '#ffc9b3', '#fbe3a2'];
const SANTA_WRAP = ['#c41e3a', '#2f6b4f', '#f4a63a', '#4a6fd0', '#9b4dca'];

/* ------------------------------------------------------------------ scene */
export default {
  id: 'cake',
  backdrop: 'night',
  chrome: 'dark',

  preload(gift, ctx) {
    if (gift.occasion === 'birthday') try { ctx.audio.preload('birthday'); } catch { /* best effort */ }
  },

  async play(stage, ctx) {
    const reduced = prefersReducedMotion();
    const id = `ck${Math.random().toString(36).slice(2, 8)}`;
    const flavour = ctx.gift.occasion === 'christmas' ? FLAVOURS.plum : FLAVOURS[ctx.gift.cake] || FLAVOURS.chocolate;
    const xmas = ctx.gift.occasion === 'christmas';
    const specs = candleSpecs(xmas ? null : ctx.gift.age, xmas ? 'plum' : ctx.gift.cake);
    const total = specs.length;
    let phase = 'build';
    let litCount = 0;
    let prompt = { key: 'cake.building', vars: {}, twinkle: false };
    let promptVersion = 0;
    const typing = { started: false, done: false };
    let lastFreshKey = 0;
    let cutArmedAt = 0;
    let resolveLit = null;
    let resolveCut = null;

    if (ctx.gift.occasion === 'birthday') try { ctx.audio.preload('birthday'); } catch { /* best effort */ }

    const aborted = new Promise((_, reject) => {
      const fail = () => reject(abortError());
      if (ctx.signal.aborted) { fail(); return; }
      ctx.signal.addEventListener('abort', fail, { once: true });
      // The signal belongs to the whole film run and outlives this scene: let go of it when done.
      ctx.cleanup(() => ctx.signal.removeEventListener('abort', fail));
    });
    aborted.catch(() => {});
    const guard = (p) => Promise.race([p, aborted]);

    /* ---------- DOM */
    const star = (cls) => fromHTML(`<svg class="ck-twinkle ${cls}" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="${STAR_PATH}" fill="currentColor"/></svg>`);
    const title = h('h2', { class: 'scene-title ck-title' });
    const promptText = h('span', { class: 'ck-prompt__text' });
    // The stars sit inline with the words, so they stay beside the text when it wraps on phones.
    const promptEl = h('p', { class: 'scene-sub ck-prompt' }, h('span', { class: 'ck-prompt__line' }, star('is-a'), promptText, star('is-b')));
    const head = h('header', { class: 'ck-head' }, title, promptEl);

    const art = fromHTML(cakeSvg(id, flavour));
    const q = (sel) => art.querySelector(sel);
    const stand = q('.ck-stand');
    const layerEls = Array.from(art.querySelectorAll('.ck-layer'));
    const drips = q('.ck-drips');
    const pops = Array.from(art.querySelectorAll('.ck-pop'));
    const bodyWrap = q('.ck-bodywrap');
    const faces = q('.ck-faces');
    const cutLines = q('.ck-cutlines');
    const plate = q('.ck-plate');
    const plateShadow = q('.ck-plate__shadow');
    const slice = fromHTML(sliceSvg(id, flavour));
    slice.style.transformOrigin = `${pct(PIVOT.x, W)} ${pct(PIVOT.y, H)}`;
    const sliceFront = slice.querySelector('.ck-slice__front');
    const sliceSideEl = slice.querySelector('.ck-slice__side');

    const light = h('div', { class: 'ck-light', attrs: { 'aria-hidden': 'true' } });
    const hit = h('button', {
      class: 'ck-hit',
      type: 'button',
      style: { left: pct(HIT.x0, W), top: pct(HIT.y0, H), width: pct(HIT.x1 - HIT.x0, W), height: pct(HIT.y1 - HIT.y0, H) },
    });
    const anchor = h('span', { class: 'ck-anchor', attrs: { 'aria-hidden': 'true' }, style: { left: pct(ANCHOR.x, W), top: pct(ANCHOR.y, H) } });
    const ringSvg = fromHTML('<svg class="ck-ring__svg" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle class="ck-ring__track" cx="50" cy="50" r="44"/><circle class="ck-ring__fill" cx="50" cy="50" r="44" pathLength="100"/></svg>');
    const ringFill = ringSvg.querySelector('.ck-ring__fill');
    const ring = h('div', { class: 'ck-ring', attrs: { 'aria-hidden': 'true' } }, ringSvg, h('span', { class: 'ck-ring__icon' }, fromHTML(WIND_SVG)));

    const candlesWrap = h('div', { class: 'ck-candles' });
    const candles = specs.map((spec, i) => {
      const a = ART[spec.kind];
      const { svg, wick } = candleArt(id, spec, i);
      const k = spec.k;
      const boxH = a.h + HEAD;
      const flameW = a.flameW / Math.sqrt(k);   // big number candles get only slightly bigger flames
      const flameH = a.flameH / Math.sqrt(k);
      const fx = wick.x - flameW / 2 - a.x0;
      const fy = wick.tip - flameH * 0.86 - (a.y0 - HEAD);
      const flame = h('span', {
        class: 'ck-flame',
        attrs: { 'aria-hidden': 'true' },
        style: { left: pct(fx, a.w), top: pct(fy, boxH), width: pct(flameW, a.w), height: pct(flameH, boxH), '--ck-lean': (0.8 + ((i * 37) % 5) * 0.1).toFixed(2) },
      }, h('span', { class: 'ck-flame__pop' }, h('span', { class: 'ck-flame__glow' }), fromHTML(FLAME_SVG(id))));
      const fire = flame.querySelector('.ck-flame__fire');
      fire.style.animationDelay = `${-(i * 0.23 + 0.1).toFixed(2)}s`;
      const smoke = fromHTML(SMOKE_SVG);
      const smokeW = 19 / Math.sqrt(k);
      const smokeH = smokeW * (50 / 24);
      smoke.style.left = pct(wick.x - smokeW / 2 - a.x0, a.w);
      smoke.style.width = pct(smokeW, a.w);
      smoke.style.height = pct(smokeH, boxH);
      smoke.style.top = pct(wick.tip - smokeH + 1 - (a.y0 - HEAD), boxH);
      const artEl = fromHTML(svg);
      artEl.style.top = pct(HEAD, boxH);
      artEl.style.height = pct(a.h, boxH);
      const inner = h('span', { class: 'ck-candle__in' }, artEl, smoke, flame);
      const btn = h('button', {
        class: ['ck-candle', `is-${spec.kind}`],
        type: 'button',
        style: {
          left: pct(spec.x - (a.baseX - a.x0) * k, W),
          top: pct(spec.y - (a.baseY - a.y0 + HEAD) * k, H),
          width: pct(a.w * k, W),
          height: pct(boxH * k, H),
          zIndex: String(Math.round(spec.y)),
        },
      }, inner);
      candlesWrap.appendChild(btn);
      return { spec, i, btn, inner, flame, pop: flame.querySelector('.ck-flame__pop'), smoke, ember: artEl.querySelector('.ck-ember'), lit: false };
    });

    const props = xmas ? fromHTML(propsSvg(id)) : null;
    const stageEl = h('div', { class: 'ck-stage' }, fromHTML(FLAME_DEFS(id)), art, slice, light, hit, anchor, candlesWrap, ring, props);
    stage.classList.toggle('is-xmas', xmas);
    const wishGhost = h('span', { class: 'ck-wish__ghost', attrs: { 'aria-hidden': 'true' } });
    const wishTyped = h('span', { class: 'ck-wish__typed', attrs: { 'aria-hidden': 'true' } });
    const wishSr = h('span', { class: 'sr-only' });
    const wish = h('p', { class: 'ck-wish' }, wishGhost, wishTyped, wishSr);
    const layout = h('div', { class: 'ck-layout' }, head, h('div', { class: 'ck-stage-wrap' }, stageEl), wish, h('div', { class: 'ck-foot', attrs: { 'aria-hidden': 'true' } }));
    const dim = h('div', { class: 'ck-dim', attrs: { 'aria-hidden': 'true' } });
    stage.append(dim, layout);
    // Only the candles and the light read these, so set them there (keeps the cake SVG out of
    // the per-frame style work while the viewer is blowing).
    const setBlow = (v) => { candlesWrap.style.setProperty('--ck-blow', v); light.style.setProperty('--ck-blow', v); };
    const setLit = (v) => light.style.setProperty('--ck-lit', v);
    setBlow('0');
    setLit('0');

    /* ---------- text */
    const wishText = () => (ctx.names.toFirst ? ctx.t('cake.happy', { name: ctx.names.toFirst }) : ctx.t('cake.happyAnon'));
    const hitKey = () => ({ pour: 'cake.hitPour', light: 'cake.hitLight', blow: 'cake.hitBlow', cut: 'cake.hitCut' }[phase] || 'cake.hitIdle');
    function renderAria() {
      hit.setAttribute('aria-label', ctx.t(hitKey(), { total }));
      for (const c of candles) {
        const vars = { i: c.i + 1, n: total, d: c.spec.kind === 'digit' ? c.spec.d : undefined };
        c.btn.setAttribute('aria-label', ctx.t(c.lit ? 'cake.candleLit' : (c.spec.kind === 'digit' ? 'cake.candleDigit' : 'cake.candle'), vars));
      }
    }
    // A long name (up to 30 letters, no spaces) must shrink rather than break mid-word: measure the
    // line with word breaking off and scale the font until the longest word fits the column.
    function fitWish() {
      if (ctx.signal.aborted || !wish.isConnected) return;
      wish.style.removeProperty('--ck-fit');
      wish.classList.add('is-measuring');
      const avail = wishGhost.clientWidth;
      const need = wishGhost.scrollWidth;
      wish.classList.remove('is-measuring');
      if (avail > 0 && need > avail + 1) wish.style.setProperty('--ck-fit', Math.max(0.5, (avail - 2) / need).toFixed(3));
    }
    function renderWish() {
      const full = wishText();
      wishGhost.textContent = full;
      wish.dataset.long = charLength(full) > 24 ? (charLength(full) > 34 ? '2' : '1') : '0';
      fitWish();
      if (typing.started) { // language changed mid-way: show the whole line in the new language
        typing.done = true;
        wishSr.textContent = full;
        wishTyped.textContent = full;
      }
    }
    function renderAll() {
      title.textContent = ctx.t('cake.title');
      promptText.textContent = ctx.t(prompt.key, prompt.vars);
      renderAria();
      renderWish();
    }
    function setPrompt(key, vars = {}, { twinkle = false } = {}) {
      prompt = { key, vars, twinkle };
      const v = ++promptVersion;
      const apply = () => {
        promptText.textContent = ctx.t(key, vars);
        promptEl.classList.toggle('is-twinkle', twinkle);
      };
      if (reduced || !promptText.textContent) { apply(); return; }
      animate(promptEl, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-5px)' }], { duration: 150, easing: 'ease-in' }).then(() => {
        if (v !== promptVersion || ctx.signal.aborted) return;
        apply();
        animate(promptEl, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 280 });
      });
    }
    renderAll();
    ctx.onLang(renderAll);
    ctx.listen(window, 'resize', fitWish);
    if (document.fonts) {
      ctx.listen(document.fonts, 'loadingdone', fitWish); // the handwriting face may arrive late
      if (document.fonts.ready) document.fonts.ready.then(fitWish, () => {});
    }

    /* ---------- gesture hints after a short idle */
    let hintTimer = 0;
    let hintOff = null;
    const clearHint = () => {
      clearTimeout(hintTimer);
      hintTimer = 0;
      if (hintOff) { hintOff(); hintOff = null; }
    };
    const showHint = (el, kind, delay) => {
      clearHint();
      hintTimer = setTimeout(() => { if (!ctx.signal.aborted) hintOff = kind === 'slide' ? slideHint() : ctx.gestureHint(el, kind); }, delay);
    };
    /** Christmas: a small flame drifts along the wicks that are still dark. Slide across them. */
    function slideHint() {
      const dark = candles.filter((c) => !c.lit);
      const box = candlesWrap.getBoundingClientRect();
      const at = dark.map((c) => { const r = c.flame.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top]; });
      const el = h('span', { class: 'ck-slide', attrs: { 'aria-hidden': 'true' } }, fromHTML(FLAME_SVG(id)));
      candlesWrap.append(el);
      const [first, last] = [at[0], at[at.length - 1]];
      const path = [[first[0] - 24, first[1]], ...at, [last[0] + 24, last[1]]];
      el.animate(path.map(([x, y], i) => ({ transform: `translate(${x}px, ${y - 6}px)`, opacity: i === 0 || i === path.length - 1 ? 0 : 0.95 })), { duration: 700 + at.length * 260, iterations: Infinity, easing: 'linear' });
      return () => el.remove();
    }
    ctx.cleanup(clearHint);

    // Keyboard users get the cake focused for them; mouse and touch users never see a focus ring.
    let keyboardMode = false;
    ctx.listen(document, 'keydown', (e) => {
      if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow')) keyboardMode = true;
    }, true);
    ctx.listen(document, 'pointerdown', () => { keyboardMode = false; }, true);
    const nothingFocused = () => !document.activeElement || document.activeElement === document.body;
    const focusHit = () => {
      const a = document.activeElement;
      const inside = a && a !== document.body && stage.contains(a);
      if (inside || (keyboardMode && nothingFocused())) {
        try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
      }
    };

    const clientPoint = (el, fx = 0.5, fy = 0.5) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width * fx, y: r.top + r.height * fy };
    };

    /* ---------- input */
    ctx.listen(hit, 'keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (!e.repeat) lastFreshKey = performance.now();
      else if (phase !== 'light') e.preventDefault(); // a held key must not "click" the next step
    });
    const tryCut = () => {
      if (phase !== 'cut') return;
      phase = 'slicing';
      clearHint();
      if (resolveCut) resolveCut();
    };
    // Christmas: this press already lit a candle by sliding, or began in an earlier step (still holding
    // when the last of the icing ran out), so its click does nothing more.
    let slid = false;
    let pressedIn = '';
    ctx.listen(stageEl, 'click', (e) => {
      if (xmas && e.detail !== 0 && pressedIn !== phase) return;
      if (phase === 'light') {
        if (slid) { slid = false; return; }
        const btn = e.target.closest('.ck-candle');
        let c = btn ? candles.find((k) => k.btn === btn) : null;
        if (!c || c.lit) c = candles.find((k) => !k.lit);
        if (c) ignite(c);
      } else if (phase === 'cut') {
        if (e.detail === 0 && lastFreshKey < cutArmedAt) return;
        tryCut();
      }
    });
    if (xmas) {
      // Slide: every wick the finger passes catches, however fast it goes. Down through the cake cuts it.
      let from = null;
      const passes = (x, y) => {
        for (const c of candles) {
          if (c.lit) continue;
          const r = c.btn.getBoundingClientRect();
          if (x >= r.left - 4 && x <= r.right + 4 && y >= r.top - 34 && y <= r.bottom + 14) { ignite(c); slid = true; }
        }
      };
      ctx.listen(stageEl, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        from = { x: e.clientX, y: e.clientY, top: e.clientY };
        slid = false;
        pressedIn = phase;
        if (phase === 'light') passes(e.clientX, e.clientY);
      });
      ctx.listen(document, 'pointermove', (e) => {
        if (!from || pressedIn !== phase) return;
        if (phase === 'light') {
          const steps = Math.ceil(Math.hypot(e.clientX - from.x, e.clientY - from.y) / 8);
          for (let i = 1; i <= steps && phase === 'light'; i++) passes(lerp(from.x, e.clientX, i / steps), lerp(from.y, e.clientY, i / steps));
        } else if (phase === 'cut' && e.clientY - from.top > 26) tryCut();
        from.x = e.clientX;
        from.y = e.clientY;
      });
      const lift = () => { from = null; };
      ctx.listen(document, 'pointerup', lift);
      ctx.listen(document, 'pointercancel', lift);
    }
    // Space / Enter with nothing focused still works: it focuses the cake and acts on it.
    ctx.listen(document, 'keydown', (e) => {
      if ((e.key !== ' ' && e.key !== 'Enter') || !nothingFocused()) return;
      if (phase !== 'pour' && phase !== 'light' && phase !== 'blow' && phase !== 'cut') return;
      e.preventDefault();
      try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
      if (e.repeat) return;
      lastFreshKey = performance.now();
      if (phase === 'light') {
        const c = candles.find((k) => !k.lit);
        if (c) ignite(c);
      } else if (phase === 'blow' || phase === 'pour') {
        hit.dispatchEvent(new KeyboardEvent('keydown', { key: e.key, bubbles: true, cancelable: true }));
      } else tryCut();
    });

    /* ---------- 1. build the cake */
    function hideForBuild() {
      stand.style.opacity = '0';
      for (const el of layerEls) el.style.opacity = '0';
      drips.style.transform = 'scaleY(0)';
      for (const el of pops) el.style.opacity = '0';
      for (const c of candles) c.inner.style.opacity = '0';
    }
    async function buildIn() {
      setPrompt('cake.building');
      const cakeOnly = xmas ? layerEls.filter((el) => !el.classList.contains('ck-cap')) : layerEls; // the icing comes later
      if (reduced && xmas) {
        const show = (els) => Promise.all(els.map((el) => animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, essential: true })));
        await show([stand, ...cakeOnly]);
        await pourIcing();
        await show([...pops, ...candles.map((c) => c.inner)]);
        return;
      }
      if (reduced) {
        await Promise.all([stand, ...layerEls, ...pops, ...candles.map((c) => c.inner)].map((el) => animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, essential: true })));
        drips.style.transform = '';
        await ctx.sleep(500);
        return;
      }
      animate(stand, [{ opacity: 0, transform: 'translateY(14px) scale(0.94)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: 420 });
      await ctx.sleep(100);
      for (const el of cakeOnly) {
        animate(el, [
          { opacity: 0, transform: 'translateY(-96px) scale(1, 1)', easing: 'cubic-bezier(0.55, 0, 0.9, 0.55)' },
          { opacity: 1, transform: 'translateY(0) scale(1, 1)', offset: 0.6 },
          { opacity: 1, transform: 'translateY(0) scale(1.04, 0.9)', offset: 0.76 },
          { opacity: 1, transform: 'translateY(0) scale(0.99, 1.03)', offset: 0.9 },
          { opacity: 1, transform: 'translateY(0) scale(1, 1)' },
        ], { duration: 430, easing: 'ease-out' });
        await ctx.sleep(220);
      }
      await ctx.sleep(90);
      if (xmas) await pourIcing();
      else {
      animate(drips, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 540, easing: 'cubic-bezier(0.3, 0.7, 0.35, 1)' });
      await ctx.sleep(220);
      }
      pops.forEach((el, i) => {
        animate(el, [
          { opacity: 0, transform: 'scale(0.2)' },
          { opacity: 1, transform: 'scale(1.18)', offset: 0.6 },
          { opacity: 1, transform: 'scale(1)' },
        ], { duration: 380, delay: i * 45 });
      });
      ctx.audio.sfx('pop', { pitch: 1.3 });
      await ctx.sleep(100);
      candles.forEach((c, i) => {
        animate(c.inner, [
          { opacity: 0, transform: 'translateY(-26%)' },
          { opacity: 1, transform: 'translateY(3%)', offset: 0.7 },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 380, delay: i * 80, easing: 'cubic-bezier(0.3, 0.8, 0.4, 1)' });
      });
      await ctx.sleep(320 + (total - 1) * 80);
    }

    /* ---------- Christmas: pour the icing */
    /**
     * Hold to pour. Letting go stops the jug and keeps what is on the cake; a tap pours a little. It can't
     * go wrong, so there is nothing to start again.
     */
    async function pourIcing() {
      const jug = props.querySelector('.ck-jug');
      const stream = props.querySelector('.ck-stream');
      const cap = q('.ck-cap');
      const [, top, lip, gloss] = cap.children;
      const [side, shine] = drips.children;
      const icing = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      icing.setAttribute('fill', `url(#${id}-top)`);
      cap.insertBefore(icing, top);
      const later = [top, lip, gloss, shine];   // the finished cake's own icing, shown once it is all poured
      for (const el of later) el.style.opacity = '0';
      drips.style.transform = '';
      const clamp01 = (v) => Math.min(1, Math.max(0, v));
      const draw = (p, flow, now) => {
        const over = clamp01((p - 0.36) / 0.64);
        icing.setAttribute('d', puddle(easeOut(clamp01(p / 0.46))));
        side.setAttribute('d', over ? dripPath((i) => easeInOut(clamp01(over * 1.55 - ((i * 5) % 12) / 22)), clamp01(over * 4)) : '');
        jug.setAttribute('transform', `translate(${SPOUT.x} ${n(SPOUT.y - 8 * (1 - flow))}) rotate(${n(lerp(-4, -50, flow))})`);
        const w = 4.4 * clamp01((flow - 0.45) * 2.4);
        const sway = Math.sin(now / 85) * 0.9;
        stream.setAttribute('d', w > 0.2 ? `M${SPOUT.x - w} ${SPOUT.y - 1}C${n(SPOUT.x - w - 3)} ${SPOUT.y + 26} ${n(CX - w * 0.7 + sway)} 104 ${n(CX - w + sway)} ${YT + 3}Q${CX} ${YT + 8} ${n(CX + w + sway)} ${YT + 3}C${n(CX + w * 0.7 + sway)} 104 ${n(SPOUT.x + w - 3)} ${SPOUT.y + 26} ${SPOUT.x + w * 0.5} ${SPOUT.y}Z` : '');
      };
      draw(0, 0, 0);
      cap.style.opacity = '1';
      jug.style.display = '';
      animate(jug, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, essential: true });

      phase = 'pour';
      stageEl.classList.add('is-holdable');
      renderAria();
      setPrompt('cake.pour');
      focusHit();
      showHint(anchor, 'hold', 600);
      let held = false;
      let until = 0;
      let p = 0;
      const press = (least) => {
        if (!ctx.audio.isUnlocked()) ctx.audio.unlock();
        until = performance.now() + least;
        clearHint();
      };
      const release = () => { if (!held) return; held = false; if (p < 1) showHint(anchor, 'hold', 900); };
      const key = (e) => e.key === ' ' || e.key === 'Enter';
      const offs = [
        ctx.listen(hit, 'pointerdown', (e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          try { hit.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
          held = true;
          press(460);
        }),
        ctx.listen(hit, 'pointerup', release),
        ctx.listen(hit, 'pointercancel', release),
        ctx.listen(hit, 'contextmenu', (e) => e.preventDefault()),
        ctx.listen(hit, 'keydown', (e) => { if (!key(e)) return; e.preventDefault(); if (!e.repeat) { held = true; press(460); } }),
        ctx.listen(hit, 'keyup', (e) => { if (key(e)) { e.preventDefault(); release(); } }),
        ctx.listen(hit, 'blur', release),
        // a screen reader's "activate" has no length: it pours all of it
        ctx.listen(hit, 'click', (e) => { if (e.detail === 0) press(2400); }),
      ];
      await new Promise((resolve, reject) => {
        let raf = 0;
        let last = performance.now();
        let flow = 0;
        let notes = 0;
        const stop = () => { cancelAnimationFrame(raf); reject(abortError()); };
        ctx.signal.addEventListener('abort', stop, { once: true });
        const step = (now) => {
          const dt = Math.min(0.05, (now - last) / 1000);
          last = now;
          const on = held || now < until;
          if (reduced) p = on ? 1 : 0;
          else {
            flow += ((on ? 1 : 0) - flow) * Math.min(1, dt * 13);
            if (flow > 0.62) p = Math.min(1, p + dt / 1.2);
            draw(p, flow, now);
          }
          if (p * 7 > notes + 1 && p < 1) { notes++; ctx.audio.sfx('tap'); } // it sings as it fills
          if (p < 1) { raf = requestAnimationFrame(step); return; }
          ctx.signal.removeEventListener('abort', stop);
          resolve();
        };
        raf = requestAnimationFrame(step);
      });
      for (const off of offs) off();
      clearHint();
      phase = 'build';
      stageEl.classList.remove('is-holdable');
      renderAria();
      side.setAttribute('d', dripPath());
      for (const el of later) animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
      stream.remove();
      animate(jug, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).then(() => jug.remove());
      ctx.audio.sfx('jingle');
      vibrate(14);
      await ctx.sleep(reduced ? 0 : 140);
      icing.remove();
    }

    /* ---------- 2. light the candles */
    function ignite(c) {
      if (c.lit || phase !== 'light') return;
      // Always called from a tap or key press: if sound is still locked (no earlier gesture), this
      // gesture unlocks it, so the song below can actually start.
      if (!ctx.audio.isUnlocked()) ctx.audio.unlock();
      c.lit = true;
      litCount++;
      c.btn.classList.add('is-lit');
      c.btn.setAttribute('aria-disabled', 'true');
      setLit((litCount / total).toFixed(3));
      ctx.audio.sfx('light');
      if (xmas) ctx.audio.sfx('tap'); // quick ones climb a scale
      vibrate(8);
      animate(c.pop, [
        { opacity: 0, transform: 'scale(0.15)' },
        { opacity: 1, transform: 'scale(1.35)', offset: 0.45 },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 460, fill: 'none' });
      const p = clientPoint(c.flame, 0.5, 0.75);
      ctx.fx.sparkles({ x: p.x, y: p.y, count: 9, radius: 22, colors: ['#fff6c8', '#ffd166', '#ffb36b', '#ffffff'] });
      renderAria();
      clearHint();
      if (litCount >= total) {
        phase = 'wish';
        renderAria();
        if (resolveLit) resolveLit();
      } else {
        setPrompt('cake.light', { n: total - litCount, total });
        showHint(candles.find((k) => !k.lit).btn, xmas ? 'slide' : 'tap', 2600);
      }
    }

    /* ---------- 4/5. blow them out */
    function placeRing(pt) {
      const r = stageEl.getBoundingClientRect();
      let x = ANCHOR.x / W;
      let y = ANCHOR.y / H;
      if (pt && r.width) {
        x = Math.min(0.85, Math.max(0.15, (pt.x - r.left) / r.width));
        y = Math.min(0.85, Math.max(0.1, (pt.y - r.top) / r.height));
      }
      ring.style.left = `${n(x * 100)}%`;
      ring.style.top = `${n(y * 100)}%`;
    }

    async function blowOut() {
      ctx.audio.sfx('whoosh');
      setPrompt('cake.wished');
      vibrate([20, 50, 30]);
      ring.classList.remove('is-on');
      for (const c of candles) {
        animate(c.pop, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.1) translateY(20%)' }], { duration: 220, easing: 'ease-in' });
      }
      await ctx.sleep(reduced ? 0 : 200);
      for (const c of candles) {
        c.btn.classList.remove('is-lit');
        animate(c.ember, [{ opacity: 1 }, { opacity: 0.8, offset: 0.3 }, { opacity: 0 }], { duration: 1500, fill: 'none' });
        if (!reduced) {
          const drift = c.i % 2 ? -10 : 12;
          animate(c.smoke, [
            { opacity: 0, transform: 'translate(0, 12%) scale(0.8, 0.7)' },
            { opacity: 1, transform: 'translate(0, -4%) scale(1, 1)', offset: 0.28 },
            { opacity: 0, transform: `translate(${drift}%, -38%) scale(1.25, 1.2)` },
          ], { duration: 2000, delay: c.i * 70, easing: 'ease-out', fill: 'none' });
          for (const p of c.smoke.querySelectorAll('path')) {
            animate(p, [{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: 900, delay: c.i * 60, easing: 'ease-out', fill: 'none' });
          }
        }
      }
      stageEl.classList.remove('is-blowing');
      setBlow('0');
      setLit('0');
      await ctx.sleep(reduced ? 0 : 240);
      ctx.audio.sfx('success');
      ctx.fx.confettiCannons();
      stage.classList.remove('is-dim');
    }

    /* ---------- 6. cut the first slice */
    // The slice layer has the cake's viewBox and box, and its transform-origin is the pivot, so this
    // CSS transform equals the SVG one "translate(px py) rotate(rot) scale(sx sy) translate(-pivot)".
    const pcts = (v, of) => `${((v / of) * 100).toFixed(3)}%`;
    function sliceTransform(px, py, rot, sx, sy) {
      return `translate(${pcts(px - PIVOT.x, W)}, ${pcts(py - PIVOT.y, H)}) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }
    async function cutSlice() {
      ctx.audio.sfx('slice');
      const hideLines = setTimeout(() => { cutLines.style.display = 'none'; }, reduced ? 0 : 560);
      ctx.cleanup(() => clearTimeout(hideLines));
      vibrate([12, 30, 12]);
      cutLines.style.display = '';
      const lines = Array.from(cutLines.querySelectorAll('path'));
      if (!reduced) {
        lines.forEach((p, i) => animate(p, [{ strokeDashoffset: 100, opacity: 1 }, { strokeDashoffset: 0, opacity: 1, offset: 0.5 }, { strokeDashoffset: 0, opacity: 0 }], { duration: 400, delay: i * 35, easing: 'ease-out', fill: 'none' }));
        await ctx.sleep(170);
      }
      bodyWrap.setAttribute('clip-path', `url(#${id}-notch)`);
      faces.style.display = '';
      slice.style.transform = sliceTransform(PIVOT.x, PIVOT.y, 0, 1, 1);
      slice.classList.add('is-out');

      const { x: endX, y: endY, rot: endRot } = SLICE_REST;
      let swapped = false;
      const swap = () => {
        if (swapped) return;
        swapped = true;
        sliceFront.style.display = 'none';
        sliceSideEl.style.opacity = '1';
      };
      if (reduced) {
        swap();
        slice.style.transform = sliceTransform(endX, endY, endRot, SLICE_SCALE, SLICE_SCALE);
        plateShadow.setAttribute('opacity', '0.3');
        cutLines.style.display = 'none';
        return;
      }
      const T = 1080;
      const LIFT = 22;
      slice.classList.add('is-moving');
      let shadow = 0;
      await tween(ctx.signal, T, (t) => {
        const ms = t * T;
        let px; let py; let rot; let sx; let sy;
        if (ms < 260) { // ease forward, out of the cake
          const u = easeOut(ms / 260);
          px = PIVOT.x;
          py = PIVOT.y + 16 * u;
          sx = sy = 1 + 0.05 * u;
          rot = 0;
        } else if (ms < 780) { // lift, turn to show the cut face, glide to the plate
          const u = (ms - 260) / 520;
          const e = easeInOut(u);
          const s = lerp(1.05, SLICE_SCALE, e);
          if (u >= 0.5) swap();
          px = lerp(PIVOT.x, endX, e);
          py = lerp(PIVOT.y + 16, endY - LIFT, e) - 26 * Math.sin(Math.PI * u);
          rot = lerp(0, -9, e);
          sx = s * Math.max(0.02, Math.abs(Math.cos(Math.PI * u)));
          sy = s;
        } else { // settle onto the plate with a soft squash
          swap();
          const u = (ms - 780) / (T - 780);
          const drop = Math.min(1, u / 0.4);
          const squash = u < 0.4 ? 0 : Math.sin(((u - 0.4) / 0.6) * Math.PI) * (1 - (u - 0.4) / 0.6) * 1.6;
          px = endX;
          rot = lerp(-9, endRot, easeOut(u));
          sx = SLICE_SCALE * (1 + 0.05 * squash);
          sy = SLICE_SCALE * (1 - 0.08 * squash);
          py = lerp(endY - LIFT, endY, easeIn(drop)) + SIDE_HALF * SLICE_SCALE * 0.08 * squash;
          // the shadow under the slice lives in the cake SVG: touch it only when it visibly changes
          const s = Math.round(Math.min(0.3, Math.max(0, (u - 0.4) * 0.75)) * 20) / 20;
          if (s !== shadow) { shadow = s; plateShadow.setAttribute('opacity', String(s)); }
        }
        slice.style.transform = sliceTransform(px, py, rot, sx, sy);
      });
      plateShadow.setAttribute('opacity', '0.3');
      slice.classList.remove('is-moving'); // re-rasterised once, crisp at its final size
    }

    /* ---------- Christmas: the knife and the coin */
    const knife = xmas ? props.querySelector('.ck-knife') : null;
    const knifeAt = (x, y) => knife.setAttribute('transform', `translate(${n(x)} ${n(y)})`);
    function readyKnife() {
      knifeAt(CX + 2, YT - 8);
      knife.style.display = '';
      animate(knife, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, essential: true });
    }
    /** Down through the front of the cake, then out of the way. */
    async function chop() {
      knife.classList.add('is-cutting');
      if (reduced) { knife.remove(); return; }
      await tween(ctx.signal, 330, (t) => knifeAt(CX + 2, lerp(YT - 8, YB + RY - 10, easeIn(t) * 0.55 + t * 0.45)));
      animate(knife, [{ opacity: 1 }, { opacity: 0 }], { duration: 260 });
      await tween(ctx.signal, 260, (t) => knifeAt(CX + 2 + 60 * easeOut(t), YB + RY - 10 - 34 * easeOut(t)));
      knife.remove();
    }
    /** It jumps out of the slice, turns to show itself, drops onto the plate and rings until it lies flat. */
    async function dropCoin() {
      const coin = props.querySelector('.ck-coin');
      const put = (x, y, sx, sy) => coin.setAttribute('transform', `translate(${n(x)} ${n(y)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})`);
      const FLAT = 0.46;
      coin.style.display = '';
      if (reduced) { put(COIN_REST.x, COIN_REST.y, 1, FLAT); return; }
      const a = { x: SLICE_REST.x - 6, y: SLICE_REST.y - 2 };
      const b = { x: CX + 34, y: YB - 36 };
      let rang = false;
      await tween(ctx.signal, 1500, (t) => {
        const ms = t * 1500;
        if (ms < 480) {
          const u = ms / 480;
          const e = easeOut(u);
          const s = lerp(0.5, 2.5, e);
          put(lerp(a.x, b.x, e), lerp(a.y, b.y, e), s * Math.max(0.1, Math.abs(Math.cos(u * Math.PI * 3))), s);
        } else if (ms < 860) {                                  // held up for a moment
          const u = (ms - 480) / 380;
          put(b.x, b.y - 3 * Math.sin(Math.PI * u), 2.5 * Math.max(0.1, Math.abs(Math.cos(Math.PI * easeInOut(u)))), 2.5);
        } else if (ms < 1120) {
          const u = (ms - 860) / 260;
          const s = lerp(2.5, 1, u);
          put(lerp(b.x, COIN_REST.x, u), lerp(b.y, COIN_REST.y, u * u), s, s * lerp(1, FLAT, u));
        } else {
          if (!rang) { rang = true; ctx.audio.sfx('coin'); vibrate([8, 60, 5]); }
          const u = (ms - 1120) / 380;
          put(COIN_REST.x, COIN_REST.y - 9 * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u), 1, FLAT + 0.18 * Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u));
        }
      });
    }

    /* ---------- 7. the handwritten line */
    async function typeWish() {
      typing.started = true;
      const full = wishText();
      wishSr.textContent = full;
      wish.classList.add('is-typing');
      if (reduced) {
        wishTyped.textContent = full;
      } else {
        const parts = graphemes(full, ctx.lang());
        for (let i = 1; i <= parts.length && !typing.done; i++) {
          wishTyped.textContent = parts.slice(0, i).join('');
          await ctx.sleep(/[,،!।]/.test(parts[i - 1]) ? 170 : 45);
        }
      }
      typing.done = true;
      wishTyped.textContent = wishText();
      wish.classList.remove('is-typing');
      wish.classList.add('is-done');
    }

    /* ---------- 8. feed the viewer: the slice flies at the screen, then the film moves on */
    async function feedViewer() {
      if (reduced) return;
      const r = stageEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // the viewer: the middle of the screen, a little below centre, in stage units
      const aimPt = { x: window.innerWidth / 2, y: window.innerHeight * 0.78 };
      const aimX = ((aimPt.x - r.left) / r.width) * W;
      const aimY = ((aimPt.y - r.top) / r.height) * H;
      const rest = { x: SLICE_REST.x, y: SLICE_REST.y, rot: SLICE_REST.rot, s: SLICE_SCALE };
      const pull = { x: rest.x - 8, y: rest.y + 6, rot: -7, s: SLICE_SCALE * 0.92 }; // a small pull back, like a spoon
      const T = 1500;
      let shadow = 0.3;
      let bit = false;
      ctx.audio.sfx('whoosh');
      slice.classList.add('is-moving', 'is-feeding');
      await tween(ctx.signal, T, (t) => {
        const ms = t * T;
        // the shadow on the plate goes as the slice leaves it
        const sh = Math.round(0.3 * (1 - Math.min(1, ms / 260)) * 20) / 20;
        if (sh !== shadow) { shadow = sh; plateShadow.setAttribute('opacity', String(sh)); }
        let px; let py; let rot; let sx; let sy; let op = 1;
        if (ms < 160) { // pull back a touch
          const u = easeOut(ms / 160);
          px = lerp(rest.x, pull.x, u);
          py = lerp(rest.y, pull.y, u);
          rot = lerp(rest.rot, pull.rot, u);
          sx = sy = lerp(rest.s, pull.s, u);
        } else if (ms < 1000) { // fly in: swoop up and across, growing as it comes at the viewer
          const u = (ms - 160) / 840;
          const e = easeInOut(u);
          px = lerp(pull.x, aimX, e);
          py = lerp(pull.y, aimY, e) - 60 * Math.sin(Math.PI * u);
          rot = lerp(pull.rot, 0, e);
          sx = sy = lerp(pull.s, FEED_SCALE, easeIn(u));
        } else if (ms < 1200) { // arrive: a small squash, like a bite
          const u = (ms - 1000) / 200;
          const k = Math.sin(Math.PI * u);
          px = aimX;
          py = aimY;
          rot = 0;
          sx = FEED_SCALE * (1 + 0.05 * k);
          sy = FEED_SCALE * (1 - 0.07 * k);
          if (!bit) { bit = true; ctx.fx.sparkles({ x: aimPt.x, y: aimPt.y, count: 16, radius: 70 }); }
        } else { // pass the viewer and fade out
          const u = (ms - 1200) / 300;
          px = aimX;
          py = aimY;
          rot = 0;
          sx = sy = FEED_SCALE * (1 + 0.15 * u);
          op = 1 - u;
        }
        slice.style.transform = sliceTransform(px, py, rot, sx, sy);
        if (op < 1) slice.style.opacity = String(op);
      });
      slice.classList.remove('is-out', 'is-moving', 'is-feeding');
    }

    /* ---------- Christmas: Santa delivers the reasons as gifts ---------- */
    async function playSanta() {
      phase = 'santa';
      renderAria();
      const reasons = (ctx.gift.reasons || []).map((r) => String(r || '').trim()).filter(Boolean).slice(0, 5);
      setPrompt(reasons.length ? 'cake.santa' : 'cake.santaEmpty');
      const layer = h('div', { class: 'ck-santa', attrs: { 'aria-live': 'polite' } });
      const sled = h('div', { class: 'ck-santa__sled', attrs: { 'aria-hidden': 'true' } }, fromHTML(santaSleighMarkup(id)));
      const gifts = h('ul', { class: 'ck-santa__gifts', attrs: { role: 'list' } });
      layer.append(sled, gifts);
      stage.append(layer);
      ctx.cleanup(() => layer.remove());

      ctx.audio.sfx('jingle', { pitch: 0.9 });
      setTimeout(() => { if (!ctx.signal.aborted) ctx.audio.sfx('whoosh'); }, 180);
      if (reduced) {
        sled.style.transform = 'translateX(0)';
        sled.classList.add('is-in');
        await ctx.sleep(400);
      } else {
        await animate(sled, [
          { transform: 'translateX(110%) translateY(8px)' },
          { transform: 'translateX(-8%) translateY(0)', offset: 0.72 },
          { transform: 'translateX(-18%) translateY(2px)' },
        ], { duration: 2200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
      }
      sled.classList.add('is-parked');

      if (!reasons.length) {
        await ctx.sleep(reduced ? 600 : 1400);
        await animate(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'both' });
        layer.remove();
        return;
      }

      setPrompt('cake.santaGifts');
      let opened = 0;
      let resolveAll;
      const allOpen = new Promise((r) => { resolveAll = r; });
      const items = reasons.map((text, i) => {
        const label = h('span', { class: 'ck-santa__note' });
        const btn = h('button', {
          class: 'ck-santa__gift',
          type: 'button',
          style: { '--wrap': SANTA_WRAP[i % SANTA_WRAP.length], '--paper': SANTA_PAPER[i % SANTA_PAPER.length] },
        }, h('span', { class: 'ck-santa__box', attrs: { 'aria-hidden': 'true' } }), label);
        btn.setAttribute('aria-label', ctx.t('cake.santaGiftAria', { n: i + 1 }));
        gifts.append(btn);
        return { text, btn, label, open: false };
      });

      for (const [i, item] of items.entries()) {
        await ctx.sleep(reduced ? 40 : 120 + i * 90);
        item.btn.classList.add('is-in');
        ctx.audio.sfx('thud');
      }

      const openGift = (item) => {
        if (item.open) return;
        item.open = true;
        opened++;
        item.btn.classList.add('is-open');
        item.label.textContent = item.text;
        item.btn.setAttribute('aria-label', item.text);
        ctx.audio.sfx('pop', { pitch: 1.05 + opened * 0.04 });
        ctx.audio.sfx('paper');
        vibrate(10);
        const r = item.btn.getBoundingClientRect();
        ctx.fx.confetti({
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          count: 16,
          power: 280,
          spread: 300,
          angle: -90,
          gravity: 760,
          shapes: ['circle', 'rect'],
          colors: [SANTA_WRAP[opened % SANTA_WRAP.length], SANTA_PAPER[opened % SANTA_PAPER.length], '#ffdf8e'],
        });
        if (opened === items.length) resolveAll();
      };

      for (const item of items) {
        ctx.listen(item.btn, 'click', () => openGift(item));
      }
      ctx.listen(document, 'keydown', (e) => {
        if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
        if (e.target instanceof Element && e.target.closest('button, a, input, textarea, select')) return;
        const next = items.find((x) => !x.open);
        if (!next) return;
        e.preventDefault();
        openGift(next);
      });

      showHint(items[0].btn, 'tap', 900);
      await guard(allOpen);
      clearHint();
      setPrompt('cake.santaDone');
      await ctx.sleep(reduced ? 500 : 1100);
      await animate(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: 480, fill: 'both' });
      layer.remove();
    }

    /* ================================================================ run */
    hideForBuild();
    await buildIn();

    // 2. light
    phase = 'light';
    stageEl.classList.add('is-lighting');
    renderAria();
    setPrompt('cake.light', { n: total, total });
    focusHit();
    const lit = new Promise((resolve) => { resolveLit = resolve; });
    showHint(candles[0].btn, xmas ? 'slide' : 'tap', xmas ? 700 : 1800);
    await guard(lit);
    stageEl.classList.remove('is-lighting');
    // From here on the whole cake is the control. Retire the candle buttons, and keep a keyboard
    // user's focus on the cake rather than on a button that is leaving the accessibility tree.
    if (candlesWrap.contains(document.activeElement)) {
      try { hit.focus({ preventScroll: true }); } catch { /* ignore */ }
    }
    for (const c of candles) c.btn.tabIndex = -1;
    candlesWrap.inert = true;
    candlesWrap.setAttribute('aria-hidden', 'true');
    setPrompt('cake.allLit', { total }, { twinkle: !xmas });

    if (xmas) {
      await ctx.sleep(reduced ? 400 : 700);
      await playSanta();
    } else {
    // 3. all lit: song, dim the room, make a wish — wait for birthday to start so it lands on the cue
    await ctx.sleep(reduced ? 150 : 380);
    await ctx.audio.playMusic('birthday', { fade: 0.35, then: 'theme' });
    ctx.audio.sfx('sparkle');
    stage.classList.add('is-dim');
    {
      const r = candlesWrap.getBoundingClientRect();
      ctx.fx.sparkles({ x: r.left + r.width / 2, y: r.top + r.height * 0.22, count: 16, radius: 60, colors: ['#fff6c8', '#ffd166', '#ffffff', '#ffc2d4'] });
    }
    await ctx.sleep(2400);

    // 4. press & hold to blow
    phase = 'blow';
    stageEl.classList.add('is-holdable');
    renderAria();
    setPrompt('cake.blow', { total });
    focusHit();
    showHint(anchor, 'hold', 450);
    let loop = null;
    let lastPointer = null;
    let lastP = 0;
    let maxP = 0;
    const stopLoop = () => { if (loop) { loop.stop(); loop = null; } };
    ctx.cleanup(stopLoop);
    ctx.listen(hit, 'pointerdown', (e) => { lastPointer = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    await holdGesture(hit, {
      ms: BLOW_MS,
      signal: ctx.signal,
      onStart() {
        clearHint();
        placeRing(lastPointer && performance.now() - lastPointer.t < 150 ? lastPointer : null);
        stageEl.classList.add('is-blowing');
        ring.classList.add('is-on');
        ringFill.style.strokeDashoffset = '100';
        lastP = 0;
        maxP = 0;
        stopLoop();
        loop = ctx.audio.blowLoop();
        setPrompt('cake.blowing');
      },
      onProgress(p) {
        if (p === 0 && lastP > 0) stageEl.classList.remove('is-blowing'); // released: let the flames spring back
        lastP = p;
        maxP = Math.max(maxP, p);
        setBlow(p.toFixed(3));
        ringFill.style.strokeDashoffset = String(n(100 - p * 100));
        if (loop) loop.setLevel(p);
      },
      onCancel() {
        stageEl.classList.remove('is-blowing');
        ring.classList.remove('is-on');
        stopLoop();
        // a quick tap gets the instruction again; a real attempt gets encouragement
        if (maxP < 0.18) {
          setPrompt('cake.blow', { total });
          showHint(anchor, 'hold', 300);
        } else {
          setPrompt('cake.blowAgain');
          showHint(anchor, 'hold', 2400);
        }
      },
    });
    stopLoop();
    clearHint();
    phase = 'blown';
    stageEl.classList.remove('is-holdable');
    renderAria();
    await blowOut();
    // Hand the soundtrack back to the theme after the blow — don't let Happy Birthday run into balloons.
    ctx.audio.playMusic('theme', { fade: 1.2 });
    await ctx.sleep(1400);
    }

    // 6. cut a slice
    phase = 'cut';
    cutArmedAt = performance.now();
    renderAria();
    setPrompt('cake.cut');
    plate.style.display = '';
    animate(plate, [{ opacity: 0, transform: 'translateY(10px) scale(0.9)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
    focusHit();
    if (xmas) { readyKnife(); stageEl.classList.add('is-holdable'); }
    showHint(anchor, 'tap', xmas ? 1800 : 700);
    const cut = new Promise((resolve) => { resolveCut = resolve; });
    await guard(cut);
    renderAria();
    if (xmas) { chop().catch(() => {}); await ctx.sleep(reduced ? 0 : 150); }
    await cutSlice();
    if (!xmas) ctx.audio.sfx('sparkle');
    if (!xmas) {
      const r = stageEl.getBoundingClientRect();
      ctx.fx.sparkles({ x: r.left + (PLATE.x / W) * r.width, y: r.top + ((PLATE.y - 40) / H) * r.height, count: 14, radius: 44 });
    }

    // 7. the first slice + handwritten line
    phase = 'done';
    if (document.activeElement === hit) hit.blur();
    hit.hidden = true; // nothing left to do with the cake; "tap anywhere" takes over
    renderAria();
    setPrompt('cake.sliced');
    if (xmas) await dropCoin();
    else await ctx.sleep(reduced ? 0 : 260);
    await typeWish();
    await ctx.sleep(reduced ? 0 : 350);

    // 8. tap anywhere: the slice is fed to the viewer, then the film moves on
    await ctx.tapAnywhere();
    await feedViewer();
  },
};
