/**
 * File-based persistence. Good for a single server; swap this module for a database later
 * without touching the routes.
 *
 *   data/uploads/<id>.<ext>          photos uploaded while building (deleted after UPLOAD_TTL)
 *   data/media/<giftId>/<photo>.<ext> photos hard-linked (or copied) into a gift when it is created
 *   data/gifts/<giftId>.json         one gift
 *   data/orders/<orderId>.json       payment order -> gift index (for webhooks)
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { isId } from './security.js';

const DIRS = {
  uploads: path.join(config.dataDir, 'uploads'),
  media: path.join(config.dataDir, 'media'),
  gifts: path.join(config.dataDir, 'gifts'),
  orders: path.join(config.dataDir, 'orders'),
};
for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });

export const UPLOAD_TTL_MS = 7 * 24 * 3600 * 1000;
const PENDING_TTL_MS = 7 * 24 * 3600 * 1000;
export const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };

let tmpSeq = 0;
async function writeJsonAtomic(file, data) {
  // Unique per write: two saves of one gift in the same millisecond used to share a temp file
  // (one rename then failed, or the file was left half-overwritten).
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 1));
  await fsp.rename(tmp, file);
}

async function readJsonFile(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/* ------------------------------------------------------------------ uploads */
export async function saveUpload(id, ext, buffer) {
  const file = path.join(DIRS.uploads, `${id}.${ext}`);
  await fsp.writeFile(file, buffer, { flag: 'wx' });
  return file;
}

/** Find an upload by id; returns { file, ext } or null. */
export async function findUpload(id) {
  if (!isId(id, 12, 32)) return null;
  for (const ext of ['webp', 'jpg', 'png']) {
    const file = path.join(DIRS.uploads, `${id}.${ext}`);
    try {
      await fsp.access(file);
      return { file, ext };
    } catch { /* try next */ }
  }
  return null;
}

export const uploadsDir = DIRS.uploads;
export const mediaDir = DIRS.media;

/* ------------------------------------------------------------------ gifts */
const cache = new Map(); // giftId -> gift (small, hot: lock screens hit it often)
const loading = new Map(); // giftId -> read in progress, so parallel requests share one object

function remember(gift) {
  cache.set(gift.id, gift);
  while (cache.size > 500) cache.delete(cache.keys().next().value);
}

export async function getGift(id) {
  if (!isId(id)) return null;
  if (cache.has(id)) return cache.get(id);
  // Two requests reading the same gift at once used to get two copies, and both could activate it.
  if (!loading.has(id)) {
    loading.set(id, readJsonFile(path.join(DIRS.gifts, `${id}.json`))
      .then((gift) => {
        if (gift && !cache.has(id)) remember(gift);
        return cache.get(id) || gift;
      })
      .finally(() => loading.delete(id)));
  }
  return loading.get(id);
}

export async function saveGift(gift) {
  await writeJsonAtomic(path.join(DIRS.gifts, `${gift.id}.json`), gift);
  remember(gift);
  return gift;
}

export async function giftExists(id) {
  try {
    await fsp.access(path.join(DIRS.gifts, `${id}.json`));
    return true;
  } catch {
    return false;
  }
}

/**
 * Link uploaded photos into the gift's own folder so upload cleanup never breaks a gift. A hard
 * link shares the bytes on disk, so pending gifts that reuse the same uploads cost no extra space.
 */
export async function attachPhotos(giftId, photos) {
  const dir = path.join(DIRS.media, giftId);
  await fsp.mkdir(dir, { recursive: true });
  const out = [];
  for (const p of photos) {
    const found = await findUpload(p.uploadId);
    if (!found) continue;
    const name = `${p.uploadId}.${found.ext}`;
    try {
      await linkOrCopy(found.file, path.join(dir, name));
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
    await fsp.link(src, dest);
  } catch (err) {
    if (err.code === 'EEXIST') return; // same photo listed twice
    if (err.code === 'ENOENT') throw err;
    await fsp.copyFile(src, dest); // e.g. a filesystem without hard links
  }
}

/** Remove a gift's photo folder (used when the gift is never saved). */
export async function removeGiftMedia(giftId) {
  if (!isId(giftId)) return;
  await fsp.rm(path.join(DIRS.media, giftId), { recursive: true, force: true });
}

/* ------------------------------------------------------------------ orders */
export async function saveOrderIndex(orderId, giftId) {
  if (!/^[A-Za-z0-9_]{6,64}$/.test(orderId)) return;
  await writeJsonAtomic(path.join(DIRS.orders, `${orderId}.json`), { orderId, giftId, at: Date.now() });
}

export async function giftIdForOrder(orderId) {
  if (!/^[A-Za-z0-9_]{6,64}$/.test(String(orderId))) return null;
  const rec = await readJsonFile(path.join(DIRS.orders, `${orderId}.json`));
  return rec ? rec.giftId : null;
}

/* ------------------------------------------------------------------ cleanup */
export async function cleanup() {
  const now = Date.now();
  let removed = 0;
  for (const name of await fsp.readdir(DIRS.uploads).catch(() => [])) {
    const file = path.join(DIRS.uploads, name);
    const st = await fsp.stat(file).catch(() => null);
    if (st && now - st.mtimeMs > UPLOAD_TTL_MS) {
      await fsp.rm(file, { force: true });
      removed++;
    }
  }
  for (const name of await fsp.readdir(DIRS.gifts).catch(() => [])) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    const gift = await readJsonFile(path.join(DIRS.gifts, name)).catch(() => null);
    if (!gift) continue;
    const abandoned = gift.status === 'pending' && now - gift.createdAt > PENDING_TTL_MS;
    // Expired gifts keep their record (so the link says "expired") but lose their content.
    const expired = gift.status === 'active' && gift.expiresAt && now > gift.expiresAt && !gift.purgedAt;
    if (abandoned) {
      await fsp.rm(path.join(DIRS.gifts, name), { force: true });
      await fsp.rm(path.join(DIRS.media, id), { recursive: true, force: true });
      const orderId = gift.payment && gift.payment.orderId;
      if (/^[A-Za-z0-9_]{6,64}$/.test(String(orderId))) await fsp.rm(path.join(DIRS.orders, `${orderId}.json`), { force: true });
      cache.delete(id);
      removed++;
    } else if (expired) {
      await fsp.rm(path.join(DIRS.media, id), { recursive: true, force: true });
      gift.content = null;
      gift.contact = null;
      gift.purgedAt = now;
      await saveGift(gift);
      removed++;
    }
  }
  return removed;
}
