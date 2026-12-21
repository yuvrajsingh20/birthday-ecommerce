/**
 * Plays the whole gift film like a viewer would and screenshots every scene.
 *
 * node tests/film-walk.mjs --url "http://localhost:3000/dev/film.html?autostart=1&lang=en&preview=1" --out <dir> [--mobile] [--reduced] [--prefix p-]
 *
 * Works on the dev harness. Prints per-scene timings, the scene order, and console errors.
 * For the Christmas film add &occasion=christmas (and &tree=classic|rose|snow) to the url.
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
const OUT = args.out || new URL('./output/film', import.meta.url).pathname;
const MOBILE = args.mobile === 'true';
const PREFIX = args.prefix || (MOBILE ? 'm-' : 'd-');
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  headless: true,
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const context = await browser.newContext(MOBILE
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: args.reduced === 'true' ? 'reduce' : 'no-preference' }
  : { viewport: { width: 1440, height: 900 }, reducedMotion: args.reduced === 'true' ? 'reduce' : 'no-preference' });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text().slice(0, 300)}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let shotN = 0;
const shot = async (name) => { const f = path.join(OUT, `${PREFIX}${String(++shotN).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); };

async function visible(sel) {
  const el = await page.$(sel);
  if (!el) return null;
  const box = await el.boundingBox();
  if (!box || box.width < 2 || box.height < 2) return null;
  const vis = await el.evaluate((n) => { const cs = getComputedStyle(n); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; });
  return vis ? box : null;
}
async function clickBox(b) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
async function clickIfVisible(sel) { const b = await visible(sel); if (b) { await clickBox(b); return true; } return false; }
async function waitVisible(sel, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await visible(sel)) return true; await sleep(250); }
  return false;
}
const scene = () => page.evaluate(() => document.querySelector('.film') && document.querySelector('.film').dataset.scene).catch(() => null);

/** Generic advance: press the CTA pill or the tap hint if one is showing. */
async function advanceGeneric() {
  if (await clickIfVisible('.film-cta')) return true;
  if (await visible('.film-tap')) { await page.mouse.click(Math.round((MOBILE ? 390 : 1440) / 2), Math.round((MOBILE ? 844 : 900) * 0.55)); return true; }
  return false;
}

