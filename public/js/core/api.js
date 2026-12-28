/**
 * Client for the server API (see server/routes.js for the other side).
 *
 *   getConfig()                         GET  /api/config
 *   uploadPhoto(blob, { onProgress })   POST /api/uploads            raw image body
 *   createGift(payload)                 POST /api/gifts               -> { giftId, ownerKey, payment }
 *   confirmPayment(giftId, body)        POST /api/gifts/:id/confirm   -> { status, url, expiresAt }
 *   ownerStatus(giftId, ownerKey)       GET  /api/gifts/:id/owner        (X-Owner-Key header)
 *   giftMeta(giftId)                    GET  /api/gifts/:id           -> public lock-screen info
 *   unlockGift(giftId, pin)             POST /api/gifts/:id/unlock    -> { gift }
 *   openGift(giftId)                    POST /api/gifts/:id/open      -> { gift }  (an invitation: no PIN)
 *   checkCoupon(code)                   POST /api/coupons/check       -> { coupon: { code, kind, offInr, finalInr, priceInr } }
 *
 * Errors throw ApiError { status, code, data }. code is the server's `error` field
 * (e.g. 'wrong_pin', 'locked', 'expired', 'not_found', 'invalid', 'rate_limited', 'network').
 * The body's other fields are copied onto the error too (e.g. `reason` of 'coupon_invalid').
 *
 * GET /api/christmas/song is no longer asked for: the Christmas film has one song, always the same
 * file (core/audio.js CHRISTMAS_SONG). The server still answers it for pages open on the old film.
 */

import { attributionForServer, metaForServer } from './analytics.js';

export class ApiError extends Error {
  constructor(status, code, data = {}) {
    super(code || `HTTP ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code || 'error';
    this.data = data;
    // Extra detail the UI needs for the right message (reason, field…). Never over our own fields.
    for (const [k, v] of Object.entries(data && typeof data === 'object' ? data : {})) {
      if (k !== 'error' && !(k in this)) this[k] = v;
    }
  }
}

async function request(method, path, { body, timeout = 20000, headers = {} } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      credentials: 'same-origin',
    });
  } catch (err) {
    throw new ApiError(0, err && err.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data);
  return data;
}

let configPromise = null;
export function getConfig() {
  if (!configPromise) {
    configPromise = request('GET', '/api/config').catch((err) => {
      configPromise = null;
      throw err;
    });
  }
  return configPromise;
}

/** Upload one compressed image. Resolves { id, url, w, h }. Uses XHR for progress events. */
export function uploadPhoto(blob, { onProgress, signal, draftId = '' } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads');
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
    if (draftId) xhr.setRequestHeader('X-Draft-Id', draftId);
    xhr.timeout = 60000;
    xhr.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { data = {}; }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve(data);
      else reject(new ApiError(xhr.status, data.error || 'upload_failed', data));
    };
    xhr.onerror = () => reject(new ApiError(0, 'network'));
    xhr.ontimeout = () => reject(new ApiError(0, 'timeout'));
    if (signal) signal.addEventListener('abort', () => { xhr.abort(); reject(new ApiError(0, 'aborted')); }, { once: true });
    xhr.send(blob);
  });
}

export function createGift(payload) {
  // Where this visit came from (landing page, traffic type, GA client id): never personal data.
  // `meta`: the browser's Meta ids (_fbp/_fbc) for the server's Conversions API events.
  // Added here, after checkout.js has fingerprinted the payload, so they never change "same gift".
  return request('POST', '/api/gifts', { body: { ...payload, analytics: attributionForServer(), meta: metaForServer() }, timeout: 30000 });
}

export function confirmPayment(giftId, body) {
  return request('POST', `/api/gifts/${encodeURIComponent(giftId)}/confirm`, { body, timeout: 30000 });
}

export function ownerStatus(giftId, ownerKey) {
  // In a header, not the URL, so the key never lands in proxy access logs.
  return request('GET', `/api/gifts/${encodeURIComponent(giftId)}/owner`, { headers: { 'X-Owner-Key': ownerKey } });
}

export function giftMeta(giftId) {
  return request('GET', `/api/gifts/${encodeURIComponent(giftId)}`);
}

export function unlockGift(giftId, pin) {
  return request('POST', `/api/gifts/${encodeURIComponent(giftId)}/unlock`, { body: { pin } });
}

export function openGift(giftId) {
  return request('POST', `/api/gifts/${encodeURIComponent(giftId)}/open`, { body: {} });
}

/** Is this coupon code usable? 404 'coupon_invalid' carries `reason`: 'not_found' | 'expired' | 'used_up'. */
export function checkCoupon(code) {
  return request('POST', '/api/coupons/check', { body: { code } });
}
