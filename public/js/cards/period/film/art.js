/**
 * The film's small drawings, all of them our own SVG as strings, in the bottle's print: one ink for the outlines, flat
 * colours, light from the top left.
 *
 *   ICONS       32 x 32: heart, drop, tear, chocolate, mitten, die, planet, words, biscuit, crown, puff, zed, shard.
 *               They stand on the chat's buttons and fly up from what was tapped (f.burst)
 *   DROP        one drop of the progress line
 *   ENVELOPE    { back, pocket, flap }, one view box (300 x 196) for all, so that a card fits between them
 *   GRIP        a mitten that holds on to the envelope from behind
 *   SEAL        the wax seal; film.css moves its cracks (.pc-crack)
 *   THERMOMETER  what shows how warm the bottle is; its level is scaled from the bulb up (.pc-glass__level)
 *   BACK, TAPE, FROST   the arrow of the back button, a strip of tape, the ice on the frozen note
 */
import { INK, HEART, PAW } from './props.js';

const svg = (box, body, extra = '') => `<svg viewBox="${box}" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"${extra}>${body}</svg>`;
/** An outline of 2.6 around a filled path, then its colour. */
const shape = (d, colour, w = 2.6) => `<path d="${d}" fill="${colour}" stroke="${INK}" stroke-width="${w * 2}" paint-order="stroke"/>`;
const stroke = (d, colour, w) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${w}"/>`;
const icon = (body) => svg('0 0 32 32', body);

const BIG_HEART = 'M16 27C6 19.5 4 15 4 10.8C4 7 6.8 4.6 10 4.6C12.8 4.6 15 6.2 16 8.6C17 6.2 19.2 4.6 22 4.6C25.2 4.6 28 7 28 10.8C28 15 26 19.5 16 27Z';
const FALLING = 'M16 4C20.5 11 25 15 25 20.4A9 9 0 0 1 7 20.4C7 15 11.5 11 16 4Z';

export const ICONS = Object.freeze({
  heart: icon(shape(BIG_HEART, '#dd2f50') + stroke('M8.4 12C8.2 10 9 8.8 10.6 8.5', '#ff9fb0', 2.4)),
  drop: icon(shape(FALLING, '#dd2f50') + stroke('M11 20.5C11 22.6 12.4 24.2 14.2 24.8', '#ff9fb0', 2.4)),
  tear: icon(shape(FALLING, '#7cc6f2') + stroke('M11 20.5C11 22.6 12.4 24.2 14.2 24.8', '#e3f4fe', 2.4)),
  chocolate: icon(`<g transform="rotate(14 16 16)">${shape('M8 4L24 4L24 17L8 17Z', '#8a4b2c')}<path d="M10 6L14.5 6L14.5 9.5L10 9.5ZM17.5 6L22 6L22 9.5L17.5 9.5ZM10 12L14.5 12L14.5 15L10 15ZM17.5 12L22 12L22 15L17.5 15Z" fill="#b06a42"/>`
    + `${shape('M7 16L10 14.5L13 16.5L16 14.5L19 16.5L22 14.5L25 16L25 28L7 28Z', '#dd2f50')}<path d="M7 21L25 21L25 24L7 24Z" fill="#fff4dc"/></g>`),
  mitten: icon(`<g transform="rotate(-16 16 16)">${shape('M8 22C5 13 6 3.5 15 3.5C23 3.5 24.5 13 22 22ZM22 15C24.5 9 29.5 10.5 28.5 15C27.8 18.5 24.5 20 22 20Z', '#dd2f50')}${shape('M7 21.5L23 21.5L23 27.5L7 27.5Z', '#fff4dc')}${stroke('M10.5 13C10.2 9.5 11.5 7.6 13.6 7', '#ff9fb0', 2.4)}</g>`),
  die: icon(`<g transform="rotate(-12 16 16)">${shape('M9 6L23 6Q26 6 26 9L26 23Q26 26 23 26L9 26Q6 26 6 23L6 9Q6 6 9 6Z', '#fffdf7')}<path d="M26 12L26 23Q26 26 23 26L10 26Q24 24 26 12Z" fill="#e6dcd2"/><circle cx="11" cy="11" r="2.3" fill="#dd2f50"/><circle cx="21" cy="11" r="2.3" fill="${INK}"/><circle cx="16" cy="16" r="2.3" fill="${INK}"/><circle cx="11" cy="21" r="2.3" fill="${INK}"/><circle cx="21" cy="21" r="2.3" fill="#dd2f50"/></g>`),
  planet: icon(`${stroke('M4 20.5C9 26 26 18 28 10.5', INK, 8)}${shape('M16 6A9.5 9.5 0 1 1 15.9 6Z', '#b79cf0')}<path d="M22 8.5A9.5 9.5 0 0 1 10 23Q22 23 22 8.5Z" fill="#9478d8"/>${stroke('M4 20.5C9 26 26 18 28 10.5', INK, 7)}${stroke('M4 20.5C9 26 26 18 28 10.5', '#ffd84f', 3)}`),
  words: icon(`${shape('M7 5L25 5Q29 5 29 9L29 18Q29 22 25 22L15 22L8.5 27.5L9 22L7 22Q3 22 3 18L3 9Q3 5 7 5Z', '#fffdf7')}<path d="${HEART}" transform="translate(16 14.5) scale(0.92)" fill="#dd2f50"/>`),
  biscuit: icon(`${shape('M16 5A11 11 0 1 1 15.9 5Z', '#f0b25e')}<path d="M23.5 8A11 11 0 0 1 9 24.5Q22 23 23.5 8Z" fill="#d98f3b"/><circle cx="12" cy="13" r="1.9" fill="${INK}"/><circle cx="19" cy="12" r="1.9" fill="${INK}"/><circle cx="16" cy="18.5" r="1.9" fill="${INK}"/><circle cx="10.5" cy="19.5" r="1.5" fill="${INK}"/>`),
  crown: icon(`${shape('M6 25L4.5 10L11 15.5L16 6L21 15.5L27.5 10L26 25Z', '#ffdc55')}<circle cx="16" cy="20" r="2.4" fill="#dd2f50"/>`),
  puff: icon(shape('M8 23C2 23 2 15.5 7 15C7 9 14.5 7 17 11.5C22 8.5 27.5 12 26 16.5C30 18 29 23 25 23Z', '#fffdf7')),
  zed: icon(`${stroke('M10 9L22 9L10 23L22 23', INK, 10)}${stroke('M10 9L22 9L10 23L22 23', '#fffdf7', 4.6)}`),
  shard: icon(`${shape('M9 7L23 10L25 19L14 25L7 17Z', '#dd2f50')}<path d="M23 10L25 19L14 25L16 17Z" fill="#a5163a"/>`),
});

