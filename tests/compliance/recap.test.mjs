/**
 * Yearly recap gifts (server/occasion.js): same orders and privacy as a birthday, with three moments, an
 * optional song, three wishes and photos that each have their place in the film. After payment the buyer,
 * and nobody else, can still change the photos and the song. Birthday gifts stay unchanged.
 * node --test tests/compliance/recap.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, runNode, giftPayload, waitFor, KEYS, GIFT_TEXT, PRICE_PAISE, PNG_1X1, ROOT_SKIP } from './helpers/app.mjs';

const T = { timeout: 60_000 };
const RECAP = Object.freeze({
  occasion: 'recap',
  age: '',
  cake: 'vinyl',
  reasons: [],
  moments: ['Our first trip', 'That lazy Sunday', 'Laughing until 2'],
  wishes: ['Slow mornings', 'One new trip', 'Saying thank you'],
  songTitle: 'The night-drive song',
  songArtist: 'The Headlights',
  songUrl: 'https://youtu.be/dQw4w9WgXcQ',
  letter: 'This year was better with you in it. Thank you.',
});
const WATCH = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const WRONG_KEY = 'wrong-owner-key-0123456789';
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

/* ------------------------------------------------------------------ helpers */
let uploads = 0;
/** Upload a photo that can be told apart from the others, for a place in the film. */
async function photoFor(slot) {
  const n = ++uploads;
  const uploadId = await app.uploadPhoto(Buffer.concat([PNG_1X1, Buffer.from(`photo ${n}`)]));
  return { uploadId, ext: 'png', w: 100 + n, h: 200 + n, ...(slot ? { slot } : {}) };
}
const photosFor = (...slots) => Promise.all(slots.map(photoFor));
const fileOf = (photo) => `${photo.uploadId}.png`;
const readRecap = (gift, key = gift.ownerKey) => app.get(`/api/gifts/${gift.id}/recap`, { headers: key ? { 'X-Owner-Key': key } : {} });
const saveRecap = (gift, body, key = gift.ownerKey) => app.post(`/api/gifts/${gift.id}/recap`, { ...body, ownerKey: key });
/** The parts of a recap that can change, as they are now: what the edit page sends back. */
async function current(gift) {
  const r = await readRecap(gift);
  assert.equal(r.status, 200, r.text);
  return { ...r.body, photos: r.body.photos.map(({ file, slot }) => ({ file, slot })) };
}
const mediaFiles = (gift) => (app.exists('media', gift.id) ? fs.readdirSync(app.path('media', gift.id)).sort() : []);
const storedPhotos = (gift) => app.readGift(gift.id).content.photos;
/** Everything about a gift except what a recap edit may change. */
function untouched(gift) {
  const { content: { moments, songTitle, songArtist, songUrl, photos, ...content }, ...rest } = app.readGift(gift.id);
  return { ...rest, content };
}
const cspOf = (r) => r.headers.get('content-security-policy');
const frameSrc = (csp) => csp.split(';').map((d) => d.trim()).filter((d) => d.startsWith('frame-src '));

/* ------------------------------------------------------------------ a new recap */
test('a yearly recap is charged like any other and stores its occasion, moments, song and wishes', T, async () => {
  const { gift } = await app.paidGift(RECAP);
  assert.equal(gift.amount, PRICE_PAISE);
  const stored = app.readGift(gift.id);
  assert.equal(stored.occasion, 'recap');
  assert.deepEqual(stored.content.moments, RECAP.moments);
  assert.deepEqual(stored.content.wishes, RECAP.wishes);
  assert.equal(stored.content.songTitle, RECAP.songTitle);
  assert.equal(stored.content.songArtist, RECAP.songArtist);
  assert.equal(stored.content.songUrl, WATCH);
  assert.equal(stored.content.cake, 'vinyl');
  assert.equal(stored.content.age, null);
  assert.deepEqual(rzp.order(gift.orderId).notes, { giftId: gift.id, occasion: 'recap' });
});

