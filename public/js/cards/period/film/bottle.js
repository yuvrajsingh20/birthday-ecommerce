/**
 * The hot water bottle that goes through the whole film: a jumper with a roll neck, a rubber neck with its stopper,
 * mittens and boots, printed as a sticker with a white rim and a hard shadow. The light comes from the top left.
 *
 *   bottle(state, { palette, face, rim, title })    its drawing, an SVG as a string
 *     state     one of STATES: how it stands, what it holds and the face it makes
 *     palette   'gold' (itself), 'hot' (when it boils), 'mint' (its friend) or 'cold'
 *     face      another state's face on this one's body
 *     rim       false: without the white rim and the shadow, for one that is part of a larger picture
 *     title     what it shows, for screen readers. Without one it is decoration
 *   bottleFace(state)                               only its face, on a round patch of the jumper
 *
 * Every state has the same view box, so one can take the place of another. The parts film.css moves have a class
 * (pc-b__eyes, __wave, __lid, __steam, __zzz, __tears), and each takes its rim and its shadow along.
 */
import { INK, HEART, PROPS } from './props.js';

const OUTLINE = 5;
const RIM = 6;

const PALETTES = {
  gold: { wool: '#ffb53c', shade: '#ef9129', light: '#ffd687', band: '#fff4dc', knit: '#d9294b', rubber: '#dd2f50', deep: '#a5163a', gloss: '#ff8298', cheek: '#ff7a5c' },
  hot: { wool: '#ff7a4a', shade: '#dd4f2c', light: '#ffb795', band: '#fff4dc', knit: '#b71d42', rubber: '#c9203f', deep: '#8f1131', gloss: '#ff7a90', cheek: '#e23a35' },
  mint: { wool: '#86d6b4', shade: '#57b593', light: '#c5f0de', band: '#fff4dc', knit: '#2f6db5', rubber: '#4a8fd6', deep: '#2b62a6', gloss: '#a3cdf5', cheek: '#ff9a8d' },
  cold: { wool: '#e6edf5', shade: '#c3d1e1', light: '#ffffff', band: '#ffffff', knit: '#aebfd3', rubber: '#b4c6da', deep: '#8fa6c0', gloss: '#e2ebf4', cheek: '#bfd2e6' },
};

/* ------------------------------------------------------------------ the body. x = 0 is its middle */
const BODY = 'M-25 84C-30 99-70 93-73 131L-76 204C-77 230-62 241-42 241L42 241C62 241 77 230 76 204L73 131C70 93 30 99 25 84Z';
const COLLAR = 'M-31 67Q-38 68-38 78Q-38 90-31 91Q0 97 31 91Q38 90 38 78Q38 68 31 67Q0 72-31 67Z';
const LIP = 'M-31 42Q-35 47-31 53L-21 72L21 72L31 53Q35 47 31 42Q0 52-31 42Z';
const MOUTH = 'M-31 42A31 7 0 0 1 31 42A31 7 0 0 1-31 42Z';
const STEM = 'M-8 30L-8 46L8 46L8 30Z';
const TAB = 'M-15 17Q-14 10-8 10L8 10Q14 10 15 17L12 30Q11 33 8 33L-8 33Q-11 33-12 30Z';
const BOOT = 'M17 256Q17 248 27 249L37 250Q57 255 56 269Q55 275 48 275L24 275Q17 275 17 268Z';
const MITTEN = 'M-11 3C-15-7-14-25 0-26C14-25 15-7 11 3Z';
const THUMB = 'M-7-7C-13-16-22-14-21-6C-20 1-13 3-8 1Z';

/**
 * Where an arm goes: its sleeve, and where the mitten sits and points. The right one; the left one is mirrored.
 * over: it lies on the body, and its outline begins only a little way down the sleeve, so that it grows out of the
 * jumper. grip: only the mitten is in front of the body.
 */
