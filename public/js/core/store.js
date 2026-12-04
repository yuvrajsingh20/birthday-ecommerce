/**
 * The creator's draft, autosaved to localStorage so a refresh never loses work.
 *
 * Shape (all strings are raw user text, never HTML):
 * {
 *   v: 1,
 *   id: 'draft id (random)',
 *   recipient: '', sender: '', age: '',           // age: '' or digits
 *   cake: null | 'chocolate' | 'strawberry' | 'vanilla',
 *   reasons: ['', '', '', '', ''],
 *   photos: [{ id, url, caption, w, h }],          // uploaded photos only
 *   letter: '',
 *   lang: 'en' | 'hi',                             // language the gift opens in
 *   pinLength: 4 | 6, pin: '', hint: '',
 *   addOns: { [id]: true | 'text' },                // paid extras the sender ticked (never pre-selected)
 *   step: 1..6,                                    // the step the creator was on
 *   createdAt, updatedAt
 * }
 *
 * The pending order (after "Pay") is kept separately so the share sheet can be restored:
 *   { giftId, ownerKey, recipient, pin, pinLength, url?, status, createdAt }
 */
import { debounce, uid } from './dom.js';
import { getLang } from './i18n.js';

const DRAFT_KEY = 'bd.draft.v1';
const ORDER_KEY = 'bd.order.v1';
const LIMITS = { reasons: 5, photos: 5 };

export const CAKES = ['chocolate', 'strawberry', 'vanilla'];

export function emptyDraft() {
  const now = Date.now();
  return {
    v: 1,
    id: uid(16),
    recipient: '',
    sender: '',
    age: '',
    cake: null,
    reasons: Array.from({ length: LIMITS.reasons }, () => ''),
    photos: [],
    letter: '',
    lang: getLang(),
    pinLength: 4,
    pin: '',
    hint: '',
    addOns: {},
    step: 1,
    createdAt: now,
    updatedAt: now,
  };
}

function normalise(raw) {
  const d = { ...emptyDraft(), ...(raw && typeof raw === 'object' ? raw : {}) };
  d.reasons = Array.from({ length: LIMITS.reasons }, (_, i) => (typeof d.reasons?.[i] === 'string' ? d.reasons[i] : ''));
  d.photos = Array.isArray(d.photos)
    ? d.photos.filter((p) => p && typeof p.url === 'string' && p.id).slice(0, LIMITS.photos).map((p) => ({
      id: String(p.id), url: p.url, caption: typeof p.caption === 'string' ? p.caption : '', w: p.w || 0, h: p.h || 0,
    }))
    : [];
  if (!CAKES.includes(d.cake)) d.cake = null;
  d.addOns = normaliseAddOns(d.addOns);
  if (d.pinLength !== 6) d.pinLength = 4;
  if (d.lang !== 'hi') d.lang = 'en';
  d.step = Math.min(6, Math.max(1, Number(d.step) || 1));
  for (const k of ['recipient', 'sender', 'age', 'letter', 'pin', 'hint']) if (typeof d[k] !== 'string') d[k] = '';
  return d;
}

const ADDON_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
// A loose cap in UTF-16 units: text add-ons are limited in characters as people count them (60 for the
// lid line), and one such character (an emoji family, a conjunct) can take several units.
export const ADDON_TEXT_UNITS = 1000;

/*
 * Text add-ons follow the server's rules (server/validate.js: text() for one-line fields, BLANK), so
 * the counter, the running total and the bill agree with what is stored and charged.
 */
const CONTROLS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu; // control and bidi-control characters
const BLANK = /^[\s\p{Cf}\u034F\u115F\u1160\u17B4\u17B5\u2800\u3164\uFFA0]*$/u; // shows nothing

/** A text add-on as the server stores it: line breaks and tabs as spaces, controls dropped, spaces squeezed, trimmed. */
export function cleanAddOnText(s) {
  return String(s == null ? '' : s).normalize('NFC').replace(/[\t\n\v\f\r\u0085]/g, ' ').replace(CONTROLS, '').replace(/\s+/g, ' ').trim();
}

/** Does a text add-on say something visible (and so get stored and billed)? Spaces or zero-width characters alone don't. */
export function hasAddOnText(s) {
  return typeof s === 'string' && !BLANK.test(cleanAddOnText(s));
}

const addOnValue = (v) => v === true || (typeof v === 'string' && v.length <= ADDON_TEXT_UNITS && hasAddOnText(v));

/**
 * Picked add-ons: plain object of id -> true | text. A text add-on is only stored once it has visible
 * words (an empty one is never picked, so never billed). Anything else is dropped.
 */
export function normaliseAddOns(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (ADDON_ID.test(id) && addOnValue(v)) out[id] = v;
  }
  return out;
}

/**
 * Tick or untick an add-on: value true, a text (stored as typed; cleaned by the server), or false /
 * '' / text that shows nothing to remove it. Writes (and notifies) only when something changes.
 */
export function setAddOn(id, value) {
  if (typeof id !== 'string' || !ADDON_ID.test(id)) return draft;
  const on = addOnValue(value);
  const had = Object.prototype.hasOwnProperty.call(draft.addOns, id);
  if (on ? had && draft.addOns[id] === value : !had) return draft;
  const next = { ...draft.addOns };
  if (on) next[id] = value;
  else delete next[id];
  return updateDraft({ addOns: next });
}

let draft = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? normalise(JSON.parse(raw)) : emptyDraft();
  } catch {
    return emptyDraft();
  }
}

const persist = debounce(() => {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* quota or private mode */ }
}, 250);

export function getDraft() {
  return draft;
}

/** Shallow-merge a patch and autosave. */
export function updateDraft(patch) {
  draft = { ...draft, ...patch, updatedAt: Date.now() };
  persist();
  for (const fn of [...listeners]) fn(draft);
  return draft;
}

export function saveNow() {
  persist.flush();
}

export function resetDraft() {
  draft = emptyDraft();
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
  for (const fn of [...listeners]) fn(draft);
  return draft;
}

export function onDraftChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** True when the saved draft has anything worth a "welcome back" message. */
export function draftHasContent(d = draft) {
  return Boolean(d.recipient || d.sender || d.cake || d.letter || d.photos.length || d.reasons.some(Boolean));
}

export function filledReasons(d = draft) {
  return d.reasons.map((r) => r.trim()).filter(Boolean);
}

/* ------------------------------------------------------------------ pending order */
export function getOrder() {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setOrder(order) {
  try {
    if (order) localStorage.setItem(ORDER_KEY, JSON.stringify(order));
    else localStorage.removeItem(ORDER_KEY);
  } catch { /* ignore */ }
}
