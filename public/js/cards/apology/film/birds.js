/**
 * The two birds on the sill. One of them waits on the right and looks the other way; the other one starts beside the
 * pot and hops over, as far as it is let.
 *
 *   createBirds() returns
 *     el             belongs where the pot stands
 *     draw({ birds })   0: not here yet … 1: both have landed
 *     near(v)        how close they are to be, 0..1. They hop there, a hop at a time (step)
 *     put(v)         the same, at once
 *     step(dt)       ms since the last picture
 *     happy(on)      side by side, eyes shut
 */
import { h, fromHTML, clamp, lerp } from '../../../core/dom.js';

const BODY = 'M17.500 -33C15 -43.500 4 -47.500 -5 -43.500C-12 -40.200 -14.500 -33.500 -19 -27.500C-22 -23.500 -26 -20.500 -30 -18C-35 -15.500 -41 -13.500 -46.500 -12.500Q-49 -10.500 -46 -8.500C-40 -7.800 -33 -8 -27 -8.500C-21 -3 -10 -1.500 0 -2C12 -2.500 20 -10 20.500 -20C20.800 -26 19.500 -29 17.500 -33Z';
const BELLY = 'M18.800 -28.500C20.800 -24 21.200 -15.500 17 -9.500C12.500 -3.500 2 -1.800 -8 -2.600C-14 -3.200 -19 -5.500 -22 -8.500C-12 -7.500 -3 -9.500 1.500 -15.500C5.500 -21 8 -28.500 18.800 -28.500Z';
const WING = 'M2.500 -26C-5 -31.500 -16.500 -28 -23.500 -18.500C-27.500 -13.500 -33 -11 -38 -9.800C-29 -6 -13 -5.500 -4 -11.500C2 -15.500 5.500 -21 2.500 -26Z';

/** (0, 0) is between its feet; it looks to the right. */
const DRAWING = `<svg viewBox="-55 -52 90 56" aria-hidden="true">
  <path class="ap-bird-legs" d="M-4 -4V-.600M6 -4V-.600M-7.500 0H-.500M2.500 0H9.500"/>
  <path class="ap-bird-body" d="${BODY}"/>
  <path class="ap-bird-cap" d="M17.500 -33C15 -43.500 4 -47.500 -5 -43.500C-9.500 -41.500 -12 -38 -14.200 -34.500C-6 -32.500 8 -32.500 17.500 -33Z"/>
  <path class="ap-bird-belly" d="${BELLY}"/>
  <path class="ap-bird-belly" d="M17.600 -32C13 -33.500 6 -31 5 -27C8 -23.500 14 -23.500 19.200 -26C19 -28.500 18.500 -30 17.600 -32Z"/>
  <path class="ap-bird-wing" d="${WING}"/>
  <path class="ap-bird-tip" d="M-15 -13C-22 -12 -30 -10.500 -38 -9.800C-29 -6 -13 -5.500 -4 -11.500C-7 -11.800 -11 -13 -15 -13Z"/>
  <path class="ap-bird-bars" d="M-3 -25C-6 -21 -7 -18 -7 -14.500M-9.500 -26C-13 -22 -14.500 -19 -15 -15.500"/>
  <path class="ap-bird-beak" d="M17 -35.500L26 -31.300L17.600 -29Z"/>
  <path class="ap-bird-beak is-low" d="M17.300 -32L26 -31.300L17.600 -29Z"/>
  <g class="ap-bird-eye"><circle cx="9.500" cy="-34.500" r="2.700"/><circle class="is-spark" cx="10.500" cy="-35.600" r=".95"/></g>
  <path class="ap-bird-shut" d="M6 -33.600Q9.500 -37.800 13 -33.600"/>
</svg>`;

function createBird(kind) {
  const body = h('span', { class: 'ap-bird-body-at' }, fromHTML(DRAWING));
  const shadow = h('span', { class: 'ap-bird-shadow' });
  const el = h('i', { class: ['ap-bird', `is-${kind}`] }, shadow, body);
  return {
    el,
    /** side: 1 looks to the right, -1 to the left. up: px above the sill. squash: flat (over 0) or stretched. */
    pose({ x, up = 0, side = 1, squash = 0, lean = 0 }) {
      el.style.transform = `translateX(${x.toFixed(1)}px)`;
      body.style.transform = `translateY(${(-up).toFixed(1)}px) rotate(${lean.toFixed(1)}deg) scale(${(side * (1 + squash)).toFixed(3)}, ${(1 - squash).toFixed(3)})`;
      shadow.style.transform = `scale(${clamp(1 - up / 90, 0.3, 1).toFixed(2)})`;
    },
  };
}

/** Where they sit (from the pot), how many hops it is, and how long one takes. */
const FAR = 130;
const CLOSE = 273;
const WAITS = 331;
const HOPS = 7;
const HOP_MS = 210;

export function createBirds() {
  const [one, two] = [createBird('dusk'), createBird('clay')];
  const el = h('div', { class: 'ap-birds' }, one.el, two.el);
  let at = 0; // in hops
  let goal = 0;
  let here = 0;
  let turned = 1; // the one that waits: 1 looks away, -1 looks at the other
  let glad = false;

  function paint() {
    const p = at % 1;
    const inAir = Math.sin(Math.PI * p);
    const landing = clamp(1 - Math.min(p, 1 - p) * 7, 0, 1) * (at === goal ? 0 : 1);
    const drop = (late) => { const q = clamp(here * 1.35 - late, 0, 1); return (1 - q * q * (3 - 2 * q)) * 120; };
    el.style.opacity = clamp(here * 3, 0, 1);
    one.pose({ x: lerp(FAR, CLOSE, at / HOPS), up: inAir * 15 + drop(0), squash: landing * 0.1 - inAir * 0.05, lean: glad ? 6 : 0 });
    two.pose({ x: WAITS, up: drop(0.3) + (1 - Math.abs(turned)) * 9, side: turned, lean: glad ? -6 : 0 }); // it jumps round
  }

  const near = (v) => { goal = Math.round(clamp(v, 0, 1) * HOPS); };

  return {
    el,
    draw({ birds }) { here = birds; paint(); },
    near,
    put(v) { near(v); at = goal; turned = v > 0.45 ? -1 : 1; paint(); },
    step(dt) {
      const looks = goal > HOPS * 0.45 ? -1 : 1;
      const turning = turned !== looks;
      if (turning) turned = clamp(turned + looks * (dt / 75), -1, 1);
      if (at !== goal) {
        const pace = (dt / HOP_MS) * Math.max(1, Math.abs(goal - at) / 2.2); // it hurries when it is far behind
        at = at < goal ? Math.min(goal, at + pace) : Math.max(goal, at - pace);
      } else if (!turning) return;
      paint();
    },
    happy(on) { glad = on; el.classList.toggle('is-happy', on); paint(); },
  };
}