const ARMS = {
  up: { sleeve: 'M62 146C82 143 95 128 98 112', at: '99 110', turn: 10 },
  high: { sleeve: 'M62 146C84 138 93 114 92 94', at: '92 92', turn: -4 },
  down: { sleeve: 'M64 148C82 160 88 176 88 194', at: '88 196', turn: 174 },
  hip: { sleeve: 'M58 142C116 146 122 190 80 208', at: '80 207', turn: 246, grip: true },
  hold: { sleeve: 'M64 152C80 176 97 170 97 154', at: '97 152', turn: 0 },
  hug: { sleeve: 'M58 140C74 192 30 203-12 190', at: '-11 190', turn: -72, over: true },
  hugLow: { sleeve: 'M58 140C76 210 30 221-6 211', at: '-5 211', turn: -74, over: true },
  clasp: { sleeve: 'M58 140C77 190 50 205 22 199', at: '23 199', turn: -84, over: true },
};

/* ------------------------------------------------------------------ faces: eyes at (±26, 138), the mouth under them */
const EYE_Y = 138;
const line = (d, w = 5) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}"/>`;
const eyes = (one) => `<g class="pc-b__eyes">${one(-26, -1)}${one(26, 1)}</g>`;
const open = (rx, ry) => (x) => `<ellipse cx="${x}" cy="${EYE_Y}" rx="${rx}" ry="${ry}" fill="${INK}"/><circle cx="${x - rx * 0.3}" cy="${EYE_Y - ry * 0.36}" r="${rx * 0.38}" fill="#fff"/><circle cx="${x + rx * 0.34}" cy="${EYE_Y + ry * 0.42}" r="${rx * 0.18}" fill="#fff"/>`;
/** An open mouth: its outline, and the tongue in it. */
const mouth = (d, tongue) => `<path d="${d}" fill="#7d1130"/>${tongue ? `<path d="${tongue}" fill="#ff8b9d"/>` : ''}${line(d, 4)}`;
const worried = line('M-40 121Q-31 118-20 112M40 121Q31 118 20 112', 4.5);
const grin = mouth('M-15 151Q0 156 15 151Q14 171 0 171Q-14 171-15 151Z', 'M-9 167Q0 158 9 167Q5 170 0 170Q-5 170-9 167Z');

const FACES = {
  cheerful: () => eyes(open(7, 9)) + grin,
  smiling: () => eyes(open(7, 9)) + line('M-11 153Q0 165 11 153'),
  warm: () => eyes((x) => line(`M${x - 10} 142Q${x} 129 ${x + 10} 142`)) + line('M-11 153Q0 166 11 153'),
  crying: () => worried + eyes(open(10, 11.5)) + mouth('M-14 166Q-13 153 0 153Q13 153 14 166Q7 162 0 162Q-7 162-14 166Z'),
  hungry: () => eyes(open(10.5, 12)) + mouth('M-23 155Q0 151 23 155Q23 184 0 184Q-23 184-23 155Z', 'M-14 178Q-4 163 6 170Q13 165 15 177Q9 182 0 182Q-9 182-14 178Z'),
  furious: () => eyes((x, side) => `<circle cx="${x}" cy="${EYE_Y + 3}" r="8.5" fill="${INK}"/><circle cx="${x + 2}" cy="${EYE_Y + 6}" r="2.6" fill="#fff"/><path d="M${x + side * 18} ${EYE_Y - 17}L${x - side * 13} ${EYE_Y - 4}" stroke="${INK}" stroke-width="8"/>`)
    + '<path d="M-19 170L-17 157Q0 152 17 157L19 170Q0 165-19 170Z" fill="#fff"/>' + line('M-19 170L-17 157Q0 152 17 157L19 170Q0 165-19 170ZM-7 155L-7 167M7 155L7 167', 4),
  regal: () => eyes((x) => `<path d="M${x - 9} ${EYE_Y + 3}L${x + 9} ${EYE_Y + 3}A9 9 0 0 1 ${x - 9} ${EYE_Y + 3}Z" fill="${INK}"/><circle cx="${x - 2}" cy="${EYE_Y + 7}" r="2.2" fill="#fff"/>${line(`M${x - 11} ${EYE_Y + 2}L${x + 11} ${EYE_Y + 2}`, 4.5)}`) + line('M-9 158Q5 167 14 154'),
  asleep: () => eyes((x) => line(`M${x - 10} 137Q${x} 148 ${x + 10} 137`)) + mouth('M-6 160A6 7 0 1 1 6 160A6 7 0 1 1-6 160Z'),
  wobbly: () => worried + eyes(open(7.5, 9.5)) + line('M-13 159Q-9 153-4 158T5 158T14 156'),
  cold: () => worried + eyes(open(7, 9)) + line('M-15 160L-10 155L-5 161L0 155L5 161L10 155L15 160', 4.5),
};

