/**
 * Builds the images used by the public marketing pages, from the real product:
 *
 *   public/img/site/scene-*.webp       phone screenshots of the film (300w, 450w, 600w)
 *   public/img/site/og-default.jpg     1200x630 link preview for every marketing page
 *   public/img/site/logo-512.png       raster logo for Organization structured data
 *   public/img/site/apple-touch-icon.png
 *   public/img/site/manifest.json      sizes + srcsets read by server/site/layout.js
 *
 * Needs ffmpeg, Chrome/Chromium (CHROME_PATH or Playwright's) and the app running locally.
 *
 *   npm start                                   # or any local server with /dev/ enabled
 *   node tests/film-walk.mjs --mobile --url "http://localhost:3000/dev/film.html?autostart=1&lang=en" --out /tmp/walk
 *   node scripts/build-site-images.mjs --shots /tmp/walk --base http://localhost:3000
 *
 * The film-walk screenshots supply most scenes. Captured here: the photo scene, with the party-cat
 * pictures standing in for photos (the dev harness's sample photos are plain placeholders), the PIN
 * screen, the Christmas tree and the four cards.
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/img/site');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const SHOTS = arg('shots', '');
const BASE = arg('base', 'http://localhost:3000');
const BRAND = arg('brand', process.env.BRAND_NAME || 'Wishora');
if (!SHOTS || !fs.existsSync(SHOTS)) { console.error('Pass --shots <dir> with film-walk --mobile screenshots.'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'site-img-'));

/** scene image name -> [film-walk file, alt text, height in CSS px if it is not the whole screen] */
const SCENES = {
  'scene-archery': ['m-01-archery-ready.png', 'The opening scene: a pink heart and a bow, with the words "a little something, for you"'],
  'scene-tree': ['m-04-tree-bloom.png', 'A tree whose crown is a heart of tiny hearts, above "Happy Birthday, Ananya" and "23 looks lovely on you"'],
  'scene-cake': ['m-06-cake-lit.png', 'A chocolate birthday cake with lit number candles 2 and 3, and the words "All lit! Close your eyes and make a wish"'],
  'scene-balloons': ['m-11-balloons-reason.png', 'Four balloons on a night sky and a card reading "Reason No.1: Your laugh fixes my worst days"'],
  'scene-letter': ['m-17-letter-full.png', 'A handwritten-style letter on lined paper beginning "Dear Ananya," and signed "With all my love, Rahul"'],
  'scene-finale': ['m-20-finale.png', 'The finale: "Happy Birthday Ananya!" in large letters with confetti and a party cat in a hat'],
};

const sh = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/* ---- 1. the photo scene, with real pictures */
{
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.route('**/dev/samples/photo-*.jpg', async (route) => {
    const n = Number(/photo-(\d)/.exec(route.request().url())[1]);
    const file = path.join(ROOT, `public/img/cats/cat-${((n - 1) % 4) + 1}.webp`);
    await route.fulfill({ status: 200, contentType: 'image/webp', body: fs.readFileSync(file) });
  });
  await page.goto(`${BASE}/dev/film.html?scene=memories&only=1&autostart=1&photos=4&lang=en`, { waitUntil: 'load' });
  await page.waitForTimeout(5200);
  const file = path.join(TMP, 'memories.png');
  await page.screenshot({ path: file });
  SCENES['scene-memories'] = [file, 'Photos hanging from a string of fairy lights like polaroids, the middle one captioned "Goa, 2023"'];
  await ctx.close();
}

