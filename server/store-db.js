/**
 * Postgres-backed gift/order/payment store (Supabase Postgres via Prisma).
 * Photo bytes still go through server/supabase.js (required on Vercel).
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { isId } from './security.js';
import { retention } from './business.js';
import * as sb from './supabase.js';
import { getPrisma } from './prisma.js';

export const UPLOAD_TTL_MS = retention.uploadTtlMs;
export const PENDING_TTL_MS = retention.pendingTtlMs;
export const EXT = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const ORDER_ID_RE = /^[A-Za-z0-9_]{6,64}$/;
const PAYMENT_ID_RE = /^[A-Za-z0-9_]{6,64}$/;
const PHOTO_FILE_RE = /^[A-Za-z0-9]{12,32}\.(webp|jpg|png)$/;

// Keep path exports for routes that fall back to disk serveFile (unused when Supabase is on).
export const uploadsDir = path.join(config.dataDir, 'uploads');
export const mediaDir = path.join(config.dataDir, 'media');

const prisma = () => {
  const p = getPrisma();
  if (!p) throw new Error('DATABASE_URL is required for the Postgres store');
  return p;
};

const locks = new Map();

export async function saveUpload(id, ext, buffer) {
  if (!sb.supabaseEnabled) throw new Error('Supabase Storage is required when using the Postgres store');
  await sb.uploadObject(sb.uploadPath(id, ext), buffer, sb.contentTypeFor(ext));
  return sb.uploadPath(id, ext);
}

const UPLOAD_EXTS = ['webp', 'jpg', 'png'];

/** Prefer `preferExt` when known (from the upload URL) so Pay hits storage once, not three times. */
export async function findUpload(id, preferExt) {
  if (!isId(id, 12, 32)) return null;
  if (!sb.supabaseEnabled) return null;
  const preferred = UPLOAD_EXTS.includes(preferExt) ? preferExt : null;
  if (preferred) {
    const objectPath = sb.uploadPath(id, preferred);
    if (await sb.objectExists(objectPath)) return { objectPath, ext: preferred, via: 'supabase' };
  }
  const rest = preferred ? UPLOAD_EXTS.filter((e) => e !== preferred) : UPLOAD_EXTS;
  const hits = await Promise.all(rest.map(async (ext) => {
    const objectPath = sb.uploadPath(id, ext);
    return (await sb.objectExists(objectPath)) ? { objectPath, ext, via: 'supabase' } : null;
  }));
  return hits.find(Boolean) || null;
}

export async function readUpload(id, ext) {
  if (!isId(id, 12, 32) || !['webp', 'jpg', 'png'].includes(ext)) return null;
  if (!sb.supabaseEnabled) return null;
  const hit = await sb.downloadObject(sb.uploadPath(id, ext));
  return hit ? { ...hit, ext } : null;
}

export async function readMedia(giftId, name) {
  if (!isId(giftId) || !PHOTO_FILE_RE.test(name)) return null;
  if (!sb.supabaseEnabled) return null;
  return sb.downloadObject(sb.mediaPath(giftId, name));
}

export async function removeUploads(files) {
  const names = (files || []).filter((f) => PHOTO_FILE_RE.test(String(f)));
  if (!names.length || !sb.supabaseEnabled) return;
  await sb.removeObjects(names.map((f) => `uploads/${f}`));
}

export async function pruneUploads(maxAgeMs = UPLOAD_TTL_MS) {
  if (!sb.supabaseEnabled) return 0;
  const now = Date.now();
  const rows = await sb.listObjects('uploads/').catch(() => []);
  const stale = [];
  for (const row of rows) {
    if (!row.name || String(row.name).endsWith('/')) continue;
    const created = row.created_at ? Date.parse(row.created_at) : 0;
    if (created && now - created > maxAgeMs) stale.push(`uploads/${row.name}`);
  }
  if (stale.length) await sb.removeObjects(stale);
  return stale.length;
}

export async function getGift(id) {
  if (!isId(id)) return null;
  const row = await prisma().gift.findUnique({ where: { id } });
  return row ? row.data : null;
}

export async function saveGift(gift) {
  const data = gift;
  await prisma().gift.upsert({
    where: { id: gift.id },
    create: { id: gift.id, status: gift.status || 'pending', data, createdAt: new Date(gift.createdAt || Date.now()) },
    update: { status: gift.status || 'pending', data },
  });
  return gift;
}

