/**
 * Add-ons (paid extras): the server catalog, validation, pricing, and what the gift routes reveal.
 *
 *   node --test tests/addons.test.mjs
 *
 * The catalog and validation are tested by importing the server modules. The routes are tested
 * against a real server started on a free local port with demo payments and a throwaway data folder
 * (under the OS temp dir; set TMPDIR to move it), stopped and deleted at the end. The builder's own
 * text rules (public/js/core/store.js) and the add-on strings (public/js/i18n/addons.js) are loaded
 * in Node with three small browser stand-ins, to check they agree with the server.
 */
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADDONS, addOnDef, publicCatalog, addOnsTotal, addOnLines, exteriorFlags } from '../server/addons.js';
import { validateAddOns, validateGiftPayload, ValidationError } from '../server/validate.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const IDS = ['gold-foil-name', 'pet-name', 'cake-name', 'trick-candle', 'foil-balloons', 'lid-photo', 'rose-petals', 'lid-secret'];
const EMOJI = /\p{Extended_Pictographic}/u;

/** Run fn and return the ValidationError it throws (fails the test if it throws nothing else). */
function rejects(fn) {
  try {
    fn();
  } catch (err) {
    assert.ok(err instanceof ValidationError, `expected a ValidationError, got ${err && err.name}: ${err && err.message}`);
    return err;
  }
  assert.fail('expected a ValidationError');
  return null;
}

function payload(extra = {}) {
  return {
    recipient: 'Ananya Sharma',
    sender: 'Rahul',
    age: 23,
    cake: 'strawberry',
    reasons: ['You laugh at my jokes'],
    photos: [],
    letter: 'Happy birthday! Here is to the year ahead.',
    pinLength: 4,
    pin: '1234',
    hint: 'our song',
    lang: 'en',
    ...extra,
  };
}

/* ------------------------------------------------------------------ catalog */
describe('catalog', () => {
  test('has exactly the eight add-ons, in the order the builder shows them', () => {
    assert.deepEqual(ADDONS.map((a) => a.id), IDS);
  });

  test('prices, steps, texts, requirements and exterior flags', () => {
    const by = Object.fromEntries(ADDONS.map((a) => [a.id, a]));
    assert.deepEqual(IDS.map((id) => by[id].price), [10, 10, 10, 10, 15, 15, 10, 10]);
    assert.deepEqual(IDS.map((id) => by[id].step), [1, 1, 2, 2, 3, 4, 5, 5]);
    assert.deepEqual(by['pet-name'].text, { max: 16 });
    assert.deepEqual(by['lid-secret'].text, { max: 60 });
    assert.deepEqual(ADDONS.filter((a) => a.text).map((a) => a.id), ['pet-name', 'lid-secret']);
    assert.deepEqual(ADDONS.filter((a) => a.requires).map((a) => [a.id, a.requires]), [['lid-photo', 'photo']]);
    assert.deepEqual(ADDONS.filter((a) => a.exterior).map((a) => a.id), ['gold-foil-name', 'lid-photo']);
    // no extra on the lock step, and every price is a whole ₹10 or ₹15
    assert.ok(ADDONS.every((a) => a.step >= 1 && a.step <= 5));
    assert.ok(ADDONS.every((a) => a.price === 10 || a.price === 15));
  });

  test('is frozen, so nothing can change a price at runtime', () => {
    assert.ok(Object.isFrozen(ADDONS));
    assert.ok(ADDONS.every((a) => Object.isFrozen(a)));
    assert.ok(Object.isFrozen(addOnDef('pet-name').text));
    assert.throws(() => { addOnDef('cake-name').price = 0; }, TypeError);
  });

  test('addOnDef finds known ids only', () => {
    assert.equal(addOnDef('cake-name').price, 10);
    assert.equal(addOnDef('nope'), null);
    assert.equal(addOnDef('__proto__'), null);
    assert.equal(addOnDef('constructor'), null);
  });

  test('publicCatalog lists id, price, step, textMax and requires (nothing else)', () => {
    const cat = publicCatalog();
    assert.deepEqual(cat.map((a) => a.id), IDS);
    assert.deepEqual(cat.find((a) => a.id === 'gold-foil-name'), { id: 'gold-foil-name', price: 10, step: 1 });
    assert.deepEqual(cat.find((a) => a.id === 'pet-name'), { id: 'pet-name', price: 10, step: 1, textMax: 16 });
    assert.deepEqual(cat.find((a) => a.id === 'lid-photo'), { id: 'lid-photo', price: 15, step: 4, requires: 'photo' });
    assert.deepEqual(cat.find((a) => a.id === 'lid-secret'), { id: 'lid-secret', price: 10, step: 5, textMax: 60 });
    for (const a of cat) {
      assert.deepEqual(Object.keys(a).filter((k) => !['id', 'price', 'step', 'textMax', 'requires'].includes(k)), []);
    }
  });
});

