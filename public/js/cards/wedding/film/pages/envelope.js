/**
 * The closed invitation's drawings (cover.js moves them): a tall envelope of woven silk, as gifts are given in here,
 * with a cut flap, a gold cord with two tassels, and a seal with the couple's letters. Light from the upper left.
 *
 *   ENVELOPE                  its size and where its parts are, in units
 *   envelope(colour, id)      { back, liner, pocket, flap, cordLeft, cordRight, tassel, sealLeft, sealRight }: SVG markup.
 *                             id: in front of every name inside, because all of it lies in one page
 *   cloth(colour)             the cloth it lies on, as a CSS background image. CLOTH: how large one tile of it is
 *   lotus(x, y, size, tones)  the flower on the flap
 */
import { bows } from './bows.js';
import { lighter, darker, mix } from './flowers.js';

const [W, H] = [224, 372];
const SEAL = { x: W / 2, y: 178, r: 37 };
const FLAP_H = 190;
export const ENVELOPE = Object.freeze({ w: W, h: H, flap: FLAP_H, seal: Object.freeze(SEAL), tassel: Object.freeze({ w: 28, h: 128 }) });
export const CLOTH = 96;

const n = (v) => Number(v.toFixed(2));
const svg = (w, h, body, box = `0 0 ${w} ${h}`) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}" aria-hidden="true">${body}</svg>`;

/** A petal from (0, 0) upwards, turned around its foot. The half towards the light is the lighter one. */
function petal(long, wide, turn, [dark, light]) {
  const side = (s) => `M0 0C${n(s * wide)} ${n(-long * 0.3)} ${n(s * wide * 0.9)} ${n(-long * 0.68)} 0 ${n(-long)}z`;
  return `<g transform="rotate(${turn})"><path d="${side(1)}" fill="${turn > 100 ? light : dark}"/><path d="${side(-1)}" fill="${light}"/></g>`;
}

export function lotus(x, y, size, { dark, mid, light }) {
  const row = (long, wide, turns, tones) => turns.map((turn) => petal(long, wide, turn, tones)).join('');
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(size)})">${row(19, 5.4, [-82, 82], [dark, mid])}${row(23, 6.4, [-58, 58], [dark, mid])}${row(25, 6.8, [-31, 31], [dark, light])}${row(28, 7.6, [0], [mid, light])}`
    + `<path d="M-15 2.4Q0 8.6 15 2.4Q8 11.4 0 11.4Q-8 11.4 -15 2.4z" fill="${dark}"/></g>`;
}

/** A small woven flower with its two leaves. */
const sprig = (x, y, size, tone, opacity = 1) => `<g transform="translate(${n(x)} ${n(y)}) scale(${size})" fill="${tone}"${opacity < 1 ? ` opacity="${opacity}"` : ''}>`
  + '<path d="M0-8C2.7-4.6 2.7-1.8 0 1C-2.7-1.8-2.7-4.6 0-8z"/><path d="M-1 1.2C-4.7.8-6.9-1.6-7.2-5C-3.8-4.6-1.4-2.2-1 1.2z"/><path d="M1 1.2C4.7.8 6.9-1.6 7.2-5C3.8-4.6 1.4-2.2 1 1.2z"/>'
  + '<path d="M-.5 1.6h1V8h-1z"/><path d="M-.4 6.4C-2.6 6.4-4.4 5-5 2.8C-2.6 3-.8 4.2-.4 6.4z"/><path d="M.4 6.4C2.6 6.4 4.4 5 5 2.8C2.6 3 .8 4.2 .4 6.4z"/></g>';

export function cloth(colour) {
  const tone = mix(colour.deep, colour.main, 0.42);
  const weave = Array.from({ length: CLOTH / 4 }, (_, i) => `<path d="M0 ${i * 4 + 0.5}H${CLOTH}" stroke="${i % 3 ? '#000' : colour.bright}" stroke-opacity="${i % 3 ? 0.07 : 0.1}"/>`).join('');
  const body = `<path d="M0 0H${CLOTH}V${CLOTH}H0z" fill="${colour.deep}"/>${weave}${sprig(CLOTH / 4, CLOTH / 4 + 1, 1.1, tone)}${sprig((CLOTH * 3) / 4, (CLOTH * 3) / 4 + 1, 1.1, tone)}`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg(CLOTH, CLOTH, body))}")`;
}