export function withGiftLock(id, fn) {
  const prev = locks.get(id) || Promise.resolve();
  const run = prev.catch(() => {}).then(() => fn());
  locks.set(id, run);
  run.catch(() => {}).finally(() => { if (locks.get(id) === run) locks.delete(id); });
  return run;
}

export function updateGift(id, mutator) {
  if (!isId(id)) return Promise.resolve(null);
  return withGiftLock(id, async () => {
    const gift = await getGift(id);
    if (!gift) return null;
    const result = await mutator(gift);
    if (result === false) return gift;
    return saveGift(gift);
  });
}

export async function giftExists(id) {
  if (!isId(id)) return false;
  const row = await prisma().gift.findUnique({ where: { id }, select: { id: true } });
  return Boolean(row);
}

export async function deleteGiftRecord(id) {
  if (!isId(id)) return;
  await prisma().gift.delete({ where: { id } }).catch(() => {});
}

export async function listGiftIds() {
  const rows = await prisma().gift.findMany({ select: { id: true } });
  return rows.map((r) => r.id).filter((id) => isId(id));
}

/** All gift records in one query (admin scans — avoids N+1 round trips). */
export async function listGifts() {
  const rows = await prisma().gift.findMany({ select: { data: true } });
  return rows.map((r) => r.data).filter((g) => g && typeof g === 'object' && isId(g.id));
}

export async function readGiftFile(id) {
  return getGift(id);
}

