/**
 * The photo scene with 1 to 8 photos, on phones (upright and sideways), in a half-width window and on a
 * desktop: every photo and dot is there, a swipe and a dot move it, hard flicks skip no photo, the continue
 * button comes once every photo has been seen and ends the scene, and nothing overlaps or leaves the screen.
 *
 *   node tests/photos.mjs [--out <dir for screenshots>]
 *
 * It starts its own copy of the app: no server and no keys needed. About a minute.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { startApp } from './compliance/helpers/app.mjs';

const OUT = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : new URL('./output/photos', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const SCREENS = [
  ['phone', 390, 844, true], ['small-phone', 320, 568, true], ['sideways', 667, 375, true],
  ['small-sideways', 568, 320, true], ['half-window', 592, 490, false], ['desktop', 1440, 900, false],
];
const jobs = SCREENS.flatMap(([name, width, height, touch]) => [
  ...(/^(phone|desktop)$/.test(name) ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 5, 8]).map((n) => ({ name, width, height, touch, n, lang: 'en' })),
  { name, width, height, touch, n: 8, lang: 'hi' },
]);
jobs.push({ name: 'untouched', width: 390, height: 844, touch: true, n: 8, lang: 'en', watch: true });
// Even numbers of photos: moving two at a time would never reach half of them.
for (const n of [4, 6, 8]) jobs.push({ name: 'flicked', width: n === 6 ? 320 : 390, height: n === 6 ? 568 : 844, touch: true, n, lang: 'en', flicks: true });

const app = await startApp();
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
let failed = 0;

const box = (page, sel) => page.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; });
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.x, b.x) > 1 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 1;
const current = (page) => page.locator('.mm-dot').evaluateAll((dots) => dots.findIndex((d) => d.getAttribute('aria-current') === 'true'));

/** Press where the button is, as a finger does. (Playwright's own click() may scroll the scene to reach it.) */
async function press(page, sel, { touch }, i = 0) {
  const r = await page.locator(sel).nth(i).evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  if (touch) await page.touchscreen.tap(r.x, r.y);
  else await page.mouse.click(r.x, r.y);
}

/** `px` in `ms`: the default is an ordinary swipe, 160 in 66 a hard flick. */
async function swipeLeft(page, cdp, { touch }, px = 108, ms = 96) {
  const r = await box(page, '.mm-reel');
  const y = r.y + r.h * 0.55;
  const x0 = r.x + r.w / 2 + 50;
  if (!touch) {
    await page.mouse.move(x0, y);
    await page.mouse.down();
    await page.mouse.move(x0 - 110, y, { steps: 6 });
    await page.mouse.up();
    return;
  }
  const t0 = Date.now(); // the events carry their own times, so a busy computer can't slow the finger down
  const touchAt = (type, i) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: (t0 + (ms * i) / 6) / 1000, touchPoints: type === 'touchEnd' ? [] : [{ x: x0 - (px * i) / 6, y }] });
  await touchAt('touchStart', 0);
  for (let i = 1; i <= 6; i++) { await touchAt('touchMove', i); await page.waitForTimeout(ms / 6); }
  await touchAt('touchEnd', 6);
}

