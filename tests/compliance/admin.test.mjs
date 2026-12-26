/**
 * Owner admin (/secret): the order list gives support each paid gift's link and, for gifts made since
 * PIN copies were introduced, the PIN the buyer chose, so that a buyer who lost them can be helped.
 * The copy is encrypted at rest and bound to its gift, readable only with an admin session, and
 * deleted with the gift's content. Nothing else (public, buyer or CLI) ever returns it.
 * node --test tests/compliance/admin.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, KEYS, GIFT_TEXT } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const ADMIN = Object.freeze({
  ADMIN_ID: 'owner',
  ADMIN_PASSWORD: 'correct horse battery staple',
  ADMIN_SESSION_SECRET: 'admin-session-secret-for-the-tests',
});
let rzp;
let app;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp, env: ADMIN });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

async function login(a = app) {
  const r = await a.post('/api/admin/login', { id: ADMIN.ADMIN_ID, password: ADMIN.ADMIN_PASSWORD });
  assert.equal(r.status, 200, r.text);
  return r.body.token;
}

async function orders(a = app) {
  const r = await a.get('/api/admin/payments', { headers: { Authorization: `Bearer ${await login(a)}` } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get('cache-control'), 'no-store', 'the list holds PINs: never cached');
  return r.body;
}

async function rowFor(id, a = app) {
  const row = (await orders(a)).payments.find((p) => p.giftId === id);
  assert.ok(row, `gift ${id} is listed`);
  return row;
}

/** Every string anywhere in a JSON value. */
function strings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
}

test('a new paid gift is listed with its link and the PIN the buyer chose', T, async () => {
  const { gift } = await app.paidGift();
  const row = await rowFor(gift.id);
  assert.equal(row.status, 'active');
  assert.equal(row.link, `${app.base}/g/${gift.id}`);
  assert.deepEqual(row.pin, { state: 'saved', length: 4, value: GIFT_TEXT.pin });
  for (const s of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.reason, GIFT_TEXT.hint]) {
    assert.ok(!strings(row).some((v) => v.includes(s)), `the list never carries the gift's content ("${s}")`);
  }
});

test('a 6-digit PIN comes back whole, leading zero included', T, async () => {
  const { gift } = await app.paidGift({ pinLength: 6, pin: '024680' });
  assert.deepEqual((await rowFor(gift.id)).pin, { state: 'saved', length: 6, value: '024680' });
});

test('the stored gift holds the PIN hashed and sealed, never in plain text, and still opens with it', T, async () => {
  const { gift } = await app.paidGift();
  const stored = app.readGift(gift.id);
  assert.match(stored.pin.sealed, /^v1\./);
  assert.ok(stored.pin.salt && stored.pin.hash, 'the scrypt hash is still what opens the gift');
  assert.ok(!strings(stored).includes(GIFT_TEXT.pin), 'no field holds the PIN in plain text');
  assert.ok(!fs.readFileSync(app.giftFile(gift.id), 'utf8').includes(`"${GIFT_TEXT.pin}"`));
  const u = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(u.status, 200, u.text);
});

test('public and buyer endpoints never return the PIN or its sealed copy', T, async () => {
  const { gift } = await app.paidGift();
  const sealed = app.readGift(gift.id).pin.sealed;
  for (const [what, r] of [
    ['meta', await app.meta(gift.id)],
    ['owner', await app.owner(gift)],
    ['invoice', await app.invoice(gift)],
    ['unlock', await app.unlock(gift.id, GIFT_TEXT.pin)],
  ]) {
    assert.equal(r.status, 200, `${what}: ${r.text}`);
    assert.ok(!r.text.includes(sealed) && !/"sealed"/.test(r.text), `${what} must not return the sealed copy`);
    assert.ok(!strings(r.body).includes(GIFT_TEXT.pin), `${what} must not return the PIN`);
  }
});