/** arms: [left, right]. props: what else belongs to it (props.js). bare: something sits on its neck instead of the lid. lid: how the lid jumps. */
const LOOKS = {
  cheerful: { arms: ['up', 'up'] },
  waving: { arms: ['hip', 'high'], face: 'cheerful', wave: true },
  smiling: { arms: ['down', 'down'] },
  warm: { arms: ['hugLow', 'hug'], props: ['steam'] },
  crying: { arms: ['down', 'down'], props: ['tears', 'puddle'] },
  hungry: { arms: ['hold', 'hold'], props: ['fork', 'spoon'] },
  furious: { arms: ['hip', 'hip'], props: ['jets'], palette: 'hot', lid: 'translate(3 -9) rotate(11 0 34)' },
  regal: { arms: ['hip', 'hold'], props: ['cape', 'ruff', 'crown', 'cup'], bare: true },
  asleep: { arms: [], props: ['cap', 'blanket', 'zzz'], bare: true },
  wobbly: { arms: ['clasp', 'clasp'] },
  cold: { arms: ['clasp', 'clasp'], palette: 'cold' },
};
export const STATES = Object.freeze(Object.keys(LOOKS));

/* ------------------------------------------------------------------ how it is printed */
/** shapes: [[path, width of a line or 0 for a filled one, transform]]. more: how far it reaches beyond them. */
const trace = (shapes, colour, more) => shapes.map(([d, w = 0, move = '']) => `<path d="${d}"${move && ` transform="${move}"`} fill="${w ? 'none' : colour}" stroke="${colour}" stroke-width="${w + more * 2}"/>`).join('');
const inGroup = (cls, body) => (cls ? `<g class="${cls}">${body}</g>` : body);

function bootOf(c, side) {
  const flip = `scale(${side} 1)`;
  return {
    shapes: [['M27 236L27 258', 17, flip], [BOOT, 0, flip]],
    art: `<g transform="${flip}"><path d="M27 236L27 254" fill="none" stroke="${c.deep}" stroke-width="17"/><path d="${BOOT}" fill="${c.rubber}"/><path d="M17 269Q36 275 56 269L56 270Q54 275 48 275L24 275Q17 275 17 269Z" fill="${c.deep}"/><path d="M18 253Q27 257 37 253" fill="none" stroke="${c.band}" stroke-width="6"/><path d="M42 257Q48 260 50 264" fill="none" stroke="${c.gloss}" stroke-width="3.5"/></g>`,
  };
}

