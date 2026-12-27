/**
 * Checkout confirmation: pricing, signature and gateway checks, activation, invoices, idempotency
 * and storage failures.  node --test tests/compliance/payments.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay, PAYER } from './helpers/mock-razorpay.mjs';
import {
  startApp, KEYS, PRICE_PAISE, DAY_MS, ROOT_SKIP, GIFT_TEXT, financialYear, checkoutSignature, giftPayload,
} from './helpers/app.mjs';

const T = { timeout: 60_000 };
let rzp;
let app;
/** State the S10 storage-failure test leaves for the BUG-1 check after it. */
let storageFailure = null;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

const pendingOnDisk = (id) => {
  const g = app.readGift(id);
  assert.equal(g.status, 'pending', 'the gift must stay pending');
  assert.ok(!g.invoiceNo, 'a pending gift has no invoice number');
  assert.ok(!g.payment.paymentId, 'no payment is recorded on a pending gift');
};

test('S1 successful payment: the server prices the order (browser amount ignored), confirm activates with invoice INV/<fy>/000001 and logs gift_activated', T, async () => {
  const fy = financialYear();
  // A tampered browser sends its own price and currency: both must be ignored.
  const gift = await app.createGift({ amount: 1, price: 1, currency: 'USD' });
  assert.equal(gift.provider, 'razorpay');
  assert.equal(gift.amount, PRICE_PAISE);
  assert.equal(gift.currency, 'INR');
  assert.equal(gift.keyId, KEYS.keyId);

  const order = rzp.order(gift.orderId);
  assert.ok(order, 'the order exists at Razorpay');
  assert.equal(order.amount, PRICE_PAISE, 'order amount is the server price in paise');
  assert.equal(order.currency, 'INR');
  assert.deepEqual(order.notes, { giftId: gift.id }, 'order notes carry the gift id only');
  assert.equal(order.receipt, gift.id);
  const sent = JSON.stringify(rzp.requests({ method: 'POST', path: '/v1/orders' }).find((r) => r.body.receipt === gift.id).body);
  for (const s of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.email, GIFT_TEXT.phone]) {
    assert.ok(!sent.includes(s), `the order request must not carry "${s}"`);
  }

  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'active');
  assert.equal(r.body.invoiceNo, `INV/${fy}/000001`);
  assert.match(r.body.url, new RegExp(`/g/${gift.id}$`));
  assert.ok(r.body.expiresAt > Date.now());

  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'active');
  assert.equal(stored.invoiceNo, `INV/${fy}/000001`);
  assert.equal(stored.payment.paymentId, payment.id);
  assert.equal(stored.payment.orderId, gift.orderId);
  assert.equal(stored.payment.amount, PRICE_PAISE);
  assert.equal(stored.payment.currency, 'INR');
  assert.equal(stored.payment.captured, true);
  assert.equal(stored.expiresAt - stored.activatedAt, 365 * DAY_MS, 'the link is valid for LINK_EXPIRY_DAYS');

  const activated = app.ledger({ type: 'gift_activated', giftId: gift.id });
  assert.equal(activated.length, 1);
  assert.equal(activated[0].paymentId, payment.id);
  assert.equal(activated[0].orderId, gift.orderId);
  assert.equal(activated[0].amount, PRICE_PAISE);
  assert.equal(activated[0].invoiceNo, `INV/${fy}/000001`);
  assert.equal(activated[0].via, 'checkout');
  assert.equal(app.ledger({ type: 'order_created', giftId: gift.id }).length, 1);

  const invoices = app.invoices({ giftId: gift.id });
  assert.equal(invoices.length, 1);
  assert.equal(invoices[0].number, `INV/${fy}/000001`);
  assert.equal(invoices[0].record.paymentId, payment.id);
  assert.equal(invoices[0].record.totalPaise, PRICE_PAISE);
  assert.equal(invoices[0].record.demo, false);
});

test('S1 exit comeback offer: offer=exit charges PRICE_INR minus EXIT_DISCOUNT_INR; unknown offers stay full price', T, async () => {
  const cfg = await app.get('/api/config');
  assert.equal(cfg.body.price.amount, 199);
  assert.equal(cfg.body.price.exitDiscount, 20);

  const discounted = await app.createGift({ offer: 'exit' });
  assert.equal(discounted.amount, 17900);
  const discOrder = rzp.order(discounted.orderId);
  assert.equal(discOrder.amount, 17900);
  assert.equal(discOrder.notes.offer, 'exit');
  const stored = app.readGift(discounted.id);
  assert.equal(stored.payment.amount, 17900);
  assert.equal(stored.payment.offer, 'exit');

  const ignored = await app.createGift({ offer: 'hackerman', amount: 1 });
  assert.equal(ignored.amount, PRICE_PAISE);
  assert.equal(rzp.order(ignored.orderId).amount, PRICE_PAISE);
  assert.equal(app.readGift(ignored.id).payment.offer, undefined);
});

