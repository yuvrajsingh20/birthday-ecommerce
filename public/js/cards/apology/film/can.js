/**
 * The watering can, and the water that comes out of it. It is drawn with its spout to the right.
 *
 *   createCan() returns { el, draw({ can, tilt, pour, drop }) }. el belongs where the pot stands. Each from 0 to 1:
 *     can    out of the picture on the left … over the pot
 *     tilt   upright … pouring
 *     pour   nothing … a stream down to the soil (at 0.5) … the last of it has fallen
 *     drop   at the spout … on the soil: one single drop
 */
import { h, fromHTML, clamp, lerp } from '../../../core/dom.js';

const CAN = `<svg class="ap-can" viewBox="-60 -100 150 110" aria-hidden="true">
  <path class="ap-can-loop" d="M13 -56C9 -90 -33 -95 -44 -64C-50 -44 -45 -26 -31 -19"/>
  <path class="ap-can-loop is-lit" d="M8 -72C-2 -88 -30 -88 -41 -65"/>
  <path class="ap-can-dark" d="M26 -27C43 -28 55 -46 69 -73L80 -67C69 -40 54 -11 28 -6Z"/>
  <path class="ap-can-lit" d="M26 -27C43 -28 55 -46 69 -73L73.500 -70.500C60 -43 46 -23 27 -20Z"/>
  <path class="ap-can-deep" d="M26 -47.500L55 -47.500L52 -43.500L26 -43.500Z"/>
  <path class="ap-can-body" d="M-27 -54L-32.500 -2A33 6.500 0 0 0 32.500 -2L27 -54Z"/>
  <path class="ap-can-lit" d="M-27 -54L-32.500 -2A33 6.500 0 0 0 -17 3.500L-14.500 -50Z"/>
  <path class="ap-can-dark" d="M27 -54L32.500 -2A33 6.500 0 0 1 13 3.900L11 -50Z"/>
  <path class="ap-can-rib" d="M-28.300 -42A28.500 6 0 0 0 28.300 -42M-31.600 -10.500A32 6.500 0 0 0 31.600 -10.500"/>
  <ellipse class="ap-can-rim" cx="0" cy="-54" rx="28" ry="6.500"/>
  <ellipse class="ap-can-in" cx="0" cy="-53.500" rx="24.500" ry="4.700"/>
  <g transform="translate(74.500 -70) rotate(28)"><ellipse class="ap-can-rim" rx="8" ry="3.400"/><ellipse class="ap-can-in" cy=".2" rx="5.600" ry="2"/></g>
</svg>`;

/** Where it hangs over the pot (from the pot's foot), where it comes from, and how far it leans. */
const HOME = { x: -62, y: -206 };
const AWAY = { x: -300, y: -246 };
const LEAN = 34;
/** From the spout's tip, leaning, to the soil. */
const FALL = 133;

export function createCan() {
  const body = h('div', { class: 'ap-can-body-at' }, fromHTML(CAN));
  const strip = h('i', { class: 'ap-stream' }, h('b'), h('b'), h('b'));
  const stream = h('div', { class: 'ap-stream-at' }, strip);
  const drip = h('i', { class: 'ap-drip' });
  const el = h('div', { class: 'ap-can-at' }, stream, drip, body);
  return {
    el,
    draw({ can, tilt, pour, drop }) {
      el.style.visibility = can > 0.001 ? '' : 'hidden';
      body.style.opacity = clamp(can * 4, 0, 1); // in a wide window there is no edge it could come from behind
      body.style.transform = `translate(${lerp(AWAY.x, HOME.x, can)}px, ${lerp(AWAY.y, HOME.y, can)}px) rotate(${tilt * LEAN}deg)`;
      stream.style.visibility = pour > 0 && pour < 1 ? '' : 'hidden';
      strip.style.transform = `translateY(${(pour * 2 - 1) * FALL}px)`;
      drip.style.visibility = drop > 0 && drop < 1 ? '' : 'hidden';
      drip.style.transform = `translateY(${drop * FALL}px)`;
    },
  };
}
