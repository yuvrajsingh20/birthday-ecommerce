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
 * A Christmas draft also has occasion: 'christmas' and tree: null | 'classic' | 'rose' | 'snow'. It
 * has no age, and its cake is always the plum cake. It is kept under its own name, like its order,
 * so a birthday gift and a Christmas gift can be in progress in the same browser.
 *
 * The pending order (after "Pay") is kept separately so the share sheet can be restored:
 *   { giftId, ownerKey, recipient, pin, pinLength, url?, status, payment, createdAt }
 *   (payment.provider 'free' marks an order a free coupon paid for: see isFreeOrder)
 *
 * The checkout coupon lives here too: the applied one (bd.coupon.v1) and a code from a
 * ?coupon= link waiting for the pay sheet (bd.couponLink.v1, saved by coupon-link.js).
 */
import { debounce, uid } from './dom.js';
import { getLang } from './i18n.js';
import { CHRISTMAS, TREES, isChristmas } from './occasion.js';
import { COUPON_LINK_KEY, COUPON_LINK_TTL_MS, normalizeCouponCode, isCouponCode } from './coupon-link.js';

// The page's address decides the occasion, so it can't change while these are in use.
const XMAS = isChristmas();
const ORDER_KEYS = { birthday: 'bd.order.v1', christmas: 'bd.order.xmas.v1' };
const DRAFT_KEY = XMAS ? 'bd.draft.xmas.v1' : 'bd.draft.v1';
const ORDER_KEY = XMAS ? ORDER_KEYS.christmas : ORDER_KEYS.birthday;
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
    ...(XMAS ? { occasion: CHRISTMAS, cake: 'plum', tree: null } : {}),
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
  if (XMAS) Object.assign(d, { occasion: CHRISTMAS, cake: 'plum', age: '', tree: TREES.includes(d.tree) ? d.tree : null });
  else if (!CAKES.includes(d.cake)) d.cake = null;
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

/**
 * Read the saved draft again. For a page that may have been standing still while the gift was written
 * elsewhere: /christmas/make, when the phone's Back button brings it back as it was, or in another tab.
 */
export function reloadDraft() {
  draft = load();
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
  return Boolean(d.recipient || d.sender || (XMAS ? d.tree : d.cake) || d.letter || d.photos.length || d.reasons.some(Boolean));
}

export function filledReasons(d = draft) {
  return d.reasons.map((r) => r.trim()).filter(Boolean);
}

/* ------------------------------------------------------------------ pending order */
const PIN_KEEP_AFTER_EXPIRY_MS = 7 * 24 * 3600 * 1000;

export function getOrder() {
  return readOrder(ORDER_KEY);
}

/** The order for this gift, whichever occasion it was made for (the invoice page serves both). */
export function findOrder(giftId) {
  return Object.values(ORDER_KEYS).map(readOrder).find((o) => o && o.giftId === giftId) || null;
}

function readOrder(key) {
  try {
    const raw = localStorage.getItem(key);
    const order = raw ? JSON.parse(raw) : null;
    // A week after the link closed, the PIN (and any payment proof) is of no use: forget it. The gift
    // id and owner key stay, so the invoice can still be opened from this browser.
    if (order && order.expiresAt && Date.now() - Number(order.expiresAt) > PIN_KEEP_AFTER_EXPIRY_MS && ('pin' in order || 'confirmBody' in order)) {
      const { pin, confirmBody, ...rest } = order;
      void pin;
      void confirmBody;
      writeOrder(key, rest);
      return rest;
    }
    return order;
  } catch {
    return null;
  }
}

export function setOrder(order) {
  writeOrder(ORDER_KEY, order);
}

function writeOrder(key, order) {
  try {
    if (order) localStorage.setItem(key, JSON.stringify(order));
    else localStorage.removeItem(key);
  } catch { /* ignore */ }
}

/** An order a free coupon paid for: no money, no invoice, no purchase events. */
export function isFreeOrder(order) {
  return Boolean(order && order.payment && order.payment.provider === 'free');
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
 * A pending order is kept: closing the payment window doesn't prove that nothing was paid (a UPI
 * payment can finish a little later), and the order holds the key to that gift. The next Pay asks the
 * server about it before it makes an order at the lower price (builder/checkout.js).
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
  return saved;
}

/** Clear the offer after a successful payment (or when no longer relevant). */
export function clearExitOffer() {
  try { localStorage.removeItem(EXIT_OFFER_KEY); } catch { /* ignore */ }
}

/* ------------------------------------------------------------------ checkout coupon */
const COUPON_KEY = 'bd.coupon.v1';

/**
 * The coupon applied in the pay sheet, as POST /api/coupons/check described it, so it survives the
 * exit nudge and a reload: { code, kind: 'flat' | 'free', offInr, finalInr, source: 'box' | 'link', at }.
 * Only the code is ever sent to the server; it works out the price itself.
 */
export function getCoupon() {
  try {
    const raw = localStorage.getItem(COUPON_KEY);
    const c = raw ? JSON.parse(raw) : null;
    if (!c || !isCouponCode(c.code) || (c.kind !== 'flat' && c.kind !== 'free')) return null;
    const offInr = Number(c.offInr);
    if (!Number.isFinite(offInr) || offInr < 0) return null;
    return {
      code: c.code,
      kind: c.kind,
      offInr,
      finalInr: Number(c.finalInr) || 0,
      source: c.source === 'link' ? 'link' : 'box',
      at: Number(c.at) || 0,
    };
  } catch {
    return null;
  }
}

export function setCoupon(coupon) {
  try { localStorage.setItem(COUPON_KEY, JSON.stringify(coupon)); } catch { /* this page load only */ }
}

/** After a successful order, on remove, or when the server says the code no longer works. */
export function clearCoupon() {
  try { localStorage.removeItem(COUPON_KEY); } catch { /* ignore */ }
}

/**
 * The code from a ?coupon= link, if one is waiting and is under a week old. Taking it removes it
 * (valid or not), so the pay sheet tries each link once.
 */
export function takeCouponLink() {
  try {
    const raw = localStorage.getItem(COUPON_LINK_KEY);
    if (!raw) return null;
    localStorage.removeItem(COUPON_LINK_KEY);
    const data = JSON.parse(raw);
    const code = normalizeCouponCode(data && data.code);
    return isCouponCode(code) && Date.now() - Number(data.at) < COUPON_LINK_TTL_MS ? code : null;
  } catch {
    return null;
  }
}
