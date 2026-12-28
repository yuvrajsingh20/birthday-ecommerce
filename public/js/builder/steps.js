/**
 * The six wizard steps. Each factory returns
 *   { el, isValid(): boolean, validate(): boolean (shows errors), focus(), destroy() }.
 * They read/write the draft through core/store.js; the controller (main.js) handles navigation.
 */
import { h, fromHTML, clipChars, charLength, cleanName, vibrate, toAsciiDigits } from '../core/dom.js';
import { t, onLangChange, getLang } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast } from '../core/ui.js';
import { getDraft, updateDraft, CAKES } from '../core/store.js';
import { MAX_PHOTOS } from '../core/limits.js';
import { isCard, isChristmas, isRecap, giftName, TREES } from '../core/occasion.js';
import { youtubeWatchUrl } from '../core/youtube.js';
import { cakeThumb } from '../art/cakes.js';
import { treeThumb } from '../art/trees.js';

export const LIMITS = { name: 30, reason: 50, moment: 80, wish: 50, song: 80, letter: 500, letterMin: 10, hint: 60, ageMin: 1, ageMax: 120 };
// Limits count characters as people see them (clipChars). maxlength counts UTF-16 units, so it is
// only a loose safety cap: at 1x it cut Hindi text early (a conjunct is 3-4 units, an emoji 2-11),
// e.g. a Hindi letter stopped at ~330 of 500 and names were cut mid-letter or mid-emoji.
const unitCap = (n) => String(n * 4);

export function firstName(name) {
  const s = cleanName(name);
  return isChristmas() || isRecap() || isCard() ? giftName(s) : s.split(' ')[0] || s;
}

/* ------------------------------------------------------------------ small builders */
function field({ label, optional, control, error }) {
  const lab = h('label', { class: 'field-label' }, h('span', { text: label }), optional ? h('small', { text: optional }) : null);
  const err = h('p', { class: 'field-error', attrs: { role: 'alert' } });
  err.hidden = true;
  const wrap = h('div', { class: 'field' }, lab, control, err);
  if (control.id) lab.setAttribute('for', control.id);
  let errFn = null;
  /** msg: '' clears; a function (() => t(key)) keeps the error in the current language. */
  wrap.setError = (msg) => {
    errFn = typeof msg === 'function' ? msg : msg ? () => msg : null;
    const text = errFn ? errFn() : '';
    wrap.classList.toggle('is-invalid', !!text);
    err.textContent = text;
    err.hidden = !text;
    control.setAttribute('aria-invalid', text ? 'true' : 'false');
    if (text) {
      wrap.classList.remove('shake');
      void wrap.offsetWidth;
      wrap.classList.add('shake');
    }
  };
  wrap.refreshError = () => { if (errFn) err.textContent = errFn(); };
  wrap.setLabel = (text, opt) => {
    lab.firstChild.textContent = text;
    if (lab.querySelector('small')) lab.querySelector('small').textContent = opt || '';
  };
  void error;
  return wrap;
}

let uidSeq = 0;
const nextId = (p) => `${p}-${++uidSeq}`;

function langBinder() {
  const offs = [];
  return {
    on(fn) { fn(); offs.push(onLangChange(fn)); },
    off() { offs.splice(0).forEach((o) => o()); },
  };
}

