/**
 * The plant on the sill: a clay pot with a white pattern, a wooden label with "sorry" lettered on it, and one tulip.
 * It is drawn from a few numbers, so that it can recover while somebody looks on.
 *
 *   createPlant() returns
 *     el           the drawing. (0, 0) is where the pot stands
 *     draw(state)  each from 0 to 1:
 *                    lift     the stem: given way, the bud hanging down … upright
 *                    leaf     the two leaves: limp over the rim … up
 *                    sprout   a new leaf: a tight curl at the stem … unrolled
 *                    open     the flower: a closed bud … wide open
 *                    fresh    the greens: dull … fresh
 *                    wet      the soil: dry … watered
 */
import { fromHTML, clamp, lerp } from '../../../core/dom.js';
import { along, band, mix, spine, stroke } from './shape.js';

const ease = (p) => p * p * (3 - 2 * p);
/** 0 before `from`, 1 after `to`, soft in between. */
const over = (s, from, to) => ease(clamp((s - from) / (to - from), 0, 1));

/* ------------------------------------------------------------------ colours: [dull, fresh] */
const GREENS = {
  light: [[176, 184, 146], [137, 199, 150]],
  mid: [[139, 151, 116], [86, 158, 116]],
  dark: [[104, 117, 92], [47, 110, 86]],
  stem: [[150, 162, 122], [104, 172, 122]],
};
const tone = ([dull, fresh], p) => `rgb(${dull.map((c, i) => Math.round(c + (fresh[i] - c) * p)).join(',')})`;

/* ------------------------------------------------------------------ the flower
 * Six petals round (0, 0), where the stem ends; up is where the bud points. Of each petal: the left edge from its base
 * to the tip, the right edge back down, and the fold down its middle. Closed, and wide open. */
const PETALS = {
  back: [
    [0, -4, -12, -8, -16, -24, -13, -36, -10, -46, -5, -52, 0, -56, 5, -52, 10, -46, 13, -36, 16, -24, 12, -8, 0, -4, 0, -40, 0, -20],
    [0, -6, -17, -12, -26, -34, -22, -51, -19, -63, -9, -72, 0, -78, 9, -72, 19, -63, 22, -51, 26, -34, 17, -12, 0, -6, -1, -54, 0, -28],
  ],
  leftBack: [
    [0, -4, -12, -8, -17, -22, -14, -35, -12, -45, -8, -51, -4, -55, 2, -45, 6, -34, 5, -24, 4, -14, 2, -8, 0, -4, -4, -40, -3, -20],
    [0, -6, -17, -6, -41, -22, -46, -42, -49, -54, -47, -64, -43, -74, -28, -72, -12, -60, -5, -45, 1, -32, 2, -18, 0, -6, -31, -56, -14, -26],
  ],
  left: [
    [0, 0, -13, 0, -21.5, -12, -20, -27, -18.5, -41, -12, -50, -5, -56, 0, -46, 4, -36, 4, -26, 4, -14, 3, -6, 0, 0, -9, -40, -8, -16],
    [0, 0, -19, 3, -39, -5, -47, -21, -51, -30, -56, -37, -65, -41, -51, -49, -31, -45, -19, -33, -9, -23, -3, -10, 0, 0, -44, -34, -20, -12],
  ],
  front: [
    [0, 0, -10, -1, -16.5, -12, -15.5, -26, -14, -40, -7, -50, 0, -58, 7, -50, 14, -40, 15.5, -26, 16.5, -12, 10, -1, 0, 0, 1, -40, 0, -18],
    [0, 0, -17, 0, -28, -10, -27, -22, -26, -32, -12, -37, 0, -41, 12, -37, 26, -32, 27, -22, 28, -10, 17, 0, 0, 0, 1, -28, 0, -12],
  ],
};
/** The other side: the same numbers, x turned round, the two edges changed over. */
const mirrored = (sides) => sides.map((n) => {
  const m = n.map((v, i) => (i % 2 ? v : -v));
  const edge = m.slice(0, 26);
  const back = [];
  for (let i = 24; i >= 0; i -= 2) back.push(edge[i], edge[i + 1]);
  return [...back, ...m.slice(26)];
});
PETALS.rightBack = mirrored(PETALS.leftBack);
PETALS.right = mirrored(PETALS.left);

