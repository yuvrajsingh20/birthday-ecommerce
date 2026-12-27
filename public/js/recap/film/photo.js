/**
 * A photo of the gift. On a weak line some of them don't arrive, and a browser never asks again by
 * itself: this does, after 1, 2, 3 and 4 seconds, and then shows `instead` (a quiet drawn print).
 */
import { h } from '../../core/dom.js';

const TRIES = 4;

export function photoImg(url, { attrs = {}, instead = '' } = {}) {
  let tries = 0;
  const show = () => { img.style.visibility = ''; };
  const img = h('img', { src: url, attrs: { alt: '', draggable: 'false', ...attrs }, on: { error: again, load: show } });
  function again() {
    img.style.visibility = 'hidden'; // a browser may draw a torn picture until the next try
    tries += 1;
    if (tries <= TRIES) setTimeout(() => { img.src = url; }, tries * 1000);
    else if (tries === TRIES + 1 && instead) img.src = instead;
  }
  return img;
}
