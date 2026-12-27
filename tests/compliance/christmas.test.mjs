/**
 * Christmas surprises (server/occasion.js): the same orders, payments and privacy rules as a
 * birthday gift, with their own tree, words and page. And the other way round: nothing about a
 * birthday gift changed, so links and records made before Christmas existed keep working.
 * node --test tests/compliance/christmas.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, giftPayload, KEYS, GIFT_TEXT, PRICE_PAISE, DAY_MS } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const ADMIN = Object.freeze({ ADMIN_ID: 'owner', ADMIN_PASSWORD: 'correct horse battery staple', ADMIN_SESSION_SECRET: 'admin-session-secret-for-the-tests' });
/** What the Christmas builder sends on top of the usual fields. */
const XMAS = Object.freeze({ occasion: 'christmas', tree: 'rose', cake: 'plum', age: '', letter: 'Merry Christmas! Thank you for this year.' });
const BIRTHDAY_WORDS = /birthday|जन्मदिन|🎂|🎈/i;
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

test('a Christmas gift is charged like any other and stores its occasion and tree', T, async () => {
  const { gift } = await app.paidGift(XMAS);
  assert.equal(gift.amount, PRICE_PAISE);
  const stored = app.readGift(gift.id);
  assert.equal(stored.occasion, 'christmas');
  assert.equal(stored.content.tree, 'rose');
  assert.equal(stored.content.cake, 'plum');
  assert.equal(stored.content.age, null);
  // Razorpay and the ledger learn that it is a Christmas gift, and nothing about the people in it.
  assert.deepEqual(rzp.order(gift.orderId).notes, { giftId: gift.id, occasion: 'christmas' });
  const [created] = app.ledger({ type: 'order_created', giftId: gift.id });
  assert.match(created.note, /; christmas$/);
  for (const secret of [GIFT_TEXT.recipient, GIFT_TEXT.sender, XMAS.letter, GIFT_TEXT.pin]) assert.ok(!JSON.stringify([rzp.order(gift.orderId), created]).includes(secret), secret);
});

test('the recipient gets the occasion before the PIN, and the tree only after it', T, async () => {
  const { gift } = await app.paidGift({ ...XMAS, age: 31 });
  const meta = (await app.meta(gift.id)).body;
  assert.equal(meta.occasion, 'christmas');
  assert.ok(!('tree' in meta) && !('letter' in meta));
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.equal(opened.occasion, 'christmas');
  assert.equal(opened.tree, 'rose');
  assert.equal(opened.age, null, 'an age sent with a Christmas gift is dropped');
  assert.equal(opened.letter, XMAS.letter);
});

test('a birthday gift answers and stores exactly what it did before', T, async () => {
  const { gift } = await app.paidGift();
  const stored = app.readGift(gift.id);
  assert.ok(!('occasion' in stored));
  assert.deepEqual(Object.keys(stored.content).sort(), ['age', 'cake', 'letter', 'photos', 'reasons', 'recipient', 'sender']);
  assert.deepEqual(rzp.order(gift.orderId).notes, { giftId: gift.id });
  assert.deepEqual(Object.keys((await app.meta(gift.id)).body).sort(), ['expiresAt', 'hint', 'id', 'lang', 'pinLength', 'recipient', 'sender', 'status']);
  assert.deepEqual(Object.keys((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift).sort(), ['age', 'cake', 'expiresAt', 'id', 'lang', 'letter', 'photos', 'reasons', 'recipient', 'sender']);
  const page = (await app.get(`/g/${gift.id}`)).text;
  assert.match(page, /<title>A birthday surprise 🎂<\/title>/);
  assert.match(page, /og:title" content="A birthday surprise for you 🎂"/);
  assert.match(page, /\/img\/og-gift\.jpg/);
  assert.ok(!/christmas/i.test(page));
  assert.match((await app.invoice(gift)).body.invoice.item.description, /^Personalised digital birthday surprise: /);
});

test('a tree is required, unknown trees and occasions are refused, and nothing is stored or charged', T, async () => {
  const before = rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
  for (const [overrides, field] of [
    [{ ...XMAS, tree: undefined }, 'tree'],
    [{ ...XMAS, tree: 'plastic' }, 'tree'],
    [{ occasion: 'diwali' }, 'occasion'],
    [{ occasion: { $ne: null } }, 'occasion'],
    [{ cake: 'plum' }, 'cake'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload(overrides));
    assert.equal(r.status, 400, JSON.stringify(overrides));
    assert.equal(r.body.field, field);
  }
  assert.equal(rzp.requests({ method: 'POST', path: /\/orders$/ }).length, before);
});

test('the gift page and its link preview are about Christmas, with no names in them', T, async () => {
  for (const [lang, title] of [['en', 'Your Christmas tree is missing its star 🎄'], ['hi', 'आपके क्रिसमस ट्री को सितारे का इंतज़ार है 🎄']]) {
    const { gift } = await app.paidGift({ ...XMAS, lang });
    const page = (await app.get(`/g/${gift.id}`)).text;
    assert.ok(page.includes(`<meta property="og:title" content="${title}">`), lang);
    assert.match(page, /\/img\/og-christmas\.jpg/);
    assert.match(page, /<meta name="occasion" content="christmas">/);
    assert.match(page, /noindex, nofollow, noarchive/);
    assert.ok(!BIRTHDAY_WORDS.test(page), 'no birthday wording on a Christmas gift page');
    for (const name of [GIFT_TEXT.recipient, GIFT_TEXT.recipient.split(' ')[0], GIFT_TEXT.sender]) assert.ok(!page.includes(name), name);
  }
  const image = await app.get('/img/og-christmas.jpg');
  assert.equal(image.status, 200);
  assert.ok(image.buffer.length < 300_000, 'chat apps skip heavy preview pictures');
});

test('the clip in the Christmas film is there, light enough for a phone, and can be streamed', T, async () => {
  const film = (await app.get('/js/film/scenes/index.js')).text;
  const clip = /CHRISTMAS_CLIP = '([^']+)'/.exec(film)[1];
  const whole = await app.get(clip);
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get('content-type'), 'video/mp4');
  assert.ok(whole.buffer.length < 2_000_000, 'it loads on mobile data while the letter is read');
  assert.ok(whole.buffer.indexOf('moov') < whole.buffer.indexOf('mdat'), 'saved with faststart');
  // iPhones refuse to play a video from a server that does not answer range requests.
  assert.equal((await app.get(clip, { headers: { Range: 'bytes=0-1' } })).status, 206);
  assert.equal((await app.get(clip.replace('.mp4', '.jpg'))).status, 200, 'its poster');
});