test('the recipient gets the occasion before the PIN, and the recap only after it', T, async () => {
  const { gift } = await app.paidGift(RECAP);
  const meta = (await app.meta(gift.id)).body;
  assert.equal(meta.occasion, 'recap');
  for (const key of ['moments', 'letter', 'songTitle', 'songArtist', 'songUrl', 'photos']) assert.ok(!(key in meta), key);
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.equal(opened.occasion, 'recap');
  assert.deepEqual(opened.moments, RECAP.moments);
  assert.equal(opened.songTitle, RECAP.songTitle);
  assert.equal(opened.songArtist, RECAP.songArtist);
  assert.equal(opened.songUrl, WATCH);
  assert.deepEqual(opened.wishes, RECAP.wishes);
  const page = (await app.get(`/g/${gift.id}`)).text;
  assert.match(page, /<meta name="occasion" content="recap">/);
  assert.match(page, /<title>A yearly recap<\/title>/);
});

test('a recap needs three moments, three wishes and a letter; a bad YouTube link or a long song name is refused', T, async () => {
  for (const [overrides, field] of [
    [{ moments: ['Only one'] }, 'moments'],
    [{ moments: ['One', ' ', 'Three'] }, 'moments.1'],
    [{ wishes: ['One'] }, 'wishes'],
    [{ letter: ' ' }, 'letter'],
    [{ songUrl: 'https://example.com/song' }, 'songUrl'],
    [{ songTitle: 'a'.repeat(81) }, 'songTitle'],
    [{ songArtist: 'a'.repeat(81) }, 'songArtist'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload({ ...RECAP, ...overrides }));
    assert.equal(r.status, 400, field);
    assert.equal(r.body.field, field);
  }
});

test('the song is optional', T, async () => {
  const { songTitle, songArtist, songUrl, ...silent } = RECAP;
  const { gift } = await app.paidGift(silent);
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual([opened.songTitle, opened.songArtist, opened.songUrl], ['', '', '']);
  const linkOnly = await app.createGift({ ...silent, songUrl });
  assert.deepEqual([app.readGift(linkOnly.id).content.songUrl, app.readGift(linkOnly.id).content.songTitle], [WATCH, '']);
});

test('a letter of one character is enough for a recap; a birthday or Christmas letter still needs 10', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, letter: '♥' });
  assert.equal((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift.letter, '♥');
  for (const occasion of [{}, { occasion: 'christmas', tree: 'rose' }]) {
    const r = await app.post('/api/gifts', giftPayload({ ...occasion, letter: 'Nine char' }));
    assert.equal(r.status, 400, r.text);
    assert.deepEqual([r.body.field, r.body.reason], ['letter', 'too_short']);
  }
});

test('every photo keeps its place in the film: it is stored, and told after the PIN', T, async () => {
  const slots = ['roll', 'm3', 'm1', 'roll', 'm2', 'roll', 'roll', 'roll'];
  const photos = await photosFor(...slots);
  const { gift } = await app.paidGift({ ...RECAP, photos });
  assert.deepEqual(storedPhotos(gift), photos.map((p) => ({ file: fileOf(p), caption: '', w: p.w, h: p.h, slot: p.slot })));
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual(opened.photos, photos.map((p) => ({ url: `/m/${gift.id}/${fileOf(p)}`, caption: '', w: p.w, h: p.h, slot: p.slot })));
});

