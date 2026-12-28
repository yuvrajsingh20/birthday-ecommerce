/**
 * The fields of the cards' makers. They look like the recaps' (css/recap/maker.css .rk-…); a card's own maker.css
 * says what is different.
 *
 *   textField({ label, optional, hint, value, max, required, small, last, attrs, onText(text) })
 *     one line. hint: what the empty field shows. last: the keyboard's button says "done" instead of "next"
 *     returns { el, input, set(text) }
 *   areaField({ label, optional, hint, value, max, lines, onText(text) })
 *     several lines, as high as its text (at least `lines`), with a counter. Returns the same
 *   picksField({ label, options, value, chips, onPick(text) })
 *     texts of ours to tap: one below the other, or small ones side by side (chips)
 *     returns { el, mark(text) }: which one is in the field now
 *   photosField({ photos, name, ask, included, hints, captionMax, beside, onChange() })
 *     several photos, in a grid, or with hints in rows with a caption each. hints: what an empty caption shows.
 *     beside: something else next to each photo, (localId) => ({ el, paint(photo, number) })
 *     returns { el, count() uploaded or uploading, destroy() }
 *   photoField({ photos, name, label, tall, onChange() })
 *     a place for one photo. label: what it is a photo of, for screen readers
 *     returns { el, has(), destroy() }
 *
 * photos is createCardPhotos() (photos.js), name one of its fields.
 */
import { h, fromHTML, charLength, clipChars } from '../../core/dom.js';
import { icon } from '../../core/ui.js';
import { limitText, rollField } from '../../recap/fields.js';

const CAPTION_MAX = 60; // the server's limit
const UPLOAD_FAILED = 'Couldn\'t upload. Tap the photo to try again.';
const CAMERA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.4 8h3.4l1.5-2.3c.3-.5.7-.7 1.2-.7h3c.5 0 .9.2 1.2.7L16.2 8h3.4A1.4 1.4 0 0121 9.4v8.2a1.4 1.4 0 01-1.4 1.4H4.4A1.4 1.4 0 013 17.6V9.4A1.4 1.4 0 014.4 8z"/><circle cx="12" cy="13.2" r="3.5"/><path d="M19 3.2v4M17 5.2h4"/></svg>';

const labelOf = (label, optional) => h('span', { class: 'rk-label' }, label, optional ? h('i', { class: 'ck-optional', text: 'optional' }) : null);

export function textField({ label, optional = false, hint = '', value = '', max, required = false, small = false, last = false, attrs = {}, onText = () => {} }) {
  const input = h('input', { class: ['rk-input', small && 'is-small'], type: 'text', attrs: { placeholder: hint, required, autocomplete: 'off', enterkeyhint: last ? 'done' : 'next', ...attrs } });
  input.value = clipChars(value, max);
  limitText(input, max, onText);
  return {
    el: h('label', { class: 'rk-field' }, labelOf(label, optional), input),
    input,
    set(text) { input.value = clipChars(text, max); onText(input.value); },
  };
}

export function areaField({ label, optional = false, hint = '', value = '', max, lines = 3, onText = () => {} }) {
  const area = h('textarea', { class: 'rk-letter__area', attrs: { rows: 1, placeholder: hint } });
  area.style.minHeight = `${lines * 22 + 50}px`;
  const box = h('span', { class: 'rk-letter' }, area);
  const count = h('span', { class: 'rk-letter__count', attrs: { 'aria-hidden': 'true' } });
  box.append(count);
  const paint = () => {
    box.dataset.text = area.value; // the box is as high as this copy (css/recap/maker.css .rk-letter)
    count.textContent = `${charLength(area.value)}/${max}`;
  };
  const write = (text) => { paint(); onText(text); };
  area.value = clipChars(value, max);
  limitText(area, max, () => write(area.value));
  paint();
  return {
    el: h('label', { class: 'rk-field' }, labelOf(label, optional), box),
    input: area,
    set(text) { area.value = clipChars(text, max); write(area.value); },
  };
}

