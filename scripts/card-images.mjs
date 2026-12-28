/**
 * The pictures a chat shows with a card's link: public/img/og-<id>.jpg, 1200 x 630. Each is the first thing in that
 * card's film, so what is tapped in the chat is what opens. No names, and nearly no words: one picture serves both
 * languages, and the period card doesn't say what it is about.
 *
 *   npm run dev:node                                   # any local server with /dev/ enabled
 *   node scripts/card-images.mjs [--base http://localhost:3000] [--out public/img] [apology series period wedding]
 */
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:3000');
const OUT = path.resolve(arg('out', path.join(ROOT, 'public/img')));

/**
 * q       what the dev page plays (public/dev/card.js)
 * window  the size it plays in
 * clip    the part of it that becomes the picture, 40 wide to 21 high. What matters is in its middle: some chats cut
 *         a square out of it
 * css     hides what isn't for the chat
 * more    runs in the page
 */
const PICTURES = {
  apology: {
    q: 'scene=envelope&photos=0', window: [1200, 630], clip: [172, 0, 800, 420],
    css: '.ap-label, .ap-wax b, .ap-words, .ap-go { visibility: hidden }',
  },
  series: {
    q: `scene=ticket&photos=0&name=You&set=${encodeURIComponent('{"title":"The Two of Us"}')}`, window: [1000, 660], clip: [0, 33, 1000, 525],
  },
  period: {
    q: 'photos=0&name=you', window: [880, 640], clip: [0, 64, 880, 462],
    css: '.pc-mail__hint { visibility: hidden }',
  },
  wedding: {
    q: 'photos=0', window: [1000, 760], clip: [0, 160, 1000, 525],
    css: `.wd-cover__words, .wd-cover__hint, .wd-cover__part.is-seal text { visibility: hidden }
      .word { position: fixed; top: 372px; width: 340px; color: #f3dfa6; font: 104px/1 'Pinyon Script'; text-align: center }`,
    async more() {
      const { lotus } = await import('/js/cards/wedding/film/pages/envelope.js');
      for (const text of document.querySelectorAll('.wd-cover__part.is-seal text')) text.insertAdjacentHTML('afterend', lotus(0, 9, 1.05, { dark: '#8a6420', mid: '#b88a34', light: '#e9cf8a' }));
      document.body.insertAdjacentHTML('beforeend', '<div class="word" style="left:8px">You are</div><div class="word" style="right:18px">invited</div>');
    },
  },
};

const ids = argv.filter((a) => PICTURES[a]);
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true });
for (const id of ids.length ? ids : Object.keys(PICTURES)) {
  const { q, window: [width, height], clip: [x, y, w, h], css, more } = PICTURES[id];
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1200 / w, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${BASE}/dev/card.html?card=${id}&mode=gift&${q}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__film);
  if (css) await page.addStyleTag({ content: css });
  if (more) await page.evaluate(more);
  await page.waitForTimeout(2500); // until everything has come in and stands still
  const file = path.join(OUT, `og-${id}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 88, clip: { x, y, width: w, height: h } });
  console.log(file);
  await context.close();
}
await browser.close();
