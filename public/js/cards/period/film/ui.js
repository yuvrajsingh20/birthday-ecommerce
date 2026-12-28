/**
 * Small things all scenes of the period card share.
 *
 *   wayOn(f, { later, label, go })   the button that leads on. With `later` it is a quiet second way until ready()
 *                                    makes it the main button with its `label`
 *   fit(node, sizes, high, words)    the largest of `sizes` (px) at which the node is not higher than `high` px (or
 *                                    high(size)) and nothing sticks out of it. With `words`, the elements it is made of:
 *                                    none of them breaks, and it does not matter that they are on their way. The last
 *                                    size always goes
 *   land(node, options)              it falls into its place and squashes a little
 *   pop(node), nod(node)             a short jump in size; a small dip in place
 *   stickers(text)                   a line as sticker letters: a node for each word, and the spaces between them
 *   initial(name)                    the first letter of a name, for a round badge
 */
import { h, fromHTML } from '../../../core/dom.js';
import { letters } from '../../kit/stage.js';

const ARROW = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M2 8.4C7 7.4 11 7.6 17 8M11.6 2.6C13.4 5 15.2 6.8 17.6 8C15 9.4 13 11.2 11.6 13.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const move = (node, frames, options) => { if (!reduced()) node.animate(frames, { easing: 'ease-out', ...options }); };

export function pop(node) {
  move(node, [{ transform: 'scale(0.86)' }, { transform: 'scale(1.07)', offset: 0.55 }, { transform: 'none' }], { duration: 320 });
}

export function nod(node) {
  move(node, [{ transform: 'none' }, { transform: 'scale(1.05, 0.93)', offset: 0.35 }, { transform: 'scale(0.98, 1.03)', offset: 0.7 }, { transform: 'none' }], { duration: 340 });
}

/** from: where it comes from, a CSS transform. turn: how it lies in the end, in degrees. */
export function land(node, { from = 'translateY(-34px) scale(1.5)', turn = 0, ms = 460, delay = 0 } = {}) {
  const lies = `rotate(${turn}deg)`;
  node.style.transform = lies;
  move(node, [
    { transform: `${from} rotate(${turn * 3 + 5}deg)`, opacity: 0, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
    { opacity: 1, offset: 0.3 },
    { transform: `${lies} scale(1.09, 0.88)`, offset: 0.55 },
    { transform: `${lies} scale(0.97, 1.04)`, offset: 0.78 },
    { transform: lies },
  ], { duration: ms, delay, fill: 'backwards' });
}

export function wayOn(f, { later = '', label, go = () => f.next() }) {
  const text = h('span', { text: later || label });
  const el = h('button', { class: ['pc-go', later && 'is-later'], type: 'button', on: { click: () => { f.sfx('tap'); go(); } } }, text, fromHTML(ARROW));
  return {
    el,
    ready() {
      if (!el.classList.contains('is-later')) return;
      el.classList.remove('is-later');
      text.textContent = label;
      pop(el);
    },
  };
}

export function fit(node, sizes, high, words = null) {
  const room = typeof high === 'function' ? high : () => high;
  const fits = (size) => (words
    ? node.offsetHeight <= room(size) && words.every((word) => word.offsetHeight < size * 1.9)
    : node.scrollHeight <= room(size) + 1 && node.scrollWidth <= node.clientWidth + 1);
  const measure = () => {
    if (!node.isConnected) return;
    for (const size of sizes) {
      node.style.fontSize = `${size}px`;
      if (fits(size)) return;
    }
  };
  measure();
  if (document.fonts) document.fonts.ready.then(measure); // again with the real letters
}

export const stickers = (text) => text.trim().split(/\s+/).filter(Boolean).flatMap((word, i) => [i ? ' ' : '', h('span', { class: 'pc-word', text: word, dataset: { text: word } })]);

export const initial = (name) => (letters(name)[0] || '').toLocaleUpperCase();
