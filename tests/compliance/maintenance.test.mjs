/**
 * Abandoned checkouts and housekeeping: owner status reconcile, deletion of unpaid gifts after the
 * 7-day retention (never while Razorpay can't confirm they are unpaid), late activation of paid
 * ones, stale uploads, old webhook claims and failed photo deletions.
 * node --test tests/compliance/maintenance.test.mjs
 *
 * The server runs its own maintenance pass 10 s after it starts. To keep each pass deterministic,
 * the server is stopped before gifts are aged and `admin maintenance` runs on its own.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE, DAY_MS, ROOT_SKIP, events, newEventId } from './helpers/app.mjs';

const T = { timeout: 60_000 };
let rzp;
let app;
/** A gift the 7-day cleanup deleted (for the late-payment test after it). */
let abandoned = null;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

const age = (id, days) => app.writeGift(id, (g) => { g.createdAt = Date.now() - days * DAY_MS; });
async function maintenance() {
  await app.stop();
  const m = await app.admin('maintenance');
  assert.equal(m.code, 0, m.out);
  assert.ok(m.json && typeof m.json === 'object', m.out);
  return m.json;
}

test('S3 an abandoned checkout (no payment) leaves the gift pending, and the owner status says pending after asking Razorpay', T, async () => {
  await app.start();
  const gift = await app.createGift();
  const r = await app.owner(gift);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'pending');
  assert.equal(r.body.url, null);
  assert.equal(r.body.invoiceNo, null);
  assert.equal(r.body.orderState, 'unpaid', 'Razorpay confirmed nothing was paid on the order');
  assert.ok(rzp.requests({ method: 'GET', path: `/v1/orders/${gift.orderId}/payments` }).length >= 1, 'the order was checked at Razorpay');
  assert.equal((await app.meta(gift.id)).body.status, 'pending');
  assert.equal(app.readGift(gift.id).status, 'pending');
  assert.equal(app.invoices({ giftId: gift.id }).length, 0);
});

test('S3 the owner status finishes a paid checkout whose confirmation never arrived (closed tab)', T, async () => {
  await app.start();
  const gift = await app.createGift();
  rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.owner(gift);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'active');
  assert.match(r.body.url, new RegExp(`/g/${gift.id}$`));
  assert.ok(r.body.invoiceNo);
  assert.equal(r.body.orderState, null);
  const activated = app.ledger({ type: 'gift_activated', giftId: gift.id });
  assert.equal(activated.length, 1);
  assert.equal(activated[0].via, 'reconcile');
});

test('S3 during a Razorpay outage the owner status says pending with orderState unknown, so the builder never makes a second order', T, async () => {
  await app.start();
  const gift = await app.createGift();
  rzp.setOutage(true);
  try {
    const r = await app.owner(gift);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.orderState, 'unknown');
  } finally {
    rzp.setOutage(false);
  }
  assert.equal((await app.owner(gift)).body.orderState, 'unpaid');
});

test('S3 after a price change an open checkout keeps its order amount, the owner status confirms it unpaid, and a new checkout is at the new price', T, async () => {
  await app.start();
  const old = await app.createGift();
  assert.equal(old.amount, PRICE_PAISE);
  await app.stop();
  const env = app.env;
  app.env = { ...env, PRICE_INR: '99' };
  try {
    await app.start();
    assert.equal((await app.get('/api/config')).body.price.amount, 99);
    const r = await app.owner(old);
    assert.equal(r.status, 200, r.text);
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.orderState, 'unpaid', 'the builder may replace it with an order at the new price');
    assert.equal(app.readGift(old.id).payment.amount, PRICE_PAISE, 'the old order keeps the amount Razorpay holds');
    const fresh = await app.createGift();
    assert.equal(fresh.amount, 9900);
    assert.equal(rzp.order(fresh.orderId).amount, 9900);
    // The old order can still be paid (an open Razorpay window): it then activates its own gift.
    rzp.createPayment({ orderId: old.orderId, status: 'captured' });
    const late = await app.owner(old);
    assert.equal(late.body.status, 'active');
    assert.equal(app.readGift(old.id).payment.amount, PRICE_PAISE);
  } finally {
    await app.stop();
    app.env = env;
  }
});

