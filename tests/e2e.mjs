/**
 * End-to-end: builder -> photos upload -> letter -> PIN -> crafting -> preview lock -> film start
 * -> (demo) checkout -> /thank-you (popup) -> sealed page -> share sheet -> recipient page (lock -> gate -> film).
 *
 * node tests/e2e.mjs --base http://localhost:3000 --lang en|hi [--mobile] --out <dir> [--skipfilm] [--gacheck]
 *                    [--occasion christmas]
 *
 * --occasion christmas: the same journey for a Christmas surprise. It starts on /christmas (names and
 * a tree picked there), continues in /christmas/make, and checks that no screen says "birthday".
 *
 * --gacheck: for a server started with GA4_MEASUREMENT_ID set. Google's tag is replaced by a stub,
 * and every analytics call made during the run is checked for names, the letter, the PIN and the
 * gift id. Nothing is sent to Google.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const k = argv[i].slice(2);
  const v = argv[i + 1];
  if (v !== undefined && !v.startsWith('--')) { args[k] = v; i++; } else args[k] = 'true';
}
const BASE = args.base || 'http://localhost:3000';
const LANG = args.lang || 'en';
const MOBILE = args.mobile === 'true';
const OUT = args.out || new URL('./output/e2e', import.meta.url).pathname;
const SAMPLES = new URL('../public/dev/samples', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const tag = `${args.occasion === 'christmas' ? 'x' : ''}${MOBILE ? 'm' : 'd'}-${LANG}`;
const XMAS = args.occasion === 'christmas';
const ORDER_KEY = XMAS ? 'bd.order.xmas.v1' : 'bd.order.v1';
const GACHECK = args.gacheck === 'true';
const gaCalls = [];

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctxOpts = MOBILE
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' }
  : { viewport: { width: 1440, height: 900 } };
const context = await browser.newContext(ctxOpts);
const page = await context.newPage();
const logs = [];
/** Stub gtag.js and record every dataLayer push, so analytics can be inspected offline. */
async function instrument(context) {
  await context.route('https://www.googletagmanager.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await context.route('https://*.google-analytics.com/**', (r) => r.fulfill({ status: 204, body: '' }));
  await context.exposeBinding('__gaRecord', (_src, json) => gaCalls.push(json));
  await context.addInitScript(() => {
    const record = (args) => { try { window.__gaRecord(JSON.stringify(Array.from(args)) + ' @ ' + document.title); } catch { /* not ready */ } };
    let dl = [];
    Object.defineProperty(window, 'dataLayer', { configurable: true, get: () => dl, set: (v) => { dl = v; const push = dl.push.bind(dl); dl.push = (...a) => { for (const x of a) record(x); return push(...a); }; } });
  });
}
if (GACHECK) await instrument(context);
page.on('crash', () => console.log('!! page crash'));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
/** On the Christmas journey, no screen may mention a birthday. */
const birthdayWords = async (name, p) => {
  if (!XMAS) return;
  const hit = await p.evaluate(() => (`${document.title}\n${document.body.innerText}`.match(/.{0,30}(?:birthday|जन्मदिन|बर्थडे|🎂|🎈).{0,30}/i) || [])[0]);
  if (hit) logs.push(`[fail] "${name}" mentions a birthday: ${hit}`);
};
const shot = async (name, p = page) => { if (!(XMAS && name.startsWith('landing'))) await birthdayWords(name, p); const f = path.join(OUT, `${tag}-${String(++n).padStart(2, '0')}-${name}.png`); await p.screenshot({ path: f }); console.log('shot', f); };
const step = async (label, fn) => {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${label} (${Date.now() - t0}ms)`); }
  catch (e) { console.log(`FAIL ${label}: ${String(e.message).split('\n')[0]}`); logs.push(`[fail] ${label}`); }
};
// The CTA uses aria-disabled (it stays pressable to explain what's missing), which Playwright's
// page.click() treats as disabled, so press it with the mouse.
const cta = async () => { await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur()); await sleep(250); const b = await (await page.waitForSelector('.es-cta')).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };

await page.goto(`${BASE}${XMAS ? '/christmas' : '/birthday'}?lang=${LANG}`, { waitUntil: 'load' });
const names = LANG === 'hi' ? ['अनन्या शर्मा', 'राहुल'] : ['Ananya Sharma', 'Rahul'];

if (XMAS) await step('landing', async () => {
  await page.waitForSelector('#stage .xt-star', { timeout: 10000 });
  await sleep(1500);
  await shot('landing');
  await page.fill('#f-to', names[0]);
  await page.fill('#f-from', names[1]);
  await page.click('input[name="look"][value="rose"]', { force: true });
  await sleep(1800);
  await shot('landing-filled');
  await page.click('#make button[type=submit]');
  await page.waitForURL((u) => u.pathname === '/christmas/make', { timeout: 10000 });
  if (/ananya|rahul|%E0/i.test(page.url())) throw new Error(`a name is in the address: ${page.url()}`);
  // Names and tree are done: it opens on the words. Going back shows what was picked.
  await page.waitForSelector('.reason-row');
  for (const sel of ['.cake-card.is-selected[data-tree="rose"]', '.es-step .field']) {
    const back = MOBILE ? '.es-pb' : '.es-foot .btn-secondary';
    await page.click(back);
    await page.waitForSelector(sel);
    await sleep(400);
    await shot(sel.startsWith('.cake') ? 's2' : 's1');
  }
  if (await page.$('.age-field')) throw new Error('the Christmas builder asks for an age');
  const kept = await page.evaluate(() => [...document.querySelectorAll('.es-step .field-input')].map((e) => e.value));
  if (kept[0] !== names[0] || kept[1] !== names[1]) throw new Error(`names were lost: ${kept.join(', ')}`);
  await cta();
  await page.waitForSelector('.cake-card');
  await cta();
  await page.waitForSelector('.reason-row');
});
if (!XMAS) await step('step1', async () => {
  await shot('s1-empty');
  await page.fill('.es-step .field:nth-of-type(1) input', names[0]);
  await page.fill('.es-step .field:nth-of-type(2) input', names[1]);
  await page.fill('.es-step .field:nth-of-type(3) input', '23');
  await shot('s1-filled');
  await cta();
  await page.waitForSelector('.cake-card');
});
if (!XMAS) await step('step2', async () => {
  await page.click('.cake-card[data-cake="strawberry"]');
  await shot('s2');
  await cta();
  await page.waitForSelector('.reason-row');
});
await step('step3', async () => {
  const chips = await page.$$('.chip');
  for (const c of chips.slice(0, 3)) { await c.click(); await sleep(120); }
  await page.fill('.reason-row[data-row="3"] input', LANG === 'hi' ? 'तुम्हारे बिना हर प्लान अधूरा है' : 'Every plan is better with you');
  await shot('s3');
  await cta();
  await page.waitForSelector('.photo-zone');
});
await step('step4 upload', async () => {
  await page.setInputFiles('input[type=file]', [1, 2, 3].map((i) => `${SAMPLES}/photo-${i}.jpg`));
  await sleep(300);
  await shot('s4-uploading');
  await page.waitForFunction(() => window.__builder.state.photos.items.length === 3 && window.__builder.state.photos.items.every((i) => i.status === 'done'), null, { timeout: 20000 });
  const caps = await page.$$('.photo-caption');
  await caps[0].fill(LANG === 'hi' ? 'गोवा, 2023' : 'Goa, 2023');
  await caps[1].fill(LANG === 'hi' ? 'दिवाली की रात' : 'Diwali night');
  await shot('s4-done');
  await cta();
  await page.waitForSelector('.field-textarea');
});
await step('step5', async () => {
  await page.click('.starter-grid .chip');
  await sleep(200);
  await shot('s5');
  await cta();
  await page.waitForSelector('.pin-input');
});
await step('step6', async () => {
  await shot('s6-empty');
  await cta();
  await sleep(300);
  await shot('s6-error');
  await page.focus('.pin-input');
  await page.keyboard.type('1234');
  await page.fill('.es-step .field:nth-of-type(2) input, .es-step > .field input.field-input', LANG === 'hi' ? 'हमारा गाना' : 'our song').catch(() => {});
  await shot('s6-filled');
  await cta();
});
await step('crafting', async () => {
  await page.waitForSelector('.craft', { timeout: 5000 });
  await sleep(1500);
  await shot('crafting');
});
await step('preview lock', async () => {
  await page.waitForSelector('.lock', { timeout: 12000 });
  await sleep(500);
  await shot('lock');
  await page.focus('.lock__input');
  await page.keyboard.type('1111');
  await sleep(900);
  await shot('lock-wrong');
  await page.keyboard.type('1234');
  await page.waitForSelector('.film', { timeout: 8000 });
  await sleep(2000);
  await shot('film-start');
});
await step('checkout (demo)', async () => {
  await page.evaluate(() => { window.__builder.state.player && window.__builder.state.player.destroy(); window.__builder.state.player = null; });
  await sleep(400);
  await page.evaluate(() => { window.__builder.checkout(); });
  await page.waitForSelector('.pay-modal', { timeout: 5000 });
  await sleep(400);
  await shot('paywall');
  await page.fill('.pay-input input[type=tel]', '12345');
  await page.click('.pay-btn');
  await sleep(300);
  await shot('paywall-phone-error');
  await page.fill('.pay-input input[type=tel]', '9876543210');
  await page.click('.pay-btn');
  await page.waitForURL((u) => u.pathname.replace(/\/+$/, '') === '/thank-you', { timeout: 15000 });
  await page.waitForSelector('.thanks', { timeout: 10000 });
  await sleep(600);
  await shot('thanks');
});
let giftUrl = '';
await step('read link', async () => {
  giftUrl = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).url, ORDER_KEY);
  console.log('gift url', giftUrl);
  // Conversion URL for Meta ads; only the small thank-you popup is open, with this gift's link and PIN.
  if (!page.url().includes('/thank-you')) throw new Error(`expected /thank-you after paying, got ${page.url()}`);
  if ((await page.$$('.modal-root')).length !== 1 || await page.$('.share')) throw new Error('more than the thank-you popup opened after paying');
  const shown = (await page.textContent('.thanks-url')).trim();
  if (!giftUrl.endsWith(shown)) throw new Error(`popup shows "${shown}", order has "${giftUrl}"`);
  if (!(await page.textContent('.thanks-pin')).includes('1234')) throw new Error('PIN missing from the thank-you popup');
  // Done just closes it (no "not sent" reminder): the sealed page is left on /thank-you.
  await page.click('.thanks-done');
  await sleep(500);
  if (await page.$('.modal-root')) throw new Error('something opened after Done');
  await shot('sealed');
  // "Share options" still opens the full share sheet; closing it unshared shows the reminder once.
  await page.click('.sealed-actions .btn-primary');
  await page.waitForSelector('.share', { timeout: 5000 });
  await sleep(600);
  await shot('share');
  await page.click('.share .modal-close');
  await page.waitForSelector('.notsent', { timeout: 5000 });
  await sleep(400);
  await shot('not-sent-interceptor');
  await page.keyboard.press('Escape');
  await sleep(500);
});
if (giftUrl) {
  const ctx2 = await browser.newContext(ctxOpts);
  if (GACHECK) await instrument(ctx2);
  const p2 = await ctx2.newPage();
  p2.on('pageerror', (e) => logs.push(`[recipient pageerror] ${e.message}`));
  p2.on('console', (m) => { if (m.type() === 'error') logs.push(`[recipient console.error] ${m.text()}`); });
  await step('recipient lock', async () => {
    await p2.goto(giftUrl, { waitUntil: 'load' });
    await p2.waitForSelector('.lock', { timeout: 8000 });
    await sleep(400);
    await shot('recipient-lock', p2);
    await p2.focus('.lock__input');
    await p2.keyboard.type('9999');
    await sleep(1200);
    await shot('recipient-wrong', p2);
    await p2.keyboard.type('1234');
    await p2.waitForSelector('.gate', { timeout: 8000 });
    await sleep(900);
    await shot('recipient-gate', p2);
    await p2.click('.gate__cta');
    await p2.waitForSelector('.film', { timeout: 8000 });
    await sleep(2500);
    await shot('recipient-film', p2);
  });
  await ctx2.close();
}
if (GACHECK) {
  // The analytics calls must not contain anything the sender typed, nor the gift link.
  const giftId = (giftUrl.match(/\/g\/([A-Za-z0-9]+)/) || [])[1] || '';
  const forbidden = [...names, ...names.map((n) => n.split(' ')[0]), '1234', giftId].filter(Boolean);
  // Digits (the PIN) must not appear as a whole number; text must not appear anywhere.
  const hit = (c, f) => (/^\d+$/.test(f) ? new RegExp(`(?<!\\d)${f}(?!\\d)`).test(c) : c.includes(f));
  const leaks = gaCalls.filter((c) => forbidden.some((f) => hit(c.split(' @ ')[0], f)));
  const events = [...new Set(gaCalls.map((c) => { const a = JSON.parse(c.split(' @ ')[0]); return a[0] === 'event' ? a[1] : a[0]; }))];
  console.log(`analytics calls: ${gaCalls.length}; events: ${events.join(', ')}`);
  if (!gaCalls.length) console.log('FAIL analytics: no calls recorded (is GA4_MEASUREMENT_ID set on the server?)');
  else if (leaks.length) { console.log('FAIL analytics leaked personal data:'); for (const l of leaks) console.log('  ' + l.slice(0, 300)); }
  else console.log('ok   analytics: no names, PIN or gift id in any call');
}
console.log('--- logs ---');
console.log(logs.join('\n') || '(none)');
await browser.close();
