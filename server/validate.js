/**
 * Validates and normalises the gift payload sent by the builder. Text is stored as typed (minus
 * control and bidi-control characters, spaces squeezed) and is always rendered with textContent on
 * the client.
 */
import { config } from './config.js';
import { isId } from './security.js';
import { addOnDef } from './addons.js';

const L = config.limits;
const CAKES = new Set(['chocolate', 'strawberry', 'vanilla']);

export class ValidationError extends Error {
  constructor(field, reason) {
    super(`${field}: ${reason}`);
    this.field = field;
    this.reason = reason;
  }
}

function graphemes(s) {
  return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
}

// Control characters (C0, DEL, C1) and the bidi embeddings, overrides and isolates: invisible, and a
// right-to-left override in a name would flip the words around it ("aka {pet}", "Dear {name},").
const CONTROLS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;
const CONTROLS_BUT_NEWLINE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/g;
/**
 * Text that shows nothing: spaces, format characters (zero-width space, word joiner, BOM, bidi marks...)
 * and the blank fillers people paste as "invisible" names. Mirrored by public/js/core/store.js
 * (hasAddOnText), so the bill and the server agree on what is billed.
 */
export const BLANK = /^[\s\p{Cf}\u034F\u115F\u1160\u17B4\u17B5\u2800\u3164\uFFA0]*$/u;

function text(value, field, { max, min = 0, required = false, multiline = false }) {
  if (value == null) value = '';
  if (typeof value !== 'string') throw new ValidationError(field, 'type');
  // Strip control and bidi-control characters (keep newlines in multiline fields), normalise. A tab
  // or line break between words becomes a space (a line break in multiline) first, so words never glue.
  let v = value.normalize('NFC');
  v = multiline
    ? v.replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(CONTROLS_BUT_NEWLINE, '')
    : v.replace(/[\t\n\v\f\r\u0085]/g, ' ').replace(CONTROLS, '');
  v = multiline ? v.replace(/\n{3,}/g, '\n\n').trim() : v.replace(/\s+/g, ' ').trim();
  const n = graphemes(v);
  if (required && n === 0) throw new ValidationError(field, 'required');
  if (n > 0 && n < min) throw new ValidationError(field, 'too_short');
  if (n > max) throw new ValidationError(field, 'too_long');
  return v;
}

export function validateGiftPayload(body) {
  if (!body || typeof body !== 'object') throw new ValidationError('body', 'type');
  const recipient = text(body.recipient, 'recipient', { max: L.nameMax, required: true });
  const sender = text(body.sender, 'sender', { max: L.nameMax, required: true });

  let age = null;
  if (body.age !== undefined && body.age !== null && body.age !== '') {
    const n = Number(body.age);
    if (!Number.isInteger(n) || n < L.ageMin || n > L.ageMax) throw new ValidationError('age', 'range');
    age = n;
  }

  const cake = String(body.cake || '');
  if (!CAKES.has(cake)) throw new ValidationError('cake', 'required');

  if (!Array.isArray(body.reasons)) throw new ValidationError('reasons', 'type');
  const reasons = body.reasons
    .slice(0, L.reasons)
    .map((r, i) => text(r, `reasons.${i}`, { max: L.reasonMax }))
    .filter(Boolean);

  const photosIn = Array.isArray(body.photos) ? body.photos.slice(0, L.photos) : [];
  const photos = photosIn.map((p, i) => {
    if (!p || !isId(p.uploadId, 12, 32)) throw new ValidationError(`photos.${i}`, 'id');
    return {
      uploadId: p.uploadId,
      caption: text(p.caption, `photos.${i}.caption`, { max: L.captionMax }),
      w: Number.isFinite(p.w) ? Math.round(p.w) : 0,
      h: Number.isFinite(p.h) ? Math.round(p.h) : 0,
    };
  });

  const letter = text(body.letter, 'letter', { max: L.letterMax, min: L.letterMin, required: true, multiline: true });

  const pinLength = body.pinLength === 6 ? 6 : 4;
  const pin = String(body.pin || '');
  if (!new RegExp(`^\\d{${pinLength}}$`).test(pin)) throw new ValidationError('pin', 'format');
  const hint = text(body.hint, 'hint', { max: L.hintMax });
  if (hint && hint.replace(/\D/g, '').includes(pin)) throw new ValidationError('hint', 'contains_pin');

  const lang = body.lang === 'hi' ? 'hi' : 'en';

  const contact = { phone: '', email: '' };
  if (body.contact && typeof body.contact === 'object') {
    const phone = String(body.contact.phone || '').replace(/[\s-]/g, '').replace(/^(\+91|0)/, '');
    if (phone) {
      if (!/^[6-9]\d{9}$/.test(phone)) throw new ValidationError('phone', 'format');
      contact.phone = phone;
    }
    const email = String(body.contact.email || '').trim();
    if (email) {
      if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ValidationError('email', 'format');
      contact.email = email;
    }
  }

  const clientRef = typeof body.clientRef === 'string' && /^[A-Za-z0-9]{8,40}$/.test(body.clientRef) ? body.clientRef : '';

  const addOns = validateAddOns(body.addOns, { photoCount: photos.length });

  // The total (whole rupees) the builder showed on its Pay button, if it says. Never a price: the
  // server prices from its catalog and only compares (routes.js postGift: 409 'price_changed').
  let expectedAmount = null;
  if (body.expectedAmount !== undefined && body.expectedAmount !== null) {
    if (!Number.isSafeInteger(body.expectedAmount) || body.expectedAmount < 0) throw new ValidationError('expectedAmount', 'type');
    expectedAmount = body.expectedAmount;
  }

  return { content: { recipient, sender, age, cake, reasons, letter, addOns }, photos, pin, pinLength, hint, lang, contact, clientRef, expectedAmount };
}

/**
 * The picked add-ons: { id: true } for plain ones, { id: 'text' } for the ones that carry words.
 * false / null mean "not picked" and are dropped, and so does a text that shows nothing once cleaned
 * (only spaces, zero-width or control characters: a text add-on is only bought once something visible
 * is written in it). Unknown ids are an error (the catalog changed under an open page: the builder
 * re-reads it and asks the sender to look again).
 *
 * ctx.photoCount: photos in the gift. An add-on with `requires: 'photo'` is refused without one
 * (ValidationError 'addOns.<id>', 'requires_photo'); leaving ctx out counts as no photos.
 */
export function validateAddOns(input, { photoCount = 0 } = {}) {
  if (input === undefined || input === null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) throw new ValidationError('addOns', 'type');
  const ids = Object.keys(input);
  if (ids.length > 32) throw new ValidationError('addOns', 'too_many');
  const out = {};
  for (const id of ids) {
    const def = addOnDef(id);
    if (!def) throw new ValidationError(`addOns.${id}`, 'unknown');
    const value = input[id];
    if (value === false || value === null || value === undefined || value === '') continue;
    if (def.text) {
      if (typeof value !== 'string') throw new ValidationError(`addOns.${id}`, 'type');
      const v = text(value, `addOns.${id}`, { max: Infinity });
      if (BLANK.test(v)) continue; // nothing visible written: nothing bought
      if (graphemes(v) > def.text.max) throw new ValidationError(`addOns.${id}`, 'too_long');
      out[id] = v;
    } else if (value === true) {
      out[id] = true;
    } else {
      throw new ValidationError(`addOns.${id}`, 'type');
    }
    if (def.requires === 'photo' && !(Number(photoCount) > 0)) throw new ValidationError(`addOns.${id}`, 'requires_photo');
  }
  return out;
}