/** The flap's edge, hanging down from its fold. up: as it stands when it is open. */
const CUT = [[12, 24], [23, 80], [50, 123], [84, 154], [W / 2, FLAP_H]];
function flapEdge(up) {
  const at = ([x, y]) => [x, up ? FLAP_H - y : y];
  const [left, right] = [CUT.map(at), CUT.map(([x, y]) => at([W - x, y])).reverse()];
  const middle = at([W / 2, 20]);
  const wall = (x) => `L${at([x, 24]).join(' ')}`;
  return `M${at([0, 0]).join(' ')}${wall(0)}L${left[0].join(' ')}${bows(left, middle, 0.3)}${bows(right, middle, 0.3)}${wall(W)}L${at([W, 0]).join(' ')}`;
}

/** A gold braid along the inner side of an edge: `clip` cuts away its outer half. */
const braid = (path, clip, { gold, goldPale, goldDeep }) => `<g clip-path="url(#${clip})" fill="none" stroke-linejoin="round">${[[goldDeep, 17], [gold, 15.4], [goldPale, 10.4, '1.6 3.4'], [gold, 6.6]].map(([tone, wide, dots]) => `<path d="${path}" stroke="${tone}" stroke-width="${wide}"${dots ? ` stroke-dasharray="${dots}"` : ''}/>`).join('')}</g>`;

const cord = ({ gold, goldDeep, goldPale }, flip) => {
  const w = W / 2;
  const turns = Array.from({ length: Math.ceil(w / 4.4) }, (_, i) => `<path d="M${n(i * 4.4 - 0.6)} 8.2l3.4 -5"/>`).join('');
  return svg(w, 11, `<g${flip ? ` transform="translate(${w} 0) scale(-1 1)"` : ''}><path d="M0 7.4H${w}" stroke="#000" stroke-opacity=".22" stroke-width="5"/><path d="M0 5.6H${w}" stroke="${goldDeep}" stroke-width="5.4"/><path d="M0 5.2H${w}" stroke="${gold}" stroke-width="4"/><g stroke="${goldPale}" stroke-width="1.5" stroke-linecap="round">${turns}</g></g>`);
};

function tassel({ gold, goldDeep, goldPale }) {
  const { w, h } = ENVELOPE.tassel;
  const x = w / 2;
  const head = h - 50;
  const threads = [-7.6, -5.4, -3.2, -1, 1.2, 3.4, 5.6, 7.6].map((dx, i) => `<path d="M${n(x + dx * 0.55)} ${head + 13}Q${n(x + dx * 1.1)} ${head + 26} ${n(x + dx)} ${n(h - 3 - (i % 3))}" stroke="${dx < -3 ? goldPale : dx < 3 ? gold : goldDeep}"/>`).join('');
  const turns = Array.from({ length: Math.ceil(head / 4) }, (_, i) => `<path d="M${n(x - 1.5)} ${n(i * 4 + 2.4)}l3 -2"/>`).join('');
  return svg(w, h, `<path d="M${x + 2.4} 2V${head}" stroke="#000" stroke-opacity=".2" stroke-width="3"/><path d="M${x} 0V${head}" stroke="${goldDeep}" stroke-width="3.6"/><g stroke="${goldPale}" stroke-width="1.1" stroke-linecap="round">${turns}</g>`
    + `<path d="M${x - 4.6} ${head + 12}L${x - 8.8} ${h - 3}Q${x} ${h + 1} ${x + 8.8} ${h - 3}L${x + 4.6} ${head + 12}z" fill="${mix(gold, goldPale, 0.35)}"/><g fill="none" stroke-width="1.3" stroke-linecap="round">${threads}</g>`
    + `<circle cx="${x}" cy="${head + 4}" r="6.2" fill="${goldDeep}"/><circle cx="${x - 0.5}" cy="${head + 3.5}" r="5.4" fill="${gold}"/><circle cx="${x - 2}" cy="${head + 1.8}" r="1.9" fill="${goldPale}"/>`
    + `<path d="M${x - 5.2} ${head + 10.6}h10.4v3.4h-10.4z" fill="${goldDeep}"/><path d="M${x - 5.2} ${head + 10.6}h10.4v1.4h-10.4z" fill="${goldPale}"/>`);
}

