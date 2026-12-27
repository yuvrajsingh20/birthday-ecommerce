/**
 * Who can see what: PIN unlock, pending and expired gifts, private photos, owner-only endpoints,
 * deletion by the buyer and by support, and purging of expired content.
 * node --test tests/compliance/access-and-deletion.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, giftPayload, KEYS, PRICE_PAISE, GIFT_TEXT, PNG_1X1, waitFor, sleep } from './helpers/app.mjs';

const T = { timeout: 60_000 };
let rzp;
let app;

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

const DAY_MS = 24 * 3600 * 1000;

/** A paid gift with one photo. */
async function paidGiftWithPhoto() {
  const uploadId = await app.uploadPhoto();
  const paid = await app.paidGift({ photos: [{ uploadId, caption: 'Us at the beach', w: 1, h: 1 }] });
  return { ...paid, uploadId, photoUrl: `/m/${paid.gift.id}/${uploadId}.png` };
}

const PERSONAL = [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.letter, GIFT_TEXT.reason, GIFT_TEXT.hint, GIFT_TEXT.email, GIFT_TEXT.phone];
function assertNoPersonalData(text, where) {
  for (const s of PERSONAL) assert.ok(!text.includes(s), `${where} must not contain "${s}"`);
}

test('S13 the right PIN opens an active gift: its content and photo URLs; photos are served privately', T, async () => {
  const { gift, photoUrl } = await paidGiftWithPhoto();
  const r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 200, r.text);
  const g = r.body.gift;
  assert.equal(g.id, gift.id);
  assert.equal(g.recipient, GIFT_TEXT.recipient);
  assert.equal(g.sender, GIFT_TEXT.sender);
  assert.equal(g.letter, GIFT_TEXT.letter);
  assert.deepEqual(g.reasons, [GIFT_TEXT.reason]);
  assert.equal(g.cake, 'vanilla');
  assert.equal(g.age, 27);
  assert.deepEqual(g.photos, [{ url: photoUrl, caption: 'Us at the beach', w: 1, h: 1 }]);
  for (const s of [GIFT_TEXT.email, GIFT_TEXT.phone, gift.ownerKey, 'ownerKeyHash', 'salt', 'paymentId', 'orderId']) {
    assert.ok(!r.text.includes(s), `the unlocked gift must not expose ${s}`);
  }
  const photo = await app.get(photoUrl);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.ok(photo.buffer.equals(PNG_1X1), 'the uploaded bytes');
  assert.match(photo.headers.get('cache-control'), /private/);
  assert.match(photo.headers.get('x-robots-tag'), /noindex/);
});

test('S13 once a gift is paid, the original upload URL of its photo stops working (photos are served only from the gift)', T, async () => {
  const uploadId = await app.uploadPhoto();
  const before = await app.get(`/u/${uploadId}.png`);
  assert.equal(before.status, 200, 'the builder can show its own upload');
  const { gift } = await app.paidGift({ photos: [{ uploadId, caption: 'x', w: 1, h: 1 }] });
  await waitFor(async () => (await app.get(`/u/${uploadId}.png`)).status === 404, { what: 'the upload URL to stop serving the photo' });
  assert.equal((await app.get(`/m/${gift.id}/${uploadId}.png`)).status, 200, 'still served from the gift');
});

test('S13 a wrong PIN answers 401 wrong_pin with attemptsLeft and is not recorded as an opening', T, async () => {
  const { gift } = await app.paidGift();
  const ip = '10.250.0.1';
  let r = await app.unlock(gift.id, '0000', { ip });
  assert.equal(r.status, 401, r.text);
  assert.equal(r.body.error, 'wrong_pin');
  assert.equal(r.body.attemptsLeft, 5);
  r = await app.unlock(gift.id, '0001', { ip });
  assert.equal(r.body.attemptsLeft, 4);
  r = await app.unlock(gift.id, 'abcd', { ip });
  assert.equal(r.status, 401, 'a malformed PIN is a wrong PIN');
  assert.equal(r.body.attemptsLeft, 3);
  assert.ok(!('gift' in r.body));
  await sleep(100);
  assert.ok(!app.readGift(gift.id).firstOpenedAt, 'wrong PINs do not count as opening the gift');
  r = await app.unlock(gift.id, GIFT_TEXT.pin, { ip });
  assert.equal(r.status, 200, 'the right PIN still works from that device');
});

