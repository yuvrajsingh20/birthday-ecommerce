/**
 * The extras rows ("A little extra · optional") at the end of builder steps 1 to 5, and the running
 * total of what they add.
 *
 * mountExtras(container, { step, catalog, photos, onChange }) -> { el, destroy() }
 *   Appends <section class="ex-list"> to `container` (the step's root, after its own content) with
 *   the catalog's add-ons for `step`, in catalog order. Nothing is rendered for step 6, for an empty
 *   or unknown catalog (no prices we can't stand behind), or for ids without strings; `el` is then
 *   null. `catalog` is /api/config `addOns`: [{ id, price, step, textMax?, requires? }]. `photos` is
 *   the photo manager (builder/photos.js), needed for `requires: 'photo'`.
 *
 *   A row: a native checkbox (never pre-ticked) drawn as a stamped square, the name, one line about
 *   what it adds, the price from the catalog, and "See it".
 *   - Ticking a plain extra stores it (setAddOn(id, true)); unticking removes it.
 *   - Ticking a text extra (textMax) only opens its small field: the draft gets the text once there
 *     is something visible in it (setAddOn(id, text)), so an empty one is never billed. "Ticked but
 *     still empty" lives in sessionStorage for this draft and this tab (a reload clears it). The
 *     counter and the limit count the text as the server stores it (core/store.js cleanAddOnText:
 *     spaces squeezed and trimmed), so spaces never eat into the 16 or 60 characters.
 *   - An extra that needs a photo is disabled until an uploaded photo exists. If the last photo goes
 *     while it is ticked, it is unticked and a toast says so (watchPhotoRequirement, any step).
 *
 * Events on window, for the workbench (the 3D bench preview):
 *   'bd:addon-change'  detail { id, value }  value: true | false, or a ticked text extra's text as it
 *                                            will be stored (cleaned; '' while nothing visible is written)
 *   'bd:addon-preview' detail { id }         "See it". Cancelable: a listener that shows the ghost
 *                                            preview calls event.preventDefault(); when nobody does,
 *                                            the row opens a paper note describing the extra in words.
 *
 * extrasSum(draft, catalog) -> { sum, count } of the picked extras that count (texts once written)
 * totalLine(draft, config)  -> '' or "Gift ₹199 · extras ₹20" for the footer
 * watchPhotoRequirement({ catalog, photos }) -> stop()
 *
 * User text (the pet name, the lid line, names in the "See it" note) only ever goes in with textContent.
 */
import { h, clipChars, charLength, cleanName } from '../core/dom.js';
import { t, tIn, has, register, onLangChange } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { haptic } from '../core/haptics.js';
import { toast } from '../core/ui.js';
import { getDraft, setAddOn, onDraftChange, cleanAddOnText, hasAddOnText, ADDON_TEXT_UNITS } from '../core/store.js';
import addOnStrings from '../i18n/addons.js';

register(addOnStrings);

const TICKED_KEY = 'bd.extras.ticked.v1';
const PEEK_MS = 7000;
/** data-wb on the text fields, so the workbench knows what to frame (§3.2). */
const WB = { 'pet-name': 'pet', 'lid-secret': 'secret' };

let seq = 0;

/* ------------------------------------------------------------------ "ticked but empty" (this tab only) */
// A reload starts clean: only extras that carry something stay ticked.
try {
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (nav && nav.type === 'reload') sessionStorage.removeItem(TICKED_KEY);
} catch { /* storage blocked */ }

function readTicked() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(TICKED_KEY) || 'null');
    // Keyed by draft: a new gift ("Create another") never inherits a tick.
    if (raw && raw.draft === getDraft().id && Array.isArray(raw.ids)) return new Set(raw.ids.filter((x) => typeof x === 'string'));
  } catch { /* storage blocked or bad JSON */ }
  return new Set();
}

function writeTicked(set) {
  try {
    if (set.size) sessionStorage.setItem(TICKED_KEY, JSON.stringify({ draft: getDraft().id, ids: [...set] }));
    else sessionStorage.removeItem(TICKED_KEY);
  } catch { /* storage blocked: the tick lives as long as the step does */ }
}

/* ------------------------------------------------------------------ helpers */
const isText = (def) => Number(def.textMax) > 0;
const firstName = (s) => cleanName(s).split(' ')[0] || '';

/** Characters a text extra uses, counted on the text as it will be stored. */
const storedLength = (v) => charLength(cleanAddOnText(v));

/**
 * The field's text kept within `max` characters as stored: unchanged while it fits (so a trailing
 * space can still separate the next word), else the stored form cut at `max`.
 */
function fitText(v, max) {
  return storedLength(v) <= max ? v : clipChars(cleanAddOnText(v), max);
}

