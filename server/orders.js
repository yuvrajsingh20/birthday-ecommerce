/**
 * The life of a paid gift: activation after a verified payment, failed payments, duplicate payments,
 * refunds, deletion, expiry and the periodic maintenance pass. Used by routes.js (checkout, webhook,
 * owner actions) and scripts/admin.mjs (support actions).
 *
 * Rules that hold everywhere:
 * - A gift becomes active only for a CAPTURED payment whose order, amount and currency match it
 *   (or a demo payment outside production).
 * - Activation happens once and issues one invoice, however many confirmations/webhooks race.
 * - Every money event lands in the ledger (ids and amounts only).
 */
import { config } from './config.js';
import * as store from './store.js';
import * as payments from './payments.js';
import * as ledger from './ledger.js';
import { retention } from './business.js';
import { issueInvoice, readInvoice, invoiceView } from './invoices.js';
import { sendPurchase } from './analytics.js';
import { sendPurchase as sendMetaPurchase } from './meta.js';
import { sendPurchaseEmail } from './mail.js';
import { runAfterResponse } from './background.js';

const DAY = 24 * 3600 * 1000;
const RECONCILE_AFTER_MS = 15 * 60 * 1000;

export function giftStatus(gift) {
  if (!gift) return 'missing';
  if (gift.status === 'active' && gift.expiresAt && Date.now() > gift.expiresAt) return 'expired';
  return gift.status;
}

const isClosed = (gift) => gift.status === 'deleted' || gift.status === 'revoked';

/**
 * A free coupon order (₹0, no payment). It gets no invoice (nothing was sold) and is never reported
 * to GA4 or Meta as a purchase. The ₹0 check also keeps any other ₹0 gift out of invoicing.
 */
export const isFreeOrder = (gift) => Boolean(gift && gift.payment && (gift.payment.provider === 'free' || Number(gift.payment.amount) === 0));

/** The gift's photo file names (<uploadId>.<ext>), before its content is purged. */
const photoFiles = (g) => ((g.content && Array.isArray(g.content.photos)) ? g.content.photos.map((p) => p.file).filter(Boolean) : []);

/** A gift id is the private link: logs (which hosts keep) get only its first characters. */
export const logId = (id) => `${String(id).slice(0, 4)}…`;

/* ------------------------------------------------------------------ activation */

/**
 * Activate a pending gift for a verified payment. Idempotent: an active gift stays as it is, and a
 * different captured payment for it is recorded as a duplicate (to be refunded).
 * A free coupon order is activated only if its coupon can still be used, and takes one use as it is
 * (couponEnded: true and the gift stays pending otherwise). A paid order's coupon use is counted
 * once, when it activates.
 * Returns { gift, activated, duplicate, couponEnded }.
 */
