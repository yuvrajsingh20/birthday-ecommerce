/**
 * Step 5: the quiz. Each question is a slip that opens; closed it shows the question and the right answer. Up to eight
 * of them, or none.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { icon } from '../../../core/ui.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { getDraft } from '../../../core/store.js';
import { textField } from '../../kit/fields.js';
import { named, offer } from '../words/index.js';
import { ideas, lineArea, setCard, word } from './parts.js';

const L = CARD_LIMITS.series;
const OPENER = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/** What a question still needs, in words. */
function missing({ q, options, right }) {
  if (!q.trim()) return 'has no question yet';
  if (options.filter((text) => text.trim()).length < 2) return 'needs two answers';
  return options[right].trim() ? '' : 'has no words in the answer you ticked';
}

export function quizStep({ photos, changed }) {
  const { card: { group }, recipient, sender } = getDraft();
  const read = (text) => named(text, { recipient, sender });
  const ours = offer(group).quiz;
  const items = () => getDraft().card.quiz;
  const save = (i, change) => { setCard({ quiz: items().map((item, n) => (n === i ? { ...item, ...change } : item)) }); };
  const list = h('div', { class: 'sr-mk-quiz' });
  const none = h('p', { class: 'sr-mk-help', text: 'No quiz then. After the hidden message comes the last page.' });
  const add = h('button', { class: 'rk-btn is-line', type: 'button', text: 'Add a question', on: { click: addOne } });
  const stopPhotos = photos.subscribe(changed);
  let ids = 0;

  function slip(i, open) {
    const id = `sr-right-${ids += 1}`; // the radio buttons of one question
    const el = h('details', { class: 'sr-mk-slip' });
    const line = h('span', { class: 'sr-mk-slip__q' });
    const answer = h('span', { class: 'sr-mk-slip__right' });
    const fields = h('div', { class: 'sr-mk-slip__fields' });
    let kept = null; // the buyer's own question, while they look at ours
    const other = ideas({
      list: ours.map(({ q }) => q),
      taken: () => items().map(({ q }) => q),
      read() {
        const now = items()[i];
        if (!ours.some(({ q }) => q === now.q)) kept = now;
        return now.q;
      },
      write(q) {
        set(ours.find((item) => item.q === q) || kept);
        build();
      },
    });

    function paint() {
      const item = items()[i];
      const wrong = missing(item);
      line.textContent = item.q.trim() || 'A new question';
      answer.textContent = wrong ? 'Not finished yet' : read(item.options[item.right]);
      answer.classList.toggle('is-missing', Boolean(wrong));
      changed();
    }
    function set(change) { save(i, change); paint(); }

    function answers(item) {
      return item.options.map((text, n) => {
        const field = textField({ label: `Answer ${n + 1}`, value: read(text), max: L.option, small: true, last: n === item.options.length - 1, hint: `Answer ${n + 1}`, onText: (now) => set({ options: items()[i].options.map((old, k) => (k === n ? now : old)) }) });
        const radio = h('input', { type: 'radio', attrs: { name: id, 'aria-label': `Answer ${n + 1} is the right one` }, on: { change: () => set({ right: n }) } });
        radio.checked = n === item.right;
        const remove = item.options.length > 2 && h('button', { class: 'sr-mk-x', type: 'button', attrs: { 'aria-label': `Remove answer ${n + 1}` }, on: { click: () => removeAnswer(n) } }, icon('close'));
        return h('div', { class: 'sr-mk-answer' }, radio, field.el, remove);
      });
    }
    function removeAnswer(n) {
      const { options, right } = items()[i];
      set({ options: options.filter((_, k) => k !== n), right: n === right ? 0 : right - (n < right ? 1 : 0) });
      build();
      fields.querySelector('.sr-mk-word').focus({ preventScroll: true });
    }
    function addAnswer() {
      set({ options: [...items()[i].options, ''] });
      build();
      [...fields.querySelectorAll('input[type="text"]')].at(-1).focus();
    }

    function build() {
      const item = items()[i];
      const question = lineArea({ label: 'Question', value: item.q, max: L.question, lines: 1, onText: (q) => set({ q }) });
      const after = lineArea({ label: 'What you say afterwards', optional: true, value: item.note, max: L.answer, lines: 1, onText: (note) => set({ note }) });
      fields.replaceChildren(question.el,
        h('fieldset', { class: 'sr-mk-answers' }, h('legend', { class: 'rk-label', text: 'Answers. Tick the right one.' }), answers(item), item.options.length < L.options && word('Add an answer', addAnswer)),
        after.el);
      paint();
    }

    el.open = open;
    el.append(h('summary', {}, h('b', { text: String(i + 1) }), h('span', { class: 'sr-mk-slip__text' }, line, answer), h('span', { class: 'sr-mk-slip__open', text: 'Question' }), fromHTML(OPENER)),
      h('div', { class: 'sr-mk-slip__in' }, fields, h('div', { class: 'sr-mk-tools' }, other, word('Remove this question', () => removeOne(i)))));
    // Enter in its last field would look for the next one in a slip that is closed.
    el.addEventListener('keydown', (e) => {
      const last = [...fields.querySelectorAll('input[type="text"]')].at(-1);
      if (e.key !== 'Enter' || e.target !== last || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      e.stopPropagation();
      if (matchMedia('(pointer: coarse)').matches) e.target.blur();
    });
    build();
    return el;
  }

  /** Every slip anew: their numbers have changed. */
  function paintAll(open = []) {
    list.replaceChildren(...items().map((_, i) => slip(i, open.includes(i))));
    none.hidden = items().length > 0;
    add.hidden = items().length >= L.quiz;
    changed();
  }
  const opened = () => [...list.children].flatMap((el, i) => (el.open ? [i] : []));
  function addOne() {
    const open = opened();
    setCard({ quiz: [...items(), { q: '', options: ['', ''], right: 0, note: '' }] });
    paintAll([...open, items().length - 1]);
    list.lastElementChild.querySelector('textarea').focus();
  }
  function removeOne(i) {
    const open = opened().flatMap((n) => (n === i ? [] : [n > i ? n - 1 : n]));
    setCard({ quiz: items().filter((_, n) => n !== i) });
    paintAll(open);
    const next = list.children[Math.min(i, list.children.length - 1)];
    (next ? next.firstElementChild : add).focus({ preventScroll: true });
  }
  paintAll([0]);

  return {
    title: 'The quiz',
    sub: 'It comes after the hidden message. Up to eight questions, or none.',
    body: h('div', { class: 'ck-step' }, list, none, add),
    foot() {
      const i = items().findIndex((item) => missing(item));
      const note = i >= 0 ? `Question ${i + 1} ${missing(items()[i])}. Finish it or remove it.` : photos.busy() ? 'Your photos are still on their way up.' : '';
      return { label: 'See the preview →', off: Boolean(note), note };
    },
    stale() {
      const now = getDraft();
      return now.card.group !== group || now.recipient !== recipient || now.sender !== sender;
    },
    destroy: stopPhotos,
  };
}
