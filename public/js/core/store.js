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
  if (d.pinLength !== 6) d.pinLength = 4;
  if (d.lang !== 'hi') d.lang = 'en';
  d.step = Math.min(6, Math.max(1, Number(d.step) || 1));
  for (const k of ['recipient', 'sender', 'age', 'letter', 'pin', 'hint']) if (typeof d[k] !== 'string') d[k] = '';
  return d;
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
const PIN_KEEP_AFTER_EXPIRY_MS = 7 * 24 * 3600 * 1000;

export function getOrder() {
  try {
    const raw = localStorage.getItem(ORDER_KEY);
    const order = raw ? JSON.parse(raw) : null;
    // A week after the link closed, the PIN (and any payment proof) is of no use: forget it. The gift
    // id and owner key stay, so the invoice can still be opened from this browser.
    if (order && order.expiresAt && Date.now() - Number(order.expiresAt) > PIN_KEEP_AFTER_EXPIRY_MS && ('pin' in order || 'confirmBody' in order)) {
      const { pin, confirmBody, ...rest } = order;
      void pin;
      void confirmBody;
      setOrder(rest);
      return rest;
    }
    return order;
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

/* ------------------------------------------------------------------ exit comeback offer */
const EXIT_OFFER_KEY = 'bd.exitOffer.v1';

/** True when this browser unlocked the ₹-off comeback offer by leaving checkout. */
export function hasExitOffer() {
  try {
    const raw = localStorage.getItem(EXIT_OFFER_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    return Boolean(data && data.unlocked);
  } catch {
    return false;
  }
}

/** Contact saved when the offer was unlocked (so the pay sheet can restore it). */
export function getExitOfferContact() {
  try {
    const raw = localStorage.getItem(EXIT_OFFER_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && data.contact && typeof data.contact === 'object' ? data.contact : null;
  } catch {
    return null;
  }
}

/**
 * Unlock the exit comeback offer and remember optional contact fields.
 * Pending unpaid orders are cleared so the next Pay creates a discounted Razorpay order.
 */
export function unlockExitOffer(contact) {
  const saved = {
    unlocked: true,
    at: Date.now(),
    contact: contact && typeof contact === 'object'
      ? { phone: String(contact.phone || ''), email: String(contact.email || '') }
      : null,
  };
  try { localStorage.setItem(EXIT_OFFER_KEY, JSON.stringify(saved)); } catch { /* ignore */ }
  const order = getOrder();
  // Drop an unpaid full-price attempt so the discounted amount is charged next time.
  // Never touch paid-unconfirmed: money may already have left the account.
  if (order && order.status === 'pending') {
    setOrder(null);
  }
  return saved;
}

/** Clear the offer after a successful payment (or when no longer relevant). */
export function clearExitOffer() {
  try { localStorage.removeItem(EXIT_OFFER_KEY); } catch { /* ignore */ }
}