/* ------------------------------------------------------------------ prices */
describe('prices', () => {
  test('addOnsTotal adds the catalog prices of what was picked', () => {
    assert.equal(addOnsTotal({}), 0);
    assert.equal(addOnsTotal(undefined), 0);
    assert.equal(addOnsTotal({ 'cake-name': true }), 10);
    assert.equal(addOnsTotal({ 'foil-balloons': true, 'lid-photo': true }), 30);
    assert.equal(addOnsTotal({ 'pet-name': 'Chinu', 'lid-secret': 'I still owe you that coffee' }), 20);
    assert.equal(addOnsTotal(Object.fromEntries(IDS.map((id) => [id, addOnDef(id).text ? 'some words' : true]))), 90);
  });

  test('addOnsTotal ignores ids the catalog does not sell and unpicked values', () => {
    assert.equal(addOnsTotal({ nope: true, 'cake-name': true }), 10);
    assert.equal(addOnsTotal({ 'cake-name': false, 'pet-name': '' }), 0);
  });

  test('addOnLines lists picked add-ons in catalog order with their prices', () => {
    assert.deepEqual(addOnLines({ 'lid-secret': 'x', 'gold-foil-name': true, 'foil-balloons': true }), [
      { id: 'gold-foil-name', price: 10 },
      { id: 'foil-balloons', price: 15 },
      { id: 'lid-secret', price: 10 },
    ]);
    assert.deepEqual(addOnLines({}), []);
    assert.deepEqual(addOnLines({ nope: true }), []);
  });
});

