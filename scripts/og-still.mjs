/**
 * Renders the WhatsApp / social link preview (public/img/og-gift.jpg, 1200x630): a still of the closed,
 * tied birthday box with its brass number lock, the label printed "Happy Birthday" and no name.
 *
 *   npm start   (in another terminal; the look-dev page /dev/box.html is not served in production)
 *   node scripts/og-still.mjs [--base http://localhost:3000] [--chrome /path/to/chrome]
 *
 * Needs playwright-core (a dev dependency) and a Chrome/Chromium.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const base = arg('base', 'http://localhost:3000');
const chrome = arg('chrome', process.env.CHROME_PATH || '');
const out = path.join(ROOT, 'public', 'img', 'og-gift.jpg');

const browser = await chromium.launch({ ...(chrome ? { executablePath: chrome } : {}), headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.goto(`${base}/dev/box.html?view=og&gl=high`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__done === true, null, { timeout: 60000 });
await new Promise((r) => setTimeout(r, 1500));
const buf = await page.screenshot({ type: 'jpeg', quality: 86 });
fs.writeFileSync(out, buf);
console.log(`wrote ${path.relative(ROOT, out)} (${Math.round(buf.length / 1024)} KB)`);
await browser.close();
