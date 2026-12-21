/**
 * The Christmas layer in the browser code: every screen gets Christmas words (in both languages),
 * the browser and the server agree on trees and names, and a birthday order is sent and
 * fingerprinted exactly as before (checkout.js compares fingerprints so nobody is charged twice).
 * node --test tests/unit/occasion.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as server from '../../server/occasion.js';
import * as browser from '../../public/js/core/occasion.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const strings = async (file) => (await import(pathToFileURL(path.join(ROOT, 'public/js/i18n', file)).href)).default;

const shared = { en: {}, hi: {} };
const christmas = { en: {}, hi: {} };
for (const f of ['builder.js', 'film.js', 'scenes/cake.js', 'scenes/memories.js', 'scenes/letter.js', 'scenes/video.js', 'scenes/finale.js']) {
  const s = await strings(f);
  for (const l of ['en', 'hi']) Object.assign(shared[l], s[l]);
}
for (const f of ['christmas.js', 'christmas-builder.js', 'scenes/xtree.js']) {
  const s = await strings(f);
  for (const l of ['en', 'hi']) Object.assign(christmas[l], s[l]);
}
const SAMPLE = { n: 2, total: 5, name: '{name}', from: '{from}', days: 90, age: 7, price: 99, off: 20, url: '{url}', tree: '{tree}' };
const say = (v) => String(typeof v === 'function' ? v(SAMPLE) : v);
const BIRTHDAY = /birthday|जन्मदिन|बर्थडे|balloon|गुब्बार|🎂|🎈/i;
/** Shared strings that only a birthday gift ever shows. */
const BIRTHDAY_ONLY = new Set(['craft.cake', 'craft.candlesAge', 'craft.balloons', 'cake.hitBlow']);

test('every shared line about birthdays or balloons has a Christmas version, in both languages', () => {
  for (const lang of ['en', 'hi']) {
    const missing = Object.keys(shared[lang]).filter((k) => BIRTHDAY.test(say(shared[lang][k])) && !BIRTHDAY_ONLY.has(k) && !(`${k}@christmas` in christmas[lang]));
    assert.deepEqual(missing, [], lang);
  }
});

test('Christmas lines replace real ones, exist in both languages, and never mention a birthday', () => {
  assert.deepEqual(Object.keys(christmas.en).sort(), Object.keys(christmas.hi).sort());
  const vars = (v) => [...new Set(typeof v === 'function' ? [] : String(v).match(/\{\w+\}/g) || [])].sort();
  for (const lang of ['en', 'hi']) {
    for (const [key, v] of Object.entries(christmas[lang])) {
      assert.ok(!BIRTHDAY.test(say(v)), `${lang} ${key}: ${say(v)}`);
      const [base, occasion] = key.split('@');
      if (!occasion) continue;
      assert.ok(base in shared.en, `${key} replaces nothing`);
      for (const name of vars(v)) assert.ok(vars(shared.en[base]).includes(name), `${lang} ${key}: ${name} is never filled in`);
    }
  }
});

