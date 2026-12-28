/**
 * The palace from the front, at dusk. x = 0 is its middle, y = 0 the ground, up is negative. The windows are dark
 * here; evening.js lights them one after the other.
 *
 *   tones(colour)              its stone, plaster and brass in the evening light of a colour
 *   facade(tones)              the markup: 356 wide, 292 high
 *   middle(tones)              its middle alone, for whoever comes closer: the gate, the balcony, the large dome
 *   inTheAir(tones, markup)    the same in the light of the evening
 *   stoneGrain(tones)          the grain of its stone (../art.js drawing())
 *   PORTAL                     { w, high, rise }: the opening the doors are in
 *   WINDOWS                    [{ name, x, y }]: where which lit window goes
 *   litDrawings(colour)        arcadeLit, jaliLit, towerLit, bayLit, hallLit, nestLit, kioskLit
 *   LIGHT                      { bright, warm, ember }: the colours of lamps
 *   opening(w, high, rise, n)  a doorway with a scalloped arch as a path, standing on y = 0; arch: only its top
 *   lattice(id, colour)        stone cut like lace, as a <pattern>
 */
import { drawing } from '../art.js';
import { darker, grainAll, leaf, lighter, lobes, mix, petal, put, r, ring, times } from './svg.js';

export const PORTAL = Object.freeze({ w: 44, high: 78, rise: 20 });

export function tones(c) {
  const [night, dusk, rose] = c.sky;
  const stone = mix('#dd9f70', rose, 0.18);
  const light = lighter(stone, 0.42);
  return {
    stone, light, pale: mix(lighter(stone, 0.7), rose, 0.06), shade: mix(stone, mix(dusk, '#5a2a26', 0.45), 0.5), dark: mix('#3a1a1c', night, 0.45), inlay: mix(c.main, dusk, 0.12),
    dome: mix('#fff0d8', rose, 0.2), domeShade: mix(mix(dusk, rose, 0.4), '#8a5a58', 0.4), gold: c.gold, goldPale: c.goldPale, goldDeep: c.goldDeep, air: dusk,
  };
}

/** Lobes along an arch, with a point in the middle, as the palaces of the north have them: from (x - w / 2, y) to (x + w / 2, y). */
export function arch(w, rise, n = 9, y = 0, x = 0) {
  const at = (i) => { const a = (Math.PI * i) / n; return [x - Math.cos(a) * (w / 2), y - (Math.sin(a) ** 0.82) * rise]; };
  return times(n, (i) => {
    const [[x0, y0], [x1, y1]] = [at(i), at(i + 1)];
    if (i === (n - 1) / 2) return `Q${r(x + (x0 - x) * 0.25)} ${r(y0 - rise * 0.03)} ${r(x)} ${r(y - rise * 1.13)}Q${r(x + (x1 - x) * 0.25)} ${r(y1 - rise * 0.03)} ${r(x1)} ${r(y1)}`;
    const chord = r(Math.hypot(x1 - x0, y1 - y0) * 0.56);
    return `A${chord} ${chord} 0 0 1 ${r(x1)} ${r(y1)}`;
  });
}
export const opening = (w, high, rise, n) => `M${r(-w / 2)} 0V${-high}${arch(w, rise, n, -high)}V0Z`;

const rect = (x, y, w, h, fill) => `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="${fill}"/>`;

