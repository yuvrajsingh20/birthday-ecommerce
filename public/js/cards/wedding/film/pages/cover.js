/**
 * The closed invitation, the first thing a guest sees: an envelope of silk on dark cloth, tied and sealed with the
 * couple's letters. A tap breaks the seal, the flap opens, and the card inside comes up and grows until it fills the
 * window. That card is the film itself (screen.js): it goes on from there.
 *
 *   createCover({ gift, colour, still, onTap })
 *     returns {
 *       back, front              two layers, behind the card and in front of it. The button is in the front one
 *       ready                    a promise: its words are written
 *       fit({ high, k })         another window: its height in units, px per unit
 *       open(sheet, sound)       a promise: the card is out. sound(name, how) is called when something is to be heard
 *       remove(ms)               at once, or fading
 *     }
 */
import { h, clamp, fromHTML } from '../../../../core/dom.js';
import { loadFaces } from '../text.js';
import { print, draw } from './arrive.js';
import { row, need, setColumn } from './column.js';
import { ENVELOPE, envelope } from './envelope.js';
import { namesRows } from './parts.js';
import { TYPE, loadType, text } from './type.js';

const INVITE = 'invite you to their wedding';
const HINT = 'Tap to open';
/** Nobody waits longer than this (ms) for the letters: then the browser's own have to do. */
const LETTERS_WAIT = 1200;
const WIDE = 326;
const { w: W, h: H, flap: FLAP, seal: SEAL, tassel: TASSEL } = ENVELOPE;
const BOX = SEAL.r + 7; // half the seal's drawing
const IN = 'cubic-bezier(0.55, 0, 0.9, 0.5)';
const OUT = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
let copies = 0;

