/**
 * The things of the cinema, painted in the hand of the posters (../posters/kit.js). All return SVG as text.
 *   projector()        from the side, its two reels in .sr-reel
 *   leader(n)          one number of the countdown, with its hand in .sr-leader__hand
 *   seat(fill, plate)  a tip-up seat with a cloth over its back, the cushion in .sr-seat__cushion
 *   popcorn(full)      a striped paper bag on a counter, filled from 0 to 1
 */
import { INK, clipped, dab, disc, group, line, many, oval, path, rect, seeded, toDown, toRight } from '../posters/kit.js';

const svg = (w, h, inside, name = '') => `<svg class="${name}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${inside}</svg>`;

export function projector() {
  const reel = (x, y, r, turn) => group(`translate(${x} ${y})`, `<g class="sr-reel" style="animation-duration:${turn}s">`,
    disc(0, 0, r, INK.black), disc(0, 0, r - 3, INK.plum),
    many([0, 72, 144, 216, 288], (a) => group(`rotate(${a})`, disc(0, -r * 0.56, r * 0.25, INK.black))),
    disc(0, 0, r * 0.2, INK.cream), disc(0, 0, r * 0.08, INK.black), '</g>',
    path(`M${-r * 0.93} ${-r * 0.2}A${r * 0.95} ${r * 0.95} 0 0 1 ${-r * 0.1} ${-r * 0.94}`, 'none', { stroke: INK.rose, 'stroke-width': 2.6, 'stroke-linecap': 'round' }));
  const body = 'M-62 -34H52Q62 -34 62 -24V24Q62 34 52 34H-62Q-72 34 -72 24V-24Q-72 -34 -62 -34z';
  return svg(220, 300, [
    // three legs and the head they meet in
    line('M112 188L52 300M112 188L176 300M112 190V300', INK.black, 11), line('M108 190L48 300M116 192L172 300M109 194V300', INK.plum, 4),
    rect(92, 172, 40, 22, INK.wine, 4), rect(92, 172, 40, 6, INK.tomato, 3),
    group('translate(112 150) rotate(-52)',
      line('M-34 -30L-52 -70M34 -30L22 -78', INK.plum, 8),
      line('M-8 -78C-2 -58 2 -50 10 -32M2 -46C14 -52 18 -44 26 -32', INK.black, 2.4),
      reel(-52, -84, 47, 2.6), reel(30, -80, 34, 1.9),
      path(body, INK.teal),
      clipped('sr-body', body, dab(201, INK.night, [-72, -34, 134, 68], 1900, (u, v) => (u * 0.25 + v * 0.85) ** 2.2)),
      line('M-60 -28H48', INK.mint, 3),
      many([0, 1, 2, 3], (i) => rect(-58, -12 + i * 9, 26, 4, INK.night, 2)),
      disc(6, 3, 19, INK.night), disc(6, 3, 14, INK.tomato), line('M6 3L14 -6', INK.cream, 3),
      rect(-20, -12, 5, 5, INK.marigold, 1), rect(-20, -2, 5, 5, INK.cream, 1),
      // the lens
      rect(62, -17, 16, 34, INK.black, 2), rect(76, -21, 20, 42, INK.marigold, 3), rect(76, 7, 20, 14, INK.wine, 2, { opacity: 0.6 }), rect(82, -21, 4, 42, INK.black, 0, { opacity: 0.45 }),
      oval(98, 0, 5, 19, INK.cream)),
  ].join(''), 'sr-projector');
}

const LEADER = { 3: [INK.teal, INK.night, INK.cream], 2: [INK.tomato, INK.wine, INK.cream], 1: [INK.marigold, INK.tomato, INK.black] };
export function leader(n) {
  const [ground, dots, ink] = LEADER[n];
  return svg(320, 224, [
    rect(0, 0, 320, 224, ground),
    dab(210 + n, dots, [0, 0, 320, 224], 1100, (u, v) => Math.hypot(u - 0.5, v - 0.5) ** 1.6),
    line('M0 112H320M160 0V224', ink, 1.4, { opacity: 0.5 }),
    disc(160, 112, 92, 'none', { stroke: ink, 'stroke-width': 3 }), disc(160, 112, 82, 'none', { stroke: ink, 'stroke-width': 1.4 }),
    line('M160 112V20', ink, 4, { class: 'sr-leader__hand' }),
    disc(160, 112, 60, ground),
    `<text x="160" y="161" text-anchor="middle" fill="${ink}" font-size="138" font-family="'League Gothic', 'Arial Narrow', sans-serif">${n}</text>`,
  ].join(''), 'sr-leader');
}