/** An eave: a thin stone roof that slopes out over the wall, with its shadow. brackets: how many hold it. */
function eave(p, x0, x1, y, { over = 5, brackets = 0, deep = 8 } = {}) {
  const wide = x1 - x0;
  const ribs = Math.round(wide / 4.4);
  return `<path d="M${x0} ${y}H${x1}V${y + deep}H${x0}Z" fill="${p.dark}" opacity=".32"/>${times(brackets, (i) => { const x = r(x0 + ((i + 0.5) * wide) / brackets); return `<path d="M${x - 1.2} ${y}h2.4v3q-.2 2.2 -1.2 3q-1 -.8 -1.2 -3z" fill="${p.light}"/>`; })}
    <path d="M${x0} ${y - 5}H${x1}L${x1 + over} ${y}H${x0 - over}Z" fill="${p.light}"/><path d="M${x0 - over} ${y}H${x1 + over}V${y + 1.6}H${x0 - over}Z" fill="${p.shade}"/><path d="M${x0} ${y - 5}H${x1}" stroke="${p.pale}" stroke-width=".9"/><path d="${times(ribs - 1, (i) => `M${r(x0 + ((i + 1) * wide) / ribs)} ${y - 4.6}L${r(x0 - over + ((i + 1) * (wide + 2 * over)) / ribs)} ${y}`)}" stroke="${p.stone}" stroke-width=".5"/>`;
}
function merlons(p, x0, x1, y, size = 5.4) {
  const n = Math.round((x1 - x0) / size);
  const s = (x1 - x0) / n;
  return `<path d="${times(n, (i) => `M${r(x0 + i * s + 0.5)} ${y}v${r(-size * 0.62)}q${r(s * 0.08)} ${r(-size * 0.5)} ${r(s / 2 - 0.5)} ${r(-size * 0.86)}q${r(s * 0.34)} ${r(size * 0.36)} ${r(s / 2 - 0.5)} ${r(size * 0.86)}v${r(size * 0.62)}z`)}" fill="${p.pale}"/>`;
}
/** A band with little inlaid stones. */
const inlaid = (p, x0, x1, y, h, step = 7) => `${rect(x0, y, x1 - x0, h, p.light)}<path d="M${x0} ${y}H${x1}M${x0} ${y + h}H${x1}" stroke="${p.shade}" stroke-width=".6"/>${times(Math.floor((x1 - x0) / step), (i) => `<path d="M${r(x0 + (x1 - x0 - Math.floor((x1 - x0) / step) * step) / 2 + (i + 0.5) * step)} ${r(y + h / 2 - h * 0.32)}l${r(h * 0.3)} ${r(h * 0.32)}l${r(-h * 0.3)} ${r(h * 0.32)}l${r(-h * 0.3)} ${r(-h * 0.32)}z" fill="${p.inlay}"/>`)}`;
const rail = (p, x, y, w, h) => `${rect(x - w / 2, y - h, w, h, p.light)}${rect(x - w / 2, y - h, w, h, 'url(#rail)')}<path d="M${r(x - w / 2 - 0.6)} ${r(y - h)}H${r(x + w / 2 + 0.6)}" stroke="${p.pale}" stroke-width="1.4"/>`;
const niche = (p, x, y, w, high, rise, inside) => put(x, y, `<path d="${opening(w + 4.6, high, rise + 2.8, 9)}" fill="${p.pale}"/><path d="${opening(w + 2.6, high, rise + 1.8, 9)}" fill="${p.shade}"/><path d="${opening(w, high, rise, 9)}" fill="${inside}"/>`);

const finial = (p, h) => `<path d="M0 0V${-h}" stroke="${p.goldDeep}" stroke-width="1"/><ellipse cy="${r(-h * 0.2)}" rx="${r(h * 0.17)}" ry="${r(h * 0.12)}" fill="${p.gold}"/><circle cy="${r(-h * 0.46)}" r="${r(h * 0.12)}" fill="${p.goldPale}"/><circle cy="${r(-h * 0.68)}" r="${r(h * 0.07)}" fill="${p.gold}"/>`;

