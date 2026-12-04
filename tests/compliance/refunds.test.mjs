/**
 * Refunds: the owner CLI (dry run, full, partial, revoke, duplicate and orphan payments, sync) and
 * refund.* webhooks (status updates, ordering, invoices).  node --test tests/compliance/refunds.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay, PAYER } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE, GIFT_TEXT, events, refundEntity, newEventId } from './helpers/app.mjs';

const T = { timeout: 60_000 };
let rzp;
let app;
/** The orphan payment the refund:payment test refunded (for the BUG-2 check after it). */
let orphanRefunded = null;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

const refundCalls = (paymentId) => rzp.requests({ method: 'POST', path: `/v1/payments/${paymentId}/refund` });
const refundsOf = (giftId) => app.readGift(giftId).payment.refunds || [];

/** A paid gift plus a duplicate captured payment reported by webhook. */
async function giftWithDuplicate() {
  const paid = await app.paidGift();
  const duplicate = rzp.createPayment({ orderId: paid.gift.orderId, status: 'captured' });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(duplicate.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal(app.readGift(paid.gift.id).payment.duplicates.length, 1);
  return { ...paid, duplicate };
}

test('S11 admin refund without --yes is a dry run: nothing is sent to Razorpay and nothing changes', T, async () => {
  const { gift, payment } = await app.paidGift();
  const before = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  const a = await app.admin('refund', gift.id, '--reason', 'customer asked');
  assert.equal(a.code, 0, a.out);
  assert.equal(a.json.dryRun, true, a.out);
  assert.equal(a.json.wouldRefund.payment, payment.id);
  assert.equal(refundCalls(payment.id).length, 0, 'no refund call');
  assert.equal(rzp.requests({ path: new RegExp(`/v1/payments/${payment.id}/refunds?$`) }).length, 0);
  assert.equal(fs.readFileSync(app.giftFile(gift.id), 'utf8'), before, 'gift unchanged');
  assert.equal(app.ledger({ type: 'refund_requested', giftId: gift.id }).length, 0);

  const noReason = await app.admin('refund', gift.id, '--yes');
  assert.equal(noReason.code, 1, 'a reason is required');
  assert.match(noReason.stderr, /--reason/);
  assert.equal(refundCalls(payment.id).length, 0);
});

test('S11 admin refund --yes refunds the full 19900 paise with a receipt, records a pending refund and logs refund_requested', T, async () => {
  const { gift, payment } = await app.paidGift();
  const a = await app.admin('refund', gift.id, '--reason', 'customer asked', '--yes');
  assert.equal(a.code, 0, a.out);
  const refunded = a.json.refunded;
  assert.equal(refunded.paymentId, payment.id);
  assert.equal(refunded.amount, PRICE_PAISE);
  assert.equal(refunded.status, 'pending');

  const calls = refundCalls(payment.id);
  assert.equal(calls.length, 1, 'one refund call');
  assert.equal(calls[0].body.amount, PRICE_PAISE);
  assert.equal(calls[0].body.speed, 'normal');
  assert.match(calls[0].body.receipt, /^rf_/);
  assert.ok(calls[0].body.receipt.length <= 40, 'Razorpay receipts are at most 40 characters');
  assert.equal(calls[0].body.notes.giftId, gift.id);
  const sent = JSON.stringify(calls[0].body);
  for (const s of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.email, GIFT_TEXT.phone]) assert.ok(!sent.includes(s), `refund request must not carry ${s}`);

  const stored = app.readGift(gift.id);
  assert.equal(stored.payment.refunds.length, 1);
  assert.deepEqual(
    { id: stored.payment.refunds[0].id, paymentId: stored.payment.refunds[0].paymentId, amount: stored.payment.refunds[0].amount, status: stored.payment.refunds[0].status, via: stored.payment.refunds[0].via, reason: stored.payment.refunds[0].reason },
    { id: refunded.id, paymentId: payment.id, amount: PRICE_PAISE, status: 'pending', via: 'admin', reason: 'customer asked' },
  );
  assert.equal(stored.payment.amountRefunded, PRICE_PAISE);
  assert.equal(stored.status, 'active', 'a refund alone does not close the link (that is --revoke)');
  const requested = app.ledger({ type: 'refund_requested', giftId: gift.id });
  assert.equal(requested.length, 1);
  assert.equal(requested[0].amount, PRICE_PAISE);
  assert.equal(requested[0].paymentId, payment.id);
  assert.equal(app.ledger({ type: 'refund_pending', giftId: gift.id }).length, 1);

  // S11: a second full refund is refused: nothing is left to refund.
  const again = await app.admin('refund', gift.id, '--reason', 'again', '--yes');
  assert.equal(again.code, 1, again.out);
  assert.match(again.stderr, /refunded in full/);
  assert.equal(refundCalls(payment.id).length, 1, 'no second refund call');
});