test('S3 during a Razorpay outage maintenance deletes nothing, even a pending gift past the 7-day retention', T, async () => {
  await app.start();
  const gift = await app.createGift();
  await app.stop();
  await age(gift.id, 8);
  rzp.setOutage(true);
  let counts;
  try {
    counts = await maintenance();
  } finally {
    rzp.setOutage(false);
  }
  assert.equal(counts.abandoned, 0, JSON.stringify(counts));
  assert.equal(app.readGift(gift.id).status, 'pending', 'kept: Razorpay could not confirm it is unpaid');
  assert.ok(app.exists('orders', `${gift.orderId}.json`), 'order index kept');
  assert.equal(app.ledger({ type: 'abandoned_deleted', giftId: gift.id }).length, 0);
});

test('S3 maintenance deletes unpaid pending gifts older than 7 days (gift, order index and photos; abandoned_deleted logged) and keeps younger ones', T, async () => {
  await app.start();
  const uploadId = await app.uploadPhoto();
  const old = await app.createGift({ photos: [{ uploadId, caption: 'x', w: 1, h: 1 }] });
  const oldFailed = await app.createGift();
  rzp.createPayment({ orderId: oldFailed.orderId, status: 'failed' });
  const recent = await app.createGift();
  const fresh = await app.createGift();
  assert.ok(app.exists('media', old.id), 'the old gift has a photo folder');
  await app.stop();
  await age(old.id, 8);
  await age(oldFailed.id, 8);
  await age(recent.id, 3);

  const counts = await maintenance();
  assert.ok(counts.abandoned >= 2, JSON.stringify(counts));
  for (const g of [old, oldFailed]) {
    assert.equal(app.readGift(g.id), null, 'gift record deleted');
    assert.ok(!app.exists('orders', `${g.orderId}.json`), 'order index deleted');
    assert.equal(app.ledger({ type: 'abandoned_deleted', giftId: g.id }).length, 1);
    assert.ok(rzp.requests({ method: 'GET', path: `/v1/orders/${g.orderId}/payments` }).length >= 1, 'Razorpay was asked first');
  }
  assert.ok(!app.exists('media', old.id), 'photos deleted');
  for (const g of [recent, fresh]) {
    assert.equal(app.readGift(g.id).status, 'pending', 'younger than the retention: kept');
    assert.equal(app.ledger({ type: 'abandoned_deleted', giftId: g.id }).length, 0);
  }
  abandoned = old;
});

test('S3 a payment that arrives after the abandoned gift was deleted is flagged as an orphan needing a refund', T, async () => {
  assert.ok(abandoned, 'the previous test ran');
  await app.start();
  const payment = rzp.createPayment({ orderId: abandoned.orderId, status: 'captured' });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  const orphan = app.ledger({ type: 'orphan_payment', paymentId: payment.id });
  assert.equal(orphan.length, 1);
  assert.equal(orphan[0].status, 'needs_refund');
  assert.equal(app.readGift(abandoned.id), null, 'the deleted gift is not recreated');
});

test('S3 maintenance activates an aged pending gift whose order Razorpay reports paid instead of deleting it (a captured payment, or an authorized one it captures)', T, async () => {
  await app.start();
  const captured = await app.createGift();
  const capturedPay = rzp.createPayment({ orderId: captured.orderId, status: 'captured' });
  const authorized = await app.createGift();
  const authorizedPay = rzp.createPayment({ orderId: authorized.orderId, status: 'authorized' });
  await app.stop();
  await age(captured.id, 8);
  await age(authorized.id, 8);

  const counts = await maintenance();
  assert.ok(counts.activated >= 2, JSON.stringify(counts));
  for (const [g, p] of [[captured, capturedPay], [authorized, authorizedPay]]) {
    const stored = app.readGift(g.id);
    assert.ok(stored, 'not deleted');
    assert.equal(stored.status, 'active');
    assert.equal(stored.payment.paymentId, p.id);
    assert.ok(stored.invoiceNo, 'invoice issued');
    assert.equal(app.ledger({ type: 'abandoned_deleted', giftId: g.id }).length, 0);
    const act = app.ledger({ type: 'gift_activated', giftId: g.id });
    assert.equal(act.length, 1);
    assert.equal(act[0].via, 'reconcile');
  }
  assert.equal(rzp.requests({ method: 'POST', path: `/v1/payments/${authorizedPay.id}/capture` }).length, 1, 'the authorized payment was captured');
  assert.equal(rzp.payment(authorizedPay.id).status, 'captured');
});

