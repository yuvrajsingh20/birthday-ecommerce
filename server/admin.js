/**
 * Owner admin panel: login sessions and the list of paid (and free coupon) orders, each with its payment details, its
 * gift link and, when a copy was kept, its PIN, so that support can give them back to a buyer who
 * lost them. Never the gift's content (names, reasons, letter, photos).
 */
import { config } from './config.js';
import { hmacHex, safeEqual, secretToken, sealPin, openPin } from './security.js';
import * as store from './store.js';
import { giftStatus } from './orders.js';
import { occasionField } from './occasion.js';
import { isOpen } from './cards.js';
import { buildAnalytics, parseAnalyticsQuery } from './admin-analytics.js';
import { retention } from './business.js';

const SESSION_TTL_MS = 12 * 3600 * 1000;
const TOKEN_RE = /^(\d+)\.([A-Za-z0-9_-]+)\.([a-f0-9]{64})$/;

function sessionSecret() {
  return config.admin.sessionSecret;
}

export function adminConfigured() {
  return Boolean(config.admin.id && config.admin.password && sessionSecret());
}

export function checkCredentials(id, password) {
  if (!adminConfigured()) return false;
  return safeEqual(String(id || ''), config.admin.id) && safeEqual(String(password || ''), config.admin.password);
}

export function issueSession() {
  const exp = Date.now() + SESSION_TTL_MS;
  const nonce = secretToken();
  const payload = `${exp}.${nonce}`;
  return `${payload}.${hmacHex(sessionSecret(), payload)}`;
}

export function verifySession(token) {
  if (!adminConfigured() || typeof token !== 'string') return false;
  const m = TOKEN_RE.exec(token.trim());
  if (!m) return false;
  const [, expStr, nonce, sig] = m;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const payload = `${expStr}.${nonce}`;
  const expected = hmacHex(sessionSecret(), payload);
  return safeEqual(sig, expected);
}

export function bearerToken(req) {
  const h = String(req.headers.authorization || '');
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  return m ? m[1] : '';
}

function rupees(paise) {
  return Math.round(Number(paise) || 0) / 100;
}

function iso(ms) {
  return ms ? new Date(ms).toISOString() : null;
}

/**
 * The PIN copy stored with a new gift ({ sealed } to spread into gift.pin), or {} when the server has
 * no admin secret to seal it with. Sealed with the admin session secret: changing that secret makes
 * the copies saved before the change unreadable in the admin (the gifts still open with their PINs).
 */
export function pinCopy(giftId, pin) {
  const sealed = sealPin(pin, sessionSecret(), giftId);
  return sealed ? { sealed } : {};
}

/**
 * What the admin shows for a gift's PIN:
 *   saved      { state, length, value }  the PIN the buyer chose, from the sealed copy
 *   not_saved  { state, length }         made before PIN copies were kept: only the hash exists
 *   unreadable { state, length }         a copy exists but this server's secret can't open it
 *   gone       { state }                 the link no longer opens (expired, deleted, refunded)
 *   none       { state }                 an invitation: it opens without a PIN
 */
function pinView(g, status) {
  if (status === 'active' && isOpen(g)) return { state: 'none' };
  if (status !== 'active' || !g.pin) return { state: 'gone' };
  const length = g.pin.len === 6 ? 6 : 4;
  if (!g.pin.sealed) return { state: 'not_saved', length };
  const value = openPin(g.pin.sealed, sessionSecret(), g.id);
  return value ? { state: 'saved', length, value } : { state: 'unreadable', length };
}

/** Payment/support view of a gift: link and PIN for support, never names, messages or photos. */
function paymentRecord(g, baseUrl) {
  const p = g.payment || {};
  const contact = g.contact || {};
  const phoneDigits = String(contact.phone || '').replace(/\D/g, '');
  const status = giftStatus(g);
  return {
    giftId: g.id,
    link: `${baseUrl}/g/${g.id}`,
    pin: pinView(g, status),
    status,
    ...occasionField(g),
    createdAt: iso(g.createdAt),
    paidAt: iso(p.paidAt || g.activatedAt),
    expiresAt: iso(g.expiresAt),
    invoiceNo: g.invoiceNo || null,
    amountInr: rupees(p.amount),
    currency: p.currency || 'INR',
    provider: p.provider || null,
    orderId: p.orderId || null,
    paymentId: p.paymentId || null,
    method: p.method || null,
    via: p.via || null,
    // A free coupon order (₹0, no payment) and the coupon an order used, as it was when ordered.
    free: p.provider === 'free',
    coupon: p.coupon && p.coupon.code ? { code: p.coupon.code, kind: p.coupon.kind === 'free' ? 'free' : 'flat', offInr: Number(p.coupon.offInr) || 0 } : null,
    duplicates: Array.isArray(p.duplicates) ? p.duplicates.length : 0,
    refunds: Array.isArray(p.refunds) ? p.refunds.length : 0,
    // Buyer checkout contact (what they typed before paying).
    email: contact.email || null,
    phone: phoneDigits || null,
  };
}

function isPaidGift(g) {
  if (!g || !g.payment) return false;
  // Local/demo checkouts stay out of the owner panel — only real gateway payments.
  if (g.payment.provider === 'demo') return false;
  // Free coupon orders: listed once the gift was made, never while still pending.
  if (g.payment.provider === 'free') return Boolean(g.activatedAt);
  if (g.payment.paymentId && g.payment.paymentId !== 'demo') return true;
  if (g.invoiceNo && !String(g.invoiceNo).startsWith('DEMO/')) return true;
  if (g.payment.captured) return true;
  return false;
}

/**
 * Every paid gift as a payment record, newest first. `baseUrl` (the site's origin) builds the links.
 * Uses one bulk store read so production (Postgres over the network) does not N+1.
 */
export async function listPayments({ baseUrl = config.baseUrl } = {}) {
  const gifts = await store.listGifts();
  const rows = gifts.filter(isPaidGift).map((g) => paymentRecord(g, String(baseUrl || '').replace(/\/+$/, '')));
  rows.sort((a, b) => String(b.paidAt || b.createdAt || '').localeCompare(String(a.paidAt || a.createdAt || '')));
  const totalInr = rows.reduce((sum, r) => sum + (Number(r.amountInr) || 0), 0);
  const freeCount = rows.filter((r) => r.free).length;
  return { count: rows.length, freeCount, totalInr, payments: rows };
}

/**
 * Aggregated sales and campaign view. Query: range=all|today|yesterday|week|month|day, and day=YYYY-MM-DD
 * when range is day. Never returns gift content or buyer contact details.
 */
export async function listAnalytics({ range = 'all', day = '', now = Date.now() } = {}) {
  const parsed = parseAnalyticsQuery(new URLSearchParams({ range, ...(day ? { day } : {}) }));
  if (parsed.error) {
    const err = new Error(parsed.error);
    err.code = parsed.error;
    throw err;
  }
  const gifts = await store.listGifts();
  return buildAnalytics(gifts, {
    range: parsed.range,
    day: parsed.day,
    now,
    pendingTtlMs: retention.pendingTtlMs,
  });
}
