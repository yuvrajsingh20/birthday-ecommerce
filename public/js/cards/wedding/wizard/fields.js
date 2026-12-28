/**
 * The fields the shared kit doesn't have (kit/fields.js has the others).
 *
 *   dateField({ label, value, onDate(key) })       the browser's own date field, with our words over it: what it wants
 *                                                  while it is empty, 'Sun, 14 Feb 2027' once it has a day.
 *                                                  key: '2027-02-14', or '' while there is no whole date in it
 *   timeField({ label, value, onTime(time) })      a list of quarters of an hour. time: '19:30' or ''
 *   switchField({ label, small, on, onSwitch(on) })
 *   growField({ label, hint, value, max, onText(text) })
 *                                                  one line of text that may run over two: as high as what is in it
 *     all four return { el, input }; growField also set(text), like textField in the kit
 *   remark()                                       { el, say(text) }: a line under a field, read out when it changes
 *   enterMoves(event)                              for the keydown of a group of lines: Enter goes to the next one,
 *                                                  and after the last it puts a phone's keyboard away, no more
 *   put(store, patch)                              writes into `card`, always into what is there now
 *
 * store: { get(), set(patch) }. The maker's is the saved draft, the edit page has one of its own in memory.
 */
import { h, fromHTML, clipChars } from '../../../core/dom.js';
import { limitText } from '../../../recap/fields.js';
import { TIMES, isDay, dayShort } from '../copy.js';
import { timeText } from '../film/gift.js';
import { MARKS } from './signs.js';

export const put = (store, patch) => store.set({ card: { ...store.get().card, ...patch } });

export function enterMoves(e) {
  // 229 is Safari's word for a key that only finishes what a Hindi keyboard was composing
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !e.target.matches('input')) return;
  e.preventDefault();
  e.stopPropagation();
  const lines = [...e.currentTarget.querySelectorAll('input[type="text"]')].filter((input) => input.offsetParent);
  const next = lines[lines.indexOf(e.target) + 1];
  if (lines.includes(e.target) && next) next.focus();
  else e.target.blur();
}

const optional = () => h('i', { class: 'ck-optional', text: 'optional' });

export function dateField({ label, value = '', onDate }) {
  const input = h('input', { class: 'rk-input', type: 'date', attrs: { min: '2000-01-01', max: '2099-12-31', required: true } });
  const words = h('span', { class: 'wm-when__words', attrs: { 'aria-hidden': 'true' } });
  const box = h('span', { class: 'wm-when' }, input, words, fromHTML(MARKS.calendar));
  let key = value;
  input.value = value;
  function paint() {
    words.textContent = dayShort(key) || 'Choose a day';
    box.classList.toggle('is-empty', !key);
  }
  function read() {
    const now = isDay(input.value) ? input.value : ''; // while a year is typed it is 0002, then 0020
    if (now === key) return;
    key = now;
    paint();
    onDate(key);
  }
  input.addEventListener('input', read);
  input.addEventListener('change', read);
  paint();
  return { el: h('label', { class: 'rk-field' }, h('span', { class: 'rk-label', text: label }), box), input };
}

export function timeField({ label = 'Time', value = '', onTime }) {
  const option = (time, text) => h('option', { attrs: { value: time }, text });
  const input = h('select', { class: 'rk-input' },
    option('', 'Not yet'),
    TIMES.map((part) => h('optgroup', { attrs: { label: part.label } }, part.times.map(({ time, label: text }) => option(time, text)))));
  if (value && !TIMES.some(({ times }) => times.some(({ time }) => time === value))) input.append(option(value, timeText(value)));
  input.value = value;
  const box = h('span', { class: 'wm-when is-time' }, input, fromHTML(MARKS.chevron));
  const paint = () => box.classList.toggle('is-empty', !input.value);
  input.addEventListener('change', () => { paint(); onTime(input.value); });
  paint();
  return { el: h('label', { class: 'rk-field' }, h('span', { class: 'rk-label' }, label, optional()), box), input };
}

export function switchField({ label, small = '', on, onSwitch }) {
  const input = h('input', { class: 'wm-switch__input', type: 'checkbox', attrs: { role: 'switch' } });
  input.checked = on;
  input.addEventListener('change', () => onSwitch(input.checked));
  return {
    el: h('label', { class: 'wm-switch' }, input, h('span', { class: 'wm-switch__track' }),
      h('span', { class: 'wm-switch__words' }, label, small ? h('span', { class: 'wm-switch__small', text: small }) : null)),
    input,
  };
}

export function growField({ label, hint = '', value = '', max, onText }) {
  const input = h('textarea', { class: 'rk-input wm-grow__input', attrs: { rows: 1, placeholder: hint, autocomplete: 'off', enterkeyhint: 'done' } });
  const box = h('span', { class: 'wm-grow' }, input);
  const write = (text) => { box.dataset.text = text || hint; onText(text); }; // the box is as high as this copy
  input.value = clipChars(value, max);
  box.dataset.text = input.value || hint;
  limitText(input, max, write);
  // It is one line of the invitation: Enter ends it.
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); input.blur(); } });
  return {
    el: h('label', { class: 'rk-field' }, h('span', { class: 'rk-label' }, label, optional()), box),
    input,
    set(text) { input.value = clipChars(text, max); write(input.value); },
  };
}

export function remark(text = '') {
  const el = h('p', { class: 'wm-remark', attrs: { role: 'status' }, text });
  return { el, say(words) { if (el.textContent !== words) el.textContent = words; } };
}
