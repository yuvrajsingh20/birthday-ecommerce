/**
 * The four cards in a real browser, the way a buyer and a recipient use them on a phone: every step of the maker, the
 * preview, demo payment, the link (with its PIN; an invitation has none), the first taps in it, and changing the card
 * afterwards. An invitation's poster is saved too, and its video is begun. Meanwhile each film plays through by itself
 * once, as it does in the maker's phone.
 *
 *   node tests/cards.mjs [apology series period wedding] [--out <dir for screenshots>]
 *
 * It starts its own copy of the app: no server and no keys needed. The cards run side by side: about a minute and a half.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { startApp } from './compliance/helpers/app.mjs';
import { CARDS, MAKERS } from './compliance/helpers/cards.mjs';

const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : new URL('./output/cards', import.meta.url).pathname;
const only = Object.keys(CARDS).filter((id) => argv.includes(id));
const SAMPLES = new URL('../public/dev/samples', import.meta.url).pathname;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] };
/** Instagram's own browser, which can't save a file. */
const IN_APP = 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android';
/** How many photos the buyer adds, and the longest a film may take to come round again. */
const PHOTOS = { apology: 3, series: 4, period: 3, wedding: 1 };
const FILM_MS = 110_000;
fs.mkdirSync(OUT, { recursive: true });

const app = await startApp();
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = 0;

/** A window of its own, with everything that goes wrong in it. */
async function visitor(who, troubles, more = {}) {
  const context = await browser.newContext({ ...PHONE, ...more });
  const page = await context.newPage();
  page.on('pageerror', (e) => troubles.push(`${who}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') troubles.push(`${who}: ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) troubles.push(`${who}: ${r.status()} ${r.url().replace(app.base, '')}`); });
  return { context, page };
}
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

/** The film by itself, until it begins again. Returns the scenes it showed. */
async function playThrough(id, page) {
  await page.goto(`${app.base}/dev/card.html?card=${id}&mode=preview&photos=${PHOTOS[id]}`);
  return page.evaluate(async (limit) => {
    const now = () => (document.querySelector('[data-scene]') || { dataset: {} }).dataset.scene || '';
    const seen = [];
    const t0 = performance.now();
    while (performance.now() - t0 < limit) {
      const scene = now();
      if (scene && scene !== seen[seen.length - 1]) {
        if (scene === seen[0] && seen.length > 1) return seen;
        seen.push(scene);
      }
      await new Promise((r) => { setTimeout(r, 60); });
    }
    throw new Error(`the film did not come round: ${seen.join(', ')}`);
  }, FILM_MS);
}