test('a place that doesn\'t exist or is taken is refused, and no order is made', T, async () => {
  const orders = rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
  const seven = await photosFor(...Array(7).fill(null));
  const placed = (...slots) => slots.map((slot, i) => ({ ...seven[i], slot }));
  for (const [photos, field, reason] of [
    [placed('m1', 'm4'), 'photos.1.slot', 'unknown'],
    [placed(''), 'photos.0.slot', 'unknown'],
    [placed(null), 'photos.0.slot', 'unknown'],
    [placed(['m1']), 'photos.0.slot', 'unknown'],
    [placed('constructor'), 'photos.0.slot', 'unknown'],
    [placed('m1', 'm2', 'm1'), 'photos', 'slot'],
    [placed('roll', 'roll', 'roll', 'roll', 'roll', 'roll'), 'photos', 'slot'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload({ ...RECAP, photos }));
    assert.equal(r.status, 400, r.text);
    assert.deepEqual([r.body.error, r.body.field, r.body.reason], ['invalid', field, reason]);
  }
  assert.equal(rzp.requests({ method: 'POST', path: /\/orders$/ }).length, orders);
});

test('birthday and Christmas gifts have no places: a slot is ignored and never stored, and the song neither', T, async () => {
  for (const occasion of [{}, { occasion: 'christmas', tree: 'rose' }]) {
    const photos = (await photosFor('m1', 'm1', 'nowhere')).map((p, i) => ({ ...p, caption: `Photo ${i}` }));
    const { gift } = await app.paidGift({ ...occasion, photos, songTitle: 'Blue', songArtist: 'yung kai', songUrl: WATCH, moments: RECAP.moments });
    const { content } = app.readGift(gift.id);
    assert.deepEqual(content.photos, photos.map((p) => ({ file: fileOf(p), caption: p.caption, w: p.w, h: p.h })));
    for (const key of ['songTitle', 'songArtist', 'songUrl', 'moments', 'wishes']) assert.ok(!(key in content), key);
    const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
    assert.deepEqual(opened.photos, photos.map((p) => ({ url: `/m/${gift.id}/${fileOf(p)}`, caption: p.caption, w: p.w, h: p.h })));
    assert.ok(!('songArtist' in opened));
  }
});

/* ------------------------------------------------------------------ changing a paid recap */
test('only the buyer can read or change a paid recap, only while its link is open', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, photos: await photosFor('m1') });
  const edit = await current(gift);
  const both = async (g, status, error, key) => {
    for (const r of [await readRecap(g, key), await saveRecap(g, edit, key)]) {
      assert.equal(r.status, status, r.text);
      assert.equal(r.body.error, error);
      assert.ok(!r.text.includes(RECAP.moments[0]) && !r.text.includes('.png'), 'a refusal says nothing about the gift');
    }
  };
  await both({ id: 'noSuchGift' }, 404, 'not_found', WRONG_KEY);
  const birthday = (await app.paidGift()).gift;
  await both(birthday, 404, 'not_found');
  await both(birthday, 404, 'not_found', WRONG_KEY);
  await both(gift, 403, 'forbidden', WRONG_KEY);
  await both(gift, 403, 'forbidden', '');
  assert.equal((await app.get(`/api/gifts/${gift.id}/recap?ownerKey=${encodeURIComponent(gift.ownerKey)}`)).status, 403, 'the key is never read from the address');

  const unpaid = await app.createGift(RECAP);
  await both(unpaid, 409, 'not_ready');
  await both(unpaid, 403, 'forbidden', WRONG_KEY);

  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  await both(gift, 410, 'expired');
  const deleted = (await app.paidGift(RECAP)).gift;
  await app.post(`/api/gifts/${deleted.id}/delete`, { ownerKey: deleted.ownerKey });
  await both(deleted, 410, 'removed');
  await both(deleted, 403, 'forbidden', WRONG_KEY);
});

