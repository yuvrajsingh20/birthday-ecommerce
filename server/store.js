/**
 * Persistence for gifts/orders (JSON on disk) and photo bytes (Supabase Storage when configured,
 * otherwise local files under DATA_DIR).
 *
 *   uploads/<id>.<ext>               photos uploaded while building (deleted after retention.uploadTtlMs)
 *   media/<giftId>/<photo>.<ext>     photos attached into a gift when it is created
 *   gifts/<giftId>.json              one gift
 *   orders/<orderId>.json            payment order -> gift index (webhooks, reconcile)
 *   payments/<paymentId>.json        payment -> gift index (refund webhooks)
 *
 * Every change to a gift goes through updateGift(): one change at a time per gift, applied to a fresh
 * read of its file, so a webhook, the checkout confirmation and the admin CLI can never undo each other.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { isId } from './security.js';
import { retention } from './business.js';
import * as sb from './supabase.js';

const DIRS = {
  uploads: path.join(config.dataDir, 'uploads'),
  media: path.join(config.dataDir, 'media'),
  gifts: path.join(config.dataDir, 'gifts'),
  orders: path.join(config.dataDir, 'orders'),
  payments: path.join(config.dataDir, 'payments'),
};
// Customer data: readable by the app's own user only (existing folders: chmod -R go-rwx DATA_DIR).
for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true, mode: 0o700 });

export const UPLOAD_TTL_MS = retention.uploadTtlMs;
export const PENDING_TTL_MS = retention.pendingTtlMs;
export const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const ORDER_ID_RE = /^[A-Za-z0-9_]{6,64}$/;
const PAYMENT_ID_RE = /^[A-Za-z0-9_]{6,64}$/;

let tmpSeq = 0;
async function writeJsonAtomic(file, data) {
  // Unique per write: two saves of one gift in the same millisecond used to share a temp file
  // (one rename then failed, or the file was left half-overwritten).
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 1), { mode: 0o600 });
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
  if (sb.supabaseEnabled) {
    await sb.uploadObject(sb.uploadPath(id, ext), buffer, sb.contentTypeFor(ext));
    return sb.uploadPath(id, ext);
  }
  const file = path.join(DIRS.uploads, `${id}.${ext}`);
  await fsp.writeFile(file, buffer, { flag: 'wx', mode: 0o600 });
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
  for (const ext of ['webp', 'jpg', 'png']) {
    const file = path.join(DIRS.uploads, `${id}.${ext}`);
    try {
      await fsp.access(file);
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
  const file = path.join(DIRS.uploads, `${id}.${ext}`);
  try {
    const buffer = await fsp.readFile(file);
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
  const file = path.join(DIRS.media, giftId, name);
  try {
    const buffer = await fsp.readFile(file);
    const ext = name.split('.').pop();
    return { buffer, contentType: sb.contentTypeFor(ext), size: buffer.length };
  } catch {
    return null;
  }
}

export const uploadsDir = DIRS.uploads;
export const mediaDir = DIRS.media;

/** Delete stale uploads (photos that never became part of a saved gift). */
export async function pruneUploads(maxAgeMs = UPLOAD_TTL_MS) {
  const now = Date.now();
  let removed = 0;
  if (sb.supabaseEnabled) {
    const rows = await sb.listObjects('uploads/').catch(() => []);
    const stale = [];
    for (const row of rows) {
      if (!row.name || String(row.name).endsWith('/')) continue;
      const created = row.created_at ? Date.parse(row.created_at) : 0;
      if (created && now - created > maxAgeMs) stale.push(`uploads/${row.name}`);
    }
    if (stale.length) {
      await sb.removeObjects(stale);
      removed += stale.length;
    }
  }
  for (const name of await fsp.readdir(DIRS.uploads).catch(() => [])) {
    const file = path.join(DIRS.uploads, name);
    const st = await fsp.stat(file).catch(() => null);
    if (st && now - st.mtimeMs > maxAgeMs) {
      await fsp.rm(file, { force: true });
      removed++;
    }
  }
  return removed;
}

/* ------------------------------------------------------------------ gifts */
const giftFile = (id) => path.join(DIRS.gifts, `${id}.json`);
const cache = new Map(); // giftId -> { gift, mtimeMs } (small, hot: lock screens hit it often)
const loading = new Map(); // giftId -> read in progress, so parallel requests share one object

function remember(gift, mtimeMs) {
  cache.delete(gift.id);
  cache.set(gift.id, { gift, mtimeMs });
  while (cache.size > 500) cache.delete(cache.keys().next().value);
}

async function mtimeOf(id) {
  const st = await fsp.stat(giftFile(id)).catch(() => null);
  return st ? st.mtimeMs : null;
}

/**
 * Read a gift (cached). The cache is checked against the file's modification time, so a change
 * written by another process (scripts/admin.mjs) is picked up on the next read.
 */
