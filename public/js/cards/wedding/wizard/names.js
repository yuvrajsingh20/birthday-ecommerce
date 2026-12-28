/** Step 1: the two names and a line for the page "Meet us". See ../wizard.js for what a step returns. */
import { h, cleanName } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { textField, picksField } from '../../kit/fields.js';
import { LACK, LINES, NAME_MAX } from '../copy.js';
import { growField, enterMoves, put } from './fields.js';

/** The names as the printer will set them, between typing and paper: long ones are smaller. */
function proof() {
  const words = ['first', 'second'].map((which) => h('span', { class: `wm-proof__name is-${which}` }));
  // On two lines the "&" stands in front of the second one.
  const el = h('div', { class: 'wm-proof', attrs: { 'aria-hidden': 'true' } }, words[0], h('span', { class: 'wm-proof__and' }, h('i', { text: '&' }), words[1]));
  return {
    el,
    show(...names) {
      names.forEach((name, i) => { words[i].textContent = name; words[i].classList.toggle('is-blank', !name); });
      const long = Math.max(...names.map((name) => [...name].length));
      el.dataset.size = long > 22 ? 'xs' : long > 14 ? 's' : long > 9 ? 'm' : 'l';
    },
  };
}

export function namesStep({ store, changed }) {
  const { sender, recipient, card } = store.get();
  const paper = proof();
  const show = () => paper.show(...['sender', 'recipient'].map((key) => cleanName(store.get()[key])));
  const name = (key, label, hint, value) => textField({
    label, hint, value, max: NAME_MAX, required: true, attrs: { autocapitalize: 'words', spellcheck: 'false' },
    onText: (text) => { store.set({ [key]: text }); show(); changed(); },
  });
  const mine = name('sender', 'Your name', 'Ananya', sender);
  const theirs = name('recipient', 'Your partner\'s name', 'Kabir', recipient);
  const ours = picksField({ label: 'Or use one of these', options: LINES, value: card.line, onPick: (text) => own.set(text) });
  const own = growField({
    label: 'A line from the two of you', hint: 'In your own words', value: card.line, max: CARD_LIMITS.wedding.line,
    onText: (text) => { put(store, { line: text }); ours.mark(text); changed(); },
  });
  show();
  return {
    title: 'Who is getting married?',
    sub: 'Your name comes first on the card.',
    // After the second name the keyboard goes away: under it are the lines to choose from.
    body: h('div', { class: 'wm-step' }, paper.el, h('div', { class: 'wm-pair', on: { keydown: enterMoves } }, mine.el, theirs.el), own.el, ours.el),
    lack: () => LACK.names(store.get()),
    leave() { for (const field of [mine, theirs]) field.set(cleanName(field.input.value)); },
  };
}
