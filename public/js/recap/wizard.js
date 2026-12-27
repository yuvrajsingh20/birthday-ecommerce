/**
 * The yearly recap maker's six short steps on one white card (card.js): names, three moments, the song,
 * the letter, photos for the camera's roll and three wishes. Everything goes into the draft while it is
 * typed.
 *
 *   createWizard({ root, photos, onHome(), onPreview() })
 *     photos   createRecapPhotos (photos.js)
 *     returns { goTo(step), show(), hide(), destroy() }: hidden while the preview is open
 */
import { h, fromHTML, charLength, cleanName, clipChars } from '../core/dom.js';
import { getDraft, updateDraft } from '../core/store.js';
import { createCard } from './card.js';
import { LIMITS, LETTERS, MORE_WISHES, NEXT_YEAR, YEAR } from './copy.js';
import { limitText, noTabs, momentsField, rollField, songField } from './fields.js';

const GO = 'Continue →';
const LATER = 'Do this later';
const OURS = 'Or pick one of ours';

const HEART = '<svg class="rk-wz__heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.2C7.6 18.2 3.4 13.9 3.4 9.3c0-2.9 2.1-4.8 4.6-4.8 1.7 0 3.1.7 4 1.9.9-1.2 2.3-1.9 4-1.9 2.5 0 4.6 1.9 4.6 4.8 0 4.6-4.2 8.9-8.6 11.9z"/></svg>';

/** A label's star: the field can't stay empty. */
const must = () => h('span', { class: 'rk-label__must', text: '*', attrs: { 'aria-hidden': 'true' } });
/** What a text field or a letter offers to pick; the one that is in the field is lit. */
const light = (buttons, text) => { for (const b of buttons) b.setAttribute('aria-pressed', String(b.textContent === text)); };

/* ------------------------------------------------------------------ the steps (what each returns: card.js) */

function namesStep({ changed }) {
  const draft = getDraft();
  const field = (label, placeholder, key, enterkeyhint) => {
    const input = h('input', { class: 'rk-input', type: 'text', attrs: { placeholder, required: true, autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint } });
    input.value = clipChars(draft[key], LIMITS.name);
    limitText(input, LIMITS.name, (text) => { updateDraft({ [key]: text }); changed(); });
    return { key, input, el: h('label', { class: 'rk-field' }, h('span', { class: 'rk-label' }, `${label} `, must()), input) };
  };
  const fields = [field('Their name', 'Tara', 'recipient', 'next'), field('Your name', 'Rohan', 'sender', 'done')];
  return {
    title: 'Whose love story are we playing?',
    body: h('div', { class: 'rk-names' }, fields.map((f) => f.el)),
    foot: () => ({ label: GO, off: fields.some((f) => !f.input.value.trim()) }),
    leave() {
      for (const { key, input } of fields) {
        input.value = cleanName(input.value);
        updateDraft({ [key]: input.value });
      }
    },
  };
}

function momentsStep({ photos, changed }) {
  const field = momentsField({
    slots: photos.slots,
    captions: getDraft().moments,
    onCaption: (i, text) => updateDraft({ moments: getDraft().moments.map((old, n) => (n === i ? text : old)) }),
    onChange: changed,
  });
  return {
    title: 'Your most precious moments',
    sub: 'Three moments you\'d relive: a photo and a caption each.',
    body: field.el,
    foot() {
      const n = field.photos();
      const label = n ? GO : LATER;
      if (!field.captionsOk()) return { label, later: !n, off: true, note: 'Add a caption to every moment.' };
      if (n && n < 3) return { label, off: true, note: 'Add a photo to all 3 moments to continue.' };
      return { label, later: !n, off: photos.slots.some((slot) => slot.busy()) };
    },
    destroy: field.destroy,
  };
}

function songStep({ changed }) {
  const { songUrl, songTitle, songArtist } = getDraft();
  const field = songField({
    song: { url: songUrl, title: songTitle, artist: songArtist },
    onChange(song) {
      updateDraft({ songUrl: song.url, songTitle: song.title, songArtist: song.artist });
      changed();
    },
  });
  return {
    title: `Your song of ${YEAR}`,
    sub: 'The one you two played the most this year.',
    body: field.el,
    foot: () => ({
      empty: { label: LATER, later: true, hint: 'You can add your song after payment' },
      bad: { label: GO, off: true, note: 'Paste a YouTube link.' },
      ok: { label: GO },
    })[field.state()],
    destroy: field.destroy,
  };
}