/** A ribbed dome, w wide, on a collar of lotus petals. */
function domeFront(p, w, h) {
  const side = (k) => `M${r(-w * 0.44 * k)} 0C${r(-w * 0.64 * k)} ${r(-h * 0.36)} ${r(-w * 0.36 * k)} ${r(-h * 0.74)} 0 ${r(-h)}`;
  const far = `C${r(w * 0.36)} ${r(-h * 0.74)} ${r(w * 0.64)} ${r(-h * 0.36)} ${r(w * 0.44)} 0`;
  return `<path d="${side(1)}${far}Z" fill="${p.dome}"/><path d="M0 ${r(-h)}${far}H${r(w * 0.1)}C${r(w * 0.3)} ${r(-h * 0.4)} ${r(w * 0.16)} ${r(-h * 0.76)} 0 ${r(-h)}Z" fill="${p.domeShade}" opacity=".6"/>
    <g fill="none" stroke="${p.domeShade}" stroke-width=".6" opacity=".7">${[0.68, 0.34, -0.34, -0.68].map((k) => `<path d="${side(k)}"/>`).join('')}</g><path d="M${r(-w * 0.39)} ${r(-h * 0.24)}C${r(-w * 0.39)} ${r(-h * 0.44)} ${r(-w * 0.3)} ${r(-h * 0.62)} ${r(-w * 0.16)} ${r(-h * 0.8)}" fill="none" stroke="#fff" stroke-width="${r(w * 0.04)}" stroke-linecap="round" opacity=".6"/>
    ${times(9, (i) => put(-w * 0.41 + (i * w * 0.82) / 8, 1, `<path d="${leaf(h * 0.2, w * 0.15)}" fill="${i % 2 ? p.light : p.pale}" stroke="${p.shade}" stroke-width=".35"/>`, { turn: (i - 4) * -2.4 }))}${rect(-w * 0.46, 0, w * 0.92, 2.4, p.light)}<g transform="translate(0 ${r(-h + 1)})">${finial(p, h * 0.34)}</g>`;
}

/** An open pavilion on a roof, w wide, its eave `high` above the floor, with a dome on top. */
function pavilion(p, w, high, domeW, domeH, bays) {
  const bay = w / bays;
  const rise = Math.min(bay * 0.5, high * 0.34);
  return `${rect(-w / 2 - 2, -2.6, w + 4, 2.6, p.light)}${rect(-w / 2, -high, w, high - 2.6, p.light)}${times(bays, (i) => put(-w / 2 + bay * (i + 0.5), -2.6, `<path d="${opening(bay - 2, high - 7 - rise, rise, 7)}" fill="${p.dark}"/>`))}${rect(-w / 2, -high, w, 2.4, p.shade)}
    ${put(0, -high, eave(p, -w / 2 - 1, w / 2 + 1, 0, { deep: 0 }))}${rect(-domeW * 0.42, -high - 8, domeW * 0.84, 4, p.stone)}${put(0, -high - 8, domeFront(p, domeW, domeH))}`;
}