test('S8 maintenance never activates an aged gift on a captured payment for the wrong amount: it is kept and amount_mismatch is logged', T, async () => {
  await app.start();
  const gift = await app.createGift();
  const wrong = rzp.createPayment({ orderId: gift.orderId, status: 'captured', amount: 100 });
  await app.stop();
  await age(gift.id, 8);
  await maintenance();
  const stored = app.readGift(gift.id);
  assert.ok(stored, 'not deleted: money was taken for this order');
  assert.equal(stored.status, 'pending', 'not activated');
  const logged = app.ledger({ type: 'amount_mismatch', giftId: gift.id });
  assert.ok(logged.length >= 1);
  assert.equal(logged[0].paymentId, wrong.id);
  assert.equal(logged[0].status, 'needs_review');
  assert.equal(logged[0].amount, 100);
  assert.notEqual(logged[0].amount, PRICE_PAISE);
});

test('maintenance prunes photo uploads older than 7 days and keeps recent ones', T, async () => {
  await app.start();
  const stale = await app.uploadPhoto();
  const recent = await app.uploadPhoto();
  await app.stop();
  const file = (id) => app.path('uploads', `${id}.png`);
  assert.ok(fs.existsSync(file(stale)) && fs.existsSync(file(recent)));
  const old = new Date(Date.now() - 8 * DAY_MS);
  fs.utimesSync(file(stale), old, old);
  const counts = await maintenance();
  assert.ok(counts.uploads >= 1, JSON.stringify(counts));
  assert.ok(!fs.existsSync(file(stale)), 'stale upload deleted');
  assert.ok(fs.existsSync(file(recent)), 'recent upload kept');
});

test('maintenance forgets webhook event claims older than 30 days and keeps recent ones', T, async () => {
  await app.start();
  const oldId = newEventId();
  const newId = newEventId();
  for (const eventId of [oldId, newId]) {
    const r = await app.webhook('subscription.charged', { subscription: { entity: { id: 'sub_X00000002' } } }, { eventId });
    assert.equal(r.status, 200, r.text);
  }
  await app.stop();
  const claim = (id) => app.path('webhook-events', `${id}.json`);
  const old = new Date(Date.now() - 31 * DAY_MS);
  fs.utimesSync(claim(oldId), old, old);
  const counts = await maintenance();
  assert.ok(counts.events >= 1, JSON.stringify(counts));
  assert.ok(!fs.existsSync(claim(oldId)), 'old claim removed');
  assert.ok(fs.existsSync(claim(newId)), 'recent claim kept');
});

test('a photo deletion that failed is retried by maintenance (media_delete_failed, then the folder is removed)', { ...T, skip: ROOT_SKIP }, async () => {
  await app.start();
  const uploadId = await app.uploadPhoto();
  const { gift } = await app.paidGift({ photos: [{ uploadId, caption: 'x', w: 1, h: 1 }] });
  const dir = app.path('media', gift.id);
  fs.chmodSync(dir, 0o500); // the photo inside can't be deleted
  let r;
  try {
    r = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  } finally {
    fs.chmodSync(dir, 0o700);
  }
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'deleted', 'the deletion itself succeeds');
  let stored = app.readGift(gift.id);
  assert.equal(stored.content, null, 'content purged at once');
  assert.equal(stored.mediaPurgePending, true, 'photo deletion still to do');
  assert.ok(fs.existsSync(dir));
  assert.equal(app.ledger({ type: 'media_delete_failed', giftId: gift.id }).length, 1);
  assert.equal((await app.get(`/m/${gift.id}/${uploadId}.png`)).status, 404, 'never served meanwhile');

  const counts = await maintenance();
  assert.ok(counts.media >= 1, JSON.stringify(counts));
  stored = app.readGift(gift.id);
  assert.ok(!stored.mediaPurgePending, 'flag cleared');
  assert.ok(!fs.existsSync(dir), 'photo folder removed');
});

test('hermetic: no request left the machine (fetch guard never fired)', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