/* ------------------------------------------------------------------ step 1: the star */
export function stepStar() {
  const d = getDraft();
  const L = langBinder();
  const name = h('input', { class: 'field-input', id: nextId('to'), type: 'text', attrs: { maxlength: unitCap(LIMITS.name), autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'next', spellcheck: 'false' } });
  const from = h('input', { class: 'field-input', id: nextId('from'), type: 'text', attrs: { maxlength: unitCap(LIMITS.name), autocomplete: 'given-name', autocapitalize: 'words', enterkeyhint: 'next', spellcheck: 'false' } });
  const age = h('input', { class: 'field-input', id: nextId('age'), type: 'text', attrs: { inputmode: 'numeric', pattern: '[0-9]*', maxlength: '3', autocomplete: 'off', enterkeyhint: 'done' } });
  name.value = d.recipient;
  from.value = d.sender;
  age.value = d.age;

  const fName = field({ label: '', control: name });
  const fFrom = field({ label: '', control: from });
  const fAge = field({ label: '', optional: ' ', control: age });
  fAge.classList.add('age-field');
  const withAge = !isChristmas() && !isRecap(); // nobody turns an age at Christmas or in a recap
  const el = h('div', { class: 'es-step' }, fName, fFrom, withAge ? fAge : null);
  if (!withAge) from.setAttribute('enterkeyhint', 'done');

  L.on(() => {
    fName.setLabel(t('s1.name'));
    fFrom.setLabel(t('s1.from'));
    fAge.setLabel(t('s1.age'), t('s1.ageOptional'));
    [fName, fFrom, fAge].forEach((f) => f.refreshError());
    name.placeholder = t('s1.namePh');
    from.placeholder = t('s1.fromPh');
    age.placeholder = t('s1.agePh');
  });

  const ageOk = () => {
    if (!withAge || !age.value) return true;
    const n = Number(age.value);
    return Number.isInteger(n) && n >= LIMITS.ageMin && n <= LIMITS.ageMax;
  };

  const clipped = (input) => {
    const v = clipChars(input.value, LIMITS.name);
    if (v !== input.value) input.value = v;
    return v;
  };
  name.addEventListener('input', () => { fName.setError(''); updateDraft({ recipient: clipped(name) }); });
  from.addEventListener('input', () => { fFrom.setError(''); updateDraft({ sender: clipped(from) }); });
  age.addEventListener('input', () => {
    const digits = toAsciiDigits(age.value).replace(/\D/g, '').slice(0, 3).replace(/^0+/, '');
    if (digits !== age.value) age.value = digits;
    fAge.setError('');
    updateDraft({ age: digits });
  });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); from.focus(); } });
  from.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (withAge) age.focus(); else from.blur(); } });

  return {
    el,
    isValid: () => Boolean(cleanName(name.value) && cleanName(from.value) && ageOk()),
    validate() {
      let first = null;
      if (!cleanName(name.value)) { fName.setError(() => t('s1.errName')); first = first || name; }
      if (!cleanName(from.value)) { fFrom.setError(() => t('s1.errFrom')); first = first || from; }
      if (!ageOk()) { fAge.setError(() => t('s1.errAge')); first = first || age; }
      if (first) { first.focus(); return false; }
      updateDraft({ recipient: cleanName(name.value), sender: cleanName(from.value) });
      return true;
    },
    focus: () => { if (window.matchMedia('(min-width: 768px)').matches) name.focus({ preventScroll: true }); },
    destroy: () => L.off(),
    enterSubmits: [age],
  };
}

/* ------------------------------------------------------------------ step 2: the cake, or the tree */
export const stepCake = (opts) => stepPick({ ...opts, field: 'cake', options: CAKES, thumb: cakeThumb });
export const stepTree = (opts) => stepPick({ ...opts, field: 'tree', options: TREES, thumb: treeThumb });

/** One choice out of a few cards. `field` is the draft's key and the prefix of the cards' strings. */
function stepPick({ onChange, field, options, thumb }) {
  const L = langBinder();
  const cards = options.map((option) => {
    const nameEl = h('span', { class: 'cake-name' });
    const descEl = h('span', { class: 'cake-desc' });
    const card = h('button', {
      class: 'cake-card',
      type: 'button',
      attrs: { role: 'radio', 'aria-checked': 'false' },
      dataset: { [field]: option },
    },
    h('span', { class: 'cake-thumb' }, fromHTML(thumb(option))),
    h('span', {}, nameEl, descEl),
    h('span', { class: 'cake-check' }, icon('check')));
    card.nameEl = nameEl;
    card.descEl = descEl;
    return card;
  });
  const group = h('div', { class: 'cake-list', attrs: { role: 'radiogroup' } }, cards);
  const el = h('div', { class: 'es-step' }, group);

  function paint() {
    const sel = getDraft()[field];
    cards.forEach((c) => {
      const on = c.dataset[field] === sel;
      c.classList.toggle('is-selected', on);
      c.setAttribute('aria-checked', String(on));
      c.tabIndex = on || (!sel && c === cards[0]) ? 0 : -1;
    });
  }
  L.on(() => {
    cards.forEach((c) => {
      c.nameEl.textContent = t(`${field}.${c.dataset[field]}`);
      c.descEl.textContent = t(`${field}.${c.dataset[field]}.d`);
    });
    group.setAttribute('aria-label', t('s2.title'));
  });
  paint();

  function choose(card) {
    updateDraft({ [field]: card.dataset[field] });
    audio.sfx('tap');
    vibrate(12);
    paint();
    if (onChange) onChange();
  }
  cards.forEach((c, i) => {
    c.addEventListener('click', () => choose(c));
    c.addEventListener('keydown', (e) => {
      const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      const next = cards[(i + dir + cards.length) % cards.length];
      next.focus();
      choose(next);
    });
  });

  return {
    el,
    isValid: () => options.includes(getDraft()[field]),
    validate() {
      if (options.includes(getDraft()[field])) return true;
      toast(t('s2.err'));
      group.classList.remove('shake');
      void group.offsetWidth;
      group.classList.add('shake');
      return false;
    },
    focus: () => {},
    destroy: () => L.off(),
  };
}

