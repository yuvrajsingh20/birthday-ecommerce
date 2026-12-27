/**
 * Mixtape recap gifts (server/occasion.js), the second recap: same orders and privacy as the others, with who
 * it is for, three captions, a list for next year and up to 15 photos that each have a place and a caption.
 * After payment the buyer, and nobody else, can still change the photos and the captions. The birthday,
 * Christmas and yearly recap gifts answer as they did before.
 * node --test tests/compliance/mixtape.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, giftPayload, waitFor, KEYS, GIFT_TEXT, PRICE_PAISE, PNG_1X1 } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const ADMIN = Object.freeze({ ADMIN_ID: 'owner', ADMIN_PASSWORD: 'correct horse battery staple', ADMIN_SESSION_SECRET: 'admin-session-secret-for-the-tests' });
const MIXTAPE = Object.freeze({
  occasion: 'mixtape',
  age: '',
  cake: 'tape',
  reasons: [],
  group: 'family',
  moments: ['Sunday lunch', 'The long call in June', 'Diwali at home'],
  wishes: ['A family trip', 'Call more often', 'A proper family photo'],
  letter: 'There were heavy days this year, and you never let me carry them alone.',
});
const SONG = Object.freeze({ songTitle: 'Blue', songArtist: 'yung kai', songUrl: 'https://youtu.be/dQw4w9WgXcQ' });
const WRONG_KEY = 'wrong-owner-key-0123456789';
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

/* ------------------------------------------------------------------ helpers */
let uploads = 0;
/** Upload a photo that can be told apart from the others, for a place in the film. */
async function photoFor(slot, caption = '') {
  const n = ++uploads;
  const uploadId = await app.uploadPhoto(Buffer.concat([PNG_1X1, Buffer.from(`photo ${n}`)]));
  return { uploadId, ext: 'png', w: 100 + n, h: 200 + n, slot, caption };
}
const photosFor = (...slots) => Promise.all(slots.map((slot) => photoFor(slot)));
const FULL = ['m1', 'm2', 'm3', ...Array(12).fill('roll')];
const fileOf = (photo) => `${photo.uploadId}.png`;
const readRecap = (gift, key = gift.ownerKey) => app.get(`/api/gifts/${gift.id}/recap`, { headers: key ? { 'X-Owner-Key': key } : {} });
const saveRecap = (gift, body, key = gift.ownerKey) => app.post(`/api/gifts/${gift.id}/recap`, { ...body, ownerKey: key });
/** The parts of a mixtape that can change, as they are now: what the edit page sends back. */
async function current(gift) {
  const r = await readRecap(gift);
  assert.equal(r.status, 200, r.text);
  return { moments: r.body.moments, photos: r.body.photos.map(({ file, slot, caption }) => ({ file, slot, caption })) };
}
const mediaFiles = (gift) => (app.exists('media', gift.id) ? fs.readdirSync(app.path('media', gift.id)).sort() : []);
const storedPhotos = (gift) => app.readGift(gift.id).content.photos;
/** Everything about a gift except what a mixtape edit may change. */
function untouched(gift) {
  const { content: { moments, photos, ...content }, ...rest } = app.readGift(gift.id);
  return { ...rest, content };
}
const ordersMade = () => rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
const redirectOf = async (from) => {
  const r = await fetch(`${app.base}${from}`, { redirect: 'manual' });
  return [r.status, r.headers.get('location')];
};

