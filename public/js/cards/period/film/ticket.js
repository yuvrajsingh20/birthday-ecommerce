/**
 * A prize ticket: the printed paper as SVG, and the silver layer that is scratched off it (a canvas).
 *
 *   TICKET                            { w, stub, pad }: its width, the torn-off end on the left and the frame, stage px
 *   ticketArt(i, high)                the paper of ticket i in its colour and pattern, an SVG as a string
 *   createSilver({ w, h })            returns { el, rub(x, y), lift(), bare() }
 *     rub    a finger is here: takes the silver away along the way from the last point
 *     lift   the finger is off, the next point begins a new line
 *     bare   how much is gone, 0 to 1
 */
import { h } from '../../../core/dom.js';
import { INK } from './props.js';

export const TICKET = Object.freeze({ w: 342, stub: 66, pad: 9 });

/** Stripes, dots and the jumper's knit: [colour, pattern size, pattern]. */
const PRINTS = [
  ['#e4566f', '16 16', '<path d="M-4 4L4-4M-4 20L20-4M12 20L20 12" stroke="#d3264a" stroke-width="6"/>'],
  ['#4a8fd6', '18 18', '<circle cx="4.5" cy="4.5" r="3" fill="#bde0fb"/><circle cx="13.5" cy="13.5" r="3" fill="#bde0fb"/>'],
  ['#63bd9c', '16 14', '<path d="M-1 3L8 10L17 3" fill="none" stroke="#3d9a78" stroke-width="4"/>'],
];

/** The corners are bitten out, and so are the two ends of the line it is torn along. */
function outline(high) {
  const { w, stub } = TICKET;
  const [c, n] = [9, 7];
  return `M${c} 0H${stub - n}A${n} ${n} 0 0 0 ${stub + n} 0H${w - c}A${c} ${c} 0 0 0 ${w} ${c}V${high - c}A${c} ${c} 0 0 0 ${w - c} ${high}H${stub + n}A${n} ${n} 0 0 0 ${stub - n} ${high}H${c}A${c} ${c} 0 0 0 0 ${high - c}V${c}A${c} ${c} 0 0 0 ${c} 0Z`;
}

export function ticketArt(i, high) {
  const [colour, size, print] = PRINTS[i % PRINTS.length];
  const [pw, ph] = size.split(' ');
  const edge = outline(high);
  const shadow = [1, 2, 3, 4].map((n) => `<path d="${edge}" transform="translate(${n * 0.75} ${n * 1.125})" fill="${INK}" stroke="${INK}" stroke-width="3"/>`).join(''); // in steps, or the bites get teeth
  return `<svg class="pc-ticket__art" viewBox="0 0 ${TICKET.w} ${high}" width="${TICKET.w}" height="${high}" stroke-linejoin="round" aria-hidden="true">`
    + `<pattern id="pc-print${i}" width="${pw}" height="${ph}" patternUnits="userSpaceOnUse">${print}</pattern>`
    + `${shadow}<path d="${edge}" fill="${colour}"/><path d="${edge}" fill="url(#pc-print${i})" stroke="${INK}" stroke-width="3"/>`
    + `<path d="M${TICKET.stub} 12V${high - 10}" stroke="${INK}" stroke-width="2.5" stroke-dasharray="5 6" stroke-linecap="round"/></svg>`;
}

/* ------------------------------------------------------------------ the silver */
const FINGER = 17; // half the width of a scratch
const COLS = 14;
const ROWS = 6;
const DENSITY = 3; // canvas pixels for one of the stage
const FONT = '400 23px "Titan One"';

/** A flat metal with a lighter band across it, and what to do written on it. */
function paint(c, w, high) {
  c.fillStyle = '#b9bec9';
  c.fillRect(0, 0, w, high);
  c.fillStyle = '#cdd2db';
  for (let x = -high; x < w; x += 54) {
    c.beginPath();
    c.moveTo(x, high);
    c.lineTo(x + high, 0);
    c.lineTo(x + high + 26, 0);
    c.lineTo(x + 26, high);
    c.fill();
  }
  c.fillStyle = '#434859';
  c.font = FONT;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('Scratch here', w / 2, high / 2 + 1);
}

/** A fingernail leaves no clean edge: a patch with little teeth, cut out of the silver again and again. */
function bite(c, x, y) {
  c.beginPath();
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * 2 * Math.PI;
    const r = FINGER * (i % 2 ? 0.86 + Math.random() * 0.1 : 1 + Math.random() * 0.12);
    c.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
  }
  c.fill();
}

export function createSilver({ w, h: high }) {
  const el = h('canvas', { class: 'pc-silver', attrs: { width: w * DENSITY, height: high * DENSITY, 'aria-hidden': 'true' } });
  const c = el.getContext('2d');
  const gone = new Set();
  let last = null;
  c.scale(DENSITY, DENSITY);
  const fresh = () => {
    c.globalCompositeOperation = 'source-over';
    paint(c, w, high);
    c.globalCompositeOperation = 'destination-out';
  };
  fresh();
  if (document.fonts) document.fonts.load(FONT).then(() => { if (!gone.size) fresh(); }).catch(() => {}); // the words in the real letters

  function mark(x, y) {
    for (let col = 0; col < COLS; col += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        if (Math.hypot(((col + 0.5) / COLS) * w - x, ((row + 0.5) / ROWS) * high - y) < FINGER) gone.add(col * ROWS + row);
      }
    }
  }
  return {
    el,
    rub(x, y) {
      const from = last || { x, y };
      const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 5));
      for (let i = 1; i <= steps; i += 1) {
        const at = { x: from.x + ((x - from.x) * i) / steps, y: from.y + ((y - from.y) * i) / steps };
        bite(c, at.x, at.y);
        mark(at.x, at.y);
      }
      last = { x, y };
    },
    lift() { last = null; },
    bare: () => gone.size / (COLS * ROWS),
  };
}
