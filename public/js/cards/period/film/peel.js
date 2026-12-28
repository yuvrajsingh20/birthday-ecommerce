/**
 * A sticker that is peeled off from its lower right corner: a fold runs over it, what is loose already lies mirrored on
 * the other side of the fold and shows the white back, and at the end the sticker flies off. The fold begins across the
 * corner and soon stands upright: so the sheet goes out to the side and never up over the words above. Transforms only.
 *
 *   createPeel({ w, h, face })   face: an element that fills it, its front
 *   returns { el, to(p) }        p = 0: flat, with the corner a little up; 1: it has come off
 *
 * The part that still sticks lies in a large box with one edge along the fold (.pc-peel__room). The front and the back
 * are turned back inside it, so that they stay where they are while the box moves over them and cuts them off.
 */
import { h } from '../../../core/dom.js';

const LEAN = 0.72; // of the fold at the corner, in radians
const CURL = 26; // px of the corner that are always loose

export function createPeel({ w, h: high, face }) {
  const size = Math.ceil(Math.hypot(w, high) * 2.2);

  const front = h('div', { class: 'pc-peel__front', style: { width: `${w}px`, height: `${high}px` } }, face);
  const back = h('div', { class: 'pc-peel__back', style: { width: `${w}px`, height: `${high}px` } });
  const crease = h('i', { class: 'pc-peel__crease' });
  const room = h('div', { class: 'pc-peel__room', style: { width: `${size}px`, height: `${size}px` } }, front, back);
  const el = h('div', { class: 'pc-peel', style: { width: `${w}px`, height: `${high}px` }, attrs: { 'aria-hidden': 'true' } }, room, crease);
  const matrix = (...m) => `matrix(${m.map((v) => v.toFixed(4)).join(', ')})`;

  /** Where the fold crosses the sticker: how far along t from the point p on it. */
  function chord(p, t) {
    let [from, to] = [-Infinity, Infinity];
    for (const [at, dir, max] of [[p.x, t.x, w], [p.y, t.y, high]]) {
      const [a, b] = [-at / dir, (max - at) / dir];
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    return [from, Math.max(from, to)];
  }

  function to(p) {
    const lean = 0.01 + LEAN * (1 - p) ** 2; // never quite 0: chord() divides by it
    const n = { x: -Math.cos(lean), y: -Math.sin(lean) }; // from the corner over the sticker
    const t = { x: -n.y, y: n.x }; // along the fold
    const way = w * Math.cos(lean) + high * Math.sin(lean);
    const gone = CURL + (way - CURL) * p;
    const on = { x: w + n.x * gone, y: high + n.y * gone }; // a point of the fold
    const o = { x: on.x - (t.x * size) / 2, y: on.y - (t.y * size) / 2 }; // the box's corner
    const [along, across] = [o.x * n.x + o.y * n.y, o.x * t.x + o.y * t.y];
    room.style.transform = matrix(n.x, n.y, t.x, t.y, o.x, o.y);
    front.style.transform = matrix(n.x, t.x, n.y, t.y, -along, -across);
    back.style.transform = matrix(-n.x, t.x, -n.y, t.y, along, -across);
    const [a, b] = chord(on, t);
    crease.style.transform = `${matrix(t.x, t.y, n.x, n.y, on.x + t.x * a, on.y + t.y * a)} scaleX(${Math.max(0, b - a) / 100})`;
  }
  to(0);
  return { el, to };
}