/* ------------------------------------------------------------------ a new mixtape */
test('a mixtape is charged like any other and stores its own fields, and nothing it doesn\'t show', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, ...SONG, relation: 'Mother', age: 31, cake: 'vanilla', reasons: ['A reason'], tree: 'rose' });
  assert.equal(gift.amount, PRICE_PAISE);
  const stored = app.readGift(gift.id);
  assert.equal(stored.occasion, 'mixtape');
  assert.deepEqual(stored.content, {
    recipient: GIFT_TEXT.recipient,
    sender: GIFT_TEXT.sender,
    age: null,
    cake: 'tape',
    reasons: [],
    letter: MIXTAPE.letter,
    group: 'family',
    moments: MIXTAPE.moments,
    wishes: MIXTAPE.wishes,
    photos: [],
  });
  assert.ok(!JSON.stringify(stored).includes('Mother'), 'the relation is a hint for the maker only');
  // Razorpay and the ledger learn which product it is, and nothing about the people in it.
  assert.deepEqual(rzp.order(gift.orderId).notes, { giftId: gift.id, occasion: 'mixtape' });
  const [created] = app.ledger({ type: 'order_created', giftId: gift.id });
  assert.match(created.note, /; mixtape$/);
  for (const secret of [GIFT_TEXT.recipient, GIFT_TEXT.sender, MIXTAPE.letter, MIXTAPE.moments[0], GIFT_TEXT.pin]) assert.ok(!JSON.stringify([rzp.order(gift.orderId), created]).includes(secret), secret);
});

test('the recipient gets the occasion before the PIN, and the mixtape only after it', T, async () => {
  const { gift } = await app.paidGift(MIXTAPE);
  const meta = (await app.meta(gift.id)).body;
  assert.equal(meta.occasion, 'mixtape');
  for (const key of ['group', 'moments', 'wishes', 'letter', 'photos']) assert.ok(!(key in meta), key);
  const { expiresAt, ...opened } = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.equal(expiresAt, app.readGift(gift.id).expiresAt);
  assert.deepEqual(opened, {
    id: gift.id,
    recipient: GIFT_TEXT.recipient,
    sender: GIFT_TEXT.sender,
    age: null,
    cake: 'tape',
    reasons: [],
    letter: MIXTAPE.letter,
    lang: 'en',
    occasion: 'mixtape',
    group: 'family',
    moments: MIXTAPE.moments,
    wishes: MIXTAPE.wishes,
    photos: [],
  });
});

test('the gift page and its link preview are about a mixtape, with no names in them', T, async () => {
  for (const [lang, title] of [['en', 'Your year is on this tape'], ['hi', 'आपका साल इस टेप पर है']]) {
    const { gift } = await app.paidGift({ ...MIXTAPE, lang });
    const page = (await app.get(`/g/${gift.id}`)).text;
    assert.match(page, /<title>A mixtape recap<\/title>/);
    assert.match(page, /<meta name="occasion" content="mixtape">/);
    assert.ok(page.includes(`<meta property="og:title" content="${title}">`), lang);
    assert.match(page, /noindex, nofollow, noarchive/);
    assert.ok(!/birthday|yearly|record|song|जन्मदिन|रिकॉर्ड|गाना/i.test(page), 'no words of the other gifts');
    for (const name of [GIFT_TEXT.recipient, GIFT_TEXT.recipient.split(' ')[0], GIFT_TEXT.sender]) assert.ok(!page.includes(name), name);
  }
});

test('it is for a partner unless the maker says otherwise, and only for the groups the film knows', T, async () => {
  for (const [group, stored] of [[undefined, 'partner'], [null, 'partner'], ['', 'partner'], ['partner', 'partner'], ['family', 'family'], ['friends', 'friends']]) {
    const gift = await app.createGift({ ...MIXTAPE, group });
    assert.equal(app.readGift(gift.id).content.group, stored, String(group));
  }
  for (const group of ['Family', 'colleagues', 'constructor', 0, ['family'], { family: true }]) {
    const r = await app.post('/api/gifts', giftPayload({ ...MIXTAPE, group }));
    assert.deepEqual([r.status, r.body.field, r.body.reason], [400, 'group', 'unknown'], JSON.stringify(group));
  }
});

