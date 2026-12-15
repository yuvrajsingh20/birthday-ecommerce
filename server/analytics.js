/**
 * Server-side analytics (see docs/seo/ORGANIC_ANALYTICS_SPEC.md).
 *
 * The purchase event is sent from here, after the payment is verified, never from the browser:
 * a browser "purchase" can be faked, fired twice, or lost when the tab closes. It goes to GA4 via
 * the Measurement Protocol when GA4_MEASUREMENT_ID and GA4_API_SECRET are set, once per gift.
 *
 * Privacy: no names, letters, photos, PINs, phone numbers, emails or gift links are ever sent.
 * The transaction id is a one-way hash of the gift id (the gift id itself is the private link).
 */
import { config } from './config.js';
import { sha256 } from './security.js';
import { detailsFor } from './occasion.js';

const MP_URL = 'https://www.google-analytics.com/mp/collect';
const TRAFFIC_TYPES = new Set(['search', 'ai_assistant', 'social', 'referral', 'campaign', 'direct', 'internal']);
const SAFE = /^[A-Za-z0-9 ._+\-]{1,60}$/;

/**
 * Attribution sent by the builder with a new gift. Everything is checked against strict patterns
 * so free text (which could hold personal data) can't get through, and unknown fields are dropped.
 */
export function cleanAttribution(input) {
  if (!input || typeof input !== 'object') return null;
  const out = {};
  if (typeof input.cid === 'string' && /^\d{1,12}\.\d{1,12}$/.test(input.cid)) out.cid = input.cid;
  if (typeof input.sid === 'string' && /^\d{1,20}$/.test(input.sid)) out.sid = input.sid;
  // A site path only: never a gift link (/g/…), never a query string.
  if (typeof input.landing === 'string' && /^\/[a-z0-9\-/]{0,80}$/.test(input.landing) && !/^\/(g|m|u|api)\//.test(input.landing)) out.landing = input.landing;
  for (const k of ['source', 'medium', 'campaign']) if (typeof input[k] === 'string' && SAFE.test(input[k])) out[k] = input[k].toLowerCase();
  if (typeof input.ref === 'string' && /^[a-z0-9.-]{1,80}$/.test(input.ref)) out.ref = input.ref;
  if (typeof input.type === 'string' && TRAFFIC_TYPES.has(input.type)) out.type = input.type;
  return Object.keys(out).length ? out : null;
}

export const transactionId = (gift) => `bs_${sha256(`purchase:${gift.id}`).slice(0, 20)}`;

export function purchaseEnabled() {
  return Boolean(config.ga4.measurementId && config.ga4.apiSecret);
}

/** Build the Measurement Protocol body for a paid gift (exported for tests). */
export function purchasePayload(gift) {
  const a = gift.analytics || {};
  const { product } = detailsFor(gift);
  const value = Math.round(Number(gift.payment && gift.payment.amount) || config.priceInr * 100) / 100;
  // Without the browser's GA client id the sale still counts, just without a traffic source.
  const clientId = a.cid || `${Math.floor(Math.random() * 1e9)}.${Math.floor(Date.now() / 1000)}`;
  const params = {
    transaction_id: transactionId(gift),
    value,
    currency: 'INR',
    items: [{ item_id: product.id, item_name: product.name, price: value, quantity: 1 }],
    gift_language: gift.lang === 'hi' ? 'hi' : 'en',
    engagement_time_msec: 1,
  };
  if (a.sid) params.session_id = a.sid;
  if (a.landing) params.landing_page = a.landing;
  if (a.type) params.traffic_type = a.type;
  return { client_id: clientId, non_personalized_ads: true, events: [{ name: 'purchase', params }] };
}

/**
 * Send the purchase once. Real (Razorpay) payments only: demo activations are not revenue.
 * Never throws: analytics must not break activation.
 */
export async function sendPurchase(gift, save) {
  try {
    // Paid Razorpay orders only (never a demo or a free ₹0 coupon order).
    if (!purchaseEnabled() || !gift || gift.payment.provider !== 'razorpay' || !(Number(gift.payment.amount) > 0)) return false;
    if (gift.analytics && gift.analytics.purchaseSentAt) return false;
    const url = `${MP_URL}?measurement_id=${encodeURIComponent(config.ga4.measurementId)}&api_secret=${encodeURIComponent(config.ga4.apiSecret)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(purchasePayload(gift)),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) { console.warn('[analytics] purchase not accepted:', res.status); return false; }
    gift.analytics = { ...(gift.analytics || {}), purchaseSentAt: Date.now() };
    if (save) await save(gift);
    return true;
  } catch (err) {
    console.warn('[analytics] purchase not sent:', err.message || err);
    return false;
  }
}
