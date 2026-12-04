/**
 * API + page routes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';
import { HttpError, sendJson, readBody, readJson, serveFile, clientIp } from './http.js';
import { RateLimiter, randomId, secretToken, sha256, hashPin, verifyPin, safeEqual } from './security.js';
import * as store from './store.js';
import * as payments from './payments.js';
import { validateGiftPayload, ValidationError } from './validate.js';
import { handleSite, notFoundPage, canonicalRedirect } from './site/index.js';
import { sendPurchase, cleanAttribution } from './analytics.js';

const PUBLIC = path.join(ROOT, 'public');
const limiter = new RateLimiter();
const DAY = 24 * 3600 * 1000;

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

function giftStatus(gift) {
  if (!gift) return 'missing';
  if (gift.status === 'active' && gift.expiresAt && Date.now() > gift.expiresAt) return 'expired';
  return gift.status;
}

async function activate(gift, { paymentId = '', via = 'checkout' } = {}) {
  if (gift.status === 'active') return gift;
  const now = Date.now();
  gift.status = 'active';
  gift.activatedAt = now;
  gift.expiresAt = now + config.linkExpiryDays * DAY;
  gift.payment = { ...gift.payment, paymentId, paidAt: now, via };
  await store.saveGift(gift);
  console.log(`[gift] ${gift.id} activated via ${via}`);
  // Verified revenue only, sent once per gift, in the background (see server/analytics.js).
  sendPurchase(gift, store.saveGift);
  return gift;
}

function shareUrl(req, gift) {
  return `${baseUrl(req)}/g/${gift.id}`;
}

function ownerOk(gift, key) {
  return gift && typeof key === 'string' && key.length > 10 && safeEqual(sha256(key), gift.ownerKeyHash);
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ------------------------------------------------------------------ API handlers */
async function getConfig(req, res) {
  sendJson(res, 200, {
    brand: config.brandName,
    price: { amount: config.priceInr, mrp: config.mrpInr > config.priceInr ? config.mrpInr : 0, currency: 'INR' },
    payments: { provider: payments.provider(), keyId: payments.provider() === 'razorpay' ? config.razorpay.keyId : null },
    music: { url: config.musicUrl || null, theme: config.musicTheme },
    video: { url: config.videoUrl || null },
    limits: config.limits,
    linkExpiryDays: config.linkExpiryDays,
    supportWhatsApp: config.supportWhatsApp || null,
  });
}