export async function getGift(id) {
  if (!isId(id)) return null;
  const hit = cache.get(id);
  if (hit) {
    const m = await mtimeOf(id);
    if (m === null) { cache.delete(id); return null; }
    if (m === hit.mtimeMs) return hit.gift;
  }
  // Two requests reading the same gift at once share one read (and one object).
  if (!loading.has(id)) {
    loading.set(id, (async () => {
      const m = await mtimeOf(id);
      const gift = await readJsonFile(giftFile(id));
      if (gift) remember(gift, m);
      return gift;
    })().finally(() => loading.delete(id)));
  }
  return loading.get(id);
}

/** Write a whole gift. Prefer updateGift() for changes to an existing gift. */
export async function saveGift(gift) {
  await writeJsonAtomic(giftFile(gift.id), gift);
  remember(gift, await mtimeOf(gift.id));
  return gift;
}

const locks = new Map(); // giftId -> tail of its change queue

/**
 * Change a gift safely: changes to one gift run one at a time, each on a fresh read of the file.
 * `mutator(gift)` edits the object in place (it may be async) and returns false to skip saving.
 * Resolves the saved (or unchanged) gift, or null when the gift does not exist.
 */
export function updateGift(id, mutator) {
  if (!isId(id)) return Promise.resolve(null);
  const prev = locks.get(id) || Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    const gift = await readJsonFile(giftFile(id));
    if (!gift) return null;
    const result = await mutator(gift);
    if (result === false) {
      remember(gift, await mtimeOf(id));
      return gift;
    }
    return saveGift(gift);
  });
  locks.set(id, run);
  run.catch(() => {}).finally(() => { if (locks.get(id) === run) locks.delete(id); });
  return run;
}

export async function giftExists(id) {
  try {
    await fsp.access(giftFile(id));
    return true;
  } catch {
    return false;
  }
}

/** Remove a gift record completely (only for unpaid gifts that were abandoned). */
export async function deleteGiftRecord(id) {
  if (!isId(id)) return;
  await fsp.rm(giftFile(id), { force: true });
  cache.delete(id);
}

/** Ids of every stored gift (for maintenance and the admin CLI). */
export async function listGiftIds() {
  const names = await fsp.readdir(DIRS.gifts).catch(() => []);
  return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter((id) => isId(id));
}

/** A gift read straight from disk, bypassing the cache (maintenance scans). */
export function readGiftFile(id) {
  return isId(id) ? readJsonFile(giftFile(id)) : Promise.resolve(null);
}

/**
 * Clear everything personal from a gift object (in place), keeping what accounting and support need:
 * id, status, timestamps, the owner-key hash (so the buyer can still open the invoice), the payment
 * record and the invoice number. Media files are removed separately with removeGiftMedia().
 */
export function purgeContent(gift, now = Date.now()) {
  gift.content = null;
  gift.contact = null;
  gift.hint = '';
  gift.pin = null;
  if (gift.analytics) {
    // Browser/session ids are personal data; the rest of the attribution (landing path, traffic type) is not.
    const { cid, sid, ...rest } = gift.analytics;
    void cid; void sid;
    gift.analytics = rest;
  }
  gift.purgedAt = now;
  return gift;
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
        } else {
          const buf = await fsp.readFile(found.file);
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

  const dir = path.join(DIRS.media, giftId);
  await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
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

/** Remove a gift's photo folder (on disk and in Supabase Storage). */
export async function removeGiftMedia(giftId) {
  if (!isId(giftId)) return;
  if (sb.supabaseEnabled) {
    const rows = await sb.listObjects(`media/${giftId}/`).catch(() => []);
    // list returns files under the prefix with just the filename in `.name`
    const clean = rows
      .filter((r) => r.name && !String(r.name).endsWith('/'))
      .map((r) => `media/${giftId}/${r.name}`);
    if (clean.length) await sb.removeObjects(clean);
  }
  await fsp.rm(path.join(DIRS.media, giftId), { recursive: true, force: true });
}

/* ------------------------------------------------------------------ orders + payments index */
export async function saveOrderIndex(orderId, giftId) {
  if (!ORDER_ID_RE.test(String(orderId))) return;
  await writeJsonAtomic(path.join(DIRS.orders, `${orderId}.json`), { orderId, giftId, at: Date.now() });
}

export async function giftIdForOrder(orderId) {
  if (!ORDER_ID_RE.test(String(orderId))) return null;
  const rec = await readJsonFile(path.join(DIRS.orders, `${orderId}.json`));
  return rec ? rec.giftId : null;
}

export async function deleteOrderIndex(orderId) {
  if (!ORDER_ID_RE.test(String(orderId))) return;
  await fsp.rm(path.join(DIRS.orders, `${orderId}.json`), { force: true });
}

export async function savePaymentIndex(paymentId, giftId, orderId = '') {
  if (!PAYMENT_ID_RE.test(String(paymentId))) return;
  await writeJsonAtomic(path.join(DIRS.payments, `${paymentId}.json`), { paymentId, giftId, orderId, at: Date.now() });
}

export async function giftIdForPayment(paymentId) {
  if (!PAYMENT_ID_RE.test(String(paymentId))) return null;
  const rec = await readJsonFile(path.join(DIRS.payments, `${paymentId}.json`));
  return rec ? rec.giftId : null;
}
