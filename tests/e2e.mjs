/**
 * End-to-end: builder -> photos upload -> letter -> PIN -> crafting -> preview lock -> film start
 * -> (demo) checkout -> share sheet -> recipient page (lock -> gate -> film).
 *
 * node tests/e2e.mjs --base http://localhost:3000 --lang en|hi [--mobile] --out <dir> [--skipfilm] [--gl mid]
 *   --gl low|mid|high  force the 3D box world (headless Chrome renders WebGL in software, which the app
 *                      otherwise sends to the classic screens); --gl off forces the classic ones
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
const tag = `${MOBILE ? 'm' : 'd'}-${LANG}`;

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctxOpts = MOBILE
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36' }
  : { viewport: { width: 1440, height: 900 } };
const GL = ['off', 'low', 'mid', 'high'].includes(args.gl) ? args.gl : '';
const glInit = (ctx) => (GL ? ctx.addInitScript((v) => { try { localStorage.setItem('bd.gl', v); } catch { /* ignore */ } }, GL) : null);
const context = await browser.newContext(ctxOpts);
await glInit(context);
const page = await context.newPage();
const logs = [];
page.on('crash', () => console.log('!! page crash'));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const shot = async (name, p = page) => { const f = path.join(OUT, `${tag}-${String(++n).padStart(2, '0')}-${name}.png`); await p.screenshot({ path: f }); console.log('shot', f); };
const step = async (label, fn) => {
  const t0 = Date.now();
  try { await fn(); console.log(`ok   ${label} (${Date.now() - t0}ms)`); }
  catch (e) { console.log(`FAIL ${label}: ${String(e.message).split('\n')[0]}`); logs.push(`[fail] ${label}`); }
};
// The CTA uses aria-disabled (it stays pressable to explain what's missing), which Playwright's
// page.click() treats as disabled, so press it with the mouse.
const cta = async () => { await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur()); await sleep(250); const b = await (await page.waitForSelector('.es-cta')).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };

await page.goto(`${BASE}/?lang=${LANG}`, { waitUntil: 'load' });
const names = LANG === 'hi' ? ['अनन्या शर्मा', 'राहुल'] : ['Ananya Sharma', 'Rahul'];

await step('step1', async () => {
  await shot('s1-empty');
  await page.fill('.es-step .field:nth-of-type(1) input', names[0]);
  await page.fill('.es-step .field:nth-of-type(2) input', names[1]);
  await page.fill('.es-step .field:nth-of-type(3) input', '23');
  await shot('s1-filled');
  await cta();
  await page.waitForSelector('.cake-card');
});
await step('step2', async () => {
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
  await page.waitForSelector('.share', { timeout: 10000 });
  await sleep(600);
  await shot('share');
});
let giftUrl = '';
await step('read link', async () => {
  giftUrl = await page.evaluate(() => JSON.parse(localStorage.getItem('bd.order.v1')).url);
  console.log('gift url', giftUrl);
  await page.click('.modal-close');
  await sleep(500);
  await shot('not-sent-interceptor');
  await page.keyboard.press('Escape');
  await sleep(500);
  await shot('sealed');
});
if (giftUrl) {
  const ctx2 = await browser.newContext(ctxOpts);
  await glInit(ctx2);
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
console.log('--- logs ---');
console.log(logs.join('\n') || '(none)');
await browser.close();
