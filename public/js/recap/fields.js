/**
 * The recap makers' bigger fields: the three moments, the song and the photos for the roll. The six
 * steps and the edit page after payment show the same ones, and the mixtape uses them too.
 *
 *   momentsField({ slots, captions, moments, max, onCaption(i, text), onChange() })
 *     moments  [{ label, options, hint }] what each one is called, the captions it offers and what an
 *              empty field shows; max: the longest caption
 *     returns { el, photos() 0..3 uploaded or uploading, captionsOk(), destroy() }
 *   songField({ song: { url, title, artist }, onChange(song, state) })
 *     returns { el, state() 'empty' | 'bad' | 'ok', song(), destroy() }
 *   rollField({ roll, max, ask, included, beside, onChange() })
 *     max      how many photos fit; ask, included: the words on the drop zone and on a photo
 *     beside   (localId) => { el, paint(photo, number) }: something next to each photo, in a list of rows
 *     returns { el, count() uploaded or uploading, destroy() }
 *   limitText(input, max, onText)   keeps a one-line field to `max` characters
 *
 * slots and roll are the photo managers of createRecapPhotos (photos.js).
 */
import { h, fromHTML, charLength, clipChars, debounce } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { youtubeWatchUrl } from '../core/youtube.js';
import { LIMITS, MOMENTS } from './copy.js';

const UPLOAD_FAILED = 'Couldn\'t upload. Tap the photo to try again.';
const SONG_MAX = 80; // the server's limit for a title or an artist
const ACCEPT = 'image/*';

const drawing = (body, width) => fromHTML(`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`);
const CAMERA = '<path d="M4.4 8h3.4l1.5-2.3c.3-.5.7-.7 1.2-.7h3c.5 0 .9.2 1.2.7L16.2 8h3.4A1.4 1.4 0 0121 9.4v8.2a1.4 1.4 0 01-1.4 1.4H4.4A1.4 1.4 0 013 17.6V9.4A1.4 1.4 0 014.4 8z"/><circle cx="12" cy="13.2" r="3.5"/><path d="M19 3.2v4M17 5.2h4"/>';
const PICTURE = '<path d="M12.6 3H5.2A2.2 2.2 0 003 5.2v13.6A2.2 2.2 0 005.2 21h13.6a2.2 2.2 0 002.2-2.2v-7.3"/><circle cx="9" cy="9" r="2"/><path d="M6 21l8.7-8.7a2.5 2.5 0 013.5 0L21 15"/><path d="M19 2v6M16 5h6"/>';
const NOTE = '<path d="M9.5 17.5V6.2l8-1.7v11"/><circle cx="7" cy="17.5" r="2.5"/><circle cx="15" cy="15.5" r="2.5"/>';
const AGAIN = '<path d="M19.5 12a7.5 7.5 0 11-2.4-5.5"/><path d="M19.7 3.2v4.3h-4.3"/>';

const isUploading = (photo) => photo.status === 'processing' || photo.status === 'uploading';
const hasFailed = (photo) => photo.status === 'error';

/** A pasted tab becomes a space: the server takes tabs out, and the words beside one would run together. */
export function noTabs(input) {
  if (!input.value.includes('\t')) return;
  const at = input.selectionEnd;
  input.value = input.value.replaceAll('\t', ' ');
  input.setSelectionRange(at, at);
}

/**
 * Counts as people do: an emoji, or a Hindi letter with its marks, is one character. What doesn't fit
 * is cut where it was typed, not off the end of the text. A word the keyboard is still composing is
 * left alone until it is finished.
 */
export function limitText(input, max, onText) {
  input.maxLength = max * 16; // only against a whole page being pasted: one emoji can be 14 long
  const read = () => {
    noTabs(input);
    const { value } = input;
    if (charLength(value) > max) {
      const after = value.slice(input.selectionEnd);
      const before = clipChars(value.slice(0, input.selectionEnd), max - charLength(after));
      input.value = clipChars(before + after, max);
      input.setSelectionRange(before.length, before.length);
    }
    onText(input.value);
  };
  input.addEventListener('input', (e) => { if (e.isComposing) onText(clipChars(input.value, max)); else read(); });
  input.addEventListener('compositionend', read);
}