test('captions, letter and list can all stay empty', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, moments: ['', '  ', ''], wishes: ['', '', ''], letter: ' \n ' });
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual([opened.moments, opened.wishes, opened.letter, opened.photos], [['', '', ''], [], '', []]);
  // A list with a gap closes up, and a letter can be as short as one character.
  const some = await app.createGift({ ...MIXTAPE, moments: ['', 'Only this one', ''], wishes: ['See the sea', ' ', 'Sleep more'], letter: '♥' });
  const { moments, wishes, letter } = app.readGift(some.id).content;
  assert.deepEqual([moments, wishes, letter], [['', 'Only this one', ''], ['See the sea', 'Sleep more'], '♥']);
  assert.deepEqual(app.readGift((await app.createGift({ ...MIXTAPE, wishes: [] })).id).content.wishes, []);
});

test('texts that are too long or of the wrong kind are refused, and no order is made', T, async () => {
  const orders = ordersMade();
  const [, two, three] = MIXTAPE.moments;
  for (const [overrides, field, reason] of [
    [{ moments: undefined }, 'moments', 'type'],
    [{ moments: 'Sunday lunch' }, 'moments', 'type'],
    [{ moments: ['One', 'Two'] }, 'moments', 'required'],
    [{ moments: ['One', 'Two', 'Three', 'Four'] }, 'moments', 'required'],
    [{ moments: [7, two, three] }, 'moments.0', 'type'],
    [{ moments: ['a'.repeat(121), two, three] }, 'moments.0', 'too_long'],
    [{ wishes: undefined }, 'wishes', 'type'],
    [{ wishes: ['a'.repeat(51)] }, 'wishes.0', 'too_long'],
    [{ letter: 'a'.repeat(501) }, 'letter', 'too_long'],
    [{ recipient: ' ' }, 'recipient', 'required'],
    [{ occasion: 'tape' }, 'occasion', 'unknown'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload({ ...MIXTAPE, ...overrides }));
    assert.deepEqual([r.status, r.body.field, r.body.reason], [400, field, reason], JSON.stringify(overrides).slice(0, 80));
  }
  assert.equal(ordersMade(), orders);
  const longest = await app.createGift({ ...MIXTAPE, moments: Array(3).fill('a'.repeat(120)), wishes: Array(3).fill('a'.repeat(50)), letter: 'a'.repeat(500) });
  assert.equal(app.readGift(longest.id).content.moments[2].length, 120);
});

test('15 photos fit, each with its place and caption: they are stored, and told after the PIN', T, async () => {
  const photos = await Promise.all(FULL.map((slot, i) => photoFor(slot, i % 2 ? '' : `Track ${i}`)));
  const { gift } = await app.paidGift({ ...MIXTAPE, photos });
  assert.deepEqual(storedPhotos(gift), photos.map((p) => ({ file: fileOf(p), caption: p.caption, w: p.w, h: p.h, slot: p.slot })));
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual(opened.photos, photos.map((p) => ({ url: `/m/${gift.id}/${fileOf(p)}`, caption: p.caption, w: p.w, h: p.h, slot: p.slot })));
  assert.equal((await app.get(opened.photos[14].url)).status, 200);
});

test('a photo without a place, a place that is taken and a long caption are refused, and no order is made', T, async () => {
  const orders = ordersMade();
  const all = await photosFor(...Array(16).fill('roll'));
  const placed = (...slots) => slots.map((slot, i) => ({ ...all[i], slot }));
  for (const [photos, field, reason] of [
    [placed(undefined), 'photos.0.slot', 'required'],
    [placed('m1', undefined), 'photos.1.slot', 'required'],
    [placed('m4'), 'photos.0.slot', 'unknown'],
    [placed(null), 'photos.0.slot', 'unknown'],
    [placed('m2', 'roll', 'm2'), 'photos', 'slot'],
    [placed(...Array(13).fill('roll')), 'photos', 'slot'],
    [placed(...FULL, 'roll'), 'photos', 'slot'],
    [[{ ...all[0], caption: 'a'.repeat(61) }], 'photos.0.caption', 'too_long'],
    [[null], 'photos.0', 'id'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload({ ...MIXTAPE, photos }));
    assert.deepEqual([r.status, r.body.error, r.body.field, r.body.reason], [400, 'invalid', field, reason], r.text);
  }
  assert.equal(ordersMade(), orders);
});

test('one address can upload the photos of 12 full mixtapes in an hour, and no more', T, async () => {
  const upload = () => app.request('POST', '/api/uploads', { rawBody: PNG_1X1, headers: { 'Content-Type': 'image/png' }, ip: '10.254.0.1' });
  for (let i = 1; i <= 12 * 15; i++) assert.equal((await upload()).status, 201, `photo ${i}`);
  assert.equal((await upload()).status, 429);
});

/* ------------------------------------------------------------------ changing a paid mixtape */
test('only the buyer can read or change a paid mixtape, only while its link is open', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, photos: await photosFor('m1') });
  const edit = await current(gift);
  const both = async (g, status, error, key) => {
    for (const r of [await readRecap(g, key), await saveRecap(g, edit, key)]) {
      assert.deepEqual([r.status, r.body.error], [status, error], r.text);
      assert.ok(!r.text.includes(MIXTAPE.moments[0]) && !r.text.includes('.png'), 'a refusal says nothing about the gift');
    }
  };
  await both(gift, 403, 'forbidden', WRONG_KEY);
  await both(gift, 403, 'forbidden', '');
  await both((await app.paidGift()).gift, 404, 'not_found');
  await both(await app.createGift(MIXTAPE), 409, 'not_ready');
  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  await both(gift, 410, 'expired');
  const deleted = (await app.paidGift(MIXTAPE)).gift;
  await app.post(`/api/gifts/${deleted.id}/delete`, { ownerKey: deleted.ownerKey });
  await both(deleted, 410, 'removed');
});