/* ------------------------------------------------------------------ validation */
describe('validateAddOns', () => {
  test('nothing picked', () => {
    assert.deepEqual(validateAddOns(undefined), {});
    assert.deepEqual(validateAddOns(null), {});
    assert.deepEqual(validateAddOns({}), {});
  });

  test('the selection must be a plain object', () => {
    for (const bad of [[], ['cake-name'], 'cake-name', 5, true]) {
      const err = rejects(() => validateAddOns(bad));
      assert.equal(err.field, 'addOns');
      assert.equal(err.reason, 'type');
    }
  });

  test('an unknown id is rejected', () => {
    for (const id of ['nope', 'gold-foil', '__proto__', 'toString']) {
      const err = rejects(() => validateAddOns(JSON.parse(JSON.stringify({ [id]: true }))));
      assert.equal(err.field, `addOns.${id}`);
      assert.equal(err.reason, 'unknown');
    }
    // even when it is next to valid ones, and even when it says "not picked"
    assert.equal(rejects(() => validateAddOns({ 'cake-name': true, nope: false })).reason, 'unknown');
    // a parsed JSON body can carry "__proto__" as a real key
    assert.equal(rejects(() => validateAddOns(JSON.parse('{"__proto__": true}'))).field, 'addOns.__proto__');
  });

  test('a boolean add-on takes only true (false / null / "" mean not picked)', () => {
    assert.deepEqual(validateAddOns({ 'cake-name': true, 'trick-candle': false, 'rose-petals': null, 'foil-balloons': '' }), { 'cake-name': true });
    for (const bad of ['yes', 'true', 1, 0, {}, [], 'Chinu']) {
      const err = rejects(() => validateAddOns({ 'cake-name': bad }));
      assert.equal(err.field, 'addOns.cake-name');
      assert.equal(err.reason, 'type');
    }
  });

  test('a text add-on is trimmed, its spaces squeezed, and stored as typed', () => {
    assert.deepEqual(validateAddOns({ 'pet-name': '  Chinu  ' }), { 'pet-name': 'Chinu' });
    assert.deepEqual(validateAddOns({ 'lid-secret': '  I still   owe you\tthat coffee ' }), { 'lid-secret': 'I still owe you that coffee' });
    assert.deepEqual(validateAddOns({ 'pet-name': 'चिनू' }), { 'pet-name': 'चिनू' });
  });

  test('an empty text add-on is not picked (and not billed)', () => {
    assert.deepEqual(validateAddOns({ 'pet-name': '' }), {});
    assert.deepEqual(validateAddOns({ 'pet-name': '   ' }), {});
    assert.deepEqual(validateAddOns({ 'lid-secret': ' \n\t ' }), {});
    assert.equal(addOnsTotal(validateAddOns({ 'pet-name': '  ', 'lid-secret': '' })), 0);
  });

  test('a text add-on counts characters as people see them, up to its max', () => {
    // 16 graphemes, many more UTF-16 units: Devanagari conjuncts count as one each
    const hi16 = 'क्षि'.repeat(16);
    assert.equal([...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(hi16)].length, 16);
    assert.deepEqual(validateAddOns({ 'pet-name': hi16 }), { 'pet-name': hi16 });
    assert.deepEqual(validateAddOns({ 'pet-name': 'x'.repeat(16) }), { 'pet-name': 'x'.repeat(16) });
    const long = rejects(() => validateAddOns({ 'pet-name': 'x'.repeat(17) }));
    assert.equal(long.field, 'addOns.pet-name');
    assert.equal(long.reason, 'too_long');
    assert.equal(rejects(() => validateAddOns({ 'pet-name': 'क्षि'.repeat(17) })).reason, 'too_long');
    assert.deepEqual(validateAddOns({ 'lid-secret': 'y'.repeat(60) }), { 'lid-secret': 'y'.repeat(60) });
    assert.equal(rejects(() => validateAddOns({ 'lid-secret': 'y'.repeat(61) })).reason, 'too_long');
    // trimmed before counting
    assert.deepEqual(validateAddOns({ 'pet-name': `   ${'x'.repeat(16)}   ` }), { 'pet-name': 'x'.repeat(16) });
  });

  test('a text add-on takes only text', () => {
    for (const bad of [true, 1, {}, ['Chinu']]) {
      const err = rejects(() => validateAddOns({ 'pet-name': bad }));
      assert.equal(err.field, 'addOns.pet-name');
      assert.equal(err.reason, 'type');
    }
  });

  test('control characters never reach the stored text', () => {
    assert.deepEqual(validateAddOns({ 'pet-name': 'Chi\u0000nu\u0007' }), { 'pet-name': 'Chinu' });
    // C1 controls too, and a line break (NEL included) between words is a space
    assert.deepEqual(validateAddOns({ 'pet-name': 'Chi\u0080nu\u009F' }), { 'pet-name': 'Chinu' });
    assert.deepEqual(validateAddOns({ 'lid-secret': 'I still\u0085owe you\r\nthat coffee' }), { 'lid-secret': 'I still owe you that coffee' });
  });

  test('bidi overrides, embeddings and isolates are dropped (they would flip "aka {pet}")', () => {
    assert.deepEqual(validateAddOns({ 'pet-name': 'Chi\u202Enu' }), { 'pet-name': 'Chinu' });
    assert.deepEqual(validateAddOns({ 'pet-name': '\u2066Chinu\u2069' }), { 'pet-name': 'Chinu' });
    assert.deepEqual(validateAddOns({ 'lid-secret': '\u202Bvo coffee\u202C' }), { 'lid-secret': 'vo coffee' });
  });

  test('a text that shows nothing is not picked (and not billed), however long', () => {
    const blanks = ['\u200B', '\u200B\u200B\u2060', '\uFEFF', '\u200E\u200F', ' \u200B ', '\u00AD', '\u3164', '\u2800\u2800', '\u115F\u1160', '\u034F', '\u0007', '\u0085', '\u202E', '\u2066\u2069', '\u200B'.repeat(40)];
    for (const s of blanks) {
      assert.deepEqual(validateAddOns({ 'pet-name': s }), {}, JSON.stringify(s));
      assert.deepEqual(validateAddOns({ 'lid-secret': s }), {}, JSON.stringify(s));
    }
    assert.equal(addOnsTotal(validateAddOns({ 'pet-name': '\u200B', 'lid-secret': '\u2800' })), 0);
  });

  test('joiners inside visible text are kept (emoji families, Devanagari half forms)', () => {
    assert.deepEqual(validateAddOns({ 'pet-name': '👨\u200D👩\u200D👧' }), { 'pet-name': '👨\u200D👩\u200D👧' });
    assert.deepEqual(validateAddOns({ 'pet-name': 'क्\u200Dष' }), { 'pet-name': 'क्\u200Dष' });
    assert.deepEqual(validateAddOns({ 'pet-name': 'Chinu\u200B' }), { 'pet-name': 'Chinu\u200B' });
  });

  test('the lid photo needs a photo', () => {
    const err = rejects(() => validateAddOns({ 'lid-photo': true }, { photoCount: 0 }));
    assert.equal(err.field, 'addOns.lid-photo');
    assert.equal(err.reason, 'requires_photo');
    assert.equal(rejects(() => validateAddOns({ 'lid-photo': true })).reason, 'requires_photo');
    assert.deepEqual(validateAddOns({ 'lid-photo': true }, { photoCount: 1 }), { 'lid-photo': true });
    assert.deepEqual(validateAddOns({ 'lid-photo': true, 'cake-name': true }, { photoCount: 3 }), { 'lid-photo': true, 'cake-name': true });
    // unticked needs nothing
    assert.deepEqual(validateAddOns({ 'lid-photo': false }, { photoCount: 0 }), {});
    // the other add-ons never need a photo
    assert.deepEqual(validateAddOns({ 'gold-foil-name': true, 'rose-petals': true }, { photoCount: 0 }), { 'gold-foil-name': true, 'rose-petals': true });
  });

  test('at most 32 keys', () => {
    const many = Object.fromEntries(Array.from({ length: 33 }, (_, i) => [`x${i}`, false]));
    assert.equal(rejects(() => validateAddOns(many)).reason, 'too_many');
  });
});

