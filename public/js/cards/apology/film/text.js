/**
 * The film's text helpers.
 *
 *   fitWords(box, inner, { most, least })   makes the type smaller, step by step, until `inner` is no higher than the
 *                                     room in `box`. The sizes in film.css are multiplied by --k. Returns whether it
 *                                     fits now
 *   fitNow(fit)                       runs it now, and once more when the typefaces have arrived
 *   write(f, node, text, options)     f.type, with a way out: { done, all() }. all() shows the rest at once
 *   speedFor(text, seconds, least)    letters a second: `least`, or quicker, so that writing it takes no longer than
 *                                     that. A hand rests at the end of a sentence (f.type): that is part of it
 *   readingTime(text)                 how long the preview leaves a text alone, once it is there (ms)
 */
import { charLength, clamp } from '../../../core/dom.js';

export function fitWords(box, inner, { most = 1, least = 0.5 } = {}) {
  const { paddingTop, paddingBottom } = getComputedStyle(box);
  const room = box.clientHeight - parseFloat(paddingTop) - parseFloat(paddingBottom);
  for (let k = most; k >= least; k -= 0.04) {
    inner.style.setProperty('--k', k.toFixed(2));
    if (inner.offsetHeight <= room) return true;
  }
  return false;
}

export function fitNow(fit) {
  fit();
  document.fonts.ready.then(fit);
}

export function write(f, node, text, options) {
  let finish = () => {};
  const done = new Promise((resolve) => { finish = resolve; });
  f.type(node, text, options).then(finish);
  return {
    done,
    all() {
      node.textContent = text; // f.type goes on writing, but on nothing that is still on the page
      finish();
    },
  };
}

export function speedFor(text, seconds, least = 32) {
  const rests = (text.match(/[.!?…।\n]/g) || []).length * 0.26 + (text.match(/[,;:]/g) || []).length * 0.13;
  return clamp((charLength(text) * 1.05) / Math.max(1, seconds - rests), least, 400);
}

export const readingTime = (text) => clamp(450 + charLength(text) * 9, 750, 1600);
