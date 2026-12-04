/**
 * The buyer's own order: invoice and deletion (see server/routes.js for the other side).
 *
 *   getInvoice(giftId, ownerKey)   GET  /api/gifts/:id/invoice   (X-Owner-Key header) -> invoice
 *   getSampleInvoice()             GET  /api/invoices/sample                         -> invoice
 *   deleteGift(giftId, ownerKey)   POST /api/gifts/:id/delete    { ownerKey }         -> { status, invoiceNo }
 *
 * The owner key travels in a header or the JSON body, never in a URL: URLs end up in access logs.
 * Errors throw ApiError { status, code, data } exactly like core/api.js (code is the server's
 * `error` field, e.g. 'no_invoice', 'forbidden', 'not_found', 'rate_limited', 'network').
 */
import { ApiError } from './api.js';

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
      cache: 'no-store',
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

const giftPath = (giftId, tail) => `/api/gifts/${encodeURIComponent(giftId)}/${tail}`;

/** The invoice for a paid gift. 404 'no_invoice' until the payment is confirmed; 403 for a wrong key. */
export async function getInvoice(giftId, ownerKey) {
  const data = await request('GET', giftPath(giftId, 'invoice'), { headers: { 'X-Owner-Key': ownerKey || '' } });
  return data.invoice;
}

/** A clearly marked sample (number 'SAMPLE', sample: true) built from the current business details. */
export async function getSampleInvoice() {
  const data = await request('GET', '/api/invoices/sample');
  return data.invoice;
}

/** Close the link and delete the gift's messages and photos now. The invoice is kept. */
export function deleteGift(giftId, ownerKey) {
  return request('POST', giftPath(giftId, 'delete'), { body: { ownerKey: ownerKey || '' }, timeout: 30000 });
}