test('suggested lines fit the boxes they are put in', () => {
  const length = (s) => [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
  for (const lang of ['en', 'hi']) {
    for (let i = 1; i <= 6; i++) assert.ok(length(christmas[lang][`s3.chip${i}@christmas`]) <= 50, `${lang} chip ${i}`);
    for (let i = 1; i <= 2; i++) assert.ok(length(christmas[lang][`s5.starter${i}@christmas`]) <= 500, `${lang} starter ${i}`);
  }
});

test('the browser and the server agree on the trees and on how to shorten a name', () => {
  assert.deepEqual([...server.TREES].sort(), [...browser.TREES].sort());
  assert.deepEqual([...server.WHOLE_NAME_WORDS], [...browser.WHOLE_NAME_WORDS]);
  for (const [full, short] of [
    ['Ananya Sharma', 'Ananya'], ['Maa and Papa', 'Maa and Papa'], ['Priya & Rohit', 'Priya & Rohit'], ['The Sharmas', 'The Sharmas'],
    ['Mummy Papa', 'Mummy Papa'], ['मम्मी पापा', 'मम्मी पापा'], ['Priya Didi', 'Priya Didi'], ['Mehta Sir', 'Mehta Sir'], ["Rao Ma'am", "Rao Ma'am"],
    ['Design Team', 'Design Team'], ['Our team', 'Our team'], ['Priya, Rohit', 'Priya, Rohit'], ['Sharma ji', 'Sharma ji'],
    ['Dr. Mehta', 'Dr. Mehta'], ['माँ और पापा', 'माँ और पापा'], ['श्रीमती वर्मा', 'श्रीमती वर्मा'], ['अनन्या शर्मा', 'अनन्या'],
    ['Andy', 'Andy'], ['Sandy Rao', 'Sandy'], ['Anand Rao', 'Anand'], ['Theo James', 'Theo'], ['Dior Shah', 'Dior'], ['Maya Nair', 'Maya'], ['Papa', 'Papa'], ['', ''],
  ]) {
    assert.equal(browser.giftName(full), short, full);
    assert.equal(server.shortName({ occasion: 'christmas', content: { recipient: full } }), short, full);
  }
  // Birthday gifts keep using the first word.
  assert.equal(server.shortName({ content: { recipient: 'Maa and Papa' } }), 'Maa');
});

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
    const load = (f) => import(${JSON.stringify(pathToFileURL(path.join(ROOT, 'public/js/')).href)} + f);
    const out = await (async () => { ${code} })();
    console.log(JSON.stringify(out));`;
  return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n').pop());
}
const DRAFT = { id: 'draft12345', recipient: ' Asha ', sender: 'Ravi', age: '27', cake: 'vanilla', reasons: ['You laugh', '', ' '], letter: 'Happy birthday to you', pinLength: 4, pin: '4821', hint: '', lang: 'en' };

test('a birthday order is sent exactly as before; a Christmas order adds only its occasion and tree', () => {
  const build = (extra) => `const { buildPayload } = await load('builder/checkout.js'); return JSON.stringify(buildPayload(${JSON.stringify({ ...DRAFT, ...extra })}, [{ id: 'p1', caption: 'Goa' }]));`;
  const birthday = onPage('/birthday', build({}));
  // Written out on purpose: the same keys, in the same order, as every order saved before Christmas.
  assert.equal(birthday, '{"recipient":"Asha","sender":"Ravi","age":27,"cake":"vanilla","reasons":["You laugh"],"photos":[{"uploadId":"p1","caption":"Goa","w":0,"h":0}],"letter":"Happy birthday to you","pinLength":4,"pin":"4821","hint":"","lang":"en","clientRef":"draft12345"}');
  const xmas = JSON.parse(onPage('/christmas/make', build({ age: '', cake: 'plum', occasion: 'christmas', tree: 'snow' })));
  assert.deepEqual(Object.keys(xmas), [...Object.keys(JSON.parse(birthday)), 'occasion', 'tree']);
  assert.equal(xmas.tree, 'snow');
});

test('a birthday gift and a Christmas gift can be in progress in the same browser', () => {
  const start = `const s = await load('core/store.js'); s.updateDraft({ recipient: 'Asha' }); s.saveNow(); s.setOrder({ giftId: 'gift123456', status: 'pending' });`;
  const b = onPage('/birthday', `${start} return { keys: [...kept.keys()].sort(), draft: s.getDraft() };`);
  assert.deepEqual(b.keys, ['bd.draft.v1', 'bd.order.v1']);
  assert.ok(!('occasion' in b.draft) && !('tree' in b.draft) && b.draft.cake === null);
  for (const page of ['/christmas', '/christmas/make', '/thank-you?occasion=christmas']) {
    const x = onPage(page, `${start} return { keys: [...kept.keys()].sort(), draft: s.getDraft(), empty: s.draftHasContent(s.emptyDraft()) };`);
    assert.deepEqual(x.keys, ['bd.draft.xmas.v1', 'bd.order.xmas.v1'], page);
    assert.equal(x.draft.occasion, 'christmas');
    assert.equal(x.draft.cake, 'plum');
    assert.equal(x.draft.tree, null);
    assert.equal(x.empty, false, 'a new Christmas draft is not "welcome back"');
  }
  // The invoice page is shared: it finds the order whichever gift it was for.
  const found = onPage('/invoice.html', `const s = await load('core/store.js'); localStorage.setItem('bd.order.v1', '{"giftId":"aaaaaaaa"}'); localStorage.setItem('bd.order.xmas.v1', '{"giftId":"bbbbbbbb","ownerKey":"k"}'); return [s.findOrder('bbbbbbbb'), s.findOrder('aaaaaaaa'), s.findOrder('cccccccc')];`);
  assert.deepEqual(found, [{ giftId: 'bbbbbbbb', ownerKey: 'k' }, { giftId: 'aaaaaaaa' }, null]);
});

test('a /christmas/make page brought back by the Back button never overwrites words written since', () => {
  const after = onPage('/christmas/make', `
    const s = await load('core/store.js');            // the page opens: no words yet
    s.updateDraft({ recipient: 'Asha', tree: 'rose' }); s.saveNow();
    const written = { ...JSON.parse(kept.get('bd.draft.xmas.v1')), letter: 'Written in the builder', pin: '4821', step: 6 };
    kept.set('bd.draft.xmas.v1', JSON.stringify(written)); // meanwhile, the builder saved the rest
    s.reloadDraft(); s.updateDraft({ tree: 'snow' }); s.saveNow();
    return JSON.parse(kept.get('bd.draft.xmas.v1'));`);
  assert.deepEqual([after.letter, after.pin, after.step, after.tree, after.recipient], ['Written in the builder', '4821', 6, 'snow', 'Asha']);
});

test('Christmas pages say Christmas words, birthday pages do not', () => {
  const read = `const i = await load('core/i18n.js'); const b = (await load('i18n/builder.js')).default; const x = (await load('i18n/christmas-builder.js')).default; i.register(b); i.register(x); return [i.t('s2.title'), i.t('nav.continue'), i.tIn('hi', 'share.headingAnon')];`;
  assert.deepEqual(onPage('/christmas/make?lang=en', read), ['Pick their tree', 'Continue', christmas.hi['share.headingAnon@christmas']]);
  assert.deepEqual(onPage('/birthday?lang=en', read), ['Pick their cake', 'Continue', shared.hi['share.headingAnon']]);
});
