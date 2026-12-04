/**
 * Persistence.
 *
 *   gifts + payment-order index   Postgres via Prisma when DATABASE_URL is set (required on Vercel),
 *                                 otherwise JSON files under DATA_DIR (local development only)
 *   photo bytes                   Supabase Storage when configured (required on Vercel),
 *                                 otherwise files under DATA_DIR
 *
 *   uploads/<id>.<ext>               photos uploaded while building (deleted after UPLOAD_TTL)
 *   media/<giftId>/<photo>.<ext>     photos attached into a gift when it is created
 *   gifts/<giftId>.json              one gift (disk mode)
 *   orders/<orderId>.json            payment order -> gift index (disk mode)
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { isId } from './security.js';
import * as sb from './supabase.js';
import { db, dbEnabled } from './db.js';

const DIRS = {
  uploads: path.join(/* turbopackIgnore: true */ config.dataDir, 'uploads'),
  media: path.join(/* turbopackIgnore: true */ config.dataDir, 'media'),
  gifts: path.join(/* turbopackIgnore: true */ config.dataDir, 'gifts'),
  orders: path.join(/* turbopackIgnore: true */ config.dataDir, 'orders'),
};

export const UPLOAD_TTL_MS = 7 * 24 * 3600 * 1000;
const PENDING_TTL_MS = 7 * 24 * 3600 * 1000;
export const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const ORDER_ID = /^[A-Za-z0-9_]{6,64}$/;

// A serverless disk is read-only and differs per instance: a gift saved there would vanish.
const useDisk = !config.serverless;
if (!useDisk && !dbEnabled) console.error('[store] DATABASE_URL is not set: gifts cannot be saved on this host.');
if (!useDisk && !sb.supabaseEnabled) console.error('[store] SUPABASE_URL / SUPABASE_SECRET_KEY are not set: photos cannot be saved on this host.');

function needDisk(what) {
  if (!useDisk) throw new Error(`[store] ${what} need ${what === 'photos' ? 'Supabase Storage (SUPABASE_URL + SUPABASE_SECRET_KEY)' : 'Postgres (DATABASE_URL)'} on a serverless host`);
}

const madeDirs = new Set();
async function dir(name) {
  const d = DIRS[name];
  if (!madeDirs.has(d)) {
    await fsp.mkdir(/* turbopackIgnore: true */ d, { recursive: true });
    madeDirs.add(d);
  }
  return d;
}

let tmpSeq = 0;
async function writeJsonAtomic(file, data) {
  // Unique per write: two saves of one gift in the same millisecond used to share a temp file
  // (one rename then failed, or the file was left half-overwritten).
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(/* turbopackIgnore: true */ tmp, JSON.stringify(data, null, 1));
  await fsp.rename(/* turbopackIgnore: true */ tmp, file);
}

