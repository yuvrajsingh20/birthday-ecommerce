/**
 * Original artwork for Santa's visit in the Christmas film (film/santa.js), all inline SVG: the sleigh with
 * its two reindeer, and five wrapped gifts. The moving parts of the sleigh are groups with an sn- class and
 * their own pivot; css/scenes/cake.css makes them gallop, wave and sway.
 *
 * `id` starts every gradient's id, because ids are shared by the whole document.
 */

/* ------------------------------------------------------------------ small helpers */
const n1 = (v) => Math.round(v * 10) / 10;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
/** `list`: [offset, colour] pairs. */
const gradient = (kind, id, at, list) => `<${kind}Gradient id="${id}" ${at}>${list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</${kind}Gradient>`;
const DOWN = 'x2="0" y2="1"';

/* ================================================================== the sleigh, flying to the right */
export const VIEW = { w: 640, h: 220 };
/** The mouth of the sack: gifts fly out of here. */
export const SACK = { x: 82, y: 74 };

/* ------------------------------------------------------------------ reindeer, each drawn around its own middle */
const SIZE = 1.05;
/** x, y, tilt: where each one is. legs: resting angles of the near and far foreleg, the near and far hind leg. */
const REAR = { x: 365, y: 133, tilt: -5, legs: [-40, -48, 32, 23] };
const LEADER = { x: 532, y: 120, tilt: -9, legs: [-44, -52, 30, 21] };

const BODY = 'M-46 -10C-45 -18 -38 -22 -29 -21C-17 -20 -8 -14 6 -17.5C22 -21.5 29 -34 37 -45C43 -54 49 -61 59 -61C69 -61 74 -53 82 -48C89 -44.5 97 -44 98 -37C99 -30 92 -26 85 -26C78 -25.5 73 -27 68 -28C61 -29 58 -22 56 -14C55 -4 55 7 45 14C34 22 18 20 5 15C-5 11 -12 6 -22 8C-34 12 -48 12 -51 0C-52 -5 -49 -7 -46 -10Z';
const ANTLER = 'M50 -56C46 -66 36 -70 28 -77C24 -80 17 -81 12 -84C9 -86 11 -90 14 -89C18 -88 20 -86 24 -85C22 -90 22 -95 25 -99C27 -102 31 -100 30 -97C28 -91 30 -84 35 -79C38 -76 41 -74 43 -72C43 -79 44 -84 48 -89C50 -92 54 -90 52 -87C49 -81 49 -74 51 -67C54 -70 60 -75 66 -75C70 -75 69 -71 66 -70C61 -69 57 -63 56 -58Z';
const FAR_ANTLER = 'M58 -57C56 -67 46 -72 37 -79C29 -85 30 -97 34 -101C37 -103 40 -101 39 -98C37 -92 39 -85 44 -80C47 -77 50 -75 52 -73C52 -80 53 -85 57 -90C59 -93 63 -91 61 -88C58 -82 58 -75 60 -68C63 -71 69 -76 75 -76C79 -76 78 -72 75 -71C70 -70 67 -64 66 -57Z';
/** Both halves of a leg end in the same circle around the joint, so it bends without a step. */
const FORELEG = {
  thigh: 'M-12 -2C-12 10 -6.5 20 -4.8 33C-4.8 39.5 5 39.5 5 33C6 22 12 12 12 -1C11 -14 -11 -14 -12 -2Z',
  shin: 'M-4.8 33C-4.2 41 -3.2 48 -3.6 54C-4.8 58 -5 62 -5 65Q-5 67.5 -2.5 67.5L7 67.5Q9.5 67.5 8.6 65C7.6 61 6 57.5 4.8 54C3.6 48 4.8 41 5 33C5 26.5 -4.8 26.5 -4.8 33Z',
  joint: '0px 33px',
  bend: 'sn-knee',
};
const HINDLEG = {
  thigh: 'M-16 2C-18 12 -13 24 -10 37C-9 46.5 4 47 4 38C5 29 13 24 15 13C17 0 10 -12 0 -12C-10 -12 -15 -6 -16 2Z',
  shin: 'M-10 38C-8 45 -4.5 51 -4.4 57C-5.4 61 -5.6 65 -5.6 68Q-5.6 70.5 -3 70.5L6.5 70.5Q9 70.5 8.2 68C7.2 64 5.6 60 4.6 57C4 50 4 45 4 38C4 29 -10 29 -10 38Z',
  joint: '-3px 38px',
  bend: 'sn-hock',
};