/** What the lines about an extra depend on: repaint them when this changes. */
function namesKey() {
  const d = getDraft();
  return `${firstName(d.recipient)}|${d.age || ''}|${d.lang}`;
}

/**
 * What the lines about an extra may mention: the recipient's first name, their age, and the line the
 * cake would carry, in the GIFT's language (the cake is piped in it; step 6 may change it).
 */
function nameVars() {
  const d = getDraft();
  const name = firstName(d.recipient);
  return { name, age: d.age || '', greeting: cleanName(tIn(d.lang, 'addon.cake-name.piped', { name })) };
}

function emit(type, detail) {
  try {
    return window.dispatchEvent(new CustomEvent(type, { detail, cancelable: true }));
  } catch {
    return true;
  }
}

/** The catalog entries one step offers (catalog order), skipping anything we couldn't show properly. */
function offered(step, catalog) {
  if (!Array.isArray(catalog) || !(step >= 1 && step <= 5)) return [];
  return catalog.filter((a) => a && typeof a.id === 'string' && a.step === step && Number.isFinite(a.price) && has(`addon.${a.id}`));
}

/** Does this stored value count (and get billed)? A text only once something visible is written (as on the server). */
function counts(def, value) {
  return isText(def) ? hasAddOnText(value) : value === true;
}

export function extrasSum(draft, catalog) {
  let sum = 0;
  let count = 0;
  const picked = (draft && draft.addOns) || {};
  if (Array.isArray(catalog)) {
    for (const def of catalog) {
      if (def && counts(def, picked[def.id])) { sum += Number(def.price) || 0; count++; }
    }
  }
  return { sum, count };
}

export function totalLine(draft, config) {
  const { sum, count } = extrasSum(draft, config && config.addOns);
  if (!count) return '';
  const gift = config && config.price ? config.price.amount : 0;
  return t('extras.total', { gift, extras: sum });
}

function photoState(photos) {
  const items = photos && Array.isArray(photos.items) ? photos.items : null;
  if (!items) {
    // No manager: the draft keeps uploaded photos only.
    return { done: getDraft().photos.length, pending: 0 };
  }
  return {
    done: items.filter((it) => it.status === 'done').length,
    pending: items.filter((it) => it.status === 'processing' || it.status === 'uploading').length,
  };
}

/**
 * Untick every picked extra that needs a photo once no photo is left (nor on its way), with a toast.
 * Runs now and whenever the photos change.
 */
export function watchPhotoRequirement({ catalog, photos } = {}) {
  const needy = (Array.isArray(catalog) ? catalog : []).filter((a) => a && a.requires === 'photo');
  if (!needy.length) return () => {};
  const check = () => {
    const s = photoState(photos);
    if (s.done > 0 || s.pending > 0) return;
    for (const def of needy) {
      if (!counts(def, getDraft().addOns[def.id])) continue;
      setAddOn(def.id, false);
      emit('bd:addon-change', { id: def.id, value: false });
      toast(t('extras.photoRemoved'), { ms: 4800, replace: false });
    }
  };
  check();
  return photos && photos.subscribe ? photos.subscribe(() => check()) : () => {};
}

/* ------------------------------------------------------------------ the rows */
// Sized and stroked by its own attributes too, so it stays a small line tick even before extras.css loads.
const TICK = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.6 12.9c1.6 1.3 3 2.7 4.4 4.3 2.6-4.3 6-8.1 10.4-11"/></svg>';

function tickMark() {
  const tpl = document.createElement('template');
  tpl.innerHTML = TICK; // our own markup, never user text
  return tpl.content.firstElementChild;
}

