/**
 * The period card's six steps on the recaps' card (recap/card.js): whom it is for, names, the opening line, three
 * prizes, the note and photos. Everything goes into the draft while it is typed. Another `who` moves our own texts
 * along (follow in copy.js); what the buyer wrote stays.
 *
 *   createWizard({ root, photos, onHome(), onPreview() })
 *     photos   createCardPhotos() (kit/photos.js)
 *     returns { goTo(step), show(), hide(), destroy() }: hidden while the preview is open
 */
import { h, fromHTML, charLength, cleanName } from '../../core/dom.js';
import { getDraft, updateDraft } from '../../core/store.js';
import { createCard } from '../../recap/card.js';
import { areaField, photosField, textField } from '../kit/fields.js';
import { LIMITS, NAME_MAX, NAME_HINTS, WHO, follow, offer } from './copy.js';
import { DROP, ICONS } from './film/art.js';
import { bottle } from './film/bottle.js';
import { TEXTS } from './film/texts.js';
import { stickers } from './film/ui.js';

const GO = 'Continue →';

const card = () => getDraft().card;
const saveCard = (change) => updateDraft({ card: { ...card(), ...change } });
/** Built again when somebody else has been chosen in the first step. */
const madeFor = (who) => () => card().who !== who;

/* ------------------------------------------------------------------ 1. whom it is for */
/** Two bottles for each: [state, palette], the one on the left first. */
const PAIRS = {
  partner: [['smiling', 'gold'], ['smiling', 'mint']],
  friends: [['waving', 'mint'], ['cheerful', 'gold']],
  sync: [['asleep', 'gold'], ['asleep', 'mint']],
  first: [['smiling', 'gold'], ['cheerful', 'mint']],
};

function whoStep() {
  const tiles = WHO.map(({ id, label, small }) => h('button', { class: `pm-who is-${id}`, type: 'button', on: { click: () => choose(id) } },
    h('span', { class: 'pm-who__art', attrs: { 'aria-hidden': 'true' } }, PAIRS[id].map(([state, palette]) => fromHTML(bottle(state, { palette }))), id === 'partner' ? fromHTML(ICONS.heart) : null),
    h('b', { text: label }),
    h('small', { text: small })));
  const paint = () => WHO.forEach(({ id }, i) => tiles[i].setAttribute('aria-pressed', String(id === card().who)));
  function choose(id) {
    if (id !== card().who) updateDraft(follow(getDraft(), id));
    paint();
  }
  paint();
  return {
    title: 'Who is it for?',
    sub: 'Our suggestions in the next steps follow your choice.',
    body: h('div', { class: 'pm-whos', attrs: { role: 'group', 'aria-label': 'Who is it for?' } }, tiles),
    foot: () => ({ label: GO }),
  };
}

/* ------------------------------------------------------------------ 2. names */
function namesStep({ changed }) {
  const { recipient, sender } = getDraft();
  const { who } = card();
  const attrs = { autocapitalize: 'words', spellcheck: 'false' };
  const [theirs, yours] = NAME_HINTS[who];
  const name = h('p', { class: 'pc-badge__name' });
  const badge = h('div', { class: 'pc pm-badge', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'pc-badge' }, h('p', { class: 'pc-badge__top', text: 'Hello, my name is' }), name));
  function show(text) {
    name.textContent = text.trim() || 'their name';
    name.classList.toggle('is-empty', !text.trim());
    name.classList.toggle('is-long', charLength(text) > 11);
  }
  show(recipient);
  const fields = [
    textField({ label: 'What do you call them?', hint: theirs, value: recipient, max: NAME_MAX, required: true, attrs, onText: (text) => { updateDraft({ recipient: text }); show(text); changed(); } }),
    textField({ label: 'And what do they call you?', hint: yours, value: sender, max: NAME_MAX, required: true, last: true, attrs, onText: (text) => { updateDraft({ sender: text }); changed(); } }),
  ];
  return {
    title: 'Names first',
    sub: 'Theirs goes on the envelope and a name badge, yours under the note.',
    body: h('div', { class: 'rk-names pm-shown' }, badge, fields.map(({ el }) => el)),
    foot: () => ({ label: GO, off: fields.some(({ input }) => !input.value.trim()) }),
    leave() { for (const { input, set } of fields) set(cleanName(input.value)); },
    stale: madeFor(who),
  };
}