/* ------------------------------------------------------------------ the three moments */
function momentBox({ label, options, hint = 'Add a caption' }, { slot, caption, max, onCaption, onChange }) {
  const file = h('input', { class: 'rk-tile__file', type: 'file', attrs: { accept: ACCEPT, 'aria-label': `Photo for ${label}` } });
  const add = h('span', { class: 'rk-tile__add' }, drawing(CAMERA, 1.8), 'Add photo');
  const picture = h('img', { attrs: { alt: '' } });
  const remove = h('button', { class: 'rk-tile__x', type: 'button', attrs: { 'aria-label': `Remove photo for ${label}` } }, icon('close'));
  const tile = h('div', { class: 'rk-tile' }, file, h('span', { class: 'rk-tile__face' }, add, picture), remove);
  const input = h('input', { class: 'rk-input is-small', type: 'text', attrs: { placeholder: hint, 'aria-label': `Caption for ${label}`, autocomplete: 'off', enterkeyhint: 'next' } });
  const chips = options.map((text) => h('button', { class: 'rk-chip', type: 'button', text, on: { click: () => { input.value = text; write(text); } } }));
  const failed = h('p', { class: 'rk-failed', text: UPLOAD_FAILED, attrs: { role: 'alert' } });
  const el = h('div', { class: 'rk-moment' },
    tile,
    h('label', { class: 'rk-moment__text' }, h('span', { class: 'rk-moment__label', text: label }), input),
    h('div', { class: 'rk-moment__more' }, h('div', { class: 'rk-chips' }, chips), failed));

  function mark(text) {
    for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.textContent === text.trim()));
  }
  function write(text) {
    mark(text);
    onCaption(text);
  }

  function paint() {
    const [photo] = slot.items;
    add.hidden = Boolean(photo);
    picture.hidden = !photo || !photo.preview;
    if (photo && photo.preview && picture.getAttribute('src') !== photo.preview) picture.src = photo.preview;
    remove.hidden = !photo;
    failed.hidden = !photo || !hasFailed(photo);
    tile.classList.toggle('is-busy', Boolean(photo) && isUploading(photo));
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
    if (!photo || !hasFailed(photo)) return;
    e.preventDefault(); // try the same photo again instead of asking for one
    slot.retry(photo.localId);
  });
  file.addEventListener('change', () => {
    const files = [...file.files];
    file.value = ''; // so the same file can be chosen again
    take(files);
  });
  remove.addEventListener('click', () => {
    if (slot.items[0]) slot.remove(slot.items[0].localId);
    file.focus({ preventScroll: true });
  });

  input.value = clipChars(caption, max);
  limitText(input, max, write);
  mark(input.value);
  paint();
  // An update with an item is only upload progress.
  const stop = slot.subscribe((items, item) => { if (!item) { paint(); onChange(); } });

  return { el, stop, hasPhoto: () => slot.items.some((photo) => !hasFailed(photo)) };
}

export function momentsField({ slots, captions = [], moments = MOMENTS, max = LIMITS.caption, onCaption = () => {}, onChange = () => {} }) {
  const texts = moments.map((_, i) => String(captions[i] || ''));
  const boxes = moments.map((moment, i) => momentBox(moment, {
    slot: slots[i],
    caption: texts[i],
    max,
    onCaption(text) { texts[i] = text; onCaption(i, text); onChange(); },
    onChange,
  }));
  return {
    el: h('div', { class: 'rk-moments' }, boxes.map((box) => box.el)),
    photos: () => boxes.filter((box) => box.hasPhoto()).length,
    captionsOk: () => texts.every((text) => text.trim()),
    destroy() { for (const box of boxes) box.stop(); },
  };
}

/* ------------------------------------------------------------------ the song */
/** Links are pasted without https:// too ("youtu.be/…", as the field shows). */
const songLink = (text) => youtubeWatchUrl(text) || youtubeWatchUrl(`https://${text}`);

