/**
 * API + page routes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { HttpError, sendJson, readBody, readJson, serveFile, clientIp, clientAddress, allowFrame, YOUTUBE_PLAYER } from './http.js';
import { RateLimiter, randomId, secretToken, sha256, hashPin, verifyPin, safeEqual } from './security.js';
import * as store from './store.js';
import * as payments from './payments.js';
import { validateGiftPayload, validateRecapEdit, photoSlots, ValidationError } from './validate.js';
import { validateCardPayload, validateCardEdit } from './validate-cards.js';
import { handleSite, notFoundPage, canonicalRedirect } from './site/index.js';
import { analyticsMetaTags } from './site/seo.js';
import { cleanAttribution } from './analytics.js';
import * as meta from './meta.js';
import { runAfterResponse } from './background.js';
import * as orders from './orders.js';
import * as ledger from './ledger.js';
import { isChristmas, isMixtape, isRecap, linkPreview, occasionField, shortName } from './occasion.js';
import { cardOf, isCard, isOpen } from './cards.js';
import { preloadTags } from './preload.js';
import { publicBusinessConfig, policy } from './business.js';
import { sampleInvoice, invoiceView } from './invoices.js';
import * as admin from './admin.js';
import * as coupons from './coupons.js';
import { songReader, CHRISTMAS_SONG } from './music.js';
import { songLookup } from './song-meta.js';
import { youtubeWatchUrl } from './youtube.js';
import { openDays } from './link-life.js';
// Business/policy {{tokens}} for content pages. Imported here, not only in server/index.js: on
// Vercel the entry is app/route-handler.js -> web-adapter.js -> this file, and without it every
// policy page and /pricing went out with raw {{polPrice}}, {{bizLegalName}}... tokens.
import './policy-tokens.js';

const PUBLIC = path.join(ROOT, 'public');
const limiter = new RateLimiter();
// The setting may name a file that no longer ships (an old DATA_DIR/settings.json): not answered then.
const christmasSong = songReader(store.getSetting, { exists: (song) => fs.existsSync(path.join(PUBLIC, song)) });
const songMeta = songLookup(fetch);

/* ------------------------------------------------------------------ helpers */
function baseUrl(req) {
  if (config.baseUrl) return config.baseUrl;
  const proto = config.trustProxy && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0] : (req.socket.encrypted ? 'https' : 'http');
  return `${proto}://${req.headers.host || `localhost:${config.port}`}`;
}

function limit(req, bucket, max, windowMs) {
  const r = limiter.hit(`${bucket}:${clientIp(req)}`, max, windowMs);
  if (!r.ok) throw new HttpError(429, 'rate_limited', { retryAfter: r.retryAfter });
}

/** 'missing' | 'pending' | 'active' | 'expired' | 'deleted' | 'revoked' (see orders.js). */
const giftStatus = orders.giftStatus;
const isClosed = (status) => status === 'deleted' || status === 'revoked';

/** Only a paid gift whose link is still open goes on; for any other the error says why. */
function requireActive(gift) {
  const status = giftStatus(gift);
  if (status === 'missing') throw new HttpError(404, 'not_found');
  if (status === 'expired') throw new HttpError(410, 'expired', { openDays: openDays(gift) });
  if (isClosed(status)) throw new HttpError(410, 'removed');
  if (status !== 'active') throw new HttpError(409, 'not_ready');
}

/** The result of a validator, or 400 with the field that is wrong. */
function validated(validate) {
  try {
    return validate();
  } catch (err) {
    if (err instanceof ValidationError) throw new HttpError(400, 'invalid', { field: err.field, reason: err.reason });
    throw err;
  }
}

function shareUrl(req, gift) {
  return `${baseUrl(req)}/g/${gift.id}`;
}