/** A row of jali: stone cut like lace. */
export const lattice = (id, colour, size = 3.2, width = 0.7) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><path d="M0 0L${size} ${size}M${size} 0L0 ${size}" stroke="${colour}" stroke-width="${width}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r(size * 0.2)}" fill="${colour}"/></pattern>`;

/* ---------------------------------------------------------------- the parts of the front. side: -1 left, 1 right */
const ARCADE = [61, 87, 113];
const FLOOR = -62;
/** The same thing on both sides, not mirrored, so that the light stays where it is. */
const between = (side, x0, x1) => (side > 0 ? [x0, x1] : [-x1, -x0]);

function wing(p, side) {
  const [x0, x1] = between(side, 40, 128);
  const bays = ARCADE.map((x) => x * side).sort((a, b) => a - b);
  const star = (x) => put(x, -51, `<path d="${lobes(6, 2, 0.6)}" fill="${p.inlay}"/>`);
  const pillars = [bays[0] - 13, bays[0] + 13, bays[1] + 13, bays[2] + 13];
  return `${rect(x0, -140, 88, 140, 'url(#wall)')}${bays.map((x) => `<path d="M${x - 11} -4V-57H${x + 11}V-4" fill="none" stroke="${p.light}" stroke-width=".8"/>${star(x - 8.4)}${star(x + 8.4)}${niche(p, x, -4, 18, 29, 15, p.dark)}`).join('')}${pillars.map((x) => `${rect(x - 1.8, -57, 3.6, 53, 'url(#column)')}${rect(x - 3, -40, 6, 2.4, p.pale)}${rect(x - 3, -6, 6, 3, p.pale)}`).join('')}
    ${inlaid(p, x0, x1, FLOOR - 7, 7)}${bays.map((x) => `${niche(p, x, -86, 13, 15, 9, p.dark)}${rect(x - 13, -78, 26, 2.2, p.pale)}<path d="M${x - 10.4} -76l2.6 5M${x + 10.4} -76l-2.6 5" stroke="${p.shade}" stroke-width="1.5" stroke-linecap="round"/>${rail(p, x, -78, 24, 10)}`).join('')}
    ${rect(x0, -134, 88, 8, p.stone)}${inlaid(p, x0, x1, -133, 6, 6)}${eave(p, x0, x1, -121, { brackets: 10 })}${merlons(p, x0, x1, -134)}${put(bays[1], -138, pavilion(p, 25, 22, 26, 23, 2))}`;
}

function tower(p, side) {
  const [x0, x1] = between(side, 126, 172);
  const mid = (x0 + x1) / 2;
  const bay = `<path d="M-17 0H17L11 8Q0 12.4 -11 8Z" fill="${p.shade}"/><path d="M-17 0H17L15 3.2H-15Z" fill="${p.pale}"/>${rect(-15.6, -34, 31.2, 34, p.stone)}${[-10, 0, 10].map((x) => niche(p, x, -9, 6.4, 12, 5, p.dark)).join('')}${rail(p, 0, 0, 32, 9.6)}${eave(p, -16, 16, -32, { over: 4.4, deep: 3 })}<path d="M-15 -37C-12 -45 -5 -47.6 0 -49C5 -47.6 12 -45 15 -37Z" fill="${p.dome}"/><path d="M0 -49C5 -47.6 12 -45 15 -37H4Z" fill="${p.domeShade}" opacity=".6"/>${put(0, -48, finial(p, 7))}`;
  return `${rect(x0, -164, 12, 164, p.light)}${rect(x0 + 12, -164, 22, 164, 'url(#wall)')}${rect(x0 + 34, -164, 12, 164, p.shade)}<path d="M${x0 + 12} 0V-164M${x0 + 34} 0V-164" stroke="${p.pale}" stroke-width=".7" opacity=".8"/>
    ${niche(p, mid, -5, 15, 30, 12, p.shade)}${put(mid, -21, `${ring(8, () => `<path d="${petal(6, 3.2)}" fill="${p.inlay}"/>`)}<circle r="1.5" fill="${p.goldPale}"/>`)}${inlaid(p, x0, x1, FLOOR - 7, 7)}${put(mid, -80, bay)}${inlaid(p, x0, x1, -158, 6, 6)}
    ${eave(p, x0 - 1, x1 + 1, -147, { brackets: 6 })}${merlons(p, x0 - 1, x1 + 1, -158)}${put(mid, -163, pavilion(p, 34, 26, 36, 32, 3))}`;
}

/** The doorway: a red panel in a frame, a deep arch, and in it the dark where the doors stand. */
function portal(p) {
  const { w, high, rise } = PORTAL;
  return `<path d="M-33 0V-110H33V0Z" fill="${p.pale}"/><path d="M-31.6 0V-108.6H31.6V0Z" fill="${p.inlay}"/><path d="M-30 0V-107H30V0" fill="none" stroke="${p.goldPale}" stroke-width=".7" opacity=".85"/>
    ${[-1, 1].map((s) => put(s * 21.6, -98, `<path d="${lobes(8, 6, 1.2)}" fill="${p.pale}"/>${ring(8, () => `<path d="${petal(4.6, 2.4)}" fill="${p.inlay}"/>`)}<circle r="1.2" fill="${p.gold}"/>${times(5, (i) => `<path d="${leaf(5, 2)}" transform="translate(${s * 5} ${10 + i * 8}) rotate(${s * (i % 2 ? 30 : -30)})" fill="${p.goldPale}" opacity=".5"/>`)}`)).join('')}
    <path d="${opening(w + 7, high, rise + 3.4, 11)}" fill="${p.pale}"/><path d="${opening(w + 4, high, rise + 2, 11)}" fill="${p.stone}"/><path d="M${w / 2} 0h2V${-high}h-2z" fill="${p.shade}"/><path d="${opening(w + 1.2, high, rise + 0.6, 11)}" fill="${p.shade}"/><path d="${opening(w, high, rise, 11)}" fill="${p.dark}"/>`;
}

function gate(p) {
  const half = 41;
  const turret = (x) => put(x, -164, `${rect(-3.4, -14, 6.8, 16, p.light)}${rect(0.6, -14, 2.8, 16, p.shade)}${rect(-4.8, -15.4, 9.6, 2, p.pale)}${put(0, -15.4, domeFront(p, 10, 10))}`);
  return `${rect(-half, -166, half * 2, 166, 'url(#wall)')}${rect(-half, -166, 4, 166, p.light)}${rect(half - 4, -166, 4, 166, p.shade)}${portal(p)}${inlaid(p, -half, half, -118, 7)}
    ${put(0, -121, `<path d="M-32 0H32L24 5H-24Z" fill="${p.shade}"/><path d="M-33 -1.4H33L30 1.6H-30Z" fill="${p.pale}"/>${rect(-30, -34, 60, 32.6, p.stone)}${[-20, 0, 20].map((x) => niche(p, x, -10, 13.6, 10, 7.6, p.dark)).join('')}${rail(p, 0, -1.4, 62, 10)}${eave(p, -31, 31, -33, { deep: 3 })}`)}
    ${merlons(p, -half, half, -164)}${turret(-half + 1)}${turret(half - 1)}`;
}

/** What the walls and the portal are painted with. */
const wallDefs = (p) => `<linearGradient id="wall" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${p.stone}"/><stop offset="1" stop-color="${mix(p.stone, p.light, 0.5)}"/></linearGradient><linearGradient id="column" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${p.pale}"/><stop offset=".5" stop-color="${p.light}"/><stop offset="1" stop-color="${p.shade}"/></linearGradient>${lattice('rail', p.shade)}`;

const hall = (p) => put(0, -166, `${rect(-29, -5, 58, 6, p.stone)}${put(0, -4, pavilion(p, 50, 35, 58, 56, 3))}`);
const plinth = (p) => `<path d="M-178 0V-4H-33V0ZM33 0V-4H178V0Z" fill="${p.pale}"/><path d="M-178 -.6H178" stroke="${p.shade}" stroke-width="1.2"/>`;

export const facade = (p) => `<defs>${wallDefs(p)}</defs>${hall(p)}${wing(p, -1)}${wing(p, 1)}${tower(p, -1)}${tower(p, 1)}${gate(p)}${plinth(p)}`;
export const middle = (p) => `<defs>${wallDefs(p)}</defs>${hall(p)}${gate(p)}${plinth(p)}`;

/** The evening on the stone: cool air at the top, the light of the lamps from below, and a grain. */
export function inTheAir(p, body, { x = -180, y = -300, w = 360, h = 304 } = {}) {
  return `<defs><mask id="shape" mask-type="alpha" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><use href="#body"/></mask>
      <linearGradient id="air" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-300" y2="0"><stop offset="0" stop-color="${p.air}" stop-opacity=".2"/><stop offset=".5" stop-color="${p.air}" stop-opacity=".1"/><stop offset=".72" stop-color="#ff9d4a" stop-opacity=".06"/><stop offset="1" stop-color="#ffb45c" stop-opacity=".34"/></linearGradient></defs>
    <g id="body">${body}</g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#air)" mask="url(#shape)"/>`;
}
export const stoneGrain = (p) => grainAll(darker(p.shade, 0.4), 0.36, { f: 0.7 });

