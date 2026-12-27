/**
 * The mixtape maker's six short steps on the recaps' white card (../card.js): whom it is for, names, three
 * moments, the letter, the year's photos and a list for next year. Everything goes into the draft while it
 * is typed. Another group or name also moves our own captions, letter and list along (follow in copy.js);
 * what the buyer wrote stays.
 *
 *   createWizard({ root, photos, onHome(), onPreview() })
 *     photos   createRecapPhotos (../photos.js)
 *     returns { goTo(step), show(), hide(), destroy() }: hidden while the preview is open
 */
import { h, charLength, cleanName, clipChars } from '../../core/dom.js';
import { getDraft, updateDraft } from '../../core/store.js';
import { createCard } from '../card.js';
import { limitText, momentsField } from '../fields.js';
import { GROUPS, LIMITS, NEXT_YEAR, follow, groupOf, offer } from './copy.js';
import { tracksField } from './fields.js';
import { drawShapes } from './shapes.js';

const GO = 'Continue →';
const LATER = 'Do this later';

const press = (button, on) => button.setAttribute('aria-pressed', String(on));

/* ------------------------------------------------------------------ the steps (what each returns: ../card.js) */

function whoStep() {
  const question = (text, grid, picks) => h('div', { class: 'mt-who', attrs: { role: 'group', 'aria-label': text } },
    h('span', { class: 'mt-label', text }),
    h('div', { class: grid }, picks));

  const groups = GROUPS.map(({ id, sign, label }) => h('button', { class: 'mt-pick', type: 'button', on: { click: () => choose(id) } },
    h('span', { text: sign, attrs: { 'aria-hidden': 'true' } }), label));

  /** Made anew for every group, so that it comes in again (.mt-who in maker.css). */
  function relationsOf(group) {
    const picks = group.relations.map((text) => h('button', { class: 'mt-pick', type: 'button', text, on: { click: () => know(text) } }));
    const paint = () => { for (const pick of picks) press(pick, pick.textContent === getDraft().relation); };
    const know = (text) => {
      updateDraft({ relation: getDraft().relation === text ? '' : text });
      paint();
    };
    paint();
    return question('Who are they to you?', 'mt-who__relations', picks);
  }

  const body = h('div', { class: 'mt-step' }, question('Who’s it for?', 'mt-who__groups', groups));
  let relations = null;
  function paint() {
    const group = groupOf(getDraft().group);
    GROUPS.forEach(({ id }, i) => press(groups[i], id === group.id));
    if (relations) relations.remove();
    relations = relationsOf(group);
    body.append(relations);
  }
  function choose(id) {
    if (id === groupOf(getDraft().group).id) return;
    updateDraft({ ...follow(getDraft(), { group: id }), relation: '' });
    paint();
  }
  paint();

  return { title: 'Who are we surprising? 📼', body, foot: () => ({ label: 'Next →' }) };
}

function namesStep({ changed }) {
  const { group, relation, recipient, sender } = getDraft();
  const { hint, hints } = groupOf(group);
  const field = (label, placeholder, value, enterkeyhint, save) => {
    const input = h('input', { class: 'rk-input', type: 'text', attrs: { placeholder, required: true, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint } });
    input.value = clipChars(value, LIMITS.name);
    limitText(input, LIMITS.name, (text) => { save(text); changed(); });
    return { input, save, el: h('label', { class: 'rk-field' }, h('span', { class: 'mt-label', text: label }), input) };
  };
  const fields = [
    field('Their name', hints[relation] || hint, recipient, 'next', (text) => updateDraft(follow(getDraft(), { recipient: text }))),
    field('Your name', 'First name is fine…', sender, 'done', (text) => updateDraft({ sender: text })),
  ];
  return {
    title: 'What do you call them? 💬',
    sub: 'A couple of details and we\'re set.',
    body: h('div', { class: 'rk-names' }, fields.map((f) => f.el)),
    foot: () => ({ label: GO, off: fields.some(({ input }) => !input.value.trim()) }),
    leave() {
      for (const { input, save } of fields) {
        input.value = cleanName(input.value);
        save(input.value);
      }
    },
    stale: () => getDraft().group !== group || getDraft().relation !== relation,
  };
}

function momentsStep({ photos, changed }) {
  const { group, moments } = getDraft();
  const later = h('p', { class: 'mt-later', text: 'You can add photos after payment' });
  const field = momentsField({
    slots: photos.slots,
    captions: moments,
    moments: groupOf(group).moments.map((moment) => ({ ...moment, hint: moment.options[0] })),
    max: LIMITS.caption,
    onCaption: (i, text) => updateDraft({ moments: getDraft().moments.map((old, n) => (n === i ? text : old)) }),
    onChange() { paint(); changed(); },
  });
  const paint = () => { later.hidden = field.photos() > 0; };
  paint();
  return {
    title: 'Moments on repeat 🔁',
    sub: 'The three you\'d play again. A photo and a few words for each.',
    body: h('div', { class: 'mt-moments' }, field.el, later),
    foot: () => (field.photos()
      ? { label: GO, off: photos.slots.some((slot) => slot.busy()) }
      : { label: LATER, later: true }),
    destroy: field.destroy,
    stale: () => getDraft().group !== group,
  };
}