/** at / bendAt: how far into the stride the leg and its joint are when the film starts (0..1). */
function leg({ thigh, shin, joint, bend }, { x, y, angle, at, bendAt, upper, lower }) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})"><g class="sn-leg" style="transform-origin:0px 0px;--at:${at}">
    <g class="${bend}" style="transform-origin:${joint};--at:${bendAt}">${path(shin, lower)}</g>${path(thigh, upper)}</g></g>`;
}

function reindeer(u, { x, y, tilt, legs }, leads) {
  const strap = (d, stroke, w) => path(d, 'none', ` stroke="${stroke}" stroke-width="${w}"`);
  // The leader is a third of a stride ahead, so their legs never cross.
  return `<g class="sn-deer"${leads ? ' style="--lead:.3"' : ''}><g transform="translate(${x} ${y}) rotate(${tilt}) scale(${SIZE})">
    ${path(FAR_ANTLER, '#a9713f')}
    ${leg(FORELEG, { x: 34, y: 1, angle: legs[1], at: 0.62, bendAt: 0.51, upper: '#935b38', lower: u('shinfar') })}
    ${leg(HINDLEG, { x: -24, y: 2, angle: legs[3], at: 0.12, bendAt: 0.57, upper: '#935b38', lower: u('shinfar') })}
    <g class="sn-tail" style="transform-origin:-43px -11px">${path('M-40 -18C-46 -28 -58 -32 -69 -27C-65 -25 -64 -23 -66 -20C-61 -20 -59 -18 -59 -14C-53 -9 -46 -6 -43 -6Z', u('cream'))}</g>
    <g clip-path="${u('body')}">${path('M-52 -61H98V22H-52Z', '#ffe9bd')}${path(BODY, u('fur'), ' transform="translate(0 3)"')}
      ${path('M-17 8C-8 5 2 9 10 11.5C21 14.5 31 13 36 8L36 23L2 23Z', u('cream'))}${path('M85 -49C77 -43 75 -33 81 -24L98 -24L98 -48Z', u('cream'))}</g>
    ${leg(HINDLEG, { x: -31, y: -3, angle: legs[2], at: 0.24, bendAt: 0.69, upper: u('thigh'), lower: u('shin') })}
    ${leg(FORELEG, { x: 29, y: 2, angle: legs[0], at: 0.74, bendAt: 0.63, upper: u('thigh'), lower: u('shin') })}
    ${path('M59 -28C55 -18 57 -6 50 5C47 10 44 14 38 22C38 19 38 17 37 15C34 20 29 24 21 26C23 22 23 19 22 16C30 9 34 0 38 -8C43 -18 49 -25 59 -28Z', u('cream'))}
    ${strap('M-44 -2C-20 5 6 4 32 -2M5 -15C11 -6 12 5 9 13', '#b81c36', 5)}${strap('M22 -24C22 -10 33 1 51 0', u('red'), 9)}
    <g fill="${u('bell')}"><circle cx="23" cy="-11" r="4.4"/><circle cx="31.5" cy="0" r="4.4"/><circle cx="42" cy="6" r="4.4"/></g>
    ${path('M53 -52C46 -62 36 -63 24 -58C31 -48 43 -45 52 -47Z', u('fur'))}${path('M48 -52C43 -58 37 -59 30 -57C36 -51 42 -49 47 -50Z', '#f3b99a')}
    ${path(ANTLER, u('sacking'))}
    <ellipse cx="69" cy="-46" rx="4" ry="4.9" fill="#2b1412"/><circle cx="70.6" cy="-48" r="1.7" fill="#fff"/>
    ${strap('M61.5 -49C64 -54 70 -55 74 -51.5M93 -30C88 -28 82 -29 78 -34', '#8f4f31', 2.2)}
    ${leads ? `<circle cx="94" cy="-39" r="7.5" fill="${u('red')}"/><circle cx="92" cy="-42" r="2.2" fill="#fff" opacity=".85"/>` : '<ellipse cx="94" cy="-40" rx="5.5" ry="4.5" fill="#4a2622"/>'}
  </g></g>`;
}

/* ------------------------------------------------------------------ harness */
/** How far a reindeer rises and falls (cake-sn-bob in cake.css). */
const BOB = 1.7;
const turned = (x, y, deg, k, [px, py]) => {
  const t = (deg * Math.PI) / 180;
  return [n1(x + k * (px * Math.cos(t) - py * Math.sin(t))), n1(y + k * (px * Math.sin(t) + py * Math.cos(t)))];
};
const on = (deer, point) => turned(deer.x, deer.y, deer.tilt, SIZE, point);
/** The sleigh is drawn level, then tipped nose up around this point. */
const TIP = { deg: -6, x: 136, y: 165 };
const HAND = [235.5, 88.5];
const PROW = turned(TIP.x, TIP.y, TIP.deg, 1, [111, -24]);
const [RUMP, BACK, CHEST] = [[-44, -2], [15, -22], [51, 0]];

/**
 * A strap between two points, with a little slack. An end that is tied to a reindeer rises and falls with
 * it: turning the strap around its other end by --pull keeps both ends tied.
 */
function strap(u, from, to, { slack, width, moves }) {
  const pull = (still, moving, leads) => `class="sn-tie" style="transform-origin:${still[0]}px ${still[1]}px;--pull:${((Math.atan(BOB / (moving[0] - still[0])) * 180) / Math.PI).toFixed(3)}deg${leads ? ';--lead:.3' : ''}"`;
  const rope = path(`M${from[0]} ${from[1]}Q${n1((from[0] + to[0]) / 2)} ${n1((from[1] + to[1]) / 2 + slack)} ${to[0]} ${to[1]}`, 'none', ` stroke="#eeb765" stroke-width="${width}"`);
  const rings = [from, to].filter((p) => p !== HAND).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.8" fill="${u('bell')}"/>`).join('');
  return moves === 'both'
    ? `<g ${pull(to, from, false)}><g ${pull(from, to, true)}>${rope}${rings}</g></g>`
    : `<g ${pull(from, to, false)}>${rope}${rings}</g>`;
}