const petal = (id, cls) => `<g class="ap-petal ${cls}" data-petal="${id}"><path class="is-all"/><path class="is-lit"/><path class="is-fold"/></g>`;
function drawPetal(node, [closed, open], p) {
  const n = mix(closed, open, p);
  const to = (i) => `${n[i]} ${n[i + 1]}`;
  const up = `M${to(0)}C${to(2)} ${to(4)} ${to(6)}C${to(8)} ${to(10)} ${to(12)}`;
  const [all, lit, fold] = node.children;
  all.setAttribute('d', `${up}C${to(14)} ${to(16)} ${to(18)}C${to(20)} ${to(22)} ${to(24)}Z`);
  lit.setAttribute('d', `${up}C${to(26)} ${to(28)} ${to(0)}Z`);
  fold.setAttribute('d', `M${to(12)}C${to(26)} ${to(28)} ${to(0)}`);
}

const STAMENS = [-46, -27, -9, 10, 28, 45];
const stamens = STAMENS.map((a, i) => {
  const long = i % 2 ? 41 : 46;
  return `<g transform="rotate(${a} 0 -16)"><path class="ap-filament" d="M0 -16V${-16 - long + 14}"/><ellipse class="ap-anther" cx="0" cy="${-16 - long + 11}" rx="2.7" ry="5.4"/></g>`;
}).join('');

/* ------------------------------------------------------------------ what never moves: pot and label */
const RIM = 'M-58 -91L-55.5 -70A55.5 9 0 0 0 55.5 -70L58 -91A58 9.5 0 0 1 -58 -91Z';
const BODY = 'M-50 -72C-49 -44 -44.5 -17 -39 -2.500Q-38 1 -34 2A37 5 0 0 0 34 2Q38 1 39 -2.500C44.500 -17 49 -44 50 -72Z';
/** A row of small white triangles round the belly, as on a painted pot from the potter's lane. */
const triangles = Array.from({ length: 9 }, (_, i) => {
  const at = (x) => -36 + 7 * Math.sqrt(1 - (x / 48) ** 2); // the row bends round the pot
  const turn = (k) => 47 * Math.sin((k / 4.5) * 1.32);
  const [a, b, c] = [turn(i - 4.44), turn(i - 3.56), turn(i - 4)];
  return `M${a.toFixed(1)} ${at(a).toFixed(1)}L${c.toFixed(1)} ${(at(c) - 12).toFixed(1)}L${b.toFixed(1)} ${at(b).toFixed(1)}Z`;
}).join('');

/** "sorry", painted with one small brush. */
const SORRY = 'M-23.500 -5.500C-25 -8.500 -31 -7.500 -30.500 -3.800C-30 -.5 -23.500 -.8 -23.800 3C-24 6.800 -30.500 7 -32 4'
  + 'M-14.500 -6.500C-19.500 -6.500 -20.500 5.500 -14.800 6C-9 6.200 -9.500 -6.500 -14.500 -6.500Z'
  + 'M-4.500 -6.300C-4 -2.500 -4.200 2 -4.400 6M-4.300 -1.500C-3 -5 -.500 -6.800 2.800 -5.800'
  + 'M7.200 -6.300C7.600 -2.500 7.400 2 7.200 6M7.300 -1.500C8.600 -5 11 -6.800 14.300 -5.800'
  + 'M18.500 -6.300C18 -1 19.500 3.800 23 3.800C26.500 3.800 28.300 -2 28.600 -6.300M28.600 -6.300C28.500 1 28.500 9 25.500 12.500C23 15 18.800 13.800 18.200 11';