describe('validateGiftPayload', () => {
  test('keeps the picked add-ons in the gift content', () => {
    const data = validateGiftPayload(payload({ addOns: { 'gold-foil-name': true, 'pet-name': ' Chinu ', 'cake-name': false } }));
    assert.deepEqual(data.content.addOns, { 'gold-foil-name': true, 'pet-name': 'Chinu' });
  });

  test('no add-ons in the payload means none picked', () => {
    assert.deepEqual(validateGiftPayload(payload()).content.addOns, {});
  });

  test('passes the photo count on: the lid photo needs one of the gift photos', () => {
    const err = rejects(() => validateGiftPayload(payload({ addOns: { 'lid-photo': true } })));
    assert.equal(err.field, 'addOns.lid-photo');
    assert.equal(err.reason, 'requires_photo');
    const ok = validateGiftPayload(payload({ photos: [{ uploadId: 'abcdefghijkl', caption: '', w: 10, h: 10 }], addOns: { 'lid-photo': true } }));
    assert.deepEqual(ok.content.addOns, { 'lid-photo': true });
  });

  test('the total the page showed is read as whole rupees, or null when not sent', () => {
    assert.equal(validateGiftPayload(payload()).expectedAmount, null);
    assert.equal(validateGiftPayload(payload({ expectedAmount: null })).expectedAmount, null);
    assert.equal(validateGiftPayload(payload({ expectedAmount: 229 })).expectedAmount, 229);
    assert.equal(validateGiftPayload(payload({ expectedAmount: 0 })).expectedAmount, 0);
    for (const bad of ['229', -1, 1.5, true, {}, [229], 2 ** 60]) {
      const err = rejects(() => validateGiftPayload(payload({ expectedAmount: bad })));
      assert.equal(err.field, 'expectedAmount');
      assert.equal(err.reason, 'type');
    }
  });

  test('names and the letter lose bidi controls; a tab never glues two words', () => {
    const data = validateGiftPayload(payload({ recipient: 'Ana\u202Enya', sender: 'Ra\u2067hul\u2069', letter: 'Dear Ananya,\r\nHappy\tbirthday\u202E to you!\rLove' }));
    assert.equal(data.content.recipient, 'Ananya');
    assert.equal(data.content.sender, 'Rahul');
    assert.equal(data.content.letter, 'Dear Ananya,\nHappy birthday to you!\nLove');
  });
});

