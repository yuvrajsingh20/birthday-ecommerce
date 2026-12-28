/**
 * What can still be changed in a card that is paid for: its photos, and everything in an invitation.
 *
 *   readCard(giftId, ownerKey)         GET  /api/gifts/:id/card
 *   saveCard(giftId, ownerKey, body)   POST /api/gifts/:id/card
 *     body: { photos: [{ file, slot, caption } | { uploadId, ext, w, h, slot, caption }],
 *             had: [file] the photos the buyer's page knew about,
 *             and for an invitation: recipient, sender, card, rev }
 *
 * Both answer { occasion, recipient, sender, letter, card, photos: [{ file, url, w, h, slot, caption }] }, and for an
 * invitation rev, which stands for its texts: 'changed' (409) if they aren't the ones any more that were read. Both
 * throw ApiError { status, code, field, reason } like core/api.js.
 */
import { ownerRequest } from '../../recap/api.js';

export function readCard(giftId, ownerKey) {
  return ownerRequest(giftId, 'card', { method: 'GET', headers: { 'X-Owner-Key': ownerKey }, timeout: 20000 });
}

export function saveCard(giftId, ownerKey, body) {
  return ownerRequest(giftId, 'card', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ownerKey }), timeout: 30000 });
}

/** Photos as saveCard() wants them, from the photo managers' toDraft(). One already in the card is served from /m/. */
export const photosBody = (photos) => photos.map(({ id, url, w, h, slot, caption = '' }) => (url.startsWith('/m/')
  ? { file: id, slot, caption: caption.trim() }
  : { uploadId: id, ext: url.split('.').pop(), w, h, slot, caption: caption.trim() }));