export function seat({ ground, dots, plate }) {
  const back = 'M30 214V66Q30 34 62 34H108Q140 34 140 66V214z';
  const cloth = 'M34 62Q34 26 66 26H104Q136 26 136 62V108Q129 115 121.5 108Q114 115 106.5 108Q99 115 92 108Q85 115 78 108Q71 115 63.5 108Q56 115 48.5 108Q41 115 34 108z';
  return svg(170, 236, [
    rect(0, 0, 170, 236, ground),
    dab(221, dots, [0, 0, 170, 236], 1500, toDown(1.7)),
    rect(0, 206, 170, 30, INK.black),
    path(back, INK.tomato),
    clipped('sr-seat', back, dab(222, INK.wine, [30, 34, 110, 180], 3000, (u, v) => (u * 0.8 + v * 0.3) ** 2.6), line('M58 112V214M85 112V214M112 112V214', INK.wine, 2.4)),
    path(cloth, INK.cream), clipped('sr-cloth', cloth, dab(223, INK.rose, [34, 26, 102, 90], 1300, toRight(3))),
    many([41, 56, 71, 85, 99, 114, 129], (x) => disc(x, 105, 1.8, INK.tomato)),
    '<g class="sr-seat__cushion">', path('M34 208V150Q34 138 46 138H124Q136 138 136 150V208Q136 216 126 216H44Q34 216 34 208z', INK.wine),
    dab(224, INK.black, [36, 140, 98, 74], 900, (u, v) => (u * 0.5 + v * 0.6) ** 2.4), line('M46 146H122', INK.tomato, 4), '</g>',
    // armrests, with the number on one of them
    many([14, 134], (x) => [rect(x, 148, 22, 76, INK.black, 3), rect(x - 4, 140, 30, 12, INK.marigold, 5), rect(x - 4, 146, 30, 6, INK.wine, 3, { opacity: 0.45 })].join('')),
    disc(25, 176, 9.5, INK.cream), `<text x="25" y="181.5" text-anchor="middle" fill="${INK.wine}" font-size="16" font-family="'League Gothic', 'Arial Narrow', sans-serif">${plate}</text>`,
  ].join(''), 'sr-seat');
}

export function popcorn(full) {
  const next = seeded(231);
  const n = Math.round(5 + full * 39);
  // Heaped up: many low down, few on top.
  const corn = Array.from({ length: n }, (_, i) => {
    const row = i / 44;
    const [x, y, s] = [167 + (next() - 0.5) * (92 - row * 62), 78 - row * 48 - next() * 9, 1 + next() * 0.45];
    return group(`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${Math.round(next() * 360)}) scale(${s.toFixed(2)})`,
      path('M-7 1C-11 -4 -5 -10 -1 -6C2 -11 10 -8 7 -2C12 1 8 9 3 6C0 11 -9 8 -7 1z', INK.cream), path('M-3 2C-2 -2 3 -2 3 1C2 4 -2 5 -3 2z', INK.marigold), path('M3 6C0 11 -9 8 -7 1C-5 5 0 6 3 6z', INK.rose));
  }).join('');
  const bag = 'M113 70L126 180H208L221 70z';
  return svg(334, 196, [
    // the wall goes on above: a slip can be higher
    rect(0, -140, 334, 336, INK.teal), dab(233, INK.night, [0, -140, 334, 336], 1900, (u, v) => (u * 0.4 + v * 0.65) ** 2.6),
    rect(0, 162, 334, 34, INK.black), oval(180, 180, 66, 6, INK.night),
    corn,
    path(bag, INK.cream),
    clipped('sr-bag', bag, many([0, 1, 2, 3], (i) => path(`M${113 + i * 31} 66L${126 + i * 23.4} 184H${138 + i * 23.4}L${129 + i * 31} 66z`, INK.tomato)), dab(232, INK.wine, [113, 70, 108, 110], 1300, toRight(2.8))),
  ].join(''), 'sr-popcorn');
}