function createRow(def, ctx) {
  const id = def.id;
  const uid = `ex-${++seq}`;
  const text = isText(def);
  const max = text ? Math.round(Number(def.textMax)) : 0;
  const needsPhoto = def.requires === 'photo';

  const check = h('input', {
    class: 'ex-check',
    type: 'checkbox',
    id: `${uid}-c`,
    attrs: { 'aria-labelledby': `${uid}-n ${uid}-p`, 'aria-describedby': `${uid}-d ${uid}-note`, 'data-addon': id },
  });
  const name = h('span', { class: 'ex-name', id: `${uid}-n` });
  const desc = h('span', { class: 'ex-desc', id: `${uid}-d` });
  const price = h('span', { class: 'ex-price', id: `${uid}-p` });
  const box = h('span', { class: 'ex-box', attrs: { 'aria-hidden': 'true' } }); // holds the tick only while ticked
  const main = h('label', { class: 'ex-main', attrs: { for: check.id } },
    check,
    box,
    h('span', { class: 'ex-text' }, name, desc),
    price);

  let input = null;
  let count = null;
  let field = null;
  if (text) {
    input = h('input', {
      class: 'ex-input',
      type: 'text',
      id: `${uid}-t`,
      // A paste guard in UTF-16 units only: the limit itself is `max` characters as people count them
      // (fitText), and one of those (an emoji family, a conjunct) can take many units.
      attrs: { maxlength: String(Math.min(ADDON_TEXT_UNITS, max * 16)), autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', 'data-wb': WB[id] || `addon-${id}` },
    });
    count = h('span', { class: 'ex-count', attrs: { 'aria-hidden': 'true' } });
    field = h('div', { class: 'ex-field' }, input, count);
    field.hidden = true;
    const v = getDraft().addOns[id];
    input.value = typeof v === 'string' ? v : '';
  }
  const note = h('p', { class: 'ex-note', id: `${uid}-note` });
  note.hidden = true;
  // A 44 px tall target around a small underlined word (the focus ring sits on the word).
  const seeText = h('span', { class: 'ex-see-text' });
  const see = h('button', { class: 'ex-see', type: 'button', attrs: { 'aria-expanded': 'false', 'aria-controls': `${uid}-peek` } }, seeText);
  const peek = h('div', { class: 'ex-peek', id: `${uid}-peek`, attrs: { 'aria-live': 'polite' } });
  const row = h('div', { class: 'ex-row', dataset: { addon: id } }, main, h('div', { class: 'ex-more' }, field, note, see, peek));

  let peekTimer = 0;
  let textsFor = ''; // the name, age and gift language the texts were painted with
  // A text extra is ticked when the draft carries its words, or while it is "ticked but still empty".
  const isOn = () => {
    const v = getDraft().addOns[id];
    return text ? counts(def, v) || ctx.ticked.has(id) : v === true;
  };
  const textValue = () => (input ? input.value : '');
  /** A text extra's words as they will be stored ('' while nothing visible is written): events, the note. */
  const shownText = () => (hasAddOnText(textValue()) ? cleanAddOnText(textValue()) : '');
  /** Keep the "ticked but still empty" mark in step with the field (never set once there are words). */
  const markEmpty = (on) => {
    if (on === ctx.ticked.has(id)) return;
    if (on) ctx.ticked.add(id); else ctx.ticked.delete(id);
    writeTicked(ctx.ticked);
  };

  function paintTexts() {
    const vars = nameVars();
    textsFor = namesKey();
    name.textContent = t(`addon.${id}`);
    desc.textContent = has(`addon.${id}.desc`) ? t(`addon.${id}.desc`, vars) : '';
    price.textContent = t('extras.price', { price: def.price });
    seeText.textContent = t('extras.see');
    see.setAttribute('aria-label', t('extras.seeAria', { name: t(`addon.${id}`) }));
    if (input) {
      input.placeholder = has(`addon.${id}.ph`) ? t(`addon.${id}.ph`) : '';
      input.setAttribute('aria-label', has(`addon.${id}.field`) ? t(`addon.${id}.field`) : t(`addon.${id}`));
    }
    if (peek.firstChild) fillPeek();
  }

  function paint() {
    const on = isOn();
    const s = needsPhoto ? photoState(ctx.photos) : null;
    const blocked = needsPhoto && s.done === 0 && !on;
    check.checked = on;
    check.disabled = blocked;
    if (on && !box.firstChild) box.appendChild(tickMark()); // inserted on ticking, so the stamp plays then
    else if (!on && box.firstChild) box.replaceChildren();
    row.classList.toggle('is-on', on);
    row.classList.toggle('is-disabled', blocked);
    if (field) {
      field.hidden = !on;
      const n = storedLength(textValue());
      count.textContent = `${n}/${max}`;
      count.classList.toggle('is-warn', n >= max - 3);
    }
    let msg = '';
    if (blocked) msg = t('extras.needsPhoto');
    else if (text && on && !hasAddOnText(textValue())) msg = t('extras.pending');
    note.textContent = msg;
    note.hidden = !msg;
  }

  function fillPeek() {
    const typed = shownText();
    const vars = {
      ...nameVars(),
      pet: (id === 'pet-name' && typed) || t('addon.pet-name.sample'),
      secret: (id === 'lid-secret' && typed) || t('addon.lid-secret.sample'),
    };
    const parts = [];
    if (!isOn()) parts.push(h('span', { class: 'ex-peek-chip', text: t('extras.preview') }));
    parts.push(h('span', { class: 'ex-peek-text', text: has(`addon.${id}.see`) ? t(`addon.${id}.see`, vars) : t(`addon.${id}.desc`, vars) }));
    peek.replaceChildren(...parts);
  }

  function openPeek() {
    ctx.closePeeks(row);
    fillPeek();
    row.classList.add('is-peeking');
    see.setAttribute('aria-expanded', 'true');
    clearTimeout(peekTimer);
    peekTimer = setTimeout(closePeek, PEEK_MS);
  }

  function closePeek() {
    clearTimeout(peekTimer);
    peek.replaceChildren();
    row.classList.remove('is-peeking');
    see.setAttribute('aria-expanded', 'false');
  }

  function store() {
    // Only text that shows something is stored (and billed); the field may hold spaces meanwhile.
    const v = textValue();
    setAddOn(id, hasAddOnText(v) ? v : false);
  }

  check.addEventListener('change', () => {
    audio.sfx('tap');
    haptic('tick');
    closePeek();
    if (check.checked) {
      if (text) {
        // Ticking again brings back what was written in this field, if anything.
        const written = hasAddOnText(textValue());
        markEmpty(!written);
        if (written) store();
      } else {
        setAddOn(id, true);
      }
      emit('bd:addon-change', { id, value: text ? shownText() : true });
    } else {
      if (text) markEmpty(false);
      emit('bd:addon-change', { id, value: false });
      setAddOn(id, false);
    }
    paint();
    if (text && check.checked) input.focus({ preventScroll: false });
    if (ctx.onChange) ctx.onChange();
  });

  if (input) {
    const onInput = (e) => {
      // Never rewrite the field inside an IME composition (Hindi and most phone keyboards compose a
      // word before committing it): that breaks the composition. compositionend runs this again.
      if (!(e && e.isComposing)) {
        const fit = fitText(input.value, max);
        if (fit !== input.value) input.value = fit;
      }
      markEmpty(!hasAddOnText(input.value));
      store();
      emit('bd:addon-change', { id, value: shownText() });
      paint();
      if (peek.firstChild) fillPeek();
      if (ctx.onChange) ctx.onChange();
    };
    input.addEventListener('input', onInput);
    input.addEventListener('compositionend', () => onInput(null));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    });
  }

  see.addEventListener('click', () => {
    audio.sfx('tap');
    if (peek.firstChild) { closePeek(); return; }
    const shownElsewhere = !emit('bd:addon-preview', { id });
    if (!shownElsewhere) openPeek();
  });
  row.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && peek.firstChild) { e.stopPropagation(); closePeek(); see.focus(); }
  });

  /**
   * The draft changed (anywhere: a field, the bill's Remove link): follow it. A text extra removed
   * elsewhere unticks, because only an empty one carries the "ticked" mark.
   */
  function sync() {
    const d = getDraft();
    if (text) {
      const v = d.addOns[id];
      if (typeof v === 'string' && v !== input.value && document.activeElement !== input) input.value = v;
    }
    if (namesKey() !== textsFor) paintTexts(); // lines that use their name, age or the gift language
    paint();
  }

  paintTexts();
  paint();
  return { el: row, id, paint, paintTexts, sync, closePeek, destroy: () => clearTimeout(peekTimer) };
}