/* ------------------------------------------------------------------ step 3: balloons or lights (reasons) */
const BALLOON_ICON = '<svg viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c4.4 0 7.5 3.6 7.5 8 0 5-3.9 8.8-7.5 8.8S4.5 15.5 4.5 10.5c0-4.4 3.1-8 7.5-8z"/><path d="M10.8 19.2l1.2 1.8 1.2-1.8"/><path d="M12 21c-1.5 2.2 1.5 3.2 0 5.5"/></svg>';
const BULB_ICON = '<svg viewBox="0 0 24 28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.5Q12 8.5 21.5 4.5"/><rect x="9" y="6.8" width="6" height="4.4" rx="1.2"/><path d="M9.3 11.2C7 12.9 6 15 6 17.2c0 3.6 2.7 6.3 6 9.3 3.3-3 6-5.7 6-9.3 0-2.2-1-4.3-3.3-6"/><path d="M9.2 17.2c0-1.3.5-2.3 1.4-3.1"/></svg>';

export function stepBalloons({ onChange } = {}) {
  const L = langBinder();
  const d = getDraft();
  const rows = d.reasons.map((value, i) => {
    const input = h('input', { class: 'field-input', type: 'text', attrs: { maxlength: unitCap(LIMITS.reason), autocomplete: 'off', enterkeyhint: i < 4 ? 'next' : 'done' } });
    input.value = value;
    const counter = h('span', { class: 'counter', attrs: { 'aria-hidden': 'true' } });
    const row = h('div', { class: 'reason-row', dataset: { row: String(i) } }, fromHTML(isChristmas() ? BULB_ICON : BALLOON_ICON), input, counter);
    row.firstChild.classList.add('reason-dot');
    row.input = input;
    row.counter = counter;
    return row;
  });
  const list = h('div', { class: 'reason-list' }, rows);
  const sparkTitle = h('p', { class: 'spark-title' });
  const chips = [1, 2, 3, 4, 5, 6].map((n) => {
    const text = h('span');
    const chip = h('button', { class: 'chip', type: 'button', dataset: { n: String(n) } }, h('span', { class: 'chip-plus', text: '+', attrs: { 'aria-hidden': 'true' } }), text);
    chip.textEl = text;
    return chip;
  });
  const grid = h('div', { class: 'chip-grid' }, chips);
  const el = h('div', { class: 'es-step' }, list, sparkTitle, grid);

  function paintRow(row) {
    const n = charLength(row.input.value);
    row.counter.textContent = `${n}/${LIMITS.reason}`;
    row.counter.classList.toggle('is-warn', n >= LIMITS.reason - 5);
    row.classList.toggle('is-filled', row.input.value.trim().length > 0);
  }
  function paintChips() {
    const values = rows.map((r) => r.input.value.trim());
    chips.forEach((c) => {
      const used = values.includes(c.textEl.textContent.trim());
      c.classList.toggle('is-used', used);
      c.disabled = used;
      c.setAttribute('aria-pressed', String(used));
    });
  }
  function save() {
    updateDraft({ reasons: rows.map((r) => r.input.value) });
    if (onChange) onChange();
  }

  rows.forEach((row, i) => {
    paintRow(row);
    row.input.addEventListener('input', () => {
      const clipped = clipChars(row.input.value, LIMITS.reason);
      if (clipped !== row.input.value) row.input.value = clipped;
      paintRow(row);
      paintChips();
      save();
    });
    row.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && rows[i + 1]) { e.preventDefault(); rows[i + 1].input.focus(); }
    });
  });
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const empty = rows.find((r) => !r.input.value.trim());
      if (!empty) { toast(t('s3.full')); return; }
      empty.input.value = clipChars(chip.textEl.textContent, LIMITS.reason);
      paintRow(empty);
      paintChips();
      save();
      audio.sfx('tap');
      vibrate(10);
      empty.classList.add('shake');
      setTimeout(() => empty.classList.remove('shake'), 450);
    });
  });

  L.on(() => {
    rows.forEach((r, i) => {
      r.input.placeholder = t(`s3.ph${i + 1}`);
      r.input.setAttribute('aria-label', t('s3.rowAria', { n: i + 1 }));
    });
    sparkTitle.textContent = t('s3.spark');
    chips.forEach((c) => { c.textEl.textContent = t(`s3.chip${c.dataset.n}`); });
    paintChips();
  });

  let skipArmedUntil = 0;
  return {
    el,
    isValid: () => true,
    validate() {
      const filled = rows.some((r) => r.input.value.trim());
      if (filled) return true;
      if (Date.now() < skipArmedUntil) return true;
      skipArmedUntil = Date.now() + 4000;
      toast(t('s3.skip'), { ms: 4000 });
      return false;
    },
    focus: () => {},
    destroy: () => L.off(),
  };
}