function letterStep() {
  const { group, recipient, letter } = getDraft();
  const { letters } = offer({ group, recipient });
  const area = h('textarea', { class: 'mt-letter__area', attrs: { rows: 1, 'aria-label': 'Your letter' } });
  const lines = h('span', { class: 'mt-letter__lines' }, area);
  const count = h('span', { class: 'mt-letter__count' });
  area.value = letter;

  let ours = [];
  const list = h('div', { class: 'rk-letters' });
  const tones = letters.map(({ tone }, i) => h('button', { type: 'button', text: tone, on: { click: () => showTone(i) } }));
  function showTone(i) {
    tones.forEach((button, n) => press(button, n === i));
    ours = letters[i].letters.map((text) => h('button', { class: 'rk-pick is-letter', type: 'button', text, on: { click: () => { area.value = text; write(); } } }));
    list.replaceChildren(...ours);
    paint();
  }
  function paint() {
    lines.dataset.text = area.value; // maker.css gives the field the height of this copy
    count.textContent = `${charLength(area.value)}/${LIMITS.letter}`;
    for (const button of ours) press(button, button.textContent === area.value);
  }
  function write() {
    paint();
    updateDraft({ letter: area.value });
  }
  limitText(area, LIMITS.letter, write);
  showTone(Math.max(0, letters.findIndex((tone) => tone.letters.includes(letter))));

  return {
    title: `A note for ${recipient} 💌`,
    sub: 'It lights up word by word as they scroll, after the tape flips to Side B.',
    body: h('div', { class: 'mt-note' },
      h('label', { class: 'mt-letter' }, lines, count),
      h('div', { class: 'rk-ours' },
        h('span', { class: 'rk-label', text: 'Or pick one of ours' }),
        h('div', { class: 'rk-tones', attrs: { role: 'group', 'aria-label': 'Letter tone' } }, tones),
        list)),
    foot: () => ({ label: GO }),
    stale: () => getDraft().group !== group || getDraft().recipient !== recipient,
  };
}

function tracksStep({ photos, changed }) {
  const field = tracksField({ roll: photos.roll, onChange: changed });
  return {
    title: 'Your year in photos 📸',
    sub: `Add up to ${LIMITS.roll} photos of your year, each with a short caption. They play one by one, like tracks.`,
    body: field.el,
    foot: () => (field.count() ? { label: 'Continue', off: photos.roll.busy() } : { label: LATER, later: true }),
    destroy: field.destroy,
  };
}

function listStep() {
  const { group, wishes } = getDraft();
  const { items, listFor } = groupOf(group);
  const inputs = wishes.map((wish, i) => {
    const input = h('input', { class: 'rk-input', type: 'text', attrs: { placeholder: `e.g. ${items[i]}`, 'aria-label': `${NEXT_YEAR} list, item ${i + 1}`, autocomplete: 'off', enterkeyhint: i < 2 ? 'next' : 'done' } });
    input.value = clipChars(wish, LIMITS.item);
    limitText(input, LIMITS.item, save);
    return input;
  });
  const ours = items.map((text) => h('button', { class: 'rk-pick', type: 'button', text, on: { click: () => swap(text) } }));
  const withText = (text) => inputs.filter((input) => input.value.trim() === text);

  function paint() { for (const button of ours) press(button, withText(button.textContent).length > 0); }
  function save() {
    paint();
    updateDraft({ wishes: inputs.map((input) => input.value) });
  }
  /** One that is in the list comes out again. Another goes into the first empty place, or the last one. */
  function swap(text) {
    const there = withText(text);
    for (const input of there) input.value = '';
    if (!there.length) (withText('')[0] || inputs[2]).value = text;
    save();
  }
  paint();

  return {
    title: `Things to do together in ${NEXT_YEAR}`,
    sub: `${listFor} They tap a heart for each one they're in for.`,
    body: h('div', { class: 'mt-step' },
      h('div', { class: 'mt-list' }, h('span', { class: 'rk-label', text: `Your list for ${NEXT_YEAR} · tap to change` }), inputs),
      h('div', { class: 'rk-ours' },
        h('span', { class: 'rk-label', text: 'Or swap in one of ours' }),
        h('div', { class: 'rk-picks' }, ours))),
    foot: () => ({ label: GO }),
    stale: () => getDraft().group !== group,
  };
}

const STEPS = [whoStep, namesStep, momentsStep, letterStep, tracksStep, listStep];

export function createWizard({ root, photos, onHome, onPreview }) {
  const count = h('p', { class: 'mt-count' });
  return createCard({
    root,
    steps: STEPS.map((step) => ({ changed }) => step({ photos, changed })),
    progress: { el: count, show: (step, last) => { count.textContent = `Step ${step} of ${last}`; } },
    backLabel: (step) => (step === 1 ? 'Leave' : 'Back'),
    onHome,
    onPreview,
  });
}

// Not in createWizard: the page of a mixtape that is paid for has them too, and it opens without the steps.
drawShapes();