function ownerOk(gift, key) {
  return gift && typeof key === 'string' && key.length > 10 && safeEqual(sha256(key), gift.ownerKeyHash);
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ API handlers */
function exitDiscountInr() {
  const off = config.exitDiscountInr;
  return off > 0 && off < config.priceInr ? off : 0;
}

async function getConfig(req, res) {
  sendJson(res, 200, {
    brand: config.brandName,
    price: {
      amount: config.priceInr,
      mrp: config.mrpInr > config.priceInr ? config.mrpInr : 0,
      currency: 'INR',
      exitDiscount: exitDiscountInr(),
    },
    payments: { provider: payments.provider(), keyId: payments.provider() === 'razorpay' ? config.razorpay.keyId : null },
    music: { url: config.musicUrl || null, theme: config.musicTheme },
    video: { url: config.videoUrl || null },
    limits: config.limits,
    linkExpiryDays: config.linkExpiryDays,
    supportWhatsApp: config.supportWhatsApp || null,
    // Who sells it, how to reach them, tax and policy links: shown at checkout and in the share sheet.
    business: publicBusinessConfig(),
  });
}

/**
 * The film no longer asks this (it always plays CHRISTMAS_SONG); pages open on the old film do. The
 * 'christmas.song' setting when it names a shipped MP3, else CHRISTMAS_SONG (server/music.js). Not part
 * of /api/config, which every page waits for and which needs no database.
 */
async function getChristmasSong(req, res) {
  // Never send null: a cold database would otherwise leave an old page guessing.
  sendJson(res, 200, { song: (await christmasSong()) || CHRISTMAS_SONG });
}

function sniffImage(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Photo uploads per address per hour: 12 full gifts of the biggest kind (a family, an office or a mobile network can share one address). */
const UPLOADS_PER_IP = 12 * Math.max(config.limits.photos, config.limits.mixtapePhotos);

async function postUpload(req, res) {
  limit(req, 'upload', UPLOADS_PER_IP, 3600 * 1000);
  if (config.useDb || config.onVercel) {
    const { supabaseEnabled } = await import('./supabase.js');
    if (!supabaseEnabled) throw new HttpError(503, 'storage_unavailable');
  }
  const declared = String(req.headers['content-type'] || '').split(';')[0].trim();
  if (!store.EXT[declared]) throw new HttpError(415, 'unsupported_type');
  const buf = await readBody(req, config.limits.uploadBytes);
  const actual = sniffImage(buf);
  if (!actual) throw new HttpError(415, 'not_an_image');
  const id = randomId(20);
  const ext = store.EXT[actual];
  await store.saveUpload(id, ext, buf);
  sendJson(res, 201, { id, url: `/u/${id}.${ext}` });
}

/**
 * A coupon a buyer typed, if it can be used now; otherwise HttpError(status, 'coupon_invalid',
 * { reason: 'not_found' | 'expired' | 'used_up' }). A switched-off code reads as not_found.
 */
async function liveCoupon(raw, status) {
  const code = coupons.normalizeCode(raw);
  if (!coupons.isCode(code)) throw new HttpError(status, 'coupon_invalid', { reason: 'not_found' });
  let c;
  try {
    c = await store.getCoupon(code);
  } catch (err) {
    throw coupons.storeError(err);
  }
  const state = c ? coupons.couponStatus(c) : 'missing';
  if (state !== 'live') throw new HttpError(status, 'coupon_invalid', { reason: coupons.publicReason(state) });
  return c;
}

/** The checkout's coupon box: is this code usable, and what does it take off? */
async function postCouponCheck(req, res) {
  limit(req, 'coupon', 20, 600 * 1000);
  const body = await readJson(req, 4096);
  const c = await liveCoupon(body.code, 404);
  sendJson(res, 200, { coupon: coupons.publicView(c, config.priceInr) });
}

async function postGift(req, res) {
  limit(req, 'gift', 20, 3600 * 1000);
  if (payments.provider() === 'none') throw new HttpError(503, 'payments_unavailable');
  const body = await readJson(req);
  const data = validated(() => (isCard(body) ? validateCardPayload(body) : validateGiftPayload(body)));
  const open = isOpen(data); // an invitation: anyone with the link opens it, so there is no PIN to keep
  // The amount is always computed here: the browser can only name a coupon code and ask for the
  // comeback offer. The coupon is checked before anything is stored or copied, so a refused code
  // leaves nothing behind; a code that ended since the buyer applied it is refused (409), never
  // charged at another price than the one they saw. Without a code the coupon store isn't touched.
  const hasCoupon = body.coupon !== undefined && body.coupon !== null && body.coupon !== '';
  const coupon = hasCoupon ? await liveCoupon(body.coupon, 409) : null;
  const price = coupons.priceFor({ priceInr: config.priceInr, exitOffInr: exitDiscountInr(), exit: body.offer === 'exit', coupon });
  // A free coupon: nothing to pay, so no Razorpay order; the gift is made on confirmation.
  const free = price.amountInr === 0;
  let id = randomId(10);
  while (await store.giftExists(id)) id = randomId(10);
  const ownerKey = secretToken();
  const offer = price.applied === 'exit' ? 'exit' : null;
  // The coupon as it was when ordered: the admin can switch it off or delete it later.
  const usedCoupon = price.applied === 'coupon' ? { code: price.coupon.code, kind: price.coupon.kind, offInr: price.offInr } : null;
  // Razorpay order needs only gift id + amount: start it with photo copy + PIN hash so Pay waits
  // for the slowest of the three, not the sum. Unpaid orders expire on Razorpay if photos fail.
  const orderNotes = { ...(offer ? { offer } : {}), ...(usedCoupon ? { coupon: usedCoupon.code } : {}), ...occasionField(data) };
  const orderAttempt = free
    ? Promise.resolve({ ok: true, order: null })
    : payments.createOrder({ giftId: id, amountPaise: price.amountInr * 100, notes: orderNotes })
      .then((order) => ({ ok: true, order }))
      .catch((err) => ({ ok: false, err }));
  const [photos, pinHash, orderResult] = await Promise.all([
    store.attachPhotos(id, data.photos),
    open ? null : hashPin(data.pin),
    orderAttempt,
  ]);
  if (photos.length < data.photos.length) {
    // No gift file will point at them, so cleanup would never find them.
    await store.removeGiftMedia(id).catch((err) => console.error('[gift] media cleanup failed', orders.logId(id), err.message || err));
    throw new HttpError(409, 'photo_missing', { missing: data.photos.length - photos.length });
  }
  // attachPhotos answers in the same order but doesn't know a recap's or a card's slots.
  data.photos.forEach((p, i) => { if (p.slot) photos[i].slot = p.slot; });
  if (!free && !orderResult.ok) {
    const err = orderResult.err || {};
    console.error('[pay] order failed', err.detail || err.message);
    await ledger.record('order_failed', { giftId: id, amount: price.amountInr * 100, currency: 'INR', note: err.detail || err.message });
    throw new HttpError(err.status || 502, 'order_failed');
  }
  const order = orderResult.order;

  const gift = {
    id,
    v: 1,
    status: 'pending',
    createdAt: Date.now(),
    ownerKeyHash: sha256(ownerKey),
    // The hash opens the gift; the sealed copy lets the owner admin give a lost PIN back to the buyer.
    pin: open ? null : { len: data.pinLength, ...pinHash, ...admin.pinCopy(id, data.pin) },
    hint: data.hint,
    lang: data.lang,
    ...occasionField(data),
    content: { ...data.content, photos },
    contact: data.contact,
    payment: {
      provider: free ? 'free' : payments.provider(),
      amount: price.amountInr * 100,
      currency: 'INR',
      ...(order ? { orderId: order.orderId } : {}),
      ...(offer ? { offer } : {}),
      ...(usedCoupon ? { coupon: usedCoupon } : {}),
    },
    // Where the buyer came from (landing page, traffic type, GA client id). No personal data.
    analytics: cleanAttribution(body.analytics),
    // Meta Conversions API only (server/meta.js): the browser's _fbp/_fbc ids, IP address and user
    // agent, used to match this order's events to Meta ads. Dropped once the purchase is reported.
    // Free orders are never reported to Meta, so nothing is kept for them.
    meta: free ? null : meta.captureContext({ input: body.meta, ip: clientAddress(req), userAgent: req.headers['user-agent'] }),
    // The checkout states that paying accepts the Terms: keep which version was in force
    // (evidence for disputes, which can be raised up to 120 days later).
    consent: { policiesVersion: policy.lastUpdated, at: Date.now() },
  };

  const notes = `policies ${policy.lastUpdated}${offer ? `; offer ${offer}` : ''}${usedCoupon ? `; coupon ${usedCoupon.code}` : ''}${isChristmas(gift) ? '; christmas' : ''}${isMixtape(gift) ? '; mixtape' : isRecap(gift) ? '; recap' : ''}${isCard(gift) ? `; ${gift.occasion}` : ''}`;
  if (free) {
    // No order, no order index, no Meta event: confirmation activates the gift and takes the
    // coupon's use then (refused if the coupon ended meanwhile).
    await Promise.all([
      store.saveGift(gift),
      ledger.record('order_created', { giftId: id, amount: 0, currency: 'INR', via: 'free', note: notes }),
    ]);
    sendJson(res, 201, {
      giftId: id,
      ownerKey,
      meta: null,
      payment: {
        provider: 'free',
        orderId: null,
        amount: 0,
        currency: 'INR',
        keyId: null,
        name: config.brandName,
        prefill: { contact: data.contact.phone ? `+91${data.contact.phone}` : '', email: data.contact.email },
      },
    });
    return;
  }

  // One gift write (order id already set) in parallel with the order index and ledger.
  await Promise.all([
    store.saveGift(gift),
    store.saveOrderIndex(order.orderId, id),
    ledger.record('order_created', {
      giftId: id,
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      via: order.provider,
      note: notes,
    }),
  ]);

  // The buyer pressed Pay: tell Meta from the server too (the browser sends the same event id).
  runAfterResponse(() => meta.sendAddPaymentInfo(gift), 'meta AddPaymentInfo');

  sendJson(res, 201, {
    giftId: id,
    ownerKey,
    // Ids for the browser's copies of the Meta events, so Meta counts each event once.
    meta: meta.eventIds(id),
    payment: {
      provider: order.provider,
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      keyId: order.keyId || null,
      name: config.brandName,
      prefill: { contact: data.contact.phone ? `+91${data.contact.phone}` : '', email: data.contact.email },
    },
  });
}

async function postConfirm(req, res, { id }) {
  limit(req, 'confirm', 30, 600 * 1000);
  const gift = await store.getGift(id);
  if (!gift) throw new HttpError(404, 'not_found');
  const body = await readJson(req);
  if (!ownerOk(gift, body.ownerKey)) throw new HttpError(403, 'forbidden');

  let current = gift;
  // A different payment for a gift that is already paid (two tabs) or closed (deleted while the
  // checkout was open): make sure it is recorded for a refund, then answer as usual.
  if ((gift.status === 'active' || isClosed(gift.status)) && gift.payment.provider === 'razorpay') await recordExtraPayment(gift, body);
  if (isClosed(gift.status)) throw new HttpError(410, 'removed');
  if (gift.status !== 'active') {
    if (gift.payment.provider === 'free') {
      // A free coupon order: nothing to pay. The coupon's use is taken as the gift is activated, and
      // refused (410) when the coupon was switched off, ended or used up since it was applied.
      const r = await orders.activate(id, { method: 'coupon', via: 'coupon' });
      if (r.couponEnded) throw new HttpError(410, 'coupon_ended');
      current = r.gift;
    } else if (gift.payment.provider === 'demo') {
      if (payments.provider() !== 'demo') throw new HttpError(402, 'payment_required');
      current = (await orders.activate(id, { paymentId: 'demo', method: 'demo', via: 'demo' })).gift;
    } else {
      const orderId = String(body.razorpay_order_id || '');
      const paymentId = String(body.razorpay_payment_id || '');
      const log = { giftId: id, orderId, paymentId, via: 'checkout' };
      if (orderId !== gift.payment.orderId) {
        await ledger.record('confirm_rejected', { ...log, code: 'order_mismatch' });
        throw new HttpError(400, 'order_mismatch');
      }
      if (!payments.verifyCheckoutSignature({ orderId, paymentId, signature: String(body.razorpay_signature || '') })) {
        await ledger.record('confirm_rejected', { ...log, code: 'bad_signature' });
        throw new HttpError(400, 'bad_signature');
      }
      // The signature proves Razorpay authorised this payment for this order. Before handing over the
      // gift, also confirm with Razorpay that it is captured, for this gift's amount and currency.
      const check = await orders.verifyGatewayPayment(gift, paymentId);
      if (!check.ok) {
        await ledger.record('confirm_unverified', { ...log, code: check.code, status: check.status, note: check.detail });
        if (check.code === 'gateway_unavailable' || check.code === 'gateway_error') throw new HttpError(503, 'gateway_unavailable', { retry: true });
        if (check.code === 'payment_not_captured' || check.code === 'capture_failed') throw new HttpError(402, 'payment_not_captured');
        throw new HttpError(400, check.code === 'payment_mismatch' ? 'payment_mismatch' : 'payment_not_found');
      }
      current = (await orders.activate(id, { paymentId, method: check.payment.method, via: 'checkout' })).gift;
    }
  }
  if (!current || current.status !== 'active') throw new HttpError(409, 'not_active');
  sendJson(res, 200, { status: 'active', url: shareUrl(req, current), expiresAt: current.expiresAt, invoiceNo: current.invoiceNo || null });
}

/**
 * A signed checkout payment that isn't the one the gift was paid with. Captured: recorded through
 * orders.handleCaptured (duplicate or closed-gift payment, flagged for refund). Only authorized: we
 * don't capture it (Razorpay releases uncaptured payments); it is logged for review.
 */
async function recordExtraPayment(gift, body) {
  const orderId = String(body.razorpay_order_id || '');
  const paymentId = String(body.razorpay_payment_id || '');
  if (!paymentId || paymentId === gift.payment.paymentId || orderId !== gift.payment.orderId) return;
  if ((gift.payment.duplicates || []).some((d) => d.paymentId === paymentId)) return;
  if (!payments.verifyCheckoutSignature({ orderId, paymentId, signature: String(body.razorpay_signature || '') })) return;
  try {
    const p = payments.paymentSummary(await payments.fetchPayment(paymentId));
    if (!p) return;
    if (p.status === 'captured') await orders.handleCaptured({ orderId, payment: p, via: 'checkout' });
    else if (p.status === 'authorized') await ledger.record('extra_payment_authorized', { giftId: gift.id, orderId, paymentId, amount: p.amount, currency: p.currency, via: 'checkout', status: 'needs_review', note: 'second payment for this gift, not captured by us' });
  } catch (err) {
    await ledger.record('extra_payment_unchecked', { giftId: gift.id, orderId, paymentId, via: 'checkout', status: 'needs_review', note: err.message });
  }
}

async function getOwner(req, res, { id }) {
  limit(req, 'owner', 120, 600 * 1000);
  const gift = await store.getGift(id);
  if (!gift) throw new HttpError(404, 'not_found');
  // Header only: a key in the URL would end up in proxy and access logs.
  if (!ownerOk(gift, req.headers['x-owner-key'])) throw new HttpError(403, 'forbidden');
  // Paid, but the tab closed before the confirmation: ask Razorpay and finish it now.
  const { gift: latest, orderState } = await orders.reconcileGiftState(gift, 'reconcile');
  const status = giftStatus(latest);
  sendJson(res, 200, {
    status,
    url: status === 'active' ? shareUrl(req, latest) : null,
    expiresAt: latest.expiresAt || null,
    recipient: latest.content ? latest.content.recipient : '',
    invoiceNo: latest.invoiceNo || null,
    // Pending only: 'unpaid' once Razorpay confirmed nothing was paid on the order, 'unknown' when it
    // could not tell. The builder replaces an order made at an old price only when it is 'unpaid'.
    orderState: status === 'pending' ? orderState : null,
  });
}

async function getGiftMeta(req, res, { id }) {
  limit(req, 'meta', 240, 600 * 1000);
  const gift = await store.getGift(id);
  const status = giftStatus(gift);
  if (status === 'missing') throw new HttpError(404, 'not_found');
  if (status !== 'active') {
    // Deleted on request or cancelled with a refund: the recipient just sees that it is gone.
    sendJson(res, 200, { id, status: isClosed(status) ? 'removed' : status, lang: gift.lang, ...occasionField(gift), ...(status === 'expired' ? { openDays: openDays(gift) } : {}) });
    return;
  }
  sendJson(res, 200, {
    id,
    status,
    recipient: gift.content.recipient,
    sender: gift.content.sender,
    hint: gift.hint || '',
    pinLength: gift.pin ? gift.pin.len : 0,
    ...(isOpen(gift) ? { open: true } : {}),
    lang: gift.lang,
    ...occasionField(gift),
    expiresAt: gift.expiresAt,
  });
}

/** Everything the film shows: the answer to the right PIN, or to opening an invitation. */
function filmAnswer(gift) {
  const c = gift.content;
  return {
    id: gift.id,
    recipient: c.recipient,
    sender: c.sender,
    age: c.age,
    cake: c.cake,
    reasons: c.reasons,
    letter: c.letter,
    lang: gift.lang,
    ...(isChristmas(gift) ? { ...occasionField(gift), tree: c.tree } : {}),
    ...(isMixtape(gift) ? { ...occasionField(gift), group: c.group, moments: c.moments, wishes: c.wishes }
      : isRecap(gift) ? { ...occasionField(gift), moments: c.moments, wishes: c.wishes, songTitle: c.songTitle, songArtist: c.songArtist || '', songUrl: c.songUrl || '' } : {}),
    ...(isCard(gift) ? { ...occasionField(gift), card: c.card } : {}),
    photos: c.photos.map((p) => ({ url: `/m/${gift.id}/${p.file}`, caption: p.caption, w: p.w, h: p.h, ...(p.slot ? { slot: p.slot } : {}) })),
    expiresAt: gift.expiresAt,
  };
}

/**
 * Open a gift that has no PIN: a wedding invitation, which goes to every guest. A gift with a PIN is refused
 * here, whatever its state. It is a POST, like unlock, so a link preview or a crawler never reads the names.
 */
async function postOpen(req, res, { id }) {
  limit(req, 'open', 240, 600 * 1000);
  const gift = await store.getGift(id);
  requireActive(gift);
  if (!isOpen(gift)) throw new HttpError(403, 'pin_required');
  if (!gift.firstOpenedAt) orders.markOpened(id);
  sendJson(res, 200, { gift: filmAnswer(gift) });
}

const PIN_PER_IP = 6;           // wrong tries per device per 10 minutes
const PIN_PER_GIFT = 30;        // wrong tries per gift per hour, across everyone
/**
 * Wrong tries per gift per day: 40, or fewer (27 for a year) so that trying every 4-digit PIN takes longer
 * than the link stays open. Counted in memory, like the limits above: a restart starts it again.
 */
const PIN_PER_GIFT_DAY = Math.max(PIN_PER_IP, Math.min(40, Math.floor(9999 / config.linkExpiryDays)));
const UNLOCKS_PER_IP = 60;      // any tries, right or wrong, per device per 10 minutes (scrypt is costly)

async function postUnlock(req, res, { id }) {
  const any = limiter.hit(`unlock:${clientIp(req)}`, UNLOCKS_PER_IP, 600 * 1000);
  if (!any.ok) throw new HttpError(429, 'locked', { retryAfter: any.retryAfter });
  const gift = await store.getGift(id);
  requireActive(gift);
  if (!gift.pin) throw new HttpError(409, 'no_pin'); // an invitation opens at postOpen

  const body = await readJson(req, 4096);
  const pin = String(body.pin || '');

  // Count the try before checking it (and give it back if the PIN is right). Checking first and
  // counting afterwards let hundreds of parallel requests through while their hashes were computed.
  const ipKey = `pin:${id}:${clientIp(req)}`;
  const giftKey = `pin:${id}`;
  const a = limiter.hit(ipKey, PIN_PER_IP, 600 * 1000);
  if (!a.ok) throw new HttpError(429, 'locked', { retryAfter: a.retryAfter });
  const b = limiter.hit(giftKey, PIN_PER_GIFT, 3600 * 1000);
  if (!b.ok) {
    limiter.refund(ipKey);
    throw new HttpError(429, 'locked', { retryAfter: b.retryAfter });
  }
  const dayKey = `pin:day:${id}`;
  const d = limiter.hit(dayKey, PIN_PER_GIFT_DAY, 24 * 3600 * 1000);
  if (!d.ok) {
    limiter.refund(ipKey);
    limiter.refund(giftKey);
    throw new HttpError(429, 'locked', { retryAfter: d.retryAfter });
  }
  if (!/^\d{4,6}$/.test(pin) || !(await verifyPin(pin, gift.pin))) {
    const attemptsLeft = Math.min(a.remaining, b.remaining, d.remaining);
    if (attemptsLeft <= 0) {
      const waits = [[a, a.retryAfter], [b, b.retryAfter], [d, d.retryAfter]].filter(([w]) => !w.remaining).map(([, s2]) => s2);
      throw new HttpError(429, 'locked', { retryAfter: Math.max(...waits) });
    }
    throw new HttpError(401, 'wrong_pin', { attemptsLeft });
  }
  limiter.reset(ipKey);
  limiter.refund(giftKey);
  limiter.refund(dayKey);
  // When the gift was first opened (support uses it for cancellation requests). In the background:
  // it must never slow down or fail the unlock.
  if (!gift.firstOpenedAt) orders.markOpened(id);
  sendJson(res, 200, { gift: filmAnswer(gift) });
}

async function postWebhook(req, res) {
  const raw = await readBody(req, 256 * 1024);
  if (!payments.verifyWebhookSignature(raw, req.headers['x-razorpay-signature'])) throw new HttpError(400, 'bad_signature');
  let evt;
  try { evt = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'invalid_json'); }
  if (!evt || typeof evt !== 'object') throw new HttpError(400, 'invalid_json');

  // Razorpay may deliver an event more than once: handle each event id once.
  const eventId = ledger.eventIdFor(req.headers['x-razorpay-event-id'], raw);
  const claim = await ledger.claimEvent(eventId);
  if (claim === 'done') { sendJson(res, 200, { ok: true, duplicate: true }); return; }
  if (claim === 'processing') throw new HttpError(409, 'in_progress'); // not 2xx: Razorpay retries later

  try {
    await handleWebhookEvent(evt, eventId);
    await ledger.completeEvent(eventId);
  } catch (err) {
    await ledger.releaseEvent(eventId).catch(() => {});
    throw err; // 500: Razorpay retries the event
  }
  sendJson(res, 200, { ok: true });
}

async function handleWebhookEvent(evt, eventId) {
  const entity = (key) => evt.payload && evt.payload[key] && evt.payload[key].entity;
  const pay = entity('payment');
  switch (evt.event) {
    case 'payment.captured':
    case 'order.paid': {
      const order = entity('order');
      const orderId = (pay && pay.order_id) || (order && order.id);
      if (!pay || !orderId || pay.status !== 'captured') {
        await ledger.record('webhook_ignored', { event: evt.event, eventId, orderId, note: pay ? `payment ${pay.status}` : 'no payment entity' });
        return;
      }
      await orders.handleCaptured({ orderId, payment: payments.paymentSummary(pay), via: 'webhook', eventId });
      return;
    }
    case 'payment.authorized':
      // Captured by Razorpay's automatic capture, or by us on confirmation / reconcile.
      if (pay) await ledger.record('payment_authorized', { orderId: pay.order_id, paymentId: pay.id, amount: pay.amount, currency: pay.currency, method: pay.method, via: 'webhook', eventId });
      return;
    case 'payment.failed':
      if (pay) {
        await orders.recordFailure({
          orderId: pay.order_id,
          payment: { ...payments.paymentSummary(pay), errorCode: String(pay.error_code || '').slice(0, 60), errorReason: String(pay.error_reason || '').slice(0, 60) },
          eventId,
        });
      }
      return;
    case 'refund.created':
    case 'refund.processed':
    case 'refund.failed': {
      const refund = payments.refundSummary(entity('refund'));
      if (!refund || !refund.id) { await ledger.record('webhook_ignored', { event: evt.event, eventId, note: 'no refund entity' }); return; }
      if (evt.event === 'refund.processed') refund.status = 'processed';
      if (evt.event === 'refund.failed') refund.status = 'failed';
      await orders.recordRefund({ refund, via: 'webhook', eventId });
      return;
    }
    default:
      await ledger.record('webhook_ignored', { event: String(evt.event || '').slice(0, 40), eventId });
  }
}

/** The buyer's invoice (owner key in the X-Owner-Key header, never in the URL). */
async function getInvoice(req, res, { id }) {
  limit(req, 'invoice', 60, 600 * 1000);
  const gift = await store.getGift(id);
  if (!gift) throw new HttpError(404, 'not_found');
  if (!ownerOk(gift, req.headers['x-owner-key'])) throw new HttpError(403, 'forbidden');
  const invoice = await orders.invoiceFor(gift);
  if (!invoice) throw new HttpError(404, 'no_invoice');
  sendJson(res, 200, { invoice });
}

/** A clearly marked sample invoice with the current business details (for the Razorpay review). */
async function getSampleInvoice(req, res) {
  limit(req, 'invoice', 60, 600 * 1000);
  sendJson(res, 200, { invoice: invoiceView(sampleInvoice(), null) });
}

/** The buyer deletes their gift: link closed, messages and photos deleted now, invoice kept. */
async function postDeleteGift(req, res, { id }) {
  limit(req, 'delete', 20, 600 * 1000);
  const gift = await store.getGift(id);
  if (!gift) throw new HttpError(404, 'not_found');
  const body = await readJson(req, 4096);
  if (!ownerOk(gift, body.ownerKey)) throw new HttpError(403, 'forbidden');
  const after = await orders.purgeGift(id, { by: 'owner', status: 'deleted' });
  sendJson(res, 200, { status: after ? after.status : 'deleted', invoiceNo: (after && after.invoiceNo) || null });
}

/* ------------------------------------------------------------------ a paid recap: its photos, captions and song */

/** What the buyer of a recap can still change (validateRecapEdit), in the shape it is sent back in. */
function recapView(gift) {
  const c = gift.content;
  const slots = photoSlots(c.photos);
  if (isMixtape(gift)) {
    return {
      group: c.group,
      moments: c.moments,
      photos: c.photos.map((p, i) => ({ file: p.file, url: `/m/${gift.id}/${p.file}`, w: p.w, h: p.h, slot: slots[i], caption: p.caption })),
    };
  }
  return {
    moments: c.moments,
    songUrl: c.songUrl || '',
    songTitle: c.songTitle || '',
    songArtist: c.songArtist || '',
    photos: c.photos.map((p, i) => ({ file: p.file, url: `/m/${gift.id}/${p.file}`, w: p.w, h: p.h, slot: slots[i] })),
  };
}

async function getRecap(req, res, { id }) {
  limit(req, 'recap', 120, 600 * 1000);
  const gift = await store.getGift(id);
  if (!isRecap(gift)) throw new HttpError(404, 'not_found');
  if (!ownerOk(gift, req.headers['x-owner-key'])) throw new HttpError(403, 'forbidden');
  requireActive(gift);
  sendJson(res, 200, recapView(gift));
}

/**
 * The buyer adds or changes photos, captions or a yearly recap's song after payment. Nothing else in the
 * gift changes: not the PIN, the letter, the wishes, the payment or the day the link closes.
 */
async function postRecap(req, res, { id }) {
  limit(req, 'recap-save', 60, 600 * 1000);
  const gift = await store.getGift(id);
  if (!isRecap(gift)) throw new HttpError(404, 'not_found');
  const body = await readJson(req);
  if (!ownerOk(gift, body.ownerKey)) throw new HttpError(403, 'forbidden');
  requireActive(gift);
  const edit = validated(() => validateRecapEdit(body, gift.content.photos, { mixtape: isMixtape(gift) }));
  sendJson(res, 200, recapView(await saveEdit(id, edit, body.had)));
}

/**
 * Put a checked edit (validateRecapEdit, validateCardEdit) over a paid gift's content, photos and all.
 * had: the photos the buyer's page knew about. fits(content) says whether the edit may go over the content as it
 * is by then. Answers the gift as it is now.
 */
async function saveEdit(id, edit, had, fits = () => true) {
  // New photos go into the gift's folder first, so the gift never names a file that isn't there. Each has
  // a try of its own: when the storage fails for one of them, the clean-up below takes the others out too.
  const added = edit.photos.filter((p) => p.uploadId);
  let newFiles = added.flatMap((p) => Object.values(store.EXT).map((ext) => `${p.uploadId}.${ext}`));
  let oldFiles = null; // set when the gift is changed
  let saved;
  try {
    const tries = await Promise.allSettled(added.map((p) => store.attachPhotos(id, [p])));
    const broken = tries.find((x) => x.status === 'rejected');
    if (broken) throw broken.reason;
    const attached = tries.flatMap((x) => x.value);
    newFiles = attached.map((p) => p.file);
    if (attached.length < added.length) throw new HttpError(409, 'photo_missing', { missing: added.length - attached.length });
    const uploaded = new Map(added.map((p, i) => [p.uploadId, attached[i]]));
    saved = await store.updateGift(id, (g) => {
      // A fresh read: the gift may have closed meanwhile, or another save may have taken a photo away.
      if (giftStatus(g) !== 'active' || !fits(g.content)) return false;
      const current = new Map(g.content.photos.map((p) => [p.file, p]));
      if (edit.photos.some((p) => p.file && !current.has(p.file))) return false;
      const photos = edit.photos.map((p) => ({
        ...(p.file ? current.get(p.file) : uploaded.get(p.uploadId)),
        ...(p.caption === undefined ? {} : { caption: p.caption }),
        slot: p.slot,
      }));
      // A photo this page never showed was added in another tab: the buyer hasn't asked to delete it.
      const known = new Set([...photos.map((p) => p.file), ...(Array.isArray(had) ? had : current.keys())]);
      if ([...current.keys()].some((file) => !known.has(file))) return false;
      Object.assign(g.content, edit, { photos });
      oldFiles = [...current.keys()];
      return undefined;
    });
    if (!oldFiles) throw new HttpError(409, 'changed');
  } catch (err) {
    await tidy(id, removeUnusedPhotos(id, newFiles));
    throw err;
  }
  await Promise.all([tidy(id, removeUnusedPhotos(id, oldFiles)), tidy(id, store.removeUploads(newFiles))]);
  return saved;
}

/**
 * Delete those of a gift's photo files that it doesn't show. The gift is read again under its lock: what
 * another save has put to use meanwhile is never deleted.
 */
function removeUnusedPhotos(id, files) {
  return store.withGiftLock(id, async () => {
    const gift = await store.readGiftFile(id);
    const shown = new Set(((gift && gift.content && gift.content.photos) || []).map((p) => p.file));
    await store.removeMediaFiles(id, files.filter((f) => !shown.has(f)));
  });
}

/** A clean-up that fails is logged and holds nothing up: what is left goes with the gift when its link closes. */
async function tidy(id, work) {
  try {
    await work;
  } catch (err) {
    // A file error names the path, and the gift's id in it is the private link.
    console.error('[recap] photo clean-up failed', orders.logId(id), String((err && err.message) || err).replaceAll(id, orders.logId(id)));
  }
}

/* ------------------------------------------------------------------ a paid card: its photos, or all of an invitation */

const sorted = (v) => {
  if (Array.isArray(v)) return v.map(sorted);
  return v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v;
};
/** Stands for what the buyer wrote. Its keys are sorted, because the database hands them back in an order of its own. */
const textsRev = ({ recipient, sender, card }) => sha256(JSON.stringify(sorted([recipient, sender, card]))).slice(0, 16);

/** What the buyer wrote, for the page that changes it. rev: for an invitation, whose texts can change (postCard). */
function cardView(gift) {
  const c = gift.content;
  return {
    ...occasionField(gift),
    recipient: c.recipient,
    sender: c.sender,
    letter: c.letter,
    card: c.card,
    photos: c.photos.map((p) => ({ file: p.file, url: `/m/${gift.id}/${p.file}`, w: p.w, h: p.h, slot: p.slot, caption: p.caption })),
    ...(isOpen(gift) ? { rev: textsRev(c) } : {}),
  };
}

async function getCard(req, res, { id }) {
  limit(req, 'card', 120, 600 * 1000);
  const gift = await store.getGift(id);
  if (!isCard(gift)) throw new HttpError(404, 'not_found');
  if (!ownerOk(gift, req.headers['x-owner-key'])) throw new HttpError(403, 'forbidden');
  requireActive(gift);
  sendJson(res, 200, cardView(gift));
}

/** The buyer changes a card after payment (validateCardEdit): never its PIN, the payment or the day it closes. */
async function postCard(req, res, { id }) {
  limit(req, 'card-save', 60, 600 * 1000);
  const gift = await store.getGift(id);
  if (!isCard(gift)) throw new HttpError(404, 'not_found');
  const body = await readJson(req);
  if (!ownerOk(gift, body.ownerKey)) throw new HttpError(403, 'forbidden');
  requireActive(gift);
  const edit = validated(() => validateCardEdit(gift, body));
  // An invitation open in two tabs: the older one must not put yesterday's venue back. The same save may come
  // twice, when the answer to the first got lost.
  const fits = (c) => typeof body.rev !== 'string' || [body.rev, textsRev({ ...c, ...edit })].includes(textsRev(c));
  sendJson(res, 200, cardView(await saveEdit(id, edit, body.had, fits)));
}

/** Which song is behind a YouTube link? Both answers are '' when YouTube can't tell. */
async function getSongMeta(req, res, params, url) {
  limit(req, 'song-meta', 60, 600 * 1000);
  const watchUrl = youtubeWatchUrl(url.searchParams.get('url'));
  if (!watchUrl) throw new HttpError(400, 'invalid', { field: 'url', reason: 'format' });
  sendJson(res, 200, await songMeta(watchUrl));
}

/* ------------------------------------------------------------------ pages + media */
let giftTemplate = null;
async function giftPage(req, res, { id }) {
  if (!giftTemplate || !config.isProd) giftTemplate = fs.readFileSync(path.join(PUBLIC, 'gift.html'), 'utf8');
  // Link previews are generic unless OG_SHOW_RECIPIENT_NAME=on: previews are cached by chat apps
  // and social networks and travel with forwarded links, so by default they carry no customer data.
  try {
    const gift = await store.getGift(id);
    const christmas = isChristmas(gift);
    const mixtape = isMixtape(gift);
    const recap = isRecap(gift) && !mixtape;
    const card = cardOf(gift);
    const guests = isOpen(gift) && giftStatus(gift) === 'active';
    // Only the yearly recap's film plays a YouTube song.
    if (recap) allowFrame(res, YOUTUBE_PLAYER);
    const name = config.ogShowRecipientName && gift && gift.content && giftStatus(gift) === 'active' ? shortName(gift) : '';
    const { title, desc, image } = linkPreview(gift, name);
    const og = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:image" content="${escapeHtml(baseUrl(req))}${image}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="robots" content="noindex, nofollow, noarchive">',
      '<meta name="referrer" content="strict-origin">',
      // No Meta Pixel here: it would send Meta this page's URL, which is the gift's private link.
      analyticsMetaTags({ meta: false }),
      // Read by public/js/core/occasion.js before the page draws anything.
      christmas ? '<meta name="occasion" content="christmas">' : '',
      recap ? '<meta name="occasion" content="recap">' : '',
      mixtape ? '<meta name="occasion" content="mixtape">' : '',
      card ? `<meta name="occasion" content="${gift.occasion}">` : '',
      guests ? preloadTags(card.early) : '',
    ].filter(Boolean).join('\n  ');
    // A function replacer: with a string, "$`" or "$&" in a name would splice template markup in.
    const template = christmas
      ? giftTemplate.replace('<title>A birthday surprise 🎂</title>', '<title>A Christmas surprise 🎄</title>')
      : recap || mixtape
        ? giftTemplate.replace('<title>A birthday surprise 🎂</title>', `<title>A ${mixtape ? 'mixtape' : 'yearly'} recap</title>`)
        : card
          ? giftTemplate.replace('<title>A birthday surprise 🎂</title>', `<title>${card.pageTitle}</title>`)
          : giftTemplate;
    // Guests don't need the birthday's letters, nor the Hindi ones for a line that is gone in a moment.
    const page = guests
      ? template.replace(/\n *<link rel="preload"[^>]*>/g, '').replace(/<p class="gift-page__text">[^<]*<\/p>/, () => `<p class="gift-page__text" style="font-family: Georgia, serif">${escapeHtml(card.waiting)}</p>`)
      : template;
    const html = page.replace('<!--OG-->', () => og);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    res.end(html);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500);
      res.end();
    }
  }
}

