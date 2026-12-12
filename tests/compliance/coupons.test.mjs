/**
 * Checkout coupons: the server decides every amount; a coupon and the comeback offer never stack
 * (the lower price wins, a tie goes to the coupon); free coupons skip Razorpay, make no invoice and
 * take a use atomically; paid uses are counted once; the admin manages coupons behind its login; and
 * checkout without a coupon keeps working when the coupon store is broken.
 * node --test tests/compliance/coupons.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, PRICE_PAISE, events, giftPayload } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const ADMIN = Object.freeze({
  ADMIN_ID: 'owner',
  ADMIN_PASSWORD: 'correct horse battery staple',
  ADMIN_SESSION_SECRET: 'admin-session-secret-for-the-tests',
});
const PRICE = PRICE_PAISE / 100; // 199 in every test app
let rzp;
let app;
let token = '';

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp, env: { ...ADMIN, EXIT_DISCOUNT_INR: '20' } });
  const r = await app.post('/api/admin/login', { id: ADMIN.ADMIN_ID, password: ADMIN.ADMIN_PASSWORD });
  assert.equal(r.status, 200, r.text);
  token = r.body.token;
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

const auth = () => ({ headers: { Authorization: `Bearer ${token}` } });
const adminPost = (path, body = {}) => app.post(path, body, auth());

async function createCoupon(body) {
  const r = await adminPost('/api/admin/coupons', body);
  assert.equal(r.status, 201, r.text);
  return r.body.coupon;
}

async function couponList() {
  const r = await app.get('/api/admin/coupons', auth());
  assert.equal(r.status, 200, r.text);
  return r.body;
}

const couponRow = async (code) => (await couponList()).coupons.find((c) => c.code === code);

/** Change coupons.json like another process would (the server reads it on every call). */
function editCoupons(mutate) {
  const file = app.path('coupons.json');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  mutate(data.coupons);
  fs.writeFileSync(`${file}.test.tmp`, JSON.stringify(data));
  fs.renameSync(`${file}.test.tmp`, file);
}

const check = (code) => app.post('/api/coupons/check', { code });
const freeConfirm = (gift) => app.post(`/api/gifts/${gift.id}/confirm`, { ownerKey: gift.ownerKey, provider: 'free' });

test('admin coupon endpoints need an admin session', T, async () => {
  assert.equal((await app.get('/api/admin/coupons')).status, 401);
  assert.equal((await app.post('/api/admin/coupons', { code: 'NOPE10', kind: 'flat', amountInr: 10 })).status, 401);
  assert.equal((await app.post('/api/admin/coupons/NOPE10/state', { active: false })).status, 401);
  assert.equal((await app.post('/api/admin/coupons/NOPE10/delete', {})).status, 401);
  const bad = await app.get('/api/admin/coupons', { headers: { Authorization: 'Bearer 1.abc.0000' } });
  assert.equal(bad.status, 401);
});

test('new coupons are validated, normalised and unique', T, async () => {
  const cases = [
    [{ code: 'ab', kind: 'flat', amountInr: 10 }, 'code', 'format'],
    [{ code: 'HAS SPACE!', kind: 'flat', amountInr: 10 }, 'code', 'format'],
    [{ code: 'GOOD10', kind: 'half', amountInr: 10 }, 'kind', 'required'],
    [{ code: 'GOOD10', kind: 'flat' }, 'amountInr', 'required'],
    [{ code: 'GOOD10', kind: 'flat', amountInr: 2.5 }, 'amountInr', 'format'],
    [{ code: 'GOOD10', kind: 'flat', amountInr: PRICE }, 'amountInr', 'too_big'],
    [{ code: 'GOOD10', kind: 'flat', amountInr: 10, maxUses: 0 }, 'maxUses', 'format'],
    [{ code: 'GOOD10', kind: 'flat', amountInr: 10, endsOn: '2026-02-31' }, 'endsOn', 'format'],
    [{ code: 'GOOD10', kind: 'flat', amountInr: 10, endsOn: '2020-01-01' }, 'endsOn', 'past'],
  ];
  for (const [body, field, reason] of cases) {
    const r = await adminPost('/api/admin/coupons', body);
    assert.equal(r.status, 400, `${JSON.stringify(body)} -> ${r.text}`);
    assert.deepEqual([r.body.error, r.body.field, r.body.reason], ['invalid', field, reason], JSON.stringify(body));
  }
  const c = await createCoupon({ code: ' good-10 ', kind: 'flat', amountInr: 10, maxUses: '5', endsOn: '2099-12-31' });
  assert.equal(c.code, 'GOOD10');
  assert.equal(c.status, 'live');
  assert.equal(c.finalInr, PRICE - 10);
  assert.equal(c.maxUses, 5);
  assert.equal(c.usedCount, 0);
  assert.equal(c.endsOn, '2099-12-31');
  const again = await adminPost('/api/admin/coupons', { code: 'good10', kind: 'free' });
  assert.equal(again.status, 409);
  assert.equal(again.body.error, 'code_taken');
  const free = await createCoupon({ code: 'FREEGOOD', kind: 'free', amountInr: 50 });
  assert.equal(free.amountInr, 0, 'a free coupon has no amount');
  assert.equal(free.finalInr, 0);
  assert.ok(app.ledger({ type: 'coupon_created' }).some((e) => e.note === 'GOOD10 flat 10 max 5 ends 2099-12-31'));
});