export function createCover({ gift, colour, still, onTap }) {
  const art = envelope(colour, `wd${(copies += 1)}`);
  const at = (name, x, y, ...inside) => h('div', { class: `wd-cover__part is-${name}`, style: { left: `${x}px`, top: `${y}px` } }, ...inside);
  const part = (name, x, y, markup = art[name]) => at(name, x, y, fromHTML(markup));

  const liner = part('liner', 0, -FLAP);
  const flap = part('flap', 0, 0);
  const cords = [part('cordLeft', 0, SEAL.y - 5), part('cordRight', W / 2, SEAL.y - 5)];
  const tassels = [[-14, 8], [6, 20]].map(([x, y]) => part('tassel', SEAL.x + x - TASSEL.w / 2, SEAL.y + y));
  const halves = [part('sealLeft', SEAL.x - BOX, SEAL.y - BOX), part('sealRight', SEAL.x - BOX, SEAL.y - BOX)];
  const seal = at('seal', 0, 0, halves);
  const behind = h('div', { class: 'wd-cover__envelope' }, part('back', 0, 0), liner);
  const before = h('div', { class: 'wd-cover__envelope' }, part('pocket', 0, 0), flap, tassels, cords, seal);
  const places = [behind, before].map((one) => h('div', { class: 'wd-cover__place' }, h('div', { class: 'wd-cover__envelope' }, one)));
  const words = h('canvas', { class: 'wd-cover__words', attrs: { 'aria-hidden': 'true' } });
  const hint = h('p', { class: 'wd-cover__hint', attrs: { 'aria-hidden': 'true' } }, h('span', { text: HINT }));
  const button = h('button', { class: 'wd-cover__tap', type: 'button', attrs: { 'aria-label': `Open the invitation from ${gift.names.join(' & ')}` }, on: { click: onTap } });
  const back = h('div', { class: 'wd-units wd-cover is-back', attrs: { 'aria-hidden': 'true' } }, places[0]);
  const front = h('div', { class: ['wd-units wd-cover is-front', still && 'is-still'] }, words, places[1], hint, button);

  /* ---------------------------------------------------------------- the letters in the wax, the words above */
  const letters = gift.letters.join('&');
  const long = Math.max(1, [...letters].length / 3.4) * (/[\u0900-\u097F]/.test(letters) ? 1.1 : 1);
  for (const node of seal.querySelectorAll('text')) {
    node.textContent = letters;
    node.setAttribute('font-size', String(20 / long));
    node.setAttribute('dy', String(7 / long));
  }

  const ink = { title: colour.paper, accent: colour.goldPale };
  const env = { ink, box: { w: WIDE } };
  let pieces = null;
  let place = { high: 0, k: 1, y: 0, size: 1 };

  const typed = Promise.race([Promise.all([loadType(gift.names), loadFaces([...gift.names, ...gift.letters])]), new Promise((done) => { setTimeout(done, LETTERS_WAIT); })]);
  const ready = typed.then(() => {
    const rows = [...namesRows(gift.names, env, 0, 1.06), row(text(INVITE, { face: TYPE.italic, size: 23, colour: colour.goldPale }), 16)];
    const box = { x: 0, y: 0, w: WIDE, h: need(rows) };
    pieces = { high: box.h, list: setColumn(box, () => rows, { largest: 1 }) };
    if (place.high) fit(place);
  }).catch(() => { pieces = null; }).then(() => front.classList.add('has-words')); // no canvas: index.js shows the details as text

  /** From the top: the names, the envelope as large as there is room, the hint. */
  function fit({ high, k }) {
    const above = pieces ? pieces.high : 90;
    const [gap, below] = [clamp(high * 0.036, 24, 34), 58];
    const size = clamp((high - 62 - above - gap - below - 34) / H, 0.8, 1.16);
    const all = above + gap + H * size + below;
    const top = Math.max(60, (high - all) * 0.5);
    place = { high, k, size, y: top + above + gap };
    for (const one of places) one.style.transform = `translate(${195 - (W * size) / 2}px, ${place.y}px) scale(${size})`;
    Object.assign(button.style, { left: `${195 - (W * size) / 2}px`, top: `${place.y}px`, width: `${W * size}px`, height: `${H * size}px` });
    hint.style.top = `${place.y + H * size + 24}px`;
    if (!pieces) return;
    const density = Math.min(3, k * (window.devicePixelRatio || 1));
    const edge = 26; // for the loops of the script
    const whole = (units) => `${Math.round(units * density) / density}px`; // between two pixels the thin lines get soft
    Object.assign(words, { width: Math.ceil((WIDE + 2 * edge) * density), height: Math.ceil((above + 2 * edge) * density) });
    Object.assign(words.style, { left: whole(195 - WIDE / 2 - edge), top: whole(top - edge), width: `${words.width / density}px`, height: `${words.height / density}px` });
    const ctx = words.getContext('2d');
    ctx.setTransform(density, 0, 0, density, edge * density, edge * density);
    draw(ctx, print(pieces.list, density), { t: Infinity });
  }

  /* ---------------------------------------------------------------- opening */
  const moves = [];
  const move = (node, frames, delay, duration, easing = OUT) => {
    const one = node.animate(frames, { delay, duration, easing, fill: 'both' });
    moves.push(one);
    return one.finished.catch(() => {}); // it was taken away in the middle
  };

  async function open(sheet, sound = () => {}) {
    front.classList.add('is-open');
    if (still) {
      await Promise.all([back, front].map((layer) => move(layer, [{ opacity: 1 }, { opacity: 0 }], 0, 220, 'ease')));
      return;
    }
    const { k, size, y, high } = place;
    // The card inside: as high as the envelope, in its middle. It is moved in px, everything else in units.
    const small = Math.min((H * size - 20) / high, (W * size - 18) / 390);
    const card = (dy, scale) => ({ transform: `translate(0px, ${dy * k}px) scale(${scale})` });
    const inside = y + (H * size) / 2 - high / 2;

    move(words, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-12px)' }], 120, 300, IN);
    move(hint, [{ opacity: 1 }, { opacity: 0 }], 0, 160, 'linear');
    // The seal is pressed, breaks, and both halves jump apart a little and fall.
    for (const one of [behind, before]) move(one, [{ transform: 'none' }, { transform: 'scale(0.972)', offset: 0.42 }, { transform: 'none' }], 0, 300, 'ease-in-out');
    move(seal, [{ transform: 'none' }, { transform: 'scale(0.92)' }], 0, 130, 'ease-out').then(() => sound('pop', { pitch: 0.62 }));
    move(halves[0], [{ transform: 'none', opacity: 1, easing: OUT }, { transform: 'translate(-9px, -6px) rotate(-9deg)', opacity: 1, offset: 0.26, easing: IN }, { transform: 'translate(-40px, 270px) rotate(-64deg)', opacity: 0 }], 130, 640, 'linear');
    move(halves[1], [{ transform: 'none', opacity: 1, easing: OUT }, { transform: 'translate(10px, -4px) rotate(11deg)', opacity: 1, offset: 0.26, easing: IN }, { transform: 'translate(46px, 280px) rotate(78deg)', opacity: 0 }], 130, 680, 'linear');
    for (const [i, one] of tassels.entries()) move(one, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: `translate(${i ? 22 : -16}px, 250px) rotate(${i ? -26 : 20}deg)`, opacity: 0 }], 200 + i * 50, 520, IN);
    move(cords[1], [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 170, 260, IN);
    move(cords[0], [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], 170, 240, IN).then(() => sound('paper'));
    // The flap: until it stands upright we see its outside, from there on the lining.
    move(flap, [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], 380, 220, IN).then(() => sound('swoosh'));
    move(liner, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.05)', offset: 0.72 }, { transform: 'scaleY(1)' }], 600, 340, 'ease-out');
    // The card comes up, then the envelope falls away and the card grows.
    for (const { firstChild } of places) move(firstChild, [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.5 }, { transform: 'translateY(420px) rotate(-3deg)', opacity: 0 }], 1240, 520, IN);
    await move(sheet, [{ ...card(inside, small), easing: OUT }, { ...card(inside - 232 * size, small * 1.04), offset: 0.4, easing: 'cubic-bezier(0.6, 0, 0.25, 1)' }, card(0, 1)], 760, 1240, 'linear');
  }

  return {
    back,
    front,
    ready,
    fit,
    open,
    remove(ms = 0) {
      for (const one of moves) one.cancel();
      for (const layer of [back, front]) {
        layer.inert = true;
        if (!ms) { layer.remove(); continue; }
        layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease' }).finished.catch(() => {}).then(() => layer.remove());
      }
    },
  };
}
