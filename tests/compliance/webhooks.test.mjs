/**
 * Razorpay webhooks: signatures over the raw body, event de-duplication, captured / failed /
 * duplicate / orphan / mismatched payments.  node --test tests/compliance/webhooks.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay, PAYER } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE, ROOT_SKIP, GIFT_TEXT, events, newEventId, hmac } from './helpers/app.mjs';

const T = { timeout: 60_000 };
let rzp;
let app;
/** State the storage-failure test leaves for the BUG-1 check after it. */
let webhookFailure = null;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

/** Everything a webhook could change: the gift, the ledger, event claims, invoices. */
function snapshot(a, giftId) {
  const dir = a.path('webhook-events');
  return {
    gift: fs.readFileSync(a.giftFile(giftId), 'utf8'),
    ledger: a.ledgerText(),
    claims: fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [],
    invoices: a.invoices().map((i) => i.number),
  };
}

/** A signed event body, byte for byte as given. */
function eventBody(event, payload) {
  return JSON.stringify({ entity: 'event', account_id: 'acc_ComplianceTest1', event, contains: Object.keys(payload), payload, created_at: Math.floor(Date.now() / 1000) });
}

test('S6 payment.captured activates a pending gift once; a redelivery with the same event id answers 200 duplicate', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const eventId = newEventId();
  let r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)), { eventId });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { ok: true });
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'active');
  assert.equal(stored.payment.paymentId, payment.id);
  assert.equal(stored.payment.via, 'webhook');
  assert.ok(stored.invoiceNo);

  r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)), { eventId });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { ok: true, duplicate: true });
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1, 'one activation');
  assert.equal(app.invoices({ giftId: gift.id }).length, 1, 'one invoice');
  const claim = JSON.parse(fs.readFileSync(app.path('webhook-events', `${eventId}.json`), 'utf8'));
  assert.equal(claim.state, 'done');
});

test('S6 order.paid after payment.captured for the same payment records no duplicate payment', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  let r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  r = await app.webhook('order.paid', events.orderPaid(rzp.payment(payment.id), rzp.order(gift.orderId)));
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { ok: true }, 'a different event, handled (not a duplicate delivery)');
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'active');
  assert.ok(!(stored.payment.duplicates || []).length, 'no duplicate payment recorded');
  assert.equal(app.ledger({ type: 'duplicate_payment', giftId: gift.id }).length, 0);
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
  assert.equal(app.invoices({ giftId: gift.id }).length, 1);
});

test('S6 five parallel deliveries of one event: exactly one is handled, the rest answer 409 in_progress or 200 duplicate; one activation, one invoice', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const raw = eventBody('payment.captured', events.payment(rzp.payment(payment.id)));
  const eventId = newEventId();
  const results = await Promise.all(Array.from({ length: 5 }, () => app.webhook('payment.captured', null, { raw, eventId })));
  const handled = results.filter((r) => r.status === 200 && !r.body.duplicate);
  assert.equal(handled.length, 1, `statuses: ${results.map((r) => `${r.status} ${r.text}`).join(' | ')}`);
  for (const r of results.filter((x) => x !== handled[0])) {
    assert.ok((r.status === 409 && r.body.error === 'in_progress') || (r.status === 200 && r.body.duplicate === true), `${r.status} ${r.text}`);
  }
  const again = await app.webhook('payment.captured', null, { raw, eventId });
  assert.deepEqual(again.body, { ok: true, duplicate: true }, 'a retry after the first delivery finished is a duplicate');
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
  assert.equal(app.invoices({ giftId: gift.id }).length, 1);
});

test('S6 without an event id header, a byte-identical redelivery is still recognised as a duplicate', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const raw = eventBody('payment.captured', events.payment(rzp.payment(payment.id)));
  let r = await app.webhook('payment.captured', null, { raw, eventId: null });
  assert.deepEqual(r.body, { ok: true });
  r = await app.webhook('payment.captured', null, { raw, eventId: null });
  assert.deepEqual(r.body, { ok: true, duplicate: true });
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
});

test('S5 a webhook signed with the wrong secret answers 400 bad_signature and changes nothing', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const before = snapshot(app, gift.id);
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)), { secret: 'not-the-webhook-secret' });
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'bad_signature');
  assert.deepEqual(snapshot(app, gift.id), before, 'no gift, ledger, claim or invoice change');
  assert.equal(app.readGift(gift.id).status, 'pending');
});