/* ---- 1b. the PIN screen a recipient sees (js/film/lock.js), cut in the gap under the PIN's boxes */
{
  const ctx = await browser.newContext(PHONE);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/demo?lang=en`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.gate');
  await page.evaluate(async () => {
    const { showLock } = await import('/js/film/lock.js');
    document.querySelector('.gate').remove();
    showLock({ names: { to: 'Ananya', toFirst: 'Ananya', from: 'Rahul', fromFirst: 'Rahul' }, hint: 'the day we met', verify: () => new Promise(() => {}) });
  });
  await page.waitForTimeout(1500);
  const [boxes, next] = await page.evaluate(() => ['.lock__cells', '.lock__msg'].map((sel) => document.querySelector(sel).getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  const height = Math.floor(next[0]);
  if (height - boxes[1] < 8) throw new Error('the PIN screen has no gap under its boxes any more: choose another place to cut it');
  const file = path.join(TMP, 'lock.png');
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: 390, height } });
  SCENES['scene-lock'] = [file, 'A gift locked with a PIN: a sealed envelope, "For Ananya", "Rahul locked this gift" and four boxes for the PIN', height];
  await ctx.close();
}

/* ---- 1c. the Christmas tree, once its star has lit it. With reduced motion the scene shows the end of its
   clip as a still; played, it can stop on an earlier frame, with the lower lights still off. */
{
  const ctx = await browser.newContext({ ...PHONE, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/dev/film.html?occasion=christmas&scene=xtree&only=1&autostart=1&lang=en`, { waitUntil: 'load' });
  const star = page.locator('.xt-star');
  await star.waitFor();
  await page.waitForTimeout(1500);
  await star.click({ force: true });
  await page.waitForSelector('.is-lit');
  const file = path.join(TMP, 'christmas.png');
  await page.screenshot({ path: file });
  SCENES['scene-christmas'] = [file, 'A Christmas tree in the snow with its coloured lights on, under the golden trail of a star'];
  await ctx.close();
}