/* ------------------------------------------------------------------ recap step 2: three moments */
export function stepMoments({ onChange } = {}) {
  const L = langBinder();
  const d = getDraft();
  const rows = (d.moments || ['', '', '']).map((value, i) => {
    const input = h('input', { class: 'field-input', type: 'text', attrs: { maxlength: unitCap(LIMITS.moment), autocomplete: 'off', enterkeyhint: i < 2 ? 'next' : 'done' } });
    input.value = value;
    const row = field({ label: '', control: input });
    row.input = input;
    return row;
  });
  const el = h('div', { class: 'es-step' }, rows);
  const save = () => {
    updateDraft({ moments: rows.map((r) => r.input.value) });
    if (onChange) onChange();
  };
  rows.forEach((row, i) => {
    row.input.addEventListener('input', () => {
      const clipped = clipChars(row.input.value, LIMITS.moment);
      if (clipped !== row.input.value) row.input.value = clipped;
      row.setError('');
      save();
    });
    row.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && rows[i + 1]) { e.preventDefault(); rows[i + 1].input.focus(); }
    });
  });
  L.on(() => {
    rows.forEach((row, i) => {
      row.setLabel(`${i + 1}`);
      row.input.placeholder = t(`moment.ph${i + 1}`);
      row.refreshError();
    });
  });
  return {
    el,
    isValid: () => rows.every((r) => r.input.value.trim()),
    validate() {
      let first = null;
      rows.forEach((row) => {
        if (!row.input.value.trim()) { row.setError(() => t('s2.err')); first = first || row.input; }
      });
      if (first) { first.focus(); return false; }
      save();
      return true;
    },
    focus: () => { if (window.matchMedia('(min-width: 768px)').matches) rows[0].input.focus({ preventScroll: true }); },
    destroy: () => L.off(),
  };
}

/* ------------------------------------------------------------------ recap step 3: song and wishes */
export function stepSongWishes({ onChange } = {}) {
  const L = langBinder();
  const d = getDraft();
  const song = h('input', { class: 'field-input', id: nextId('song'), type: 'text', attrs: { maxlength: unitCap(LIMITS.song), autocomplete: 'off', enterkeyhint: 'next' } });
  const url = h('input', { class: 'field-input', id: nextId('url'), type: 'url', attrs: { maxlength: '180', autocomplete: 'off', enterkeyhint: 'next', inputmode: 'url' } });
  song.value = d.songTitle || '';
  url.value = d.songUrl || '';
  const fSong = field({ label: '', control: song });
  const fUrl = field({ label: '', optional: ' ', control: url });
  const hint = h('p', { class: 'field-hint' });
  const wishTitle = h('p', { class: 'spark-title' });
  const wishes = (d.wishes || ['', '', '']).map((value, i) => {
    const input = h('input', { class: 'field-input', type: 'text', attrs: { maxlength: unitCap(LIMITS.wish), autocomplete: 'off', enterkeyhint: i < 2 ? 'next' : 'done' } });
    input.value = value;
    const row = field({ label: '', control: input });
    row.input = input;
    return row;
  });
  const el = h('div', { class: 'es-step' }, fSong, fUrl, hint, wishTitle, wishes);
  const save = () => {
    updateDraft({ songTitle: song.value, songUrl: url.value, wishes: wishes.map((r) => r.input.value) });
    if (onChange) onChange();
  };
  const clip = (input, max) => {
    const v = clipChars(input.value, max);
    if (v !== input.value) input.value = v;
  };
  song.addEventListener('input', () => { clip(song, LIMITS.song); fSong.setError(''); save(); });
  url.addEventListener('input', () => { fUrl.setError(''); save(); });
  wishes.forEach((row, i) => {
    row.input.addEventListener('input', () => { clip(row.input, LIMITS.wish); row.setError(''); save(); });
    row.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && wishes[i + 1]) { e.preventDefault(); wishes[i + 1].input.focus(); }
    });
  });
  song.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); url.focus(); } });
  url.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); wishes[0].input.focus(); } });
  L.on(() => {
    fSong.setLabel(t('s3.song'));
    fUrl.setLabel(t('s3.url'), t('s3.urlOptional'));
    hint.textContent = t('s3.urlHint');
    wishTitle.textContent = t('s3.wishes');
    song.placeholder = t('s3.songPh');
    url.placeholder = t('s3.urlPh');
    wishes.forEach((row, i) => {
      row.setLabel(`${i + 1}`);
      row.input.placeholder = t(`s3.wishPh${i + 1}`);
      row.refreshError();
    });
    fSong.refreshError();
    fUrl.refreshError();
  });
  const urlOk = () => youtubeWatchUrl(url.value) !== null;
  return {
    el,
    isValid: () => Boolean(song.value.trim()) && urlOk() && wishes.every((r) => r.input.value.trim()),
    validate() {
      let first = null;
      if (!song.value.trim()) { fSong.setError(() => t('s3.errSong')); first = song; }
      if (!urlOk()) { fUrl.setError(() => t('s3.errUrl')); first = first || url; }
      wishes.forEach((row) => {
        if (!row.input.value.trim()) { row.setError(() => t('s3.errWishes')); first = first || row.input; }
      });
      if (first) { first.focus(); return false; }
      const parsed = youtubeWatchUrl(url.value);
      url.value = parsed || '';
      save();
      return true;
    },
    focus: () => { if (window.matchMedia('(min-width: 768px)').matches) song.focus({ preventScroll: true }); },
    destroy: () => L.off(),
  };
}