test('S13 firstOpenedAt is recorded once, after the first successful unlock', T, async () => {
  const { gift } = await app.paidGift();
  assert.ok(!app.readGift(gift.id).firstOpenedAt);
  const t0 = Date.now();
  let r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 200, r.text);
  const first = await waitFor(() => app.readGift(gift.id).firstOpenedAt, { what: 'firstOpenedAt' });
  assert.ok(first >= t0 && first <= Date.now());
  r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 200, r.text);
  await sleep(250); // the opening is saved in the background
  assert.equal(app.readGift(gift.id).firstOpenedAt, first, 'not moved by later openings');
});

test('S13 a pending (unpaid) gift cannot be opened: unlock 409 not_ready, meta without names, photos 404', T, async () => {
  const uploadId = await app.uploadPhoto();
  const gift = await app.createGift({ photos: [{ uploadId, caption: 'x', w: 1, h: 1 }] });
  assert.ok(app.exists('media', gift.id, `${uploadId}.png`), 'the photo is stored with the gift');
  let r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 409, r.text);
  assert.equal(r.body.error, 'not_ready');
  r = await app.meta(gift.id);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { id: gift.id, status: 'pending', lang: 'en' });
  assertNoPersonalData(r.text, 'meta of a pending gift');
  r = await app.get(`/m/${gift.id}/${uploadId}.png`);
  assert.equal(r.status, 404);
  assert.ok(!app.readGift(gift.id).firstOpenedAt);
});

test('S13 an expired gift answers 410 expired, meta expired (no names), photos 404 and owner status expired', T, async () => {
  const { gift, photoUrl } = await paidGiftWithPhoto();
  assert.equal((await app.get(photoUrl)).status, 200, 'served while active');
  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  let r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 410, r.text);
  assert.equal(r.body.error, 'expired');
  r = await app.meta(gift.id);
  assert.equal(r.body.status, 'expired');
  assertNoPersonalData(r.text, 'meta of an expired gift');
  r = await app.get(photoUrl);
  assert.equal(r.status, 404);
  r = await app.owner(gift);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'expired');
  assert.equal(r.body.url, null);
});

test('a gift bought when links stayed open 90 days keeps its own closing date, and says so once it has closed', T, async () => {
  const { gift } = await app.paidGift();
  const age = (days) => app.writeGift(gift.id, (g) => { g.activatedAt = Date.now() - days * DAY_MS; g.expiresAt = g.activatedAt + 90 * DAY_MS; });
  await age(89);
  assert.equal((await app.unlock(gift.id, GIFT_TEXT.pin)).status, 200, 'still open on day 89');
  await waitFor(() => app.readGift(gift.id).firstOpenedAt, { what: 'the opening to be saved' }); // it is written in the background
  await age(91);
  const r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 410, r.text);
  assert.equal(r.body.openDays, 90);
  assert.equal((await app.meta(gift.id)).body.openDays, 90);
});

test('S13 wrong PINs are capped per gift per day, so trying every 4-digit PIN takes longer than the link stays open', T, async () => {
  const { gift } = await app.paidGift();
  let tries = 0;
  let r;
  do { r = await app.unlock(gift.id, String(tries).padStart(4, '0'), { ip: `10.251.0.${++tries}` }); } while (r.status === 401 && tries < 60);
  assert.equal(r.status, 429, r.text);
  assert.equal(r.body.error, 'locked');
  assert.ok(r.body.retryAfter > 23 * 3600, 'locked until the next day');
  assert.ok(tries * 365 < 10_000, `${tries} tries a day would cover every PIN within the year`);
  assert.equal((await app.unlock(gift.id, '9999', { ip: '10.251.0.200' })).status, 429, 'a new device does not get around it');
});

test('an odd LINK_EXPIRY_DAYS still sells gifts that open', T, async () => {
  for (const [days, sold] of [['20000', 20_000], ['0', 365], ['-5', 365]]) {
    const odd = await startApp({ mock: rzp, env: { LINK_EXPIRY_DAYS: days } });
    try {
      const { gift } = await odd.paidGift();
      assert.equal((await odd.unlock(gift.id, '0000')).status, 401, `${days}: one wrong PIN is not the end of it`);
      assert.equal((await odd.unlock(gift.id, GIFT_TEXT.pin)).status, 200, `${days}: the right PIN opens it`);
      const stored = odd.readGift(gift.id);
      assert.equal(stored.expiresAt - stored.activatedAt, sold * DAY_MS, `${days}: sold for ${sold} days`);
    } finally { await odd.close(); }
  }
});