/* ------------------------------------------------------------------ the sack, Santa, the sleigh itself */
function sack(u) {
  const present = (x, y, angle, w, hh, paper, ribbon) => `<g transform="translate(${x} ${y}) rotate(${angle})">${path(`M${-w / 2} 0h${w}v${hh}h${-w}zM${-w / 2 - 2} -3h${w + 4}v8h${-w - 4}z`, paper)}
    ${path(`M${-w / 2} 5h${w}v3h${-w}z`, '#501028', ' opacity=".25"')}${path(`M-3.5 -3h7v${hh}h-7z`, ribbon)}${path('M0 0C-4 -13 -16 -15 -14 -7C-13 -2 -4 0 0 0C4 0 13 -2 14 -7C16 -15 4 -13 0 0Z', ribbon)}</g>`;
  return `${path('M36 78C48 69 110 65 125 74C120 92 44 94 36 78Z', '#7a4c2c')}
    ${present(59, 54, -14, 26, 40, u('green'), '#f9d680')}${present(87, 46, 5, 28, 46, u('gold'), '#cf1f3a')}${present(110, 58, 19, 22, 34, '#f2a9b8', '#fff3dc')}
    ${path('M34 76C44 88 62 83 74 88C88 93 106 86 127 72C129 81 123 91 117 98C133 108 137 128 129 144L46 144C30 130 32 108 48 99C40 92 34 84 34 76Z', u('sacking'))}
    ${path('M62 106C52 114 49 123 50 134C54 123 57 114 66 107ZM105 106C115 113 119 123 117 134C113 124 109 114 101 107ZM60 101C60 97 59 94 57 91C62 94 64 98 64 102ZM106 100C108 96 112 92 116 89C114 93 112 97 110 99Z', '#94602f', ' opacity=".45"')}
    ${path('M34 76C44 88 62 83 74 88C88 93 106 86 127 72C128 78 126 82 122 85C106 95 88 99 73 95C61 91 46 93 38 87C35 83 34 80 34 76Z', '#fff1d4')}
    ${path('M48 99C66 107 98 107 117 98M70 104C66 109 65 114 67 119M72 105C76 109 78 114 77 118', 'none', ' stroke="#cf1f3a" stroke-width="3.6"')}`;
}

/** His raised arm, his body and his head. The arm with the reins goes over the harness (reinArm). */
function santa(u) {
  return `<g class="sn-arm" style="transform-origin:188px 110px;--at:.3">
      ${path('M184 124C206 122 225 112 234 96C241 84 246 70 249 59L228 52C225 64 220 74 212 81C203 88 190 92 180 96Z', u('red'))}
      ${path('M228 52C225 64 220 74 212 81C207 85 202 87 196 89C204 89 211 87 217 82C225 75 230 65 233 54Z', '#ff9c86')}
      <g class="sn-hand" style="transform-origin:239px 55px;--at:.05"><g transform="translate(239 53) rotate(18)">
        ${path('M-9 -3C-9 -8 -10 -10 -12 -13C-17 -16 -20 -21 -17 -25C-14 -28 -10 -25 -8 -20C-8 -30 -4 -37 3 -37C11 -37 13 -28 10 -3Z', u('green'))}
        ${path('M-10 -6C-15 -6 -15 6 -10 6L10 6C15 6 15 -6 10 -6Z', u('white'))}</g></g></g>
    ${path('M120 146C116 124 128 102 150 94C170 88 190 94 198 108C204 120 204 132 200 146Z', '#a81530')}
    <g transform="translate(177 68) rotate(-4) scale(.86)">
      <g class="sn-hat" style="transform-origin:0px -18px">
        ${path('M-26 -8C-28 -20 -25 -29 -20 -34C-30 -40 -44 -42 -58 -40L-60 -50C-40 -55 -20 -53 -4 -48C14 -43 27 -34 25 -18Z', u('red'))}
        ${path('M-60 -50C-40 -55 -20 -53 -4 -48C14 -43 27 -34 25 -18C22 -32 9 -39 -5 -43C-20 -48 -40 -50 -59 -46Z', '#ff9c86')}
        <circle cx="-63" cy="-45" r="9" fill="${u('white')}"/></g>
      ${path('M-20 -8C-21 6 -14 20 2 22C14 22 23 18 26 11C29 6 28 1 25 -3C25.5 -8 24 -13 23 -18C8 -20 -8 -16 -20 -8Z', u('skin'))}
      <g fill="#ee6f66" opacity=".55"><circle cx="-5" cy="8" r="6"/><circle cx="23.5" cy="4" r="3.6"/></g>
      ${path('M-22 -8C-27 8 -34 16 -48 18C-42 24 -38 25 -34 25C-37 32 -41 35 -46 36C-42 42 -35 43 -28 42C-30 48 -36 52 -42 54C-24 60 -2 56 12 45C24 36 30 22 28 6C22 12 12 14 2 13C-8 12 -14 4 -15 -10Z', u('white'))}
      ${path('M-21 9C-24 19 -30 27 -42 31C-31 31 -22 24 -21 9ZM-13 25C-16 35 -23 42 -34 46C-22 46 -13 38 -13 25ZM4 40C0 46 -6 49 -15 50C-5 52 3 48 4 40Z', '#cdbdd8')}
      ${path('M1 19C3 36 19 36 22 16C14 19 8 20 1 19Z', '#7d1a2c')}${path('M6 28C9 23 16 23 18 26C15 32 9 32 6 28Z', '#ef7c7c')}
      ${path('M13 8C6 5 -4 7 -9 14C-12 18 -17 18 -19 15C-18 23 -8 26 2 21C8 18 12 14 14 11C18 17 26 18 31 11C33 8 33 6 31 4C28 7 20 5 13 8Z', '#fff')}
      ${path('M-2 0C-2 -9 8 -10 9 -1C6 -4 2 -4 -2 0ZM14.5 -3C15 -11 23 -11 23 -4C21 -6 17 -6 14.5 -3Z', '#2b1412')}
      <ellipse cx="14" cy="3" rx="6.5" ry="5.6" fill="#ea6a5f"/><circle cx="12.5" cy="1" r="1.8" fill="#ffd9c9"/>
      ${path('M-26 -14C-10 -24 10 -28 24 -26C31 -23 31 -14 26 -13C10 -16 -8 -12 -20 -3C-28 0 -33 -9 -26 -14Z', u('white'))}</g>`;
}

