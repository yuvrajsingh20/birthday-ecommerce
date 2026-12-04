/**
 * One-shot import of the disk store into Postgres:  npm run db:import
 * Copies DATA_DIR/gifts/*.json and DATA_DIR/orders/*.json into the Gift / OrderIndex tables, and,
 * when Supabase Storage is configured, DATA_DIR/media/<giftId>/* into the bucket. Safe to re-run:
 * rows are upserted and existing objects are overwritten with the same bytes.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../server/config.js';
import { dbEnabled, db } from '../server/db.js';
import { saveGift, saveOrderIndex } from '../server/store.js';
import * as sb from '../server/supabase.js';

if (!dbEnabled) {
  console.error('DATABASE_URL is not set (or still has the [YOUR-PASSWORD] placeholder).');
  process.exit(1);
}

const dir = (name) => path.join(config.dataDir, name);
const jsonFiles = async (name) => (await fs.readdir(dir(name)).catch(() => [])).filter((f) => f.endsWith('.json'));
const counts = { gifts: 0, orders: 0, media: 0, skipped: 0 };

for (const file of await jsonFiles('gifts')) {
  try {
    const gift = JSON.parse(await fs.readFile(path.join(dir('gifts'), file), 'utf8'));
    if (!gift || !gift.id || !gift.status || !gift.createdAt) throw new Error('not a gift');
    await saveGift(gift);
    counts.gifts++;
    if (sb.supabaseEnabled) {
      for (const name of await fs.readdir(path.join(dir('media'), gift.id)).catch(() => [])) {
        const buf = await fs.readFile(path.join(dir('media'), gift.id, name));
        await sb.uploadObject(sb.mediaPath(gift.id, name), buf, sb.contentTypeFor(name.split('.').pop()));
        counts.media++;
      }
    }
  } catch (err) {
    console.warn(`skip gifts/${file}: ${err.message}`);
    counts.skipped++;
  }
}

for (const file of await jsonFiles('orders')) {
  try {
    const rec = JSON.parse(await fs.readFile(path.join(dir('orders'), file), 'utf8'));
    await saveOrderIndex(rec.orderId, rec.giftId);
    counts.orders++;
  } catch (err) {
    console.warn(`skip orders/${file}: ${err.message}`);
    counts.skipped++;
  }
}

console.log(`imported ${counts.gifts} gift(s), ${counts.orders} order(s), ${counts.media} photo(s)${sb.supabaseEnabled ? '' : ' (Supabase off: photos left on disk)'}; skipped ${counts.skipped}`);
await (await db()).$disconnect();