test('one address can upload the photos of 12 full gifts in an hour, and no more', T, async () => {
  const upload = () => app.request('POST', '/api/uploads', { rawBody: PNG_1X1, headers: { 'Content-Type': 'image/png' }, ip: '10.252.0.1' });
  for (let i = 1; i <= 12 * 15; i++) assert.equal((await upload()).status, 201, `photo ${i}`); // a mixtape has the most photos: 15
  assert.equal((await upload()).status, 429);
});

test('a gift needs a PIN: no order is made without one', T, async () => {
  const before = rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
  for (const pin of ['', undefined, '12', 'abcd']) {
    const r = await app.post('/api/gifts', giftPayload({ pin }));
    assert.equal(r.status, 400, `pin ${pin}: ${r.text}`);
  }
  assert.equal(rzp.requests({ method: 'POST', path: /\/orders$/ }).length, before);
});

test('a gift holds 8 photos, all of them shown after the PIN; the server never keeps a ninth', T, async () => {
  const uploads = await Promise.all(Array.from({ length: 9 }, () => app.uploadPhoto()));
  const photos = uploads.map((uploadId, i) => ({ uploadId, caption: `Photo ${i + 1}`, w: 1, h: 1 }));
  const { gift } = await app.paidGift({ photos });
  const shown = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift.photos;
  assert.deepEqual(shown.map((p) => p.caption), photos.slice(0, 8).map((p) => p.caption));
  for (const p of shown) assert.equal((await app.get(p.url)).status, 200, p.url);
});

test('S13 maintenance purges an expired gift (content, contact, hint and PIN cleared, analytics ids removed, photos deleted) and keeps the payment and invoice', T, async () => {
  const { gift, payment, invoiceNo, photoUrl } = await paidGiftWithPhoto();
  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  const before = app.readGift(gift.id);
  assert.equal(before.analytics.cid, '1234567890.1700000000', 'the gift had analytics ids');

  // The CLI's maintenance runs alone (the server's own maintenance timer must not race it).
  await app.stop();
  const m = await app.admin('maintenance');
  await app.start();
  assert.equal(m.code, 0, m.out);

  const stored = app.readGift(gift.id);
  assert.equal(stored.content, null);
  assert.equal(stored.contact, null);
  assert.equal(stored.hint, '');
  assert.equal(stored.pin, null);
  assert.equal(typeof stored.purgedAt, 'number');
  assert.ok(!('cid' in stored.analytics) && !('sid' in stored.analytics), 'browser/session ids removed');
  assert.equal(stored.analytics.landing, '/', 'non-personal attribution kept');
  assert.equal(stored.invoiceNo, invoiceNo, 'invoice number kept');
  assert.equal(stored.payment.paymentId, payment.id, 'payment record kept');
  assert.equal(stored.payment.amount, PRICE_PAISE);
  assert.equal(stored.ownerKeyHash, before.ownerKeyHash, 'the buyer can still open the invoice');
  assert.ok(!stored.mediaPurgePending);
  assert.ok(!app.exists('media', gift.id), 'photos deleted');
  assertNoPersonalData(fs.readFileSync(app.giftFile(gift.id), 'utf8'), 'the purged gift file');
  assert.equal(app.ledger({ type: 'gift_expired', giftId: gift.id }).length, 1);

  assert.equal((await app.get(photoUrl)).status, 404);
  const inv = await app.invoice(gift);
  assert.equal(inv.status, 200, inv.text);
  assert.equal(inv.body.invoice.number, invoiceNo);
});

test('S15 the buyer deletes their gift: a wrong or missing key is refused (403); the right key deletes it: content purged, photos gone, link closed, invoice still downloadable', T, async () => {
  const { gift, payment, invoiceNo, uploadId, photoUrl } = await paidGiftWithPhoto();
  let r = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: 'wrong-owner-key-0123456789' });
  assert.equal(r.status, 403, r.text);
  r = await app.post(`/api/gifts/${gift.id}/delete`, {});
  assert.equal(r.status, 403, r.text);
  assert.equal(app.readGift(gift.id).status, 'active', 'nothing changed');
  assert.ok(app.exists('media', gift.id, `${uploadId}.png`));

  r = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, { status: 'deleted', invoiceNo });

  const stored = app.readGift(gift.id);
  assert.equal(stored.status, 'deleted');
  assert.equal(stored.deletedBy, 'owner');
  assert.equal(typeof stored.deletedAt, 'number');
  assert.equal(stored.content, null);
  assert.equal(stored.contact, null);
  assert.equal(stored.pin, null);
  assert.equal(stored.hint, '');
  assert.equal(stored.invoiceNo, invoiceNo);
  assert.equal(stored.payment.paymentId, payment.id);
  assertNoPersonalData(fs.readFileSync(app.giftFile(gift.id), 'utf8'), 'the deleted gift file');
  assert.ok(!app.exists('media', gift.id), 'the photo folder is gone');

  r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 410, r.text);
  assert.equal(r.body.error, 'removed');
  r = await app.meta(gift.id);
  assert.deepEqual(r.body, { id: gift.id, status: 'removed', lang: 'en' });
  assert.equal((await app.get(photoUrl)).status, 404);
  r = await app.owner(gift);
  assert.equal(r.body.status, 'deleted');
  assert.equal(r.body.url, null);
  assert.equal(r.body.recipient, '');
  r = await app.confirm(gift, payment.id);
  assert.equal(r.status, 410, 'a deleted gift is never brought back');

  r = await app.invoice(gift);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.invoice.number, invoiceNo);
  assert.equal((await app.invoice(gift, null)).status, 403, 'still owner-only');

  const deleted = app.ledger({ type: 'gift_deleted', giftId: gift.id });
  assert.equal(deleted.length, 1);
  assert.equal(deleted[0].via, 'owner');
  r = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(r.status, 200, 'deleting again is harmless');
  assert.equal(app.ledger({ type: 'gift_deleted', giftId: gift.id }).length, 1);
});