const DRAWING = `<svg class="ap-plant" viewBox="-150 -330 300 350" aria-hidden="true">
  <ellipse class="ap-pot-shadow" cx="10" cy="2" rx="62" ry="7"/>
  <path class="ap-clay-inside" d="M-58 -91A58 9.500 0 0 1 58 -91A58 9.500 0 0 1 -58 -91Z"/>
  <ellipse class="ap-soil" cx="0" cy="-90" rx="51.500" ry="7"/>
  <ellipse class="ap-soil-wet" cx="0" cy="-90" rx="51.500" ry="7"/>
  <path class="ap-crumbs" d="M-30 -90a4 2 0 0 1 8 0zM-8 -87a3 1.600 0 0 1 6 0zM22 -88a4.500 2 0 0 1 9 0zM36 -91a3 1.500 0 0 1 6 0zM-43 -91a2.500 1.300 0 0 1 5 0z"/>
  <g class="ap-blade" data-part="far"><path class="is-under"/><path class="is-upper"/><path class="is-rib"/></g>
  <g data-part="stem"><path class="ap-stem"/><path class="ap-stem-dark"/><path class="ap-stem-light"/></g>
  <g class="ap-blade" data-part="sprout"><path class="is-under"/><path class="is-upper"/><path class="is-rib"/></g>
  <g data-part="head"><g class="ap-sway">
    ${petal('back', 'is-inside')}${petal('leftBack', 'is-inside')}${petal('rightBack', 'is-inside')}
    <g class="ap-heart">${stamens}<path class="ap-pistil" d="M-2.200 -14L-1.700 -37Q-6 -40 -3 -42Q0 -40 0 -43Q0 -40 3 -42Q6 -40 1.700 -37L2.200 -14Z"/></g>
    ${petal('left', 'is-side')}${petal('right', 'is-side is-right')}${petal('front', 'is-front')}
    <path class="ap-calyx" d="M-5.500 1.500C-6 -3.500 -3 -5.500 0 -5.500C3 -5.500 6 -3.500 5.500 1.500Q0 4.500 -5.500 1.500Z"/>
  </g></g>
  <path class="ap-clay" d="${BODY}"/>
  <path class="ap-clay-lit" d="M-50 -72C-49 -44 -44.500 -17 -39 -2.500Q-38 1 -34 2Q-30 4 -24 5C-31 -14 -35 -42 -35.500 -72Z"/>
  <path class="ap-clay-dark" d="M50 -72C49 -44 44.500 -17 39 -2.500Q38 1 34 2Q22 6.500 8 7C20 -14 25 -42 25 -72Z"/>
  <path class="ap-clay-deep" d="M50 -72C49 -44 44.500 -17 39 -2.500Q38 1 34 2Q30 4 26 4.800C35 -14 38.500 -42 39 -72Z"/>
  <path class="ap-chalk" d="${triangles}"/>
  <path class="ap-chalk-line" d="M-46 -30A50 7.500 0 0 0 46 -30"/>
  <path class="ap-clay-deep" d="M-50 -72L-49.300 -60A53 8.500 0 0 0 49.300 -60L50 -72Z"/>
  <path class="ap-clay" d="${RIM}"/>
  <path class="ap-clay-lit" d="M-58 -91L-55.500 -70A55.500 9 0 0 0 -33 -62.800L-34.500 -83.300A58 9.500 0 0 1 -58 -91Z"/>
  <path class="ap-clay-dark" d="M58 -91L55.500 -70A55.500 9 0 0 1 24 -62L25 -82.400A58 9.500 0 0 0 58 -91Z"/>
  <path class="ap-clay-edge" d="M-57.600 -90A58 9.500 0 0 0 57.600 -90"/>
  <g class="ap-blade" data-part="near"><path class="is-under"/><path class="is-upper"/><path class="is-rib"/></g>
  <g class="ap-label" transform="translate(-41 -128) rotate(-7)">
    <path class="ap-label-stake" d="M-4 12L4.500 12L4 39L-3.400 39Z"/>
    <path class="ap-label-edge" d="M-40 -13.500Q-40.500 -17 -37 -17.200L36 -18Q40.500 -18 40.500 -14L41 16Q41 20 37 20L-37 20.500Q-41 20.500 -40.800 17Z"/>
    <path class="ap-label-board" d="M-40 -15.500Q-40.500 -19 -37 -19.200L36 -20Q40.500 -20 40.500 -16L41 13Q41 17 37 17L-37 17.500Q-41 17.500 -40.800 14Z"/>
    <path class="ap-label-grain" d="M-36 -12C-20 -14.500 4 -10 37 -13.500M-37 11.500C-14 14 6 9.500 38 12.500M8 -16.500C18 -15.500 28 -17 36 -16"/>
    <path class="ap-label-word" d="${SORRY}" transform="translate(1 .5)"/>
  </g>
  <path class="ap-mound" d="M-13 -87.500C-8 -92 0 -94 9 -92.500C18 -93.500 27 -90.500 30 -86.500C18 -83.500 -4 -83.500 -13 -87.500ZM-45 -88C-43 -92.500 -31 -93 -28 -88C-32 -86 -41 -86 -45 -88Z"/>
</svg>`;