test('photos can be added, replaced, moved and removed after payment; the files follow and nothing else changes', T, async () => {
  const [one, two, three, four] = await photosFor('m1', 'm2', 'roll', 'roll');
  const { gift } = await app.paidGift({ ...RECAP, photos: [{ ...one, caption: 'A caption from the shop' }, two, three, four] });
  await waitFor(() => !app.exists('uploads', fileOf(one)), { what: 'the paid gift to drop its uploads' });
  const rest = untouched(gift);
  let edit = await current(gift);
  assert.deepEqual(edit.photos, [one, two, three, four].map((p) => ({ file: fileOf(p), slot: p.slot })));
  assert.deepEqual([edit.moments, edit.songUrl, edit.songTitle, edit.songArtist], [RECAP.moments, WATCH, RECAP.songTitle, RECAP.songArtist]);

  // m1 moves to m3, a new photo takes m1, m2 is replaced, one roll photo goes and another one is added.
  const [first, second, extra] = await photosFor('m1', 'm2', 'roll');
  const r = await saveRecap(gift, {
    ...edit,
    moments: ['Paris', 'Rome', 'Home'],
    photos: [first, second, { file: fileOf(one), slot: 'm3' }, { file: fileOf(four), slot: 'roll' }, extra],
  });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.body, {
    moments: ['Paris', 'Rome', 'Home'],
    songUrl: WATCH,
    songTitle: RECAP.songTitle,
    songArtist: RECAP.songArtist,
    photos: [[first, 'm1'], [second, 'm2'], [one, 'm3'], [four, 'roll'], [extra, 'roll']].map(([p, slot]) => ({ file: fileOf(p), url: `/m/${gift.id}/${fileOf(p)}`, w: p.w, h: p.h, slot })),
  });
  assert.deepEqual((await readRecap(gift)).body, r.body, 'reading it again gives the same');
  assert.deepEqual(storedPhotos(gift)[2], { file: fileOf(one), caption: 'A caption from the shop', w: one.w, h: one.h, slot: 'm3' }, 'a kept photo only changes its place');
  assert.deepEqual(mediaFiles(gift), [first, second, one, four, extra].map(fileOf).sort(), 'the photos no longer shown are deleted');
  for (const p of [first, second, extra]) assert.ok(!app.exists('uploads', fileOf(p)), 'a photo in the gift is no longer kept as an upload');
  assert.equal((await app.get(`/m/${gift.id}/${fileOf(two)}`)).status, 404);
  assert.match((await app.get(`/m/${gift.id}/${fileOf(extra)}`)).text, new RegExp(`photo ${extra.w - 100}$`), 'the picture that was uploaded');
  assert.deepEqual(untouched(gift), rest, 'PIN, letter, wishes, payment, closing date… are as they were');

  // The recipient's film has the new photos and captions, with the same PIN.
  const opened = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
  assert.deepEqual(opened.photos.map((p) => [p.url, p.slot]), r.body.photos.map((p) => [p.url, p.slot]));
  assert.deepEqual(opened.moments, ['Paris', 'Rome', 'Home']);
  assert.equal(opened.letter, RECAP.letter);

  edit = { ...(await current(gift)), photos: [] };
  assert.equal((await saveRecap(gift, edit)).status, 200);
  assert.deepEqual([storedPhotos(gift), mediaFiles(gift)], [[], []], 'all photos can go');
});

test('the song can be added after payment, and taken out again', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, songTitle: '', songArtist: '', songUrl: '' });
  const edit = await current(gift);
  assert.deepEqual([edit.songUrl, edit.songTitle, edit.songArtist], ['', '', '']);
  const r = await saveRecap(gift, { ...edit, songUrl: 'https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=x', songTitle: 'Blue', songArtist: 'yung kai' });
  assert.equal(r.status, 200, r.text);
  const song = (g) => [g.songUrl, g.songTitle, g.songArtist];
  assert.deepEqual(song(r.body), [WATCH, 'Blue', 'yung kai']);
  assert.deepEqual(song((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift), [WATCH, 'Blue', 'yung kai']);
  assert.equal((await saveRecap(gift, edit)).status, 200);
  assert.deepEqual(song((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift), ['', '', '']);
});

test('an upload that is gone: 409, everything stays as it was, and saving again with a new upload works', T, async () => {
  const [kept, dropped] = await photosFor('m1', 'roll');
  const { gift } = await app.paidGift({ ...RECAP, photos: [kept, dropped] });
  const before = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  const good = await photoFor('m2');
  const body = { ...(await current(gift)), moments: ['a', 'b', 'c'], photos: [{ file: fileOf(kept), slot: 'm3' }, good] };
  const r = await saveRecap(gift, { ...body, photos: [...body.photos, { uploadId: 'goneGoneGoneGone2345', ext: 'webp', w: 1, h: 1, slot: 'roll' }] });
  assert.equal(r.status, 409, r.text);
  assert.deepEqual(r.body, { error: 'photo_missing', missing: 1 });
  assert.equal(fs.readFileSync(app.giftFile(gift.id), 'utf8'), before);
  assert.deepEqual(mediaFiles(gift), [kept, dropped].map(fileOf).sort());
  assert.ok(app.exists('uploads', fileOf(good)), 'the good upload can be sent again');
  assert.equal((await saveRecap(gift, body)).status, 200);
  assert.deepEqual(mediaFiles(gift), [kept, good].map(fileOf).sort());
});