test('photos and captions can change after payment; the files follow and nothing else changes', T, async () => {
  const [one, two, three, four] = await Promise.all([photoFor('m1', 'First'), photoFor('m2'), photoFor('roll', 'Rain'), photoFor('roll', 'Movie night')]);
  const { gift } = await app.paidGift({ ...MIXTAPE, photos: [one, two, three, four] });
  await waitFor(() => !app.exists('uploads', fileOf(one)), { what: 'the paid gift to drop its uploads' });
  const rest = untouched(gift);
  const shape = (p, slot, caption) => ({ file: fileOf(p), url: `/m/${gift.id}/${fileOf(p)}`, w: p.w, h: p.h, slot, caption });
  assert.deepEqual((await readRecap(gift)).body, {
    group: 'family',
    moments: MIXTAPE.moments,
    photos: [shape(one, 'm1', 'First'), shape(two, 'm2', ''), shape(three, 'roll', 'Rain'), shape(four, 'roll', 'Movie night')],
  });

  // m1 moves to m3, m2 is replaced, one track goes, one gets another caption, and a new one is added.
  const [second, extra] = await Promise.all([photoFor('m2'), photoFor('roll', 'New Year’s eve')]);
  const body = {
    had: [one, two, three, four].map(fileOf),
    moments: ['', '  A caption of my own ', 'Home'],
    photos: [{ file: fileOf(one), slot: 'm3', caption: 'First' }, second, { file: fileOf(four), slot: 'roll', caption: ' Late-night drive ' }, extra],
  };
  const r = await saveRecap(gift, body);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, {
    group: 'family',
    moments: ['', 'A caption of my own', 'Home'],
    photos: [shape(one, 'm3', 'First'), shape(second, 'm2', ''), shape(four, 'roll', 'Late-night drive'), shape(extra, 'roll', 'New Year’s eve')],
  });
  assert.deepEqual((await readRecap(gift)).body, r.body, 'reading it again gives the same');
  assert.deepEqual(mediaFiles(gift), [one, second, four, extra].map(fileOf).sort(), 'the photos no longer shown are deleted');
  for (const p of [second, extra]) assert.ok(!app.exists('uploads', fileOf(p)), 'a photo in the gift is no longer kept as an upload');
  assert.deepEqual(untouched(gift), rest, 'PIN, names, group, letter, list, payment, closing date… are as they were');
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual(opened.photos.map((p) => [p.url, p.slot, p.caption]), r.body.photos.map((p) => [p.url, p.slot, p.caption]));
  assert.deepEqual(opened.moments, r.body.moments);

  // A caption can go, and a photo sent back without the field keeps the one it has.
  const now = await current(gift);
  now.photos[0].caption = '';
  delete now.photos[2].caption;
  assert.equal((await saveRecap(gift, now)).status, 200);
  assert.deepEqual(storedPhotos(gift).map((p) => p.caption), ['', '', 'Late-night drive', 'New Year’s eve']);
  assert.equal((await saveRecap(gift, { ...now, photos: [] })).status, 200);
  assert.deepEqual([storedPhotos(gift), mediaFiles(gift)], [[], []], 'all photos can go');
});

