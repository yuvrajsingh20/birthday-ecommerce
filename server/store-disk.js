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

const dataRoot = /* turbopackIgnore: true */ config.dataDir;
const DIRS = {
  uploads: path.join(/* turbopackIgnore: true */ dataRoot, 'uploads'),
  media: path.join(/* turbopackIgnore: true */ dataRoot, 'media'),
  gifts: path.join(/* turbopackIgnore: true */ dataRoot, 'gifts'),
  orders: path.join(/* turbopackIgnore: true */ dataRoot, 'orders'),
  payments: path.join(/* turbopackIgnore: true */ dataRoot, 'payments'),
};

let diskReady = false;
/** Create DATA_DIR folders lazily (skipped entirely when Postgres is the gift store). */
export function ensureDiskDirs() {
  if (diskReady) return;
  for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  diskReady = true;
}

export const UPLOAD_TTL_MS = retention.uploadTtlMs;
export const PENDING_TTL_MS = retention.pendingTtlMs;
export const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const ORDER_ID_RE = /^[A-Za-z0-9_]{6,64}$/;
const PAYMENT_ID_RE = /^[A-Za-z0-9_]{6,64}$/;

let tmpSeq = 0;
/** A file's identity: inode + size + nanosecond mtime. Every atomic write makes a new inode. */
const sigOf = (st) => (st ? `${st.ino}:${st.size}:${st.mtimeNs}` : null);

/**
 * Write JSON atomically (temp file + rename) and return the new file's identity. The temp file's
 * inode becomes the final file's, so its stat taken before the rename can't be confused with a write
 * another process makes right after ours.
 */