/* ------------------------------------------------------------------ the builder agrees with the server */
/** core/store.js and core/i18n.js read a few browser globals when they load: stand-ins for Node. */
function browserStandIns() {
  if (typeof globalThis.localStorage === 'undefined') {
    const mem = new Map();
    globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); }, removeItem: (k) => { mem.delete(k); } };
  }
  if (typeof globalThis.location === 'undefined') globalThis.location = { search: '' };
  if (typeof globalThis.document === 'undefined') globalThis.document = { documentElement: {} };
}

describe('the builder and the server agree on text extras', () => {
  let client = null;
  before(async () => {
    browserStandIns();
    client = await import('../public/js/core/store.js');
  });

  const graphemeCount = (s) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
  const SAMPLES = [
    'Chinu', '  Chinu  ', 'चिनू', ' I still   owe you\tthat coffee ', 'a\u0085b', 'Chi\u202Enu', '\u2066Golu\u2069',
    '👨\u200D👩\u200D👧', 'क्\u200Dष', 'Chinu\u200B', '', ' ', '\t\n', '\u200B', '\u200B\u2060\uFEFF', '\u00AD', '\u3164', '\u2800',
    '\u115F\u1160', '\u034F', '\u0007', '\u0085', '\u009F', '\u202E', '\u200E', 'x\u0000y', 'e\u0301', 'क्षि'.repeat(3),
  ];

  test('what counts as written: the bill, the running total and the server bill the same texts', () => {
    for (const s of SAMPLES) {
      const server = 'lid-secret' in validateAddOns({ 'lid-secret': s });
      assert.equal(client.hasAddOnText(s), server, JSON.stringify(s));
    }
  });

  test('the builder counts characters on the text the server stores', () => {
    for (const s of SAMPLES) {
      const stored = validateAddOns({ 'lid-secret': s })['lid-secret'];
      if (stored === undefined) continue;
      assert.equal(client.cleanAddOnText(s), stored, JSON.stringify(s));
      assert.equal(graphemeCount(client.cleanAddOnText(s)), graphemeCount(stored));
    }
  });

  test('the draft keeps only extras that will be billed', () => {
    assert.deepEqual(client.normaliseAddOns({ 'pet-name': '\u200B', 'lid-secret': ' \u2800 ', 'cake-name': true, 'gold-foil-name': 'yes', 'rose-petals': false }), { 'cake-name': true, 'gold-foil-name': 'yes' });
    client.setAddOn('pet-name', '\u200B\u200B');
    assert.equal('pet-name' in client.getDraft().addOns, false);
    client.setAddOn('pet-name', ' Chinu ');
    assert.equal(client.getDraft().addOns['pet-name'], ' Chinu ');
    client.setAddOn('pet-name', '\u3164');
    assert.equal('pet-name' in client.getDraft().addOns, false);
  });
});