function letterStep({ changed }) {
  const area = h('textarea', { class: 'rk-letter__area', attrs: { rows: 1, required: true, 'aria-label': 'Your letter' } });
  const count = h('span', { class: 'rk-letter__count' });
  const box = h('span', { class: 'rk-letter' }, area, count);
  area.value = getDraft().letter;

  let ours = [];
  const list = h('div', { class: 'rk-letters' });
  const tones = LETTERS.map(({ tone }, i) => h('button', { type: 'button', text: tone, on: { click: () => showTone(i) } }));
  function showTone(i) {
    light(tones, LETTERS[i].tone);
    ours = LETTERS[i].letters.map((text) => h('button', { class: 'rk-pick is-letter', type: 'button', text, on: { click: () => { area.value = text; write(); } } }));
    light(ours, area.value);
    list.replaceChildren(...ours);
  }
  function paint() {
    box.dataset.text = area.value; // maker.css gives the field the height of this copy
    count.textContent = `${charLength(area.value)}/${LIMITS.letter}`;
    light(ours, area.value);
  }
  function write() {
    paint();
    updateDraft({ letter: area.value });
    changed();
  }
  area.addEventListener('input', () => { noTabs(area); write(); });
  showTone(Math.max(0, LETTERS.findIndex(({ letters }) => letters.includes(area.value))));
  paint();

  return {
    title: 'Words I meant to say',
    sub: `Say what ${YEAR} meant to you.`,
    body: [
      h('label', { class: 'rk-field' }, h('span', { class: 'rk-label' }, 'Your letter ', must()), box),
      h('div', { class: 'rk-ours' },
        h('span', { class: 'rk-label', text: OURS }),
        h('div', { class: 'rk-tones', attrs: { role: 'group', 'aria-label': 'Letter tone' } }, tones),
        list),
    ],
    foot() {
      const ok = area.value.trim() && charLength(area.value) <= LIMITS.letter;
      return { label: GO, off: !ok, note: ok ? '' : `Write or pick a letter (${LIMITS.letter} characters max).` };
    },
  };
}

function rollStep({ photos, changed }) {
  const field = rollField({ roll: photos.roll, onChange: changed });
  return {
    title: 'Moments I never want to forget',
    sub: `Add up to ${LIMITS.roll} photos of how we lived our ${YEAR}.`,
    body: field.el,
    foot: () => (field.count()
      ? { label: GO, off: photos.roll.busy() }
      : { label: LATER, later: true, hint: 'You can add photos after payment' }),
    destroy: field.destroy,
  };
}

function wishesStep({ changed }) {
  let target = 0; // the wish that one of ours goes into: the last one that had the focus
  const wishes = getDraft().wishes.map((wish, i) => {
    const count = h('span', { class: 'rk-wish__count', attrs: { 'aria-hidden': 'true' } });
    const input = h('input', { class: 'rk-input is-small', type: 'text', attrs: { required: true, 'aria-label': `Wish ${i + 1}`, autocomplete: 'off', enterkeyhint: i < 2 ? 'next' : 'done' }, on: { focus: () => aim(i) } });
    const paint = () => { count.textContent = `${charLength(input.value)}/${LIMITS.wish}`; };
    input.value = clipChars(wish, LIMITS.wish);
    paint();
    limitText(input, LIMITS.wish, () => { paint(); save(); });
    return { input, paint, el: h('label', { class: 'rk-wish' }, h('span', { class: 'rk-wish__top' }, h('span', { class: 'rk-label', text: `Wish ${i + 1}` }), count), input) };
  });
  const where = h('p', { class: 'rk-ours__where', attrs: { 'aria-live': 'polite' } });

  function save() {
    updateDraft({ wishes: wishes.map(({ input }) => input.value) });
    changed();
  }
  function aim(i) {
    target = i;
    where.textContent = `It goes into wish ${i + 1}.`;
    wishes.forEach(({ input }, n) => input.classList.toggle('is-target', n === i));
  }
  const pick = (text) => {
    wishes[target].input.value = text;
    wishes[target].paint();
    save();
  };
  aim(0);

  return {
    title: `Wishes for ${NEXT_YEAR}`,
    sub: 'Three wishes they open at the end. Keep ours or make them yours.',
    body: [
      h('div', { class: 'rk-wishes' }, wishes.map((w) => w.el)),
      h('div', { class: 'rk-ours' },
        h('span', { class: 'rk-label', text: OURS }),
        where,
        h('div', { class: 'rk-picks' }, MORE_WISHES.map((text) => h('button', { class: 'rk-pick', type: 'button', text, on: { click: () => pick(text) } })))),
    ],
    foot() {
      const ok = wishes.every(({ input }) => input.value.trim());
      return { label: 'Preview →', off: !ok, note: ok ? '' : 'Fill in all three wishes.' };
    },
  };
}

const STEPS = [namesStep, momentsStep, songStep, letterStep, rollStep, wishesStep];

/** Six small hearts, filled up to the open step. */
function heartsProgress() {
  const hearts = STEPS.map(() => fromHTML(HEART));
  const count = h('p', { class: 'rk-wz__count' });
  const el = h('div', { class: 'rk-wz__progress', attrs: { role: 'img' } }, h('div', { class: 'rk-wz__hearts' }, hearts), count);
  return {
    el,
    show(step, last) {
      hearts.forEach((heart, i) => {
        heart.classList.toggle('is-on', i < step);
        heart.classList.toggle('is-now', i === step - 1);
      });
      count.textContent = `Step ${step} of ${last}`;
      el.setAttribute('aria-label', count.textContent);
    },
  };
}

export function createWizard({ root, photos, onHome, onPreview }) {
  const steps = STEPS.map((step) => ({ changed }) => step({ photos, changed }));
  return createCard({ root, steps, progress: heartsProgress(), onHome, onPreview });
}
