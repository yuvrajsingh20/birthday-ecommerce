/**
 * Owner admin panel: login sessions and payment-record listing (no gift content).
 */
import { config } from './config.js';
import { hmacHex, safeEqual, secretToken } from './security.js';
import * as store from './store.js';
import { giftStatus } from './orders.js';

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

/** Payment/support view of a gift. Leaves out names, messages, photos and PIN. */
function paymentRecord(g) {
  const p = g.payment || {};
  const contact = g.contact || {};
  const phoneDigits = String(contact.phone || '').replace(/\D/g, '');
  return {
    giftId: g.id,
    status: giftStatus(g),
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
  if (g.payment.paymentId && g.payment.paymentId !== 'demo') return true;
  if (g.invoiceNo && !String(g.invoiceNo).startsWith('DEMO/')) return true;
  if (g.payment.captured) return true;
  return false;
}

/**
 * Every paid gift as a payment record, newest first.
 */
export async function listPayments() {
  const ids = await store.listGiftIds();
  const rows = [];
  for (const id of ids) {
    const g = await store.readGiftFile(id);
    if (!isPaidGift(g)) continue;
    rows.push(paymentRecord(g));
  }
  rows.sort((a, b) => String(b.paidAt || b.createdAt || '').localeCompare(String(a.paidAt || a.createdAt || '')));
  const totalInr = rows.reduce((sum, r) => sum + (Number(r.amountInr) || 0), 0);
  return { count: rows.length, totalInr, payments: rows };
}