test('S1 the stored payment record, the ledger and the invoice keep no UPI id, email or phone from the gateway', T, async () => {
  const { gift } = await app.paidGift();
  const stored = app.readGift(gift.id);
  for (const k of ['vpa', 'email', 'contact', 'card', 'card_id', 'bank', 'wallet', 'acquirer_data']) {
    assert.ok(!(k in stored.payment), `payment record must not have "${k}"`);
  }
  const giftText = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  const invoiceText = fs.readFileSync(app.invoices({ giftId: gift.id })[0].file, 'utf8');
  for (const v of Object.values(PAYER)) {
    assert.ok(!giftText.includes(v), `gift file must not contain the payer's ${v}`);
    assert.ok(!app.ledgerText().includes(v), `ledger must not contain the payer's ${v}`);
    assert.ok(!invoiceText.includes(v), `invoice must not contain the payer's ${v}`);
  }
});

test('S1 an authorized payment is captured by the server before the gift is activated', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'authorized' });
  const r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'active');

  const captures = rzp.requests({ method: 'POST', path: `/v1/payments/${payment.id}/capture` });
  assert.equal(captures.length, 1, 'exactly one capture call');
  assert.deepEqual(captures[0].body, { amount: PRICE_PAISE, currency: 'INR' });
  assert.equal(rzp.payment(payment.id).status, 'captured');
  const stored = app.readGift(gift.id);
  assert.equal(stored.payment.captured, true);
  assert.ok(captures[0].at <= stored.activatedAt, 'captured before activation');
});

test('S2 confirming a failed payment with a valid signature answers 402 payment_not_captured and the gift stays pending', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'failed' });
  const r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 402, r.text);
  assert.equal(r.body.error, 'payment_not_captured');
  pendingOnDisk(gift.id);
  const logged = app.ledger({ type: 'confirm_unverified', giftId: gift.id });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].code, 'payment_not_captured');
  assert.equal(app.invoices({ giftId: gift.id }).length, 0);
});

test('S4 an invalid checkout signature answers 400 bad_signature, is logged as confirm_rejected and the gift stays pending', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const forged = [
    'deadbeef',
    checkoutSignature(gift.orderId, payment.id, 'not-the-key-secret'),
    checkoutSignature(payment.id, gift.orderId), // fields swapped
    '',
  ];
  for (const signature of forged) {
    const r = await app.confirm(gift, payment.id, { signature });
    assert.equal(r.status, 400, `signature "${signature.slice(0, 12)}": ${r.text}`);
    assert.equal(r.body.error, 'bad_signature');
  }
  pendingOnDisk(gift.id);
  const rejected = app.ledger({ type: 'confirm_rejected', giftId: gift.id });
  assert.equal(rejected.length, forged.length);
  assert.ok(rejected.every((e) => e.code === 'bad_signature'));
  assert.equal(rzp.requests({ path: `/v1/payments/${payment.id}` }).length, 0, 'the gateway is not asked about an unsigned payment');
  assert.equal(app.invoices({ giftId: gift.id }).length, 0);
});

test('S8 a payment for a different amount or currency answers 400 payment_mismatch and the gift stays pending', T, async () => {
  const gift = await app.createGift();
  const cheap = rzp.createPayment({ orderId: gift.orderId, status: 'captured', amount: 100 });
  let r = await app.confirm(gift, cheap.id);
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'payment_mismatch');
  const dollars = rzp.createPayment({ orderId: gift.orderId, status: 'captured', amount: PRICE_PAISE, currency: 'USD' });
  r = await app.confirm(gift, dollars.id);
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'payment_mismatch');
  pendingOnDisk(gift.id);
  const logged = app.ledger({ type: 'confirm_unverified', giftId: gift.id });
  assert.deepEqual(logged.map((e) => e.code), ['payment_mismatch', 'payment_mismatch']);
  assert.equal(app.invoices({ giftId: gift.id }).length, 0);
});

