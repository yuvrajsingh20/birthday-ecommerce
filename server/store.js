/**
 * Persistence facade: Postgres (Prisma) when config.useDb, otherwise local DATA_DIR JSON.
 * Photos use Supabase Storage when configured; on Vercel / useDb, Supabase is required.
 *
 * Disk and DB backends are loaded with dynamic import so Vercel tracing does not pull
 * the whole DATA_DIR filesystem helpers into every serverless function when useDb is on.
 */
import { config } from './config.js';

const impl = config.useDb
  ? await import('./store-db.js')
  : await import('./store-disk.js');

if (!config.useDb && impl.ensureDiskDirs) impl.ensureDiskDirs();

export const UPLOAD_TTL_MS = impl.UPLOAD_TTL_MS;
export const PENDING_TTL_MS = impl.PENDING_TTL_MS;
export const EXT = impl.EXT;
export const uploadsDir = impl.uploadsDir;
export const mediaDir = impl.mediaDir;

export const saveUpload = (...a) => impl.saveUpload(...a);
export const findUpload = (...a) => impl.findUpload(...a);
export const readUpload = (...a) => impl.readUpload(...a);
export const readMedia = (...a) => impl.readMedia(...a);
export const removeUploads = (...a) => impl.removeUploads(...a);
export const pruneUploads = (...a) => impl.pruneUploads(...a);
export const getGift = (...a) => impl.getGift(...a);
export const saveGift = (...a) => impl.saveGift(...a);
export const withGiftLock = (...a) => impl.withGiftLock(...a);
export const updateGift = (...a) => impl.updateGift(...a);
export const giftExists = (...a) => impl.giftExists(...a);
export const deleteGiftRecord = (...a) => impl.deleteGiftRecord(...a);
export const listGiftIds = (...a) => impl.listGiftIds(...a);
export const listGifts = (...a) => impl.listGifts(...a);
export const readGiftFile = (...a) => impl.readGiftFile(...a);
export const purgeContent = (...a) => impl.purgeContent(...a);
export const attachPhotos = (...a) => impl.attachPhotos(...a);
export const removeGiftMedia = (...a) => impl.removeGiftMedia(...a);
export const removeMediaFiles = (...a) => impl.removeMediaFiles(...a);
export const saveOrderIndex = (...a) => impl.saveOrderIndex(...a);
export const giftIdForOrder = (...a) => impl.giftIdForOrder(...a);
export const deleteOrderIndex = (...a) => impl.deleteOrderIndex(...a);
export const savePaymentIndex = (...a) => impl.savePaymentIndex(...a);
export const giftIdForPayment = (...a) => impl.giftIdForPayment(...a);
export const listCoupons = (...a) => impl.listCoupons(...a);
export const getCoupon = (...a) => impl.getCoupon(...a);
export const createCoupon = (...a) => impl.createCoupon(...a);
export const setCouponActive = (...a) => impl.setCouponActive(...a);
export const deleteCoupon = (...a) => impl.deleteCoupon(...a);
export const claimFreeCouponUse = (...a) => impl.claimFreeCouponUse(...a);
export const recordCouponUse = (...a) => impl.recordCouponUse(...a);
export const getSetting = (...a) => impl.getSetting(...a);