export async function activate(giftId, { paymentId = '', method = '', via = 'checkout' } = {}) {
  let activated = false;
  let duplicate = false;
  let couponEnded = false;
  let invoiceError = null;
  const gift = await store.updateGift(giftId, async (g) => {
    if (g.status === 'active') {
      const isNew = paymentId && g.payment.provider === 'razorpay' && g.payment.paymentId && paymentId !== g.payment.paymentId;
      if (!isNew) return false;
      const dups = g.payment.duplicates || (g.payment.duplicates = []);
      if (dups.some((d) => d.paymentId === paymentId)) return false;
      dups.push({ paymentId, amount: g.payment.amount, at: Date.now(), via });
      duplicate = true;
      return undefined;
    }
    if (g.status !== 'pending') return false; // deleted / revoked gifts are never brought back
    const now = Date.now();
    const free = g.payment.provider === 'free';
    if (free) {
      // Under this gift's lock, and one conditional update in the coupon store: a limited free
      // coupon can't be used more often than allowed, however many buyers confirm at once.
      const code = g.payment.coupon && g.payment.coupon.code;
      if (!code || !(await store.claimFreeCouponUse(code, now))) {
        couponEnded = true;
        return false;
      }
    }
    g.status = 'active';
    g.activatedAt = now;
    g.expiresAt = now + config.linkExpiryDays * DAY;
    g.payment = { ...g.payment, paymentId, paidAt: now, via, method: method || g.payment.method || '', ...(free ? {} : { captured: true }) };
    if (!g.invoiceNo && !isFreeOrder(g)) {
      try {
        g.invoiceNo = (await issueInvoice(g, { now })).number;
      } catch (err) {
        // The customer still gets the gift; maintenance issues the missing invoice later.
        invoiceError = err;
      }
    }
    activated = true;
    return undefined;
  });
  if (!gift) return { gift: null, activated: false, duplicate: false, couponEnded };

  const base = { giftId, orderId: gift.payment.orderId, paymentId, amount: gift.payment.amount, currency: gift.payment.currency, method, via };
  if (activated) {
    console.log(`[gift] ${logId(giftId)} activated via ${via}`);
    await store.savePaymentIndex(paymentId, giftId, gift.payment.orderId).catch(() => {});
    // The photos now live in the gift's own folder: drop the originals so they stop being reachable
    // at /u/<file>. Not critical (stale uploads are pruned after a few days anyway).
    store.removeUploads(photoFiles(gift)).catch((err) => ledger.record('upload_cleanup_failed', { giftId, note: err.message }));
    const coupon = gift.payment.coupon && gift.payment.coupon.code ? gift.payment.coupon : null;
    const free = isFreeOrder(gift);
    await ledger.record('gift_activated', { ...base, invoiceNo: gift.invoiceNo, ...(coupon ? { note: `${free ? 'free ' : ''}coupon ${coupon.code}` } : {}) });
    if (invoiceError) await ledger.record('invoice_failed', { giftId, code: invoiceError.code, note: invoiceError.message });
    if (coupon && !free) {
      // A paid use always counts, even if the coupon was switched off or ended while the buyer paid
      // (free uses were taken above). Counting must never fail an activation that already happened.
      await store.recordCouponUse(coupon.code).catch((err) => ledger.record('coupon_count_failed', { giftId, note: `${coupon.code}: ${err.message}` }));
    }
    if (!free) {
      // Verified revenue only, once per gift, after the response (server/background.js keeps a
      // serverless function alive until these finish). Each save merges just its own stamp into a
      // fresh read, so it can never undo a later change. Free coupon orders are not purchases.
      runAfterResponse(() => sendPurchase(gift, (g) => store.updateGift(g.id, (fresh) => {
        fresh.analytics = { ...(fresh.analytics || {}), purchaseSentAt: g.analytics && g.analytics.purchaseSentAt };
      })), 'GA4 purchase');
      // Meta Conversions API (server/meta.js). Once reported, the IP address, user agent and browser
      // ids kept for it are dropped: only the stamp stays.
      runAfterResponse(() => sendMetaPurchase(gift, (stamp) => store.updateGift(gift.id, (fresh) => {
        fresh.meta = { purchaseSentAt: stamp.purchaseSentAt };
      })), 'Meta purchase');
    }
    // Buyer receipt with the gift link (only if they left an email + SMTP is configured).
    runAfterResponse(() => sendPurchaseEmail(gift, (g) => store.updateGift(g.id, (fresh) => {
      fresh.mail = { ...(fresh.mail || {}), ...(g.mail || {}) };
    })), 'purchase email');
  } else if (duplicate) {
    await store.savePaymentIndex(paymentId, giftId, gift.payment.orderId).catch(() => {});
    await ledger.record('duplicate_payment', { ...base, status: 'needs_refund', note: `gift already paid by ${gift.payment.paymentId}` });
  }
  return { gift, activated, duplicate, couponEnded };
}

/**
 * Check a checkout payment with Razorpay before activating: it must belong to the gift's order, be
 * for the gift's amount and currency, and be captured (an authorized payment is captured here).
 * Returns { ok: true, payment } or { ok: false, code, retryable }.
 */