/* ------------------------------------------------------------------ step 4: photos */
export function stepPhotos({ photos, onSkip, onChange } = {}) {
  const L = langBinder();
  const file = h('input', { type: 'file', attrs: { accept: 'image/*', multiple: true, hidden: true } });
  const zoneTitle = h('span', { class: 'photo-zone-title' });
  const zoneSub = h('span', { class: 'photo-zone-sub' });
  const zone = h('button', { class: 'photo-zone', type: 'button' }, icon('image'), zoneTitle, zoneSub);
  const grid = h('div', { class: 'photo-grid' });
  const skip = h('button', { class: 'btn-link photo-skip', type: 'button' });
  const el = h('div', { class: 'es-step' }, zone, file, grid, skip);
  const cards = new Map();

  function cardFor(item) {
    let c = cards.get(item.localId);
    if (c) return c;
    const img = h('img', { alt: '', attrs: { draggable: 'false', decoding: 'async' } });
    const badge = h('span', { class: 'photo-badge' });
    const progress = h('span', { class: 'photo-progress' });
    const remove = h('button', { class: 'photo-remove', type: 'button' }, icon('close'));
    const caption = h('input', { class: 'photo-caption', type: 'text', attrs: { maxlength: unitCap(60), autocomplete: 'off', enterkeyhint: 'done' } }); // photos.js clips to 60
    caption.value = item.caption;
    const media = h('div', { class: 'photo-media' }, img, progress, badge);
    c = h('div', { class: 'photo-card' }, media, remove, caption);
    // Not `remove`: that would shadow Element#remove(), which paint() uses to drop the card.
    Object.assign(c, { img, badge, progress, removeBtn: remove, caption, media });
    remove.addEventListener('click', () => { audio.sfx('tap'); photos.remove(item.localId); });
    badge.addEventListener('click', () => photos.retry(item.localId));
    media.addEventListener('click', () => { if (item.status === 'error') photos.retry(item.localId); });
    caption.addEventListener('input', () => {
      photos.setCaption(item.localId, caption.value);
      if (caption.value !== item.caption) caption.value = item.caption;
    });
    cards.set(item.localId, c);
    return c;
  }

  function paintCard(item) {
    const c = cardFor(item);
    if (item.preview && c.img.getAttribute('src') !== item.preview) c.img.src = item.preview;
    c.classList.toggle('is-busy', item.status === 'processing' || item.status === 'uploading');
    c.classList.toggle('is-error', item.status === 'error');
    c.badge.textContent = t({ processing: 's4.processing', uploading: 's4.uploading', done: 's4.uploaded', error: 's4.failed' }[item.status]);
    c.badge.setAttribute('role', item.status === 'error' ? 'button' : 'status');
    c.progress.style.width = item.status === 'uploading' ? `${Math.round(item.progress * 100)}%` : '0';
    c.progress.hidden = item.status !== 'uploading';
    c.removeBtn.setAttribute('aria-label', t('s4.remove'));
    c.caption.placeholder = t('s4.caption');
    c.caption.setAttribute('aria-label', t('s4.caption'));
  }

  function paint() {
    const items = photos.items;
    for (const [id, c] of cards) {
      if (!items.some((it) => it.localId === id)) { c.remove(); cards.delete(id); }
    }
    items.forEach((it, i) => {
      const c = cardFor(it);
      paintCard(it);
      if (grid.children[i] !== c) grid.insertBefore(c, grid.children[i] || null);
    });
    zoneTitle.textContent = items.length ? t('s4.zoneMore', { n: items.length, max: MAX_PHOTOS }) : t('s4.zone');
    zoneSub.textContent = t('s4.zoneSub');
    skip.textContent = t('s4.skip');
    skip.hidden = items.some((it) => it.status === 'done');
  }

  const unsub = photos.subscribe((items, item, kind) => {
    if (item && kind !== 'caption') paintCard(item);
    else if (!item) paint();
    if (onChange) onChange();
  });

  zone.addEventListener('click', () => {
    if (photos.items.length >= MAX_PHOTOS) { toast(t('s4.full', { max: MAX_PHOTOS })); return; }
    file.click();
  });
  file.addEventListener('change', () => {
    photos.addFiles(file.files);
    file.value = '';
  });
  ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('is-drag'); zoneTitle.textContent = t('s4.zoneDrop'); }));
  ['dragleave', 'drop'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.remove('is-drag'); paint(); }));
  zone.addEventListener('drop', (e) => { if (e.dataTransfer && e.dataTransfer.files) photos.addFiles(e.dataTransfer.files); });
  skip.addEventListener('click', () => { audio.sfx('tap'); if (onSkip) onSkip(); });

  L.on(paint);
  return {
    el,
    isValid: () => !photos.busy() && !photos.failed(),
    validate() {
      if (photos.busy()) { toast(t('s4.waiting')); return false; }
      if (photos.failed()) { toast(t('s4.failedToast'), { ms: 4200 }); return false; }
      return true;
    },
    focus: () => {},
    destroy: () => { L.off(); unsub(); },
  };
}

