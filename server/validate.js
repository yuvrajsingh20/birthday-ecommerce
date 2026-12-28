/**
 * Validates and normalises the gift payload sent by the builder. Text is stored exactly as typed
 * (minus control characters) and is always rendered with textContent on the client.
 * The cards (cards.js) have their own validator, validate-cards.js, which uses the helpers exported here.
 */
import { config } from './config.js';
import { isId } from './security.js';
import { CHRISTMAS, CHRISTMAS_CAKE, MIXTAPE, MIXTAPE_CAKE, RECAP, RECAP_CAKE, TREES } from './occasion.js';
import { youtubeWatchUrl } from './youtube.js';

const L = config.limits;
const CAKES = new Set(['chocolate', 'strawberry', 'vanilla']);
/** The places for photos in a recap's film: one for each moment and five on the camera's roll. */
const MOMENT_SLOTS = ['m1', 'm2', 'm3'];
const ROLL = 'roll';
const PLACES = new Map([...MOMENT_SLOTS.map((slot) => [slot, 1]), [ROLL, 5]]);
/** A mixtape has the same three moments, and its roll is the tracks: all the other photos. */
const MIXTAPE_PLACES = new Map([...PLACES, [ROLL, L.mixtapePhotos - MOMENT_SLOTS.length]]);
/** Who a mixtape is for. Its film words the moments to fit. */
const GROUPS = new Set(['partner', 'family', 'friends']);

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