export async function verifyGatewayPayment(gift, paymentId) {
  let p;
  try {
    p = await payments.fetchPayment(paymentId);
  } catch (err) {
    return { ok: false, code: err.retryable ? 'gateway_unavailable' : 'gateway_error', retryable: Boolean(err.retryable), detail: err.detail };
  }
  if (!p) return { ok: false, code: 'payment_not_found', retryable: false };
  if (p.order_id !== gift.payment.orderId || p.amount !== gift.payment.amount || p.currency !== gift.payment.currency) {
    return { ok: false, code: 'payment_mismatch', retryable: false, payment: payments.paymentSummary(p) };
  }
  if (p.status === 'authorized') {
    try {
      p = await payments.capturePayment(p.id, p.amount, p.currency);
    } catch (err) {
      return { ok: false, code: err.retryable ? 'gateway_unavailable' : 'capture_failed', retryable: Boolean(err.retryable), detail: err.detail };
    }
  }
  if (!p || p.status !== 'captured') return { ok: false, code: 'payment_not_captured', retryable: false, status: p && p.status };
  return { ok: true, payment: payments.paymentSummary(p) };
}

/**
 * A captured payment reported by a webhook (or found by reconcile). Activates the gift, or records
 * why it could not: no such gift (orphan), wrong amount, or a gift that was deleted/refunded.
 */
export async function handleCaptured({ orderId, payment, via = 'webhook', eventId = '' }) {
  const giftId = await store.giftIdForOrder(orderId);
  const gift = giftId ? await store.getGift(giftId) : null;
  const base = { giftId, orderId, paymentId: payment.id, amount: payment.amount, currency: payment.currency, method: payment.method, via, eventId };
  if (!gift || gift.payment.orderId !== orderId) {
    await ledger.record('orphan_payment', { ...base, status: 'needs_refund', note: 'captured payment without a matching gift' });
    return { outcome: 'orphan' };
  }
  // The payment that already paid for this gift (or an already-recorded duplicate): a repeat report
  // (order.paid after payment.captured, a retry, a late event after deletion) changes nothing.
  const known = payment.id === gift.payment.paymentId || (gift.payment.duplicates || []).some((d) => d.paymentId === payment.id);
  if (known) {
    await ledger.record('payment_already_recorded', { ...base, status: gift.status });
    return { outcome: 'already_recorded', gift };
  }
  if (payment.amount !== gift.payment.amount || payment.currency !== gift.payment.currency) {
    await ledger.record('amount_mismatch', { ...base, status: 'needs_review', note: `expected ${gift.payment.amount} ${gift.payment.currency}` });
    return { outcome: 'mismatch' };
  }
  if (isClosed(gift)) {
    await ledger.record('payment_for_closed_gift', { ...base, status: 'needs_refund', note: `gift is ${gift.status}` });
    return { outcome: 'closed' };
  }
  const r = await activate(gift.id, { paymentId: payment.id, method: payment.method, via });
  if (!r.gift) {
    // Removed while we were handling it (e.g. abandoned-gift cleanup): the money has no gift.
    await ledger.record('orphan_payment', { ...base, status: 'needs_refund', note: 'gift removed while the payment was being recorded' });
    return { outcome: 'orphan' };
  }
  if (isClosed(r.gift)) {
    await ledger.record('payment_for_closed_gift', { ...base, status: 'needs_refund', note: `gift is ${r.gift.status}` });
    return { outcome: 'closed' };
  }
  return { outcome: r.activated ? 'activated' : r.duplicate ? 'duplicate' : 'already_active', gift: r.gift };
}