function reinArm(u) {
  return `${path('M132 112C132 96 150 91 161 100C167 105 170 111 175 114C185 113 196 107 207 98L216 111C203 124 186 134 168 135C146 136 132 126 132 112Z', u('red'))}
    ${path('M132 112C132 96 150 91 161 100C167 105 170 111 175 114C168 113 164 107 158 102C149 96 137 98 132 112Z', '#ff9c86')}
    <g transform="translate(217 100) rotate(-30)">
      ${path('M-2 -7C4 -8 7 -10 9 -14C11 -18 17 -17 17 -13C17 -10 15 -8 14 -7C19 -7 23 -4 23 1C23 7 15 9 8 8.5C4 8 1 8 -2 7Z', u('green'))}
      ${path('M22 -1C15 1 11 4 10 9', 'none', ' stroke="#eeb765" stroke-width="2.6"')}
      ${path('M-9 -7C-9 -11 1 -11 1 -7L1 7C1 11 -9 11 -9 7Z', u('white'))}</g>`;
}

function hull(u) {
  const RAIL = 'M247 128C247 123 240 122 238 127C235 136 247 142 254 135C263 126 253 112 238 114C218 117 208 130 184 133C148 138 108 135 76 126C46 117 52 86 43 68C37 57 20 59 17 73C15 87 31 91 35 81C37 75 30 72 27 77';
  const line = (d, stroke, w) => path(d, 'none', ` stroke="${stroke}" stroke-width="${w}"`);
  return `<g transform="rotate(${TIP.deg} ${TIP.x} ${TIP.y})">
    ${line('M22 183C28 193 42 196 60 196L208 196C238 196 258 186 262 170', '#8a5a2a', 5)}
    ${line('M90 168C90 184 76 187 72 202M90 168C90 184 104 187 108 202M186 168C186 184 172 187 168 202M186 168C186 184 200 187 204 202', u('gold'), 5)}
    ${line('M14 189C20 199 36 202 56 202L206 202C238 202 261 190 260 170C259 159 245 159 245 169C245 176 253 177 254 171', u('gold'), 6)}
    ${path('M43 68C37 57 20 59 17 73C15 84 18 92 20 106C24 140 44 164 84 170C118 175 160 175 200 170C236 164 254 152 256 133C263 124 253 112 238 114C218 117 208 130 184 133C148 138 108 135 76 126C46 117 52 86 43 68Z', u('red'))}
    ${path('M50 110C58 130 78 136 108 140C150 145 192 141 226 126C196 136 150 139 110 135C82 131 62 128 50 110Z', '#ff8d83', ' opacity=".6"')}
    ${line('M40 122C52 140 84 148 120 150C160 152 204 148 238 138C232 153 212 160 184 163C154 166 118 166 92 162C64 157 48 144 40 122Z', u('gold'), 2.6)}
    ${line(RAIL, u('gold'), 6.5)}${line('M232 114C214 119 204 129 184 131C148 136 108 133 77 124C52 116 54 88 45 70', '#fff3c4', 1.8)}</g>`;
}