test('S9 a confirmation for another order answers 400 order_mismatch, and a payment made on another gift\'s order cannot activate this gift', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const other = 'order_SomeoneElse001';
  let r = await app.confirm(gift, payment.id, { orderId: other, signature: checkoutSignature(other, payment.id) });
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'order_mismatch');
  assert.equal(app.ledger({ type: 'confirm_rejected', giftId: gift.id })[0].code, 'order_mismatch');

  // A real payment for gift B presented (with a valid signature) as the payment for gift A.
  const giftB = await app.createGift();
  const paymentB = rzp.createPayment({ orderId: giftB.orderId, status: 'captured' });
  r = await app.confirm(gift, paymentB.id);
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'payment_mismatch');
  pendingOnDisk(gift.id);
  pendingOnDisk(giftB.id);
});

test('S9 confirm, owner status, invoice, meta, unlock and delete for an unknown gift answer 404', T, async () => {
  const id = 'Zz9Zz9Zz9Zz9';
  const key = { 'X-Owner-Key': 'a-made-up-owner-key-123456' };
  const checks = [
    await app.post(`/api/gifts/${id}/confirm`, { ownerKey: key['X-Owner-Key'], razorpay_order_id: 'order_x00001', razorpay_payment_id: 'pay_x00001', razorpay_signature: 'x' }),
    await app.get(`/api/gifts/${id}/owner`, { headers: key }),
    await app.get(`/api/gifts/${id}/invoice`, { headers: key }),
    await app.get(`/api/gifts/${id}`),
    await app.post(`/api/gifts/${id}/unlock`, { pin: '1357' }),
    await app.post(`/api/gifts/${id}/delete`, { ownerKey: key['X-Owner-Key'] }),
  ];
  for (const r of checks) {
    assert.equal(r.status, 404, r.text);
    assert.equal(r.body.error, 'not_found');
  }
});

test('S9 a payment id that Razorpay does not know answers 400 payment_not_found', T, async () => {
  const gift = await app.createGift();
  const r = await app.confirm(gift, 'pay_DoesNotExist01');
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'payment_not_found');
  pendingOnDisk(gift.id);
});

test('a Razorpay outage while creating the order answers 502 order_failed, logs order_failed and leaves no order behind', T, async () => {
  rzp.setOutage(true);
  let r;
  try {
    r = await app.post('/api/gifts', giftPayload());
  } finally {
    rzp.setOutage(false);
  }
  assert.equal(r.status, 502, r.text);
  assert.equal(r.body.error, 'order_failed');
  assert.ok(!('ownerKey' in r.body) && !('giftId' in r.body), 'no checkout is started');
  const failed = app.ledger({ type: 'order_failed' });
  assert.ok(failed.length >= 1);
  assert.equal(failed.at(-1).amount, PRICE_PAISE);
  const stored = app.readGift(failed.at(-1).giftId);
  assert.ok(!stored || (stored.status === 'pending' && !stored.payment.orderId), 'an unpaid record without an order (removed after the retention period)');
});

test('a Razorpay outage during confirm answers 503 gateway_unavailable (retryable) and the same confirm succeeds afterwards', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  rzp.setOutage(true);
  let r;
  try {
    r = await app.confirm(gift, payment.id);
  } finally {
    rzp.setOutage(false);
  }
  assert.equal(r.status, 503, r.text);
  assert.equal(r.body.error, 'gateway_unavailable');
  assert.equal(r.body.retry, true);
  pendingOnDisk(gift.id);
  r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'active');
});

test('S7 repeated confirmations return the same invoice number and activate once', T, async () => {
  const { gift, payment, invoiceNo } = await app.paidGift();
  for (let i = 0; i < 3; i++) {
    const r = await app.confirm(gift, payment.id);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.invoiceNo, invoiceNo);
  }
  assert.equal(app.invoices({ giftId: gift.id }).length, 1);
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
});

test('S7 five parallel confirmations activate once: one invoice file and one gift_activated ledger line', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const results = await Promise.all(Array.from({ length: 5 }, () => app.confirm(gift, payment.id)));
  for (const r of results) assert.equal(r.status, 200, r.text);
  const numbers = new Set(results.map((r) => r.body.invoiceNo));
  assert.equal(numbers.size, 1, `all answers carry one invoice number, got ${[...numbers]}`);
  const invoices = app.invoices({ giftId: gift.id });
  assert.equal(invoices.length, 1, 'exactly one invoice file');
  assert.equal(invoices[0].number, [...numbers][0]);
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1, 'exactly one gift_activated line');
  assert.equal(app.ledger({ type: 'duplicate_payment', giftId: gift.id }).length, 0, 'the same payment is not a duplicate');
});