test('the invoice, the owner list and the email name it as a Christmas gift', T, async () => {
  const { gift } = await app.paidGift(XMAS);
  assert.match((await app.invoice(gift)).body.invoice.item.description, /^Personalised digital Christmas surprise: private link and PIN, valid 1 year$/);
  const token = (await app.post('/api/admin/login', { id: ADMIN.ADMIN_ID, password: ADMIN.ADMIN_PASSWORD })).body.token;
  const rows = (await app.get('/api/admin/payments', { headers: { Authorization: `Bearer ${token}` } })).body.payments;
  assert.equal(rows.find((p) => p.giftId === gift.id).occasion, 'christmas');
  assert.ok(rows.some((p) => !('occasion' in p)), 'birthday rows are unchanged');
});

test('when a Christmas gift ends, its tree and words are deleted and the page still says Christmas', T, async () => {
  const { gift } = await app.paidGift(XMAS);
  await app.writeGift(gift.id, (g) => { g.activatedAt -= 366 * DAY_MS; g.expiresAt -= 366 * DAY_MS; g.mail = { purchaseSentAt: 1, to: GIFT_TEXT.email }; });
  assert.deepEqual((await app.meta(gift.id)).body, { id: gift.id, status: 'expired', lang: 'en', occasion: 'christmas', openDays: 365 });
  const r = await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey });
  assert.equal(r.status, 200);
  const stored = app.readGift(gift.id);
  assert.equal(stored.content, null);
  assert.equal(stored.occasion, 'christmas');
  assert.deepEqual(stored.mail, { purchaseSentAt: 1 }, 'the address the receipt went to is deleted too');
  assert.match((await app.invoice(gift)).body.invoice.item.description, /Christmas/);
});

test('/christmas is a quiet page; making a surprise happens only at /christmas/make', T, async () => {
  const page = await app.get('/christmas');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(`₹${PRICE_PAISE / 100}`), 'the price comes from the settings');
  assert.ok(!/\{\{\w+\}\}/.test(page.text), 'every {{token}} is filled in');
  assert.match(page.text, /href="\/christmas\/make"/);
  assert.ok(!page.text.includes('id="f-to"'), 'the Christmas page does not ask for names');
  assert.ok(!page.text.includes('id="make"'), 'the Christmas page has no details form');
  for (const p of ['/terms-and-conditions', '/privacy-policy', '/contact']) assert.ok(page.text.includes(`href="${p}"`), p);

  const builder = await app.get('/christmas/make');
  assert.equal(builder.status, 200);
  assert.match(builder.headers.get('x-robots-tag'), /noindex/);
  assert.match(builder.text, /<title>Create a Christmas surprise \| /);
  assert.ok(!BIRTHDAY_WORDS.test(builder.text), 'no birthday wording in the Christmas builder page');

  for (const p of ['/crismistmas_day', '/crismistmas-day', '/christmas_day', '/xmas', '/Christmas', '/christmas/']) {
    const r = await fetch(`${app.base}${p}?utm_source=x`, { redirect: 'manual' });
    assert.equal(r.status, 301, p);
    assert.equal(r.headers.get('location'), '/christmas?utm_source=x', p);
  }
  for (const p of ['/maker', '/maker/']) {
    const r = await fetch(`${app.base}${p}?utm_source=x`, { redirect: 'manual' });
    assert.equal(r.status, 301, p);
    assert.equal(r.headers.get('location'), '/christmas/make?utm_source=x', p);
  }
  for (const p of ['/christmas-market', '/christmas/make/extra', '/xmassy']) assert.equal((await app.get(p)).status, 404, p);
});

test('hermetic: no request left the machine', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
