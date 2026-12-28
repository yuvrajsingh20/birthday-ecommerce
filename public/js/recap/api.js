/**
 * What can still be changed in a recap that is paid for: its captions, photos and song.
 *
 *   readRecap(giftId, ownerKey)         GET  /api/gifts/:id/recap
 *   saveRecap(giftId, ownerKey, body)   POST /api/gifts/:id/recap
 *     body: { moments[3], songUrl, songTitle, songArtist, photos: [{ file, slot } | { uploadId, ext, w, h, slot }],
 *             had: [file] the photos the buyer's page knew about }
 *
 * Both answer { moments, songUrl, songTitle, songArtist, photos: [{ file, url, w, h, slot }] } and throw
 * ApiError { status, code, data } like core/api.js. A mixtape has no song; its answer says whom it is for
 * ({ group }) and each of its photos has a caption, both ways. The owner key goes in a header or in the
 * body, never in the address: addresses end up in logs.
 */
import { ApiError } from '../core/api.js';

/** part: 'recap', or 'card' for the cards (js/cards/kit/api.js). */
export async function ownerRequest(giftId, part, { method, headers, body, timeout }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(`/api/gifts/${encodeURIComponent(giftId)}/${part}`, { method, headers, body, signal: ctrl.signal, credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(res.status, data.error || 'error', data);
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, ctrl.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

export function readRecap(giftId, ownerKey) {
  return ownerRequest(giftId, 'recap', { method: 'GET', headers: { 'X-Owner-Key': ownerKey }, timeout: 20000 });
}

export function saveRecap(giftId, ownerKey, body) {
  return ownerRequest(giftId, 'recap', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ownerKey }), timeout: 30000 });
}