/** A failed attempt (payment.failed). The gift stays pending; the last five failures are kept. */
export async function recordFailure({ orderId, payment, eventId = '' }) {
  const giftId = await store.giftIdForOrder(orderId);
  const code = payment.errorCode || '';
  const reason = payment.errorReason || '';
  if (giftId) {
    await store.updateGift(giftId, (g) => {
      if (g.status !== 'pending') return false;
      const list = g.payment.failures || (g.payment.failures = []);
      if (list.some((f) => f.paymentId === payment.id)) return false;
      list.push({ at: Date.now(), paymentId: payment.id, code, reason });
      while (list.length > 5) list.shift();
      return undefined;
    });
  }
  await ledger.record('payment_failed', { giftId, orderId, paymentId: payment.id, amount: payment.amount, currency: payment.currency, method: payment.method, code, note: reason, via: 'webhook', eventId });
}

/* ------------------------------------------------------------------ refunds */

const REFUND_RANK = { pending: 1, processed: 2, failed: 2 };

function refundedFor(g, paymentId) {
  return (g.payment.refunds || []).filter((r) => r.paymentId === paymentId && r.status !== 'failed').reduce((s, r) => s + r.amount, 0);
}

/**
 * Record a refund's state (refund.created / processed / failed webhooks, or our own request).
 * Webhooks can arrive out of order, so a final state is never replaced by 'pending'.
 */
export async function recordRefund({ refund, via = 'webhook', reason = '', eventId = '' }) {
  const giftId = await store.giftIdForPayment(refund.paymentId);
  if (!giftId) {
    // A refund for a payment with no gift (an orphan refunded by support): logged like any refund.
    await ledger.record(`refund_${refund.status}`, { paymentId: refund.paymentId, refundId: refund.id, amount: refund.amount, currency: refund.currency, status: refund.status, via, eventId, note: 'no gift for this payment' });
    return null;
  }
  let changed = false;
  const gift = await store.updateGift(giftId, (g) => {
    const list = g.payment.refunds || (g.payment.refunds = []);
    const i = list.findIndex((r) => r.id === refund.id);
    const prev = i >= 0 ? list[i] : null;
    if (prev && (REFUND_RANK[prev.status] || 0) > (REFUND_RANK[refund.status] || 0)) return false;
    if (prev && prev.status === refund.status) return false;
    const next = {
      id: refund.id,
      paymentId: refund.paymentId,
      amount: refund.amount,
      status: refund.status,
      createdAt: (prev && prev.createdAt) || refund.createdAt || Date.now(),
      via: (prev && prev.via) || via,
      ...(prev && prev.reason ? { reason: prev.reason } : reason ? { reason: reason.slice(0, 200) } : {}),
      ...(refund.status === 'processed' ? { processedAt: Date.now() } : {}),
    };
    if (i >= 0) list[i] = next; else list.push(next);
    g.payment.amountRefunded = refundedFor(g, g.payment.paymentId);
    changed = true;
    return undefined;
  });
  if (changed) {
    await ledger.record(`refund_${refund.status}`, { giftId, paymentId: refund.paymentId, refundId: refund.id, amount: refund.amount, currency: refund.currency, status: refund.status, via, eventId });
  }
  return gift;
}

/**
 * Refund a gift's payment through Razorpay (support action). Refunds the rest of the payment unless
 * amountInr is given; paymentId picks a duplicate payment. `revoke` also closes the link and deletes
 * the gift's content (used when an order is cancelled). Never refunds demo payments.
 */
