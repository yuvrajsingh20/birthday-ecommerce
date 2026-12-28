/**
 * Small things the scenes of the series share.
 *
 *   says(tag, classes, text, ...more)   an element with a text in it. A Hindi one gets .is-hindi: it needs higher lines
 *   fitText(node, { from, to, height })   the largest type, between from and to px, with which the text fits its
 *                                  own width and `height`. A word breaks only when even the smallest is too wide
 *   fontsIn()                      asks for the film's fonts. A promise for all of them
 *   whenDrawn(node, fn)            runs fn now and once more when the fonts are in: they decide what fits
 *   picture({ photo, scene }, alt)   a photo, or one of our painted posters
 *   tape()                         a strip of paper tape
 */
import { h, fromHTML } from '../../../core/dom.js';
import { photoImg } from '../../../recap/film/photo.js';
import { poster, posterAlt } from '../posters/index.js';

const isHindi = (text) => /[\u0900-\u097f]/.test(text);

export const says = (tag, name, text, ...more) => h(tag, { class: [name, isHindi(text) && 'is-hindi'].flat(), text }, ...more);

export function fitText(node, { from, to, height }) {
  node.classList.remove('is-broken');
  node.style.transition = 'none'; // css/base.css shortens them all for less motion, and Safari would measure the old size
  for (let size = from; size > to; size *= 0.95) {
    node.style.fontSize = `${size.toFixed(1)}px`;
    if (node.scrollWidth <= node.clientWidth + 1 && node.offsetHeight <= height) return;
  }
  node.style.fontSize = `${to}px`;
  node.classList.toggle('is-broken', node.scrollWidth > node.clientWidth + 1);
}

const FONTS = ['400 40px "League Gothic"', '700 30px "Caveat"', 'italic 400 20px "Playfair Display"', '400 20px "Mukta"', '700 40px "Mukta"'];
export const fontsIn = () => Promise.all(FONTS.map((font) => document.fonts.load(font, 'Aआ')));

export function whenDrawn(node, fn) {
  fn();
  fontsIn().then(() => { if (node.isConnected) fn(); }, () => {});
}

export function picture({ photo, scene }, alt) {
  if (!photo) return h('img', { class: 'sr-pic is-painted', src: poster(scene), attrs: { alt: posterAlt(scene), draggable: 'false' } });
  return h('span', { class: 'sr-pic' }, photoImg(photo.url, { attrs: { alt: photo.caption || alt }, instead: poster('sea') }));
}

export const tape = () => fromHTML('<svg class="sr-tape" viewBox="0 0 96 26" aria-hidden="true"><path d="M2 3l3 3-3 4 3 4-3 4 3 5h88l3-4-3-4 3-4-3-4 2-4z" fill="#ead9ae" fill-opacity=".9"/><path d="M5 23h88l3-4H3.6zM30 3v20M68 3v20" fill="#c9b27c" fill-opacity=".5" stroke="#fff6dc" stroke-opacity=".35"/></svg>');
