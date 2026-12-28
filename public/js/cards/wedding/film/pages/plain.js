/**
 * The invitation without a picture, for a browser that can't draw it: every detail as text, with the way there and the
 * way to answer. plainPage(gift) returns the element. The pages say the same (pages.js readPage).
 */
import { h } from '../../../../core/dom.js';
import { readPage } from '../pages.js';
import { buttonsOf } from './day.js';
import { wayOut } from './keys.js';
import { TITLES } from './parts.js';

export function plainPage(gift) {
  const [names, ...story] = readPage({ id: 'meet' }, gift);
  const lines = (all) => all.map((line) => h('p', { text: line }));
  return h('article', { class: 'wd-plain' },
    h('h1', { text: names }),
    lines(story),
    h('h2', { text: TITLES.day }),
    lines(readPage({ id: 'day' }, gift)),
    h('p', { class: 'wd-plain__links' }, buttonsOf({ gift, as: 'link' }).map((button) => wayOut(button, { text: button.label }))),
    gift.events.length ? [h('h2', { text: TITLES.events }), lines(readPage({ id: 'events', events: gift.events }, gift))] : null);
}