test('S15 support deletion: admin delete without --yes is a dry run; with --yes the running server sees it immediately', T, async () => {
  const { gift } = await app.paidGift();
  let r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 200, 'opened (the server has the gift in its cache)');
  await waitFor(() => app.readGift(gift.id).firstOpenedAt, { what: 'firstOpenedAt' });

  let a = await app.admin('delete', gift.id, '--reason', 'customer asked by email');
  assert.equal(a.code, 0, a.out);
  assert.equal(a.json.dryRun, true);
  assert.equal(app.readGift(gift.id).status, 'active');
  assert.equal((await app.meta(gift.id)).body.status, 'active');

  a = await app.admin('delete', gift.id, '--reason', 'customer asked by email', '--yes');
  assert.equal(a.code, 0, a.out);
  assert.equal(a.json.status, 'deleted');
  assert.equal(a.json.deletedBy, 'support');
  assertNoPersonalData(a.out, 'admin delete output');

  r = await app.meta(gift.id);
  assert.equal(r.body.status, 'removed', 'the running server sees the deletion at once');
  r = await app.unlock(gift.id, GIFT_TEXT.pin);
  assert.equal(r.status, 410);
  assert.equal(r.body.error, 'removed');
  const stored = app.readGift(gift.id);
  assert.equal(stored.deletedBy, 'support');
  assert.equal(stored.content, null);
  const logged = app.ledger({ type: 'gift_deleted', giftId: gift.id });
  assert.equal(logged.length, 1);
  assert.equal(logged[0].via, 'support');
  assert.equal(logged[0].note, 'customer asked by email');
});

test('admin show and find print payment facts but never the gift\'s content', T, async () => {
  const { gift, payment, invoiceNo } = await app.paidGift();
  const show = await app.admin('show', gift.id);
  assert.equal(show.code, 0, show.out);
  assert.equal(show.json.id, gift.id);
  assert.equal(show.json.status, 'active');
  assert.equal(show.json.invoiceNo, invoiceNo);
  assert.equal(show.json.payment.paymentId, payment.id);
  assert.equal(show.json.payment.amount, '₹199.00');
  for (const ref of [gift.orderId, payment.id, invoiceNo]) {
    const f = await app.admin('find', ref);
    assert.equal(f.code, 0, f.out);
    assert.equal(f.json.id, gift.id, `find ${ref}`);
    assertNoPersonalData(f.out, `admin find ${ref}`);
  }
  for (const s of [...PERSONAL, 'ownerKeyHash', 'salt']) assert.ok(!show.out.includes(s), `admin show must not print ${s}`);
});

test('owner status needs the owner key in the X-Owner-Key header (403 with the key in the URL or a wrong key)', T, async () => {
  const gift = await app.createGift();
  let r = await app.get(`/api/gifts/${gift.id}/owner?key=${encodeURIComponent(gift.ownerKey)}&ownerKey=${encodeURIComponent(gift.ownerKey)}`);
  assert.equal(r.status, 403, r.text);
  r = await app.owner(gift, 'wrong-owner-key-0123456789');
  assert.equal(r.status, 403, r.text);
  r = await app.owner(gift);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.body.status, 'pending');
  assert.equal(r.body.recipient, GIFT_TEXT.recipient, 'the buyer sees their own gift');
});

test('hermetic: no request left the machine (fetch guard never fired)', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