test('a save whose answer got lost can be sent again', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, photos: await photosFor('m1') });
  const edit = await current(gift);
  const added = await photoFor('roll');
  const body = { ...edit, photos: [...edit.photos, added] };
  const first = await saveRecap(gift, body);
  assert.equal(first.status, 200, first.text);
  const again = await saveRecap(gift, body);
  assert.equal(again.status, 200, again.text);
  assert.deepEqual(again.body, first.body);
  assert.deepEqual(mediaFiles(gift), storedPhotos(gift).map((p) => p.file).sort());
  assert.equal((await app.get(`/m/${gift.id}/${fileOf(added)}`)).status, 200);
});

test('a save from a tab that never showed the newest photos is refused, so it can\'t delete them', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, photos: await photosFor('m1') });
  const old = await current(gift); // both tabs loaded this
  const had = old.photos.map((p) => p.file);
  const added = await photoFor('roll');
  assert.equal((await saveRecap(gift, { ...old, had, photos: [...old.photos, added] })).status, 200);
  const files = mediaFiles(gift);
  const late = await saveRecap(gift, { ...old, had, moments: ['a', 'b', 'c'] });
  assert.equal(late.status, 409, late.text);
  assert.deepEqual(late.body, { error: 'changed' });
  assert.deepEqual([mediaFiles(gift), storedPhotos(gift).length], [files, 2]);
  // Loaded again, the tab knows that photo and can take it out.
  const now = await current(gift);
  assert.equal((await saveRecap(gift, { ...now, had: now.photos.map((p) => p.file), photos: [now.photos[0]] })).status, 200);
  assert.deepEqual(mediaFiles(gift), had);
});

test('when the storage fails for one new photo, the others leave no copies behind', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, photos: await photosFor('m1') });
  const edit = await current(gift);
  const good = await photosFor('m2', 'm3');
  const broken = { uploadId: 'cannotBeCopied234567', ext: 'png', w: 1, h: 1, slot: 'roll' };
  fs.mkdirSync(app.path('uploads', fileOf(broken))); // a folder in the file's place can't be copied
  const r = await saveRecap(gift, { ...edit, photos: [...edit.photos, ...good, broken] });
  assert.equal(r.status, 500, r.text);
  assert.deepEqual(mediaFiles(gift), edit.photos.map((p) => p.file));
  fs.rmdirSync(app.path('uploads', fileOf(broken)));
  assert.equal((await saveRecap(gift, { ...edit, photos: [...edit.photos, ...good] })).status, 200, 'the good uploads are still there');
  assert.equal(mediaFiles(gift).length, 3);
});