/* ------------------------------------------------------------------ step 5: the letter */
export function stepLetter({ onChange } = {}) {
  const L = langBinder();
  const ta = h('textarea', { class: 'field-textarea', id: nextId('letter'), attrs: { maxlength: unitCap(LIMITS.letter), rows: '8' } });
  ta.value = getDraft().letter;
  const fLetter = field({ label: '', control: ta });
  const counter = h('span', { class: 'counter', attrs: { 'aria-live': 'off' } });
  const enc = h('p', { class: 'letter-enc', attrs: { 'aria-live': 'polite' } });
  const sparkTitle = h('p', { class: 'spark-title' });
  const starters = [1, 2].map((n) => {
    const text = h('span');
    const b = h('button', { class: 'chip', type: 'button', dataset: { n: String(n) } }, h('span', { class: 'chip-plus', text: '+', attrs: { 'aria-hidden': 'true' } }), text);
    b.textEl = text;
    return b;
  });
  const el = h('div', { class: 'es-step' }, fLetter, h('div', { class: 'letter-meta' }, counter), sparkTitle, h('div', { class: 'starter-grid' }, starters), enc);

  function paint() {
    const n = charLength(ta.value);
    counter.textContent = t('s5.count', { n });
    counter.classList.toggle('is-warn', n > LIMITS.letter - 40 && n <= LIMITS.letter);
    counter.classList.toggle('is-max', n >= LIMITS.letter);
    enc.textContent = n === 0 ? '' : n < 80 ? t('s5.enc1') : n < 220 ? t('s5.enc2') : t('s5.enc3');
  }
  ta.addEventListener('input', () => {
    const clipped = clipChars(ta.value, LIMITS.letter);
    if (clipped !== ta.value) ta.value = clipped;
    fLetter.setError('');
    updateDraft({ letter: ta.value });
    paint();
    if (onChange) onChange();
  });
  starters.forEach((b) => b.addEventListener('click', () => {
    const base = ta.value.replace(/\s+$/, '');
    ta.value = clipChars(base ? `${base}\n${b.textEl.textContent}` : b.textEl.textContent, LIMITS.letter);
    ta.dispatchEvent(new Event('input'));
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(ta.value.length, ta.value.length);
    audio.sfx('tap');
  }));
  L.on(() => {
    fLetter.setLabel(t('s5.label'));
    fLetter.refreshError();
    ta.placeholder = t('s5.ph');
    sparkTitle.textContent = t('s5.spark');
    starters.forEach((b) => { b.textEl.textContent = t(`s5.starter${b.dataset.n}`); });
    paint();
  });

  // Count like the server: characters as people see them (a Hindi conjunct or an emoji is one),
  // after it squeezes blank lines. A UTF-16 length lets e.g. "जन्मदिन मुबारक" (9) through.
  const ok = () => charLength(ta.value.replace(/\n{3,}/g, '\n\n').trim()) >= LIMITS.letterMin;
  return {
    el,
    isValid: ok,
    validate() {
      if (ok()) return true;
      fLetter.setError(() => t('s5.errShort'));
      ta.focus();
      return false;
    },
    focus: () => {},
    destroy: () => L.off(),
  };
}