/* ------------------------------------------------------------------ strings */
describe('add-on strings (public/js/i18n/addons.js)', () => {
  let i18n = null;
  let bundle = null;
  before(async () => {
    browserStandIns();
    i18n = await import('../public/js/core/i18n.js');
    bundle = (await import('../public/js/i18n/addons.js')).default;
    i18n.register(bundle);
  });

  const VARS = [{}, { name: 'Ananya', age: 23, pet: 'Chinu', secret: 'psst', greeting: 'Happy Birthday Ananya' }, { name: 'अनन्या', age: '' }];

  test('every add-on has a name and a line in English and Hindi, and the two languages have the same keys', () => {
    for (const id of IDS) {
      for (const lang of ['en', 'hi']) {
        assert.ok(bundle[lang][`addon.${id}`], `${lang} addon.${id}`);
        assert.ok(bundle[lang][`addon.${id}.desc`], `${lang} addon.${id}.desc`);
      }
    }
    assert.deepEqual(Object.keys(bundle.hi).sort(), Object.keys(bundle.en).sort());
  });

  test('no emoji anywhere', () => {
    for (const lang of ['en', 'hi']) {
      for (const key of Object.keys(bundle[lang])) {
        for (const vars of VARS) {
          const s = i18n.tIn(lang, key, vars);
          assert.ok(!EMOJI.test(s), `${lang} ${key}: ${s}`);
        }
      }
    }
  });

  test('someone\'s text is filled in once, never read again as a template', () => {
    for (const lang of ['en', 'hi']) {
      const foil = i18n.tIn(lang, 'addon.gold-foil-name.see', { name: '{secret}', secret: 'SECRET' });
      assert.ok(foil.includes('{secret}') && !foil.includes('SECRET'), foil);
      const cake = i18n.tIn(lang, 'addon.cake-name.desc', { name: '{pet}', pet: 'PET', greeting: 'Happy Birthday {pet}' });
      assert.ok(cake.includes('Happy Birthday {pet}') && !cake.includes('PET'), cake);
      const balloons = i18n.tIn(lang, 'addon.foil-balloons.see', { name: '{age}', age: 23 });
      assert.ok(balloons.includes('{age}'), balloons);
    }
  });

  test('foil balloons: a Devanagari or long first name is a foil banner, not letters (spec 4.6)', () => {
    assert.match(i18n.tIn('en', 'addon.foil-balloons.see', { name: 'Ananya', age: 23 }), /silver letters of Ananya and a gold 23/);
    assert.match(i18n.tIn('en', 'addon.foil-balloons.see', { name: 'अनन्या', age: 23 }), /silver foil banner with अनन्या and a gold 23/);
    assert.match(i18n.tIn('en', 'addon.foil-balloons.see', { name: 'Alexandrina' }), /silver foil banner with Alexandrina rises/);
    assert.match(i18n.tIn('hi', 'addon.foil-balloons.see', { name: 'अनन्या', age: 23 }), /अनन्या वाला चाँदी जैसा फ़ॉइल बैनर/);
    assert.match(i18n.tIn('hi', 'addon.foil-balloons.desc', { name: 'अनन्या' }), /फ़ॉइल बैनर/);
    assert.match(i18n.tIn('en', 'addon.foil-balloons.desc', { name: 'Ananya' }), /^Silver letter balloons/);
  });

  test('the cake line is quoted in the gift language the caller passes', () => {
    const piped = i18n.tIn('hi', 'addon.cake-name.piped', { name: 'Ananya' });
    assert.equal(piped, 'जन्मदिन मुबारक Ananya');
    assert.match(i18n.tIn('en', 'addon.cake-name.desc', { name: 'Ananya', greeting: piped }), /^“जन्मदिन मुबारक Ananya” piped on top/);
    assert.match(i18n.tIn('en', 'addon.cake-name.desc', { name: 'Ananya' }), /^“Happy Birthday Ananya” piped on top/);
    assert.match(i18n.tIn('hi', 'addon.cake-name.desc', { name: '', greeting: 'Happy Birthday' }), /“Happy Birthday” और उनका नाम/);
  });
});

describe('exteriorFlags', () => {
  test('lists only picked exterior add-ons, as true', () => {
    const all = { 'gold-foil-name': true, 'pet-name': 'Chinu', 'cake-name': true, 'lid-photo': true, 'lid-secret': 'I still owe you that coffee' };
    assert.deepEqual(exteriorFlags(all), { 'gold-foil-name': true, 'lid-photo': true });
    assert.deepEqual(exteriorFlags({ 'pet-name': 'Chinu', 'lid-secret': 'psst' }), {});
    assert.deepEqual(exteriorFlags({}), {});
    assert.deepEqual(exteriorFlags(undefined), {});
    assert.deepEqual(exteriorFlags({ 'gold-foil-name': false }), {});
    for (const v of Object.values(exteriorFlags(all))) assert.equal(v, true);
    // never a text, even if one were stored under an exterior id
    assert.deepEqual(exteriorFlags({ 'gold-foil-name': 'Ananya' }), { 'gold-foil-name': true });
  });
});

/* ------------------------------------------------------------------ routes (real server) */
function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