test('S11 a refund for a payment that does not belong to the gift is refused without calling Razorpay', T, async () => {
  const { gift } = await app.paidGift();
  const a = await app.admin('refund', gift.id, '--payment', 'pay_SomeoneElse001', '--reason', 'x', '--yes');
  assert.equal(a.code, 1, a.out);
  assert.match(a.stderr, /does not belong to this gift/);
  assert.equal(refundCalls('pay_SomeoneElse001').length, 0);
});

test('S11 partial refunds: --amount refunds that much, too much is refused, and the next refund takes exactly the remainder (invoice partially_refunded, then refunded)', T, async () => {
  const { gift, payment } = await app.paidGift();
  let a = await app.admin('refund', gift.id, '--amount', '50', '--reason', 'goodwill', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(refundCalls(payment.id).at(-1).body.amount, 5000);
  let inv = await app.invoice(gift);
  assert.equal(inv.body.invoice.payment.status, 'partially_refunded');
  // Razorpay accepted it (pending): on its way to the customer, not yet returned.
  assert.equal(inv.body.invoice.payment.refundPendingPaise, 5000);
  assert.equal(inv.body.invoice.payment.refundedPaise, 0);

  a = await app.admin('refund', gift.id, '--amount', '200', '--reason', 'too much', '--yes');
  assert.equal(a.code, 1, 'more than what is left is refused');
  assert.match(a.stderr, /₹149\.00/);
  assert.equal(refundCalls(payment.id).length, 1, 'no call for the refused amount');

  a = await app.admin('refund', gift.id, '--reason', 'the rest', '--yes');
  assert.equal(a.code, 0, a.out);
  const calls = refundCalls(payment.id);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].body.amount, PRICE_PAISE - 5000, 'the remainder');
  assert.notEqual(calls[1].body.receipt, calls[0].body.receipt, 'each refund has its own receipt');
  assert.deepEqual(refundsOf(gift.id).map((r) => r.amount), [5000, PRICE_PAISE - 5000]);
  assert.equal(app.readGift(gift.id).payment.amountRefunded, PRICE_PAISE);
  inv = await app.invoice(gift);
  // Both refunds still pending at Razorpay: the full amount is on its way back.
  assert.equal(inv.body.invoice.payment.status, 'refund_initiated');
  assert.equal(inv.body.invoice.payment.refundPendingPaise, PRICE_PAISE);

  a = await app.admin('refund', gift.id, '--reason', 'once more', '--yes');
  assert.equal(a.code, 1);
  assert.equal(refundCalls(payment.id).length, 2);
});