/* ------------------------------------------------------------------ the list */
export function mountExtras(container, { step, catalog, photos, onChange } = {}) {
  const defs = offered(step, catalog);
  const stopWatch = watchPhotoRequirement({ catalog, photos });
  if (!defs.length || !container) return { el: null, destroy: stopWatch };

  const rows = [];
  const ctx = {
    photos,
    onChange,
    ticked: readTicked(),
    closePeeks: (except) => rows.forEach((r) => { if (r.el !== except) r.closePeek(); }),
  };
  rows.push(...defs.map((def) => createRow(def, ctx)));

  const headId = `ex-h-${++seq}`;
  const head = h('h2', { class: 'ex-head', id: headId });
  const el = h('section', { class: 'ex-list', dataset: { step: String(step) }, attrs: { 'aria-labelledby': headId } }, head, rows.map((r) => r.el));
  container.appendChild(el);

  const paintHead = () => { head.textContent = t('extras.title'); };
  paintHead();

  let raf = 0;
  const offDraft = onDraftChange(() => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; rows.forEach((r) => r.sync()); });
  });
  const offLang = onLangChange(() => { paintHead(); rows.forEach((r) => { r.paintTexts(); r.paint(); }); });
  const offPhotos = photos && photos.subscribe ? photos.subscribe(() => rows.forEach((r) => r.paint())) : () => {};

  return {
    el,
    destroy() {
      cancelAnimationFrame(raf);
      offDraft();
      offLang();
      offPhotos();
      stopWatch();
      rows.forEach((r) => r.destroy());
    },
  };
}