/* ------------------------------------------------------------------ step 6, after the preview: lock (PIN) */
export function stepLock({ onChange } = {}) {
  const L = langBinder();
  const d = getDraft();
  let len = d.pinLength === 6 ? 6 : 4;
  let visible = true;

  const seg4 = h('button', { type: 'button', attrs: { 'aria-pressed': 'false' } });
  const seg6 = h('button', { type: 'button', attrs: { 'aria-pressed': 'false' } });
  const seg = h('div', { class: 'seg', attrs: { role: 'group' } }, seg4, seg6);
  const input = h('input', { class: 'pin-input', type: 'text', attrs: { inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', enterkeyhint: 'next' } });
  input.value = (d.pin || '').replace(/\D/g, '').slice(0, len);
  const cellsRow = h('div', { class: 'pin-cells-row' });
  const cellsHost = h('div', { class: 'pin-cells' }, cellsRow, input);
  const eyeLabel = h('span');
  const eye = h('button', { class: 'pin-eye', type: 'button' });
  const help = h('p', { class: 'pin-help' });
  const pinBox = h('div', { class: 'pin-box' }, seg, cellsHost, h('div', { class: 'pin-row' }, eye, help));
  const pinLabel = h('span', { class: 'field-label' });
  const msg = h('p', { class: 'pin-msg', attrs: { role: 'alert' } });

  const hint = h('input', { class: 'field-input', id: nextId('hint'), type: 'text', attrs: { maxlength: unitCap(LIMITS.hint), autocomplete: 'off', enterkeyhint: 'done' } });
  hint.value = d.hint || '';
  const fHint = field({ label: '', optional: ' ', control: hint });
  fHint.style.marginTop = '18px';

  const note = h('p', {}, '');
  const noteBox = h('div', { class: 'pin-note' }, icon('lock'), note);

  const langLabel = h('span', { class: 'field-label' });
  const langEn = h('button', { type: 'button', attrs: { 'aria-pressed': 'false', lang: 'en' } });
  const langHi = h('button', { type: 'button', attrs: { 'aria-pressed': 'false', lang: 'hi' } });
  const langHelp = h('p', { class: 'field-hint' });
  const langBlock = h('div', { class: 'lang-seg' }, h('div', {}, langLabel), h('div', { class: 'seg', attrs: { role: 'group' } }, langEn, langHi), langHelp);

  const el = h('div', { class: 'es-step' }, h('div', { class: 'field' }, pinLabel, pinBox), msg, fHint, noteBox, langBlock);

  function cells() {
    cellsHost.dataset.len = String(len);
    const v = input.value;
    const focused = document.activeElement === input;
    const list = Array.from({ length: len }, (_, i) => {
      const c = h('span', { class: ['pin-cell', focused && i === Math.min(v.length, len - 1) && 'is-current'], attrs: { 'aria-hidden': 'true' } });
      if (v[i]) {
        if (visible) c.textContent = v[i];
        else c.appendChild(h('span', { class: 'pin-dot' }));
      }
      return c;
    });
    // Only the visual cells are replaced: moving the (focused) input would drop focus.
    cellsRow.replaceChildren(...list);
  }
  function paint() {
    const name = firstName(getDraft().recipient);
    seg4.textContent = t('s6.len4');
    seg6.textContent = t('s6.len6');
    seg4.setAttribute('aria-pressed', String(len === 4));
    seg6.setAttribute('aria-pressed', String(len === 6));
    seg.setAttribute('aria-label', t('s6.lenAria'));
    pinLabel.textContent = t('s6.pin');
    input.setAttribute('aria-label', t('s6.pinAria', { n: len }));
    input.setAttribute('maxlength', String(len));
    eye.replaceChildren(icon(visible ? 'eyeOff' : 'eye'), eyeLabel);
    eyeLabel.textContent = visible ? t('s6.hide') : t('s6.show');
    eye.setAttribute('aria-label', visible ? t('s6.hideAria') : t('s6.showAria'));
    help.textContent = len === 4 ? t('s6.help4') : t('s6.help6');
    fHint.setLabel(name ? t('s6.hint', { name }) : t('s6.hintAnon'), t('s6.hintOptional'));
    hint.placeholder = t('s6.hintPh');
    note.textContent = name ? t('s6.note', { name }) : t('s6.noteAnon');
    langLabel.textContent = t('s6.lang');
    langEn.textContent = 'English';
    langHi.textContent = 'हिंदी';
    const gl = getDraft().lang;
    langEn.setAttribute('aria-pressed', String(gl === 'en'));
    langHi.setAttribute('aria-pressed', String(gl === 'hi'));
    langHelp.textContent = t('s6.langHelp');
    if (msgFn) msg.textContent = msgFn();
    fHint.refreshError();
    cells();
  }
  let msgFn = null; // the PIN error, re-rendered on language change
  function setMsg(fn) {
    msgFn = fn || null;
    msg.textContent = msgFn ? msgFn() : '';
    cellsHost.classList.toggle('is-error', !!msgFn);
  }
  function save() {
    updateDraft({ pin: input.value, pinLength: len, hint: clipChars(hint.value.replace(/\s+/g, ' '), LIMITS.hint) });
    if (onChange) onChange();
  }

  seg4.addEventListener('click', () => { len = 4; input.value = input.value.slice(0, 4); setMsg(null); save(); paint(); audio.sfx('tap'); });
  seg6.addEventListener('click', () => { len = 6; setMsg(null); save(); paint(); audio.sfx('tap'); input.focus(); });
  eye.addEventListener('click', () => { visible = !visible; paint(); });
  input.addEventListener('input', () => {
    const v = toAsciiDigits(input.value).replace(/\D/g, '').slice(0, len);
    if (v !== input.value) input.value = v;
    setMsg(null);
    save();
    cells();
    if (v.length === len) hint.focus();
  });
  input.addEventListener('focus', cells);
  input.addEventListener('blur', cells);
  hint.addEventListener('input', () => {
    const v = clipChars(hint.value, LIMITS.hint);
    if (v !== hint.value) hint.value = v;
    fHint.setError('');
    save();
  });
  langEn.addEventListener('click', () => { updateDraft({ lang: 'en' }); paint(); audio.sfx('tap'); });
  langHi.addEventListener('click', () => { updateDraft({ lang: 'hi' }); paint(); audio.sfx('tap'); });

  L.on(paint);
  const pinOk = () => new RegExp(`^\\d{${len}}$`).test(input.value);
  const hintOk = () => !(hint.value && pinOk() && toAsciiDigits(hint.value).replace(/\D/g, '').includes(input.value));

  return {
    el,
    isValid: () => pinOk() && hintOk(),
    validate() {
      if (!pinOk()) {
        setMsg(() => t('s6.errDigits', { n: len }));
        cellsHost.classList.remove('shake');
        void cellsHost.offsetWidth;
        cellsHost.classList.add('shake');
        input.focus();
        return false;
      }
      if (!hintOk()) {
        fHint.setError(() => t('s6.errHint'));
        hint.focus();
        return false;
      }
      save();
      return true;
    },
    focus: () => { if (window.matchMedia('(min-width: 768px)').matches) input.focus({ preventScroll: true }); },
    destroy: () => L.off(),
  };
}

/** Header text for a step (panel title + subtitle) and its CTA label. */
export function stepHeader(step, draft) {
  const name = firstName(draft.recipient);
  const filled = draft.reasons.filter((r) => r.trim()).length;
  switch (step) {
    case 1: return { title: t('s1.title'), sub: t('s1.sub'), cta: t('s1.cta') };
    case 2: return { title: t('s2.title'), sub: name ? t('s2.sub', { name }) : t('s2.subAnon'), cta: t('nav.continue') };
    case 3: return isRecap()
      ? { title: t('s3.title'), sub: t('s3.sub'), cta: t('nav.continue') }
      : { title: t('s3.title'), sub: filled && name ? t('s3.subFilled', { n: filled, name }) : t('s3.sub'), cta: t('nav.continue') };
    case 4: return { title: t('s4.title'), sub: t(name ? 's4.sub' : 's4.subAnon', { name, max: MAX_PHOTOS }), cta: t('nav.continue') };
    case 5: return { title: t('s5.title'), sub: name ? t('s5.sub', { name }) : t('s5.subAnon'), cta: t('s5.cta') };
    default: return {
      title: t('s6.title'),
      sub: name ? t('s6.sub', { name }) : t('s6.subAnon'),
      cta: t('s6.cta'),
    };
  }
}

export { getLang };