/** Customer photos: never indexed, never stored by shared caches. */
const PRIVATE_MEDIA = { 'X-Robots-Tag': 'noindex, noimageindex, nofollow' };

function sendBuffer(req, res, { buffer, contentType }, cache) {
  const etag = `W/"${buffer.length.toString(16)}-${Buffer.from(contentType).toString('hex').slice(0, 8)}"`;
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cache, ...PRIVATE_MEDIA });
    res.end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': buffer.length,
    ETag: etag,
    'Cache-Control': cache,
    ...PRIVATE_MEDIA,
  });
  if (req.method === 'HEAD') { res.end(); return; }
  res.end(buffer);
}

async function serveMedia(req, res, { id, file }) {
  const gift = await store.getGift(id);
  if (giftStatus(gift) !== 'active' || !/^[A-Za-z0-9]{12,32}\.(webp|jpg|png)$/.test(file)) throw new HttpError(404, 'not_found');
  const hit = await store.readMedia(id, file);
  if (hit) {
    sendBuffer(req, res, hit, 'private, max-age=86400');
    return;
  }
  if (!serveFile(req, res, path.join(store.mediaDir, id), file, { cache: 'private, max-age=86400', headers: PRIVATE_MEDIA })) throw new HttpError(404, 'not_found');
}