export function purgeContent(gift, now = Date.now()) {
  gift.content = null;
  gift.contact = null;
  gift.hint = '';
  gift.pin = null;
  if (gift.analytics) {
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

export async function attachPhotos(giftId, photos) {
  if (!sb.supabaseEnabled) throw new Error('Supabase Storage is required when using the Postgres store');
  // Copy every photo in parallel: sequential Storage round trips were the main Pay delay.
  const results = await Promise.all((photos || []).map(async (p) => {
    const found = await findUpload(p.uploadId, p.ext);
    if (!found) return null;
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
      if (/not.?found|404|ENOENT/i.test(String(err.message || err.code))) return null;
      throw err;
    }
    return { file: name, caption: p.caption, w: p.w || 0, h: p.h || 0 };
  }));
  return results.filter(Boolean);
}

export async function removeGiftMedia(giftId, files = []) {
  if (!isId(giftId) || !sb.supabaseEnabled) return;
  const paths = new Set((files || []).filter((f) => PHOTO_FILE_RE.test(String(f))).map((f) => `media/${giftId}/${f}`));
  const rows = await sb.listObjects(`media/${giftId}/`);
  for (const r of rows) if (r.name && !String(r.name).endsWith('/')) paths.add(`media/${giftId}/${r.name}`);
  if (paths.size) await sb.removeObjects([...paths]);
}

/** Delete some of a gift's photos and keep the rest (the buyer of a recap can change its photos after payment). */
export async function removeMediaFiles(giftId, files) {
  const names = (files || []).filter((f) => PHOTO_FILE_RE.test(String(f)));
  if (!isId(giftId) || !names.length || !sb.supabaseEnabled) return;
  await sb.removeObjects(names.map((f) => sb.mediaPath(giftId, f)));
}

export async function saveOrderIndex(orderId, giftId) {
  if (!ORDER_ID_RE.test(String(orderId))) return;
  await prisma().orderIndex.upsert({
    where: { orderId },
    create: { orderId, giftId, at: BigInt(Date.now()) },
    update: { giftId, at: BigInt(Date.now()) },
  });
}

export async function giftIdForOrder(orderId) {
  if (!ORDER_ID_RE.test(String(orderId))) return null;
  const row = await prisma().orderIndex.findUnique({ where: { orderId } });
  return row ? row.giftId : null;
}

export async function deleteOrderIndex(orderId) {
  if (!ORDER_ID_RE.test(String(orderId))) return;
  await prisma().orderIndex.delete({ where: { orderId } }).catch(() => {});
}

export async function savePaymentIndex(paymentId, giftId, orderId = '') {
  if (!PAYMENT_ID_RE.test(String(paymentId))) return;
  await prisma().paymentIndex.upsert({
    where: { paymentId },
    create: { paymentId, giftId, orderId, at: BigInt(Date.now()) },
    update: { giftId, orderId, at: BigInt(Date.now()) },
  });
}

export async function giftIdForPayment(paymentId) {
  if (!PAYMENT_ID_RE.test(String(paymentId))) return null;
  const row = await prisma().paymentIndex.findUnique({ where: { paymentId } });
  return row ? row.giftId : null;
}

/* ------------------------------------------------------------------ coupons */
/** A coupon row as a plain record: BigInt/Date fields become numbers, so it can go into JSON. */
function couponRecord(row) {
  if (!row) return null;
  const ms = (d) => (d instanceof Date ? d.getTime() : d === null || d === undefined ? null : Number(d));
  return {
    code: row.code,
    kind: row.kind,
    amountInr: row.amountInr,
    active: row.active,
    maxUses: row.maxUses ?? null,
    usedCount: row.usedCount,
    expiresAt: ms(row.expiresAt),
    createdAt: ms(row.createdAt),
    updatedAt: ms(row.updatedAt),
  };
}

/**
 * Run a coupon query. A missing table (the coupons migration not applied to this database yet) is
 * reported with code 'coupons_unavailable'; routes answer 503 and checkout without a coupon is unaffected.
 */
async function couponCall(fn) {
  try {
    return await fn(prisma());
  } catch (err) {
    const msg = String((err && err.message) || '');
    if ((err && err.code === 'P2021') || /relation "?Coupon"? does not exist|table .*Coupon.* does not exist/i.test(msg)) {
      throw Object.assign(new Error('coupons table missing: run `npm run prisma:migrate`'), { code: 'coupons_unavailable' });
    }
    throw err;
  }
}

/** Every coupon, newest first. */
export function listCoupons() {
  return couponCall(async (p) => (await p.coupon.findMany({ orderBy: { createdAt: 'desc' } })).map(couponRecord));
}

export function getCoupon(code) {
  return couponCall(async (p) => couponRecord(await p.coupon.findUnique({ where: { code } })));
}

/** Store a new coupon; throws { code: 'code_taken' } when the code exists. */
export function createCoupon(rec) {
  return couponCall(async (p) => {
    try {
      return couponRecord(await p.coupon.create({
        data: {
          code: rec.code,
          kind: rec.kind,
          amountInr: rec.amountInr,
          active: rec.active,
          maxUses: rec.maxUses,
          usedCount: 0,
          expiresAt: rec.expiresAt === null || rec.expiresAt === undefined ? null : BigInt(rec.expiresAt),
          createdAt: new Date(rec.createdAt || Date.now()),
        },
      }));
    } catch (err) {
      if (err && err.code === 'P2002') throw Object.assign(new Error('coupon code already exists'), { code: 'code_taken' });
      throw err;
    }
  });
}

/** Switch a coupon on or off. The updated coupon, or null when there is no such code. */
export function setCouponActive(code, active) {
  return couponCall(async (p) => {
    const { count } = await p.coupon.updateMany({ where: { code }, data: { active: Boolean(active) } });
    return count ? couponRecord(await p.coupon.findUnique({ where: { code } })) : null;
  });
}

/** Delete a coupon. Orders that used it keep their price and their copy of the code. */
export function deleteCoupon(code) {
  return couponCall(async (p) => (await p.coupon.deleteMany({ where: { code } })).count > 0);
}

/**
 * Take one use of a free coupon if it can still be used. One conditional UPDATE, so two buyers on
 * different serverless instances can never both take the last use. (Raw SQL skips @updatedAt, so it
 * is set here.)
 */
export function claimFreeCouponUse(code, now = Date.now()) {
  return couponCall(async (p) => {
    const n = await p.$executeRaw`UPDATE "Coupon" SET "usedCount" = "usedCount" + 1, "updatedAt" = NOW()
      WHERE "code" = ${code} AND "kind" = 'free' AND "active" = true
        AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
        AND ("expiresAt" IS NULL OR "expiresAt" > ${BigInt(now)})`;
    return n === 1;
  });
}

/** Count a paid use: always (the buyer has paid). A deleted coupon is simply not counted. */
export function recordCouponUse(code) {
  return couponCall(async (p) => (await p.coupon.updateMany({ where: { code }, data: { usedCount: { increment: 1 } } })).count > 0);
}

/* ------------------------------------------------------------------ settings */
/** A shop setting (Setting table), or null when it isn't set. */
export async function getSetting(key) {
  const row = await prisma().setting.findUnique({ where: { key } });
  return row ? row.value : null;
}