/** Santa, his sleigh and two reindeer: one SVG, VIEW in size. */
export function sleigh(id) {
  const u = (name) => `url(#${id}-${name})`;
  const down = (name, ...list) => gradient('linear', `${id}-${name}`, DOWN, list);
  const fixed = (name, y1, y2, ...list) => gradient('linear', `${id}-${name}`, `gradientUnits="userSpaceOnUse" x2="0" y1="${y1}" y2="${y2}"`, list);
  return `<svg class="ck-santa__art" viewBox="0 0 ${VIEW.w} ${VIEW.h}" aria-hidden="true" focusable="false">
  <defs>
    ${fixed('fur', -58, 30, [0, '#f2c184'], [1, '#b87642'])}${fixed('thigh', -12, 36, [0, '#dda36800'], [0.4, '#d3985e'], [1, '#b87642'])}
    ${down('shin', [0.4, '#b87642'], [0.69, '#fae6c4'], [0.71, '#8a5a4b'])}${down('shinfar', [0.4, '#935b38'], [0.69, '#d2b18b'], [0.71, '#613e38'])}
    ${down('cream', [0, '#fff3dc'], [1, '#ecc99b'])}${down('gold', [0, '#fff0b5'], [0.5, '#f5c352'], [1, '#cd8d30'])}
    ${down('red', [0, '#f4525c'], [0.45, '#cf1f3a'], [1, '#8b0f30'])}${down('white', [0, '#ffffff'], [0.55, '#f6eef4'], [1, '#cfc0d8'])}
    ${down('skin', [0, '#ffdcbc'], [1, '#f0a783'])}${down('sacking', [0, '#f8e2ba'], [1, '#b98850'])}${down('green', [0, '#62c18c'], [1, '#1f7752'])}
    ${gradient('radial', `${id}-bell`, 'cx=".35" cy=".3" r=".75"', [[0, '#fff7d2'], [0.4, '#f7c654'], [1, '#b8741f']])}
    <clipPath id="${id}-body"><path d="${BODY}"/></clipPath>
  </defs>
  <g fill="none" stroke-linecap="round">
    ${sack(u)}${santa(u)}
    ${reindeer(u, LEADER, true)}
    ${strap(u, on(REAR, BACK), on(LEADER, BACK), { slack: 12, width: 2.6, moves: 'both' })}
    ${reindeer(u, REAR, false)}
    ${strap(u, HAND, on(REAR, BACK), { slack: 9, width: 2.6 })}
    ${reinArm(u)}${hull(u)}
    ${strap(u, PROW, on(REAR, RUMP), { slack: 6, width: 3.6 })}
    ${strap(u, on(REAR, CHEST), on(LEADER, RUMP), { slack: 6, width: 3.6, moves: 'both' })}
  </g>
</svg>`;
}

/* ================================================================== five gifts, and the paper for their notes
   Each wrapping paper is one small tile. The box, its lid and the frame of its note all use it, so they are
   cut from the same sheet, and the note's card is edged in the colour of the ribbon. */

/* ribbons: sheen, light, mid, dark, inside */
const CREAM = ['#fffdf6', '#fbeed6', '#edd6b0', '#c8a577', '#8f6b48'];
const BERRY = ['#ff9ca2', '#e84c60', '#c6223e', '#90132d', '#560a1c'];
const NAVY = ['#aac1f3', '#5879ca', '#3350a1', '#203672', '#111e47'];
const PINE = ['#a4d9b6', '#4d9d73', '#2a7651', '#184e37', '#0b2f22'];
const GOLD = ['#fff4c8', '#f9d47c', '#e2a73e', '#ad721c', '#6d400b'];

/**
 * base: the paper's colour; lit, shade: the tints of its two sides. tile: its size; scale: on the box; frame:
 * on the note, in frame widths. body, lid: where the tile starts, so that no motif is cut by an edge.
 * art: two half-drop rows of the pattern (a lid shows only the first).
 */