/** The seal, whole; its two halves are cut out of it along the crack. */
function seal(colour, id, half) {
  const { r } = SEAL;
  const { gold, goldDeep, goldPale, deep } = colour;
  const size = r * 2 + 14;
  const points = Array.from({ length: 26 }, (_, i) => {
    const a = (i / 26) * Math.PI * 2;
    const far = r * (1 + 0.035 * Math.sin(3 * a + 0.8) + 0.03 * Math.sin(5 * a + 2.1) + 0.012 * Math.sin(9 * a));
    return [Math.cos(a) * far, Math.sin(a) * far];
  });
  const between = ([ax, ay], [bx, by]) => `${n((ax + bx) / 2)} ${n((ay + by) / 2)}`;
  const edge = `M${between(points[25], points[0])}${points.map((p, i) => `Q${n(p[0])} ${n(p[1])} ${between(p, points[(i + 1) % 26])}`).join('')}z`;
  const side = half === 'left' ? -52 : 52;
  // The left half reaches a hair over the crack: as long as the seal is whole, no line shows.
  const crack = [[-3, -52], [2, -24], [-5, -10], [4, 5], [-3, 17], [3, 30], [-1, 52]].map(([x, y]) => `L${x + (side < 0 ? 0.5 : 0)} ${y}`).join('');
  const beads = Array.from({ length: 36 }, (_, i) => `<circle cx="${n(Math.cos((i * Math.PI) / 18) * r * 0.75)}" cy="${n(Math.sin((i * Math.PI) / 18) * r * 0.75)}" r=".95"/>`).join('');
  return svg(size, size, `<defs><clipPath id="${id}-${half}"><path d="M${side} -52${crack}L${side} 52z"/></clipPath><linearGradient id="${id}-${half}-wax" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lighter(gold, 0.34)}"/><stop offset=".5" stop-color="${gold}"/><stop offset="1" stop-color="${darker(goldDeep, 0.05)}"/></linearGradient></defs>`
    + `<g clip-path="url(#${id}-${half})"><path d="${edge}" fill="#000" opacity=".26" transform="translate(2.2 3.6)"/><path d="${edge}" fill="${goldDeep}"/><path d="${edge}" fill="url(#${id}-${half}-wax)" transform="translate(-.8 -.9) scale(.975)"/>`
    + `<circle r="${n(r * 0.83)}" fill="none" stroke="${goldDeep}" stroke-width="1.2" opacity=".55"/><circle cx=".7" cy=".8" r="${n(r * 0.83)}" fill="none" stroke="${goldPale}" stroke-width=".8" opacity=".7"/>`
    + `<circle r="${n(r * 0.68)}" fill="${mix(gold, goldPale, 0.22)}"/><path d="M${n(-r * 0.68)} 0A${n(r * 0.68)} ${n(r * 0.68)} 0 0 1 ${n(r * 0.48)} ${n(-r * 0.48)}" fill="none" stroke="${goldDeep}" stroke-width="1.4" opacity=".7"/>`
    + `<g fill="${goldDeep}">${beads}</g><g text-anchor="middle"><text class="wd-seal__light" x=".8" y=".9" fill="${goldPale}"></text><text class="wd-seal__ink" fill="${deep}"></text></g></g>`, `${-size / 2} ${-size / 2} ${size} ${size}`);
}

