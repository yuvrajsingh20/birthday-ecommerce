/**
 * Tell IndexNow-enabled search engines (Bing, Yandex, Seznam, Naver…) which public URLs changed.
 * Run after a deploy that adds or edits pages. Needs INDEXNOW_KEY and SITE_URL in the environment
 * (or .env), and the live site must already serve /<INDEXNOW_KEY>.txt.
 *
 *   node scripts/indexnow.mjs                 # submit every URL in the live sitemap
 *   node scripts/indexnow.mjs /blog/new-post  # submit specific paths
 *   node scripts/indexnow.mjs --dry-run       # print what would be sent
 */
import { config } from '../server/config.js';

const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const paths = args.filter((a) => a.startsWith('/'));
if (!config.indexNowKey || !config.siteUrl) {
  console.error('Set INDEXNOW_KEY (8-128 letters, digits or dashes) and SITE_URL first.');
  process.exit(1);
}
const origin = config.siteUrl;
let urls = paths.map((p) => origin + p);
if (!urls.length) {
  const res = await fetch(`${origin}/sitemap.xml`);
  if (!res.ok) { console.error(`Could not read ${origin}/sitemap.xml (${res.status})`); process.exit(1); }
  urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
}
const keyCheck = await fetch(`${origin}/${config.indexNowKey}.txt`).catch(() => null);
if (!keyCheck || !keyCheck.ok) { console.error(`${origin}/${config.indexNowKey}.txt is not reachable: deploy with INDEXNOW_KEY set first.`); process.exit(1); }
const body = { host: new URL(origin).host, key: config.indexNowKey, keyLocation: `${origin}/${config.indexNowKey}.txt`, urlList: urls.slice(0, 10000) };
if (dry) { console.log(JSON.stringify(body, null, 1)); process.exit(0); }
const res = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
// 200/202 mean "received", not "indexed".
console.log(`IndexNow: HTTP ${res.status} for ${body.urlList.length} URL(s)`);
process.exit(res.ok ? 0 : 1);
