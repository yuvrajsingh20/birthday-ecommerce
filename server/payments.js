/**
 * Razorpay gateway client (Orders API, Payments, Refunds, signatures) with a demo mode for local use.
 * Business rules (what a payment means for a gift) live in orders.js; this module only talks to
 * Razorpay and checks signatures.
 *
 * Flow: createOrder() when the gift is saved -> browser opens Razorpay Checkout -> the checkout
 * handler posts { razorpay_order_id, razorpay_payment_id, razorpay_signature } to
 * /api/gifts/:id/confirm -> verifyCheckoutSignature() + fetchPayment() (amount, order, captured)
 * -> gift becomes active. Webhooks and reconcile cover a closed tab or a slow bank.
 */
import { config, paymentProvider } from './config.js';
import { hmacHex, safeEqual } from './security.js';

/**
 * API origin: always the real API in production. Outside production RAZORPAY_API_BASE may point the
 * client at the test suite's local mock (http://127.0.0.1:<port>/v1) or another https endpoint.
 */
function apiBase() {
  const real = 'https://api.razorpay.com/v1';
  const v = String(process.env.RAZORPAY_API_BASE || '').trim().replace(/\/+$/, '');
  if (!v || config.isProd) return real;
  return /^https:\/\//.test(v) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(v) ? v : real;
}
export const API = apiBase();
const TIMEOUT_MS = 15000;

/** A Razorpay call that failed. `retryable` is true for network errors, timeouts and 5xx answers. */
export class GatewayError extends Error {
  constructor(code, { status = 0, detail = '', retryable = false, reason = '' } = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.detail = detail;
    this.reason = reason;
    this.retryable = retryable;
  }
}

function authHeader() {
  return 'Basic ' + Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
}

export function provider() {
  return paymentProvider;
}

/** One API call. Resolves the parsed JSON (or null for 404 when allow404); throws GatewayError. */
async function call(method, path, { body, allow404 = false } = {}) {
  if (paymentProvider !== 'razorpay') throw new GatewayError('payments_unavailable', { status: 503 });
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: authHeader(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new GatewayError('gateway_unavailable', { detail: err.name === 'TimeoutError' ? 'timeout' : (err.cause && err.cause.code) || err.message, retryable: true });
  }
  const data = await res.json().catch(() => null);
  if (res.status === 404 && allow404) return null;
  if (!res.ok) {
    const e = (data && data.error) || {};
    throw new GatewayError(res.status >= 500 ? 'gateway_unavailable' : 'gateway_error', {
      status: res.status,
      // Razorpay's error description: safe to log (it never echoes the key secret).
      detail: String(e.description || `HTTP ${res.status}`).slice(0, 200),
      reason: String(e.reason || e.code || '').slice(0, 60),
      retryable: res.status >= 500 || res.status === 429,
    });
  }
  return data;
}

/* ------------------------------------------------------------------ orders */

/**
 * Create the order for a gift. The amount always comes from the server (full PRICE_INR, or
 * PRICE_INR minus EXIT_DISCOUNT_INR when routes accepted offer "exit"): nothing the browser
 * sends as a raw figure is trusted. `amountInr` is kept for older callers.
 */
export async function createOrder({ giftId, amountPaise, amountInr, notes = {} }) {
  const amount = Number.isInteger(amountPaise) ? amountPaise : Math.round(Number(amountInr) * 100);
  if (paymentProvider === 'demo') {
    return { provider: 'demo', orderId: `demo_${giftId}`, amount, currency: 'INR' };
  }
  if (paymentProvider !== 'razorpay') throw Object.assign(new Error('payments_unavailable'), { status: 503 });
  try {
    // receipt: our own reference (max 40 chars). notes: ids only, never names or messages.
    const data = await call('POST', '/orders', { body: { amount, currency: 'INR', receipt: giftId, notes: { giftId, ...notes } } });
    if (!data || !data.id) throw new GatewayError('gateway_error', { detail: 'order without id' });
    return { provider: 'razorpay', orderId: data.id, amount: data.amount, currency: data.currency, keyId: config.razorpay.keyId };
  } catch (err) {
    // Callers (routes) map this to 502 order_failed; keep `status` and `detail` for the log line.
    throw Object.assign(new Error('order_failed'), { status: 502, detail: err.detail || err.message });
  }
}