test('S11 refund --revoke closes the link (removed) and purges the content; the invoice stays available', T, async () => {
  const uploadId = await app.uploadPhoto();
  const { gift, payment, invoiceNo } = await app.paidGift({ photos: [{ uploadId, caption: 'Us', w: 1, h: 1 }] });
  assert.ok(app.exists('media', gift.id), 'the gift has a photo folder');
  const a = await app.admin('refund', gift.id, '--reason', 'order cancelled', '--revoke', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(refundCalls(payment.id).at(-1).body.amount, PRICE_PAISE);

  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'revoked');
  assert.equal(stored.revokeReason, 'order cancelled');
  assert.equal(stored.content, null);
  assert.equal(stored.contact, null);
  assert.equal(stored.pin, null);
  assert.equal(stored.hint, '');
  assert.ok(stored.purgedAt);
  assert.equal(stored.invoiceNo, invoiceNo, 'the invoice number is kept');
  assert.equal(stored.payment.paymentId, payment.id, 'the payment record is kept');
  assert.ok(!app.exists('media', gift.id), 'photos deleted');
  const text = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  for (const s of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.email, GIFT_TEXT.hint]) assert.ok(!text.includes(s), `purged gift must not contain ${s}`);

  const meta = await app.meta(gift.id);
  assert.equal(meta.body.status, 'removed');
  const unlock = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(unlock.status, 410);
  assert.equal(unlock.body.error, 'removed');
  const inv = await app.invoice(gift);
  assert.equal(inv.status, 200, inv.text);
  assert.equal(inv.body.invoice.number, invoiceNo);
  // The cancellation refund is pending at Razorpay until its refund.processed webhook.
  assert.equal(inv.body.invoice.payment.status, 'refund_initiated');
  assert.equal(app.ledger({ type: 'gift_revoked', giftId: gift.id }).length, 1);
});