async function serveUpload(req, res, { file }) {
  const m = /^([A-Za-z0-9]{12,32})\.(webp|jpg|png)$/.exec(file);
  if (!m) throw new HttpError(404, 'not_found');
  const hit = await store.readUpload(m[1], m[2]);
  if (hit) {
    sendBuffer(req, res, hit, 'private, max-age=3600');
    return;
  }
  if (!serveFile(req, res, store.uploadsDir, file, { cache: 'private, max-age=3600', headers: PRIVATE_MEDIA })) throw new HttpError(404, 'not_found');
}

/* ------------------------------------------------------------------ router */
const ROUTES = [
  ['GET', /^\/api\/health$/, (req, res) => sendJson(res, 200, { ok: true })],
  ['GET', /^\/api\/config$/, getConfig],
  ['GET', /^\/api\/christmas\/song$/, getChristmasSong],
  ['POST', /^\/api\/uploads$/, postUpload],
  ['POST', /^\/api\/gifts$/, postGift],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/confirm$/, postConfirm],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/owner$/, getOwner],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})$/, getGiftMeta],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/unlock$/, postUnlock],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/open$/, postOpen],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/invoice$/, getInvoice],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/delete$/, postDeleteGift],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/recap$/, getRecap],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/recap$/, postRecap],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/card$/, getCard],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/card$/, postCard],
  ['GET', /^\/api\/song-meta$/, getSongMeta],
  ['GET', /^\/api\/invoices\/sample$/, getSampleInvoice],
  ['POST', /^\/api\/payments\/razorpay\/webhook$/, postWebhook],
  ['GET', /^\/api\/cron\/cleanup$/, getCronCleanup],
  ['POST', /^\/api\/coupons\/check$/, postCouponCheck],
  ['POST', /^\/api\/admin\/login$/, postAdminLogin],
  ['GET', /^\/api\/admin\/payments$/, getAdminPayments],
  ['GET', /^\/api\/admin\/analytics$/, getAdminAnalytics],
  ['GET', /^\/api\/admin\/coupons$/, getAdminCoupons],
  ['POST', /^\/api\/admin\/coupons$/, postAdminCoupon],
  ['POST', /^\/api\/admin\/coupons\/(?<code>[A-Z0-9]{3,20})\/state$/, postAdminCouponState],
  ['POST', /^\/api\/admin\/coupons\/(?<code>[A-Z0-9]{3,20})\/delete$/, postAdminCouponDelete],
  ['GET', /^\/g\/(?<id>[A-Za-z0-9]{8,32})\/?$/, giftPage],
  ['GET', /^\/m\/(?<id>[A-Za-z0-9]{8,32})\/(?<file>[^/]+)$/, serveMedia],
  ['GET', /^\/u\/(?<file>[^/]+)$/, serveUpload],
];