test('a recap from before photos had places: they are read as the film shows them, and can be saved back', T, async () => {
  const photos = await photosFor(null, null, null, null, null);
  const { gift } = await app.paidGift({ ...RECAP, photos });
  await app.writeGift(gift.id, (g) => { delete g.content.songArtist; });
  assert.ok(storedPhotos(gift).every((p) => !('slot' in p)));
  assert.ok((await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift.photos.every((p) => !('slot' in p)), 'the film decides, as before');
  const edit = await current(gift);
  assert.deepEqual(edit.photos.map((p) => p.slot), ['m1', 'm2', 'm3', 'roll', 'roll']);
  assert.equal(edit.songArtist, '');
  const r = await saveRecap(gift, edit);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(storedPhotos(gift).map((p) => [p.file, p.slot]), photos.map((p, i) => [fileOf(p), ['m1', 'm2', 'm3', 'roll', 'roll'][i]]));
  assert.deepEqual(mediaFiles(gift), photos.map(fileOf).sort());
});

test('an edit that breaks a rule is refused and changes nothing', T, async () => {
  const photos = await photosFor('m1', 'm2', 'm3', 'roll', 'roll', 'roll', 'roll', 'roll');
  const { gift } = await app.paidGift({ ...RECAP, photos });
  const other = await photoFor('m1');
  await app.paidGift({ ...RECAP, photos: [other] });
  const added = await photoFor('roll');
  const before = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  const edit = await current(gift);
  const [a, b] = edit.photos;
  for (const [change, field, reason] of [
    [{ photos: undefined }, 'photos', 'type'],
    [{ photos: [a, a] }, 'photos.1', 'duplicate'],
    [{ photos: [{ ...added, slot: 'm1' }, added] }, 'photos.1', 'duplicate'],
    [{ photos: [a, { uploadId: photos[0].uploadId, ext: 'png', slot: 'm2' }] }, 'photos.1', 'duplicate'],
    [{ photos: [{ file: fileOf(other), slot: 'm1' }] }, 'photos.0.file', 'unknown'],
    [{ photos: [{ file: `../${gift.id}/${a.file}`, slot: 'm1' }] }, 'photos.0.file', 'unknown'],
    [{ photos: [a, null] }, 'photos.1', 'id'],
    [{ photos: [{ uploadId: '../../gifts/x', slot: 'm1' }] }, 'photos.0', 'id'],
    [{ photos: [{ file: a.file }] }, 'photos.0.slot', 'required'],
    [{ photos: [a, { ...b, slot: 'm9' }] }, 'photos.1.slot', 'unknown'],
    [{ photos: [a, { ...b, slot: 'm1' }] }, 'photos', 'slot'],
    [{ photos: [...edit.photos, added] }, 'photos', 'slot'],
    [{ moments: ['One', 'Two'] }, 'moments', 'required'],
    [{ moments: ['One', '', 'Three'] }, 'moments.1', 'required'],
    [{ songUrl: 'https://vimeo.com/1' }, 'songUrl', 'format'],
    [{ songTitle: 'a'.repeat(81) }, 'songTitle', 'too_long'],
  ]) {
    const r = await saveRecap(gift, { ...edit, ...change });
    assert.equal(r.status, 400, r.text);
    assert.deepEqual([r.body.error, r.body.field, r.body.reason], ['invalid', field, reason]);
  }
  assert.equal(fs.readFileSync(app.giftFile(gift.id), 'utf8'), before);
  assert.deepEqual(mediaFiles(gift), photos.map(fileOf).sort());
  assert.ok(app.exists('uploads', fileOf(added)));
});

test('a recap that changes while it is being saved: 409, and only the photos of that save are deleted', T, async () => {
  /** Hold the gift's lock (as another process would), send the edit, change the gift, then let go. */
  const saveDuring = async (gift, body, added, change) => {
    const lock = app.path('gifts', `${gift.id}.lock`);
    fs.writeFileSync(lock, 'test');
    try {
      const answer = saveRecap(gift, body);
      await waitFor(() => mediaFiles(gift).includes(fileOf(added)), { what: 'the new photo to be attached' });
      await app.writeGift(gift.id, change);
      fs.rmSync(lock);
      return await answer;
    } finally { fs.rmSync(lock, { force: true }); }
  };
  const photos = await photosFor('m1', 'm2');
  const { gift } = await app.paidGift({ ...RECAP, photos });
  const edit = await current(gift);
  let added = await photoFor('roll');
  let r = await saveDuring(gift, { ...edit, photos: [...edit.photos, added] }, added, (g) => { g.content.photos.pop(); });
  assert.deepEqual([r.status, r.body], [409, { error: 'changed' }], 'a photo this save wants to keep is gone');
  assert.deepEqual(storedPhotos(gift).map((p) => p.file), [fileOf(photos[0])]);
  assert.deepEqual(mediaFiles(gift), photos.map(fileOf).sort(), 'the new photo is gone again');

  // Another save has just put the same new photo to use: it is not this one's to delete.
  r = await saveDuring(gift, { ...edit, photos: [edit.photos[0], added] }, added, (g) => { g.content.photos = [{ file: fileOf(added), caption: '', w: 1, h: 1, slot: 'roll' }]; });
  assert.deepEqual([r.status, r.body], [409, { error: 'changed' }]);
  assert.ok(mediaFiles(gift).includes(fileOf(added)), 'a photo in use is never deleted');

  added = await photoFor('m1');
  r = await saveDuring(gift, { ...edit, photos: [added] }, added, (g) => { g.status = 'deleted'; g.content = null; });
  assert.deepEqual([r.status, r.body], [409, { error: 'changed' }], 'the gift was deleted meanwhile');
  assert.equal(app.readGift(gift.id).content, null, 'and is not brought back');
  assert.ok(!mediaFiles(gift).includes(fileOf(added)));
});

test('many saves at once leave a recap whose photos are all there, and no others', T, async () => {
  const { gift } = await app.paidGift({ ...RECAP, photos: await photosFor('m1', 'm2') });
  const edit = await current(gift);
  const same = await photoFor('roll');
  const bodies = [{ ...edit, photos: [...edit.photos, same] }, { ...edit, photos: [...edit.photos, same] }];
  for (const p of await photosFor('m3', 'roll', 'roll')) bodies.push({ ...edit, photos: [edit.photos[0], p] }, { ...edit, photos: [p] });
  const answers = await Promise.all(bodies.map((b) => saveRecap(gift, b)));
  assert.ok(answers.some((r) => r.status === 200));
  for (const r of answers) assert.ok(r.status === 200 || (r.status === 409 && ['changed', 'photo_missing'].includes(r.body.error)), r.text);
  assert.deepEqual(mediaFiles(gift), storedPhotos(gift).map((p) => p.file).sort());
});

test('a photo that can\'t be deleted is logged, without the private link, and the change is saved all the same', { ...T, skip: ROOT_SKIP }, async () => {
  const [kept, dropped] = await photosFor('m1', 'm2');
  const { gift } = await app.paidGift({ ...RECAP, photos: [kept, dropped] });
  const edit = await current(gift);
  const folder = app.path('media', gift.id);
  fs.chmodSync(folder, 0o500);
  try {
    const r = await saveRecap(gift, { ...edit, photos: [{ file: fileOf(kept), slot: 'm1' }] });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.body.photos.map((p) => p.file), [fileOf(kept)]);
  } finally { fs.chmodSync(folder, 0o700); }
  assert.deepEqual(storedPhotos(gift).map((p) => p.file), [fileOf(kept)]);
  const line = await waitFor(() => app.logs().split('\n').find((l) => l.includes('[recap] photo clean-up failed')), { what: 'the log line' });
  assert.ok(line.includes(`${gift.id.slice(0, 4)}…`), line);
  assert.ok(!app.logs().includes(gift.id), 'the gift id is the private link');
});