test('S7 two different captured payments confirmed at the same moment (two tabs): one pays for the gift, the other is recorded as a duplicate needing a refund', T, async () => {
  const gift = await app.createGift();
  const a = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const b = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const results = await Promise.all([app.confirm(gift, a.id), app.confirm(gift, b.id)]);
  for (const r of results) assert.equal(r.status, 200, r.text);
  assert.equal(results[0].body.invoiceNo, results[1].body.invoiceNo, 'one invoice number for both answers');
  const stored = app.readGift(gift.id);
  const paidWith = stored.payment.paymentId;
  assert.ok([a.id, b.id].includes(paidWith));
  const other = paidWith === a.id ? b.id : a.id;
  assert.deepEqual((stored.payment.duplicates || []).map((d) => d.paymentId), [other]);
  const dup = app.ledger({ type: 'duplicate_payment', giftId: gift.id });
  assert.equal(dup.length, 1);
  assert.equal(dup[0].paymentId, other);
  assert.equal(dup[0].status, 'needs_refund');
  assert.equal(app.invoices({ giftId: gift.id }).length, 1);
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
});

test('S7 a second captured payment confirmed from another tab after activation is recorded as a duplicate needing a refund; the answer is unchanged', T, async () => {
  const { gift, payment, invoiceNo } = await app.paidGift();
  const second = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  let r = await app.confirm(gift, second.id);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.invoiceNo, invoiceNo);
  let stored = app.readGift(gift.id);
  assert.equal(stored.payment.paymentId, payment.id, 'the first payment stays the gift\'s payment');
  assert.deepEqual((stored.payment.duplicates || []).map((d) => d.paymentId), [second.id]);
  const dup = app.ledger({ type: 'duplicate_payment', giftId: gift.id });
  assert.equal(dup.length, 1);
  assert.equal(dup[0].paymentId, second.id);
  assert.equal(dup[0].status, 'needs_refund');
  assert.equal(app.invoices({ giftId: gift.id }).length, 1, 'no second invoice');

  r = await app.confirm(gift, second.id);
  assert.equal(r.status, 200, r.text);
  r = await app.confirm(gift, 'pay_Forged00000001', { signature: 'deadbeef' });
  assert.equal(r.status, 200, 'an active gift answers as before');
  stored = app.readGift(gift.id);
  assert.equal(stored.payment.duplicates.length, 1, 'neither the repeat nor an unsigned payment adds a duplicate');
  assert.equal(app.ledger({ type: 'duplicate_payment', giftId: gift.id }).length, 1);
});

test('S7 a second payment that is only authorized is neither captured nor used, and is logged for review', T, async () => {
  const { gift, payment } = await app.paidGift();
  const second = rzp.createPayment({ orderId: gift.orderId, status: 'authorized' });
  const r = await app.confirm(gift, second.id);
  assert.equal(r.status, 200, r.text);
  assert.equal(rzp.requests({ method: 'POST', path: `/v1/payments/${second.id}/capture` }).length, 0, 'not captured');
  assert.equal(rzp.payment(second.id).status, 'authorized');
  assert.equal(app.readGift(gift.id).payment.paymentId, payment.id);
  assert.ok(app.ledger({ paymentId: second.id }).some((e) => e.status === 'needs_review'), JSON.stringify(app.ledger({ paymentId: second.id })));
});

test('S9 a captured payment confirmed for a gift deleted while the checkout was open answers 410 and is flagged payment_for_closed_gift (needs_refund)', T, async () => {
  const gift = await app.createGift();
  const del = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(del.status, 200, del.text);
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 410, r.text);
  assert.equal(r.body.error, 'removed');
  assert.equal(app.readGift(gift.id).status, 'deleted', 'never brought back');
  const flagged = app.ledger({ type: 'payment_for_closed_gift', giftId: gift.id });
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].paymentId, payment.id);
  assert.equal(flagged[0].status, 'needs_refund');
  assert.equal(app.invoices({ giftId: gift.id }).length, 0);
});