const PAPERS = [
  { // candy stripes, cream ribbon
    ribbon: CREAM, edge: '#b9853a', confetti: ['#c6223e', '#fff1d8', '#e9b04a'],
    base: '#bf1f3b', lit: '#ff9384', shade: '#42041a', tile: 10, scale: 1.1, frame: 1.8, body: [50, 49], lid: [50, 38],
    art: ['<g stroke="#fff2dc"><path d="M-2 12L12-2M-2 2L2-2M8 12L12 8" stroke-width="1.8"/><path d="M-2 7L7-2M3 12L12 3" stroke-width=".6"/></g>', ''],
  },
  { // holly, red ribbon
    ribbon: BERRY, edge: '#c6223e', confetti: ['#2a7651', '#e84c60', '#fff1d8'],
    base: '#1d6247', lit: '#9fe0bb', shade: '#03211a', tile: 14, scale: 1.36, frame: 2, body: [50, 49.2], lid: [54.76, 38.9],
    art: [
      '<path d="M3.4 3.7q-.6.3-1.3.9q-.5-.8-1.2-.2q-.4-1-.9-1.3q.6-.1 1.3-.9q.5.8 1.2.2q.4.8.9 1.3zM3.8 3.6q.3-.6.3-1.6q.9.3 1-.6q1 .4 1.6.2q-.4.6-.4 1.6q-.8-.2-.9.7q-.9-.3-1.6-.3z" fill="#a9dab6"/><g stroke-width="1.5" stroke-linecap="round"><path d="M3 4.4h0M4.5 4h0M3.5 3.1h0" stroke="#ff626e"/><path d="M10.5 3.5h0" stroke="#fff2dc"/></g>',
      '<path d="M10.2 10.6q-.7 0-1.6.3q-.1-.9-.9-.7q0-1-.4-1.6q.6.2 1.6-.2q.1.9 1 .6q0 1 .3 1.6zM10.6 10.7q.5-.5.9-1.3q.7.6 1.2-.2q.7.8 1.3.9q-.5.3-.9 1.3q-.7-.6-1.2.2q-.7-.6-1.3-.9z" fill="#a9dab6"/><g stroke-width="1.5" stroke-linecap="round"><path d="M9.5 11.1h0M11 11.3h0M10.5 10.1h0" stroke="#ff626e"/><path d="M3.5 10.5h0" stroke="#fff2dc"/></g>',
    ],
  },
  { // gold fans, blue ribbon
    ribbon: NAVY, edge: '#3350a1', confetti: ['#e2a73e', '#3350a1', '#fff1d8'],
    base: '#d6962f', lit: '#fff3bd', shade: '#6a3006', tile: 8, scale: 1.375, frame: 1.7, body: [50, 47.5], lid: [44.5, 38],
    art: ['<path d="M0 4a4 4 0 0 1 8 0M-4 8a4 4 0 0 1 8 0a4 4 0 0 1 8 0M1.6 4a2.4 2.4 0 0 1 4.8 0M-2.4 8a2.4 2.4 0 0 1 4.8 0M5.6 8a2.4 2.4 0 0 1 4.8 0" fill="none" stroke="#fff0c2" stroke-width=".6"/>', ''],
  },
  { // cream tartan, green ribbon
    ribbon: PINE, edge: '#2a7651', confetti: ['#fff1d8', '#c6223e', '#2a7651'],
    base: '#fbf0da', lit: '#ffffff', shade: '#8f5061', tile: 14, scale: 1.143, frame: 2, body: [50, 49.1], lid: [46, 39.5],
    art: ['<path d="M3.5 0V14M0 3.5H14" stroke="#c6223ec7" stroke-width="3.2"/><path d="M10.5 0V14M0 10.5H14" stroke="#1d6247e0" stroke-width="1.5"/><path d="M3.5 0V14M0 3.5H14" stroke="#ffe7b4" stroke-width=".5"/>', ''],
  },
  { // snowflakes on midnight blue, gold ribbon
    ribbon: GOLD, edge: '#d3962c', confetti: ['#3350a1', '#e2a73e', '#f4f8ff'],
    base: '#243f84', lit: '#9cbcff', shade: '#070c30', tile: 14, scale: 1.143, frame: 2, body: [50, 49.1], lid: [46, 39.5],
    art: [
      '<path d="M3.5.5v6m-2.6-4.5l5.2 3m0-3l-5.2 3M2.7 1.2l.8.7.8-.7M2.7 5.8l.8-.7.8.7M10.5 2.8v1.4m-.7-.7h1.4" fill="none" stroke="#eef4ff" stroke-width=".7" stroke-linecap="round"/>',
      '<path d="M10.5 7.5v6m-2.6-4.5l5.2 3m0-3l-5.2 3M9.7 8.2l.8.7.8-.7M9.7 12.8l.8-.7.8.7M3.5 9.8v1.4m-.7-.7h1.4" fill="none" stroke="#eef4ff" stroke-width=".7" stroke-linecap="round"/>',
    ],
  },
];