export async function requestRefund(giftId, { amountInr, paymentId, reason = '', revoke = false } = {}) {
  const gift = await store.getGift(giftId);
  if (!gift) throw Object.assign(new Error('gift not found'), { code: 'not_found' });
  if (gift.payment.provider !== 'razorpay') throw Object.assign(new Error('not a Razorpay payment (demo gifts have nothing to refund)'), { code: 'not_refundable' });
  const known = [gift.payment.paymentId, ...((gift.payment.duplicates || []).map((d) => d.paymentId))].filter(Boolean);
  const pid = paymentId || gift.payment.paymentId;
  if (!pid || !known.includes(pid)) throw Object.assign(new Error(`payment ${pid || '(none)'} does not belong to this gift`), { code: 'unknown_payment' });
  const remaining = gift.payment.amount - refundedFor(gift, pid);
  if (remaining <= 0) throw Object.assign(new Error(`payment ${pid} has already been refunded in full`), { code: 'nothing_to_refund' });
  const amount = amountInr !== undefined && amountInr !== null && amountInr !== '' ? Math.round(Number(amountInr) * 100) : remaining;
  if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) {
    throw Object.assign(new Error(`refund amount must be between ₹0.01 and ₹${(remaining / 100).toFixed(2)}`), { code: 'bad_amount' });
  }
  const n = (gift.payment.refunds || []).filter((r) => r.paymentId === pid).length + 1;
  const receipt = `rf_${giftId}_${pid.slice(-8)}_${n}`; // our own reference, <= 40 characters
  await ledger.record('refund_requested', { giftId, paymentId: pid, amount, currency: gift.payment.currency, via: 'admin', note: reason });
  const raw = await payments.createRefund(pid, { amount, receipt, notes: { giftId, reason: String(reason).slice(0, 200) } });
  const refund = payments.refundSummary(raw);
  await recordRefund({ refund, via: 'admin', reason });
  if (revoke) await purgeGift(giftId, { by: 'support', status: 'revoked', reason: reason || 'refunded' });
  return refund;
}