test('invoice API: owner key required in the X-Owner-Key header (403 without, with a wrong key or with the key in the URL), 404 before payment, 200 after', T, async () => {
  const gift = await app.createGift();
  let r = await app.invoice(gift);
  assert.equal(r.status, 404, r.text);
  assert.equal(r.body.error, 'no_invoice');

  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const confirmed = await app.confirm(gift, payment.id);
  assert.equal(confirmed.status, 200, confirmed.text);

  r = await app.invoice(gift, null);
  assert.equal(r.status, 403, r.text);
  r = await app.invoice(gift, 'wrong-owner-key-0123456789');
  assert.equal(r.status, 403, r.text);
  r = await app.get(`/api/gifts/${gift.id}/invoice?ownerKey=${encodeURIComponent(gift.ownerKey)}&key=${encodeURIComponent(gift.ownerKey)}`);
  assert.equal(r.status, 403, 'a key in the URL is not accepted');

  r = await app.invoice(gift);
  assert.equal(r.status, 200, r.text);
  const inv = r.body.invoice;
  assert.equal(inv.number, confirmed.body.invoiceNo);
  assert.equal(inv.giftId, gift.id);
  assert.equal(inv.paymentId, payment.id);
  assert.equal(inv.orderId, gift.orderId);
  assert.equal(inv.totalPaise, PRICE_PAISE);
  assert.equal(inv.currency, 'INR');
  assert.equal(inv.gateway, 'Razorpay');
  assert.equal(inv.buyer.name, GIFT_TEXT.sender);
  assert.equal(inv.buyer.email, GIFT_TEXT.email);
  assert.deepEqual(inv.payment, { status: 'paid', refundedPaise: 0, refundPendingPaise: 0, refunds: [] });
});

test('S10 a storage failure while activating (gifts folder read-only) answers 5xx with at most one invoice issued; retrying after the fix activates the gift', { ...T, skip: ROOT_SKIP }, async () => {
  const local = await startApp({ mock: rzp });
  try {
    const gift = await local.createGift();
    const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
    fs.chmodSync(local.path('gifts'), 0o500);
    let r;
    try {
      r = await local.confirm(gift, payment.id);
    } finally {
      fs.chmodSync(local.path('gifts'), 0o700);
    }
    assert.ok(r.status >= 500, `expected a 5xx, got ${r.status} ${r.text}`);
    const stored = local.readGift(gift.id);
    assert.equal(stored.status, 'pending', 'nothing was saved');
    assert.ok(local.invoices({ giftId: gift.id }).length <= 1, 'the failed attempt issued at most one invoice');
    assert.equal(local.ledger({ type: 'gift_activated', giftId: gift.id }).length, 0);

    r = await local.confirm(gift, payment.id);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.status, 'active');
    assert.ok(r.body.invoiceNo, 'the retry returns an invoice number');
    assert.equal(local.readGift(gift.id).invoiceNo, r.body.invoiceNo);
    assert.equal(local.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
    assert.deepEqual(local.blockedRequests(), []);
    storageFailure = { invoices: local.invoices(), giftId: gift.id, invoiceNo: r.body.invoiceNo };
  } finally {
    await local.close();
  }
});

test('S10 after a failed save and a successful retry the gift has exactly one invoice (the series has no orphan invoice for it)', { ...T, skip: ROOT_SKIP }, () => {
  assert.ok(storageFailure, 'the previous test ran');
  const mine = storageFailure.invoices.filter((i) => i.record && i.record.giftId === storageFailure.giftId);
  assert.deepEqual(mine.map((i) => i.number), [storageFailure.invoiceNo], 'one invoice record for the gift, the one it shows');
});

test('S10 when the per-gift invoice claim cannot be written, the number already taken does not stay a second invoice for the sale', { ...T, skip: ROOT_SKIP }, async () => {
  const local = await startApp({ mock: rzp });
  try {
    const gift = await local.createGift();
    const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
    const claims = local.path('invoices', 'by-gift');
    fs.mkdirSync(claims, { recursive: true, mode: 0o700 });
    fs.chmodSync(claims, 0o500);
    let r;
    try {
      r = await local.confirm(gift, payment.id);
    } finally {
      fs.chmodSync(claims, 0o700);
    }
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.invoiceNo, null, 'the invoice could not be issued');
    assert.equal(local.ledger({ type: 'invoice_failed', giftId: gift.id }).length, 1);

    await local.stop();
    const m = await local.admin('maintenance');
    assert.equal(m.code, 0, m.out);
    const stored = local.readGift(gift.id);
    assert.ok(stored.invoiceNo, 'issued late by maintenance');
    const mine = local.invoices({ giftId: gift.id }).filter((i) => !i.record.void);
    assert.deepEqual(mine.map((i) => i.number), [stored.invoiceNo], 'one (non-void) invoice record for the sale');
  } finally {
    await local.close();
  }
});