test('the coupon box check: usable codes, and what buyers are told otherwise', T, async () => {
  await createCoupon({ code: 'CHECK30', kind: 'flat', amountInr: 30 });
  const ok = await check('check30');
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(ok.body.coupon, { code: 'CHECK30', kind: 'flat', offInr: 30, finalInr: PRICE - 30, priceInr: PRICE });

  for (const code of ['NOSUCHCODE', 'x', '', '../../etc']) {
    const r = await check(code);
    assert.equal(r.status, 404, `${code}: ${r.text}`);
    assert.deepEqual(r.body, { error: 'coupon_invalid', reason: 'not_found' });
  }
  // Switched off: reads exactly like an unknown code.
  assert.equal((await adminPost('/api/admin/coupons/CHECK30/state', { active: false })).status, 200);
  assert.deepEqual((await check('CHECK30')).body, { error: 'coupon_invalid', reason: 'not_found' });
  assert.equal((await couponRow('CHECK30')).status, 'off');
  const on = await adminPost('/api/admin/coupons/CHECK30/state', { active: true });
  assert.equal(on.body.coupon.status, 'live');
  assert.equal((await adminPost('/api/admin/coupons/CHECK30/state', { active: 'yes' })).status, 400);
  assert.equal((await adminPost('/api/admin/coupons/NOTHERE/state', { active: true })).status, 404);

  await createCoupon({ code: 'ENDED5', kind: 'flat', amountInr: 5 });
  editCoupons((list) => { list.find((c) => c.code === 'ENDED5').expiresAt = Date.now() - 1000; });
  assert.deepEqual((await check('ENDED5')).body, { error: 'coupon_invalid', reason: 'expired' });
  assert.equal((await couponRow('ENDED5')).status, 'expired');

  await createCoupon({ code: 'GONE5', kind: 'flat', amountInr: 5, maxUses: 2 });
  editCoupons((list) => { list.find((c) => c.code === 'GONE5').usedCount = 2; });
  assert.deepEqual((await check('GONE5')).body, { error: 'coupon_invalid', reason: 'used_up' });
  assert.equal((await couponRow('GONE5')).status, 'used_up');
});

test('a flat coupon lowers the Razorpay order and is counted once when the gift is paid', T, async () => {
  await createCoupon({ code: 'WISH30', kind: 'flat', amountInr: 30 });
  const gift = await app.createGift({ coupon: 'wish30' });
  assert.equal(gift.provider, 'razorpay');
  assert.equal(gift.amount, (PRICE - 30) * 100);
  const order = rzp.order(gift.orderId);
  assert.equal(order.amount, (PRICE - 30) * 100, 'Razorpay charges the coupon price');
  assert.equal(order.notes.coupon, 'WISH30');
  const stored = app.readGift(gift.id);
  assert.deepEqual(stored.payment.coupon, { code: 'WISH30', kind: 'flat', offInr: 30 });
  assert.equal(stored.payment.offer, undefined);
  assert.equal((await couponRow('WISH30')).usedCount, 0, 'not counted before payment');

  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 200, r.text);
  assert.ok(r.body.invoiceNo, 'a paid coupon order gets its invoice');
  // The same payment reported again (webhook after the checkout confirmation) changes nothing.
  const w = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(w.status, 200, w.text);
  assert.equal((await couponRow('WISH30')).usedCount, 1, 'counted exactly once');
  assert.ok(app.ledger({ type: 'gift_activated', giftId: gift.id }).some((e) => e.note === 'coupon WISH30'));
});

