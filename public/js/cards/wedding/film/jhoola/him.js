/** He, on the left of the swing, seen from behind: a long silk coat, a turban, one hand on the rope, one arm round her. */
import { brush, cloth, mix, motif, motifs, paint, pen, smooth } from './shapes.js';

const SILK = { light: '#fbf3df', base: '#e9d8b5', shade: '#c5a976', deep: '#8f6f3c' };
const SKIN = { light: '#c08860', base: '#a56e48', shade: '#7c4d30' };
const HAIR = '#2a1b18';

const COAT = '107,86! 97,91 83,96 69,101 62,109 66,124! 71,132 75,150 76,170 73,190 67,206 62,219 60,245 58,268! 70,272 88,273 103,271! 108,271! 124,273 140,272 152,268! 153,244 153,214 151,190 151,165 156,138 166,118 168,108 158,98 142,92 130,86!';
const LEFT_ARM = '85,95! 68,100 56,109 44,126 32,143! 25,134 18,119! 6,124! 9,142 14,158 19,171 28,178 39,174 52,159 66,142 77,127!';
const RIGHT_ARM = '149,94! 162,101 170,115 174,136 180,153 194,163 215,170! 214,185! 194,184 172,179 159,168 152,150 150,128!';

const clip = (id, shape) => `<clipPath id="${id}"><path d="${smooth(shape, true)}"/></clipPath>`;
const inside = (id, ...parts) => `<g clip-path="url(#${id})">${parts.join('')}</g>`;
const crease = (widths, line, opacity = 0.7, tone = SILK.shade) => brush(tone, widths, line, `opacity="${opacity}"`);
const lit = (widths, line, opacity = 0.7) => brush(SILK.light, widths, line, `opacity="${opacity}"`);

/** The brocade of the coat: rows of small buds that turn away at the sides. */
function brocade(edges, rows, across, size = 6.2) {
  let out = '';
  cloth({ ...edges, folds: 1, tones: SILK, pattern: (at) => {
    for (let r = 0; r < rows; r += 1) {
      for (let k = 0; k < across; k += 1) {
        const u = 0.5 + 0.5 * Math.sin(((k + (r % 2 ? 0.25 : 0.75)) / across - 0.5) * Math.PI * 0.94);
        out += motif('bud', at(u, (r + 0.5) / rows), size);
      }
    }
    return '';
  } });
  return `<g opacity=".5">${out}</g>`;
}

const defs = () => `<defs>${motifs('#b08a4a')}${clip('coat', COAT)}${clip('left', LEFT_ARM)}${clip('right', RIGHT_ARM)}
  <linearGradient id="round" gradientUnits="userSpaceOnUse" x1="58" x2="168" y1="150" y2="164"><stop offset="0" stop-color="${SILK.light}"/><stop offset=".4" stop-color="${SILK.base}"/><stop offset=".8" stop-color="${mix(SILK.base, SILK.shade, 0.5)}"/><stop offset="1" stop-color="${SILK.shade}"/></linearGradient>
  <linearGradient id="under" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="264" y2="281"><stop offset="0" stop-color="${SILK.deep}" stop-opacity=".8"/><stop offset="1" stop-color="${SILK.deep}" stop-opacity="0"/></linearGradient>
  <linearGradient id="tube" gradientUnits="userSpaceOnUse" x1="34" x2="52" y1="126" y2="164"><stop offset="0" stop-color="${SILK.light}"/><stop offset=".55" stop-color="${SILK.base}"/><stop offset="1" stop-color="${mix(SILK.base, SILK.shade, 0.7)}"/></linearGradient></defs>`;

/** One leg in folds of cotton, and its shoe with the heel towards us. (x, y): the middle of the shoe's upper edge. */
function leg(c, x, y, lean) {
  const [cotton, shade] = [mix(SILK.base, SILK.shade, 0.3), mix(SILK.shade, SILK.deep, 0.3)];
  const at = (list) => list.map(([dx, dy]) => `${x + dx},${y + dy}`).join(' ');
  const shoe = [[-6, 1], [0, -3], [6, 1], [8, 9], [6, 17], [0, 20], [-6, 17], [-8, 9]];
  const calf = `${x - 9 - lean},258! ${x + 9 - lean},258! ${x + 7 - lean / 3},${y - 14} ${x + 5},${y + 3}! ${x - 5},${y + 3}! ${x - 7 - lean / 3},${y - 14}`;
  return [
    paint(cotton, calf), ...[-15, -10, -5].map((up) => crease([0, 2, 0.6], at([[-6.5, up - 2], [0, up + 1.5], [6, up]]), 0.85, shade)), paint('url(#under)', calf),
    paint('#a97c4c', at(shoe.map(([dx, dy]) => [dx, dy + 2.6]))), paint(c.deep, at(shoe)), brush(c.main, [0, 3, 0], at([[-4.5, 4], [-5.6, 9], [-3.5, 15]])),
    pen(c.gold, 1.5, at([[-6.4, 1.8], [0, -2.2], [6.4, 1.8]])), paint(c.gold, at([[0, 4], [1.8, 7.5], [0, 11], [-1.8, 7.5]])),
  ].join('');
}
/** His feet hang down side by side. */
const legs = (c) => leg(c, 115, 306, -2) + leg(c, 92, 303, 3);