async function writeJsonAtomic(file, data) {
  // Unique per write: two saves of one gift in the same millisecond used to share a temp file
  // (one rename then failed, or the file was left half-overwritten).
  const tmp = `${file}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  const handle = await fsp.open(tmp, 'wx', 0o600);
  let sig;
  try {
    await handle.writeFile(JSON.stringify(data, null, 1));
    sig = sigOf(await handle.stat({ bigint: true }));
  } finally {
    await handle.close();
  }
  await fsp.rename(tmp, file);
  return sig;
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
const UPLOAD_EXTS = ['webp', 'jpg', 'png'];

/** Prefer `preferExt` when known (from the upload URL) so Pay hits storage once, not three times. */
export async function findUpload(id, preferExt) {
  if (!isId(id, 12, 32)) return null;
  const preferred = UPLOAD_EXTS.includes(preferExt) ? preferExt : null;
  if (sb.supabaseEnabled) {
    if (preferred) {
      const objectPath = sb.uploadPath(id, preferred);
      if (await sb.objectExists(objectPath)) return { objectPath, ext: preferred, via: 'supabase' };
    }
    const rest = preferred ? UPLOAD_EXTS.filter((e) => e !== preferred) : UPLOAD_EXTS;
    const hits = await Promise.all(rest.map(async (ext) => {
      const objectPath = sb.uploadPath(id, ext);
      return (await sb.objectExists(objectPath)) ? { objectPath, ext, via: 'supabase' } : null;
    }));
    const hit = hits.find(Boolean);
    if (hit) return hit;
  }
  const diskOrder = preferred ? [preferred, ...UPLOAD_EXTS.filter((e) => e !== preferred)] : UPLOAD_EXTS;
  for (const ext of diskOrder) {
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

const PHOTO_FILE_RE = /^[A-Za-z0-9]{12,32}\.(webp|jpg|png)$/;

/**
 * Delete the original uploads of the named photo files (<uploadId>.<ext>), on disk and in Supabase.
 * Used once a gift is paid (its photos now live in media/<giftId>/) and when a gift is purged, so a
 * photo is never left reachable at /u/<file>. Throws when Supabase refuses, so the caller can retry.
 */
export async function removeUploads(files) {
  const names = (files || []).filter((f) => PHOTO_FILE_RE.test(String(f)));
  if (!names.length) return;
  for (const f of names) await fsp.rm(path.join(DIRS.uploads, f), { force: true });
  if (sb.supabaseEnabled) await sb.removeObjects(names.map((f) => `uploads/${f}`));
}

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
const cache = new Map(); // giftId -> { gift, sig } (small, hot: lock screens hit it often)
const loading = new Map(); // giftId -> read in progress, so parallel requests share one object

function remember(gift, sig) {
  cache.delete(gift.id);
  if (sig) cache.set(gift.id, { gift, sig });
  while (cache.size > 500) cache.delete(cache.keys().next().value);
}

async function fileSig(id) {
  return sigOf(await fsp.stat(giftFile(id), { bigint: true }).catch(() => null));
}

/**
 * Read a gift (cached). The cache is checked against the file's identity (inode, size, nanosecond
 * mtime), so a change written by another process (scripts/admin.mjs) is seen on the next read, even
 * within the same clock tick.
 */
export async function getGift(id) {
  if (!isId(id)) return null;
  const hit = cache.get(id);
  if (hit) {
    const sig = await fileSig(id);
    if (sig === null) { cache.delete(id); return null; }
    if (sig === hit.sig) return hit.gift;
  }
  // Two requests reading the same gift at once share one read (and one object).
  if (!loading.has(id)) {
    loading.set(id, (async () => {
      const sig = await fileSig(id);
      const gift = await readJsonFile(giftFile(id));
      // Only cache when the file didn't change while we read it.
      if (gift && sig && sig === await fileSig(id)) remember(gift, sig);
      return gift;
    })().finally(() => loading.delete(id)));
  }
  return loading.get(id);
}

/** Write a whole gift. Prefer updateGift() for changes to an existing gift. */
export async function saveGift(gift) {
  remember(gift, await writeJsonAtomic(giftFile(gift.id), gift));
  return gift;
}

/* ------------------------------------------------------------------ per-gift locking */
const locks = new Map(); // giftId -> tail of its change queue (this process)
const LOCK_STALE_MS = 60_000; // a lock older than this was left by a crashed process
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Exclusive lock file gifts/<id>.lock, shared by every process using DATA_DIR (the server and
 * scripts/admin.mjs). Waits up to ~20 s; a lock older than LOCK_STALE_MS is taken over.
 */
async function acquireFileLock(id) {
  return acquireLockFile(path.join(DIRS.gifts, `${id}.lock`), 'gift');
}

/** The lock-file loop behind acquireFileLock (also used for coupons.json). */
async function acquireLockFile(file, what) {
  for (let attempt = 0; ; attempt++) {
    try {
      const h = await fsp.open(file, 'wx', 0o600);
      await h.writeFile(`${process.pid} ${Date.now()}`);
      await h.close();
      return file;
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
    }
    const st = await fsp.stat(file).catch(() => null);
    if (st && Date.now() - st.mtimeMs > LOCK_STALE_MS) { await fsp.rm(file, { force: true }); continue; }
    if (attempt >= 400) throw Object.assign(new Error(`${what} is locked by another process`), { code: 'ELOCKED' });
    await sleep(Math.min(50, 5 + attempt * 2));
  }
}

/**
 * Run fn() while holding the gift's lock: one holder at a time per gift, across this process (queue)
 * and other processes (lock file). Never call updateGift/withGiftLock for the SAME gift inside fn:
 * it would wait for itself.
 */
export function withGiftLock(id, fn) {
  const prev = locks.get(id) || Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    const lockFile = await acquireFileLock(id);
    try {
      return await fn();
    } finally {
      await fsp.rm(lockFile, { force: true });
    }
  });
  locks.set(id, run);
  run.catch(() => {}).finally(() => { if (locks.get(id) === run) locks.delete(id); });
  return run;
}

/**
 * Change a gift safely: changes to one gift run one at a time (in every process), each on a fresh
 * read of the file. `mutator(gift)` edits the object in place (it may be async) and returns false to
 * skip saving. Resolves the saved (or unchanged) gift, or null when the gift does not exist.
 */
export function updateGift(id, mutator) {
  if (!isId(id)) return Promise.resolve(null);
  return withGiftLock(id, async () => {
    const gift = await readJsonFile(giftFile(id));
    if (!gift) return null;
    const result = await mutator(gift);
    if (result === false) {
      remember(gift, await fileSig(id));
      return gift;
    }
    return saveGift(gift);
  });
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

const LIST_GIFTS_CONCURRENCY = 32;

/** All gift records, read in parallel chunks (admin scans — avoids serial disk I/O). */
export async function listGifts() {
  const ids = await listGiftIds();
  const out = [];
  for (let i = 0; i < ids.length; i += LIST_GIFTS_CONCURRENCY) {
    const chunk = await Promise.all(ids.slice(i, i + LIST_GIFTS_CONCURRENCY).map((id) => readGiftFile(id)));
    for (const g of chunk) if (g) out.push(g);
  }
  return out;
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
  // Meta Conversions API context (IP address, user agent, browser ids): personal data. Keep only
  // the stamp that the purchase was reported.
  if (gift.meta) gift.meta = gift.meta.purchaseSentAt ? { purchaseSentAt: gift.meta.purchaseSentAt } : null;
  // The receipt's address too (server/mail.js): keep only that it was sent.
  if (gift.mail) gift.mail = gift.mail.purchaseSentAt ? { purchaseSentAt: gift.mail.purchaseSentAt } : null;
  gift.purgedAt = now;
  return gift;
}

/**
 * Attach uploaded photos into the gift's own folder so upload cleanup never breaks a gift.
 * On Supabase this copies objects; on disk it hard-links (or copies).
 */
export async function attachPhotos(giftId, photos) {
  // Copy every photo in parallel: sequential Storage/disk round trips were the main Pay delay.
  const attachOne = async (p) => {
    const found = await findUpload(p.uploadId, p.ext);
    if (!found) return null;
    const name = `${p.uploadId}.${found.ext}`;
    if (sb.supabaseEnabled) {
      const dest = sb.mediaPath(giftId, name);
      try {
        if (found.via === 'supabase') {
          await sb.copyObject(found.objectPath, dest);
        } else {
          const buf = await fsp.readFile(found.file);
          await sb.uploadObject(dest, buf, sb.contentTypeFor(found.ext));
        }
      } catch (err) {
        if (/not.?found|404|ENOENT/i.test(String(err.message || err.code))) return null;
        throw err;
      }
      return { file: name, caption: p.caption, w: p.w || 0, h: p.h || 0 };
    }
    const dir = path.join(DIRS.media, giftId);
    await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
    try {
      await linkOrCopy(found.file, path.join(dir, name));
    } catch (err) {
      if (err.code === 'ENOENT') return null; // the upload expired just now
      throw err;
    }
    return { file: name, caption: p.caption, w: p.w || 0, h: p.h || 0 };
  };
  const results = await Promise.all((photos || []).map(attachOne));
  return results.filter(Boolean);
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

/**
 * Remove a gift's photo folder (on disk and in Supabase Storage). `files` are the photo file names
 * the gift had (deleted by exact path, so a failing listing can't leave them behind); the folder is
 * also listed to catch anything else. Throws when Supabase fails, so callers keep a retry flag.
 */
export async function removeGiftMedia(giftId, files = []) {
  if (!isId(giftId)) return;
  if (sb.supabaseEnabled) {
    const paths = new Set((files || []).filter((f) => PHOTO_FILE_RE.test(String(f))).map((f) => `media/${giftId}/${f}`));
    // list returns files under the prefix with just the filename in `.name`
    const rows = await sb.listObjects(`media/${giftId}/`);
    for (const r of rows) if (r.name && !String(r.name).endsWith('/')) paths.add(`media/${giftId}/${r.name}`);
    if (paths.size) await sb.removeObjects([...paths]);
  }
  await fsp.rm(path.join(DIRS.media, giftId), { recursive: true, force: true });
}

/**
 * Delete some of a gift's photos (on disk and in Supabase Storage) and keep the rest: the buyer of a
 * recap can change its photos after payment. Throws when a file can't be deleted, like removeUploads.
 */
export async function removeMediaFiles(giftId, files) {
  const names = (files || []).filter((f) => PHOTO_FILE_RE.test(String(f)));
  if (!isId(giftId) || !names.length) return;
  for (const f of names) await fsp.rm(path.join(DIRS.media, giftId, f), { force: true });
  if (sb.supabaseEnabled) await sb.removeObjects(names.map((f) => sb.mediaPath(giftId, f)));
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

/* ------------------------------------------------------------------ coupons */
// DATA_DIR/coupons.json = { v: 1, coupons: [record, ...] } (server/coupons.js has the record shape).
// An array rather than an object keyed by code, so a code can never hit an object's built-in keys.
// Every change runs under coupons.lock, which scripts/admin.mjs shares (its maintenance and reconcile
// activate gifts, and so count coupon uses, from another process).
const COUPONS_FILE = path.join(/* turbopackIgnore: true */ dataRoot, 'coupons.json');
const COUPONS_LOCK = path.join(/* turbopackIgnore: true */ dataRoot, 'coupons.lock');
let couponQueue = Promise.resolve();

async function readCoupons() {
  const data = await readJsonFile(COUPONS_FILE);
  return data && Array.isArray(data.coupons) ? data.coupons.filter((c) => c && typeof c.code === 'string') : [];
}

/** Run fn(list) with the coupon list locked; fn returns { save, value } and may change list in place. */
function withCoupons(fn) {
  const run = couponQueue.catch(() => {}).then(async () => {
    await fsp.mkdir(dataRoot, { recursive: true, mode: 0o700 });
    const lockFile = await acquireLockFile(COUPONS_LOCK, 'coupon list');
    try {
      const list = await readCoupons();
      const { save = false, value } = (await fn(list)) || {};
      if (save) await writeJsonAtomic(COUPONS_FILE, { v: 1, coupons: list });
      return value;
    } finally {
      await fsp.rm(lockFile, { force: true });
    }
  });
  couponQueue = run;
  return run;
}

const findCoupon = (list, code) => list.find((c) => c.code === code) || null;

/** Every coupon, newest first. */
export async function listCoupons() {
  return (await readCoupons()).map((c) => ({ ...c })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function getCoupon(code) {
  const c = findCoupon(await readCoupons(), code);
  return c ? { ...c } : null;
}

/** Store a new coupon; throws { code: 'code_taken' } when the code exists. */
export function createCoupon(rec) {
  return withCoupons((list) => {
    if (findCoupon(list, rec.code)) throw Object.assign(new Error('coupon code already exists'), { code: 'code_taken' });
    list.push({ ...rec });
    return { save: true, value: { ...rec } };
  });
}

/** Switch a coupon on or off. The updated coupon, or null when there is no such code. */
export function setCouponActive(code, active) {
  return withCoupons((list) => {
    const c = findCoupon(list, code);
    if (!c) return { value: null };
    c.active = Boolean(active);
    c.updatedAt = Date.now();
    return { save: true, value: { ...c } };
  });
}

/** Delete a coupon. Orders that used it keep their price and their copy of the code. */
export function deleteCoupon(code) {
  return withCoupons((list) => {
    const i = list.findIndex((c) => c.code === code);
    if (i < 0) return { value: false };
    list.splice(i, 1);
    return { save: true, value: true };
  });
}

/** Take one use of a free coupon if it can still be used (on, not ended, under its limit). */
export function claimFreeCouponUse(code, now = Date.now()) {
  return withCoupons((list) => {
    const c = findCoupon(list, code);
    if (!c || c.kind !== 'free' || !c.active) return { value: false };
    if (c.expiresAt !== null && c.expiresAt !== undefined && now >= c.expiresAt) return { value: false };
    if (c.maxUses !== null && c.maxUses !== undefined && (c.usedCount || 0) >= c.maxUses) return { value: false };
    c.usedCount = (c.usedCount || 0) + 1;
    c.updatedAt = now;
    return { save: true, value: true };
  });
}

/** Count a paid use: always (the buyer has paid). A deleted coupon is simply not counted. */
export function recordCouponUse(code) {
  return withCoupons((list) => {
    const c = findCoupon(list, code);
    if (!c) return { value: false };
    c.usedCount = (c.usedCount || 0) + 1;
    c.updatedAt = Date.now();
    return { save: true, value: true };
  });
}

/* ------------------------------------------------------------------ settings */
// DATA_DIR/settings.json = { "<key>": "<value>", ... }: the local stand-in for the Setting table.
const SETTINGS_FILE = path.join(/* turbopackIgnore: true */ dataRoot, 'settings.json');

/** A shop setting, or null when it isn't set. */
export async function getSetting(key) {
  const all = await readJsonFile(SETTINGS_FILE);
  return all && Object.hasOwn(all, key) ? all[key] : null;
}