/* ------------------------------------------------------------------ 3 and 5: a text, or one of ours */
/** Three of ours to tap. Whoever has written something and then tries one of them gets it back with one more tap. */
function oursField({ label, options, field, short = false }) {
  const list = h('div', { class: ['rk-letters', short && 'pm-short'] });
  const pick = (text) => h('button', { class: 'rk-pick', type: 'button', on: { click: () => choose(text) } }, h('span', { text }));
  const picks = options.map(pick);
  let mine = null;
  list.append(...picks);

  function choose(text) {
    const had = field.input.value.trim();
    if (had && !options.includes(had) && had !== text) {
      if (mine) mine.remove();
      mine = h('button', { class: 'rk-pick pm-mine', type: 'button', on: { click: () => choose(had) } }, h('i', { text: 'What you wrote' }), h('span', { text: had }));
      list.append(mine);
    }
    field.set(text);
  }
  return {
    el: h('div', { class: 'rk-ours', attrs: { role: 'group', 'aria-label': label } }, h('span', { class: 'rk-label', text: label }), list),
    mark(text) { picks.forEach((button, i) => button.setAttribute('aria-pressed', String(options[i] === text.trim()))); },
  };
}

function openingStep() {
  const { who, opening } = card();
  const line = h('div', { class: 'pc pm-line', attrs: { 'aria-hidden': 'true' } }, h('p', { class: 'pc-words' }));
  const count = h('i', { class: 'pm-count', attrs: { 'aria-hidden': 'true' } });
  /** The line as the film prints it, a sticker for each word. */
  function show(text) {
    line.firstChild.replaceChildren(...stickers(text));
    line.classList.toggle('is-long', charLength(text) > 26);
    count.textContent = `${charLength(text)}/${LIMITS.opening}`;
  }
  let ours = null;
  const field = textField({ label: 'Your line', hint: TEXTS[who].opening, value: opening, max: LIMITS.opening, last: true, onText: (text) => { saveCard({ opening: text }); show(text); ours.mark(text); } });
  field.el.append(count);
  ours = oursField({ label: 'Or take one of ours', options: offer(who).openings, field });
  show(opening);
  ours.mark(opening);
  return {
    title: 'The first words',
    sub: 'They land on the screen one by one, as stickers.',
    body: h('div', { class: 'pm-step pm-shown' }, line, field.el, ours.el),
    foot: () => ({ label: GO }),
    stale: madeFor(who),
  };
}

/* ------------------------------------------------------------------ 4. the prizes */
function prizesStep({ changed }) {
  const { who, prizes } = card();
  const ideas = offer(who).prizes;
  let touched = prizes.length - 1; // the field an idea goes into when none is empty
  const chips = h('div', { class: 'rk-chips' });
  const fields = prizes.map((prize, i) => {
    const field = textField({ label: String(i + 1), attrs: { 'aria-label': `Prize ${i + 1}` }, hint: i ? 'Leave it empty, or add one more' : 'One small thing you\'ll do', value: prize, max: LIMITS.prize, required: !i, small: true, last: i === prizes.length - 1, onText: save });
    field.el.classList.add('pm-prize', `is-${i + 1}`);
    field.input.addEventListener('focus', () => { touched = i; });
    return field;
  });
  const texts = () => fields.map(({ input }) => input.value);

  function save() {
    saveCard({ prizes: texts() });
    paint();
    changed();
  }
  /** The ideas that are on none of the tickets. */
  function paint() {
    const used = texts().map((text) => text.trim());
    chips.replaceChildren(...ideas.filter((idea) => !used.includes(idea)).map((idea) => h('button', { class: 'rk-chip', type: 'button', text: idea, on: { click: (e) => add(idea, e) } })));
  }
  function add(idea, e) {
    const empty = fields.findIndex(({ input }) => !input.value.trim());
    const to = empty < 0 ? touched : empty;
    fields[to].set(idea);
    fields[to].el.classList.remove('is-new');
    void fields[to].el.offsetWidth; // begins the movement again
    fields[to].el.classList.add('is-new');
    if (!e.detail && chips.firstChild) chips.firstChild.focus(); // by keyboard: the tapped one is gone
  }
  paint();
  return {
    title: 'Three small prizes',
    sub: 'They scratch these free with a finger. Promise only what you\'ll keep.',
    body: h('div', { class: 'pm-step' },
      h('div', { class: 'pm-prizes' }, fields.map(({ el }) => el)),
      h('div', { class: 'rk-ours', attrs: { role: 'group', 'aria-label': 'More ideas' } }, h('span', { class: 'rk-label', text: 'More ideas, tap to put one in' }), chips)),
    foot: () => (fields[0].input.value.trim() ? { label: GO } : { label: GO, off: true, note: 'The first prize needs a few words.' }),
    stale: madeFor(who),
  };
}