async function run(id) {
  const lines = [];
  const troubles = [];
  const step = async (what, fn) => {
    try {
      const more = await fn();
      lines.push(`ok   ${what}${more ? ` (${more})` : ''}`);
      return true;
    } catch (e) {
      failed += 1;
      lines.push(`FAIL ${what}: ${String(e.message).split('\n')[0]}`);
      await shot(`failed-${failed}`).catch(() => {});
      return false;
    }
  };
  const buyer = await visitor('maker', troubles);
  const { page } = buyer;
  const shot = (name, p = page) => p.screenshot({ path: path.join(OUT, `${id}-${name}.png`) });
  const draft = { v: 1, id: `draft${id}123456`.slice(0, 16), occasion: id, started: true, step: 1, recipient: 'Asha', sender: 'Ravi', age: '', reasons: [], photos: [], moments: [], wishes: [], lang: 'en', pinLength: 4, pin: '', hint: '', createdAt: Date.now(), updatedAt: Date.now(), ...CARDS[id] };
  await buyer.context.addInitScript(([k, d]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, d); }, [`bd.draft.${id}.v1`, JSON.stringify(draft)]);

  const film = visitor('film', troubles).then(async ({ context, page: own }) => {
    await step('the film plays through by itself and begins again', async () => (await playThrough(id, own)).join(' > '));
    await context.close();
  });

  let order = null;
  const bought = await step('every step of the maker leads to the preview', async () => {
    await page.goto(`${app.base}${MAKERS[id]}`);
    const titles = [];
    for (let at = 1; at <= 8; at++) {
      await page.waitForSelector('.rk-wz__foot .rk-btn:visible', { timeout: 10_000 });
      const title = await page.locator('.rk-wz__title:visible').first().innerText();
      if (titles.includes(title)) throw new Error(`step ${at} is the same as an earlier one: ${title}`);
      titles.push(title);
      const files = page.locator('.rk-wz__form:visible input[type=file]').first();
      if (await files.count() && !(await stored(page, `bd.draft.${id}.v1`)).photos.length) {
        await files.setInputFiles(Array.from({ length: PHOTOS[id] }, (_, i) => path.join(SAMPLES, `photo-${i + 1}.jpg`)));
        await page.waitForFunction(([k, n]) => { const { photos } = JSON.parse(localStorage.getItem(k)); return photos.length === n && photos.every((p) => p.id); }, [`bd.draft.${id}.v1`, PHOTOS[id]], { timeout: 15_000 });
      }
      await page.waitForTimeout(450); // a second click right after the first counts as a double tap
      const wide = await sideways(page);
      if (wide > 0) throw new Error(`step ${at} is ${wide} px too wide`);
      await shot(`step-${at}`);
      await page.click('.rk-wz__foot .rk-btn');
      await page.waitForFunction((t) => { const h1 = [...document.querySelectorAll('.rk-wz__title')].find((el) => el.offsetParent); return !h1 || h1.innerText !== t; }, title, { timeout: 5000 });
      if (await page.locator('[data-scene]').count()) return titles.length;
    }
    throw new Error('no preview after eight steps');
  }) && await step('demo payment, and the page with the link', async () => {
    await page.waitForTimeout(600);
    await shot('preview');
    if (id !== 'wedding') await page.waitForSelector('.rk-pv.is-ready', { timeout: FILM_MS });
    await page.locator('button', { hasText: /^\s*Pay ₹/ }).first().click();
    await page.waitForSelector('.pay-btn');
    await page.waitForTimeout(500);
    await page.fill('.pay-input input[type=tel]', '9876543210');
    await page.click('.pay-btn');
    await page.waitForURL(/\/thank-you/, { timeout: 15_000, waitUntil: 'commit' });
    await page.click('.thanks-done');
    order = await stored(page, `bd.order.${id}.v1`);
    await page.waitForTimeout(600);
    await shot('ready');
    if (id === 'wedding' ? order.pin : !/^\d{4}$/.test(order.pin)) throw new Error(`PIN "${order.pin}"`);
    await page.click('text=Share the link');
    const link = await page.locator('.share-url').innerText();
    if (order.url.replace(/^https?:\/\//, '') !== link) throw new Error(`the share sheet shows "${link}"`);
    const pins = await page.locator('.share-pin-value').allInnerTexts();
    if (pins.join() !== order.pin) throw new Error(`the share sheet shows the PIN "${pins}"`);
    await page.click('.share-ticket'); // copies the link: closing the sheet without that asks whether it was sent
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).shared, `bd.order.${id}.v1`);
    await shot('share');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.share-url', { state: 'detached' });
    return order.pin ? 'with its PIN' : 'without a PIN';
  });

  if (bought) await step('the recipient opens it and goes on', async () => {
    const guest = await visitor('link', troubles);
    await guest.page.goto(order.url);
    if (order.pin) {
      await guest.page.waitForSelector('.lock__input');
      await shot('lock', guest.page);
      await guest.page.focus('.lock__input');
      await guest.page.keyboard.type(order.pin);
    }
    await guest.page.waitForSelector('[data-scene]', { timeout: 15_000 });
    await guest.page.waitForTimeout(1500);
    await shot('link', guest.page);
    const first = await guest.page.getAttribute('[data-scene]', 'data-scene');
    // Press and keep pressing: some first scenes want to be held.
    const button = guest.page.locator('[data-scene] button:visible').first();
    const box = await button.boundingBox();
    await guest.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await guest.page.mouse.down();
    await guest.page.waitForTimeout(2600);
    await guest.page.mouse.up();
    await guest.page.waitForFunction((was) => document.querySelector('[data-scene]').dataset.scene !== was, first, { timeout: 15_000 });
    const next = await guest.page.getAttribute('[data-scene]', 'data-scene');
    await guest.context.close();
    return `${first} > ${next}`;
  });

  if (bought && id === 'wedding') await step('the poster and the video, from the page behind its link', async () => {
    const files = `${order.url}#files`;
    const inApp = await visitor('files in an app', troubles, { userAgent: IN_APP });
    await inApp.page.goto(files);
    await inApp.page.click('text=Copy the address', { timeout: 30_000 });
    const copied = await inApp.page.evaluate(() => navigator.clipboard.readText());
    if (copied !== files) throw new Error(`copied "${copied}"`);
    await inApp.context.close();

    const guest = await visitor('files', troubles);
    await guest.page.goto(files);
    const [poster] = await Promise.all([guest.page.waitForEvent('download', { timeout: 30_000 }), guest.page.click('.wm-part.is-poster .wm-acts button', { timeout: 30_000 })]);
    const size = fs.statSync(await poster.path()).size;
    if (!/\.jpg$/.test(poster.suggestedFilename()) || size < 100_000) throw new Error(`${poster.suggestedFilename()}, ${size} bytes`);
    await shot('files', guest.page);
    await guest.page.click('text=Make the video');
    await guest.page.waitForFunction(() => Number(document.querySelector('[role=progressbar]').getAttribute('aria-valuenow')) > 0, null, { timeout: 60_000 });
    await guest.page.click('text=Cancel');
    await guest.page.waitForSelector('text=Make the video');
    await guest.context.close();
    return `${poster.suggestedFilename()}, ${Math.round(size / 1024)} KB`;
  });

  if (bought) await step('changing it afterwards', async () => {
    const wedding = id === 'wedding';
    await page.click(`text=${wedding ? 'Change the details' : 'Add or change photos'}`);
    const save = page.locator('.rk-btn:visible', { hasText: 'Save changes' });
    await save.waitFor({ timeout: 10_000 });
    if (wedding) {
      await page.click('.wm-row__head:has-text("Day and place")');
      await page.getByLabel('Venue', { exact: false }).first().fill('City Palace');
    } else {
      await page.locator('[aria-label^="Remove"]:visible').first().click();
    }
    await page.waitForTimeout(450);
    await shot('change');
    await save.click();
    await page.locator('text=Share the link').waitFor({ timeout: 10_000 });
    const { card, photos } = app.readGift(order.giftId).content;
    if (wedding ? card.venue !== 'City Palace' : photos.length !== PHOTOS[id] - 1) throw new Error(`stored: ${card.venue || photos.length}`);
    return wedding ? 'a new venue' : 'one photo less';
  });

  await film;
  await buyer.context.close();
  await step('nothing went wrong on the way', () => { if (troubles.length) throw new Error([...new Set(troubles)].join(' | ')); });
  return lines;
}

const ids = only.length ? only : Object.keys(CARDS);
const results = await Promise.all(ids.map(run));
ids.forEach((id, i) => console.log(`\n${id}\n${results[i].join('\n')}`));
await browser.close();
await app.close();
console.log(failed ? `\n${failed} failure(s)` : '\nall checks passed');
process.exit(failed ? 1 : 0);