test('whatever else an edit sends is ignored: the names, the group, the letter, the list and a song', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, photos: await photosFor('m1') });
  const rest = untouched(gift);
  const r = await saveRecap(gift, { ...(await current(gift)), ...SONG, songUrl: 'not a link', recipient: 'Someone else', group: 'friends', letter: 'Another letter', wishes: ['x'], pin: '0000', occasion: 'recap' });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(untouched(gift), rest);
  assert.deepEqual(Object.keys(r.body), ['group', 'moments', 'photos']);
});

test('a save from a tab that never showed the newest photos is refused; a lost answer can be asked for again', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, photos: await photosFor('m1') });
  const old = await current(gift); // both tabs loaded this
  const had = old.photos.map((p) => p.file);
  const added = await photoFor('roll', 'December');
  const body = { ...old, had, photos: [...old.photos, added] };
  const first = await saveRecap(gift, body);
  assert.equal(first.status, 200, first.text);
  const again = await saveRecap(gift, body);
  assert.deepEqual([again.status, again.body], [200, first.body]);
  const files = mediaFiles(gift);
  const late = await saveRecap(gift, { ...old, had, moments: ['a', 'b', 'c'] });
  assert.deepEqual([late.status, late.body], [409, { error: 'changed' }]);
  assert.deepEqual([mediaFiles(gift), app.readGift(gift.id).content.moments], [files, MIXTAPE.moments]);
});

test('an edit that breaks a rule or names an upload that is gone is refused and changes nothing', T, async () => {
  const { gift } = await app.paidGift({ ...MIXTAPE, photos: await photosFor(...FULL) });
  const added = await photoFor('roll');
  const before = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  const files = mediaFiles(gift);
  const edit = await current(gift);
  const [a, b] = edit.photos;
  for (const [change, field, reason] of [
    [{ photos: undefined }, 'photos', 'type'],
    [{ photos: [...edit.photos, added] }, 'photos', 'slot'],
    [{ photos: [a, { ...b, slot: 'm1' }] }, 'photos', 'slot'],
    [{ photos: [a, a] }, 'photos.1', 'duplicate'],
    [{ photos: [{ file: a.file, caption: 'x' }] }, 'photos.0.slot', 'required'],
    [{ photos: [{ file: 'someOtherPhoto234567.png', slot: 'm1' }] }, 'photos.0.file', 'unknown'],
    [{ photos: [{ ...a, caption: 'a'.repeat(61) }] }, 'photos.0.caption', 'too_long'],
    [{ photos: [{ ...a, caption: ['x'] }] }, 'photos.0.caption', 'type'],
    [{ moments: ['One', 'Two'] }, 'moments', 'required'],
    [{ moments: ['One', 'a'.repeat(121), ''] }, 'moments.1', 'too_long'],
  ]) {
    const r = await saveRecap(gift, { ...edit, ...change });
    assert.deepEqual([r.status, r.body.error, r.body.field, r.body.reason], [400, 'invalid', field, reason], r.text);
  }
  const gone = await saveRecap(gift, { ...edit, photos: [a, { uploadId: 'goneGoneGoneGone2345', ext: 'webp', w: 1, h: 1, slot: 'roll', caption: '' }] });
  assert.deepEqual([gone.status, gone.body], [409, { error: 'photo_missing', missing: 1 }]);
  assert.equal(fs.readFileSync(app.giftFile(gift.id), 'utf8'), before);
  assert.deepEqual(mediaFiles(gift), files);
  assert.ok(app.exists('uploads', fileOf(added)), 'a refused upload can be sent again');
});