/* ---------------------------------------------------------------- the lit windows */
/** Behind a railing the light begins at its upper edge. */
export const WINDOWS = Object.freeze([
  ...[-1, 1].flatMap((s) => [...ARCADE.map((x) => ({ name: 'arcadeLit', x: s * x, y: -4 })), ...ARCADE.map((x) => ({ name: 'jaliLit', x: s * x, y: -88.8 })), { name: 'towerLit', x: s * 149, y: -90.4 }, { name: 'nestLit', x: s * 149, y: -165.6 }, { name: 'kioskLit', x: s * 87, y: -140.6 }]),
  { name: 'bayLit', x: 0, y: -133.2 }, { name: 'hallLit', x: 0, y: -172.6 },
]);
export const LIGHT = Object.freeze({ bright: '#fff4cf', warm: '#ffcf74', ember: '#e98a3c' });

export function litDrawings(c) {
  const p = tones(c);
  const glow = `<linearGradient id="lit" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${LIGHT.ember}"/><stop offset=".45" stop-color="${LIGHT.warm}"/><stop offset="1" stop-color="${LIGHT.bright}"/></linearGradient>`;
  const window = (w, h, body, { defs = '', sharp = 1 } = {}) => drawing(w, h, `<defs>${glow}${defs}</defs>${put(w / 2, h, body)}`, { sharp });
  const row = (xs, w, high, rise, n) => xs.map((x) => put(x, 0, `<path d="${opening(w, high, rise, n)}" fill="url(#lit)"/>`)).join('');
  return {
    // Behind the arch there is a room: a further doorway, the floor, a lamp that hangs from the ceiling.
    arcadeLit: window(20, 48, `<path d="${opening(18, 29, 15, 9)}" fill="url(#lit)"/><path d="M-9 0L-5.4 -6H5.4L9 0Z" fill="${LIGHT.ember}" opacity=".5"/>${put(0, -6, `<path d="${opening(7.4, 14, 6, 7)}" fill="${LIGHT.ember}" opacity=".55"/><path d="${opening(5, 13, 4.6, 7)}" fill="${LIGHT.bright}"/>`)}<path d="M0 -44V-37.4" stroke="${p.dark}" stroke-width=".5"/><path d="M-2.2 -37.4H2.2L2.8 -33.4L0 -30.6L-2.8 -33.4Z" fill="#fff"/><path d="M-9 -29Q-7 -24 -5.6 -31.4M9 -29Q7 -24 5.6 -31.4" fill="none" stroke="${p.inlay}" stroke-width="1.4"/>`),
    jaliLit: window(15, 28, `<path d="${opening(13, 12.2, 9, 9)}" fill="url(#lit)"/><path d="${opening(13, 12.2, 9, 9)}" fill="url(#net)"/>`, { defs: lattice('net', p.shade) }),
    towerLit: window(30, 20, row([-10, 0, 10], 6.4, 10.6, 5, 9)),
    bayLit: window(56, 20, row([-20, 0, 20], 13.6, 7.8, 7.6, 9), { sharp: 3 }),
    hallLit: window(52, 32, row([-50 / 3, 0, 50 / 3], 50 / 3 - 2, 28 - Math.min(25 / 3, 11.9), Math.min(25 / 3, 11.9), 7), { sharp: 2 }),
    kioskLit: window(26, 20, row([-6.25, 6.25], 10.5, 15 - 6.25, 6.25, 7)),
    nestLit: window(36, 24, row([-34 / 3, 0, 34 / 3], 34 / 3 - 2, 19 - 17 / 3, 17 / 3, 7)),
  };
}