/** All payment attempts for an order (Razorpay returns them newest first). */
export async function fetchOrderPayments(orderId) {
  const data = await call('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
  return (data && Array.isArray(data.items)) ? data.items : [];
}

/* ------------------------------------------------------------------ payments */

/** The payment entity, or null if Razorpay has no such payment. */
export function fetchPayment(paymentId) {
  return call('GET', `/payments/${encodeURIComponent(paymentId)}`, { allow404: true });
}

/**
 * Capture an authorized payment. When it has been captured meanwhile (automatic capture), Razorpay
 * answers 400: the payment is fetched again and returned as it is.
 */
export async function capturePayment(paymentId, amount, currency = 'INR') {
  try {
    return await call('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { body: { amount, currency } });
  } catch (err) {
    if (err instanceof GatewayError && err.status === 400) {
      const p = await fetchPayment(paymentId);
      if (p && p.status === 'captured') return p;
    }
    throw err;
  }
}

/**
 * Ask Razorpay whether an order has been paid. Captured payments win; an authorized one is captured
 * first (so a gift is never activated on money that could still be released back). Returns the
 * captured payment entity or null. Network trouble returns null (callers try again later).
 * `expect` = { amount, currency } guards against activating on a different amount.
 */
export async function fetchOrderPaid(orderId, expect = null) {
  if (paymentProvider !== 'razorpay' || !orderId) return null;
  try {
    const items = await fetchOrderPayments(orderId);
    const ok = (p) => !expect || (p.amount === expect.amount && p.currency === (expect.currency || 'INR'));
    const captured = items.find((p) => p.status === 'captured' && ok(p));
    if (captured) return { ...captured, paymentId: captured.id };
    const authorized = items.find((p) => p.status === 'authorized' && ok(p));
    if (authorized) {
      const p = await capturePayment(authorized.id, authorized.amount, authorized.currency);
      if (p && p.status === 'captured') return { ...p, paymentId: p.id };
    }
    return null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ refunds */

/**
 * Refund a captured payment (normal speed, to the original payment method). `receipt` is our own
 * unique reference: an existing refund with the same receipt is returned instead of refunding twice.
 */
export async function createRefund(paymentId, { amount, notes = {}, receipt }) {
  if (receipt) {
    const existing = (await fetchRefunds(paymentId)).find((r) => r.receipt === receipt);
    if (existing) return existing;
  }
  return call('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, {
    body: { amount, speed: 'normal', notes, ...(receipt ? { receipt } : {}) },
  });
}

export async function fetchRefunds(paymentId) {
  const data = await call('GET', `/payments/${encodeURIComponent(paymentId)}/refunds`);
  return (data && Array.isArray(data.items)) ? data.items : [];
}

/* ------------------------------------------------------------------ signatures */

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  // Without a secret the HMAC key would be '' and anyone could compute a valid signature.
  if (!config.razorpay.keySecret || !orderId || !paymentId || !signature) return false;
  const expected = hmacHex(config.razorpay.keySecret, `${orderId}|${paymentId}`);
  return safeEqual(expected, String(signature));
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret || !signature) return false;
  const expected = hmacHex(config.razorpay.webhookSecret, rawBody);
  return safeEqual(expected, String(signature));
}

/** Only the payment fields we keep (no card, UPI id, bank, email or phone). */
export function paymentSummary(p) {
  if (!p) return null;
  return {
    id: p.id,
    orderId: p.order_id || '',
    amount: p.amount,
    currency: p.currency,
    status: p.status,
    method: typeof p.method === 'string' ? p.method.slice(0, 20) : '',
    captured: p.status === 'captured' || p.captured === true,
  };
}

/** Only the refund fields we keep. */
export function refundSummary(r) {
  if (!r) return null;
  return {
    id: r.id,
    paymentId: r.payment_id || '',
    amount: r.amount,
    currency: r.currency || 'INR',
    status: r.status || 'pending',
    receipt: r.receipt || '',
    createdAt: r.created_at ? r.created_at * 1000 : Date.now(),
  };
}