/* ---- 1d. the four cards, as their links open. The home page shows them down to 670 of 844, so they are cut there. */
{
  const CARDS = {
    apology: 'A tulip hanging its head in a pot with a sign that says sorry, at a window in the rain, and the words "Ananya, have you got a minute?"',
    series: 'A cinema ticket on red velvet: Admit one, for Ananya, to see Two Cups of Chai',
    period: 'A smiling hot-water bottle holding a note "for Ananya" behind a pink envelope with a heart on its seal',
    wedding: 'A maroon and gold envelope with a tasselled seal, under the words "Rahul & Ananya invite you to their wedding"',
  };
  for (const [id, alt] of Object.entries(CARDS)) SCENES[`scene-${id}`] = [path.join(TMP, `${id}.png`), alt, 670];
  await Promise.all(Object.keys(CARDS).map(async (id) => {
    const ctx = await browser.newContext({ ...PHONE, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/dev/card.html?card=${id}&mode=gift&photos=0&name=Ananya&from=Rahul`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__film);
    await page.addStyleTag({ content: '.pc-mail__hint { visibility: hidden }' }); // the period card's hint is right where the home page cuts
    await page.waitForTimeout(2500); // until everything has come in and stands still
    await page.screenshot({ path: SCENES[`scene-${id}`][0], clip: { x: 0, y: 0, width: 390, height: 670 } });
    await ctx.close();
  }));
}

/* ---- 2. responsive WebP variants */
// The yearly recap's picture is not made here: keep its entry.
const before = JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8'));
const manifest = Object.fromEntries(['scene-recap'].filter((k) => before[k]).map((k) => [k, before[k]]));
for (const [name, [src, alt, height = 844]] of Object.entries(SCENES)) {
  const input = path.isAbsolute(src) ? src : path.join(SHOTS, src);
  if (!fs.existsSync(input)) { console.warn(`skip ${name}: ${input} not found`); continue; }
  const variants = [];
  for (const w of [300, 450, 600]) {
    const out = path.join(OUT, `${name}-${w}.webp`);
    sh(['-i', input, '-vf', `scale=${w}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', w > 300 ? '78' : '80', '-compression_level', '6', out]);
    variants.push({ w, src: `/img/site/${path.basename(out)}` });
  }
  const h = Math.round((600 * height) / 390);
  manifest[name] = { w: 600, h, src: variants[variants.length - 1].src, variants, alt };
  console.log('image', name);
}

/* ---- 3. link preview (Open Graph) image, rendered from HTML with two real screenshots */
{
  const dataUrl = (f) => `data:image/png;base64,${fs.readFileSync(f).toString('base64')}`;
  const cake = dataUrl(path.join(SHOTS, SCENES['scene-cake'][0]));
  const letter = dataUrl(path.join(SHOTS, SCENES['scene-letter'][0]));
  const fontHead = `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'public/fonts/baloo2-latin.woff2')).toString('base64')}`;
  const fontBody = `data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'public/fonts/nunito-latin.woff2')).toString('base64')}`;
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<!DOCTYPE html><html><head><style>
    @font-face { font-family: H; src: url(${fontHead}); font-weight: 400 800; }
    @font-face { font-family: B; src: url(${fontBody}); font-weight: 200 1000; }
    html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
    body { background: linear-gradient(135deg, #fdece2 0%, #fff6f0 55%, #fbd9c8 100%); font-family: B; color: #34201c; position: relative; }
    .text { position: absolute; left: 72px; top: 92px; width: 590px; }
    .brand { display: flex; align-items: center; gap: 14px; font: 800 30px/1 H; color: #34201c; margin-bottom: 34px; }
    .badge { width: 50px; height: 50px; border-radius: 14px; background: linear-gradient(160deg,#d9552a,#c2401c 55%,#b0361a); display: grid; place-items: center; }
    h1 { font: 800 64px/1.02 H; margin: 0 0 22px; letter-spacing: -0.5px; }
    p { font-size: 28px; line-height: 1.35; margin: 0; color: #4e3a35; font-weight: 700; }
    .phone { position: absolute; width: 236px; border-radius: 34px; padding: 9px; background: #1d1020; box-shadow: 0 30px 60px -20px rgba(52,32,28,.6); }
    .phone img { display: block; width: 100%; border-radius: 26px; }
    .p1 { left: 690px; top: 60px; transform: rotate(-5deg); }
    .p2 { left: 920px; top: 92px; transform: rotate(5deg); }
  </style></head><body>
    <div class="text">
      <div class="brand"><span class="badge"><svg width="30" height="30" viewBox="0 0 24 24"><path fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 20h16M5.5 20v-6.5a1.5 1.5 0 011.5-1.5h10a1.5 1.5 0 011.5 1.5V20M5.5 15.5c1.2 0 1.2 1 2.4 1s1.2-1 2.4-1 1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2.4 1M12 12V9M12 4.5c.9 1 1.2 1.8.9 2.4a1 1 0 01-1.8 0c-.3-.6 0-1.4.9-2.4z"/></svg></span>${esc(BRAND)}</div>
      <h1>A birthday surprise they open like a little film</h1>
      <p>Their cake, your reasons, your photos and a letter. Sent as a private link.</p>
    </div>
    <div class="phone p1"><img src="${cake}"></div>
    <div class="phone p2"><img src="${letter}"></div>
  </body></html>`;
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(TMP, 'og.png');
  await page.screenshot({ path: png });
  sh(['-i', png, '-q:v', '3', path.join(OUT, 'og-default.jpg')]);
  manifest['og-default'] = { w: 1200, h: 630, src: '/img/site/og-default.jpg', variants: [{ w: 1200, src: '/img/site/og-default.jpg' }], alt: 'A birthday surprise film on a phone: a cake with lit candles and a handwritten letter' };
  console.log('image og-default');
  await ctx.close();
}

/* ---- 4. raster logo + touch icon (prefer brand/wishora-mark.png, else favicon.svg) */
{
  const mark = path.join(ROOT, 'public/img/brand/wishora-mark.png');
  const logo = path.join(OUT, 'logo-512.png');
  const touch = path.join(OUT, 'apple-touch-icon.png');
  if (fs.existsSync(mark)) {
    sh(['-i', mark, '-vf', 'scale=512:512:flags=lanczos', logo]);
    sh(['-i', mark, '-vf', 'scale=180:180:flags=lanczos', touch]);
  } else {
    const svg = fs.readFileSync(path.join(ROOT, 'public/img/favicon.svg'), 'utf8');
    const ctx = await browser.newContext({ viewport: { width: 512, height: 512 } });
    const page = await ctx.newPage();
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', '<svg width="512" height="512" ')}</body></html>`);
    await page.screenshot({ path: logo, omitBackground: true, clip: { x: 0, y: 0, width: 512, height: 512 } });
    sh(['-i', logo, '-vf', 'scale=180:180:flags=lanczos', touch]);
    await ctx.close();
  }
  console.log('image logo-512, apple-touch-icon');
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
fs.rmSync(TMP, { recursive: true, force: true });
console.log('wrote', path.relative(ROOT, path.join(OUT, 'manifest.json')));
