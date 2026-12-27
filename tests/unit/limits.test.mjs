/**
 * The photo limit and the link life are written down twice: once for the server, once for the browser
 * (the server never imports browser files). These must say the same.
 * node --test tests/unit/limits.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.LINK_EXPIRY_DAYS = ''; // the default, whatever .env says
const { config } = await import('../../server/config.js');
const server = await import('../../server/link-life.js');
const browser = await import('../../public/js/core/limits.js');
const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('8 photos and 365 days, on the server and in the browser', () => {
  assert.equal(config.limits.photos, 8);
  assert.equal(browser.MAX_PHOTOS, 8);
  assert.equal(config.linkExpiryDays, 365);
  assert.equal(browser.LINK_DAYS, 365);
  assert.match(read('.env.example'), /^LINK_EXPIRY_DAYS=365$/m);
});

test('a mixtape recap holds 15 photos: one for each moment and 12 tracks', () => {
  assert.equal(config.limits.mixtapePhotos, 15);
  assert.equal(browser.MAX_MIXTAPE_PHOTOS, 15);
  assert.equal(config.limits.mixtapeMomentMax, 120);
});

test('the link life in words, the same on both sides', () => {
  for (const [days, en, hi] of [[365, '1 year', '1 साल'], [730, '2 years', '2 साल'], [90, '90 days', '90 दिन'], [400, '400 days', '400 दिन'], [1, '1 day', '1 दिन']]) {
    for (const { linkLife } of [server, browser]) {
      assert.equal(linkLife(days), en);
      assert.equal(linkLife(days, 'hi'), hi);
    }
  }
  assert.equal(server.linkLifeExact(365), '1 year (365 days)');
  assert.equal(server.linkLifeExact(60), '60 days');
});

test('a gift is described by its own dates, not by today\'s setting', () => {
  const DAY = 24 * 3600 * 1000;
  assert.equal(server.openDays({ activatedAt: 1000, expiresAt: 1000 + 90 * DAY }), 90);
  assert.equal(server.openDays({}), 365, 'no dates: the current setting');
});

test('the receipt email names the day the link closes in India, wherever the server runs', async () => {
  process.env.TZ = 'UTC'; // as on Vercel
  const { _test } = await import('../../server/mail.js');
  const paid = Date.UTC(2026, 11, 27, 19, 30); // 1 am on 28 December in India, still the 27th in UTC
  const text = (lang) => _test.buildPurchaseEmail({ id: 'g1', lang, recipient: 'Asha', activatedAt: paid, expiresAt: paid + 365 * 24 * 3600 * 1000 }).text;
  assert.match(text('en'), /stays open until 28 December 2027\. Then it closes, and the photos and messages are deleted\./);
  assert.match(text('hi'), /लिंक 28 दिसंबर 2027 तक खुला रहेगा। फिर यह बंद हो जाएगा, और तस्वीरें व संदेश डिलीट हो जाएँगे।/);
});

test('the receipt email never holds the PIN, and says where a recap\'s buyer finds it', async () => {
  const { _test } = await import('../../server/mail.js');
  const mail = (gift) => _test.buildPurchaseEmail({ id: 'g1', lang: 'en', recipient: 'Asha', ...gift });
  const recap = mail({ occasion: 'recap' });
  for (const body of [recap.text, recap.html]) {
    assert.match(body, /Open [^ ]*\/yearly-recap\/make in the browser you paid from: it shows the PIN/);
    assert.ok(!/PIN you chose/.test(body), 'a recap\'s PIN is made for the buyer');
  }
  assert.match(mail({ occasion: 'recap', lang: 'hi' }).text, /\/yearly-recap\/make खोलें: वहाँ PIN दिखेगा/);
  for (const gift of [{}, { occasion: 'christmas' }]) assert.match(mail(gift).text, /Tell them the PIN you chose when you made the gift\./);
  // What can still be changed there: a mixtape has captions, and no song.
  assert.match(recap.text, /you can still change the photos and the song there\./);
  const mixtape = mail({ occasion: 'mixtape' });
  assert.match(mixtape.subject, /📼$/);
  assert.match(mixtape.text, /Open [^ ]*\/mixtape-recap\/make in the browser you paid from: it shows the PIN, and you can still change the photos and the captions there\./);
  assert.match(mail({ occasion: 'mixtape', lang: 'hi' }).text, /\/mixtape-recap\/make खोलें: वहाँ PIN दिखेगा, और तस्वीरें व कैप्शन भी वहीं बदल सकते हैं।/);
});

test('nothing in the browser code sets its own photo limit', () => {
  for (const file of ['builder/main.js', 'builder/steps.js', 'builder/photos.js', 'core/store.js', 'film/scenes/memories.js']) {
    const code = read(`public/js/${file}`);
    assert.match(code, /import \{[^}]*\bMAX_PHOTOS\b[^}]*\} from '[./]+(core\/)?limits\.js'/, file);
    assert.ok(!/(photos?\w*(\.length)?\s*(>=|>|:|=)\s*|\bmax(:| =) )5\b/i.test(code), `${file} has a hard-coded 5`);
  }
});