async function readJsonFile(file) {
  try {
    return JSON.parse(await fsp.readFile(/* turbopackIgnore: true */ file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/* ------------------------------------------------------------------ uploads */
export async function saveUpload(id, ext, buffer) {
  if (sb.supabaseEnabled) {
    await sb.uploadObject(sb.uploadPath(id, ext), buffer, sb.contentTypeFor(ext));
    return sb.uploadPath(id, ext);
  }
  needDisk('photos');
  const file = path.join(/* turbopackIgnore: true */ await dir('uploads'), `${id}.${ext}`);
  await fsp.writeFile(/* turbopackIgnore: true */ file, buffer, { flag: 'wx' });
  return file;
}

/** Find an upload by id; returns { file|objectPath, ext, via: 'supabase'|'disk' } or null. */
export async function findUpload(id) {
  if (!isId(id, 12, 32)) return null;
  if (sb.supabaseEnabled) {
    for (const ext of ['webp', 'jpg', 'png']) {
      const objectPath = sb.uploadPath(id, ext);
      if (await sb.objectExists(objectPath)) return { objectPath, ext, via: 'supabase' };
    }
  }
  if (!useDisk) return null;
  for (const ext of ['webp', 'jpg', 'png']) {
    const file = path.join(/* turbopackIgnore: true */ DIRS.uploads, `${id}.${ext}`);
    try {
      await fsp.access(/* turbopackIgnore: true */ file);
      return { file, ext, via: 'disk' };
    } catch { /* try next */ }
  }
  return null;
}

/** Load upload bytes for serving. Returns { buffer, contentType, ext } or null. */
export async function readUpload(id, ext) {
  if (!isId(id, 12, 32)) return null;
  if (!['webp', 'jpg', 'png'].includes(ext)) return null;
  if (sb.supabaseEnabled) {
    const hit = await sb.downloadObject(sb.uploadPath(id, ext));
    if (hit) return { ...hit, ext };
  }
  if (!useDisk) return null;
  const file = path.join(/* turbopackIgnore: true */ DIRS.uploads, `${id}.${ext}`);
  try {
    const buffer = await fsp.readFile(/* turbopackIgnore: true */ file);
    return { buffer, contentType: sb.contentTypeFor(ext), ext, size: buffer.length };
  } catch {
    return null;
  }
}

/** Load a gift media file for serving. */
export async function readMedia(giftId, name) {
  if (!isId(giftId) || !/^[A-Za-z0-9]{12,32}\.(webp|jpg|png)$/.test(name)) return null;
  if (sb.supabaseEnabled) {
    const hit = await sb.downloadObject(sb.mediaPath(giftId, name));
    if (hit) return hit;
  }
  if (!useDisk) return null;
  const file = path.join(/* turbopackIgnore: true */ DIRS.media, giftId, name);
  try {
    const buffer = await fsp.readFile(/* turbopackIgnore: true */ file);
    const ext = name.split('.').pop();
    return { buffer, contentType: sb.contentTypeFor(ext), size: buffer.length };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ gifts */
// Only active gifts are cached. Lock screens and photos hit them often, and once active a gift only
// changes when cleanup purges it after expiry (by then giftStatus() already says "expired").
// Pending gifts are always read again: with several server instances (serverless), another one
// may have just activated it, and a stale copy would keep the link locked.
const cache = new Map(); // giftId -> active gift
const loading = new Map(); // giftId -> read in progress, so parallel requests share one object

function remember(gift) {
  cache.delete(gift.id);
  if (gift.status !== 'active') return;
  cache.set(gift.id, gift);
  while (cache.size > 500) cache.delete(cache.keys().next().value);
}

async function readGift(id) {
  if (dbEnabled) {
    const row = await (await db()).gift.findUnique({ where: { id }, select: { data: true } });
    return row ? row.data : null;
  }
  needDisk('gifts');
  return readJsonFile(path.join(/* turbopackIgnore: true */ DIRS.gifts, `${id}.json`));
}

export async function getGift(id) {
  if (!isId(id)) return null;
  if (cache.has(id)) return cache.get(id);
  // Two requests reading the same gift at once used to get two copies, and both could activate it.
  if (!loading.has(id)) {
    loading.set(id, readGift(id)
      .then((gift) => {
        if (gift && !cache.has(id)) remember(gift);
        return cache.get(id) || gift;
      })
      .finally(() => loading.delete(id)));
  }
  return loading.get(id);
}

/** The columns mirror the document's queryable fields; `data` is the document itself. */
function giftRow(gift) {
  return {
    status: gift.status,
    createdAt: new Date(gift.createdAt),
    expiresAt: gift.expiresAt ? new Date(gift.expiresAt) : null,
    purgedAt: gift.purgedAt ? new Date(gift.purgedAt) : null,
    data: gift,
  };
}

export async function saveGift(gift) {
  if (dbEnabled) {
    const row = giftRow(gift);
    await (await db()).gift.upsert({ where: { id: gift.id }, create: { id: gift.id, ...row }, update: row });
  } else {
    needDisk('gifts');
    await writeJsonAtomic(path.join(/* turbopackIgnore: true */ await dir('gifts'), `${gift.id}.json`), gift);
  }
  remember(gift);
  return gift;
}

export async function giftExists(id) {
  if (dbEnabled) return Boolean(await (await db()).gift.findUnique({ where: { id }, select: { id: true } }));
  try {
    await fsp.access(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ DIRS.gifts, `${id}.json`));
    return true;
  } catch {
    return false;
  }
}

/**
 * Attach uploaded photos into the gift's own folder so upload cleanup never breaks a gift.
 * On Supabase this copies objects; on disk it hard-links (or copies).
 */
export async function attachPhotos(giftId, photos) {
  const out = [];
  if (sb.supabaseEnabled) {
    for (const p of photos) {
      const found = await findUpload(p.uploadId);
      if (!found) continue;
      const name = `${p.uploadId}.${found.ext}`;
      const dest = sb.mediaPath(giftId, name);
      try {
        if (found.via === 'supabase') {
          await sb.copyObject(found.objectPath, dest);
        } else { // uploaded to disk before Supabase was configured
          const buf = await fsp.readFile(/* turbopackIgnore: true */ found.file);
          await sb.uploadObject(dest, buf, sb.contentTypeFor(found.ext));
        }
      } catch (err) {
        if (/not.?found|404|ENOENT/i.test(String(err.message || err.code))) continue;
        throw err;
      }
      out.push({ file: name, caption: p.caption, w: p.w || 0, h: p.h || 0 });
    }
    return out;
  }

  needDisk('photos');
  const giftDir = path.join(/* turbopackIgnore: true */ await dir('media'), giftId);
  await fsp.mkdir(/* turbopackIgnore: true */ giftDir, { recursive: true });
  for (const p of photos) {
    const found = await findUpload(p.uploadId);
    if (!found) continue;
    const name = `${p.uploadId}.${found.ext}`;
    try {
      await linkOrCopy(found.file, path.join(/* turbopackIgnore: true */ giftDir, name));
    } catch (err) {
      if (err.code === 'ENOENT') continue; // the upload expired just now
      throw err;
    }
    out.push({ file: name, caption: p.caption, w: p.w || 0, h: p.h || 0 });
  }
  return out;
}

async function linkOrCopy(src, dest) {
  try {
    await fsp.link(/* turbopackIgnore: true */ src, dest);
  } catch (err) {
    if (err.code === 'EEXIST') return; // same photo listed twice
    if (err.code === 'ENOENT') throw err;
    await fsp.copyFile(/* turbopackIgnore: true */ src, dest); // e.g. a filesystem without hard links
  }
}

/** Remove a gift's photo folder (used when the gift is never saved). */
export async function removeGiftMedia(giftId) {
  if (!isId(giftId)) return;
  if (sb.supabaseEnabled) {
    const rows = await sb.listObjects(`media/${giftId}/`).catch(() => []);
    // list returns files under the prefix with just the filename in `.name`
    const clean = rows
      .filter((r) => r.name && !String(r.name).endsWith('/'))
      .map((r) => `media/${giftId}/${r.name}`);
    if (clean.length) await sb.removeObjects(clean).catch(() => {});
  }
  if (useDisk) await fsp.rm(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ DIRS.media, giftId), { recursive: true, force: true });
}

/* ------------------------------------------------------------------ orders */
export async function saveOrderIndex(orderId, giftId) {
  if (!ORDER_ID.test(orderId)) return;
  if (dbEnabled) {
    const at = new Date();
    await (await db()).orderIndex.upsert({ where: { orderId }, create: { orderId, giftId, at }, update: { giftId, at } });
    return;
  }
  needDisk('gifts');
  await writeJsonAtomic(path.join(/* turbopackIgnore: true */ await dir('orders'), `${orderId}.json`), { orderId, giftId, at: Date.now() });
}

export async function giftIdForOrder(orderId) {
  if (!ORDER_ID.test(String(orderId))) return null;
  if (dbEnabled) {
    const row = await (await db()).orderIndex.findUnique({ where: { orderId: String(orderId) }, select: { giftId: true } });
    return row ? row.giftId : null;
  }
  const rec = await readJsonFile(path.join(/* turbopackIgnore: true */ DIRS.orders, `${orderId}.json`));
  return rec ? rec.giftId : null;
}

/* ------------------------------------------------------------------ cleanup */
/** Expired gifts keep their record (so the link says "expired") but lose their content. */
async function purge(gift, now) {
  await removeGiftMedia(gift.id);
  gift.content = null;
  gift.contact = null;
  gift.purgedAt = now;
  await saveGift(gift);
}

async function cleanupGiftsDb(now) {
  const prisma = await db();
  let removed = 0;
  const abandoned = await prisma.gift.findMany({
    where: { status: 'pending', createdAt: { lt: new Date(now - PENDING_TTL_MS) } },
    select: { id: true },
    take: 500,
  });
  for (const { id } of abandoned) {
    // Still pending at delete time: a payment that lands meanwhile keeps its gift.
    const { count } = await prisma.gift.deleteMany({ where: { id, status: 'pending' } });
    if (!count) continue;
    await prisma.orderIndex.deleteMany({ where: { giftId: id } });
    await removeGiftMedia(id);
    cache.delete(id);
    removed++;
  }
  const expired = await prisma.gift.findMany({
    where: { status: 'active', expiresAt: { lt: new Date(now) }, purgedAt: null },
    select: { data: true },
    take: 500,
  });
  for (const { data: gift } of expired) {
    await purge(gift, now);
    removed++;
  }
  await prisma.$executeRaw`DELETE FROM "RateLimit" WHERE "resetAt" < now()`.catch(() => {}); // table may predate its migration
  return removed;
}

async function cleanupGiftsDisk(now) {
  let removed = 0;
  for (const name of await fsp.readdir(/* turbopackIgnore: true */ DIRS.gifts).catch(() => [])) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    const gift = await readJsonFile(path.join(/* turbopackIgnore: true */ DIRS.gifts, name)).catch(() => null);
    if (!gift) continue;
    const abandoned = gift.status === 'pending' && now - gift.createdAt > PENDING_TTL_MS;
    const expired = gift.status === 'active' && gift.expiresAt && now > gift.expiresAt && !gift.purgedAt;
    if (abandoned) {
      await fsp.rm(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ DIRS.gifts, name), { force: true });
      await removeGiftMedia(id);
      const orderId = gift.payment && gift.payment.orderId;
      if (ORDER_ID.test(String(orderId))) await fsp.rm(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ DIRS.orders, `${orderId}.json`), { force: true });
      cache.delete(id);
      removed++;
    } else if (expired) {
      await purge(gift, now);
      removed++;
    }
  }
  return removed;
}

/** Remove stale uploads and abandoned gifts, purge expired ones. Returns how many items it touched. */
export async function cleanup() {
  const now = Date.now();
  let removed = 0;

  if (sb.supabaseEnabled) {
    const rows = await sb.listObjects('uploads/').catch(() => []);
    const stale = [];
    for (const row of rows) {
      if (!row.name || String(row.name).endsWith('/')) continue;
      const created = row.created_at ? Date.parse(row.created_at) : 0;
      if (created && now - created > UPLOAD_TTL_MS) stale.push(`uploads/${row.name}`);
    }
    if (stale.length) {
      await sb.removeObjects(stale);
      removed += stale.length;
    }
  }

  if (useDisk) {
    for (const name of await fsp.readdir(/* turbopackIgnore: true */ DIRS.uploads).catch(() => [])) {
      const file = path.join(/* turbopackIgnore: true */ DIRS.uploads, name);
      const st = await fsp.stat(/* turbopackIgnore: true */ file).catch(() => null);
      if (st && now - st.mtimeMs > UPLOAD_TTL_MS) {
        await fsp.rm(/* turbopackIgnore: true */ file, { force: true });
        removed++;
      }
    }
  }
  removed += dbEnabled ? await cleanupGiftsDb(now) : useDisk ? await cleanupGiftsDisk(now) : 0;
  return removed;
}