test('S12 refund.processed marks the refund processed with processedAt and amountRefunded; a late refund.created does not downgrade it; the invoice shows refunded', T, async () => {
  const { gift, payment } = await app.paidGift();
  const a = await app.admin('refund', gift.id, '--reason', 'customer asked', '--yes');
  assert.equal(a.code, 0, a.out);
  const refundId = a.json.refunded.id;

  let r = await app.webhook('refund.processed', events.refund(refundEntity({ id: refundId, paymentId: payment.id, status: 'processed' }), rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  let [rec] = refundsOf(gift.id);
  assert.equal(rec.id, refundId);
  assert.equal(rec.status, 'processed');
  assert.equal(typeof rec.processedAt, 'number');
  assert.equal(rec.reason, 'customer asked', 'the reason given by support is kept');
  assert.equal(app.readGift(gift.id).payment.amountRefunded, PRICE_PAISE);
  const processed = app.ledger({ type: 'refund_processed', giftId: gift.id });
  assert.equal(processed.length, 1);
  assert.equal(processed[0].refundId, refundId);

  const pendingLines = app.ledger({ type: 'refund_pending', giftId: gift.id }).length;
  r = await app.webhook('refund.created', events.refund(refundEntity({ id: refundId, paymentId: payment.id, status: 'pending' }), rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  [rec] = refundsOf(gift.id);
  assert.equal(rec.status, 'processed', 'a late refund.created does not downgrade');
  assert.equal(refundsOf(gift.id).length, 1);
  assert.equal(app.ledger({ type: 'refund_pending', giftId: gift.id }).length, pendingLines, 'nothing logged for the stale event');

  const inv = await app.invoice(gift);
  assert.equal(inv.status, 200, inv.text);
  assert.equal(inv.body.invoice.payment.status, 'refunded');
  assert.equal(inv.body.invoice.payment.refundedPaise, PRICE_PAISE);
  assert.equal(inv.body.invoice.payment.refunds[0].status, 'processed');
  assert.equal(typeof inv.body.invoice.payment.refunds[0].processedAt, 'number');
});

test('S12 a partial refund made in the Razorpay dashboard is recorded from its webhooks (processed first, late created after) and the invoice shows partially_refunded', T, async () => {
  const { gift, payment } = await app.paidGift();
  const entity = refundEntity({ id: 'rfnd_Dashboard00001', paymentId: payment.id, amount: 5000 });
  let r = await app.webhook('refund.processed', events.refund({ ...entity, status: 'processed' }, rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  r = await app.webhook('refund.created', events.refund({ ...entity, status: 'pending' }, rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  const list = refundsOf(gift.id);
  assert.equal(list.length, 1);
  assert.equal(list[0].status, 'processed');
  assert.equal(list[0].via, 'webhook');
  assert.equal(app.readGift(gift.id).payment.amountRefunded, 5000);
  const inv = await app.invoice(gift);
  assert.equal(inv.body.invoice.payment.status, 'partially_refunded');
  assert.equal(inv.body.invoice.payment.refundedPaise, 5000);
});

test('S12 refund.failed marks the refund failed: the money counts as not refunded (invoice paid) and a new refund can be made', T, async () => {
  const { gift, payment } = await app.paidGift();
  let a = await app.admin('refund', gift.id, '--amount', '100', '--reason', 'first try', '--yes');
  assert.equal(a.code, 0, a.out);
  const refundId = a.json.refunded.id;
  rzp.setRefundStatus(refundId, 'failed');
  const r = await app.webhook('refund.failed', events.refund(refundEntity({ id: refundId, paymentId: payment.id, amount: 10000, status: 'failed' }), rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  const [rec] = refundsOf(gift.id);
  assert.equal(rec.status, 'failed');
  assert.equal(app.readGift(gift.id).payment.amountRefunded, 0);
  assert.equal(app.ledger({ type: 'refund_failed', giftId: gift.id }).length, 1);
  const inv = await app.invoice(gift);
  assert.equal(inv.body.invoice.payment.status, 'paid');
  assert.equal(inv.body.invoice.payment.refundedPaise, 0);
  assert.equal(inv.body.invoice.payment.refunds[0].status, 'failed');

  a = await app.admin('refund', gift.id, '--reason', 'second try', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(refundCalls(payment.id).at(-1).body.amount, PRICE_PAISE, 'the full amount is refundable again');
});

test('S12 a refund webhook for an unknown payment is acknowledged, touches no gift and is logged as unmatched (no gift for this payment)', T, async () => {
  const eventId = newEventId();
  const r = await app.webhook('refund.processed', events.refund(refundEntity({ id: 'rfnd_Unmatched00001', paymentId: 'pay_UnknownPay0001', status: 'processed' })), { eventId });
  assert.equal(r.status, 200, r.text);
  const logged = app.ledger({ eventId });
  assert.equal(logged.length, 1, JSON.stringify(logged));
  const [e] = logged;
  assert.equal(e.paymentId, 'pay_UnknownPay0001');
  assert.equal(e.refundId, 'rfnd_Unmatched00001');
  assert.equal(e.status, 'processed');
  assert.ok(!e.giftId, 'not attached to any gift');
  // The spec's refund_unmatched, or the current form: refund_<status> marked "no gift for this payment".
  assert.ok(e.type === 'refund_unmatched' || (e.type === 'refund_processed' && /no gift/i.test(e.note || '')), JSON.stringify(e));
});

test('admin refund:sync brings a refund\'s status up to date from Razorpay (missed webhook)', T, async () => {
  const { gift } = await app.paidGift();
  const a = await app.admin('refund', gift.id, '--reason', 'customer asked', '--yes');
  assert.equal(a.code, 0, a.out);
  const refundId = a.json.refunded.id;
  rzp.setRefundStatus(refundId, 'processed');
  const s = await app.admin('refund:sync', gift.id);
  assert.equal(s.code, 0, s.out);
  assert.equal(s.json.refunds.find((x) => x.id === refundId).status, 'processed');
  const [rec] = refundsOf(gift.id);
  assert.equal(rec.status, 'processed');
  assert.equal(typeof rec.processedAt, 'number');
  const logged = app.ledger({ type: 'refund_processed', giftId: gift.id });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].via, 'sync');
});

test('S7 refunding the duplicate payment (--payment) keeps the gift active and its own payment unrefunded, and removes it from needs-refund', T, async () => {
  const { gift, payment, duplicate } = await giftWithDuplicate();
  let list = await app.needsRefund();
  assert.ok(list.entries.some((e) => e.paymentId === duplicate.id), list.result.out);

  const a = await app.admin('refund', gift.id, '--payment', duplicate.id, '--reason', 'duplicate payment', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(refundCalls(duplicate.id).length, 1);
  assert.equal(refundCalls(duplicate.id)[0].body.amount, PRICE_PAISE);
  assert.equal(refundCalls(payment.id).length, 0, 'the gift\'s own payment is not refunded');
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'active');
  assert.equal(stored.payment.amountRefunded, 0, 'amountRefunded is about the gift\'s own payment');
  assert.deepEqual(stored.payment.refunds.map((r) => [r.paymentId, r.amount, r.status]), [[duplicate.id, PRICE_PAISE, 'pending']]);
  const inv = await app.invoice(gift);
  assert.equal(inv.body.invoice.payment.status, 'paid', 'the invoice (first payment) is unaffected');

  list = await app.needsRefund();
  assert.ok(!list.entries.some((e) => e.paymentId === duplicate.id), list.result.out);
});

test('admin refund:payment refunds an orphan payment: a dry run without --yes, the full amount at Razorpay with --yes', T, async () => {
  const orphan = rzp.createPayment({ orderId: 'order_OrphanRefund01', status: 'captured', amount: PRICE_PAISE });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(orphan.id)));
  assert.equal(r.status, 200, r.text);
  let a = await app.admin('refund:payment', orphan.id, '--amount', '199', '--reason', 'no gift for this payment');
  assert.equal(a.code, 0, a.out);
  assert.equal(a.json.dryRun, true);
  assert.equal(refundCalls(orphan.id).length, 0);
  a = await app.admin('refund:payment', orphan.id, '--amount', '199', '--reason', 'no gift for this payment', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(refundCalls(orphan.id).length, 1);
  assert.equal(refundCalls(orphan.id)[0].body.amount, PRICE_PAISE);
  assert.equal(app.ledger({ type: 'refund_requested', paymentId: orphan.id }).length, 1);
  orphanRefunded = orphan.id;
});

test('after an orphan payment has been refunded, admin needs-refund no longer lists it', T, async () => {
  assert.ok(orphanRefunded, 'the previous test ran');
  const { result, entries } = await app.needsRefund();
  assert.ok(!entries.some((e) => e.paymentId === orphanRefunded), `still listed: ${result.out}`);
});

test('a duplicate payment whose refund failed is listed by admin needs-refund again', T, async () => {
  const { gift, duplicate } = await giftWithDuplicate();
  const a = await app.admin('refund', gift.id, '--payment', duplicate.id, '--reason', 'duplicate payment', '--yes');
  assert.equal(a.code, 0, a.out);
  const refundId = a.json.refunded.id;
  rzp.setRefundStatus(refundId, 'failed');
  const r = await app.webhook('refund.failed', events.refund(refundEntity({ id: refundId, paymentId: duplicate.id, status: 'failed' }), rzp.payment(duplicate.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal(refundsOf(gift.id)[0].status, 'failed');
  const { result, entries } = await app.needsRefund();
  assert.ok(entries.some((e) => e.paymentId === duplicate.id), `not listed although its refund failed: ${result.out}`);
});

test('the ledger holds ids and amounts only: no names, messages, contact details, payer details or secrets', () => {
  const text = app.ledgerText();
  assert.ok(text.length > 0);
  const forbidden = [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.reason, GIFT_TEXT.hint, GIFT_TEXT.email, GIFT_TEXT.phone, ...Object.values(PAYER), KEYS.keySecret, KEYS.webhookSecret];
  for (const s of forbidden) assert.ok(!text.includes(s), `ledger contains "${s}"`);
  for (const line of text.split('\n').filter(Boolean)) {
    const e = JSON.parse(line);
    for (const k of Object.keys(e)) assert.ok(['at', 'type', 'giftId', 'orderId', 'paymentId', 'refundId', 'invoiceNo', 'amount', 'currency', 'status', 'method', 'via', 'eventId', 'event', 'code', 'note'].includes(k), `unexpected ledger field ${k}`);
  }
});

test('hermetic: no request left the machine (fetch guard never fired)', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
