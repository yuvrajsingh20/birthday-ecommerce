/**
 * Meta Conversions API: the server's copy of the money events in the funnel, sent straight to Meta,
 * so they count even when the browser pixel is blocked or the buyer never comes back from the UPI app.
 *
 *   AddPaymentInfo  when a Razorpay order is created for a gift (POST /api/gifts)
 *   Purchase        when its payment is verified (checkout confirmation, webhook or reconcile), once
 *
 * The browser sends the same two events with the same event ids (POST /api/gifts returns them), so
 * Meta counts each one once. Real (Razorpay) orders only, and only when META_PIXEL_ID and
 * META_CAPI_TOKEN are both set.
 *
 * What Meta receives: the event, the amount and currency, a one-way code for the order, the buyer's
 * mobile number and email SHA-256-hashed, the _fbp/_fbc browser ids, and the IP address and user
 * agent of the request that started the payment. Never names, messages, photos, PINs or gift links.
 * The IP address, user agent and browser ids are kept with the gift only until the purchase is reported.
 */
import { config } from './config.js';
import { sha256 } from './security.js';
import { transactionId } from './analytics.js';
import { detailsFor } from './occasion.js';

/**
 * Graph API origin: always Meta's in production. Outside production META_GRAPH_BASE may point the
 * client at the test suite's local mock (http://127.0.0.1:<port>).
 */
function graphBase() {
  const real = 'https://graph.facebook.com';
  const v = String(process.env.META_GRAPH_BASE || '').trim().replace(/\/+$/, '');
  if (!v || config.isProd) return real;
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(v) ? v : real;
}
const GRAPH = graphBase();
/** The birthday gift's product id; a Christmas gift has its own (server/occasion.js). */
export const PRODUCT_ID = detailsFor(null).product.id;
/** _fbp: fb.<subdomain index>.<creation ms>.<random>. _fbc: fb.<subdomain index>.<creation ms>.<fbclid>. */
const FBP = /^fb\.\d\.\d{10,13}\.\d{1,30}$/;
const FBC = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_\-.]{8,500}$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const IPV6 = /^[0-9a-f:]{2,39}$/i;

export function capiEnabled() {
  return Boolean(config.metaPixel.id && config.metaPixel.capiToken);
}

/** The id shared by the browser and server copies of an event. Never the gift id itself: that is the private link. */
export function metaEventId(kind, giftId) {
  return `${kind}_${sha256(`meta:${kind}:${giftId}`).slice(0, 24)}`;
}

/** Event ids the browser uses for its copies of this gift's events (null when the pixel is off). */
export function eventIds(giftId) {
  if (!config.metaPixel.id) return null;
  return { payinfo: metaEventId('payinfo', giftId), purchase: metaEventId('purchase', giftId) };
}

/**
 * What a new order keeps for the Conversions API: the browser's Meta ids (checked against their
 * formats, anything else dropped), and the IP address and user agent of the request.
 * Null when the Conversions API is off: then nothing is kept.
 */
export function captureContext({ input, ip, userAgent }) {
  if (!capiEnabled()) return null;
  const out = {};
  if (input && typeof input === 'object') {
    if (typeof input.fbp === 'string' && FBP.test(input.fbp)) out.fbp = input.fbp;
    if (typeof input.fbc === 'string' && FBC.test(input.fbc)) out.fbc = input.fbc;
  }
  if (typeof ip === 'string' && (IPV4.test(ip) || (IPV6.test(ip) && ip.includes(':')))) out.ip = ip;
  const ua = String(userAgent || '').slice(0, 512);
  if (ua) out.ua = ua;
  return Object.keys(out).length ? out : null;
}

/** Meta's normalisation: email trimmed and lowercased; phone as digits with the country code (91). */
export function hashedContact(contact) {
  const out = {};
  if (!contact) return out;
  const email = typeof contact.email === 'string' ? contact.email.trim().toLowerCase() : '';
  if (email) out.em = [sha256(email)];
  // validate.js keeps Indian mobiles as their 10 digits (no +91 or leading 0).
  if (typeof contact.phone === 'string' && /^[6-9]\d{9}$/.test(contact.phone)) {
    out.ph = [sha256(`91${contact.phone}`)];
    out.country = [sha256('in')];
  }
  return out;
}