/** An arm in one or two pieces: the sleeve, and the mitten if it lies in front of what the sleeve goes behind. */
function armOf(c, name, side, wave) {
  const { sleeve, at, turn, over, grip } = ARMS[name];
  const flip = `scale(${side} 1)`;
  const move = `${flip} translate(${at}) rotate(${turn})`;
  const cls = wave ? 'pc-b__wave' : '';
  const from = over ? ' pathLength="100" stroke-dasharray="0 27 100" stroke-linecap="butt"' : ''; // open at the shoulder
  const wool = `<g transform="${flip}" fill="none">${over ? `<path d="${sleeve}"${from} stroke="${INK}" stroke-width="${22 + OUTLINE * 2}"/>` : ''}`
    + `<path d="${sleeve}"${from} stroke="${c.shade}" stroke-width="22"/><path d="${sleeve}" transform="translate(-1.5 -2)" stroke="${c.wool}" stroke-width="${over ? 19 : 17}"/></g>`;
  const hand = `<g transform="${move}"><path d="${THUMB}" fill="${c.deep}"/><path d="${MITTEN}" fill="${c.rubber}"/><path d="M-7-10C-8-17-5-20-1-21" fill="none" stroke="${c.gloss}" stroke-width="3.5"/><path d="M-12 1Q0 5 12 1" fill="none" stroke="${c.band}" stroke-width="6.5"/></g>`;
  const mitten = [[MITTEN, 0, move], [THUMB, 0, move]];
  if (grip) return [{ cls, shapes: [[sleeve, 22, flip]], art: wool }, { cls, front: true, shapes: mitten, art: hand }];
  if (over) return [{ cls, sleeve: true, shapes: [], art: wool }, { cls, front: true, shapes: mitten, art: hand }];
  return [{ cls, shapes: [[sleeve, 22, flip], ...mitten], art: wool + hand }];
}

const neckOf = (c) => ({ shapes: [[MOUTH], [LIP]], art: `<path d="${MOUTH}" fill="${c.deep}"/>` });
const lidOf = (c, move = '') => ({
  cls: 'pc-b__lid',
  shapes: [[STEM, 0, move], [TAB, 0, move]],
  art: `<g transform="${move}"><path d="${STEM}" fill="${c.deep}"/><path d="${TAB}" fill="${c.rubber}"/><path d="M13 13L15 17L12 30Q11 33 8 33L-4 33Q9 29 13 13Z" fill="${c.deep}" opacity="0.6"/><ellipse cx="0" cy="20" rx="5.6" ry="4" fill="${INK}"/></g>`,
});
/** The front of the neck again: the lid stands in it. */
const lipOf = (c) => ({
  shapes: [[LIP]],
  art: `<path d="${LIP}" fill="${c.rubber}"/><path d="M-26 50L-17 68" fill="none" stroke="${c.gloss}" stroke-width="4"/><path d="M31 53L21 72L8 72L14 50Q24 49 31 45Z" fill="${c.deep}" opacity="0.55"/>`,
});

const STITCHES = [[53, 120], [61, 138], [-61, 172], [61, 172], [-14, 110], [14, 110], [-34, 112], [34, 112], [-42, 184], [42, 184], [-14, 186], [14, 186]]
  .map(([x, y]) => `M${x - 4} ${y - 4}L${x} ${y + 2}L${x + 4} ${y - 4}`).join('');
const HEM = [-60, -48, -36, -24, -12, 0, 12, 24, 36, 48, 60].map((x) => `M${x} 231L${x} 244`).join('');

