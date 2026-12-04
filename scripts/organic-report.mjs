/**
 * Offline acquisition report from the gift records, no analytics account needed.
 * Read-only: it never changes a gift.
 *
 *   node scripts/organic-report.mjs [--days 30] [--all]
 *
 * Counts paid gifts (Razorpay) and revenue by traffic type and by landing page, using the
 * attribution saved with each gift (see server/analytics.js). Demo gifts are excluded unless --all.
 * Gifts made before attribution existed, or by browsers that block storage, show as "(unknown)".
 */
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../server/config.js';

const argv = process.argv.slice(2);
const days = Number(argv[argv.indexOf('--days') + 1]) || 30;
const all = argv.includes('--all');
const since = Date.now() - days * 86400000;
const dir = path.join(config.dataDir, 'gifts');

const rows = [];
for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
  if (!name.endsWith('.json')) continue;
  let g;
  try { g = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch { continue; }
  if (!g || !g.payment || !g.activatedAt || g.activatedAt < since) continue;
  if (!all && g.payment.provider !== 'razorpay') continue;
  const a = g.analytics || {};
  rows.push({ type: a.type || '(unknown)', landing: a.landing || '(unknown)', source: a.source || '(unknown)', value: (Number(g.payment.amount) || 0) / 100 });
}

function table(key) {
  const m = new Map();
  for (const r of rows) {
    const e = m.get(r[key]) || { n: 0, value: 0 };
    e.n += 1; e.value += r.value;
    m.set(r[key], e);
  }
  return [...m.entries()].sort((a, b) => b[1].n - a[1].n);
}

console.log(`Paid gifts in the last ${days} days${all ? ' (including demo)' : ''}: ${rows.length}, revenue ₹${rows.reduce((s, r) => s + r.value, 0).toFixed(2)}`);
for (const [label, key] of [['Traffic type', 'type'], ['Landing page', 'landing'], ['Source', 'source']]) {
  console.log(`\n${label}`);
  for (const [k, v] of table(key)) console.log(`  ${String(v.n).padStart(5)}  ₹${v.value.toFixed(2).padStart(10)}  ${k}`);
}
console.log('\nTraffic types: search (organic search), ai_assistant (ChatGPT, Perplexity, Copilot, Gemini, Claude…),');
console.log('social, referral, campaign (utm_medium set), direct (no referrer: also WhatsApp apps, bookmarks).');