const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');
const tileUrl = ({ tile: s, art }) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">${art.join('')}</svg>`)}")`;

/** Per gift: the colours of its confetti, and the custom properties that put its paper around the note. */
export const WRAPS = PAPERS.map((p) => ({
  confetti: p.confetti,
  note: {
    '--note-paper': p.base,
    '--note-tile': tileUrl(p),
    '--note-tile-size': String(p.frame),
    '--note-edge': p.edge,
    // the frame's four sides catch the light differently, like folds
    '--note-folds': [alpha(p.lit, 0.2), alpha(p.shade, 0.16), alpha(p.shade, 0.3), alpha(p.lit, 0.08)].join(' '),
  },
}));

const giftSvg = (inner) => `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${inner}</svg>`;

/* ------------------------------------------------------------------ the box, open, with tissue and the card in it */
const FRONT = 'M8 46H92V95.6Q92 97 90.6 97H9.4Q8 97 8 95.6Z';
const TISSUE = 'M13 47C14 42.5 16 39.8 19 37.5C20.5 39.5 21.8 40.6 23 41C24 38.8 25.5 37 27.5 35.8C30 39 32 43 33 47ZM68 47C69 42.5 71 39 74 36C76 38 77.4 39.8 78.2 41.2C79.2 39.8 80.2 38.6 81.8 37.6C84.5 40 86.4 43.5 87 47Z';
const CREASES = 'M19 37.5C19.5 41 18.5 44 17 47H21C22 45 22.8 43 23 41C21.8 40.6 20.5 39.5 19 37.5ZM27.5 35.8C27.6 40 27 43.5 26 47H33C32 43 30 39 27.5 35.8ZM74 36C74.4 40 74 43.8 73 47H77C78 45 78.4 43 78.2 41.2C77.4 39.8 76 38 74 36ZM81.8 37.6C82.2 41 82.2 44 81.6 47H87C86.4 43.5 84.5 40 81.8 37.6Z';

export function giftBody(id, k) {
  const p = PAPERS[k];
  const [sheen, light, mid, dark, deep] = p.ribbon;
  const u = (name) => `url(#${id}-b${name})`;
  return giftSvg(`<defs>
    <pattern id="${id}-bpaper" width="${p.tile}" height="${p.tile}" patternUnits="userSpaceOnUse" patternTransform="translate(${p.body}) scale(${p.scale})">${p.art.join('')}</pattern>
    ${gradient('linear', `${id}-bside`, 'x2="1" y2=".6"', [[0, alpha(p.lit, 0.28)], [0.4, alpha(p.lit, 0)], [0.5, alpha(p.shade, 0)], [1, alpha(p.shade, 0.38)]])}
    ${gradient('linear', `${id}-bdrop`, DOWN, [[0, alpha(p.shade, 0.55)], [0.1, alpha(p.shade, 0.4)], [0.18, alpha(p.shade, 0)], [0.75, alpha(p.shade, 0)], [1, alpha(p.shade, 0.3)]])}
    ${gradient('linear', `${id}-bband`, '', [[0, mid], [0.36, light], [0.7, mid], [1, dark]])}
    ${gradient('linear', `${id}-bbanddrop`, DOWN, [[0, alpha(deep, 0.6)], [0.1, alpha(deep, 0.45)], [0.18, alpha(deep, 0)], [0.75, alpha(deep, 0)], [1, alpha(deep, 0.35)]])}
    ${gradient('linear', `${id}-binside`, DOWN, [[0, '#e0c39a'], [1, '#4a2b27']])}
    ${gradient('radial', `${id}-bfloor`, '', [[0.5, '#0b020899'], [1, '#0b020800']])}
  </defs>
  ${path('M1 96.6a51 3.4 0 0 0 102 0a51 3.4 0 0 0-102 0Z', u('floor'))}
  ${path('M12 39.5H88L92 46.5H8Z', u('inside'))}${path(TISSUE, '#fffaf0')}${path(CREASES, '#e3cba9')}
  ${path('M31 47L29.8 35L70.6 33.6L71.4 47Z', '#fffcf4', ` stroke="${p.edge}" stroke-width=".7"`)}
  ${path(FRONT, p.base)}${path(FRONT, u('paper'))}${path(FRONT, u('side'))}
  ${path('M56.2 46h1.2V97h-1.2Z', alpha(p.shade, 0.3))}${path(FRONT, u('drop'))}
  ${path('M44 97V46H56V97', u('band'), ` stroke="${sheen}" stroke-width=".6"`)}${path('M43.7 46H56.3V97H43.7Z', u('banddrop'))}
  ${path('M8.3 47V95.5', 'none', ` stroke="${alpha(p.lit, 0.6)}" stroke-width=".6"`)}`);
}