function jumperOf(c, id) {
  const hearts = [-60, -36, -12, 12, 36, 60].map((x) => `<path d="${HEART}" transform="translate(${x} ${210 + 5 * (1 - (x / 80) ** 2)})" fill="${c.knit}"/>`).join('');
  return {
    shapes: [[BODY], [COLLAR]],
    art: `<clipPath id="${id}"><path d="${BODY}"/></clipPath><path d="${BODY}" fill="${c.shade}"/><g clip-path="url(#${id})">`
      + `<path d="${BODY}" transform="translate(-9 -6)" fill="${c.wool}"/><path d="${STITCHES}" fill="none" stroke="${c.shade}" stroke-width="3"/>`
      + `<path d="M-63 146C-63 122-55 113-43 109" fill="none" stroke="${c.light}" stroke-width="7"/>`
      + `<path d="M-90 197Q0 207 90 197L90 219Q0 229-90 219Z" fill="${c.band}"/><path d="M-90 197Q0 207 90 197M-90 219Q0 229 90 219" fill="none" stroke="${c.knit}" stroke-width="3.5"/>${hearts}`
      + `<path d="${HEM}" fill="none" stroke="${c.shade}" stroke-width="4"/></g>${trace([[COLLAR]], INK, OUTLINE - 1)}`
      + `<path d="${COLLAR}" fill="${c.wool}"/><path d="M12 70Q24 70 31 67Q38 68 38 78Q38 90 31 91Q18 94 6 94Q14 82 12 70Z" fill="${c.shade}" opacity="0.7"/>`
      + `<path d="M-27 73L-27 85M-14 75L-14 88M0 76L0 89M14 75L14 88M27 73L27 85" fill="none" stroke="${c.shade}" stroke-width="4"/><path d="M-33 76Q-33 72-29 72" fill="none" stroke="${c.light}" stroke-width="4"/>`,
  };
}

let made = 0; // a clip path needs a name of its own on the page
const cheeksOf = (c) => [-49, 49].map((x) => `<ellipse cx="${x}" cy="156" rx="10" ry="7" fill="${c.cheek}"/>`).join('');

export function bottleFace(state) {
  const look = LOOKS[state];
  const c = PALETTES[look.palette || 'gold'];
  const wears = look.props || [];
  made += 1;
  return '<svg class="pc-f" viewBox="-60 88 120 120" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">'
    + `<clipPath id="pc-b${made}"><circle cx="0" cy="150" r="50"/></clipPath><circle cx="0" cy="150" r="53" fill="${c.shade}" stroke="${INK}" stroke-width="6"/><g clip-path="url(#pc-b${made})"><circle cx="-5" cy="146" r="51" fill="${c.wool}"/>`
    + `<g transform="translate(0 22) scale(0.86)">${cheeksOf(c)}${FACES[look.face || state]()}${wears.includes('tears') ? PROPS.tears(c).art : ''}</g></g>`
    + `${wears.includes('crown') ? `<g transform="translate(0 68) scale(0.72)">${trace(PROPS.crown(c).shapes, INK, OUTLINE)}${PROPS.crown(c).art}</g>` : ''}</svg>`;
}

export function bottle(state, { palette = '', face = '', rim = true, title = '' } = {}) {
  const look = LOOKS[state];
  const c = PALETTES[palette || look.palette || 'gold'];
  made += 1;
  const props = (look.props || []).map((name) => PROPS[name](c));
  const arms = look.arms.flatMap((name, i) => armOf(c, name, i ? 1 : -1, Boolean(look.wave && i)));
  const order = [ // from the back to the front
    ...props.filter((p) => p.at === 'back'),
    bootOf(c, 1),
    bootOf(c, -1),
    ...arms.filter((p) => !p.front && !p.sleeve),
    neckOf(c),
    ...(look.bare ? [] : [lidOf(c, look.lid)]),
    lipOf(c),
    jumperOf(c, `pc-b${made}`),
    ...arms.filter((p) => p.sleeve),
    { shapes: [], art: cheeksOf(c) + FACES[face || look.face || state]() },
    ...props.filter((p) => !p.at),
    ...arms.filter((p) => p.front),
    ...props.filter((p) => p.at === 'front'),
  ];
  const under = (colour) => order.map((p) => inGroup(p.cls, trace(p.shapes, colour, OUTLINE + RIM))).join('');
  const name = title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"';
  return `<svg class="pc-b pc-b--${state}" viewBox="-130 -26 260 322" ${name} stroke-linecap="round" stroke-linejoin="round">`
    + (rim ? `<g transform="translate(4 6)">${under(INK)}</g>${under('#fffdf7')}` : '')
    + `${order.map((p) => inGroup(p.cls, trace(p.shapes, INK, OUTLINE) + p.art)).join('')}</svg>`;
}