/** Everything of him below the turban, without the arm that goes round her. */
export function him(c) {
  const folds = cloth({ left: '78,172 72,192 66,208 61,222 59,250 57,297', right: '150,172 151,192 153,212 153,240 152,297', folds: 6, seed: 21, drop: 2, depth: 0.62, tones: { ...SILK, base: 'none' } });
  return defs() + legs(c) + [
    `<path d="${smooth(COAT, true)}" fill="url(#round)"/>`,
    inside('coat',
      brocade({ left: '62,98 69,130 75,160 73,192 64,214 59,250 57,300', right: '168,98 158,130 151,160 152,192 154,214 154,250 153,300' }, 24, 9),
      folds,
      crease([5, 3, 0], '69,126 80,137 95,143'), crease([5, 3, 0], '72,138 82,151 96,158'), crease([4, 4, 0], '75,152 86,165 104,170'),
      crease([5, 4, 0], '156,136 142,150 126,154'), crease([5, 4, 0], '153,152 140,166 124,168'),
      crease([0, 5, 1], '77,176 92,183 112,181'), crease([1, 5, 0], '151,174 134,184 112,181'), lit([0, 3, 0], '80,172 94,178 108,177'),
      crease([0, 5, 0], '92,108 87,122 93,137', 0.4), crease([0, 5, 0], '137,106 143,120 137,134', 0.4), lit([0, 9, 0], '70,106 84,102 100,98', 0.5),
      crease([1, 1.3, 1], '119,94 118,130 114,176 109,214 105.5,240', 0.85, SILK.deep), crease([1, 5, 2], '122,96 122,130 118,174 112,214', 0.3),
      // over the edge of the seat
      lit([0, 4, 0], '61,212 82,216 103,214', 0.5), lit([0, 4, 0], '116,214 134,216 151,212', 0.3), crease([0, 7, 0], '58,223 82,229 106,226', 0.4), crease([0, 7, 0], '154,221 134,227 113,225', 0.45),
      paint(SILK.deep, '105.5,226! 109,271! 102,271!'), pen(c.gold, 1.3, '105,226 102.5,271'), pen(c.gold, 1.3, '106,226 109,271'),
      brush(c.gold, [3.4, 3.4, 3.4], '55,267 78,271 102,269.5'), brush(c.gold, [3.4, 3.4, 3.4], '109,269.5 130,271.5 155,267'), pen(c.goldDeep, 0.7, '55,264 78,268 102,266.5'), pen(c.goldDeep, 0.7, '109,266.5 130,268.5 155,264')),
    // The arm to the rope.
    `<path d="${smooth(LEFT_ARM, true)}" fill="url(#tube)"/>`,
    inside('left',
      brocade({ left: '84,94 60,107 38,136 24,166', right: '80,128 64,146 44,172 30,180' }, 8, 3), brocade({ left: '16,176 9,150 5,124', right: '40,170 32,148 19,118' }, 6, 2, 5.6),
      crease([2, 9, 3], '80,130 62,150 42,174 26,182', 0.6),
      crease([4, 3, 0], '32,143 34,154 30,166'), crease([4, 3, 0], '33,144 40,152 42,162'), crease([3, 3, 0], '24,176 24,164 18,152'), crease([3, 3, 0], '72,130 62,130 54,122', 0.5),
      lit([0, 4, 0], '64,103 50,116 38,133', 0.8),
      crease([4, 4, 4], '3,129 12,126 24,121', 1, c.gold)), pen(c.goldDeep, 0.7, '8,132 14,130 21,127'),
    // The hand.
    paint(SKIN.base, '4,109 8,104 15,103 20,108 21,117 17,122 8,124 4,119'),
    paint(SKIN.light, '6,107 10,104.5 14,105 13,110 7,112'),
    ...['4.5,111 10,111.5 13,110', '4.5,115.5 10,116 13,114.5', '5.5,120 10,120 13,118.5'].map((line) => pen(SKIN.shade, 0.8, line)),
    paint(SKIN.shade, '14,107 20,109 20,120 15,122 17,114', 'opacity=".55"'),
    // Neck, ears, hair and collar.
    paint(SKIN.base, '107,66! 131,66! 131,84 138,91! 100,91! 107,84'), paint(SKIN.shade, '119,66! 132,66! 132,84 138,91! 122,91!', 'opacity=".6"'),
    paint(SKIN.base, '98,57 93.5,55 92,61 94.5,69 99,71'), paint(SKIN.base, '140,57 144.5,55 146,61 143.5,69 139,71'), pen(SKIN.shade, 1, '94.5,59 95,64 97.5,67'), pen(SKIN.shade, 1, '143.5,59 143,64 140.5,67'),
    paint(HAIR, '99,54! 139,54! 139,65 134,74 127,77 119,76 111,77 104,74 99,65'),
    paint(SILK.base, '103,81! 118,86 134,81! 138,91! 120,97 100,91!'), paint(SILK.shade, '121,86 134,81! 138,91! 120,97!', 'opacity=".6"'), pen(c.gold, 1.4, '103,81.5 118,86.5 134,81.5'), pen(c.gold, 1.4, '100,91 119,97 138,91'),
  ].join('');
}

