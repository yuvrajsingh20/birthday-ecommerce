/**
 * The four cards (server/cards.js): the browser and the server agree on every limit, place and choice and on
 * what a maps link and a phone number are, what each maker suggests can be ordered as it stands, a card has a
 * draft and an order of its own, and the shop's screens never call it a birthday gift or a recap.
 * node --test tests/unit/cards.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as server from '../../server/cards.js';
import * as check from '../../server/validate-cards.js';
import * as occasion from '../../server/occasion.js';
import { preloadTags } from '../../server/preload.js';
import * as browser from '../../public/js/core/cards.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const file = (...p) => path.join(ROOT, ...p);
const read = (...p) => fs.readFileSync(file(...p), 'utf8');
const strings = async (name) => (await import(pathToFileURL(file('public/js/i18n', name)).href)).default;
const IDS = ['apology', 'series', 'period', 'wedding'];

/** Run a snippet with the browser modules loaded as if the page were at `page`. */
function onPage(page, code) {
  const script = `
    const kept = new Map();
    globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
    globalThis.sessionStorage = globalThis.localStorage;
    globalThis.location = new URL(${JSON.stringify(`http://localhost${page}`)});
    globalThis.document = { documentElement: { dataset: {} }, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, cookie: '', referrer: '' };
    globalThis.window = globalThis;
    globalThis.addEventListener = () => {};
    globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
    const load = (f) => import(${JSON.stringify(pathToFileURL(file('public/js/')).href)} + f);
    const out = await (async () => { ${code} })();
    console.log(JSON.stringify(out));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop());
}

/* ------------------------------------------------------------------ one registry, two copies */
test('the browser and the server have the same cards, limits, places and choices', () => {
  assert.deepEqual([[...server.CARD_IDS], [...browser.CARD_IDS]], [IDS, IDS]);
  for (const name of ['SERIES_NAME', 'CARD_LIMITS', 'CARD_PLACES', 'APOLOGY_REASONS', 'SERIES_GROUPS', 'SERIES_SECRETS', 'PERIOD_WHO', 'WEDDING_COLOURS', 'WEDDING_STYLES']) {
    assert.deepEqual(browser[name], server[name], name);
  }
  for (const id of IDS) {
    const ours = server.cardOf({ occasion: id });
    const theirs = browser.CARDS[id];
    assert.deepEqual([theirs.create, theirs.product, theirs.open], [ours.builderPath, ours.product.id, Boolean(ours.open)], id);
    assert.equal(browser.photosMax(id), Object.values(server.CARD_PLACES[id]).reduce((a, b) => a + b, 0), id);
  }
  assert.deepEqual(IDS.filter((id) => server.isOpen({ occasion: id })), ['wedding'], 'only an invitation opens without a PIN');
});

test('no other occasion is a card', () => {
  for (const gift of [null, undefined, {}, { occasion: 'christmas' }, { occasion: 'recap' }, { occasion: 'mixtape' }, { occasion: 'constructor' }, { occasion: '__proto__' }, { occasion: ['wedding'] }]) {
    assert.deepEqual([server.cardOf(gift), server.isCard(gift), server.isOpen(gift)], [null, false, false], JSON.stringify(gift));
  }
});

test('every card has its page, its picture for chats, its colours and its film', () => {
  for (const id of IDS) {
    const card = server.cardOf({ occasion: id });
    const html = read('public', card.shell);
    assert.ok(html.includes(`<title>${card.makerTitle}`), `${id}: its page is called "${card.makerTitle}"`);
    assert.ok(html.includes(`/js/cards/${id}/main.js`), id);
    for (const f of [`public/img/og-${id}.jpg`, `public/js/cards/${id}/gift.js`, `public/css/cards/${id}/theme.css`, `public/css/cards/${id}/maker.css`, `public/css/cards/${id}/film.css`]) assert.ok(fs.existsSync(file(f)), f);
  }
});