export function text(value, field, { max, min = 0, required = false, multiline = false }) {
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

/** The captions of a recap's three moments. */
function recapMoments(body) {
  if (!Array.isArray(body.moments)) throw new ValidationError('moments', 'type');
  const moments = body.moments.slice(0, 3).map((m, i) => text(m, `moments.${i}`, { max: L.momentMax, required: true }));
  if (moments.length !== 3) throw new ValidationError('moments', 'required');
  return moments;
}

/** The captions of a mixtape's three moments. Each one can be empty. */
function mixtapeMoments(body) {
  if (!Array.isArray(body.moments)) throw new ValidationError('moments', 'type');
  if (body.moments.length !== 3) throw new ValidationError('moments', 'required');
  return body.moments.map((m, i) => text(m, `moments.${i}`, { max: L.mixtapeMomentMax }));
}

/** Who a mixtape is for, its moments and its list for next year: none to three things. */
function mixtapeContent(body) {
  const group = body.group == null || body.group === '' ? 'partner' : body.group;
  if (!GROUPS.has(group)) throw new ValidationError('group', 'unknown');
  const moments = mixtapeMoments(body);
  if (!Array.isArray(body.wishes)) throw new ValidationError('wishes', 'type');
  const wishes = body.wishes.slice(0, 3).map((w, i) => text(w, `wishes.${i}`, { max: L.wishMax })).filter(Boolean);
  return { group, moments, wishes };
}

/** A recap's song. All of it is optional: a buyer can add it after payment. */
function recapSong(body) {
  const songTitle = text(body.songTitle, 'songTitle', { max: L.songMax });
  const songArtist = text(body.songArtist, 'songArtist', { max: L.songMax });
  const songUrl = youtubeWatchUrl(body.songUrl);
  if (songUrl === null) throw new ValidationError('songUrl', 'format');
  return { songTitle, songArtist, songUrl };
}

const photoCaption = (p, i) => text(p.caption, `photos.${i}.caption`, { max: L.captionMax });

/** A photo that was uploaded and is not part of a gift yet. */
export function uploadedPhoto(p, i) {
  if (!p || !isId(p.uploadId, 12, 32)) throw new ValidationError(`photos.${i}`, 'id');
  // Optional ext from the upload URL: speeds Pay (one Storage lookup instead of probing three).
  const rawExt = typeof p.ext === 'string' ? p.ext.toLowerCase().replace(/^jpeg$/, 'jpg') : '';
  const ext = rawExt === 'webp' || rawExt === 'jpg' || rawExt === 'png' ? rawExt : undefined;
  return {
    uploadId: p.uploadId,
    caption: photoCaption(p, i),
    w: Number.isFinite(p.w) ? Math.round(p.w) : 0,
    h: Number.isFinite(p.h) ? Math.round(p.h) : 0,
    ...(ext ? { ext } : {}),
  };
}

/** Give photo i its place in a recap's or a card's film. `free` starts as a copy of that film's places: a full one is refused. */
export function takeSlot(free, slot, i) {
  if (!free.has(slot)) throw new ValidationError(`photos.${i}.slot`, slot === undefined ? 'required' : 'unknown');
  if (!free.get(slot)) throw new ValidationError('photos', 'slot');
  free.set(slot, free.get(slot) - 1);
  return slot;
}

/**
 * Where each stored photo of a recap is shown. A gift made before photos had a slot shows its first three
 * as the moments and the rest on the roll (public/js/recap/film/gift.js).
 */
export function photoSlots(photos) {
  const marked = photos.some((p) => p.slot);
  return photos.map((p, i) => p.slot || (!marked && MOMENT_SLOTS[i]) || ROLL);
}

/** The PIN the buyer chose, or the one made for them, and its hint. */
export function giftPin(body) {
  const pinLength = body.pinLength === 6 ? 6 : 4;
  const pin = String(body.pin || '');
  if (!new RegExp(`^\\d{${pinLength}}$`).test(pin)) throw new ValidationError('pin', 'format');
  const hint = text(body.hint, 'hint', { max: L.hintMax });
  if (hint && hint.replace(/\D/g, '').includes(pin)) throw new ValidationError('hint', 'contains_pin');
  return { pin, pinLength, hint };
}

/** The buyer's own phone number and email. Both are optional. */
export function buyerContact(body) {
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
  return contact;
}

export const clientRefOf = (body) => (typeof body.clientRef === 'string' && /^[A-Za-z0-9]{8,40}$/.test(body.clientRef) ? body.clientRef : '');

export function validateGiftPayload(body) {
  if (!body || typeof body !== 'object') throw new ValidationError('body', 'type');
  const recipient = text(body.recipient, 'recipient', { max: L.nameMax, required: true });
  const sender = text(body.sender, 'sender', { max: L.nameMax, required: true });

  // No occasion means a birthday. An unknown one is refused: the buyer would pay for the wrong film.
  const christmas = body.occasion === CHRISTMAS;
  const recap = body.occasion === RECAP;
  const mixtape = body.occasion === MIXTAPE;
  const birthday = !christmas && !recap && !mixtape;
  if (birthday && body.occasion !== undefined && body.occasion !== null && body.occasion !== '' && body.occasion !== 'birthday') throw new ValidationError('occasion', 'unknown');

  let age = null;
  if (birthday && body.age !== undefined && body.age !== null && body.age !== '') {
    const n = Number(body.age);
    if (!Number.isInteger(n) || n < L.ageMin || n > L.ageMax) throw new ValidationError('age', 'range');
    age = n;
  }

  // Christmas: the buyer picks a tree, and the cake is always the plum cake.
  // Recap: the film is a record or a tape, stored as cake 'vinyl' or 'tape' so old readers still see a cake field.
  const cake = christmas ? CHRISTMAS_CAKE : recap ? RECAP_CAKE : mixtape ? MIXTAPE_CAKE : String(body.cake || '');
  if (birthday && !CAKES.has(cake)) throw new ValidationError('cake', 'required');
  const tree = christmas ? String(body.tree || '') : '';
  if (christmas && !TREES.has(tree)) throw new ValidationError('tree', 'required');

  let reasons = [];
  let moments = [];
  let wishes = [];
  let song = null;
  let tape = null;
  if (mixtape) {
    tape = mixtapeContent(body);
  } else if (recap) {
    moments = recapMoments(body);
    song = recapSong(body);
    if (!Array.isArray(body.wishes)) throw new ValidationError('wishes', 'type');
    wishes = body.wishes.slice(0, 3).map((w, i) => text(w, `wishes.${i}`, { max: L.wishMax, required: true }));
    if (wishes.length !== 3 || wishes.some((w) => !w)) throw new ValidationError('wishes', 'required');
  } else {
    if (!Array.isArray(body.reasons)) throw new ValidationError('reasons', 'type');
    reasons = body.reasons
      .slice(0, L.reasons)
      .map((r, i) => text(r, `reasons.${i}`, { max: L.reasonMax }))
      .filter(Boolean);
  }

  const allPhotos = Array.isArray(body.photos) ? body.photos : [];
  // Every photo of a mixtape has a place, so one too many is refused there and never left out unseen.
  const photosIn = mixtape ? allPhotos : allPhotos.slice(0, L.photos);
  const free = new Map(mixtape ? MIXTAPE_PLACES : PLACES);
  const photos = photosIn.map((p, i) => {
    const photo = uploadedPhoto(p, i);
    // Only a recap has places for photos. A yearly recap's maker page opened before they existed sends none.
    return mixtape || (recap && p.slot !== undefined) ? { ...photo, slot: takeSlot(free, p.slot, i) } : photo;
  });

  // A mixtape can go without a letter: its photos and captions carry it.
  const letter = text(body.letter, 'letter', { max: L.letterMax, min: recap || mixtape ? 1 : L.letterMin, required: !mixtape, multiline: true });

  const { pin, pinLength, hint } = giftPin(body);
  const lang = body.lang === 'hi' ? 'hi' : 'en';
  const contact = buyerContact(body);
  const clientRef = clientRefOf(body);

  return {
    content: {
      recipient, sender, age, cake, ...(christmas ? { tree } : {}), reasons, letter,
      ...(recap ? { moments, wishes, ...song } : {}),
      ...tape,
    },
    photos, pin, pinLength, hint, lang, contact, clientRef,
    ...(christmas ? { occasion: CHRISTMAS } : {}),
    ...(recap ? { occasion: RECAP } : {}),
    ...(mixtape ? { occasion: MIXTAPE } : {}),
  };
}

/**
 * The new list of photos of a gift that is already paid for. Each photo is one of `currentPhotos`
 * ({ file, slot }) or a new upload ({ uploadId, ext, w, h, slot }), and the list replaces the old one.
 * places: the places for photos and how many fit in each; captions: each photo's caption can change too.
 */
export function editedPhotos(body, currentPhotos, places, { captions = false } = {}) {
  // Not "no photos", as in a new gift: that would delete the ones the buyer has paid for.
  if (!Array.isArray(body.photos)) throw new ValidationError('photos', 'type');
  const free = new Map(places);
  const seen = new Set();
  return body.photos.map((p, i) => {
    const isNew = !p || p.file === undefined;
    const photo = isNew ? uploadedPhoto(p, i) : { file: p.file };
    // An upload that is in the gift already: the same save again, because its answer got lost.
    const current = currentPhotos.find((c) => (isNew ? c.file.startsWith(`${photo.uploadId}.`) : c.file === photo.file));
    if (!isNew && !current) throw new ValidationError(`photos.${i}.file`, 'unknown');
    const key = current ? current.file : photo.uploadId;
    if (seen.has(key)) throw new ValidationError(`photos.${i}`, 'duplicate');
    seen.add(key);
    return {
      ...(current ? { file: current.file } : photo),
      ...(captions && p.caption !== undefined ? { caption: photoCaption(p, i) } : {}),
      slot: takeSlot(free, p.slot, i),
    };
  });
}

/**
 * What a buyer can change in a recap that is already paid for (POST /api/gifts/:id/recap): the captions,
 * the song and the photos (editedPhotos). More than 8 photos never fit: see PLACES.
 * A mixtape has no song and up to 15 photos, and the caption of each one can change too.
 */
export function validateRecapEdit(body, currentPhotos, { mixtape = false } = {}) {
  if (!body || typeof body !== 'object') throw new ValidationError('body', 'type');
  const moments = mixtape ? mixtapeMoments(body) : recapMoments(body);
  const song = mixtape ? {} : recapSong(body);
  const photos = editedPhotos(body, currentPhotos, mixtape ? MIXTAPE_PLACES : PLACES, { captions: mixtape });
  return { moments, ...song, photos };
}