/** The arm round her waist: it lies over her back. */
export const embrace = (c) => [
  `<path d="${smooth(RIGHT_ARM, true)}" fill="${mix(SILK.base, SILK.shade, 0.28)}"/>`,
  inside('right',
    brocade({ left: '172,100 175,130 184,152 216,168', right: '150,100 150,140 166,176 214,188' }, 10, 3),
    lit([0, 5, 2], '176,146 192,162 216,170', 0.8), crease([2, 9, 6], '148,128 155,160 176,180 214,188', 0.75), crease([4, 4, 0], '182,152 176,162 164,164'), crease([4, 3, 0], '184,158 182,168 172,174'),
    brush(SILK.deep, [2, 9, 2], '150,103 163,110 178,120', 'opacity=".45"'),
    crease([4, 4, 4], '210.5,166 209.5,177 208.5,189', 1, c.gold)),
  brush(SILK.deep, [1.2, 1.2, 0], '149,96 152,112 149,130', 'opacity=".6"'),
].join('');

/** His hand on her waist, on top of the veil. */
export const hand = () => {
  const finger = (line, wide) => pen(SKIN.shade, wide + 1, line) + pen(SKIN.base, wide - 0.3, line) + pen(SKIN.light, 0.9, line, 'opacity=".5" transform="translate(-.4 -.9)"');
  return [
    paint(SKIN.base, '212,170.5! 219,169.5 226,171 230,176 228,183 221,186 212,185.5!'), paint(SKIN.shade, '212,181 220,182 229,181 221,186.5 212,186', 'opacity=".6"'), paint(SKIN.light, '213,171.5 219,170.5 226,172.5 220,175 213,175', 'opacity=".8"'),
    finger('224,184 230,186.5 235,187.5', 3.6), finger('225,181 233,183.5 239.5,184.5', 3.9), finger('225,177.5 234,179.5 241.5,180.5', 4), finger('223,173.5 232,174.5 239.5,176', 4),
  ].join('');
};

/** The turban: bands of cloth that cross at the back of the head. */
export function turban(c) {
  const tones = { deep: mix(c.deep, '#1a0508', 0.2), shade: mix(c.deep, c.main, 0.25), base: mix(c.main, c.bright, 0.35), light: mix(c.bright, '#fff1d8', 0.6) };
  const wrap = (left, right, folds, seed) => cloth({ left, right, folds, seed, drop: 0, depth: 1.1, tones });
  const outline = '90,56 91,44 97,32 108,23 121,20 134,22.5 144,31 150,43 150.5,55 146,65 134,71 119,73.5 104,72 94,67';
  return [
    `<defs>${clip('head', outline)}</defs>`,
    cloth({ left: '110,27 104,18 99,9', right: '119,25 121,15 124,5', folds: 5, seed: 2, drop: 1.6, depth: 1.1, tones, bands: [{ from: 0.78, to: 0.9, colour: c.gold }] }),
    inside('head',
      `<path d="M80 10H160V80H80z" fill="${tones.shade}"/>`,
      wrap('88,46 98,28 110,20 122,18 134,20 146,28 154,44', '96,51 106,38 114,36 123,37 133,41 141,47 150,54', 3, 5),
      wrap('86,49 97,35 109,31 122,34 135,42 154,54', '86,66 100,56 112,52 124,54 136,60 154,68', 3, 8),
      wrap('86,55 104,53 118,47 131,39 142,31 154,28', '86,67 104,65 120,61 134,53 144,46 154,42', 3, 12),
      wrap('84,59 103,63.5 118,63 134,57 154,44', '84,70 105,72 119,75 135,71 154,58', 2, 3),
      brush(tones.deep, [4, 9, 6], '98,74 128,75 154,56', 'opacity=".4"')),
  ].join('');
}

/** The end of the turban, over his shoulder and down his back. */
export function tail(c) {
  const tones = { deep: c.deep, shade: mix(c.deep, c.main, 0.4), base: mix(c.main, c.bright, 0.4), light: mix(c.bright, '#fff1d8', 0.5) };
  return cloth({ left: '101,64 95,86 88,110 85,142 85,174 80,206', right: '115,65 112,88 106,114 103,146 104,178 101,208', folds: 4, seed: 4, drop: 3, tones, bands: [{ from: 0.85, to: 0.865, colour: c.gold }, { from: 0.89, to: 0.965, colour: c.gold }] });
}