/* ------------------------------------------------------------------ 5. the note */
function noteStep() {
  const { who } = card();
  const { letter } = getDraft();
  let ours = null;
  const field = areaField({ label: 'Your note', hint: 'Say it the way you\'d say it at the door.', value: letter, max: LIMITS.letter, lines: 5, onText: (text) => { updateDraft({ letter: text }); ours.mark(text); } });
  ours = oursField({ label: 'Or start from one of ours', options: offer(who).notes, field, short: true });
  ours.mark(letter);
  return {
    title: 'A note that thaws',
    sub: 'The ink is frozen until they warm the bottle. Then your words appear.',
    body: h('div', { class: 'pm-step' }, field.el, ours.el),
    foot: () => ({ label: GO }),
    stale: madeFor(who),
  };
}

/* ------------------------------------------------------------------ 6. photos */
function photosStep({ photos, changed }) {
  const { who } = card();
  const { drawn, two } = TEXTS[who].pictures;
  const instead = h('div', { class: 'pm-instead' },
    h('div', { class: 'pm-instead__row', attrs: { 'aria-hidden': 'true' } }, drawn.map(([state]) => h('span', {}, fromHTML(bottle(state)), two ? fromHTML(bottle(state, { palette: 'mint' })) : null))),
    h('p', { text: 'No photos, or fewer than four? The bottle poses for the rest.' }));
  const field = photosField({ photos, ask: 'Choose up to four photos', hints: offer(who).captions, onChange() { paint(); changed(); } });
  function paint() { instead.hidden = field.count() >= drawn.length; }
  paint();
  return {
    title: 'Photos, if you like',
    sub: 'Each one hides under a sticker that they peel off.',
    body: h('div', { class: 'pm-step' }, field.el, instead),
    foot: () => (field.count()
      ? { label: 'See the preview →', off: photos.busy() }
      : { label: 'Do this later', later: true, hint: 'You can add photos after payment too.' }),
    destroy: field.destroy,
    stale: madeFor(who),
  };
}

const STEPS = [whoStep, namesStep, openingStep, prizesStep, noteStep, photosStep];

export function createWizard({ root, photos, onHome, onPreview }) {
  const drops = STEPS.map(() => fromHTML(DROP));
  const count = h('p', { class: 'pm-progress__words' });
  return createCard({
    root,
    steps: STEPS.map((step) => ({ changed }) => step({ photos, changed })),
    progress: {
      el: h('div', { class: 'pm-progress' }, h('div', { class: 'pm-progress__drops', attrs: { 'aria-hidden': 'true' } }, drops), count),
      show(step, last) {
        count.textContent = `Step ${step} of ${last}`;
        drops.forEach((drop, i) => drop.classList.toggle('is-full', i < step));
      },
    },
    backLabel: (step) => (step === 1 ? 'Leave' : 'Back'),
    onHome,
    onPreview,
  });
}