test('the comeback offer and a coupon never stack: the lower price wins, a tie goes to the coupon', T, async () => {
  await createCoupon({ code: 'SMALL10', kind: 'flat', amountInr: 10 });
  await createCoupon({ code: 'SAME20', kind: 'flat', amountInr: 20 });
  await createCoupon({ code: 'BIG50', kind: 'flat', amountInr: 50 });

  const exitWins = await app.createGift({ coupon: 'SMALL10', offer: 'exit' });
  assert.equal(exitWins.amount, (PRICE - 20) * 100);
  let g = app.readGift(exitWins.id);
  assert.equal(g.payment.offer, 'exit');
  assert.equal(g.payment.coupon, undefined, 'a coupon that lost is not recorded (and never counted)');

  const tie = await app.createGift({ coupon: 'SAME20', offer: 'exit' });
  assert.equal(tie.amount, (PRICE - 20) * 100);
  g = app.readGift(tie.id);
  assert.equal(g.payment.offer, undefined);
  assert.equal(g.payment.coupon.code, 'SAME20');

  const couponWins = await app.createGift({ coupon: 'BIG50', offer: 'exit' });
  assert.equal(couponWins.amount, (PRICE - 50) * 100);
  assert.equal(rzp.order(couponWins.orderId).amount, (PRICE - 50) * 100);

  const exitOnly = await app.createGift({ offer: 'exit' });
  assert.equal(exitOnly.amount, (PRICE - 20) * 100);
  assert.equal(app.readGift(exitOnly.id).payment.offer, 'exit');
});

test('an order with a coupon that cannot be used is refused, and nothing is stored', T, async () => {
  const before = fs.readdirSync(app.path('gifts')).length;
  for (const [code, reason] of [['NOSUCH99', 'not_found'], ['ENDED5', 'expired'], ['GONE5', 'used_up']]) {
    const r = await app.post('/api/gifts', giftPayload({ coupon: code }));
    assert.equal(r.status, 409, `${code}: ${r.text}`);
    assert.deepEqual(r.body, { error: 'coupon_invalid', reason });
  }
  assert.equal(fs.readdirSync(app.path('gifts')).length, before, 'no gift was saved for a refused code');
});

test('a free coupon skips Razorpay, makes no invoice and is limited to its uses', T, async () => {
  await createCoupon({ code: 'FREEBDAY', kind: 'free', maxUses: 1 });
  const ordersBefore = rzp.orders.size;
  // Two buyers apply the code before either confirms: only one can have the last use.
  const a = await app.createGift({ coupon: 'freebday' });
  const b = await app.createGift({ coupon: 'FREEBDAY' });
  for (const g of [a, b]) {
    assert.equal(g.provider, 'free');
    assert.equal(g.amount, 0);
    assert.equal(g.orderId, null);
    assert.equal(g.response.meta, null, 'no Meta event ids for a free order');
    const stored = app.readGift(g.id);
    assert.equal(stored.meta, null, 'no Meta matching data kept for a free order');
    assert.deepEqual(stored.payment.coupon, { code: 'FREEBDAY', kind: 'free', offInr: PRICE });
  }
  assert.equal(rzp.orders.size, ordersBefore, 'no Razorpay order for a free gift');

  const ra = await freeConfirm(a);
  assert.equal(ra.status, 200, ra.text);
  assert.equal(ra.body.status, 'active');
  assert.equal(ra.body.invoiceNo, null, 'nothing was sold: no invoice');
  assert.equal(app.invoices({ giftId: a.id }).length, 0);
  assert.equal((await app.invoice(a)).status, 404);
  assert.equal((await couponRow('FREEBDAY')).usedCount, 1);
  assert.ok(app.ledger({ type: 'gift_activated', giftId: a.id }).some((e) => e.note === 'free coupon FREEBDAY'));

  const rb = await freeConfirm(b);
  assert.equal(rb.status, 410, rb.text);
  assert.equal(rb.body.error, 'coupon_ended');
  assert.equal(app.readGift(b.id).status, 'pending', 'the second gift is not made');
  assert.equal((await couponRow('FREEBDAY')).usedCount, 1, 'never more uses than allowed');
  // Confirming the made gift again changes nothing (no second use).
  assert.equal((await freeConfirm(a)).status, 200);
  assert.equal((await couponRow('FREEBDAY')).usedCount, 1);
  // A new order now sees the code as used up.
  const c = await app.post('/api/gifts', giftPayload({ coupon: 'FREEBDAY' }));
  assert.deepEqual([c.status, c.body.reason], [409, 'used_up']);

  // Maintenance never issues a late invoice for a free gift.
  const m = await app.admin('maintenance');
  assert.equal(m.code, 0, m.out);
  assert.equal(app.invoices({ giftId: a.id }).length, 0);
  assert.equal(app.readGift(a.id).invoiceNo, undefined);
});