/** Bring a gift's refund records up to date from Razorpay (support action / missed webhooks). */
export async function syncRefunds(giftId) {
  const gift = await store.getGift(giftId);
  if (!gift || gift.payment.provider !== 'razorpay') return [];
  const ids = [gift.payment.paymentId, ...((gift.payment.duplicates || []).map((d) => d.paymentId))].filter(Boolean);
  const out = [];
  for (const pid of ids) {
    for (const r of await payments.fetchRefunds(pid)) {
      const refund = payments.refundSummary(r);
      await recordRefund({ refund, via: 'sync' });
      out.push(refund);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ deletion */

/**
 * Close a gift and delete its content now: 'deleted' (the buyer or support asked) or 'revoked'
 * (cancelled and refunded). The record keeps its payment data and invoice number for accounting.
 */
export async function purgeGift(giftId, { by = 'owner', status = 'deleted', reason = '' } = {}) {
  let purged = false;
  const gift = await store.updateGift(giftId, (g) => {
    const now = Date.now();
    if (isClosed(g)) {
      if (status === 'revoked' && g.status === 'deleted') { g.status = 'revoked'; g.revokedAt = now; g.revokeReason = String(reason).slice(0, 200); return undefined; }
      return false;
    }
    g.statusBefore = g.status;
    if (status === 'revoked') {
      g.status = 'revoked';
      g.revokedAt = now;
      g.revokeReason = String(reason).slice(0, 200);
    } else {
      g.status = 'deleted';
      g.deletedAt = now;
      g.deletedBy = by;
    }
    g.mediaFiles = photoFiles(g); // exact names, so deletion doesn't depend on listing storage
    store.purgeContent(g, now);
    g.mediaPurgePending = true;
    purged = true;
    return undefined;
  });
  if (!gift) return null;
  if (purged) {
    await ledger.record(status === 'revoked' ? 'gift_revoked' : 'gift_deleted', { giftId, orderId: gift.payment.orderId, via: by, note: reason });
    await removeMediaFor(giftId);
  }
  return store.getGift(giftId);
}

/** Delete a gift's photos (gift folder + original uploads); on failure the flag stays set and maintenance retries. */
async function removeMediaFor(giftId) {
  try {
    const g = await store.readGiftFile(giftId);
    const files = (g && Array.isArray(g.mediaFiles)) ? g.mediaFiles : [];
    await store.removeGiftMedia(giftId, files);
    await store.removeUploads(files);
    await store.updateGift(giftId, (x) => {
      if (!x.mediaPurgePending && !x.mediaFiles) return false;
      delete x.mediaPurgePending;
      delete x.mediaFiles;
      return undefined;
    });
    return true;
  } catch (err) {
    console.error('[gift] media delete failed', logId(giftId), err.message || err);
    await ledger.record('media_delete_failed', { giftId, note: err.message });
    return false;
  }
}

/** First real (non-preview) opening of the gift: support uses it to judge cancellation requests. */
export function markOpened(giftId) {
  return store.updateGift(giftId, (g) => {
    if (g.firstOpenedAt || g.status !== 'active') return false;
    g.firstOpenedAt = Date.now();
    return undefined;
  }).catch((err) => console.error('[gift] could not record first opening', logId(giftId), err.message || err));
}

/* ------------------------------------------------------------------ reconcile + maintenance */

/** 'paid' (with the captured payment), 'unpaid', or 'unknown' when Razorpay could not be asked. */
async function orderPaymentState(gift) {
  try {
    const items = await payments.fetchOrderPayments(gift.payment.orderId);
    const match = (p) => p.amount === gift.payment.amount && p.currency === gift.payment.currency;
    let paid = items.find((p) => p.status === 'captured' && match(p));
    if (!paid) {
      const auth = items.find((p) => p.status === 'authorized' && match(p));
      if (auth) paid = await payments.capturePayment(auth.id, auth.amount, auth.currency);
    }
    if (paid && paid.status === 'captured') return { state: 'paid', payment: payments.paymentSummary(paid) };
    // Captured for the wrong amount: never activate on it; flag it for a person to look at.
    const odd = items.find((p) => p.status === 'captured');
    if (odd) {
      await ledger.record('amount_mismatch', { giftId: gift.id, orderId: gift.payment.orderId, paymentId: odd.id, amount: odd.amount, currency: odd.currency, via: 'reconcile', status: 'needs_review' });
      return { state: 'unknown' };
    }
    return { state: 'unpaid' };
  } catch {
    return { state: 'unknown' };
  }
}

/**
 * If Razorpay says this pending gift's order was paid, activate it now. Returns the latest gift and,
 * while it is still pending, what is known about its order: 'unpaid' when Razorpay confirmed nothing
 * was paid on it (or no money is involved: a demo gift, or one whose order was never created), and
 * 'unknown' when Razorpay could not be asked or a payment on it needs a person. Otherwise null.
 */
export async function reconcileGiftState(gift, via = 'reconcile') {
  if (!gift || gift.status !== 'pending') return { gift, orderState: null };
  if (gift.payment.provider !== 'razorpay' || !gift.payment.orderId) return { gift, orderState: 'unpaid' };
  if (payments.provider() !== 'razorpay') return { gift, orderState: 'unknown' };
  const s = await orderPaymentState(gift);
  if (s.state !== 'paid') return { gift, orderState: s.state };
  const r = await activate(gift.id, { paymentId: s.payment.id, method: s.payment.method, via });
  const latest = r.gift || gift;
  return { gift: latest, orderState: latest.status === 'pending' ? 'unknown' : null };
}

/** If Razorpay says this pending gift's order was paid, activate it now. Returns the latest gift. */
export async function reconcileGift(gift, via = 'reconcile') {
  return (await reconcileGiftState(gift, via)).gift;
}

/** The invoice for a gift with the payment's current refund state, or null when there is none. */
export async function invoiceFor(gift) {
  if (!gift || !gift.invoiceNo) return null;
  const record = await readInvoice(gift.invoiceNo);
  return record ? invoiceView(record, gift) : null;
}

/**
 * Periodic housekeeping (server/index.js runs it every few hours; `npm run admin -- maintenance`):
 * stale uploads; pending gifts (activate the paid ones, delete abandoned unpaid ones after the
 * retention period, never while Razorpay can't confirm they are unpaid); purge expired gifts;
 * retry failed media deletions and missing invoices; forget old webhook claims.
 */
export async function runMaintenance({ now = Date.now() } = {}) {
  const counts = { uploads: 0, activated: 0, abandoned: 0, expired: 0, media: 0, invoices: 0, events: 0 };
  counts.uploads = await store.pruneUploads(retention.uploadTtlMs).catch((err) => { console.error('[maintenance] uploads', err.message || err); return 0; });
  for (const id of await store.listGiftIds()) {
    let gift = await store.readGiftFile(id).catch(() => null);
    if (!gift || !gift.payment) continue;
    try {
      if (gift.status === 'pending') {
        const age = now - (gift.createdAt || 0);
        let state = 'unpaid';
        if (gift.payment.provider === 'razorpay' && gift.payment.orderId && age > RECONCILE_AFTER_MS && payments.provider() === 'razorpay') {
          const s = await orderPaymentState(gift);
          state = s.state;
          if (s.state === 'paid') {
            const r = await activate(id, { paymentId: s.payment.id, method: s.payment.method, via: 'reconcile' });
            if (r.activated) counts.activated++;
            continue;
          }
        } else if (gift.payment.provider === 'razorpay' && payments.provider() !== 'razorpay') {
          state = 'unknown'; // keys removed: we can't check, so we keep the gift
        }
        if (state === 'unpaid' && age > retention.pendingTtlMs) {
          // Delete only if, under the gift's lock, it is still unpaid: a payment may have been
          // confirmed (webhook, checkout) while we were asking Razorpay.
          const outcome = await store.withGiftLock(id, async () => {
            const fresh = await store.readGiftFile(id);
            if (!fresh || fresh.status !== 'pending' || now - (fresh.createdAt || 0) <= retention.pendingTtlMs) return 'changed';
            if (fresh.payment.provider === 'razorpay' && fresh.payment.orderId && payments.provider() === 'razorpay') {
              const again = await orderPaymentState(fresh);
              if (again.state !== 'unpaid') return again.state; // 'paid' is activated on the next pass / by the webhook
            }
            await store.removeGiftMedia(id, photoFiles(fresh));
            await store.deleteGiftRecord(id);
            if (fresh.payment.orderId) await store.deleteOrderIndex(fresh.payment.orderId); // free orders have none
            return 'deleted';
          });
          if (outcome === 'deleted') {
            await ledger.record('abandoned_deleted', { giftId: id, orderId: gift.payment.orderId, via: 'maintenance' });
            counts.abandoned++;
          } else if (outcome === 'paid') {
            const latest = await store.readGiftFile(id);
            const s2 = latest && latest.status === 'pending' ? await orderPaymentState(latest) : { state: 'gone' };
            if (s2.state === 'paid') { const r = await activate(id, { paymentId: s2.payment.id, method: s2.payment.method, via: 'reconcile' }); if (r.activated) counts.activated++; }
          }
        }
        continue;
      }
      if (gift.status === 'active' && !gift.invoiceNo && !isFreeOrder(gift)) {
        gift = await store.updateGift(id, async (g) => {
          if (g.status !== 'active' || g.invoiceNo || isFreeOrder(g)) return false;
          g.invoiceNo = (await issueInvoice(g, { now: g.payment.paidAt || now })).number;
          return undefined;
        });
        if (gift && gift.invoiceNo) { counts.invoices++; await ledger.record('invoice_issued_late', { giftId: id, invoiceNo: gift.invoiceNo }); }
      }
      if (gift && gift.status === 'active' && gift.expiresAt && now > gift.expiresAt && !gift.purgedAt) {
        await store.updateGift(id, (g) => {
          if (g.purgedAt) return false;
          g.mediaFiles = photoFiles(g);
          store.purgeContent(g, now);
          g.mediaPurgePending = true;
          return undefined;
        });
        await ledger.record('gift_expired', { giftId: id, via: 'maintenance' });
        counts.expired++;
        gift = await store.readGiftFile(id);
      }
      if (gift && gift.mediaPurgePending && await removeMediaFor(id)) counts.media++;
    } catch (err) {
      console.error('[maintenance]', logId(id), err.message || err);
    }
  }
  counts.events = await ledger.pruneEvents(retention.webhookEventTtlMs).catch(() => 0);
  return counts;
}