test('an invitation\'s page names the stylesheets its script asks for, and every script those scripts import', () => {
  const early = server.cardOf({ occasion: 'wedding' }).early;
  const asks = (text) => [...text.matchAll(/['`](\/css\/[^'`]+\.css)['`]/g)].map(([, href]) => href.replace('${id}', 'wedding'));
  const kit = read('public/js/cards/kit/gift.js');
  const own = read('public/js/cards/wedding/gift.js');
  const wanted = [...asks(kit.slice(kit.indexOf('export function prepare('), kit.indexOf('export function showFilm('))), ...asks(/prepare\([^;]+;/.exec(own)[0])];
  assert.deepEqual(early.filter((href) => href.endsWith('.css')), wanted);

  const named = new Set([...preloadTags(early).matchAll(/href="([^"]+)"/g)].map(([, href]) => href));
  for (const href of named) {
    assert.ok(fs.existsSync(file('public', href)), href);
    if (!href.endsWith('.js')) continue;
    // Any import with a from, on one line or several, whatever its quotes: the server's own reading is stricter.
    for (const [, from] of read('public', href).matchAll(/^\s*(?:import|export)\b[^;'"]*?(?:\bfrom\s*)?['"](\.[^'"]+)['"]/gm)) {
      const target = path.posix.join(path.posix.dirname(href), from);
      assert.ok(named.has(target), `${href} imports ${target}`);
    }
  }
  assert.equal(preloadTags(['/js/no-such-file.js']), '', 'a missing file makes a page slower, not broken');
});

test('the picture chats show with a card\'s link is its own, in the size its page says, and small enough for WhatsApp', () => {
  const bytes = Object.fromEntries([...IDS, 'gift'].map((id) => [id, fs.readFileSync(file(`public/img/og-${id}.jpg`))]));
  assert.equal(new Set(Object.values(bytes).map((b) => b.toString('base64'))).size, IDS.length + 1, 'no two are the same, and none is the birthday cake');
  for (const id of IDS) {
    const size = bytes[id].indexOf(Buffer.from([0xff, 0xc0])); // where a JPEG says how large it is
    assert.deepEqual([bytes[id].readUInt16BE(size + 7), bytes[id].readUInt16BE(size + 5)], [1200, 630], id);
    assert.ok(bytes[id].length < 300_000, id);
  }
});

/* ------------------------------------------------------------------ maps links and phone numbers */
const MAPS = [
  ['', ''],
  ['  ', ''],
  ['https://maps.app.goo.gl/AbC123', 'https://maps.app.goo.gl/AbC123'],
  ['maps.app.goo.gl/AbC123', 'https://maps.app.goo.gl/AbC123'],
  ['http://maps.app.goo.gl/AbC123', 'https://maps.app.goo.gl/AbC123'],
  ['The Lake House\nhttps://maps.app.goo.gl/AbC123?g_st=iw', 'https://maps.app.goo.gl/AbC123?g_st=iw'],
  ['https://goo.gl/maps/xyz', 'https://goo.gl/maps/xyz'],
  ['https://www.google.com/maps/place/Udaipur', 'https://www.google.com/maps/place/Udaipur'],
  ['https://www.google.co.in/maps?q=24.5,73.6', 'https://www.google.com/maps?q=24.5,73.6'],
  ['https://maps.google.com/?q=Udaipur', 'https://maps.google.com/?q=Udaipur'],
  ['https://maps.google.co.in/maps?q=Udaipur', 'https://maps.google.com/maps?q=Udaipur'],
  ['\u200ehttps://maps.app.goo.gl/AbC123\u200e', 'https://maps.app.goo.gl/AbC123'],
  ['Meet here: https://maps.app.goo.gl/AbC123.', 'https://maps.app.goo.gl/AbC123'],
  ['https://maps.app.goo.gl/AbC123, see you there!', 'https://maps.app.goo.gl/AbC123'],
  ['(https://maps.app.goo.gl/AbC123)', 'https://maps.app.goo.gl/AbC123'],
  ['<https://maps.app.goo.gl/AbC123>', 'https://maps.app.goo.gl/AbC123'],
  ['“https://maps.app.goo.gl/AbC123”', 'https://maps.app.goo.gl/AbC123'],
  ['https://maps.apple.com/?q=Udaipur', 'https://maps.apple.com/?q=Udaipur'],
  ['Lake House, Udaipur', null],
  ['https://example.com/maps/place', null],
  ['https://google.com.example.com/maps', null],
  ['https://maps.google.com.evil.io/?q=x', null],
  ['https://www.google.com/search?q=lake', null],
  ['https://www.google.com/mapsfake', null],
  ['https://maps.google.com/url?q=https://example.com', null],
  ['https://maps.google.com//url?q=https://example.com', null],
  ['https://maps.google.com/maps/../url?q=https://example.com', null],
  ['https://maps.google.com.in/anything', null],
  ['https://user:pass@www.google.com/maps/x', null],
  ['https://www.google.com:8443/maps/x', null],
  ['javascript:alert(1)//maps.app.goo.gl/x', null],
  ['data:text/html,maps.app.goo.gl/x', null],
];
const PHONES = [
  ['', ''],
  ['98765 43210', '+919876543210'],
  ['098765-43210', '+919876543210'],
  ['+91 98765 43210', '+919876543210'],
  ['0091 98765 43210', '+919876543210'],
  ['919876543210', '+919876543210'],
  ['९८७६५ ४३२१०', '+919876543210'],
  ['\u202d+91 98765 43210\u202c', '+919876543210'],
  ['+91 98765\u201343210', '+919876543210'],
  ['+44 20 7946 0958', '+442079460958'],
  ['+1 (415) 555-0132', '+14155550132'],
  ['12345', null],
  ['1234567890', null],
  ['+91 12345 67890', null],
  ['98765 4321', null],
  ['call Rohan', null],
  ['98765 43210 or 98765 43211', null],
  ['+', null],
];
test('both sides take the same maps links and turn everything else away', () => {
  for (const [raw, link] of MAPS) assert.deepEqual([check.mapsLink(raw), browser.mapsLink(raw)], [link, link], JSON.stringify(raw));
  assert.deepEqual([check.mapsLink(null), browser.mapsLink(undefined)], ['', '']);
});
test('both sides read phone numbers the same way', () => {
  for (const [raw, number] of PHONES) assert.deepEqual([check.whatsappNumber(raw), browser.whatsappNumber(raw)], [number, number], JSON.stringify(raw));
  assert.deepEqual([browser.phoneText('+919876543210'), browser.phoneText('+442079460958'), browser.phoneText('')], ['+91 98765 43210', '+442079460958', '']);
});

/* ------------------------------------------------------------------ the makers and the server */
/** What each maker sends when the buyer changes nothing it suggests, for every choice that has its own words. */
const CHOICES = {
  apology: server.APOLOGY_REASONS.map((reason) => ({ reason })),
  series: server.SERIES_GROUPS.map((group) => ({ group })),
  period: server.PERIOD_WHO.map((who) => ({ who })),
  wedding: server.WEDDING_STYLES.map((style) => ({ style, date: '2027-02-14', venue: 'The Lake House' })),
};
const PIN = { pin: '4821', pinLength: 4 };

test('a card with nothing but what its maker suggests can be ordered', () => {
  for (const id of IDS) {
    const { builderPath } = server.cardOf({ occasion: id });
    const made = onPage(builderPath, `
      const { emptyDraft } = await load('core/store.js');
      const copy = await load('cards/${id}/copy.js');
      return ${JSON.stringify(CHOICES[id])}.map((choice) => {
        // The apology's words come with the tap on what happened (follow), the others' are there from the start.
        const draft = { ...emptyDraft(), recipient: 'Asha', sender: 'Ravi', card: choice.reason ? {} : choice };
        Object.assign(draft, copy.fill(draft));
        if (choice.reason) Object.assign(draft, copy.follow(draft, choice.reason));
        return { ...copy.clean(draft), words: copy.words(draft) };
      });`);
    made.forEach(({ letter, card, words }, i) => {
      const choice = JSON.stringify(CHOICES[id][i]);
      const { content } = check.validateCardPayload({ occasion: id, recipient: 'Asha', sender: 'Ravi', letter, card, ...PIN });
      assert.deepEqual(content.card, card, `${id} ${choice}: the server keeps it as it was sent`);
      assert.equal(typeof words, 'string', `${id} ${choice}`);
    });
  }
});

test('a damaged draft is repaired, whatever is in it', () => {
  const broken = [{}, { reason: 7, messages: 'x', reasons: null, quiz: [null, 5], prizes: [[]], events: 'none', secret: {}, colour: 'black', style: 3, group: 'team', who: '', date: 5 }, { messages: Array(40).fill('a'.repeat(900)), reasons: Array(40).fill('a'.repeat(900)), quiz: Array(40).fill({}), prizes: Array(40).fill('b'), events: Array(40).fill({ date: 'soon' }) }];
  for (const id of IDS) {
    const { builderPath } = server.cardOf({ occasion: id });
    const said = onPage(builderPath, `
      const { emptyDraft } = await load('core/store.js');
      const copy = await load('cards/${id}/copy.js');
      return ${JSON.stringify(broken)}.map((card) => {
        const draft = { ...emptyDraft(), recipient: 'Asha', sender: 'Ravi', card };
        const first = copy.fill(draft);
        Object.assign(draft, first);
        const again = copy.fill(draft);
        return { same: JSON.stringify(again.card) === JSON.stringify(first.card), clean: Boolean(copy.clean(draft).card), words: typeof copy.words(draft) };
      });`);
    assert.deepEqual(said, broken.map(() => ({ same: true, clean: true, words: 'string' })), id);
  }
});

/* ------------------------------------------------------------------ drafts, orders and addresses */
test('each card has a draft, an order and pages of its own', () => {
  for (const id of IDS) {
    const create = browser.CARDS[id].create;
    for (const page of [create, `${create}/`, `/thank-you?occasion=${id}`]) {
      const x = onPage(page, `
        const s = await load('core/store.js'); const o = await load('core/occasion.js');
        s.updateDraft({ recipient: 'Asha', photos: [{ id: 'p1', url: '/u/p1.webp', caption: '', w: 1, h: 2, slot: 'photo' }] }); s.saveNow(); s.setOrder({ giftId: 'gift123456', status: 'pending' });
        return { keys: [...kept.keys()].sort(), draft: s.getDraft(), is: [o.getOccasion(), o.isCard(), o.isRecap(), o.isChristmas()], paths: o.paths(), empty: s.draftHasContent(s.emptyDraft()) };`);
      assert.deepEqual(x.keys, [`bd.draft.${id}.v1`, `bd.order.${id}.v1`], page);
      assert.deepEqual(x.is, [id, true, false, false], page);
      assert.deepEqual([x.draft.occasion, x.draft.cake, x.draft.age, x.draft.reasons, x.draft.card, x.draft.photos[0].slot, x.empty], [id, 'card', '', [], {}, 'photo', false]);
      assert.deepEqual(x.paths, { home: '/', create, thanks: `/thank-you?occasion=${id}` });
    }
  }
  // The invoice page finds the order whichever card it was for, and the gift page knows from the server's tag.
  const found = onPage('/invoice.html', `const s = await load('core/store.js'); ${IDS.map((id, i) => `localStorage.setItem('bd.order.${id}.v1', '{"giftId":"card000${i}"}');`).join(' ')} return ['card0000', 'card0001', 'card0002', 'card0003', 'card0009'].map((id) => s.findOrder(id));`);
  assert.deepEqual(found, [...IDS.map((_, i) => ({ giftId: `card000${i}` })), null]);
});

test('an order for a card sends its occasion and what is in it; no other order has a card in it', () => {
  const draft = { id: 'draft12345', recipient: ' Asha ', sender: 'Ravi', age: '', cake: 'card', reasons: [], letter: 'I am sorry.', pinLength: 4, pin: '4821', hint: '', lang: 'en', card: { reason: 'words', messages: [] } };
  const build = (extra) => `const { buildPayload } = await load('builder/checkout.js'); return JSON.stringify(buildPayload(${JSON.stringify({ ...draft, ...extra })}, [{ id: 'p1', url: '/u/p1.webp', caption: '', w: 3, h: 4, slot: 'photo' }]));`;
  assert.equal(onPage('/apology-card/make', build({ occasion: 'apology' })),
    '{"recipient":"Asha","sender":"Ravi","age":"","cake":"card","reasons":[],"photos":[{"uploadId":"p1","caption":"","w":3,"h":4,"ext":"webp","slot":"photo"}],"letter":"I am sorry.","pinLength":4,"pin":"4821","hint":"","lang":"en","clientRef":"draft12345","occasion":"apology","card":{"reason":"words","messages":[]}}');
  assert.ok(!('card' in JSON.parse(onPage('/birthday', build({})))));
});

/* ------------------------------------------------------------------ words */
const cards = await strings('cards.js');
const shared = { en: {}, hi: {} };
for (const name of ['builder.js', 'film.js', 'recap.js', 'recap-builder.js']) {
  const s = await strings(name);
  for (const lang of ['en', 'hi']) for (const [key, v] of Object.entries(s[lang])) if (!key.includes('@')) shared[lang][key] = v;
}
const SAMPLE = { n: 4, total: 5, name: '{name}', from: '{from}', days: 365, max: 5, price: 149, off: 20, url: '{url}', code: '{code}' };
const say = (v) => String(typeof v === 'function' ? v(SAMPLE) : v);
/** The shop's own screens a card is sold, sent and opened on. */
const SHOP_TEXT = /^(pay|nudge|sealed|share|thanks|lock|page)\./;
/** Only on a birthday gift's pay sheet (reviews of birthday gifts), on a recap's, or not shown anywhere. */
const NOT_ON_CARDS = /^pay\.(customers|shot|trust|recap|next|sendWa|waSelf)/;
const OTHER_GIFTS = /birthday|christmas|recap|mixtape|vinyl|balloon|candle|\bcake\b|जन्मदिन|बर्थडे|क्रिसमस|रिकैप|केक|गुब्बार|🎂|🎈|🎄/i;

test('the shop never calls a card a birthday gift, a Christmas gift or a recap', () => {
  for (const lang of ['en', 'hi']) {
    const keys = [...new Set([...Object.keys(shared[lang]), ...Object.keys(cards[lang])].map((k) => k.replace(/@\w+$/, '')))].filter((k) => SHOP_TEXT.test(k) && !NOT_ON_CARDS.test(k));
    assert.ok(keys.length > 80, String(keys.length));
    for (const id of IDS) {
      const shown = (k) => cards[lang][`${k}@${id}`] ?? cards[lang][`${k}@card`] ?? cards[lang][k] ?? shared[lang][k] ?? '';
      // Hindi has only what a recipient reads: the makers and the pay sheet are in English.
      const mine = lang === 'en' ? keys : keys.filter((k) => /^(lock|page)\./.test(k));
      assert.deepEqual(mine.filter((k) => OTHER_GIFTS.test(say(shown(k)))).map((k) => `${k}: ${say(shown(k))}`), [], `${lang} ${id}`);
    }
  }
});

test('a card\'s line replaces a real one and fills in only what that line gets', () => {
  const vars = (v) => [...new Set(typeof v === 'function' ? [] : String(v).match(/\{\w+\}/g) || [])].sort();
  for (const lang of ['en', 'hi']) {
    for (const [key, v] of Object.entries(cards[lang])) {
      const [base, whose] = key.split('@');
      assert.ok(whose ? ['card', ...IDS].includes(whose) : base === 'pay.card', `${key}: whose is it?`);
      assert.ok(base in shared.en || base in cards.en, `${key} replaces nothing`);
      for (const name of vars(v)) assert.ok(base === 'pay.card' || vars(shared.en[base]).includes(name) || typeof shared.en[base] === 'function', `${lang} ${key}: ${name} is never filled in`);
      assert.ok(!/[\u2013\u2014]|forever|हमेशा/i.test(say(v)), `${lang} ${key}: ${say(v)}`);
    }
  }
  // Everything a recipient can read is there in Hindi too.
  const recipient = Object.keys(cards.en).filter((k) => /^(lock|page)\./.test(k));
  assert.deepEqual(recipient.filter((k) => !(k in cards.hi)), []);
});

test('an invitation never speaks of a PIN', () => {
  // thanks.pin and share.pin… are shown with an order that has a PIN (builder/share.js).
  const keys = [...new Set([...Object.keys(shared.en), ...Object.keys(cards.en)].map((k) => k.replace(/@\w+$/, '')))].filter((k) => /^(pay|nudge|sealed)\.|^thanks\.(?!pin)|^share\.(?!pin|copyPin|waPin)/.test(k) && !NOT_ON_CARDS.test(k));
  const shown = (k) => say(cards.en[`${k}@wedding`] ?? cards.en[`${k}@card`] ?? shared.en[k] ?? '');
  assert.deepEqual(keys.filter((k) => /\bPIN\b/.test(shown(k)) && !/no PIN/i.test(shown(k))).map((k) => `${k}: ${shown(k)}`), []);
});

test('links in chats: no names unless the owner shows them, and a period card never says what it is', () => {
  for (const id of IDS) {
    for (const lang of ['en', 'hi']) {
      const gift = { occasion: id, lang, content: { recipient: 'Maa and Papa', sender: 'Ravi' } };
      const plain = occasion.linkPreview(gift, '');
      const named = occasion.linkPreview(gift, occasion.shortName(gift));
      assert.equal(plain.image, `/img/og-${id}.jpg`);
      assert.ok(plain.title && plain.desc, `${id} ${lang}`);
      assert.ok(!/Maa|Papa|Ravi/.test(plain.title + plain.desc), `${id} ${lang}`);
      assert.ok(named.title.includes('Maa and Papa'), `${id} ${lang}: ${named.title}`);
      assert.ok(!OTHER_GIFTS.test(plain.title + plain.desc), `${id} ${lang}`);
      if (id === 'period') assert.ok(!/period|cramp|पीरियड/i.test([plain.title, plain.desc, named.title, named.desc].join()));
    }
    assert.deepEqual(occasion.occasionField({ occasion: id }), { occasion: id });
    assert.equal(occasion.detailsFor({ occasion: id }), server.cardOf({ occasion: id }));
  }
  assert.ok(!/period|cramp|पीरियड/i.test(JSON.stringify([say(cards.en['share.waMsg@period']), ...['en', 'hi'].map((lang) => server.cardOf({ occasion: 'period' }).mail('Asha')[lang])])), 'nor do its message and its email');
});

test('the receipt email names the card, never holds a PIN and says where to change it', async () => {
  const { _test } = await import('../../server/mail.js');
  for (const id of IDS) {
    for (const lang of ['en', 'hi']) {
      const mail = _test.buildPurchaseEmail({ id: 'g1', lang, occasion: id, content: { recipient: 'Asha Verma', sender: 'Ravi' }, pin: { len: 4 }, activatedAt: 1, expiresAt: Date.UTC(2027, 11, 28) });
      assert.ok(mail.text.includes(browser.CARDS[id].create), `${id} ${lang}`);
      assert.ok(mail.text.includes('/g/g1'), `${id} ${lang}`);
      assert.ok(!OTHER_GIFTS.test(mail.subject + mail.text), `${id} ${lang}: ${mail.subject}`);
      if (id !== 'wedding') assert.ok(mail.subject.includes('Asha'), mail.subject);
      if (id === 'period') assert.ok(!/period card|पीरियड/i.test(mail.subject), 'others may see it on the phone\'s screen');
    }
  }
});