export function userData(gift) {
  const ctx = gift.meta || {};
  const ud = hashedContact(gift.contact);
  if (ctx.fbp) ud.fbp = ctx.fbp;
  if (ctx.fbc) ud.fbc = ctx.fbc;
  if (ctx.ip) ud.client_ip_address = ctx.ip;
  if (ctx.ua) ud.client_user_agent = ctx.ua;
  return ud;
}

function pageUrl(pathName) {
  const origin = (config.siteUrl || config.baseUrl || `http://localhost:${config.port}`).replace(/\/+$/, '');
  return `${origin}${pathName}`;
}

/** One Conversions API event for a gift (exported for tests). */
export function buildEvent(name, gift, { time = Date.now() } = {}) {
  const value = Math.round(Number(gift.payment && gift.payment.amount) || config.priceInr * 100) / 100;
  const purchase = name === 'Purchase';
  // Birthday and Christmas gifts are two products, so ads for each can be judged on their own sales.
  const { builderPath, product } = detailsFor(gift);
  return {
    event_name: name,
    event_time: Math.floor(time / 1000),
    event_id: metaEventId(purchase ? 'purchase' : 'payinfo', gift.id),
    action_source: 'website',
    event_source_url: pageUrl(purchase ? '/thank-you' : builderPath),
    user_data: userData(gift),
    custom_data: {
      currency: 'INR',
      value,
      content_ids: [product.id],
      content_type: 'product',
      contents: [{ id: product.id, quantity: 1, item_price: value }],
      ...(purchase ? { order_id: transactionId(gift) } : {}),
    },
  };
}

/** POST events to Meta. One retry for network errors, 429 and 5xx. Never throws. */
async function post(events) {
  const { id, capiToken, apiVersion, testEventCode } = config.metaPixel;
  // The token goes in the body, not the URL, so it never lands in request logs.
  const body = JSON.stringify({ data: events, access_token: capiToken, ...(testEventCode ? { test_event_code: testEventCode } : {}) });
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${GRAPH}/${apiVersion}/${id}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return true;
      const text = (await res.text().catch(() => '')).slice(0, 300);
      if (res.status !== 429 && res.status < 500) {
        // A bad token or payload: trying again won't help.
        console.warn(`[meta] ${events[0].event_name} rejected: ${res.status} ${text}`);
        return false;
      }
      console.warn(`[meta] ${events[0].event_name} not accepted: ${res.status} ${text}`);
    } catch (err) {
      console.warn(`[meta] ${events[0].event_name} not sent:`, (err && err.message) || err);
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

/**
 * Real (Razorpay) orders that carry the buyer's user agent: Meta rejects a website event without
 * client_user_agent (e.g. an order made before this code captured it).
 */
// Paid Razorpay orders only: never a demo or a free (₹0) coupon order, which isn't a purchase.
const isRealOrder = (gift) => Boolean(gift && gift.payment && gift.payment.provider === 'razorpay' && Number(gift.payment.amount) > 0 && gift.meta && gift.meta.ua);

/** A Razorpay order was created: the buyer pressed Pay. */
export async function sendAddPaymentInfo(gift) {
  if (!capiEnabled() || !isRealOrder(gift)) return false;
  return post([buildEvent('AddPaymentInfo', gift, { time: gift.createdAt || Date.now() })]);
}

/**
 * A verified payment, reported once per gift. On success `save(stamp)` records it, and should drop
 * the IP address, user agent and browser ids, which are no longer needed.
 */
export async function sendPurchase(gift, save) {
  if (!capiEnabled() || !isRealOrder(gift)) return false;
  if (gift.meta && gift.meta.purchaseSentAt) return false;
  const ok = await post([buildEvent('Purchase', gift, { time: gift.payment.paidAt || Date.now() })]);
  if (ok && save) await save({ purchaseSentAt: Date.now() });
  return ok;
}