/* ------------------------------------------------------------------ the lid and its bow, in the same 100 x 100 space */
const LID = 'M11 28.5H89L96 38V47.6Q96 49 94.6 49H5.4Q4 49 4 47.6V38Z';
const LID_TOP = 'M11 28.5H89L96 38H4Z';
const LID_RIM = 'M4 38H96L85 49H15Z';
const LID_TUCKS = 'M4 38L15 49H5.4Q4 49 4 47.6ZM96 38L85 49H94.6Q96 49 96 47.6Z';
const LID_SHADE = 'M4.4 48.3H95.6L94.6 49H5.4ZM42.3 43.8C40.6 48.6 40.4 55.4 35.5 62.7L32.9 57.3 27.4 57.7 30 52 40 44ZM66.4 39.6C71.6 45.4 72 49.4 76 53.6L70.4 54.2 68.3 59.6 64 52Z';
const BOW_TAILS = 'M46.5 31C43 34.6 37.2 35.8 33.8 40.2S30.4 50 26.2 56.4L31.9 56 34.4 61.4C39 54.6 39.4 49 42 44.4S48.6 38.6 51 34ZM53.5 31C57.4 34.4 63.2 35.6 66.6 39.8S70.6 48 75 52.4L69.3 52.9 67.2 58.4C62.2 52.6 61.4 47.8 58.6 43.8S51.6 38.4 49 34Z';
const BOW_LOOPS = 'M47.5 25C41.4 11.9 22.3 -6.2 16.4 9.3S27.5 35.6 47.5 32ZM52.8 25.1C67.3 2 85.5 -1.5 86.3 15.5S65.6 35.8 52.3 32.2Z';
const BOW_INSIDE = 'M46.6 28.9C35.6 19.3 24.6 8.4 20.4 16.8S30 33.8 46.6 30.5ZM53.5 29.1C64.1 21.3 76.9 9.6 81 18.5S70 35.4 53.4 30.8Z';
const BOW_KNOT = 'M45 22.4C47.6 20.8 52.6 20.7 55.2 22.3C56.7 25.6 56.9 30.6 55.9 34.3C53 36.2 47 36.3 44.1 34.5C43.1 30.7 43.4 25.7 45 22.4Z';
/** Gathers: two in each loop, two in the knot, and the shadow under it that runs into both tails. */
const BOW_FOLDS = 'M44.6 21.9C41.6 17.6 38 13.4 32 10.4C37.6 14.4 41 18.8 44 24.2ZM43.9 25.2C41.4 22 38.6 18.9 34.6 16.3C38 19.4 41 22.9 43.7 26.6Z'
  + 'M56 22.2C59.4 18 63.3 14 69.6 11.4C63.7 15 59.9 19.3 56.4 24.5ZM56.5 25.6C59.2 22.5 62.3 19.5 66.6 17.2C62.9 20.1 59.6 23.4 56.6 27Z'
  + 'M48.6 21.3C46.9 25.6 46.3 30.6 47 35.6 46 30.6 46.3 25.4 47.8 21.4ZM52.8 21.4C53.6 25 53.5 29.4 52.2 34 52.8 29.2 52.8 25 52 21.3Z'
  + 'M36.6 45C38.4 40.2 41.2 37.4 44.2 34.2C47 35.9 53 35.9 55.8 34C58.8 37.2 61.6 39.6 63.6 44C60.4 40.6 57.4 38.6 54.4 38.2C51.6 37.8 48.4 37.9 45.8 38.4C42.8 39.2 39.8 41.4 36.6 45Z';

export function giftLid(id, k) {
  const p = PAPERS[k];
  const [sheen, light, mid, dark, deep] = p.ribbon;
  const [x, y] = p.lid;
  const u = (name) => `url(#${id}-t${name})`;
  // the top is the same paper seen at an angle, and the tucked corners show it mirrored
  return giftSvg(`<defs>
    <pattern id="${id}-tpaper" width="${p.tile}" height="${p.tile}" patternUnits="userSpaceOnUse" patternTransform="translate(${x} ${y}) scale(${p.scale})">${p.art[0]}</pattern>
    <pattern id="${id}-ttop" href="#${id}-tpaper" patternTransform="translate(${x} ${19 + y / 2}) scale(${p.scale} ${p.scale / 2})"/>
    <pattern id="${id}-ttuck" href="#${id}-tpaper" patternTransform="translate(${x} ${y}) scale(${-p.scale} ${p.scale})"/>
    ${gradient('radial', `${id}-tloops`, 'gradientUnits="userSpaceOnUse" cx="47" cy="30" r="44"', [[0.14, dark], [0.3, mid], [0.5, light], [0.62, sheen], [0.8, mid], [1, dark]])}
    ${gradient('radial', `${id}-tfolds`, 'r=".66"', [[0.1, alpha(deep, 0.62)], [1, alpha(deep, 0)]])}
    ${gradient('linear', `${id}-tsatin`, DOWN, [[0, mid], [0.28, sheen], [0.6, mid], [1, dark]])}
    ${gradient('linear', `${id}-tinside`, DOWN, [[0.2, deep], [1, dark]])}
    ${gradient('linear', `${id}-tside`, '', [[0, alpha(p.lit, 0.3)], [0.5, alpha(p.shade, 0)], [1, alpha(p.shade, 0.5)]])}
    ${gradient('radial', `${id}-tunder`, '', [[0.2, alpha(p.shade, 0.6)], [1, alpha(p.shade, 0)]])}
  </defs>
  ${path(LID, p.base)}${path(LID_RIM, u('paper'))}${path(LID_TOP, u('top'))}${path(LID_TUCKS, u('tuck'))}
  ${path(LID, u('side'))}${path(LID_TOP, alpha(p.lit, 0.25))}${path('M8 27H92V39H8Z', u('under'))}
  ${path('M43.5 49V38L44.6 28.5H55.4L56.5 38V49', u('satin'), ` stroke="${sheen}" stroke-width=".5"`)}
  ${path('M4 38.2H96M4 38L15 49M96 38L85 49', 'none', ` stroke="${alpha(p.lit, 0.7)}" stroke-width=".5"`)}
  ${path(LID_SHADE, alpha(p.shade, 0.35))}${path(BOW_TAILS, u('satin'))}${path(BOW_LOOPS, u('loops'))}
  ${path(BOW_INSIDE, u('inside'), ` stroke="${sheen}" stroke-width=".6"`)}${path(BOW_KNOT, u('satin'))}${path(BOW_FOLDS, u('folds'))}`);
}