test('a free coupon switched off after it was applied is refused at confirmation', T, async () => {
  await createCoupon({ code: 'FREEOFF', kind: 'free' });
  const g = await app.createGift({ coupon: 'FREEOFF' });
  assert.equal((await adminPost('/api/admin/coupons/FREEOFF/state', { active: false })).status, 200);
  const r = await freeConfirm(g);
  assert.deepEqual([r.status, r.body.error], [410, 'coupon_ended']);
  assert.equal(app.readGift(g.id).status, 'pending');
});

test('the orders list shows free orders and the coupon each order used', T, async () => {
  await createCoupon({ code: 'LISTFREE', kind: 'free' });
  await createCoupon({ code: 'LIST40', kind: 'flat', amountInr: 40 });
  const free = await app.createGift({ coupon: 'LISTFREE' });
  const pendingFree = await app.createGift({ coupon: 'LISTFREE' });
  assert.equal((await freeConfirm(free)).status, 200);
  const { gift: paid } = await app.paidGift({ coupon: 'LIST40' });

  const r = await app.get('/api/admin/payments', auth());
  assert.equal(r.status, 200, r.text);
  const row = (id) => r.body.payments.find((p) => p.giftId === id);
  assert.equal(row(free.id).free, true);
  assert.equal(row(free.id).amountInr, 0);
  assert.deepEqual(row(free.id).coupon, { code: 'LISTFREE', kind: 'free', offInr: PRICE });
  assert.equal(row(pendingFree.id), undefined, 'a free order that was never made is not listed');
  assert.equal(row(paid.id).free, false);
  assert.equal(row(paid.id).amountInr, PRICE - 40);
  assert.deepEqual(row(paid.id).coupon, { code: 'LIST40', kind: 'flat', offInr: 40 });
  assert.ok(r.body.freeCount >= 1);
});

test('deleting a coupon stops it; orders that used it keep their price', T, async () => {
  await createCoupon({ code: 'BYE15', kind: 'flat', amountInr: 15 });
  const { gift } = await app.paidGift({ coupon: 'BYE15' });
  const d = await app.request('POST', '/api/admin/coupons/BYE15/delete', auth());
  assert.equal(d.status, 200, d.text);
  assert.equal((await adminPost('/api/admin/coupons/BYE15/delete')).status, 404);
  assert.equal((await check('BYE15')).body.reason, 'not_found');
  assert.equal(await couponRow('BYE15'), undefined);
  assert.equal(app.readGift(gift.id).payment.amount, (PRICE - 15) * 100);
  assert.ok(app.ledger({ type: 'coupon_deleted' }).some((e) => e.note === 'BYE15'));
});

test('checkout without a coupon keeps working when the coupon store is broken', T, async () => {
  fs.writeFileSync(app.path('coupons.json'), '{ not json');
  try {
    const plain = await app.createGift();
    assert.equal(plain.amount, PRICE_PAISE);
    const r = await check('WISH30');
    assert.deepEqual([r.status, r.body.error], [503, 'coupons_unavailable']);
    const withCode = await app.post('/api/gifts', giftPayload({ coupon: 'WISH30' }));
    assert.deepEqual([withCode.status, withCode.body.error], [503, 'coupons_unavailable']);
    const list = await app.get('/api/admin/coupons', auth());
    assert.deepEqual([list.status, list.body.error], [503, 'coupons_unavailable']);
  } finally {
    fs.writeFileSync(app.path('coupons.json'), JSON.stringify({ v: 1, coupons: [] }));
  }
  assert.deepEqual(app.blockedRequests(), []);
});