/* ------------------------------------------------------------------ the rest of the shop */
test('the invoice and the owner\'s pages name it as a mixtape', T, async () => {
  const { gift } = await app.paidGift(MIXTAPE);
  assert.match((await app.invoice(gift)).body.invoice.item.description, /^Personalised digital mixtape recap: private link and PIN, valid 1 year$/);
  const token = (await app.post('/api/admin/login', { id: ADMIN.ADMIN_ID, password: ADMIN.ADMIN_PASSWORD })).body.token;
  const admin = (p) => app.get(p, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal((await admin('/api/admin/payments')).body.payments.find((p) => p.giftId === gift.id).occasion, 'mixtape');
});

test('/mixtape-recap/make is an app of its own, and every other address leads to it or to the page that lists both recaps', T, async () => {
  const maker = await app.get('/mixtape-recap/make');
  assert.equal(maker.status, 200);
  assert.match(maker.headers.get('x-robots-tag'), /noindex/);
  assert.equal(maker.headers.get('cache-control'), (await app.get('/yearly-recap/make')).headers.get('cache-control'));
  assert.match(maker.text, /<title>Create a mixtape recap \| /);
  assert.match(maker.text, /<link rel="canonical" href="[^"]+\/mixtape-recap\/make">/);
  assert.match(maker.text, /<script type="module" src="\/js\/recap\/mixtape\/main\.js\?v=\w+">/);
  for (const [from, status, to] of [
    ['/mixtape-recap/make/', 301, '/mixtape-recap/make'],
    ['/mixtape.html', 301, '/mixtape-recap/make'],
    ['/mixtape.html?coupon=WISH20', 301, '/mixtape-recap/make?coupon=WISH20'],
    ['/mixtape-recap', 302, '/yearly-recaps'],
    ['/mixtape-recap/?utm_source=x', 302, '/yearly-recaps?utm_source=x'],
  ]) assert.deepEqual(await redirectOf(from), [status, to], from);
  const both = await app.get('/yearly-recaps');
  assert.equal(both.status, 200);
  for (const to of ['/yearly-recap/make', '/mixtape-recap/make']) assert.ok(both.text.includes(`href="${to}"`), to);
});

test('the thank-you page has the mixtape\'s colours after a mixtape', T, async () => {
  const yearly = (await app.get('/thank-you?occasion=recap')).text;
  const mixtape = (await app.get('/thank-you?occasion=mixtape')).text;
  assert.match(mixtape, /<body class="page-builder page-recap page-mixtape">/);
  const theme = / {2}<link rel="stylesheet" href="\/css\/recap\/mixtape\/theme\.css\?v=\w+">\n/;
  assert.match(mixtape, theme);
  // Everything else is the yearly recap's page, and that page has nothing of the mixtape.
  assert.equal(mixtape.replace(theme, '').replace(' page-mixtape', ''), yearly);
  for (const p of ['/thank-you', '/thank-you?occasion=recap', '/birthday', '/yearly-recap/make']) assert.ok(!/mixtape/.test((await app.get(p)).text), p);
});

test('a mixtape plays no YouTube song, so its pages don\'t allow YouTube\'s player', T, async () => {
  const { gift } = await app.paidGift(MIXTAPE);
  const plain = (await app.get('/birthday')).headers.get('content-security-policy');
  assert.ok(!plain.includes('youtube'));
  for (const p of ['/mixtape-recap/make', '/thank-you?occasion=mixtape', `/g/${gift.id}`]) assert.equal((await app.get(p)).headers.get('content-security-policy'), plain, p);
});

test('birthday, Christmas and yearly recap gifts are stored and answered as before, whatever a mixtape would send', T, async () => {
  const same = ['id', 'recipient', 'sender', 'age', 'cake', 'reasons', 'letter', 'lang'];
  const recap = { occasion: 'recap', moments: MIXTAPE.moments, wishes: MIXTAPE.wishes, ...SONG };
  for (const [payload, content, answer, note] of [
    [{}, ['recipient', 'sender', 'age', 'cake', 'reasons', 'letter', 'photos'], [...same, 'photos', 'expiresAt'], /^policies [^;]+$/],
    [{ occasion: 'christmas', tree: 'rose' }, ['recipient', 'sender', 'age', 'cake', 'tree', 'reasons', 'letter', 'photos'], [...same, 'occasion', 'tree', 'photos', 'expiresAt'], /; christmas$/],
    [recap, ['recipient', 'sender', 'age', 'cake', 'reasons', 'letter', 'moments', 'wishes', 'songTitle', 'songArtist', 'songUrl', 'photos'], [...same, 'occasion', 'moments', 'wishes', 'songTitle', 'songArtist', 'songUrl', 'photos', 'expiresAt'], /; recap$/],
  ]) {
    const { gift } = await app.paidGift({ ...payload, group: 'family', relation: 'Mother', photos: [await photoFor('m1', 'Goa')] });
    assert.deepEqual(Object.keys(app.readGift(gift.id).content), content);
    assert.deepEqual(Object.keys((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift), answer);
    assert.match(app.ledger({ type: 'order_created', giftId: gift.id })[0].note, note);
  }
});

test('a yearly recap keeps its own rules: three captions of 80, eight places, and photos without captions', T, async () => {
  const yearly = { ...MIXTAPE, ...SONG, occasion: 'recap', group: undefined };
  for (const [overrides, field] of [[{ moments: ['One', '', 'Three'] }, 'moments.1'], [{ moments: ['a'.repeat(81), 'Two', 'Three'] }, 'moments.0'], [{ wishes: ['One', '', 'Three'] }, 'wishes.1'], [{ letter: '' }, 'letter']]) {
    const r = await app.post('/api/gifts', giftPayload({ ...yearly, ...overrides }));
    assert.deepEqual([r.status, r.body.field], [400, field]);
  }
  const { gift } = await app.paidGift({ ...yearly, photos: [await photoFor('m1', 'From the shop')] });
  const { body } = await readRecap(gift);
  assert.deepEqual(Object.keys(body), ['moments', 'songUrl', 'songTitle', 'songArtist', 'photos']);
  assert.deepEqual(Object.keys(body.photos[0]), ['file', 'url', 'w', 'h', 'slot']);
  assert.equal((await saveRecap(gift, { ...body, photos: [{ file: body.photos[0].file, slot: 'm2', caption: 'Changed' }] })).status, 200);
  assert.deepEqual(storedPhotos(gift).map((p) => [p.slot, p.caption]), [['m2', 'From the shop']], 'a caption sent for a photo that stays is ignored, as before');
  const six = await photosFor(...Array(6).fill('roll'));
  assert.deepEqual((await saveRecap(gift, { ...body, photos: six })).body, { error: 'invalid', field: 'photos', reason: 'slot' });
});

test('hermetic: no request left the machine', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
