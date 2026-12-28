/**
 * The apology card's four steps on the recaps' card (recap/card.js): who it is for, what happened, the words, photos.
 * What happened is chosen by tapping it, and that leads on by itself.
 */
import { h, cleanName } from '../../core/dom.js';
import { getDraft, updateDraft } from '../../core/store.js';
import { giftName } from '../../core/occasion.js';
import { createCard } from '../../recap/card.js';
import { areaField, photosField, textField } from '../kit/fields.js';
import { LETTER_MAX, MESSAGE_MAX, REASONS, STARTERS, follow, putIn } from './copy.js';
import { drawing } from './drawings.js';
import { createSill } from './sill.js';

const NAME_MAX = 30;
const GO = 'Continue →';
const LATER = 'You can add photos after payment too.';
/** A tapped reason is seen marked for this long (ms) before the next step comes. */
const SEEN = 420;
/** The second half of a double tap on "Continue" lands on a reason nobody has read yet: that soon (ms) none is chosen. */
const DOUBLE_TAP = 450;

const press = (button, on) => button.setAttribute('aria-pressed', String(on));

function namesStep({ changed }) {
  const { recipient, sender } = getDraft();
  const theirs = textField({ label: 'Their name', hint: 'What you call them', value: recipient, max: NAME_MAX, required: true, attrs: { autocapitalize: 'words', spellcheck: 'false' }, onText: (text) => { updateDraft({ recipient: text }); changed(); } });
  const yours = textField({ label: 'Your name', hint: 'What they call you', value: sender, max: NAME_MAX, required: true, last: true, attrs: { autocapitalize: 'words', spellcheck: 'false' }, onText: (text) => { updateDraft({ sender: text }); changed(); } });
  const both = [theirs, yours];
  return {
    title: 'Who do you owe a sorry?',
    body: h('div', { class: 'rk-names' }, theirs.el, yours.el),
    foot: () => ({ label: GO, off: both.some(({ input }) => !input.value.trim()) }),
    leave() { for (const { input, set } of both) set(cleanName(input.value)); },
  };
}

const reasonStep = (goTo, openedAt) => ({ changed }) => {
  let timer = 0;
  const rows = REASONS.map(({ id, label }) => h('button', { class: 'ap-reason', type: 'button', on: { click: (e) => { if (e.timeStamp - openedAt() > DOUBLE_TAP) choose(id); } } }, drawing(id), h('span', { text: label })));
  const body = h('div', { class: 'ap-reasons', attrs: { role: 'group', 'aria-label': 'What happened' } }, rows);
  const paint = () => REASONS.forEach(({ id }, i) => press(rows[i], id === getDraft().card.reason));
  function choose(id) {
    if (id !== getDraft().card.reason) updateDraft(follow(getDraft(), id));
    paint();
    changed();
    clearTimeout(timer);
    timer = setTimeout(() => { if (body.isConnected) goTo(3); }, SEEN);
  }
  paint();
  return {
    title: 'What happened?',
    sub: 'We\'ll start you off with words that fit.',
    body,
    foot: () => ({ label: GO, off: !getDraft().card.reason }),
    leave: () => clearTimeout(timer),
    destroy: () => clearTimeout(timer),
  };
};

const MESSAGES = ['What you did', 'What it did to them', 'What you\'ll do now'];

