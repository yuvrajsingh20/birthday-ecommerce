/**
 * Checkout coupon codes, managed in the /secret admin.
 *
 *   flat  ₹N off PRICE_INR (the price never goes below ₹1, Razorpay's minimum order)
 *   free  ₹0: no Razorpay order; the gift is made on confirmation (payment.provider 'free')
 *
 * A coupon can be switched off, end on a date ("ends on", India time) and stop after a number of
 * uses. A use is counted when a gift is activated: paid uses always count (the buyer already paid,
 * so they are never refused), free uses are claimed atomically and refused once the coupon can't be
 * used any more. A coupon and the comeback ("exit") offer never stack: the lower price wins.
 *
 * Only this module and the store know about coupons. Paths that don't involve a coupon (an order
 * without a code, the config, the orders list) never touch the coupon store, so a missing coupons
 * table can't break checkout.
 */
import { HttpError } from './http.js';

const IST_OFFSET_MS = 330 * 60 * 1000;
const CODE_RE = /^[A-Z0-9]{3,20}$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const MAX_USES_LIMIT = 1_000_000;

/** 'wish 20' / 'Wish-20' -> 'WISH20'. The result may still be invalid: check it with isCode(). */
export function normalizeCode(raw) {
  return String(raw ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function isCode(code) {
  return typeof code === 'string' && CODE_RE.test(code);
}

/**
 * 'YYYY-MM-DD' -> the coupon's exclusive end: 00:00 India time on the day after (so "ends on 31 Dec"
 * works all of 31 Dec in India). null for an impossible date (2026-02-31 is rejected, not rolled over).
 */
export function endOfDayIst(day) {
  const m = DATE_RE.exec(String(day || ''));
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const start = Date.UTC(y, mo - 1, d);
  const check = new Date(start);
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return Date.UTC(y, mo - 1, d + 1) - IST_OFFSET_MS;
}

/** The last day a coupon works ('YYYY-MM-DD', India time) for its exclusive end; null when it never ends. */
export function endsOnFor(expiresAt) {
  if (expiresAt === null || expiresAt === undefined) return null;
  return new Date(Number(expiresAt) + IST_OFFSET_MS - 1).toISOString().slice(0, 10);
}

/** Today in India time, 'YYYY-MM-DD'. */
export function todayIst(now = Date.now()) {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 'off' | 'expired' | 'used_up' | 'live' (first match wins). */
export function couponStatus(c, now = Date.now()) {
  if (!c.active) return 'off';
  if (c.expiresAt !== null && c.expiresAt !== undefined && now >= Number(c.expiresAt)) return 'expired';
  if (c.maxUses !== null && c.maxUses !== undefined && c.usedCount >= c.maxUses) return 'used_up';
  return 'live';
}

/** What a buyer is told. A switched-off code reads like an unknown one: it never reveals that it exists. */
export function publicReason(status) {
  return status === 'expired' || status === 'used_up' ? status : 'not_found';
}

/**
 * The price to charge. Kept identical to public/js/core/pricing.js (tests/unit/coupon-pricing.test.mjs
 * checks both): the comeback offer and a coupon never stack; the lower price wins and a tie goes to
 * the coupon (the buyer typed it on purpose). A flat coupon never makes the price ₹0.
 */
export function priceFor({ priceInr, exitOffInr = 0, exit = false, coupon = null }) {
  const exitOk = exit && exitOffInr > 0 && exitOffInr < priceInr;
  const exitPrice = exitOk ? priceInr - exitOffInr : priceInr;
  if (coupon) {
    const couponPrice = coupon.kind === 'free' ? 0 : Math.max(1, priceInr - Math.max(0, Math.round(Number(coupon.amountInr) || 0)));
    if (couponPrice <= exitPrice) {
      return { amountInr: couponPrice, applied: 'coupon', offInr: priceInr - couponPrice, coupon: { code: coupon.code, kind: coupon.kind } };
    }
  }
  if (exitOk) return { amountInr: exitPrice, applied: 'exit', offInr: exitOffInr, coupon: null };
  return { amountInr: priceInr, applied: null, offInr: 0, coupon: null };
}

/** What the checkout's coupon box gets back for a usable code. */
export function publicView(c, priceInr) {
  const p = priceFor({ priceInr, coupon: c });
  return { code: c.code, kind: c.kind, offInr: p.offInr, finalInr: p.amountInr, priceInr };
}

/** One coupon in the admin list. */
export function adminView(c, priceInr, now = Date.now()) {
  const p = priceFor({ priceInr, coupon: c });
  return {
    code: c.code,
    kind: c.kind,
    amountInr: c.kind === 'free' ? 0 : c.amountInr,
    active: Boolean(c.active),
    maxUses: c.maxUses ?? null,
    usedCount: c.usedCount || 0,
    endsOn: endsOnFor(c.expiresAt),
    status: couponStatus(c, now),
    finalInr: p.amountInr,
    createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : null,
  };
}

/**
 * Turn a coupon store failure into the answer routes give: 503 'coupons_unavailable' (for example
 * the coupons table hasn't been created on this database yet). Errors with their own HTTP meaning
 * pass through.
 */
export function storeError(err) {
  if (err instanceof HttpError) return err;
  console.error('[coupons] store unavailable:', err && (err.code || ''), err && err.message ? String(err.message).slice(0, 200) : err);
  return new HttpError(503, 'coupons_unavailable');
}

/**
 * Validate the admin's new-coupon form. Returns the record to store, or throws
 * HttpError(400, 'invalid', { field, reason }).
 */
export function validateNewCoupon(body, priceInr, now = Date.now()) {
  const bad = (field, reason) => new HttpError(400, 'invalid', { field, reason });
  const b = body && typeof body === 'object' ? body : {};
  const code = normalizeCode(b.code);
  if (!code) throw bad('code', 'required');
  if (!isCode(code)) throw bad('code', 'format');
  const kind = b.kind === 'free' ? 'free' : b.kind === 'flat' ? 'flat' : '';
  if (!kind) throw bad('kind', 'required');
  let amountInr = 0;
  if (kind === 'flat') {
    const raw = b.amountInr;
    if (raw === undefined || raw === null || raw === '') throw bad('amountInr', 'required');
    amountInr = Number(raw);
    if (!Number.isInteger(amountInr) || amountInr < 1) throw bad('amountInr', 'format');
    // ₹ off as big as the price would make it free: that is what the Free kind is for.
    if (amountInr >= priceInr) throw bad('amountInr', 'too_big');
  }
  let maxUses = null;
  if (b.maxUses !== undefined && b.maxUses !== null && b.maxUses !== '') {
    maxUses = Number(b.maxUses);
    if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > MAX_USES_LIMIT) throw bad('maxUses', 'format');
  }
  let expiresAt = null;
  if (b.endsOn !== undefined && b.endsOn !== null && b.endsOn !== '') {
    expiresAt = endOfDayIst(b.endsOn);
    if (expiresAt === null) throw bad('endsOn', 'format');
    if (expiresAt <= now) throw bad('endsOn', 'past');
  }
  return { code, kind, amountInr, active: true, maxUses, usedCount: 0, expiresAt, createdAt: now, updatedAt: now };
}