export const DROP = svg('0 0 22 28', `<path class="pc-drop__skin" d="M11 3C15.5 10 19 13.5 19 18A8 8 0 0 1 3 18C3 13.5 6.5 10 11 3Z"/><path class="pc-drop__shine" d="M6.8 18.5C6.8 20.4 8 21.8 9.6 22.3"/>`, ' class="pc-drop"');

/* ------------------------------------------------------------------ the envelope and its seal */
const SHEET = 'M26 14L274 14Q286 14 286 26L286 170Q286 182 274 182L26 182Q14 182 14 170L14 26Q14 14 26 14Z';
const POCKET = 'M16 18L142 98Q150 103 158 98L284 18Q286 20 286 26L286 170Q286 182 274 182L26 182Q14 182 14 170L14 26Q14 20 16 18Z';
const FLAP = 'M24 14L276 14Q290 14 280 22L162 104Q150 112 138 104L20 22Q10 14 24 14Z';
/** Air mail: slanted stripes along the lower edge. */
const STRIPES = Array.from({ length: 14 }, (_, i) => `<path d="M${i * 23} 184L${i * 23 + 10} 167L${i * 23 + 21} 167L${i * 23 + 11} 184Z" fill="${i % 2 ? '#4a8fd6' : '#d9294b'}"/>`).join('');
export const ENVELOPE = Object.freeze({
  back: svg('0 0 300 196', `<path d="${SHEET}" transform="translate(4 6)" fill="${INK}" stroke="${INK}" stroke-width="22"/><path d="${SHEET}" fill="#fffdf7" stroke="#fffdf7" stroke-width="22"/>${shape(SHEET, '#d9607f', 5)}`),
  pocket: svg('0 0 300 196', `<clipPath id="pc-pocket"><path d="${POCKET}"/></clipPath>${shape(POCKET, '#ff9db5', 5)}<g clip-path="url(#pc-pocket)"><path d="M286 14L286 184L204 184Q270 164 268 24Z" fill="#f27f9d"/>`
    + `${stroke('M14 180L116 94M286 180L184 94', '#d9607f', 3.5)}<path d="M10 167L290 167L290 186L10 186Z" fill="#fff4dc"/>${STRIPES}<path d="M10 166L290 166" stroke="${INK}" stroke-width="3"/></g>`),
  flap: svg('0 0 300 196', `${shape(FLAP, '#ffb9c9', 5)}<path d="M280 22L162 104Q150 112 138 104L128 97Q154 96 262 14L276 14Q290 14 280 22Z" fill="#ff9db5"/>${stroke('M36 22L124 22', '#ffdbe4', 5)}`),
});
/** A mitten that holds on to an edge from behind. */
export const GRIP = svg('0 0 44 44', `<g transform="translate(22 9) rotate(180)">${shape(PAW, '#dd2f50', 4.5)}${stroke('M-4.5-8L-4.5-15M4.5-8L4.5-15', '#a5163a', 3)}</g>`);