async function run(job) {
  const { name, width, height, touch, n, lang, watch, flicks } = job;
  const label = `${name} ${width}x${height}, ${n} photo${n === 1 ? '' : 's'}, ${lang}`;
  const problems = [];
  const expect = (ok, what) => { if (!ok) problems.push(what); };
  const context = await browser.newContext({ viewport: { width, height }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  const cdp = await context.newCDPSession(page);
  try {
    await page.goto(`${app.base}/dev/film.html?autostart=1&scene=memories&only=1&photos=${n}&lang=${lang}`);
    await page.waitForSelector('.mm-reel');
    const t0 = Date.now();
    expect((await page.$$('.mm-unit')).length === n, `${(await page.$$('.mm-unit')).length} photos hang on the wire`);
    expect((await page.$$('.mm-dot')).length === (n > 1 ? n : 0), 'one dot per photo (none for a single one)');
    await page.waitForFunction((k) => document.querySelectorAll('.mm-photo.is-loaded').length === k, n, { timeout: 10000 });
    if (flicks) {
      await page.waitForTimeout(1200);
      for (let i = 0; i < n; i++) {
        const from = await current(page);
        await swipeLeft(page, cdp, job, 160, 66);
        await page.waitForTimeout(150);
        const to = await current(page);
        expect(to === (from + 1) % n, `a hard flick went from photo ${from + 1} to ${to + 1}`);
      }
    } else if (!watch) {
      if (n > 1) {
        await page.waitForTimeout(1200);
        await swipeLeft(page, cdp, job);
        await page.waitForTimeout(500);
        expect(await current(page) >= 1, 'a swipe moves to the next photo');
        await press(page, '.mm-dot', job, n - 1);
        await page.waitForTimeout(300);
        expect(await current(page) === n - 1, 'the last dot goes to the last photo');
        expect(await page.$('.film-cta') === null || n === 2, 'the button waits until every photo has been seen');
        for (let i = 0; i < n; i++) { await press(page, '.mm-dot', job, i); await page.waitForTimeout(260); } // the dots move as the long one passes
      }
    }
    await page.waitForSelector('.film-cta', { timeout: watch ? 40000 : 6000 });
    if (watch) expect(Date.now() - t0 < 27000, `the button took ${Math.round((Date.now() - t0) / 1000)} s without a touch`);
    await page.waitForTimeout(700);
    const cta = await box(page, '.film-cta');
    const parts = { cta, title: await box(page, '.mm-title') };
    if (n > 1) {
      const dots = await page.locator('.mm-dot__pip').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; }));
      parts.dots = { x: Math.min(...dots.map((d) => d.x)), y: Math.min(...dots.map((d) => d.y)), r: Math.max(...dots.map((d) => d.r)), b: Math.max(...dots.map((d) => d.b)) };
      expect(new Set(dots.map((d) => Math.round((d.y + d.b) / 2))).size === 1, 'the dots are in one row');
    }
    // The photo in the middle, by its paper frame (the wire and shadows may run under other things).
    parts.photo = await page.evaluate(() => {
      const mid = [...document.querySelectorAll('.mm-frame')].map((el) => el.getBoundingClientRect()).sort((a, b) => Math.abs(a.left + a.width / 2 - innerWidth / 2) - Math.abs(b.left + b.width / 2 - innerWidth / 2))[0];
      return { x: mid.left + 8, y: mid.top + 8, r: mid.right - 8, b: mid.bottom - 8 }; // it hangs tilted: its box is bigger than the paper
    });
    const names = Object.keys(parts);
    for (const [i, a] of names.entries()) {
      const p = parts[a];
      expect(p.x >= -1 && p.y >= -1 && p.r <= width + 1 && p.b <= height + 1, `${a} leaves the screen (${[p.x, p.y, p.r, p.b].map(Math.round)})`);
      for (const b of names.slice(i + 1)) expect(!overlap(p, parts[b]), `${a} overlaps ${b}`);
    }
    if (!flicks && (n === 1 || n === 8)) await page.screenshot({ path: `${OUT}/${name}-${n}-${lang}${watch ? '-auto' : ''}.png` });
    await press(page, '.film-cta', job);
    await page.waitForFunction(() => window.__film.player && document.querySelector('.film')?.dataset.scene === 'ended', null, { timeout: 6000 });
  } catch (err) {
    problems.push(String(err.message).split('\n')[0]);
    await page.screenshot({ path: `${OUT}/FAIL-${name}-${n}-${lang}.png` }).catch(() => {});
  }
  await context.close();
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${label}${problems.length ? `: ${problems.join('; ')}` : ''}`);
}

// Slowest first (the one nobody touches), a few at a time.
const queue = [...jobs].reverse();
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) await run(queue.shift()); }));
await browser.close();
await app.close();
console.log(failed ? `\n${failed} of ${jobs.length} failed` : `\nall ${jobs.length} ok; screenshots in ${OUT}`);
process.exitCode = failed ? 1 : 0;