test('an address can read a recap 120 times and save it 60 times in ten minutes', T, async () => {
  const from = async (ip, times, send) => {
    for (let i = 1; i <= times; i++) assert.equal((await send(ip)).status, 404, `request ${i}`);
    const r = await send(ip);
    assert.deepEqual([r.status, r.body.error], [429, 'rate_limited']);
    assert.ok(Number(r.headers.get('retry-after')) > 0);
  };
  await from('10.253.0.1', 120, (ip) => app.get('/api/gifts/noSuchGift/recap', { ip }));
  await from('10.253.0.1', 60, (ip) => app.post('/api/gifts/noSuchGift/recap', {}, { ip }));
});

/* ------------------------------------------------------------------ pages */
test('/yearly-recap leads to the page with both recaps, and so does the shop; making one happens at /yearly-recap/make', T, async () => {
  for (const [from, to] of [['/yearly-recap', '/yearly-recaps'], ['/yearly-recap/', '/yearly-recaps'], ['/yearly-recap?coupon=WISH20', '/yearly-recaps?coupon=WISH20']]) {
    const r = await fetch(`${app.base}${from}`, { redirect: 'manual' });
    assert.deepEqual([r.status, r.headers.get('location')], [301, to], from);
  }
  const home = (await app.get('/')).text;
  const on = (await app.get('/sitemap.xml')).text.includes('/yearly-recaps<'); // the page can be switched off when the season is over
  for (const place of ['nav', 'footer']) assert.equal(new RegExp(`<${place}[ >][\\s\\S]*?</${place}>`).exec(home)[0].includes('href="/yearly-recaps"'), on, `the ${place}`);
  for (const p of ['/', '/yearly-recaps', '/blog', '/sitemap.xml', '/llms.txt']) assert.ok(!/\/yearly-recap[")<]/.test((await app.get(p)).text), `${p} skips the old address`);
  const maker = await app.get('/yearly-recap/make');
  assert.equal(maker.status, 200);
  assert.match(maker.headers.get('x-robots-tag'), /noindex/);
  assert.equal(maker.headers.get('cache-control'), (await app.get('/birthday')).headers.get('cache-control'));
  assert.match(maker.text, /<title>Create a yearly recap \| /);
  assert.match(maker.text, /<script type="module" src="\/js\/recap\/main\.js\?v=\w+">/, 'an app of its own');
  assert.match(maker.text, /<link rel="canonical" href="[^"]+\/yearly-recap\/make">/);
  assert.ok(!/birthday|hindi/i.test(maker.text), 'nothing of the birthday builder');
  for (const [from, to] of [['/yearly-recap/make/', '/yearly-recap/make'], ['/recap.html', '/yearly-recap/make'], ['/recap.html?coupon=WISH20', '/yearly-recap/make?coupon=WISH20']]) {
    const r = await fetch(`${app.base}${from}`, { redirect: 'manual' });
    assert.equal(r.status, 301, from);
    assert.equal(r.headers.get('location'), to);
  }
});

test('the thank-you page has the recap\'s look after a recap, and only then', T, async () => {
  const plain = await app.get('/thank-you');
  const recap = await app.get('/thank-you?occasion=recap');
  assert.equal(recap.status, 200);
  assert.match(recap.text, /<body class="page-builder page-recap">/);
  const added = [...recap.text.matchAll(/ {2}<link rel="stylesheet" href="\/css\/recap\/(\w+)\.css\?v=\w+">\n/g)];
  assert.deepEqual(added.map((m) => m[1]), ['fonts', 'base', 'maker', 'preview']);
  // Everything else on the page is the same, so Meta's conversion URL works as before.
  assert.equal(added.reduce((html, m) => html.replace(m[0], ''), recap.text).replace(' page-recap', ''), plain.text);
  for (const p of ['/thank-you?occasion=christmas', '/thank-you?occasion=x', '/birthday', '/christmas/make']) assert.ok(!/recap/.test((await app.get(p)).text), p);
});

test('YouTube\'s player is allowed on the recap maker and on a recap gift, and nowhere else', T, async () => {
  const recap = (await app.paidGift(RECAP)).gift;
  const birthday = (await app.paidGift()).gift;
  const christmas = (await app.paidGift({ occasion: 'christmas', tree: 'rose' })).gift;
  const player = ['/yearly-recap/make', `/g/${recap.id}`];
  const others = ['/', '/birthday', '/christmas/make', '/yearly-recaps', '/demo', '/thank-you', '/api/config', `/g/${birthday.id}`, `/g/${christmas.id}`, '/g/noSuchGift'];
  // The same pages through the adapter that answers on Vercel (server/web-adapter.js).
  const viaAdapter = await runNode(['--input-type=module', '-e', `
    const { handleWeb } = await import('./server/web-adapter.js');
    const out = {};
    for (const p of ${JSON.stringify([...player, ...others])}) out[p] = (await handleWeb(new Request('http://127.0.0.1' + p))).headers.get('content-security-policy');
    console.log(JSON.stringify(out));
    process.exit(0);`], { env: app.env });
  assert.equal(viaAdapter.code, 0, viaAdapter.out);
  const plain = cspOf(await app.get('/birthday'));
  assert.deepEqual(frameSrc(plain), ['frame-src https://*.razorpay.com']);
  for (const p of [...player, ...others]) {
    for (const [csp, server] of [[cspOf(await app.get(p)), 'node'], [viaAdapter.json[p], 'web adapter']]) {
      const want = player.includes(p) ? plain.replace('frame-src https://*.razorpay.com', 'frame-src https://*.razorpay.com https://www.youtube-nocookie.com') : plain;
      assert.equal(csp, want, `${p} (${server})`);
    }
  }
});

test('the song lookup only takes YouTube links', T, async () => {
  for (const url of ['', '?url=', '?url=not%20a%20link', `?url=${encodeURIComponent('https://example.com/watch?v=dQw4w9WgXcQ')}`, `?url=${encodeURIComponent('https://www.youtube.com/@someone')}`]) {
    const r = await app.get(`/api/song-meta${url}`);
    assert.equal(r.status, 400, url);
    assert.deepEqual(r.body, { error: 'invalid', field: 'url', reason: 'format' });
  }
});

test('hermetic: no request left the machine', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