export function envelope(colour, id) {
  const { main, deep, bright, soft, pale, gold, goldDeep, goldPale } = colour;
  const silk = `<linearGradient id="${id}-silk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(main, bright, 0.6)}"/><stop offset=".5" stop-color="${main}"/><stop offset="1" stop-color="${darker(main, 0.24)}"/></linearGradient>`;
  const woven = mix(main, goldPale, 0.45);
  const line = mix(gold, goldPale, 0.3);
  const mouth = `M0 6C36 34 74 52 ${W / 2} 54C150 52 188 34 ${W} 6`;
  const foot = `V${H - 7}Q${W} ${H} ${W - 7} ${H}H7Q0 ${H} 0 ${H - 7}z`;
  /** The gold lattice inside, `rows` high, cut to a path. */
  const lined = (path, clip, rows, opacity) => `<clipPath id="${clip}"><path d="${path}"/></clipPath><path d="${Array.from({ length: rows + 34 }, (_, i) => `M${(i - rows) * 14} 0l${rows * 14} ${rows * 14}M${i * 14} 0l${-rows * 14} ${rows * 14}`).join('')}" clip-path="url(#${clip})" fill="none" stroke="${gold}" stroke-width=".8" opacity="${opacity}"/>`;
  const sprigs = [[34, 226], [70, 252], [34, 278], [154, 252], [190, 226], [190, 278], [112, 278], [70, 304], [154, 304], [70, 200], [154, 200]].map(([x, y]) => sprig(x, y, 1.05, woven)).join('');
  const band = Array.from({ length: 8 }, (_, i) => `<path d="M${i * 26.2 + 7.2} 355V344C${i * 26.2 + 7.2} 337 ${i * 26.2 + 15} 335 ${i * 26.2 + 20.3} 329C${i * 26.2 + 25.6} 335 ${i * 26.2 + 33.4} 337 ${i * 26.2 + 33.4} 344V355z" fill="${deep}" stroke="${line}" stroke-width=".9"/>${sprig(i * 26.2 + 20.3, 346.4, 0.66, line)}`).join('');
  const [flap, open] = [flapEdge(false), flapEdge(true)];
  const shadow = [14, 10, 6, 2].map((d) => `<rect x="${3 - d}" y="${9 - d * 0.6}" width="${W + 2 * d}" height="${H + d * 1.6}" rx="${8 + d}" opacity=".085"/>`).join('');
  const inside = `M0 7Q0 0 7 0H${W - 7}Q${W} 0 ${W} 7${foot}`;
  return {
    back: svg(W, H, `${shadow}<path d="${inside}" fill="${darker(soft, 0.2)}"/>${lined(inside, `${id}-in`, 5, 0.5)}`),
    liner: svg(W, FLAP_H, `<path d="${open}z" fill="${mix(soft, pale, 0.4)}"/>${lined(`${open}z`, `${id}-open`, 14, 0.7)}${braid(open, `${id}-open`, colour)}`),
    pocket: svg(W, H, `<defs>${silk}<clipPath id="${id}-body"><path d="${mouth}${foot}"/></clipPath></defs><path d="${mouth}${foot}" fill="url(#${id}-silk)"/>${sprigs}`
      + `<g clip-path="url(#${id}-body)" fill="none">${[[goldDeep, 7], [gold, 5.2], [goldPale, 1.2]].map(([tone, wide]) => `<path d="${mouth}" stroke="${tone}" stroke-width="${wide}"/>`).join('')}</g>`
      + `<path d="M7.2 34V${H - 7.2}H${W - 7.2}V34" fill="none" stroke="${line}" stroke-width="1.6"/><path d="M7.2 326H${W - 7.2}M7.2 358.6H${W - 7.2}" stroke="${line}" stroke-width="1.3"/>${band}`),
    flap: svg(W, FLAP_H, `<defs>${silk.replace(`${id}-silk`, `${id}-top`)}<clipPath id="${id}-cut"><path d="${flap}z"/></clipPath></defs><path d="${flap}z" opacity=".12" transform="translate(1 6)"/><path d="${flap}z" opacity=".16" transform="translate(1 3)"/><path d="${flap}z" fill="url(#${id}-top)"/>${braid(`${flap}z`, `${id}-cut`, colour)}`
      + `${lotus(W / 2, 90, 1.35, { dark: goldDeep, mid: gold, light: goldPale })}${[[58, 46], [166, 46], [85, 30], [139, 30], [W / 2, 23], [31, 30], [193, 30]].map(([x, y]) => sprig(x, y, 0.95, woven)).join('')}`),
    cordLeft: cord(colour, false),
    cordRight: cord(colour, true),
    tassel: tassel(colour),
    sealLeft: seal(colour, id, 'left'),
    sealRight: seal(colour, id, 'right'),
  };
}
