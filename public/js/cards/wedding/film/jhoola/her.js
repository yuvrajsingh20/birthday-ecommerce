/** She, on the right of the swing, seen from behind: her head on his shoulder, a braid with flowers, a wide skirt, a veil. */
import { jasmine } from './flowers.js';
import { brush, cloth, mix, motif, motifs, paint, pen, sample, short } from './shapes.js';

const SKIN = { light: '#dba982', base: '#c58e67', shade: '#96634a' };
const BRAID = '178,108 184,124 190,146 193,170 192,196 188,220';
const HAIR = { base: '#2b1a17', deep: '#170c0b', light: '#6a4436' };

function braid(src, n, from, to) {
  const line = sample(src, n);
  return line.slice(0, -1).map((p, i) => {
    const w = from + (to - from) * (i / n);
    const long = Math.hypot(line[i + 1].x - p.x, line[i + 1].y - p.y) * 2.7;
    const side = i % 2 ? 1 : -1;
    const turn = (p.turn * 180) / Math.PI - 90;
    const at = (x, y) => `${short(x * w)} ${short(y * long)}`;
    const lock = `M${at(-0.2, -0.3)}C${at(0.2, -0.42)} ${at(0.52, -0.26)} ${at(0.52, -0.02)}C${at(0.52, 0.22)} ${at(0.2, 0.42)} ${at(-0.34, 0.52)}C${at(-0.1, 0.2)} ${at(-0.08, 0)} ${at(-0.2, -0.3)}z`;
    const shine = [[0.12, -0.24], [0.36, -0.06], [0.1, 0.24]].map(([x, y]) => ({ x: x * w, y: y * long }));
    return `<g transform="translate(${short(p.x)} ${short(p.y)}) rotate(${short(turn)}) scale(${side} 1)"><path d="${lock}" fill="${HAIR.base}" stroke="${HAIR.deep}" stroke-width=".6"/>${brush(HAIR.light, [0, 1.5, 0], shine, `opacity="${side < 0 ? 0.95 : 0.45}"`)}</g>`;
  }).join('');
}

function skirt(c) {
  const tones = { deep: mix(c.deep, '#1a0508', 0.25), shade: c.deep, base: c.main, light: '#fff1d8' };
  const pattern = (at) => {
    let out = '';
    for (let r = 0; r < 7; r += 1) {
      const s = 0.2 + r * 0.082;
      for (let k = 0; k < 15; k += 1) out += motif(r > 4 ? 'paisley' : 'bud', at((k + (r % 2 ? 0.25 : 0.75)) / 15, s), r > 4 ? 10 : 5 + s * 5);
    }
    return out;
  };
  const border = (at) => Array.from({ length: 24 }, (_, k) => motif('lotus', at((k + 0.5) / 24, 0.885), 13)).join('');
  return cloth({
    left: '172,170 160,188 149,206 143,222 137,262 128,346', right: '220,170 238,184 258,202 272,218 283,250 300,344', folds: 10, seed: 3, drop: 5, tones,
    pattern, over: border,
    bands: [{ from: 0.775, to: 0.787, colour: c.gold }, { from: 0.8, to: 0.958, colour: mix(c.deep, c.main, 0.3) }, { from: 0.8, to: 0.812, colour: c.gold }, { from: 0.968, to: 1, colour: c.gold }],
  });
}

/** Her back, and the skirt over the edge of the swing. */
export const her = (c) => [
  `<defs>${motifs(c.gold).replace(/id="/g, 'id="s-')}</defs>`,
  paint(SKIN.base, '160,106 188,100 195,115 204,121 217,125 229,134 228,150 220,164 214,176! 166,176! 160,150 156,128'),
  paint(SKIN.light, '178,122 190,122 194,136 186,146 176,140', 'opacity=".8"'),
  paint(SKIN.shade, '184,101 191,103 197,116 188,120 180,114', 'opacity=".55"'),
  paint(c.deep, '156,140! 172,132! 182,146 194,149 206,140 212,124! 230,133! 231,146 223,164 160,164! 158,150'),
  pen(c.gold, 1.6, '170,133 182,146 194,149 206,140 212,124.5'),
  skirt(c).replace(/#(bud|paisley|lotus)/g, '#s-$1'),
].join('');

export const hair = () => [
  paint(HAIR.base, '163,66 176,67 187,76 191,89 189,102 182,111 172,112 160,107 152,97 150,83 154,72'),
  ...['156,73 166,88 176,106', '163,69 173,86 180,106', '153,82 161,96 172,108', '172,69 181,86 183,104', '153,92 160,101 170,109'].map((line, i) => brush(HAIR.light, [0, i < 3 ? 2 : 1.4, 0], line, `opacity="${i < 3 ? 0.75 : 0.45}"`)),
  braid(BRAID, 16, 18, 10),
  // The end of the braid, tied.
  paint(HAIR.base, '184,220! 191,220! 193,230 189,242 183,250! 181,240 182,230'), brush(HAIR.light, [0, 1.2, 0], '186,224 186,234 184,246', 'opacity=".6"'),
].join('');

/** Jasmine: two strings of it round the head of the braid, and short ones across it, with a small gold flower between. */
export function flowers(c) {
  const places = sample(BRAID, 12);
  const across = (i) => {
    const [{ x, y }, tilt] = [places[i], i % 4 ? 1.4 : -1.4];
    return jasmine(`${x - 4.4},${y - tilt} ${x},${y + 0.8} ${x + 4.4},${y + tilt}`, 3, 2.4, i);
  };
  const gold = (i) => `<circle cx="${short(places[i].x + (i % 4 === 1 ? 3 : -3))}" cy="${short(places[i].y)}" r="1.6" fill="${c.flowers[1]}"/>`;
  return [
    jasmine('160,106 170,114 181,115.5 191,110', 13, 2.9, 1), jasmine('162,110 171,118 181,119.5 190,114', 12, 2.9, 2),
    ...[2, 4, 6, 8, 10].map(across), ...[3, 5, 7, 9].map(gold),
  ].join('');
}

const veilTones = (c) => ({ deep: c.deep, shade: mix(c.deep, c.main, 0.55), base: mix(c.bright, c.main, 0.25), light: mix(c.bright, '#fff1d8', 0.4) });

/** The veil: from her hair over her shoulder and the seat to the floor. It hangs from her hair, and moves around that point. */
export const veil = (c) => cloth({
  left: '164,69 178,82 191,102 200,124 208,150 212,180 215,212 222,250 230,288 234,326', right: '165,65 183,66 197,80 207,104 231,122 249,148 258,182 272,214 286,246 297,280 307,316', folds: 6, seed: 7, drop: 5, tones: veilTones(c),
  pattern: (at) => Array.from({ length: 17 * 6 }, (_, i) => { // small gold dots
    const [r, k] = [Math.floor(i / 6), i % 6];
    const p = at((k + (r % 2 ? 0.3 : 0.8)) / 6.2 + 0.03, 0.14 + r * 0.044);
    return `<circle cx="${short(p.x)}" cy="${short(p.y)}" r="${short(0.8 + r * 0.03)}" fill="${c.goldPale}"/>`;
  }).join(''),
  bands: [{ from: 0.895, to: 0.903, colour: c.gold }, { from: 0.915, to: 0.975, colour: c.gold }],
}) + pen(c.gold, 2, '164,68 178,81 191,101 200,123 208,149 212,179 215,211 222,249 230,287 234,325');