function requireAdmin(req) {
  if (!admin.adminConfigured()) throw new HttpError(503, 'admin_unavailable');
  if (!admin.verifySession(admin.bearerToken(req))) throw new HttpError(401, 'unauthorized');
}

async function postAdminLogin(req, res) {
  limit(req, 'admin-login', 10, 3600 * 1000);
  if (!admin.adminConfigured()) throw new HttpError(503, 'admin_unavailable');
  const body = await readJson(req);
  const id = String(body.id || body.username || '').trim();
  const password = String(body.password || '');
  if (!admin.checkCredentials(id, password)) throw new HttpError(401, 'invalid_credentials');
  sendJson(res, 200, { ok: true, token: admin.issueSession() });
}

async function getAdminPayments(req, res) {
  limit(req, 'admin-payments', 60, 3600 * 1000);
  requireAdmin(req);
  sendJson(res, 200, await admin.listPayments({ baseUrl: baseUrl(req) }));
}

async function getAdminAnalytics(req, res) {
  limit(req, 'admin-analytics', 60, 3600 * 1000);
  requireAdmin(req);
  let url;
  try { url = new URL(req.url, 'http://local'); } catch { throw new HttpError(400, 'bad_request'); }
  try {
    sendJson(res, 200, await admin.listAnalytics({
      range: url.searchParams.get('range') || 'all',
      day: url.searchParams.get('day') || '',
    }));
  } catch (err) {
    if (err && (err.code === 'bad_range' || err.code === 'bad_day')) throw new HttpError(400, err.code);
    throw err;
  }
}

