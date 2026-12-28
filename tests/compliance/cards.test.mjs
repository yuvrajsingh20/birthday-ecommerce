/**
 * The four cards (server/cards.js): an apology, a series, a period card and a wedding invitation. Same price,
 * orders and privacy as every other gift; each keeps its own content. Three open with a PIN and only their
 * photos can change after payment. An invitation opens without one, for every guest, and its buyer can change
 * all of it. The other gifts answer as they did before.
 * node --test tests/compliance/cards.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import { startApp, giftPayload, waitFor, KEYS, GIFT_TEXT, PRICE_PAISE, PNG_1X1 } from './helpers/app.mjs';
import { CARDS, MAKERS } from './helpers/cards.mjs';

const T = { timeout: 60_000 };
const ADMIN = Object.freeze({ ADMIN_ID: 'owner', ADMIN_PASSWORD: 'correct horse battery staple', ADMIN_SESSION_SECRET: 'admin-session-secret-for-the-tests' });
const WRONG_KEY = 'wrong-owner-key-0123456789';

const IDS = Object.keys(CARDS);
const LOCKED = IDS.filter((id) => id !== 'wedding');
const ITEMS = { apology: 'apology card', series: 'Wishflix card', period: 'care card', wedding: 'wedding invitation' };
/** A payload for a card: what its maker sends. `change` goes over what is in the card. */
const payload = (id, change = {}, rest = {}) => ({
  occasion: id, age: '', cake: 'card', reasons: [], hint: '', letter: CARDS[id].letter,
  ...(id === 'wedding' ? { pin: '', pinLength: 4 } : {}),
  card: { ...structuredClone(CARDS[id].card), ...change }, ...rest,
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

/* ------------------------------------------------------------------ helpers */
let uploads = 0;
async function photoFor(slot, caption = '') {
  const n = ++uploads;
  const uploadId = await app.uploadPhoto(Buffer.concat([PNG_1X1, Buffer.from(`card photo ${n}`)]));
  return { uploadId, ext: 'png', w: 100 + n, h: 200 + n, slot, caption };
}
const photosFor = (...slots) => Promise.all(slots.map((slot) => photoFor(slot)));
const fileOf = (photo) => `${photo.uploadId}.png`;
const open = (gift, opts) => app.post(`/api/gifts/${gift.id}/open`, {}, opts);
const readCard = (gift, key = gift.ownerKey) => app.get(`/api/gifts/${gift.id}/card`, { headers: key ? { 'X-Owner-Key': key } : {} });
const saveCard = (gift, body, key = gift.ownerKey) => app.post(`/api/gifts/${gift.id}/card`, { ...body, ownerKey: key });
const mediaFiles = (gift) => (app.exists('media', gift.id) ? fs.readdirSync(app.path('media', gift.id)).sort() : []);
const ordersMade = () => rzp.requests({ method: 'POST', path: /\/orders$/ }).length;
const redirectOf = async (from) => {
  const r = await fetch(`${app.base}${from}`, { redirect: 'manual' });
  return [r.status, r.headers.get('location')];
};
/** The files a page names in its head: [how, address]. */
const NAMED = /<link rel="(modulepreload|preload)" href="([^"]+)"[^>]*>/g;
const namedIn = (page) => [...page.matchAll(NAMED)].map(([, how, href]) => [how, href]);
/** A page without them: what a person, a chat or a search engine can read in it. */
const readable = (page) => page.replace(NAMED, '');
/** What a guest or a recipient is told once the card is open. */
const opened = async (id, gift) => (id === 'wedding' ? await open(gift) : await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;

/* ------------------------------------------------------------------ a new card */
test('every card costs the same as every gift and stores what its maker sent, and nothing else', T, async () => {
  for (const id of IDS) {
    const { gift } = await app.paidGift(payload(id, {}, { relation: 'Mother', age: 31, cake: 'vanilla', reasons: ['A reason'], tree: 'rose', group: 'family', moments: ['x', 'y', 'z'], songTitle: 'Blue' }));
    assert.equal(gift.amount, PRICE_PAISE, id);
    const stored = app.readGift(gift.id);
    assert.equal(stored.occasion, id);
    assert.deepEqual(stored.content, { recipient: GIFT_TEXT.recipient, sender: GIFT_TEXT.sender, age: null, cake: 'card', reasons: [], letter: CARDS[id].letter, card: CARDS[id].card, photos: [] }, id);
    // Razorpay and the ledger learn which product it is, and nothing about the people in it.
    assert.deepEqual(rzp.order(gift.orderId).notes, { giftId: gift.id, occasion: id });
    const [created] = app.ledger({ type: 'order_created', giftId: gift.id });
    assert.match(created.note, new RegExp(`; ${id}$`));
    const told = JSON.stringify([rzp.order(gift.orderId), created]);
    for (const secret of [GIFT_TEXT.recipient, GIFT_TEXT.sender, GIFT_TEXT.pin, ...Object.values(CARDS[id].card).filter((v) => typeof v === 'string' && v.length > 8)]) assert.ok(!told.includes(secret), `${id}: ${secret}`);
  }
});

test('the page of the link learns which card it is, and what it says only once it is open', T, async () => {
  for (const id of IDS) {
    const { gift } = await app.paidGift(payload(id));
    const meta = (await app.meta(gift.id)).body;
    assert.deepEqual([meta.occasion, meta.pinLength, meta.open], [id, id === 'wedding' ? 0 : 4, id === 'wedding' ? true : undefined]);
    for (const key of ['card', 'letter', 'photos']) assert.ok(!(key in meta), `${id}: ${key}`);
    const { expiresAt, ...film } = await opened(id, gift);
    assert.equal(expiresAt, app.readGift(gift.id).expiresAt);
    assert.deepEqual(film, { id: gift.id, recipient: GIFT_TEXT.recipient, sender: GIFT_TEXT.sender, age: null, cake: 'card', reasons: [], letter: CARDS[id].letter, lang: 'en', occasion: id, card: CARDS[id].card, photos: [] }, id);
  }
});

test('the gift page and its link preview name the card, with no names of people in them', T, async () => {
  const titles = { apology: 'A card for you', series: 'A series about you', period: 'A little care for you', wedding: 'You are invited' };
  for (const id of IDS) {
    for (const lang of ['en', 'hi']) {
      const { gift } = await app.paidGift(payload(id, {}, { lang }));
      const page = (await app.get(`/g/${gift.id}`)).text;
      assert.ok(page.includes(`<title>${titles[id]}</title>`), id);
      assert.ok(page.includes(`<meta name="occasion" content="${id}">`), id);
      assert.ok(page.includes(`/img/og-${id}.jpg`), id);
      assert.match(page, /noindex, nofollow, noarchive/);
      assert.ok(!/birthday|christmas|recap|जन्मदिन/i.test(readable(page)), `${id}: no words of the other gifts`);
      for (const name of [GIFT_TEXT.recipient, GIFT_TEXT.recipient.split(' ')[0], GIFT_TEXT.sender, CARDS[id].letter || CARDS[id].card.title || CARDS[id].card.venue]) assert.ok(!page.includes(name), `${id}: ${name}`);
      if (id === 'period') assert.ok(!/period/i.test(page.replaceAll('og-period.jpg', '').replaceAll('content="period"', '')), 'a care card doesn\'t say what it is about');
    }
  }
});

test('texts that are too long, missing or of the wrong kind are refused, and no order is made', T, async () => {
  const orders = ordersMade();
  const quiz = (change) => ({ quiz: [{ ...CARDS.series.card.quiz[0], ...change }] });
  const event = (change) => ({ events: [{ ...CARDS.wedding.card.events[0], ...change }] });
  for (const [id, change, field, reason, rest] of [
    ['apology', { reason: 'money' }, 'card.reason', 'unknown'],
    ['apology', { reason: undefined }, 'card.reason', 'unknown'],
    ['apology', { messages: 'sorry' }, 'card.messages', 'type'],
    ['apology', { messages: ['a', 'b', 'c', 'd'] }, 'card.messages', 'too_many'],
    ['apology', { messages: ['a'.repeat(91)] }, 'card.messages.0', 'too_long'],
    ['apology', {}, 'letter', 'required', { letter: ' \n ' }],
    ['apology', {}, 'letter', 'too_long', { letter: 'a'.repeat(401) }],
    ['apology', {}, 'card', 'type', { card: undefined }],
    ['apology', {}, 'card', 'type', { card: ['words'] }],
    ['apology', {}, 'pin', 'format', { pin: '12' }],
    ['series', { group: 'team' }, 'card.group', 'unknown'],
    ['series', { title: ' ' }, 'card.title', 'required'],
    ['series', { title: 'a'.repeat(21) }, 'card.title', 'too_long'],
    ['series', { reasons: ['', ' '] }, 'card.reasons', 'required'],
    ['series', { reasons: Array(6).fill('x') }, 'card.reasons', 'too_many'],
    ['series', { secret: 'family-1' }, 'card.secret', 'unknown'],
    ['series', { secret: 'partner-5' }, 'card.secret', 'unknown'],
    ['series', { quiz: Array(9).fill(CARDS.series.card.quiz[0]) }, 'card.quiz', 'too_many'],
    ['series', quiz({ q: '' }), 'card.quiz.0.q', 'required'],
    ['series', quiz({ options: ['Me', 'You'], right: 2 }), 'card.quiz.0.right', 'required'],
    ['series', quiz({ options: ['Me', '', ''], right: 0 }), 'card.quiz.0.options', 'required'],
    ['series', quiz({ options: Array(5).fill('x') }), 'card.quiz.0.options', 'too_many'],
    ['series', quiz({ right: '1' }), 'card.quiz.0.right', 'required'],
    ['period', { who: 'boss' }, 'card.who', 'unknown'],
    ['period', { prizes: [''] }, 'card.prizes', 'required'],
    ['period', { prizes: Array(4).fill('x') }, 'card.prizes', 'too_many'],
    ['period', { opening: 'a'.repeat(49) }, 'card.opening', 'too_long'],
    ['period', {}, 'letter', 'too_long', { letter: 'a'.repeat(201) }],
    ['wedding', { date: '' }, 'card.date', 'required'],
    ['wedding', { date: '2027-02-30' }, 'card.date', 'format'],
    ['wedding', { date: '14 Feb' }, 'card.date', 'format'],
    ['wedding', { time: '7:30 pm' }, 'card.time', 'format'],
    ['wedding', { venue: '' }, 'card.venue', 'required'],
    ['wedding', { map: 'https://example.com/maps' }, 'card.map', 'format'],
    ['wedding', { map: 'javascript:alert(1)' }, 'card.map', 'format'],
    ['wedding', { rsvpPhone: '12345' }, 'card.rsvpPhone', 'format'],
    ['wedding', { colour: 'black' }, 'card.colour', 'unknown'],
    ['wedding', { style: 'castle' }, 'card.style', 'unknown'],
    ['wedding', { events: Array(7).fill(CARDS.wedding.card.events[0]) }, 'card.events', 'too_many'],
    ['wedding', event({ name: '' }), 'card.events.0.name', 'required'],
    ['wedding', event({ date: '' }), 'card.events.0.date', 'required'],
    ['wedding', event({ dress: 'a'.repeat(41) }), 'card.events.0.dress', 'too_long'],
    ['wedding', {}, 'sender', 'required', { sender: '' }],
  ]) {
    const r = await app.post('/api/gifts', giftPayload(payload(id, change, rest)));
    assert.deepEqual([r.status, r.body.error, r.body.field, r.body.reason], [400, 'invalid', field, reason], `${id} ${JSON.stringify(change).slice(0, 80)} ${JSON.stringify(rest || '')}: ${r.text}`);
  }
  assert.equal(ordersMade(), orders);
});

test('what may be left out can be left out, and what is typed loosely is stored tidily', T, async () => {
  const { content: { card: apology } } = app.readGift((await app.createGift(payload('apology', { messages: ['', ' Sunday was my fault ', ''] }))).id);
  assert.deepEqual(apology.messages, ['Sunday was my fault']);
  const { content: { card: series } } = app.readGift((await app.createGift(payload('series', { relation: '', tagline: '', note: '', closing: '', signoff: '', quiz: [{ q: 'Who?', options: ['', 'Me', '', 'You'], right: 3, note: '' }] }))).id);
  assert.deepEqual(series.quiz, [{ q: 'Who?', options: ['Me', 'You'], right: 1, note: '' }], 'empty answers are gone, and the right one is still the right one');
  assert.deepEqual(app.readGift((await app.createGift(payload('series', { quiz: undefined }))).id).content.card.quiz, []);
  const care = app.readGift((await app.createGift(payload('period', { opening: '' }, { letter: '' }))).id).content;
  assert.deepEqual([care.letter, care.card.opening], ['', '']);
  const { content: { card: wedding } } = app.readGift((await app.createGift(payload('wedding', {
    line: '', time: '', address: '', dress: '', rsvpName: '', events: undefined,
    map: 'The Lake House\nhttp://maps.app.goo.gl/AbC123?g_st=iw', rsvpPhone: '098765 43210',
  }))).id);
  assert.deepEqual([wedding.map, wedding.rsvpPhone, wedding.events, wedding.time], ['https://maps.app.goo.gl/AbC123?g_st=iw', '+919876543210', [], '']);
  // A celebration at the wedding's venue keeps no venue of its own.
  const same = app.readGift((await app.createGift(payload('wedding', { events: [{ name: 'Haldi', date: '2027-02-12', same: true, venue: 'Somewhere else' }] }))).id).content.card.events;
  assert.deepEqual(same, [{ name: 'Haldi', date: '2027-02-12', time: '', same: true, venue: '', dress: '' }]);
});

test('text is stored as typed, in any script, without control characters', T, async () => {
  const letter = '<b>माफ़ करना</b> & "sorry" 🙏🏽\u0000\u0007';
  const { gift } = await app.paidGift(payload('apology', {}, { letter, recipient: 'आशा' }));
  const film = await opened('apology', gift);
  assert.deepEqual([film.letter, film.recipient], ['<b>माफ़ करना</b> & "sorry" 🙏🏽', 'आशा']);
});

/* ------------------------------------------------------------------ photos */
const FULL = {
  apology: Array(5).fill('photo'),
  series: ['cover', 'still', 'still', 'still', 'still', 'r1', 'r2', 'r3', 'r4', 'r5'],
  period: Array(4).fill('photo'),
  wedding: ['couple'],
};
test('each card takes as many photos as it can show, in their places, and tells them once it is open', T, async () => {
  for (const id of IDS) {
    const photos = await Promise.all(FULL[id].map((slot, i) => photoFor(slot, i % 2 ? '' : `Caption ${i}`)));
    const { gift } = await app.paidGift(payload(id, {}, { photos }));
    const film = await opened(id, gift);
    assert.deepEqual(film.photos, photos.map((p) => ({ url: `/m/${gift.id}/${fileOf(p)}`, caption: p.caption, w: p.w, h: p.h, slot: p.slot })), id);
    assert.equal((await app.get(film.photos.at(-1).url)).status, 200);
  }
});

test('a photo without a place, or in one that is taken or unknown, is refused, and no order is made', T, async () => {
  const orders = ordersMade();
  const all = await photosFor(...Array(11).fill('photo'));
  const placed = (...slots) => slots.map((slot, i) => ({ ...all[i], slot }));
  for (const [id, photos, field, reason] of [
    ['apology', placed(undefined), 'photos.0.slot', 'required'],
    ['apology', placed('m1'), 'photos.0.slot', 'unknown'],
    ['apology', placed(...FULL.apology, 'photo'), 'photos', 'slot'],
    ['series', placed('cover', 'cover'), 'photos', 'slot'],
    ['series', placed(...FULL.series, 'still'), 'photos', 'slot'],
    ['series', placed('r6'), 'photos.0.slot', 'unknown'],
    ['period', placed(...FULL.period, 'photo'), 'photos', 'slot'],
    ['wedding', placed('couple', 'couple'), 'photos', 'slot'],
    ['wedding', [{ ...all[0], slot: 'couple', caption: 'a'.repeat(61) }], 'photos.0.caption', 'too_long'],
  ]) {
    const r = await app.post('/api/gifts', giftPayload(payload(id, {}, { photos })));
    assert.deepEqual([r.status, r.body.field, r.body.reason], [400, field, reason], `${id}: ${r.text}`);
  }
  assert.equal(ordersMade(), orders);
});

test('an invitation\'s page names the files a guest sees first, each once and all of them there; every other page is as it was', T, async () => {
  const { gift } = await app.paidGift(payload('wedding'));
  const page = (await app.get(`/g/${gift.id}`)).text;
  const named = namedIn(page);
  assert.equal(new Set(named.map(([, href]) => href)).size, named.length, 'each once');
  for (const file of ['/css/cards/wedding/film.css', '/js/gift.js', '/js/cards/wedding/film/index.js', '/fonts/pinyon-script-latin.woff2']) assert.ok(named.some(([, href]) => href === file), file);
  const TYPES = { js: /javascript/, css: /css/, woff2: /woff2/ };
  for (const [how, href] of named) {
    const r = await fetch(`${app.base}${href}`);
    await r.arrayBuffer();
    const kind = href.split('.').pop();
    assert.deepEqual([r.status, how], [200, kind === 'js' ? 'modulepreload' : 'preload'], href);
    assert.match(r.headers.get('content-type'), TYPES[kind], href);
  }
  assert.ok(page.includes('>Your invitation is on its way…</p>'));

  const AS_BEFORE = [['preload', '/fonts/baloo2-latin.woff2'], ['preload', '/fonts/nunito-latin.woff2']];
  const closed = (await app.paidGift(payload('wedding'))).gift;
  await app.writeGift(closed.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  const others = [closed, await app.createGift(payload('wedding')), { id: 'noSuchGift' }];
  for (const other of [{}, { occasion: 'christmas', tree: 'rose' }, ...LOCKED.map((id) => payload(id))]) others.push((await app.paidGift(other)).gift);
  for (const { id } of others) {
    const text = (await app.get(`/g/${id}`)).text;
    assert.deepEqual(namedIn(text), AS_BEFORE);
    assert.ok(text.includes('>Getting your surprise ready… · आपका सरप्राइज़ तैयार हो रहा है…</p>'));
  }
});


/* ------------------------------------------------------------------ opening */
test('an invitation has no PIN and opens for everyone who has the link; every other gift still needs its PIN', T, async () => {
  const { gift } = await app.paidGift(payload('wedding', {}, { pin: '2468' })); // even when a page sends one
  const stored = app.readGift(gift.id);
  assert.deepEqual([stored.pin, stored.hint], [null, '']);
  assert.equal((await open(gift)).status, 200);
  assert.equal((await open(gift)).status, 200, 'as often as they like');
  await waitFor(() => app.readGift(gift.id).firstOpenedAt, { what: 'the first opening to be noted' });
  for (const pin of ['', '2468', '0000']) {
    const r = await app.unlock(gift.id, pin);
    assert.deepEqual([r.status, r.body], [409, { error: 'no_pin' }]);
  }
  for (const other of [{}, { occasion: 'christmas', tree: 'rose' }, ...LOCKED.map((id) => payload(id))]) {
    const locked = (await app.paidGift(other)).gift;
    const r = await open(locked);
    assert.deepEqual([r.status, r.body], [403, { error: 'pin_required' }], other.occasion || 'birthday');
    assert.equal((await app.unlock(locked.id, '9999')).status, 401);
  }
});

test('an invitation that is not paid for, has closed or was deleted doesn\'t open', T, async () => {
  const unpaid = await app.createGift(payload('wedding'));
  assert.deepEqual([(await open(unpaid)).status, (await open(unpaid)).body.error], [409, 'not_ready']);
  const { gift } = await app.paidGift(payload('wedding'));
  await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
  const closed = await open(gift);
  assert.deepEqual([closed.status, closed.body.error], [410, 'expired']);
  const deleted = (await app.paidGift(payload('wedding'))).gift;
  assert.equal((await app.post(`/api/gifts/${deleted.id}/delete`, { ownerKey: deleted.ownerKey })).status, 200);
  const gone = await open(deleted);
  assert.deepEqual([gone.status, gone.body.error], [410, 'removed']);
  assert.ok(!JSON.stringify([closed.body, gone.body]).includes(GIFT_TEXT.sender));
  assert.equal((await open({ id: 'noSuchGift' })).status, 404);
});

test('a GET never opens an invitation, and one address can open it 240 times in ten minutes', T, async () => {
  const { gift } = await app.paidGift(payload('wedding'));
  const r = await app.get(`/api/gifts/${gift.id}/open`);
  assert.ok(r.status >= 400 && !r.text.includes(CARDS.wedding.card.venue), 'a crawler or a link preview reads nothing');
  for (let i = 1; i <= 240; i++) assert.equal((await open({ id: 'noSuchGift' }, { ip: '10.252.0.1' })).status, 404, `request ${i}`);
  assert.equal((await open(gift, { ip: '10.252.0.1' })).status, 429);
});

/* ------------------------------------------------------------------ changing a paid card */
test('only the buyer can read or change a card, only while its link is open', T, async () => {
  for (const id of ['apology', 'wedding']) {
    const { gift } = await app.paidGift(payload(id));
    const { recipient, sender, letter, card, photos } = (await readCard(gift)).body;
    const edit = { recipient, sender, letter, card, photos };
    const both = async (g, status, error, key) => {
      for (const r of [await readCard(g, key), await saveCard(g, edit, key)]) {
        assert.deepEqual([r.status, r.body.error], [status, error], r.text);
        assert.ok(!r.text.includes(GIFT_TEXT.sender), 'a refusal says nothing about the card');
      }
    };
    await both(gift, 403, 'forbidden', WRONG_KEY);
    await both(gift, 403, 'forbidden', '');
    await both(await app.createGift(payload(id)), 409, 'not_ready');
    await app.writeGift(gift.id, (g) => { g.expiresAt = Date.now() - 60_000; });
    await both(gift, 410, 'expired');
    const deleted = (await app.paidGift(payload(id))).gift;
    await app.post(`/api/gifts/${deleted.id}/delete`, { ownerKey: deleted.ownerKey });
    await both(deleted, 410, 'removed');
  }
  // Another gift has no card, and a card is not a recap.
  const birthday = (await app.paidGift()).gift;
  assert.deepEqual([(await readCard(birthday)).status, (await saveCard(birthday, {})).status], [404, 404]);
  const { gift } = await app.paidGift(payload('period'));
  assert.equal((await app.get(`/api/gifts/${gift.id}/recap`, { headers: { 'X-Owner-Key': gift.ownerKey } })).status, 404);
});

test('a card with a PIN: its photos and their captions can change, and nothing else does', T, async () => {
  const [one, two, three] = await Promise.all([photoFor('photo', 'First'), photoFor('photo'), photoFor('photo', 'Rain')]);
  for (const id of LOCKED) {
    const slot = id === 'series' ? 'still' : 'photo';
    const [a, b, c] = id === LOCKED[0] ? [one, two, three] : await Promise.all([photoFor(slot, 'First'), photoFor(slot), photoFor(slot, 'Rain')]);
    const { gift } = await app.paidGift(payload(id, {}, { photos: [a, b] }));
    const { content: { photos: _, ...content }, ...rest } = app.readGift(gift.id);
    const before = (await readCard(gift)).body;
    assert.deepEqual(Object.keys(before), ['occasion', 'recipient', 'sender', 'letter', 'card', 'photos']);
    assert.deepEqual(before.photos.map((p) => [p.file, p.slot, p.caption]), [[fileOf(a), slot, 'First'], [fileOf(b), slot, '']]);
    const r = await saveCard(gift, {
      had: before.photos.map((p) => p.file),
      photos: [{ file: fileOf(b), slot, caption: 'Second' }, c],
      recipient: 'Someone else', sender: 'x', letter: 'Another letter', card: { reason: 'other' }, pin: '0000', occasion: 'wedding',
    });
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.body.photos.map((p) => [p.file, p.slot, p.caption]), [[fileOf(b), slot, 'Second'], [fileOf(c), slot, 'Rain']]);
    const { content: { photos: __, ...after }, ...restAfter } = app.readGift(gift.id);
    assert.deepEqual([after, restAfter], [content, rest], `${id}: names, words, PIN, payment and closing date are as they were`);
    assert.deepEqual(mediaFiles(gift), [fileOf(b), fileOf(c)].sort(), 'the photo no longer shown is deleted');
    assert.deepEqual((await opened(id, gift)).photos.map((p) => p.caption), ['Second', 'Rain']);
    assert.equal((await saveCard(gift, { photos: [] })).status, 200);
    assert.deepEqual(mediaFiles(gift), [], 'all photos can go');
  }
});

test('an invitation: every detail can change, and its guests see the new ones at the same link', T, async () => {
  const [old, fresh] = await photosFor('couple', 'couple');
  const { gift, url } = await app.paidGift(payload('wedding', {}, { photos: [old] }));
  const rest = ({ content, ...other }) => other;
  const before = rest(app.readGift(gift.id));
  const change = {
    recipient: 'Meera Iyer', sender: 'Aarav Shah', letter: 'ignored',
    card: { ...CARDS.wedding.card, date: '2027-02-21', time: '18:00', venue: 'City Palace', map: '', style: 'jhoola', colour: 'peacock', events: [], rsvpPhone: '+44 20 7946 0958' },
    photos: [fresh], had: [fileOf(old)],
  };
  const r = await saveCard(gift, change);
  assert.equal(r.status, 200, r.text);
  const film = (await open(gift)).body.gift;
  assert.deepEqual([film.recipient, film.sender, film.letter, film.card], ['Meera Iyer', 'Aarav Shah', '', { ...change.card, rsvpPhone: '+442079460958' }]);
  assert.deepEqual([film.photos.map((p) => p.url), mediaFiles(gift)], [[`/m/${gift.id}/${fileOf(fresh)}`], [fileOf(fresh)]]);
  assert.deepEqual(rest(app.readGift(gift.id)), before, 'the payment, the link and the day it closes stay');
  assert.ok(url.endsWith(`/g/${gift.id}`));
  // The receipt still says what was ordered, to whom it was sold.
  assert.equal((await app.invoice(gift)).status, 200);
});

test('an invitation open in two tabs: the older one can\'t put the old venue back', T, async () => {
  const { gift } = await app.paidGift(payload('wedding'));
  const { rev, recipient, sender, card } = (await readCard(gift)).body;
  const edit = (venue, more = {}) => ({ recipient, sender, card: { ...card, venue }, photos: [], ...more });
  const first = await saveCard(gift, edit('City Palace', { rev }));
  assert.deepEqual([first.status, first.body.card.venue], [200, 'City Palace'], first.text);
  assert.notEqual(first.body.rev, rev);
  assert.equal((await saveCard(gift, edit('City Palace', { rev }))).status, 200, 'the answer got lost, and the same save comes again');
  const late = await saveCard(gift, edit(card.venue, { rev }));
  assert.deepEqual([late.status, late.body], [409, { error: 'changed' }]);
  assert.equal(app.readGift(gift.id).content.card.venue, 'City Palace');
  assert.equal((await saveCard(gift, edit(card.venue, { rev: first.body.rev }))).status, 200, 'the newest page can change it back');
  assert.equal((await readCard(gift)).body.rev, rev, 'the same words, the same mark');
});

test('a change that breaks a rule is refused and changes nothing', T, async () => {
  const { gift } = await app.paidGift(payload('wedding', {}, { photos: await photosFor('couple') }));
  const { recipient, sender, card, photos } = (await readCard(gift)).body;
  const edit = { recipient, sender, card, photos };
  const before = fs.readFileSync(app.giftFile(gift.id), 'utf8');
  for (const [change, field, reason] of [
    [{ sender: '' }, 'sender', 'required'],
    [{ card: undefined }, 'card', 'type'],
    [{ card: { ...card, venue: '' } }, 'card.venue', 'required'],
    [{ card: { ...card, map: 'https://example.com' } }, 'card.map', 'format'],
    [{ card: { ...card, date: 'soon' } }, 'card.date', 'format'],
    [{ photos: undefined }, 'photos', 'type'],
    [{ photos: [...photos, await photoFor('couple')] }, 'photos', 'slot'],
    [{ photos: [{ file: 'someOtherPhoto234567.png', slot: 'couple' }] }, 'photos.0.file', 'unknown'],
  ]) {
    const r = await saveCard(gift, { ...edit, ...change });
    assert.deepEqual([r.status, r.body.error, r.body.field, r.body.reason], [400, 'invalid', field, reason], r.text);
  }
  const gone = await saveCard(gift, { ...edit, photos: [{ uploadId: 'goneGoneGoneGone2345', ext: 'webp', w: 1, h: 1, slot: 'couple', caption: '' }] });
  assert.deepEqual([gone.status, gone.body], [409, { error: 'photo_missing', missing: 1 }]);
  assert.equal(fs.readFileSync(app.giftFile(gift.id), 'utf8'), before);
  // Another tab added a photo this page never showed.
  const { gift: second } = await app.paidGift(payload('apology', {}, { photos: await photosFor('photo') }));
  const added = await photoFor('photo');
  const had = app.readGift(second.id).content.photos.map((p) => p.file);
  assert.equal((await saveCard(second, { had, photos: [{ file: had[0], slot: 'photo' }, added] })).status, 200);
  const late = await saveCard(second, { had, photos: [{ file: had[0], slot: 'photo' }] });
  assert.deepEqual([late.status, late.body], [409, { error: 'changed' }]);
});

/* ------------------------------------------------------------------ the rest of the shop */
test('the invoice and the owner\'s pages name every card, and say when there is no PIN', T, async () => {
  const token = (await app.post('/api/admin/login', { id: ADMIN.ADMIN_ID, password: ADMIN.ADMIN_PASSWORD })).body.token;
  const admin = (p) => app.get(p, { headers: { Authorization: `Bearer ${token}` } });
  const made = {};
  for (const id of IDS) made[id] = (await app.paidGift(payload(id))).gift;
  const { payments } = (await admin('/api/admin/payments')).body;
  for (const id of IDS) {
    assert.equal((await app.invoice(made[id])).body.invoice.item.description, `Personalised digital ${ITEMS[id]}: private link${id === 'wedding' ? '' : ' and PIN'}, valid 1 year`);
    const row = payments.find((p) => p.giftId === made[id].id);
    assert.equal(row.occasion, id);
    assert.deepEqual(row.pin, id === 'wedding' ? { state: 'none' } : { state: 'saved', length: 4, value: GIFT_TEXT.pin }, id);
  }
  const analytics = JSON.stringify((await admin('/api/admin/analytics')).body);
  for (const label of ['Apology card', 'Wishflix card', 'Period card', 'Wedding invitation']) assert.ok(analytics.includes(`"${label}"`), label);
});

test('a buyer can delete a card: its link closes and nothing they wrote is left', T, async () => {
  for (const id of ['period', 'wedding']) {
    const { gift } = await app.paidGift(payload(id, {}, { photos: await photosFor(FULL[id][0]) }));
    assert.equal((await app.post(`/api/gifts/${gift.id}/delete`, { ownerKey: gift.ownerKey })).status, 200);
    const left = JSON.stringify(app.readGift(gift.id));
    for (const text of [GIFT_TEXT.recipient, GIFT_TEXT.sender, CARDS[id].letter || CARDS[id].card.venue, '+919876543210']) assert.ok(!left.includes(text), `${id}: ${text}`);
    assert.deepEqual(mediaFiles(gift), []);
  }
});

/* ------------------------------------------------------------------ pages */
test('each maker is an app of its own, out of search engines, and every other address leads to it', T, async () => {
  const usual = (await app.get('/birthday')).headers;
  for (const id of IDS) {
    const make = MAKERS[id];
    const page = await app.get(make);
    assert.equal(page.status, 200, make);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    for (const name of ['cache-control', 'content-security-policy']) assert.equal(page.headers.get(name), usual.get(name), `${make} ${name}`);
    assert.match(page.text, /<title>Create an? [^<|]+ \| Wishora<\/title>/);
    assert.ok(page.text.includes(`${make}">`) && /<link rel="canonical"/.test(page.text), 'canonical');
    assert.match(page.text, new RegExp(`<script type="module" src="/js/cards/${id}/main\\.js\\?v=\\w+">`));
    assert.match(page.text, new RegExp(`<body class="page-recap page-card page-${id}">`));
    assert.match(page.text, new RegExp(`<meta property="og:image" content="[^"]+/img/og-${id}\\.jpg`));
    assert.equal((await app.get(`/img/og-${id}.jpg`)).headers.get('content-type'), 'image/jpeg');
    const short = make.replace(/\/make$/, '');
    for (const [from, status, to] of [
      [`${make}/`, 301, make],
      [`/${id}.html`, 301, make],
      [`/${id}.html?coupon=WISH20`, 301, `${make}?coupon=WISH20`],
      [short, 302, make],
      [`${short}/?utm_source=x`, 302, `${make}?utm_source=x`],
    ]) assert.deepEqual(await redirectOf(from), [status, to], from);
  }
  for (const p of ['/sitemap.xml', '/robots.txt']) assert.ok(!/apology|wishflix|period-card|wedding/i.test((await app.get(p)).text), p);
});

test('after paying, the thank-you page is the card\'s own maker page, and stays out of search engines', T, async () => {
  const plain = (await app.get('/thank-you')).text;
  for (const id of IDS) {
    const page = await app.get(`/thank-you?occasion=${id}`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    assert.match(page.text, /<title>Thank you for your order \| Wishora<\/title>/);
    assert.match(page.text, new RegExp(`<script type="module" src="/js/cards/${id}/main\\.js\\?v=\\w+">`));
  }
  for (const other of ['x', 'constructor', '__proto__', 'wedding2']) assert.equal((await app.get(`/thank-you?occasion=${other}`)).text, plain, other);
});

test('the other gifts are stored and answered as before, whatever a card would send', T, async () => {
  for (const [other, content] of [
    [{}, ['recipient', 'sender', 'age', 'cake', 'reasons', 'letter', 'photos']],
    [{ occasion: 'christmas', tree: 'rose' }, ['recipient', 'sender', 'age', 'cake', 'tree', 'reasons', 'letter', 'photos']],
  ]) {
    const { gift } = await app.paidGift({ ...other, card: CARDS.wedding.card, open: true });
    const stored = app.readGift(gift.id);
    assert.deepEqual(Object.keys(stored.content), content);
    assert.ok(stored.pin && stored.pin.len === 4);
    const film = (await app.unlock(gift.id, GIFT_TEXT.pin)).body.gift;
    assert.ok(!('card' in film) && !('open' in (await app.meta(gift.id)).body));
  }
  for (const occasion of ['constructor', '__proto__', 'Wedding', ['wedding'], { wedding: 1 }]) {
    const r = await app.post('/api/gifts', giftPayload({ ...payload('wedding'), occasion }));
    assert.equal(r.status, 400, JSON.stringify(occasion));
  }
});

test('hermetic: no request left the machine', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