/* ------------------------------------------------------------------ what bends */
/** How wide a leaf is along its length: it clasps the stem, swells and runs out into a point. */
const blade = (wide) => (s) => wide * (s < 0.34 ? lerp(0.4, 1, ease(s / 0.34)) : Math.cos(((s - 0.34) / 0.66) * Math.PI * 0.5) ** 0.8) / 2;

function drawBlade(node, points, wide, fold = 0) {
  const w = blade(wide);
  const [under, upper, rib] = node.children;
  under.setAttribute('d', band(points, (s) => -w(s), w));
  upper.setAttribute('d', band(points, (s) => -w(s), (s) => w(s) * fold));
  rib.setAttribute('d', stroke(points.slice(0, -2), (s) => w(s) * fold));
}

export function createPlant() {
  const el = fromHTML(DRAWING);
  const part = Object.fromEntries([...el.querySelectorAll('[data-part]')].map((node) => [node.dataset.part, node]));
  const petals = [...el.querySelectorAll('[data-petal]')];
  const heart = el.querySelector('.ap-heart');
  const wetSoil = el.querySelector('.ap-soil-wet');
  const [stemAll, stemDark, stemLight] = part.stem.children;

  function draw({ lift, leaf, sprout, open, fresh, wet }) {
    for (const [name, both] of Object.entries(GREENS)) el.style.setProperty(`--ap-${name}`, tone(both, fresh));
    wetSoil.style.opacity = wet;

    // Limp, the stem bends over in one place, like a straw; on its way up the bend runs out over its whole length.
    const [from, to, end] = [lerp(0.27, 0, lift), lerp(0.96, 1, lift), lerp(180, 5, lift ** 1.35)];
    const lean = lerp(-7, -4, lift);
    const stem = spine({ x: 7, y: -88, length: lerp(186, 168, lift), heading: (s) => lean + (end - lean) * over(s, from, to) });
    const wide = (s) => lerp(4.7, 3.5, s);
    stemAll.setAttribute('d', band(stem, (s) => -wide(s), wide));
    stemDark.setAttribute('d', band(stem, (s) => wide(s) * 0.25, wide));
    stemLight.setAttribute('d', stroke(stem, (s) => -wide(s) * 0.42));

    const top = along(stem, 1);
    part.head.setAttribute('transform', `translate(${top.x.toFixed(2)} ${top.y.toFixed(2)}) rotate(${top.a.toFixed(2)}) scale(1.2)`);
    for (const node of petals) drawPetal(node, PETALS[node.dataset.petal], ease(open));
    heart.style.opacity = clamp((open - 0.25) * 4, 0, 1);

    drawBlade(part.far, spine({ x: 1, y: -88, length: 124, heading: (s) => lerp(-48, -10, leaf) - lerp(134, 44, leaf) * over(s, lerp(0.2, 0, leaf), lerp(0.8, 1, leaf)) }), 27, 0.12);
    drawBlade(part.near, spine({ x: 13, y: -86, length: lerp(98, 116, leaf), heading: (s) => lerp(66, 16, leaf) + lerp(122, 50, leaf) * over(s, lerp(-0.1, 0, leaf), lerp(0.5, 1, leaf)) }), 29, -0.1);

    part.sprout.style.visibility = sprout > 0.001 ? '' : 'hidden';
    if (sprout > 0.001) {
      const root = along(stem, 0.3);
      const grown = ease(sprout);
      const curl = lerp(560, 58, grown); // it is rolled up tightly, and unrolls from its base to its tip
      drawBlade(part.sprout, spine({ x: root.x, y: root.y, length: lerp(26, 92, grown), n: 40, heading: (s) => root.a + 22 + curl * (s ** lerp(1.1, 1.5, grown)) }), lerp(9, 20, grown), -0.1);
    }
  }

  return { el, draw };
}