function wordsStep({ changed }) {
  const { card: { reason, messages }, letter } = getDraft();
  const lines = MESSAGES.map((label, i) => areaField({
    label, value: messages[i], max: MESSAGE_MAX, lines: 1, hint: 'Leave it empty to skip it',
    onText(text) {
      const { card } = getDraft();
      updateDraft({ card: { ...card, messages: card.messages.map((old, n) => (n === i ? text : old)) } });
      changed();
    },
  }));
  const note = areaField({ label: 'And the letter', value: letter, max: LETTER_MAX, lines: 5, onText: (text) => { updateDraft({ letter: text }); paint(); changed(); } });
  // A message is one line on the card: Enter goes on to the next field.
  lines.forEach(({ input }, i) => {
    input.setAttribute('enterkeyhint', 'next');
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      (lines[i + 1] || note).input.focus();
    });
  });

  let starters = [];
  const list = h('div', { class: 'rk-letters' });
  const full = h('p', { class: 'ap-full', attrs: { role: 'status' } });
  const tones = STARTERS.map(({ tone }, i) => h('button', { type: 'button', text: tone, on: { click: () => showTone(i) } }));
  const paint = () => { for (const button of starters) press(button, note.input.value.includes(button.textContent)); };
  function showTone(i) {
    tones.forEach((button, n) => press(button, n === i));
    starters = STARTERS[i].texts.map((text) => h('button', { class: 'rk-pick is-letter', type: 'button', text, on: { click: () => put(text) } }));
    list.replaceChildren(...starters);
    paint();
  }
  function put(text) {
    const next = putIn(note.input.value, text, getDraft());
    full.textContent = next === null ? 'There\'s no room left in the letter for this one.' : '';
    if (next === null) return;
    note.set(next);
    note.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  showTone(0);

  return {
    title: 'Now say it your way',
    sub: 'This is a start. Change every word you like.',
    body: h('div', { class: 'ck-step' },
      h('div', { class: 'ap-lines' }, lines.map(({ el }) => el)),
      note.el,
      h('p', { class: 'ap-cheer', text: 'Read it out loud once. If it sounds like you, it\'s ready.' }),
      h('div', { class: 'rk-ours', attrs: { role: 'group', 'aria-label': 'Short on words?' } },
        h('div', { class: 'ap-ours__top' }, h('span', { class: 'rk-label', text: 'Short on words?' }), h('div', { class: 'rk-tones' }, tones)),
        list, full)),
    foot() {
      const [said, wrote] = [lines.some(({ input }) => input.value.trim()), Boolean(note.input.value.trim())];
      return { label: GO, off: !said || !wrote, note: !said ? 'Keep at least one of the three lines.' : !wrote ? 'The letter is still empty.' : '' };
    },
    stale: () => getDraft().card.reason !== reason,
  };
}

/** What an empty caption shows. */
export const CAPTIONS = ['Goa, day two', 'That haircut', 'Terrace, 2 am', 'The last two momos', 'Nobody was ready'];

const photosStep = (photos) => ({ changed }) => {
  const field = photosField({ photos, hints: CAPTIONS, onChange: changed });
  return {
    title: 'Any photos to hang up?',
    sub: () => `Up to five. They hang on a string for ${giftName(getDraft().recipient)}.`,
    body: field.el,
    foot: () => (photos.toDraft().length || photos.busy()
      ? { label: 'See the preview →', off: photos.busy() }
      : { label: 'Do this later', later: true, hint: LATER }),
    destroy: field.destroy,
  };
};

/** Four dots: the steps behind are filled, the open one is larger. */
function createDots(onShow) {
  const el = h('div', { class: 'ap-dots', attrs: { role: 'img' } });
  return {
    el,
    show(step, last) {
      el.setAttribute('aria-label', `Step ${step} of ${last}`);
      el.replaceChildren(...Array.from({ length: last }, (_, i) => h('i', { class: i + 1 === step ? 'is-now' : i + 1 < step ? 'is-done' : '' })));
      onShow(step);
    },
  };
}

export function createWizard({ root, photos, onHome, onPreview }) {
  let sill = null;
  let openedAt = 0; // when the open step came
  const card = createCard({
    root,
    steps: [namesStep, reasonStep((step) => card.goTo(step), () => openedAt), wordsStep, photosStep(photos)],
    progress: createDots((step) => { openedAt = performance.now(); if (sill) sill.show(step); }),
    onHome,
    onPreview,
  });
  sill = createSill(root.querySelector('.rk-wz'));
  return { ...card, destroy() { sill.destroy(); card.destroy(); } };
}