test('S5 a signature over re-serialised JSON instead of the raw body, a tampered body or a missing signature answers 400 and changes nothing', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const evt = JSON.parse(eventBody('payment.captured', events.payment(rzp.payment(payment.id))));
  const pretty = JSON.stringify(evt, null, 2); // what Razorpay sent (bytes differ from JSON.stringify)
  const before = snapshot(app, gift.id);

  // Signed over JSON.stringify(JSON.parse(body)) rather than the bytes received.
  let r = await app.webhook('payment.captured', null, { raw: pretty, signature: hmac(KEYS.webhookSecret, JSON.stringify(JSON.parse(pretty))) });
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'bad_signature');

  // Signed correctly, then the amount was changed in transit.
  const signed = JSON.stringify(evt);
  const tampered = signed.replace(`"amount":${PRICE_PAISE}`, '"amount":100');
  assert.notEqual(tampered, signed);
  r = await app.webhook('payment.captured', null, { raw: tampered, signature: hmac(KEYS.webhookSecret, signed) });
  assert.equal(r.status, 400, r.text);

  r = await app.webhook('payment.captured', null, { raw: signed, signature: null });
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'bad_signature');

  assert.deepEqual(snapshot(app, gift.id), before, 'no gift, ledger, claim or invoice change');
  // The same pretty body signed over its own bytes is accepted.
  r = await app.webhook('payment.captured', null, { raw: pretty });
  assert.equal(r.status, 200, r.text);
  assert.equal(app.readGift(gift.id).status, 'active');
});

test('S5 with no webhook secret configured every webhook is refused, even one signed with an empty key', T, async () => {
  const local = await startApp({ mock: rzp, env: { RAZORPAY_WEBHOOK_SECRET: '' } });
  try {
    const gift = await local.createGift();
    const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
    const before = snapshot(local, gift.id);
    for (const secret of ['', KEYS.webhookSecret]) {
      const r = await local.webhook('payment.captured', events.payment(rzp.payment(payment.id)), { secret });
      assert.equal(r.status, 400, r.text);
      assert.equal(r.body.error, 'bad_signature');
    }
    assert.deepEqual(snapshot(local, gift.id), before);
    assert.deepEqual(local.blockedRequests(), []);
  } finally {
    await local.close();
  }
});

test('S2 payment.failed webhooks record the failure (last five kept), keep the gift pending and log payment_failed; a later capture still activates', T, async () => {
  const gift = await app.createGift();
  const failed = [];
  for (let i = 0; i < 6; i++) {
    const p = rzp.createPayment({ orderId: gift.orderId, status: 'failed' });
    failed.push(p);
    const r = await app.webhook('payment.failed', events.payment(rzp.payment(p.id)));
    assert.equal(r.status, 200, r.text);
  }
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'pending');
  assert.deepEqual(stored.payment.failures.map((f) => f.paymentId), failed.slice(1).map((p) => p.id), 'the five most recent failures, oldest first');
  for (const f of stored.payment.failures) {
    assert.equal(f.code, 'BAD_REQUEST_ERROR');
    assert.equal(f.reason, 'payment_declined');
    assert.equal(typeof f.at, 'number');
  }
  const text = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  for (const v of Object.values(PAYER)) assert.ok(!text.includes(v), `failure records must not keep ${v}`);
  const logged = app.ledger({ type: 'payment_failed', giftId: gift.id });
  assert.equal(logged.length, 6);
  assert.deepEqual(logged.map((e) => e.paymentId), failed.map((p) => p.id));
  assert.ok(logged.every((e) => e.code === 'BAD_REQUEST_ERROR' && e.amount === PRICE_PAISE));

  const ok = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(ok.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal(app.readGift(gift.id).status, 'active');
});

test('S7 a second captured payment for an already paid order is recorded as a duplicate needing a refund and listed by admin needs-refund', T, async () => {
  const { gift, payment, invoiceNo } = await app.paidGift();
  const second = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const eventId = newEventId();
  let r = await app.webhook('payment.captured', events.payment(rzp.payment(second.id)), { eventId });
  assert.equal(r.status, 200, r.text);

  let stored = app.readGift(gift.id);
  assert.equal(stored.status, 'active');
  assert.equal(stored.payment.paymentId, payment.id, 'the first payment stays the gift\'s payment');
  assert.equal(stored.invoiceNo, invoiceNo);
  assert.deepEqual(stored.payment.duplicates.map((d) => [d.paymentId, d.amount]), [[second.id, PRICE_PAISE]]);
  const dup = app.ledger({ type: 'duplicate_payment', giftId: gift.id });
  assert.equal(dup.length, 1);
  assert.equal(dup[0].paymentId, second.id);
  assert.equal(dup[0].status, 'needs_refund');
  assert.equal(app.invoices({ giftId: gift.id }).length, 1, 'no second invoice');

  // The same duplicate reported again (redelivery, then order.paid) is not recorded twice.
  r = await app.webhook('payment.captured', events.payment(rzp.payment(second.id)), { eventId });
  assert.equal(r.body.duplicate, true);
  r = await app.webhook('order.paid', events.orderPaid(rzp.payment(second.id), rzp.order(gift.orderId)));
  assert.equal(r.status, 200, r.text);
  stored = app.readGift(gift.id);
  assert.equal(stored.payment.duplicates.length, 1);
  assert.equal(app.ledger({ type: 'duplicate_payment', giftId: gift.id }).length, 1);

  const { result, entries } = await app.needsRefund();
  const listed = entries.find((e) => e.paymentId === second.id);
  assert.ok(listed, `needs-refund lists ${second.id}: ${result.out}`);
  assert.equal(listed.type, 'duplicate_payment');
  assert.equal(listed.giftId, gift.id);
  assert.ok(!entries.some((e) => e.paymentId === payment.id), 'the gift\'s own payment does not need a refund');
});

