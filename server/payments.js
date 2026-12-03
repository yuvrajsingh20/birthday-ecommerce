/**
 * Razorpay (Orders API + Checkout) with a demo mode for local testing.
 *
 * Flow: createOrder() when the gift is saved -> browser opens Razorpay Checkout -> the checkout
 * handler posts { razorpay_order_id, razorpay_payment_id, razorpay_signature } to
 * /api/gifts/:id/confirm -> verifyCheckoutSignature() -> gift becomes active.
 * The webhook (payment.captured / order.paid) and fetchOrderPaid() cover a closed tab.
 */
import { config, paymentProvider } from './config.js';
import { hmacHex, safeEqual } from './security.js';

const API = 'https://api.razorpay.com/v1';

function authHeader() {
  return 'Basic ' + Buffer.from(`${config.razorpay.keyId}:${config.razorpay.keySecret}`).toString('base64');
}

export function provider() {
  return paymentProvider;
}

export async function createOrder({ giftId, amountInr, notes = {} }) {
  if (paymentProvider === 'demo') {
    return { provider: 'demo', orderId: `demo_${giftId}`, amount: amountInr * 100, currency: 'INR' };
  }
  if (paymentProvider !== 'razorpay') throw Object.assign(new Error('payments_unavailable'), { status: 503 });
  const res = await fetch(`${API}/orders`, {
    method: 'POST',
    headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: amountInr * 100, currency: 'INR', receipt: giftId, notes: { giftId, ...notes } }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) {
    const err = new Error('order_failed');
    err.status = 502;
    err.detail = data && data.error ? data.error.description : `HTTP ${res.status}`;
    throw err;
  }
  return { provider: 'razorpay', orderId: data.id, amount: data.amount, currency: data.currency, keyId: config.razorpay.keyId };
}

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

/** Ask Razorpay whether an order has been paid (used when restoring after a closed tab). */
export async function fetchOrderPaid(orderId) {
  if (paymentProvider !== 'razorpay' || !orderId) return null;
  try {
    const res = await fetch(`${API}/orders/${encodeURIComponent(orderId)}/payments`, {
      headers: { Authorization: authHeader() },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const paid = (data.items || []).find((p) => p.status === 'captured' || p.status === 'authorized');
    return paid ? { paymentId: paid.id, status: paid.status } : null;
  } catch {
    return null;
  }
}