export function picksField({ label, options, value = '', chips = false, onPick = () => {} }) {
  const buttons = options.map((text) => h('button', { class: chips ? 'rk-chip' : 'rk-pick', type: 'button', text, on: { click: () => { onPick(text); } } }));
  const mark = (text) => { for (const button of buttons) button.setAttribute('aria-pressed', String(button.textContent === text.trim())); };
  mark(value);
  return {
    el: h('div', { class: 'rk-ours', attrs: { role: 'group', 'aria-label': label } },
      h('span', { class: 'rk-label', text: label }),
      h('div', { class: chips ? 'rk-chips' : 'rk-letters' }, buttons)),
    mark,
  };
}

export function photosField({ photos, name = 'roll', ask = 'Choose your photos, or drop them here', included = 'Added', hints = null, captionMax = CAPTION_MAX, beside = null, onChange = () => {} }) {
  const roll = photos.field(name);
  const max = photos.room(name);
  function captionOf(localId) {
    const { caption } = roll.items.find((photo) => photo.localId === localId);
    const input = h('input', { class: 'rk-input is-small', type: 'text', attrs: { autocomplete: 'off', enterkeyhint: 'next' } });
    input.value = clipChars(caption, captionMax);
    limitText(input, captionMax, (text) => {
      roll.setCaption(localId, text); // kept with the photo, so it may still be on its way up
      onChange();
    });
    return {
      el: h('label', { class: 'ck-caption' }, h('span', { class: 'ck-caption__label' }, 'Caption', h('i', { class: 'ck-optional', text: 'optional' })), input),
      // The text itself is never painted again: that would move the cursor of whoever is typing it.
      paint(photo, n) {
        input.placeholder = hints[(n - 1) % hints.length];
        input.setAttribute('aria-label', `Caption for photo ${n}, optional`);
      },
    };
  }
  return rollField({ roll, max, ask, included, beside: beside || (hints ? captionOf : null), onChange });
}

export function photoField({ photos, name, label, tall = false, onChange = () => {} }) {
  const slot = photos.field(name);
  const file = h('input', { class: 'rk-tile__file', type: 'file', attrs: { accept: 'image/*', 'aria-label': label } });
  const add = h('span', { class: 'rk-tile__add' }, fromHTML(CAMERA), 'Add photo');
  const picture = h('img', { attrs: { alt: '' } });
  const remove = h('button', { class: 'rk-tile__x', type: 'button', attrs: { 'aria-label': `Remove: ${label}` } }, icon('close'));
  const tile = h('div', { class: ['rk-tile', tall && 'is-tall'] }, file, h('span', { class: 'rk-tile__face' }, add, picture), remove);
  const failed = h('p', { class: 'rk-failed', text: UPLOAD_FAILED, attrs: { role: 'alert' } });

  function paint() {
    const [photo] = slot.items;
    add.hidden = Boolean(photo);
    picture.hidden = !photo || !photo.preview;
    if (photo && photo.preview && picture.getAttribute('src') !== photo.preview) picture.src = photo.preview;
    remove.hidden = !photo;
    failed.hidden = !photo || photo.status !== 'error';
    tile.classList.toggle('is-busy', Boolean(photo) && (photo.status === 'processing' || photo.status === 'uploading'));
    tile.classList.toggle('has-photo', Boolean(photo));
  }

  /** A new photo takes the old one's place. The old one comes back if the new file is no good. */
  async function take(files) {
    if (!files.length) return;
    const saved = slot.toDraft();
    if (slot.items[0]) slot.remove(slot.items[0].localId);
    await slot.addFiles(files);
    if (saved.length && !slot.items.length) slot.restore(saved);
  }

  file.addEventListener('click', (e) => {
    const [photo] = slot.items;
    if (!photo || photo.status !== 'error') return;
    e.preventDefault(); // try the same photo again instead of asking for one
    slot.retry(photo.localId);
  });
  file.addEventListener('change', () => {
    const files = [...file.files].slice(0, 1);
    file.value = ''; // so the same file can be chosen again
    take(files);
  });
  remove.addEventListener('click', () => {
    if (slot.items[0]) slot.remove(slot.items[0].localId);
    file.focus({ preventScroll: true });
  });

  paint();
  // An update with an item is only upload progress.
  const stop = slot.subscribe((items, item) => { if (!item) { paint(); onChange(); } });
  return {
    el: h('div', { class: ['ck-photo', tall && 'is-tall'] }, tile, failed),
    has: () => slot.items.some((photo) => photo.status !== 'error'),
    destroy: stop,
  };
}
