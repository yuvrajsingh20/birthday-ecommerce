/** Step 2: the two names. The ticket the film begins with is written while they type. */
import { h, cleanName } from '../../../core/dom.js';
import { giftName } from '../../../core/occasion.js';
import { getDraft, updateDraft } from '../../../core/store.js';
import { textField } from '../../kit/fields.js';
import { fitText, whenDrawn } from '../film/bits.js';

const NAME_MAX = 30;

export function namesStep({ changed }) {
  const { recipient, sender } = getDraft();
  const attrs = { autocapitalize: 'words', spellcheck: 'false' };
  const theirs = textField({ label: 'Their name', value: recipient, max: NAME_MAX, required: true, attrs, onText: (text) => save({ recipient: text }) });
  const yours = textField({ label: 'Your name', value: sender, max: NAME_MAX, required: true, last: true, attrs, onText: (text) => save({ sender: text }) });
  const both = [theirs, yours];

  const guest = h('b');
  const host = h('b');
  const paper = h('div', { class: 'sr-mk-ticket', attrs: { 'aria-hidden': 'true' } },
    h('p', { class: 'sr-mk-ticket__admit' }, 'Admit', h('br'), 'one'),
    h('p', { class: 'sr-mk-ticket__names' }, h('span', { text: 'For' }), guest, h('span', { text: 'From' }), host),
    h('p', { class: 'sr-mk-ticket__seat' }, h('span', { text: 'Seat' }), '1'));
  function write() {
    for (const [node, name] of [[guest, getDraft().recipient], [host, getDraft().sender]]) {
      node.textContent = giftName(name);
      fitText(node, { from: 28, to: 11, height: 40 });
    }
  }
  function save(change) {
    updateDraft(change);
    write();
    changed();
  }
  queueMicrotask(() => whenDrawn(paper, write)); // the step is on the page by then

  return {
    title: 'Who is in it?',
    sub: 'First names are fine. This is the ticket they get.',
    body: h('div', { class: 'ck-step' }, h('div', { class: 'rk-names' }, theirs.el, yours.el), paper),
    foot: () => ({ label: 'Continue →', off: both.some(({ input }) => !input.value.trim()) }),
    leave() { for (const { input, set } of both) set(cleanName(input.value)); },
  };
}