/* ------------------------------------------------------------------ admin: coupons */
function adminCouponGate(req) {
  limit(req, 'admin-coupons', 120, 3600 * 1000);
  requireAdmin(req);
}

/** Ledger line for a new coupon, e.g. "WISH20 flat 20 max 50 ends 2026-12-31". */
function couponLedgerNote(c) {
  return [c.code, c.kind, c.kind === 'flat' ? c.amountInr : '', c.maxUses ? `max ${c.maxUses}` : '', c.expiresAt ? `ends ${coupons.endsOnFor(c.expiresAt)}` : '']
    .filter((x) => x !== '').join(' ');
}

async function getAdminCoupons(req, res) {
  adminCouponGate(req);
  let list;
  try {
    list = await store.listCoupons();
  } catch (err) {
    throw coupons.storeError(err);
  }
  const now = Date.now();
  sendJson(res, 200, { priceInr: config.priceInr, coupons: list.map((c) => coupons.adminView(c, config.priceInr, now)) });
}

async function postAdminCoupon(req, res) {
  adminCouponGate(req);
  const body = await readJson(req, 4096);
  const rec = coupons.validateNewCoupon(body, config.priceInr);
  let saved;
  try {
    saved = await store.createCoupon(rec);
  } catch (err) {
    if (err && err.code === 'code_taken') throw new HttpError(409, 'code_taken');
    throw coupons.storeError(err);
  }
  await ledger.record('coupon_created', { via: 'admin', note: couponLedgerNote(saved) });
  sendJson(res, 201, { coupon: coupons.adminView(saved, config.priceInr) });
}