const actions = {
  async archery() {
    await sleep(1500);
    await shot('archery-ready');
    const bow = await visible('.archery__bow');
    if (bow) {
      // Pull away from the heart (down-left) and release.
      const c = { x: bow.x + bow.width / 2, y: bow.y + bow.height / 2 };
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      for (let i = 1; i <= 15; i++) { await page.mouse.move(c.x - 6 * i, c.y + 5 * i); await sleep(25); }
      await shot('archery-pull');
      await page.mouse.up();
    }
    await sleep(2600);
    await shot('archery-title');
  },
  /** Christmas: launch the star, watch the Merry Christmas card, then the tree lights. */
  async xtree() {
    await waitVisible('.xt-star', 8000);
    await sleep(500);
    await shot('xtree-wait');
    const star = await visible('.xt-star');
    if (star) await clickBox(star);
    await sleep(1800);
    await shot('xtree-rise');
    await sleep(2600);
    await shot('xtree-lighting');
    await sleep(4500);
    await shot('xtree-lit');
    if (await visible('.film-cta')) await advanceGeneric();
  },
  async xgreet() {
    await sleep(1800);
    await shot('xgreet');
    await waitVisible('.film-cta', 9000);
    await advanceGeneric();
  },
  async xsanta() {
    await sleep(1800);
    await shot('xsanta');
    for (let i = 0; i < 8; i++) {
      const gifts = page.locator('.xs-cell:not(.is-open) .xs-gift-btn:not(:disabled)');
      if (!(await gifts.count())) break;
      await gifts.first().click({ force: true }).catch(() => {});
      await sleep(450);
      if (i === 0) await shot('xsanta-gift');
    }
    await waitVisible('.film-cta', 9000);
    await shot('xsanta-notes');
    await advanceGeneric();
  },
  async tree() {
    await sleep(4500);
    await shot('tree-bloom');
    await waitVisible('.film-tap', 9000);
    await advanceGeneric();
  },
  /** Christmas: pour icing, light candles, open Santa’s gifts, then cut. */
  async plumCake() {
    if (await waitVisible('.xc-candle', 4000)) {
      await sleep(900);
      await shot('cake-unlit');
      const candles = page.locator('.xc-candle');
      await candles.nth(0).click();
      await sleep(400);
      const lit = await page.locator('.xc-candle.is-lit').count();
      if (lit !== 1) logs.push(`[walk] first candle tap lit ${lit} candles`);
      await shot('cake-one-lit');
      await candles.nth(1).click();
      await sleep(500);
      await shot('cake-lit');
      await waitVisible('.xc-action--tap', 6000);
      await page.locator('.xc-action--tap').click();
      await sleep(900);
      await shot('cake-blown');
      await sleep(2600);
      await shot('cake-served');
      return;
    }
    if (!await waitVisible('.ck-stage.is-holdable', 9000)) return;
    const hit = await visible('.ck-hit');
    const c = { x: hit.x + hit.width / 2, y: hit.y + hit.height * 0.7 };
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await sleep(700);
    await shot('cake-pour');
    await waitVisible('.ck-stage.is-lighting', 9000);
    await page.mouse.up();
    await sleep(300);
    if (await page.locator('.ck-candle.is-lit').count()) logs.push('[walk] letting go of the jug lit a candle');
    const row = await Promise.all((await page.$$('.ck-candle')).map((el) => el.boundingBox()));
    await page.mouse.move(row[0].x - 8, row[2].y + 20);
    await page.mouse.down();
    await page.mouse.move(row[4].x + row[4].width + 8, row[2].y + 20, { steps: 4 });
    await page.mouse.up();
    await sleep(600);
    await shot('cake-lit');
    await waitVisible('.ck-santa__sled', 9000);
    await sleep(700);
    await shot('cake-santa');
    const gifts = await page.locator('.ck-santa__cell').count();
    if (gifts) await waitVisible(`.ck-santa__cell:nth-child(${gifts}) .is-ready`, 9000); // all have landed
    for (let i = 0; i < gifts; i++) {
      await clickBox(await page.locator('.ck-santa__cell').nth(i).boundingBox());
      await sleep(700);
      if (i === 0) await shot('cake-santa-gift');
    }
    if (gifts) {
      await waitVisible('.film-cta', 9000);
      await sleep(600);
      await shot('cake-santa-notes');
      const kept = await page.locator('.ck-note__text').allTextContents();
      if (kept.length !== gifts || kept.some((t) => !t.trim())) logs.push(`[walk] ${gifts} gifts but ${kept.length} notes on screen`);
      await advanceGeneric();
    }
    if (!await waitVisible('.ck-knife', 12000)) return;
    await sleep(400);
    await page.mouse.move(c.x, c.y - 50);
    await page.mouse.down();
    await page.mouse.move(c.x, c.y + 20, { steps: 5 });
    await page.mouse.up();
    await sleep(1900);
    await shot('cake-coin');
    await waitVisible('.film-tap', 9000);
    await shot('cake-slice');
    await advanceGeneric();
  },
  async cake() {
    if (await page.evaluate(() => document.querySelector('.film').dataset.occasion === 'christmas')) { await actions.plumCake(); return; }
    await sleep(2200);
    await shot('cake-built');
    // A tap before the cake is ready does nothing: go round again for any candle still unlit.
    for (let round = 0; round < 4; round++) {
      const candles = await page.$$('.ck-candle:not(.is-lit)');
      if (!candles.length) break;
      for (const c of candles) { const b = await c.boundingBox(); if (b) { await clickBox(b); await sleep(450); } }
    }
    await sleep(600);
    await shot('cake-lit');
    await sleep(2800);
    const hit = await visible('.ck-hit');
    if (hit) {
      await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
      await page.mouse.down();
      await sleep(700);
      await shot('cake-blowing');
      await sleep(900);
      await page.mouse.up();
    }
    await sleep(2200);
    await shot('cake-blown');
    const hit2 = await visible('.ck-hit');
    if (hit2) await clickBox(hit2);
    await sleep(2500);
    await shot('cake-slice');
    await waitVisible('.film-tap', 8000);
    await advanceGeneric();
  },
  async balloons() {
    await sleep(1600);
    await shot('balloons');
    let n = 0;
    while (n < 8) {
      const bs = await page.$$('.bl-balloon');
      let clicked = false;
      for (const b of bs) {
        const box = await b.boundingBox();
        if (box && box.width > 10) { await clickBox(box); clicked = true; break; }
      }
      if (!clicked) break;
      n++;
      await sleep(900);
      if (n === 1) await shot('balloons-reason');
    }
    await waitVisible('.film-cta', 8000);
    await shot('balloons-done');
    await advanceGeneric();
  },
  async memories() {
    await sleep(1800);
    await shot('memories');
    await waitVisible('.film-cta', 25000);
    await shot('memories-done');
    await advanceGeneric();
  },
  async letter() {
    await sleep(1800);
    await shot('letter-envelope');
    const btns = await page.$$('.scene--letter button');
    for (const b of btns) { const box = await b.boundingBox(); if (box && box.width > 40) { await clickBox(box); break; } }
    await sleep(2500);
    await shot('letter-opening');
    await waitVisible('.film-cta', 15000);
    await shot('letter-full');
    await advanceGeneric();
  },
  async video() {
    await sleep(1400);
    await shot('video-card');
    await sleep(2600);
    await shot('video-playing');
    // let it play to the end (the clips are 10-12s) unless it is long; Skip after 8s more
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) { if ((await scene()) !== 'video') return; await sleep(500); }
    await clickIfVisible('.vid-skip');
  },
  async fireworks() {
    await sleep(1200);
    const W = MOBILE ? 390 : 1440;
    const H = MOBILE ? 844 : 900;
    for (let i = 0; i < 6; i++) { await page.mouse.click(Math.round(W * (0.25 + 0.1 * i)), Math.round(H * (0.3 + 0.05 * (i % 3)))); await sleep(500); }
    await sleep(900);
    await shot('fireworks');
    await waitVisible('.film-cta', 15000);
    await shot('fireworks-done');
    await advanceGeneric();
  },
  async finale() {
    await sleep(1200);
    await shot('finale');
    await sleep(2600);
    await shot('finale-panel');
  },
};

await page.goto(args.url, { waitUntil: 'load' });
await sleep(800);
const order = [];
const timings = {};
let last = null;
const started = Date.now();
let stuckSince = Date.now();
while (Date.now() - started < 240000) {
  const s = await scene();
  if (!s) { await sleep(300); continue; }
  if (s !== last) {
    order.push(s);
    if (last) timings[last] = Date.now() - timings[last];
    timings[s] = Date.now();
    last = s;
    stuckSince = Date.now();
    if (s === 'ended') break;
    if (actions[s]) await actions[s]();
    if (s === 'finale') break;
    continue;
  }
  // same scene still showing: try a generic advance, give up after 40s
  if (Date.now() - stuckSince > 40000) { logs.push(`[walk] stuck in scene "${s}"`); await shot(`stuck-${s}`); break; }
  await advanceGeneric();
  await sleep(800);
}
if (last && typeof timings[last] === 'number' && timings[last] > 1e12) timings[last] = Date.now() - timings[last];
console.log('order:', order.join(' -> '));
console.log('ms per scene:', JSON.stringify(timings));
console.log('--- logs ---');
console.log(logs.join('\n') || '(none)');
await browser.close();