/** Wax runs: a round edge with soft bulges. */
function waxEdge() {
  const at = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * 2 * Math.PI;
    const r = 43 + 1.9 * Math.sin(3 * a + 0.6) + 1.8 * Math.sin(5 * a + 2);
    return `${(55 + r * Math.cos(a)).toFixed(1)} ${(55 + r * Math.sin(a)).toFixed(1)}`;
  });
  return `M${at.join('L')}Z`;
}
const WAX = waxEdge();
export const SEAL = svg('0 0 110 110', `<path d="${WAX}" transform="translate(3 5)" fill="${INK}" stroke="${INK}" stroke-width="9"/>${shape(WAX, '#dd2f50', 4.5)}`
  + `<path d="M88 27A44 44 0 0 1 28 90Q84 88 88 27Z" fill="#b31c40"/><circle cx="55" cy="55" r="30" fill="#c5244a"/><path d="M34 76A30 30 0 1 1 76 34" fill="none" stroke="#8f1131" stroke-width="4"/><path d="M76 34A30 30 0 0 1 34 76" fill="none" stroke="#ff8298" stroke-width="3"/>`
  + `<path d="${HEART}" transform="translate(56.5 60.5) scale(2.25)" fill="#8f1131"/><path d="${HEART}" transform="translate(55 58) scale(2.25)" fill="#ffc3cf"/>${stroke('M21 48C22 35 29 27 40 22', '#ff9fb0', 5)}`
  + ['M84 24L70 38L76 47L62 56', 'M20 78L36 70L38 58L50 60', 'M62 98L57 82L66 74L58 62'].map((d) => `<path class="pc-crack" d="${d}" fill="none" stroke="${INK}" stroke-width="4"/>`).join(''));

/* ------------------------------------------------------------------ the thermometer */
const TUBE = 'M13 20A9 9 0 0 1 31 20L31 152A19 19 0 1 1 13 152Z';
export const THERMOMETER = svg('0 0 60 196', `<path d="${TUBE}" transform="translate(3 4)" fill="${INK}" stroke="${INK}" stroke-width="6"/>${shape(TUBE, '#fffdf7', 3)}<path d="M29 20L29 153A17 17 0 0 1 14 183A19 19 0 0 0 31 152L31 20Z" fill="#e6dcd2"/>`
  + `<circle cx="22" cy="168" r="12.5" fill="#dd2f50"/><path class="pc-glass__level" d="M17.5 24Q17.5 20 22 20Q26.5 20 26.5 24L26.5 160L17.5 160Z" fill="#dd2f50"/>${stroke('M14.8 165C15.2 162 16.8 160.4 19 159.6', '#ff9fb0', 2.6)}`
  + `${[36, 62, 88, 114].map((y) => stroke(`M41 ${y}L50 ${y}`, INK, 3)).join('')}${[49, 75, 101].map((y) => stroke(`M41 ${y}L46 ${y}`, INK, 2.4)).join('')}`, ' class="pc-glass"');

/* ------------------------------------------------------------------ the rest */
export const BACK = svg('0 0 20 20', stroke('M12.5 4L6.5 10L12.5 16', 'currentColor', 3.2));
export const TAPE = svg('0 0 84 28', '<path d="M4 4L80 4L77 9L80 14L77 19L80 24L4 24L7 19L4 14L7 9Z" fill="#ffd84f"/><path d="M4 4L80 4L78.5 7L5.5 7Z" fill="#ffe99a"/><path d="M18 24L30 4M34 24L46 4M50 24L62 4" stroke="#f3bd35" stroke-width="4"/>');
export const FROST = svg('0 0 60 60', stroke('M30 8L30 52M11 19L49 41M49 19L11 41M24 12L30 18L36 12M24 48L30 42L36 48M11 27L18 23L16 15M44 45L42 37L49 33M49 27L42 23L44 15M16 45L18 37L11 33', '#9cc3e6', 3.4));