describe('routes', () => {
  let child = null;
  let base = '';
  let dataDir = '';
  let serverLog = '';

  before(async () => {
    const port = await freePort();
    dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bd-addons-test-'));
    // Only what the server needs; everything that would reach a real service is switched off.
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      NODE_ENV: 'development',
      BASE_URL: '',
      TRUST_PROXY: '0',
      PRICE_INR: '199',
      MRP_INR: '0',
      ALLOW_DEMO_PAYMENTS: 'true',
      RAZORPAY_KEY_ID: '',
      RAZORPAY_KEY_SECRET: '',
      RAZORPAY_WEBHOOK_SECRET: '',
      SUPABASE_URL: '',
      SUPABASE_SECRET_KEY: '',
      SUPABASE_PUBLISHABLE_KEY: '',
      MUSIC_URL: '',
      VIDEO_URL: '',
    };
    child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { serverLog += d; });
    child.stderr.on('data', (d) => { serverLog += d; });
    base = `http://127.0.0.1:${port}`;
    const until = Date.now() + 15000;
    for (;;) {
      try {
        const r = await fetch(`${base}/api/health`);
        if (r.ok) break;
      } catch { /* not up yet */ }
      if (Date.now() > until || child.exitCode !== null) throw new Error(`server did not start:\n${serverLog}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  });

  after(async () => {
    if (child && child.exitCode === null) {
      const gone = new Promise((r) => child.once('exit', r));
      child.kill('SIGTERM');
      await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
      if (child.exitCode === null) child.kill('SIGKILL');
    }
    if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
  });

  const json = async (method, url, body, headers = {}) => {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, text };
  };

  async function upload() {
    const bytes = fs.readFileSync(path.join(ROOT, 'public', 'dev', 'samples', 'photo-1.jpg'));
    const res = await fetch(`${base}/api/uploads`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: bytes });
    assert.equal(res.status, 201);
    return (await res.json()).id;
  }

  /** Create + (demo) pay a gift; returns { id, ownerKey, amount }. */
  async function makeGift(extra) {
    const created = await json('POST', '/api/gifts', payload(extra));
    assert.equal(created.status, 201, created.text);
    const { giftId, ownerKey, payment } = created.data;
    const confirmed = await json('POST', `/api/gifts/${giftId}/confirm`, { ownerKey, provider: 'demo' });
    assert.equal(confirmed.status, 200, confirmed.text);
    assert.equal(confirmed.data.status, 'active');
    return { id: giftId, ownerKey, amount: payment.amount };
  }

  test('GET /api/config lists the eight add-ons', async () => {
    const { status, data } = await json('GET', '/api/config');
    assert.equal(status, 200);
    assert.deepEqual(data.addOns, publicCatalog());
    assert.deepEqual(data.addOns.map((a) => a.id), IDS);
  });

  let full = null;
  const secret = 'I still owe you that coffee';

  test('the order is priced from the catalog (gift + picked add-ons)', async () => {
    const uploadId = await upload();
    const { data: cfg } = await json('GET', '/api/config');
    full = await makeGift({
      photos: [{ uploadId, caption: 'Goa, 2023', w: 800, h: 600 }],
      addOns: { 'gold-foil-name': true, 'pet-name': '  Chinu ', 'foil-balloons': true, 'lid-photo': true, 'lid-secret': secret, 'cake-name': false, 'trick-candle': '' },
    });
    assert.equal(full.amount, (cfg.price.amount + 10 + 10 + 15 + 15 + 10) * 100);
  });

  test('a client-sent price is ignored', async () => {
    const { data: cfg } = await json('GET', '/api/config');
    const created = await json('POST', '/api/gifts', payload({ addOns: { 'cake-name': true }, amount: 1, price: 1, prices: { 'cake-name': 0 } }));
    assert.equal(created.status, 201, created.text);
    assert.equal(created.data.payment.amount, (cfg.price.amount + 10) * 100);
  });

  test('the total the page showed is only compared: a different one is refused before anything is stored', async () => {
    const { data: cfg } = await json('GET', '/api/config');
    const right = cfg.price.amount + 10 + 15;
    const uploadId = await upload();
    const body = { photos: [{ uploadId, caption: '', w: 800, h: 600 }], addOns: { 'cake-name': true, 'lid-photo': true } };
    // the page left an extra out of its bill (or priced it from an older catalog)
    const stale = await json('POST', '/api/gifts', payload({ ...body, expectedAmount: cfg.price.amount + 10 }));
    assert.equal(stale.status, 409, stale.text);
    assert.deepEqual(stale.data, { error: 'price_changed', amount: right });
    // nothing was kept: the same photo can still go into the gift, at the total the page now shows
    const ok = await json('POST', '/api/gifts', payload({ ...body, expectedAmount: right }));
    assert.equal(ok.status, 201, ok.text);
    assert.equal(ok.data.payment.amount, right * 100);
    // a total that isn't whole rupees is a broken page, not a price
    const bad = await json('POST', '/api/gifts', payload({ expectedAmount: '199' }));
    assert.equal(bad.status, 400);
    assert.deepEqual(bad.data, { error: 'invalid', field: 'expectedAmount', reason: 'type' });
  });

  test('the gift meta (before the PIN) carries exterior flags only', async () => {
    const { status, data, text } = await json('GET', `/api/gifts/${full.id}`);
    assert.equal(status, 200);
    assert.deepEqual(data.exterior, { 'gold-foil-name': true, 'lid-photo': true });
    assert.equal(data.addOns, undefined);
    assert.ok(!text.includes('Chinu'), 'the pet name must not be in the meta');
    assert.ok(!text.includes('coffee'), 'the lid secret must not be in the meta');
    assert.ok(!text.includes('pet-name') && !text.includes('lid-secret') && !text.includes('foil-balloons'));
  });

  test('a gift without exterior extras has an empty exterior object', async () => {
    const plain = await makeGift({ addOns: { 'pet-name': 'Golu', 'rose-petals': true } });
    const { data, text } = await json('GET', `/api/gifts/${plain.id}`);
    assert.deepEqual(data.exterior, {});
    assert.ok(!text.includes('Golu'));
  });

  test('the unlock payload (after the PIN) includes the add-ons and their texts', async () => {
    const wrong = await json('POST', `/api/gifts/${full.id}/unlock`, { pin: '9999' });
    assert.equal(wrong.status, 401);
    assert.ok(!wrong.text.includes('Chinu'));
    const { status, data } = await json('POST', `/api/gifts/${full.id}/unlock`, { pin: '1234' });
    assert.equal(status, 200);
    assert.deepEqual(data.gift.addOns, { 'gold-foil-name': true, 'pet-name': 'Chinu', 'foil-balloons': true, 'lid-photo': true, 'lid-secret': secret });
    assert.equal(data.gift.photos.length, 1);
  });

  test('the lid photo without a photo is refused before any order is made', async () => {
    const { status, data } = await json('POST', '/api/gifts', payload({ addOns: { 'lid-photo': true } }));
    assert.equal(status, 400);
    assert.deepEqual(data, { error: 'invalid', field: 'addOns.lid-photo', reason: 'requires_photo' });
  });

  test('an unknown add-on and a wrong value type are refused', async () => {
    const unknown = await json('POST', '/api/gifts', payload({ addOns: { 'glitter-bomb': true } }));
    assert.equal(unknown.status, 400);
    assert.deepEqual(unknown.data, { error: 'invalid', field: 'addOns.glitter-bomb', reason: 'unknown' });
    const type = await json('POST', '/api/gifts', payload({ addOns: { 'cake-name': 'yes' } }));
    assert.equal(type.status, 400);
    assert.deepEqual(type.data, { error: 'invalid', field: 'addOns.cake-name', reason: 'type' });
    const long = await json('POST', '/api/gifts', payload({ addOns: { 'pet-name': 'x'.repeat(17) } }));
    assert.equal(long.status, 400);
    assert.deepEqual(long.data, { error: 'invalid', field: 'addOns.pet-name', reason: 'too_long' });
  });

  test('the link preview has no emoji', async () => {
    const res = await fetch(`${base}/g/${full.id}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    const og = html.match(/<meta property="og:(title|description)" content="[^"]*">/g) || [];
    assert.equal(og.length, 2);
    for (const tag of og) assert.ok(!EMOJI.test(tag), tag);
    assert.ok(og[0].includes('Ananya Sharma'));
  });
});