function sniffImage(buf) {
  if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

async function postUpload(req, res) {
  limit(req, 'upload', 60, 3600 * 1000);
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

async function postGift(req, res) {
  limit(req, 'gift', 20, 3600 * 1000);
  if (payments.provider() === 'none') throw new HttpError(503, 'payments_unavailable');
  const body = await readJson(req);
  let data;
  try {
    data = validateGiftPayload(body);
  } catch (err) {
    if (err instanceof ValidationError) throw new HttpError(400, 'invalid', { field: err.field, reason: err.reason });
    throw err;
  }
  let id = randomId(10);
  while (await store.giftExists(id)) id = randomId(10);
  const ownerKey = secretToken();
  const photos = await store.attachPhotos(id, data.photos);
  if (photos.length < data.photos.length) {
    await store.removeGiftMedia(id); // no gift file will point at them, so cleanup would never find them
    throw new HttpError(409, 'photo_missing', { missing: data.photos.length - photos.length });
  }

  const gift = {
    id,
    v: 1,
    status: 'pending',
    createdAt: Date.now(),
    ownerKeyHash: sha256(ownerKey),
    pin: { len: data.pinLength, ...(await hashPin(data.pin)) },
    hint: data.hint,
    lang: data.lang,
    content: { ...data.content, photos },
    contact: data.contact,
    payment: { provider: payments.provider(), amount: config.priceInr * 100, currency: 'INR' },
    // Where the buyer came from (landing page, traffic type, GA client id). No personal data.
    analytics: cleanAttribution(body.analytics),
  };
  await store.saveGift(gift);

  let order;
  try {
    order = await payments.createOrder({ giftId: id, amountInr: config.priceInr, notes: { recipient: data.content.recipient.slice(0, 30) } });
  } catch (err) {
    console.error('[pay] order failed', err.detail || err.message);
    throw new HttpError(err.status || 502, 'order_failed');
  }
  gift.payment.orderId = order.orderId;
  await store.saveGift(gift);
  await store.saveOrderIndex(order.orderId, id);

  sendJson(res, 201, {
    giftId: id,
    ownerKey,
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

  if (gift.status !== 'active') {
    if (gift.payment.provider === 'demo') {
      if (payments.provider() !== 'demo') throw new HttpError(402, 'payment_required');
      await activate(gift, { paymentId: 'demo', via: 'demo' });
    } else {
      const orderId = String(body.razorpay_order_id || '');
      const ok = orderId === gift.payment.orderId && payments.verifyCheckoutSignature({
        orderId,
        paymentId: String(body.razorpay_payment_id || ''),
        signature: String(body.razorpay_signature || ''),
      });
      if (!ok) throw new HttpError(400, 'bad_signature');
      await activate(gift, { paymentId: String(body.razorpay_payment_id), via: 'checkout' });
    }
  }
  sendJson(res, 200, { status: 'active', url: shareUrl(req, gift), expiresAt: gift.expiresAt });
}

async function getOwner(req, res, { id }, url) {
  limit(req, 'owner', 120, 600 * 1000);
  const gift = await store.getGift(id);
  if (!gift) throw new HttpError(404, 'not_found');
  // The header keeps the key out of proxy access logs; ?key= still works for older clients.
  if (!ownerOk(gift, req.headers['x-owner-key'] || url.searchParams.get('key'))) throw new HttpError(403, 'forbidden');
  if (gift.status === 'pending' && gift.payment.provider === 'razorpay') {
    const paid = await payments.fetchOrderPaid(gift.payment.orderId);
    if (paid) await activate(gift, { paymentId: paid.paymentId, via: 'reconcile' });
  }
  const status = giftStatus(gift);
  sendJson(res, 200, {
    status,
    url: status === 'active' ? shareUrl(req, gift) : null,
    expiresAt: gift.expiresAt || null,
    recipient: gift.content ? gift.content.recipient : '',
  });
}

async function getGiftMeta(req, res, { id }) {
  limit(req, 'meta', 240, 600 * 1000);
  const gift = await store.getGift(id);
  const status = giftStatus(gift);
  if (status === 'missing') throw new HttpError(404, 'not_found');
  if (status !== 'active') {
    sendJson(res, 200, { id, status, lang: gift.lang });
    return;
  }
  sendJson(res, 200, {
    id,
    status,
    recipient: gift.content.recipient,
    sender: gift.content.sender,
    hint: gift.hint || '',
    pinLength: gift.pin.len,
    lang: gift.lang,
    expiresAt: gift.expiresAt,
  });
}

const PIN_PER_IP = 6;           // wrong tries per device per 10 minutes
const PIN_PER_GIFT = 30;        // wrong tries per gift per hour, across everyone
const PIN_PER_GIFT_DAY = 40;    // wrong tries per gift per day: a full 4-digit sweep would outlast the link
const UNLOCKS_PER_IP = 60;      // any tries, right or wrong, per device per 10 minutes (scrypt is costly)

async function postUnlock(req, res, { id }) {
  const any = limiter.hit(`unlock:${clientIp(req)}`, UNLOCKS_PER_IP, 600 * 1000);
  if (!any.ok) throw new HttpError(429, 'locked', { retryAfter: any.retryAfter });
  const gift = await store.getGift(id);
  const status = giftStatus(gift);
  if (status === 'missing') throw new HttpError(404, 'not_found');
  if (status === 'expired') throw new HttpError(410, 'expired');
  if (status !== 'active') throw new HttpError(409, 'not_ready');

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
  const c = gift.content;
  sendJson(res, 200, {
    gift: {
      id,
      recipient: c.recipient,
      sender: c.sender,
      age: c.age,
      cake: c.cake,
      reasons: c.reasons,
      letter: c.letter,
      lang: gift.lang,
      photos: c.photos.map((p) => ({ url: `/m/${id}/${p.file}`, caption: p.caption, w: p.w, h: p.h })),
      expiresAt: gift.expiresAt,
    },
  });
}

async function postWebhook(req, res) {
  const raw = await readBody(req, 256 * 1024);
  if (!payments.verifyWebhookSignature(raw, req.headers['x-razorpay-signature'])) throw new HttpError(400, 'bad_signature');
  let evt;
  try { evt = JSON.parse(raw.toString('utf8')); } catch { throw new HttpError(400, 'invalid_json'); }
  if (!evt || typeof evt !== 'object') throw new HttpError(400, 'invalid_json');
  if (evt.event === 'payment.captured' || evt.event === 'order.paid') {
    const pay = evt.payload && evt.payload.payment && evt.payload.payment.entity;
    const orderId = (pay && pay.order_id) || (evt.payload && evt.payload.order && evt.payload.order.entity && evt.payload.order.entity.id);
    const giftId = await store.giftIdForOrder(orderId);
    const gift = giftId ? await store.getGift(giftId) : null;
    if (gift && gift.payment.orderId === orderId) await activate(gift, { paymentId: pay ? pay.id : '', via: 'webhook' });
  }
  sendJson(res, 200, { ok: true });
}

/* ------------------------------------------------------------------ pages + media */
let giftTemplate = null;
function giftPage(req, res, { id }) {
  if (!giftTemplate || !config.isProd) giftTemplate = fs.readFileSync(path.join(PUBLIC, 'gift.html'), 'utf8');
  // Link previews are generic unless OG_SHOW_RECIPIENT_NAME=on: previews are cached by chat apps
  // and social networks and travel with forwarded links, so by default they carry no customer data.
  store.getGift(id).then((gift) => {
    const name = config.ogShowRecipientName && gift && gift.content && giftStatus(gift) === 'active' ? gift.content.recipient.split(/\s+/)[0] : '';
    const hi = gift && gift.lang === 'hi';
    const title = hi
      ? (name ? `${name} के लिए जन्मदिन का सरप्राइज़ 🎂` : 'आपके लिए जन्मदिन का सरप्राइज़ 🎂')
      : (name ? `A birthday surprise for ${name} 🎂` : 'A birthday surprise for you 🎂');
    const desc = hi
      ? 'किसी ने आपके लिए कुछ ख़ास बनाया है। आराम से, आवाज़ चालू करके खोलिए।'
      : 'Someone made you something special. Open it when you have a quiet minute, with sound on.';
    const og = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:image" content="${escapeHtml(baseUrl(req))}/img/og-gift.jpg">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">',
      '<meta name="robots" content="noindex, nofollow, noarchive">',
      '<meta name="referrer" content="strict-origin">',
      config.ga4.measurementId ? `<meta name="ga4-id" content="${escapeHtml(config.ga4.measurementId)}">` : '',
    ].filter(Boolean).join('\n  ');
    // A function replacer: with a string, "$`" or "$&" in a name would splice template markup in.
    const html = giftTemplate.replace('<!--OG-->', () => og);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive' });
    res.end(html);
  }).catch((err) => {
    console.error(err);
    res.writeHead(500);
    res.end();
  });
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
  ['GET', /^\/favicon\.ico$/, (req, res) => { res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' }); res.end(); }],
  ['GET', /^\/api\/config$/, getConfig],
  ['POST', /^\/api\/uploads$/, postUpload],
  ['POST', /^\/api\/gifts$/, postGift],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/confirm$/, postConfirm],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/owner$/, getOwner],
  ['GET', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})$/, getGiftMeta],
  ['POST', /^\/api\/gifts\/(?<id>[A-Za-z0-9]{8,32})\/unlock$/, postUnlock],
  ['POST', /^\/api\/payments\/razorpay\/webhook$/, postWebhook],
  ['GET', /^\/g\/(?<id>[A-Za-z0-9]{8,32})\/?$/, giftPage],
  ['GET', /^\/m\/(?<id>[A-Za-z0-9]{8,32})\/(?<file>[^/]+)$/, serveMedia],
  ['GET', /^\/u\/(?<file>[^/]+)$/, serveUpload],
];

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
    const rel = url.pathname === '/' ? '/index.html' : url.pathname;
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
    console.error('[error]', req.method, url.pathname, err);
    sendJson(res, 500, { error: 'server_error' });
  }
}