test('S8 a payment.captured webhook for the wrong amount does not activate the gift and is logged as amount_mismatch', T, async () => {
  const gift = await app.createGift();
  const before = app.invoices().length;
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured', amount: 100 });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'pending');
  assert.ok(!stored.invoiceNo);
  const logged = app.ledger({ type: 'amount_mismatch', giftId: gift.id });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].paymentId, payment.id);
  assert.equal(logged[0].amount, 100);
  assert.equal(logged[0].status, 'needs_review');
  assert.equal(app.invoices().length, before, 'no invoice');
});

test('S9 a captured payment for an unknown order is acknowledged (200) and logged as orphan_payment needing a refund', T, async () => {
  const payment = rzp.createPayment({ orderId: 'order_UnknownOrder01', status: 'captured', amount: PRICE_PAISE });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { ok: true });
  const orphan = app.ledger({ type: 'orphan_payment', paymentId: payment.id });
  assert.equal(orphan.length, 1);
  assert.equal(orphan[0].orderId, 'order_UnknownOrder01');
  assert.equal(orphan[0].status, 'needs_refund');
  const { result, entries } = await app.needsRefund();
  assert.ok(entries.some((e) => e.paymentId === payment.id && e.type === 'orphan_payment'), result.out);
});

test('a payment captured for a gift the buyer already deleted is not reactivated and is flagged payment_for_closed_gift (needs_refund)', T, async () => {
  const gift = await app.createGift();
  const del = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(del.status, 200, del.text);
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'deleted');
  assert.equal(stored.content, null);
  const flagged = app.ledger({ type: 'payment_for_closed_gift', giftId: gift.id });
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].status, 'needs_refund');
  assert.equal(flagged[0].paymentId, payment.id);
  assert.equal(app.ledger({ type: 'gift_activated', giftId: gift.id }).length, 0);
  const c = await app.confirm(gift, payment.id);
  assert.equal(c.status, 410, c.text);
  assert.equal(c.body.error, 'removed');
});

test('payment.authorized is only logged (no capture from the webhook) and payment.captured carrying a non-captured payment is ignored', T, async () => {
  const gift = await app.createGift();
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'authorized' });
  let r = await app.webhook('payment.authorized', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal(app.ledger({ type: 'payment_authorized', paymentId: payment.id }).length, 1);
  r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal(app.ledger({ type: 'webhook_ignored', orderId: gift.orderId }).length, 1);
  assert.equal(rzp.requests({ method: 'POST', path: `/v1/payments/${payment.id}/capture` }).length, 0);
  assert.equal(app.readGift(gift.id).status, 'pending');
});

test('an unknown event type is acknowledged and logged as webhook_ignored; a signed body that is not JSON answers 400 invalid_json', T, async () => {
  const eventId = newEventId();
  let r = await app.webhook('subscription.charged', { subscription: { entity: { id: 'sub_X00000001' } } }, { eventId });
  assert.equal(r.status, 200, r.text);
  assert.equal(app.ledger({ type: 'webhook_ignored', eventId }).length, 1);
  r = await app.webhook('payment.captured', null, { raw: 'not json at all' });
  assert.equal(r.status, 400, r.text);
  assert.equal(r.body.error, 'invalid_json');
});

test('a webhook that fails while saving (gifts folder read-only) answers 500 and releases its claim, so Razorpay\'s retry activates the gift', { ...T, skip: ROOT_SKIP }, async () => {
  const local = await startApp({ mock: rzp });
  try {
    const gift = await local.createGift();
    const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
    const raw = eventBody('payment.captured', events.payment(rzp.payment(payment.id)));
    const eventId = newEventId();
    fs.chmodSync(local.path('gifts'), 0o500);
    let r;
    try {
      r = await local.webhook('payment.captured', null, { raw, eventId });
    } finally {
      fs.chmodSync(local.path('gifts'), 0o700);
    }
    assert.equal(r.status, 500, r.text);
    assert.ok(!local.exists('webhook-events', `${eventId}.json`), 'the claim was released');
    assert.equal(local.readGift(gift.id).status, 'pending');

    r = await local.webhook('payment.captured', null, { raw, eventId });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.body, { ok: true }, 'handled, not treated as a duplicate');
    const stored = local.readGift(gift.id);
    assert.equal(stored.status, 'active');
    assert.equal(local.ledger({ type: 'gift_activated', giftId: gift.id }).length, 1);
    assert.deepEqual(local.blockedRequests(), []);
    webhookFailure = { giftId: gift.id, invoiceNo: stored.invoiceNo, invoices: local.invoices() };
  } finally {
    await local.close();
  }
});

test('after a failed webhook and its retry the gift has exactly one invoice', { ...T, skip: ROOT_SKIP }, () => {
  assert.ok(webhookFailure, 'the previous test ran');
  const mine = webhookFailure.invoices.filter((i) => i.record && i.record.giftId === webhookFailure.giftId);
  assert.deepEqual(mine.map((i) => i.number), [webhookFailure.invoiceNo]);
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