test('S10 an invoice storage failure does not block the gift: it activates with its link, invoice_failed is logged, and maintenance issues the invoice later', { ...T, skip: ROOT_SKIP }, async () => {
  const local = await startApp({ mock: rzp });
  try {
    const fy = financialYear();
    const gift = await local.createGift();
    const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
    fs.mkdirSync(local.path('invoices'), { recursive: true, mode: 0o700 });
    fs.chmodSync(local.path('invoices'), 0o500);
    let r;
    try {
      r = await local.confirm(gift, payment.id);
    } finally {
      fs.chmodSync(local.path('invoices'), 0o700);
    }
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.status, 'active', 'the customer gets the gift');
    assert.match(r.body.url, new RegExp(`/g/${gift.id}$`), 'and its link');
    assert.equal(r.body.invoiceNo, null);
    assert.equal(local.readGift(gift.id).status, 'active');
    assert.equal(local.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
    assert.equal(local.ledger({ type: 'invoice_failed', giftId: gift.id }).length, 1);
    assert.equal(local.invoices().length, 0);
    const before = await local.invoice(gift);
    assert.equal(before.status, 404, 'no invoice yet');

    // Maintenance runs alone (the server's own timer must not race the CLI).
    await local.stop();
    const m = await local.admin('maintenance');
    assert.equal(m.code, 0, m.out);
    assert.equal(m.json.invoices, 1, m.out);
    const stored = local.readGift(gift.id);
    assert.equal(stored.invoiceNo, `INV/${fy}/000001`);
    const late = local.ledger({ type: 'invoice_issued_late', giftId: gift.id });
    assert.equal(late.length, 1);
    assert.equal(late[0].invoiceNo, stored.invoiceNo);
    const invoices = local.invoices({ giftId: gift.id });
    assert.equal(invoices.length, 1);
    assert.equal(invoices[0].record.paymentId, payment.id);

    await local.start();
    const after = await local.invoice(gift);
    assert.equal(after.status, 200, after.text);
    assert.equal(after.body.invoice.number, stored.invoiceNo);
    assert.deepEqual(local.blockedRequests(), []);
  } finally {
    await local.close();
  }
});

test('demo payments (development, no keys) activate with a DEMO/<fy>/000001 invoice and never use the INV series', T, async () => {
  const demo = await startApp({ env: { NODE_ENV: 'development' } });
  try {
    const fy = financialYear();
    const cfg = await demo.get('/api/config');
    assert.equal(cfg.body.payments.provider, 'demo');
    const gift = await demo.createGift();
    assert.equal(gift.provider, 'demo');
    assert.equal(gift.orderId, `demo_${gift.id}`);
    const r = await demo.post(`/api/gifts/${gift.id}/confirm`, { ownerKey: gift.ownerKey });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.invoiceNo, `DEMO/${fy}/000001`);
    const invoices = demo.invoices();
    assert.deepEqual(invoices.map((i) => i.series), [`DEMO-${fy}`], 'only the DEMO series is used');
    assert.equal(invoices[0].record.demo, true);
    assert.match(invoices[0].record.gateway, /Demo/);
    assert.equal(demo.ledger({ type: 'gift_activated', giftId: gift.id })[0].via, 'demo');
    const refund = await demo.admin('refund', gift.id, '--reason', 'test', '--yes');
    assert.equal(refund.code, 1, 'a demo gift has nothing to refund');
    assert.match(refund.stderr, /demo/i);
    assert.deepEqual(demo.blockedRequests(), []);
  } finally {
    await demo.close();
  }
});

test('invoice numbers are consecutive, unique per gift and at most 16 characters', T, async () => {
  const all = app.invoices();
  assert.ok(all.length >= 5, `enough invoices to check (${all.length})`);
  const fy = financialYear();
  all.forEach((inv, i) => {
    assert.match(inv.number, /^INV\/\d{4}\/\d{6}$/);
    assert.ok(inv.number.length <= 16, `${inv.number} is longer than 16 characters`);
    assert.equal(inv.number, `INV/${fy}/${String(i + 1).padStart(6, '0')}`, 'no gaps in the series');
    assert.equal(inv.record.number, inv.number);
    if (!inv.record.void) assert.equal(app.readGift(inv.record.giftId).invoiceNo, inv.number, 'the gift shows this invoice');
  });
  const gifts = all.filter((i) => !i.record.void).map((i) => i.record.giftId);
  assert.equal(new Set(gifts).size, gifts.length, 'one invoice per gift');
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