async function postAdminCouponState(req, res, { code }) {
  adminCouponGate(req);
  const body = await readJson(req, 4096);
  if (typeof body.active !== 'boolean') throw new HttpError(400, 'invalid', { field: 'active', reason: 'format' });
  let c;
  try {
    c = await store.setCouponActive(coupons.normalizeCode(code), body.active);
  } catch (err) {
    throw coupons.storeError(err);
  }
  if (!c) throw new HttpError(404, 'not_found');
  await ledger.record('coupon_switched', { via: 'admin', note: `${c.code} ${c.active ? 'on' : 'off'}` });
  sendJson(res, 200, { coupon: coupons.adminView(c, config.priceInr) });
}

/** Delete a coupon. No body is read (a POST without one is fine here). */
async function postAdminCouponDelete(req, res, { code }) {
  adminCouponGate(req);
  const key = coupons.normalizeCode(code);
  let ok;
  try {
    ok = await store.deleteCoupon(key);
  } catch (err) {
    throw coupons.storeError(err);
  }
  if (!ok) throw new HttpError(404, 'not_found');
  await ledger.record('coupon_deleted', { via: 'admin', note: key });
  sendJson(res, 200, { ok: true });
}

async function getCronCleanup(req, res) {
  const auth = String(req.headers.authorization || '');
  const secret = config.cronSecret;
  if (!secret || auth !== `Bearer ${secret}`) throw new HttpError(401, 'unauthorized');
  const counts = await orders.runMaintenance();
  sendJson(res, 200, { ok: true, ...counts });
}