export function songField({ song, onChange = () => {} }) {
  const now = { url: '', title: '', artist: '', ...song };
  let state = now.url ? 'ok' : 'empty';
  let asking = null; // the title's request, while it runs
  let shown = ''; // the link the picture belongs to

  const input = h('input', { class: 'rk-input', type: 'text', attrs: { placeholder: 'youtu.be/…', maxlength: 200, inputmode: 'url', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' } });
  const bad = h('p', { class: 'rk-song__bad', text: 'That isn\'t a YouTube link. Open the song on YouTube, tap Share, copy the link and paste it here.' });
  const picture = h('img', { attrs: { alt: '' } });
  const title = h('b', { class: 'rk-song__title' });
  const artist = h('span', { class: 'rk-song__artist' });
  const card = h('div', { class: 'rk-song__card' },
    h('span', { class: 'rk-song__art' }, drawing(NOTE, 1.8), picture),
    h('div', { class: 'rk-song__text' }, title, artist, h('i', { class: 'rk-song__added', text: 'Song added ✓ It plays on their card.' })));
  const el = h('div', { class: 'rk-song' },
    h('label', { class: 'rk-field' }, h('span', { class: 'rk-label', text: 'Paste the song link (YouTube)' }), input),
    h('div', { attrs: { 'aria-live': 'polite' } }, bad, card));

  // The drawn note stays when there is no picture. A deleted video still sends one: 120 px wide and grey.
  picture.addEventListener('load', () => { picture.hidden = picture.naturalWidth <= 120; });
  picture.addEventListener('error', () => { picture.hidden = true; });

  function paint() {
    bad.hidden = state !== 'bad';
    card.hidden = state !== 'ok';
    input.setAttribute('aria-invalid', String(state === 'bad'));
    title.textContent = now.title || 'Your song';
    artist.textContent = now.artist;
    if (!now.url || now.url === shown) return;
    shown = now.url;
    picture.hidden = true;
    picture.src = `https://i.ytimg.com/vi/${new URL(shown).searchParams.get('v')}/hqdefault.jpg`;
  }

  const findTitle = debounce(async (url) => {
    asking = new AbortController();
    let found = {};
    try {
      const res = await fetch(`/api/song-meta?url=${encodeURIComponent(url)}`, { signal: asking.signal });
      if (res.ok) found = await res.json();
    } catch { /* no title: the card says "Your song" */ }
    if (url !== now.url) return; // another link was pasted meanwhile
    const clean = (text) => clipChars(typeof text === 'string' ? text.trim() : '', SONG_MAX);
    const heard = { title: clean(found.title), artist: clean(found.artist) };
    if (!heard.title && !heard.artist) return;
    Object.assign(now, heard);
    paint();
    onChange({ ...now }, state);
  }, 400);
  const stopAsking = () => {
    findTitle.cancel();
    if (asking) asking.abort();
  };

  input.addEventListener('input', () => {
    const text = input.value.trim();
    const url = (text && songLink(text)) || '';
    state = url ? 'ok' : text ? 'bad' : 'empty';
    if (url !== now.url) { // the same song keeps its title
      stopAsking();
      Object.assign(now, { url, title: '', artist: '' });
      if (url) findTitle(url);
    }
    paint();
    onChange({ ...now }, state);
  });

  input.value = now.url;
  paint();
  if (now.url && !now.title) findTitle(now.url);

  return {
    el,
    state: () => state,
    song: () => ({ ...now }),
    destroy() {
      stopAsking();
      now.url = ''; // an answer that is already on its way has nowhere to go
    },
  };
}

/* ------------------------------------------------------------------ the photos of the roll */
const ASK = 'Choose your photos, or just drop them here';

export function rollField({ roll, max = LIMITS.roll, ask = ASK, included = '♥ Included', beside = null, onChange = () => {} }) {
  const file = h('input', { type: 'file', attrs: { accept: ACCEPT, multiple: true, hidden: true } });
  const drop = h('button', { class: 'rk-drop', type: 'button', on: { click: () => file.click() } },
    drawing(PICTURE, 2),
    h('span', { class: 'rk-drop__ask', text: ask }),
    h('span', { class: 'rk-drop__small', text: `Works with JPG/PNG/WebP\u00a0· ${max} max\u00a0· we handle the file size` })); // no line starts with a dot
  const grid = h('ul', { class: ['rk-shots', beside && 'is-rows'] });
  const added = h('p', { class: 'rk-roll__added' });
  const failed = h('p', { class: 'rk-failed', text: UPLOAD_FAILED, attrs: { role: 'alert' } });
  const list = h('div', { class: 'rk-roll__list' }, grid, added, failed);
  const el = h('div', { class: 'rk-roll' }, drop, file, list);
  const shots = new Map(); // localId -> its tile, so a photo's picture isn't loaded twice

  const count = () => roll.items.filter((photo) => !hasFailed(photo)).length;
  let removedAt = -Infinity;

  function makeShot(localId) {
    const picture = h('img');
    const number = h('span', { class: 'rk-shot__n', attrs: { 'aria-hidden': 'true' } });
    const remove = h('button', { class: 'rk-shot__x', type: 'button' }, icon('close'));
    const again = h('button', { class: 'rk-shot__again', type: 'button', on: { click: () => roll.retry(localId) } }, drawing(AGAIN, 2));
    const shot = h(beside ? 'div' : 'li', { class: 'rk-shot' }, picture, again, number, h('span', { class: 'rk-shot__in', text: included }), remove);
    const more = beside && beside(localId);
    const row = more ? h('li', { class: 'rk-shots__row' }, shot, more.el) : shot;
    remove.addEventListener('click', (e) => {
      if (e.timeStamp - removedAt < 400) return; // a double tap: the next photo has moved under the finger
      removedAt = e.timeStamp;
      const at = [...grid.children].indexOf(row);
      roll.remove(localId);
      const next = grid.children[Math.min(at, grid.children.length - 1)];
      (next ? next.querySelector('.rk-shot__x') : drop).focus({ preventScroll: true });
    });
    return {
      el: row,
      paint(photo, n) {
        if (photo.preview && picture.getAttribute('src') !== photo.preview) picture.src = photo.preview;
        picture.hidden = !photo.preview;
        picture.alt = `Photo ${n}`;
        number.textContent = String(n);
        remove.setAttribute('aria-label', `Remove photo ${n}`);
        again.setAttribute('aria-label', `Try photo ${n} again`);
        shot.classList.toggle('is-busy', isUploading(photo));
        shot.classList.toggle('is-failed', hasFailed(photo));
        if (more) more.paint(photo, n);
      },
    };
  }

  function paint() {
    const { items } = roll;
    for (const [localId, shot] of shots) {
      if (items.some((photo) => photo.localId === localId)) continue;
      shot.el.remove();
      shots.delete(localId);
    }
    items.forEach((photo, i) => {
      if (!shots.has(photo.localId)) shots.set(photo.localId, makeShot(photo.localId));
      const shot = shots.get(photo.localId);
      shot.paint(photo, i + 1);
      if (grid.children[i] !== shot.el) grid.insertBefore(shot.el, grid.children[i] || null);
    });
    added.textContent = `${count()}/${max} added`;
    failed.hidden = !roll.failed();
    list.hidden = !items.length;
    drop.hidden = items.length >= max;
  }

  // One batch after the other: how many still fit is only known once the last one is in the list.
  let adding = Promise.resolve();
  const add = (files) => { adding = adding.then(() => roll.addFiles(files)); };

  file.addEventListener('change', () => {
    const files = [...file.files];
    file.value = '';
    add(files);
  });

  const dragsFiles = (e) => Boolean(e.dataTransfer) && [...e.dataTransfer.types].includes('Files');
  el.addEventListener('dragover', (e) => {
    if (!dragsFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    drop.classList.add('is-over');
  });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) drop.classList.remove('is-over'); });
  el.addEventListener('drop', (e) => {
    if (!dragsFiles(e)) return;
    e.preventDefault();
    drop.classList.remove('is-over');
    add([...e.dataTransfer.files]);
  });

  paint();
  const stop = roll.subscribe((items, item) => { if (!item) { paint(); onChange(); } });
  return { el, count, destroy: stop };
}
