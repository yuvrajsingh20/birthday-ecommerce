/**
 * Validates and normalises the gift payload sent by the builder. Text is stored exactly as typed
 * (minus control characters) and is always rendered with textContent on the client.
 */
import { config } from './config.js';
import { isId } from './security.js';
import { CHRISTMAS, CHRISTMAS_CAKE, TREES } from './occasion.js';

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

function text(value, field, { max, min = 0, required = false, multiline = false }) {
  if (value == null) value = '';
  if (typeof value !== 'string') throw new ValidationError(field, 'type');
  // strip control chars (keep newlines in multiline fields), normalise
  let v = value.normalize('NFC').replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, '');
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

  // No occasion means a birthday. An unknown one is refused: the buyer would pay for the wrong film.
  const christmas = body.occasion === CHRISTMAS;
  if (!christmas && body.occasion !== undefined && body.occasion !== null && body.occasion !== '' && body.occasion !== 'birthday') throw new ValidationError('occasion', 'unknown');

  let age = null;
  if (!christmas && body.age !== undefined && body.age !== null && body.age !== '') {
    const n = Number(body.age);
    if (!Number.isInteger(n) || n < L.ageMin || n > L.ageMax) throw new ValidationError('age', 'range');
    age = n;
  }

  // Christmas: the buyer picks a tree, and the cake is always the plum cake.
  const cake = christmas ? CHRISTMAS_CAKE : String(body.cake || '');
  if (!christmas && !CAKES.has(cake)) throw new ValidationError('cake', 'required');
  const tree = christmas ? String(body.tree || '') : '';
  if (christmas && !TREES.has(tree)) throw new ValidationError('tree', 'required');

  if (!Array.isArray(body.reasons)) throw new ValidationError('reasons', 'type');
  const reasons = body.reasons
    .slice(0, L.reasons)
    .map((r, i) => text(r, `reasons.${i}`, { max: L.reasonMax }))
    .filter(Boolean);

  const photosIn = Array.isArray(body.photos) ? body.photos.slice(0, L.photos) : [];
  const photos = photosIn.map((p, i) => {
    if (!p || !isId(p.uploadId, 12, 32)) throw new ValidationError(`photos.${i}`, 'id');
    // Optional ext from the upload URL: speeds Pay (one Storage lookup instead of probing three).
    const rawExt = typeof p.ext === 'string' ? p.ext.toLowerCase().replace(/^jpeg$/, 'jpg') : '';
    const ext = rawExt === 'webp' || rawExt === 'jpg' || rawExt === 'png' ? rawExt : undefined;
    return {
      uploadId: p.uploadId,
      caption: text(p.caption, `photos.${i}.caption`, { max: L.captionMax }),
      w: Number.isFinite(p.w) ? Math.round(p.w) : 0,
      h: Number.isFinite(p.h) ? Math.round(p.h) : 0,
      ...(ext ? { ext } : {}),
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

  return {
    content: { recipient, sender, age, cake, ...(christmas ? { tree } : {}), reasons, letter },
    photos, pin, pinLength, hint, lang, contact, clientRef,
    ...(christmas ? { occasion: CHRISTMAS } : {}),
  };
}