export async function handle(req, res) {
  let url;
  try {
    url = new URL(req.url, 'http://local');
  } catch {
    // e.g. "GET //[ HTTP/1.1": left unhandled, this rejection used to crash the process.
    sendJson(res, 400, { error: 'bad_request' });
    return;
  }
  const method = req.method === 'HEAD' ? 'GET' : req.method;
  // API answers and invoices are private: keep them out of search engines.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/invoice')) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  try {
    if (canonicalRedirect(req, res, url)) return;
    for (const [m, re, fn] of ROUTES) {
      if (m !== method) continue;
      const match = re.exec(url.pathname);
      if (match) {
        await fn(req, res, match.groups || {}, url);
        return;
      }
    }
    if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'not_found');
    if (method !== 'GET') throw new HttpError(405, 'method_not_allowed');
    if (config.isProd && url.pathname.startsWith('/dev/')) throw new HttpError(404, 'not_found');
    // Public pages: home, landing pages, blog, sitemap, robots.txt, the builder at /birthday, /demo.
    if (handleSite(req, res, url)) return;
    // Without a home page in content/, "/" falls back to the builder as before.
    const rel = url.pathname === '/' ? '/birthday.html' : url.pathname;
    // ?v=<hash> URLs (written by the page templates) never change, so they can be cached for a year.
    const cache = url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : undefined;
    if (serveFile(req, res, PUBLIC, rel, { cache })) return;
    // Missing assets get a plain 404; unknown page paths get the 404 page (not a redirect home,
    // which search engines treat as a "soft 404").
    if (/\.[a-z0-9]{1,8}$/i.test(url.pathname)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end('Not found');
      return;
    }
    notFoundPage(req, res, url);
  } catch (err) {
    if (res.headersSent) { res.destroy(); return; }
    if (err instanceof HttpError) {
      if (err.status === 429 && err.extra.retryAfter) res.setHeader('Retry-After', String(err.extra.retryAfter));
      sendJson(res, err.status, { error: err.code, ...err.extra });
      return;
    }
    // Gift ids in paths are private links: log only their first characters.
    console.error('[error]', req.method, url.pathname.replace(/\/(gifts|g|m)\/([A-Za-z0-9]{8,32})/g, (m0, kind, gid) => `/${kind}/${orders.logId(gid)}`), err);
    sendJson(res, 500, { error: 'server_error' });
  }
}
