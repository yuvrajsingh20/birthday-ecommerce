/**
 * Small pieces the maker's steps share.
 *
 *   setCard(change)                 saves a change of the draft's card
 *   part(title, text, ...inside)    a part of a long step, under a small heading of its own
 *   word(text, onClick, label)      a button that is only a word. label: what a screen reader says instead
 *   ideas({ list, taken(), read(), write(text) })   "Another idea": ours one after the other, without those that
 *                                   stand somewhere else (taken). What the buyer wrote comes round again too
 *   lineArea({ paper, idea, ... })  a text of one or two sentences: areaField (kit/fields.js), whose Enter key starts
 *                                   no new line. paper: it looks as in the film, handwritten; idea: { list, taken }
 *                                   for "Another idea" beside its label
 */
import { h } from '../../../core/dom.js';
import { getDraft, updateDraft } from '../../../core/store.js';
import { areaField } from '../../kit/fields.js';

export const setCard = (change) => updateDraft({ card: { ...getDraft().card, ...change } });

export const part = (title, text, ...inside) => h('section', { class: 'sr-mk-part' },
  h('div', {}, h('h2', { class: 'sr-mk-h2', text: title }), text && h('p', { class: 'sr-mk-help', text })),
  inside);

export const word = (text, onClick, label = null) => h('button', { class: 'sr-mk-word', type: 'button', text, attrs: { 'aria-label': label }, on: { click: onClick } });

export function ideas({ list, taken = () => [], read, write }) {
  let own = '';
  return word('Another idea', () => {
    const now = read();
    if (!list.includes(now)) own = now;
    const free = [...list, own].filter((text) => text && (text === now || !taken().includes(text)));
    write(free[(free.indexOf(now) + 1) % free.length]);
  });
}

export function lineArea({ paper = false, idea = null, ...options }) {
  const field = areaField(options);
  field.input.setAttribute('enterkeyhint', 'done');
  field.input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return; // 229: recap/card.js onEnter
    e.preventDefault();
    if (matchMedia('(pointer: coarse)').matches) e.target.blur(); // puts the phone's keyboard away
  });
  const more = idea && ideas({ ...idea, read: () => field.input.value.trim(), write: field.set });
  return { ...field, el: h('div', { class: ['sr-mk-line', paper && 'is-paper'] }, field.el, more) };
}