test('analytics needs a valid admin session and returns aggregates only', T, async () => {
  const { gift } = await app.paidGift();
  assert.equal((await app.get('/api/admin/analytics')).status, 401);
  const token = await login();
  const r = await app.get('/api/admin/analytics?range=all', { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(typeof r.body.sales.paid, 'number');
  assert.ok(r.body.sales.paid >= 1);
  const blob = r.text;
  for (const s of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.reason, GIFT_TEXT.hint, GIFT_TEXT.pin, GIFT_TEXT.email, GIFT_TEXT.phone, gift.id]) {
    assert.equal(blob.includes(s), false, `analytics must not carry ${s}`);
  }
  assert.equal((await app.get('/api/admin/analytics?range=day&day=2026-02-31', { headers: { Authorization: `Bearer ${token}` } })).status, 400);
});

test('the order list needs a valid admin session', T, async () => {
  await app.paidGift();
  const token = await login();
  const forged = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
  for (const headers of [{}, { Authorization: 'Bearer nope' }, { Authorization: `Bearer ${forged}` }]) {
    const r = await app.get('/api/admin/payments', { headers });
    assert.equal(r.status, 401, r.text);
    assert.ok(!r.text.includes('/g/'), 'no links without a session');
  }
});

test('a gift made before PIN copies were kept still shows its link, and says its PIN was not saved', T, async () => {
  const { gift } = await app.paidGift();
  await app.writeGift(gift.id, (g) => { delete g.pin.sealed; });
  const row = await rowFor(gift.id);
  assert.equal(row.link, `${app.base}/g/${gift.id}`);
  assert.deepEqual(row.pin, { state: 'not_saved', length: 4 });
});

test('a sealed PIN moved onto another gift does not open', T, async () => {
  const a = await app.paidGift();
  const b = await app.paidGift({ pin: '8642' });
  const sealedA = app.readGift(a.gift.id).pin.sealed;
  await app.writeGift(b.gift.id, (g) => { g.pin.sealed = sealedA; });
  assert.deepEqual((await rowFor(b.gift.id)).pin, { state: 'unreadable', length: 4 });
});

test('deleting a gift deletes its PIN copy, and the closed gift lists no PIN', T, async () => {
  const { gift } = await app.paidGift();
  const d = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(d.status, 200, d.text);
  assert.equal(app.readGift(gift.id).pin, null, 'the sealed copy goes with the content');
  const row = await rowFor(gift.id);
  assert.equal(row.status, 'deleted');
  assert.deepEqual(row.pin, { state: 'gone' });
});

test('an expired gift lists no PIN even before housekeeping purges it', T, async () => {
  const { gift } = await app.paidGift();
  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 1000; });
  const row = await rowFor(gift.id);
  assert.equal(row.status, 'expired');
  assert.deepEqual(row.pin, { state: 'gone' });
});

test('the support CLI still never prints the PIN copy', T, async () => {
  const { gift } = await app.paidGift();
  const sealed = app.readGift(gift.id).pin.sealed;
  const show = await app.admin('show', gift.id);
  assert.equal(show.code, 0, show.out);
  assert.ok(!show.out.includes(sealed) && !show.out.includes('sealed'));
});

test('after the admin secret changes, saved copies read as unreadable and the gift still opens', T, async () => {
  const other = await startApp({ mock: rzp, env: ADMIN });
  try {
    const { gift } = await other.paidGift();
    await other.stop();
    other.env.ADMIN_SESSION_SECRET = 'a-different-secret-after-rotation';
    await other.start();
    assert.deepEqual((await rowFor(gift.id, other)).pin, { state: 'unreadable', length: 4 });
    const u = await other.unlock(gift.id, GIFT_TEXT.pin);
    assert.equal(u.status, 200, 'the scrypt hash still opens the gift');
  } finally {
    await other.close();
  }
});

test('without an admin secret, new gifts keep only the hash', T, async () => {
  const bare = await startApp({ mock: rzp });
  try {
    const { gift } = await bare.paidGift();
    const stored = bare.readGift(gift.id);
    assert.equal(stored.pin.sealed, undefined);
    assert.ok(stored.pin.hash && stored.pin.salt);
  } finally {
    await bare.close();
  }
});
