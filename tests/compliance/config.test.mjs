/**
 * Configuration and go-live safety: what /api/config reveals, demo payments off unless explicitly
 * in development, RAZORPAY_API_BASE only outside production, `admin check`, invoice format and
 * business details, noindex on the API, private file modes.
 * node --test tests/compliance/config.test.mjs
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { startMockRazorpay } from './helpers/mock-razorpay.mjs';
import {
  startApp, KEYS, PRICE_PAISE, GIFT_TEXT, events, financialYear, hermeticEnv, razorpayEnv, runAdmin,
  runNode, tempDataDir, waitFor,
} from './helpers/app.mjs';

const T = { timeout: 60_000 };

/** Fake but valid owner details (example.test is a reserved domain). */
const BUSINESS = Object.freeze({
  BUSINESS_LEGAL_NAME: 'Example Gifts Private Limited',
  BUSINESS_BRAND_NAME: 'Example Surprises',
  BUSINESS_ADDRESS: '12 Test Street, Pune 411001, Maharashtra, India',
  BUSINESS_EMAIL: 'support@example.test',
  BUSINESS_PHONE: '+91 98765 43210',
  BUSINESS_SUPPORT_HOURS: 'Mon-Sat, 10:00-18:00 IST',
  BUSINESS_COUNTRY: 'India',
  BUSINESS_JURISDICTION_CITY: 'Pune',
  GRIEVANCE_OFFICER_NAME: 'Test Grievance Officer',
});
const GST = Object.freeze({ BUSINESS_GSTIN: '27AAAAA0000A1Z5', BUSINESS_STATE: 'Maharashtra', GST_SAC: '998439' });
const REQUIRED_ENV = ['BUSINESS_LEGAL_NAME', 'BUSINESS_ADDRESS', 'BUSINESS_EMAIL', 'BUSINESS_PHONE', 'BUSINESS_SUPPORT_HOURS', 'BUSINESS_COUNTRY', 'GRIEVANCE_OFFICER_NAME', 'BUSINESS_JURISDICTION_CITY'];
/** 18 % GST inside 19900 paise: taxable 16864 (19900 * 100 / 118, rounded), GST 3036 split evenly. */
const TAX_SPLIT = { taxablePaise: 16864, gstPaise: 3036, cgstPaise: 1518, sgstPaise: 1518, igstPaise: 0, ratePercent: 18, placeOfSupply: 'Maharashtra' };

let rzp;
let app; // razorpay (mock) + full business details + GST + a long INVOICE_PREFIX

before(async () => {
  rzp = await startMockRazorpay({ keyId: KEYS.keyId, keySecret: KEYS.keySecret });
  app = await startApp({ mock: rzp, env: { ...BUSINESS, ...GST, INVOICE_PREFIX: 'abcd-efgh' } });
});

after(async () => {
  await app?.close();
  await rzp?.close();
});

/** Every key name in a JSON value, recursively. */
function keysOf(v, out = []) {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keysOf(x, out); }
  return out;
}

test('GET /api/config exposes the price, the Razorpay key id and the business details, never the key secret or the webhook secret', T, async () => {
  const r = await app.get('/api/config');
  assert.equal(r.status, 200, r.text);
  const c = r.body;
  assert.deepEqual(c.price, { amount: 199, mrp: 0, currency: 'INR', exitDiscount: 20 });
  assert.deepEqual(c.payments, { provider: 'razorpay', keyId: KEYS.keyId });
  assert.equal(c.business.legalName, BUSINESS.BUSINESS_LEGAL_NAME);
  assert.equal(c.business.brandName, BUSINESS.BUSINESS_BRAND_NAME);
  assert.equal(c.business.email, BUSINESS.BUSINESS_EMAIL);
  assert.equal(c.business.phone, BUSINESS.BUSINESS_PHONE);
  assert.equal(c.business.supportHours, BUSINESS.BUSINESS_SUPPORT_HOURS);
  assert.deepEqual(c.business.tax, { gstRegistered: true, ratePercent: 18, inclusive: true });
  assert.equal(typeof c.business.cancellationWindowHours, 'number');
  for (const p of Object.values(c.business.policies)) assert.match(p, /^\/[a-z-]+$/);
  for (const secret of [KEYS.keySecret, KEYS.webhookSecret]) assert.ok(!r.text.includes(secret), 'a secret leaked into /api/config');
  assert.ok(!keysOf(c).some((k) => /secret/i.test(k)), `no secret-like field: ${keysOf(c).filter((k) => /secret/i.test(k))}`);
});

test('the sample invoice is clearly marked, priced at 19900 paise, carries the seller from BUSINESS_* and the GST split when a GSTIN is set, and is not stored', T, async () => {
  const r = await app.get('/api/invoices/sample');
  assert.equal(r.status, 200, r.text);
  const inv = r.body.invoice;
  assert.equal(inv.number, 'SAMPLE');
  assert.equal(inv.sample, true);
  assert.equal(inv.demo, false);
  assert.equal(inv.gateway, 'Razorpay');
  assert.equal(inv.currency, 'INR');
  assert.equal(inv.totalPaise, PRICE_PAISE);
  assert.equal(inv.item.quantity, 1);
  assert.equal(inv.item.unitPaise, PRICE_PAISE);
  assert.equal(inv.item.amountPaise, PRICE_PAISE);
  assert.equal(inv.item.sac, GST.GST_SAC);
  assert.match(inv.item.description, /valid 1 year/);
  assert.deepEqual(inv.seller, {
    legalName: BUSINESS.BUSINESS_LEGAL_NAME,
    brandName: BUSINESS.BUSINESS_BRAND_NAME,
    address: BUSINESS.BUSINESS_ADDRESS,
    email: BUSINESS.BUSINESS_EMAIL,
    phone: BUSINESS.BUSINESS_PHONE,
    gstin: GST.BUSINESS_GSTIN,
    state: GST.BUSINESS_STATE,
  });
  assert.deepEqual(inv.buyer, { name: 'Sample Customer', email: 'customer@example.com' });
  assert.deepEqual(inv.tax, TAX_SPLIT);
  assert.equal(inv.tax.taxablePaise + inv.tax.gstPaise, inv.totalPaise);
  assert.equal(inv.tax.cgstPaise + inv.tax.sgstPaise + inv.tax.igstPaise, inv.tax.gstPaise);
  assert.deepEqual(inv.payment, { status: 'paid', refundedPaise: 0, refundPendingPaise: 0, refunds: [] });
  assert.equal(app.invoices().length, 0, 'the sample is never written to the invoice series');
});

test('invoice numbers stay at most 16 characters with a long INVOICE_PREFIX (cut to 4) and are consecutive; GST invoices carry the GSTIN, SAC and tax split', T, async () => {
  const fy = financialYear();
  const issued = [];
  for (let i = 0; i < 3; i++) issued.push(await app.paidGift());
  assert.deepEqual(issued.map((x) => x.invoiceNo), [1, 2, 3].map((n) => `ABCD/${fy}/00000${n}`));
  for (const { invoiceNo } of issued) assert.ok(invoiceNo.length <= 16, `${invoiceNo} has ${invoiceNo.length} characters`);
  const r = await app.invoice(issued[0].gift);
  assert.equal(r.status, 200, r.text);
  const inv = r.body.invoice;
  assert.equal(inv.seller.gstin, GST.BUSINESS_GSTIN);
  assert.equal(inv.item.sac, GST.GST_SAC);
  assert.deepEqual(inv.tax, TAX_SPLIT);
  assert.equal(inv.buyer.name, GIFT_TEXT.sender);
});

test('demo payments are off when NODE_ENV is unset: provider none, POST /api/gifts answers 503 and nothing is stored', T, async () => {
  // NODE_ENV '' is "unset" for the app (config.js would fill a truly unset variable from .env).
  const none = await startApp({ env: { NODE_ENV: '', ALLOW_DEMO_PAYMENTS: '' } });
  try {
    const c = await none.get('/api/config');
    assert.deepEqual(c.body.payments, { provider: 'none', keyId: null });
    const r = await none.post('/api/gifts', { recipient: 'A', sender: 'B', cake: 'vanilla', reasons: [], letter: 'Happy birthday to you!', pin: '1357' });
    assert.equal(r.status, 503, r.text);
    assert.equal(r.body.error, 'payments_unavailable');
    assert.deepEqual(fs.readdirSync(none.path('gifts')), [], 'no gift stored');
    assert.match(none.logs(), /No payment provider configured/);
    // Without business details the sample invoice shows empty seller fields and no GST.
    const s = await none.get('/api/invoices/sample');
    assert.equal(s.body.invoice.seller.legalName, '');
    assert.equal(s.body.invoice.seller.gstin, '');
    assert.equal(s.body.invoice.tax, null);
    assert.deepEqual(none.blockedRequests(), []);
  } finally {
    await none.close();
  }
});

test('demo payments are off in production without keys: provider none, POST /api/gifts answers 503, and the startup log lists the go-live blockers', T, async () => {
  const prod = await startApp({ env: { NODE_ENV: 'production' } });
  try {
    const c = await prod.get('/api/config');
    assert.equal(c.body.payments.provider, 'none');
    const r = await prod.post('/api/gifts', { recipient: 'A', sender: 'B', cake: 'vanilla', reasons: [], letter: 'Happy birthday to you!', pin: '1357' });
    assert.equal(r.status, 503, r.text);
    assert.equal(r.body.error, 'payments_unavailable');
    assert.deepEqual(fs.readdirSync(prod.path('gifts')), []);
    await waitFor(() => /\[compliance\]/.test(prod.logs()), { what: 'compliance warnings in the log' });
    assert.match(prod.logs(), /\[compliance\] BUSINESS_LEGAL_NAME is not set/);
    assert.match(prod.logs(), /\[compliance\] RAZORPAY_KEY_ID \/ RAZORPAY_KEY_SECRET are not set/);
    assert.deepEqual(prod.blockedRequests(), []);
  } finally {
    await prod.close();
  }
});

test('RAZORPAY_API_BASE is honoured outside production (the local mock) and ignored in production', T, async () => {
  const dir = await tempDataDir();
  try {
    const probe = "const m = await import('./server/payments.js'); console.log(JSON.stringify({ api: m.API, provider: m.provider() }));";
    const apiWith = async (env) => {
      const r = await runNode(['--input-type=module', '-e', probe], { env: hermeticEnv({ DATA_DIR: dir, ...env }) });
      assert.equal(r.code, 0, r.out);
      return r.json;
    };
    const keys = { RAZORPAY_KEY_ID: KEYS.keyId, RAZORPAY_KEY_SECRET: KEYS.keySecret };
    assert.deepEqual(await apiWith({ ...keys, NODE_ENV: 'development', RAZORPAY_API_BASE: rzp.apiBase }), { api: rzp.apiBase, provider: 'razorpay' });
    assert.deepEqual(await apiWith({ ...keys, NODE_ENV: '', RAZORPAY_API_BASE: rzp.apiBase }), { api: rzp.apiBase, provider: 'razorpay' });
    const live = { RAZORPAY_KEY_ID: 'rzp_live_ExampleLive0001', RAZORPAY_KEY_SECRET: 'example-live-key-secret' };
    assert.deepEqual(await apiWith({ ...live, NODE_ENV: 'production', RAZORPAY_API_BASE: rzp.apiBase }), { api: 'https://api.razorpay.com/v1', provider: 'razorpay' });
    // Outside production only loopback http (or https) is accepted.
    assert.equal((await apiWith({ ...keys, NODE_ENV: 'development', RAZORPAY_API_BASE: 'http://payments.example.test/v1' })).api, 'https://api.razorpay.com/v1');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('admin check exits 1 and lists every missing BUSINESS_* / grievance detail and the https BASE_URL as blockers', T, async () => {
  const dir = await tempDataDir();
  try {
    const r = await runAdmin(['check'], hermeticEnv({ DATA_DIR: dir, ...razorpayEnv(rzp) }));
    assert.equal(r.code, 1, r.out);
    for (const name of REQUIRED_ENV) assert.match(r.stdout, new RegExp(`BLOCKED\\s+${name} is not set`), `${name} listed`);
    assert.match(r.stdout, /BLOCKED\s+BASE_URL/);
    assert.ok(!/^OK:/m.test(r.stdout));
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('admin check exits 0 when everything is configured (business details, https BASE_URL, live keys, webhook secret)', T, async () => {
  const dir = await tempDataDir();
  try {
    const env = hermeticEnv({
      DATA_DIR: dir,
      NODE_ENV: 'production',
      ...BUSINESS,
      BASE_URL: 'https://example.test',
      RAZORPAY_KEY_ID: 'rzp_live_ExampleLive0001',
      RAZORPAY_KEY_SECRET: 'example-live-key-secret',
      RAZORPAY_WEBHOOK_SECRET: 'example-webhook-secret',
    });
    const r = await runAdmin(['check'], env);
    assert.equal(r.code, 0, r.out);
    assert.match(r.stdout, /^OK: nothing in the configuration blocks going live\./m);
    assert.ok(!/BLOCKED/.test(r.stdout), r.stdout);
    for (const secret of ['example-live-key-secret', 'example-webhook-secret']) assert.ok(!r.out.includes(secret), 'check never prints secrets');
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('admin check flags test keys and demo payments in production and malformed business values', T, async () => {
  const dir = await tempDataDir();
  try {
    const base = { DATA_DIR: dir, NODE_ENV: 'production', ...BUSINESS, BASE_URL: 'https://example.test', RAZORPAY_WEBHOOK_SECRET: 'example-webhook-secret' };
    let r = await runAdmin(['check'], hermeticEnv({ ...base, RAZORPAY_KEY_ID: KEYS.keyId, RAZORPAY_KEY_SECRET: KEYS.keySecret }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.stdout, /BLOCKED\s+Razorpay TEST keys are in use in production/);

    r = await runAdmin(['check'], hermeticEnv({ ...base, ALLOW_DEMO_PAYMENTS: 'yes' }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.stdout, /BLOCKED\s+Demo payments are on in production/);
    assert.match(r.stdout, /BLOCKED\s+RAZORPAY_KEY_ID \/ RAZORPAY_KEY_SECRET are not set/);

    r = await runAdmin(['check'], hermeticEnv({
      ...base,
      RAZORPAY_KEY_ID: 'rzp_live_ExampleLive0001',
      RAZORPAY_KEY_SECRET: 'example-live-key-secret',
      BUSINESS_EMAIL: 'not-an-email',
      BUSINESS_GSTIN: 'ABC123',
      BUSINESS_CURRENCY: 'USD',
    }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.stdout, /BLOCKED\s+BUSINESS_EMAIL is not a valid email address/);
    assert.match(r.stdout, /BLOCKED\s+BUSINESS_GSTIN is not in GSTIN format/);
    assert.match(r.stdout, /BLOCKED\s+BUSINESS_STATE is needed on GST invoices/);
    assert.match(r.stdout, /BLOCKED\s+BUSINESS_CURRENCY must be INR/);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('every /api/* response, errors included, carries X-Robots-Tag noindex and Cache-Control no-store', T, async () => {
  const gift = await app.createGift();
  const responses = {
    health: await app.get('/api/health'),
    config: await app.get('/api/config'),
    sample: await app.get('/api/invoices/sample'),
    giftMeta: await app.meta(gift.id),
    ownerNoKey: await app.get(`/api/gifts/${gift.id}/owner`),
    invoiceNoKey: await app.get(`/api/gifts/${gift.id}/invoice`),
    unknownGift: await app.get('/api/gifts/Zz9Zz9Zz9Zz9'),
    unknownRoute: await app.get('/api/does-not-exist'),
    wrongType: await app.request('POST', '/api/gifts', { rawBody: 'x', headers: { 'Content-Type': 'text/plain' } }),
    badWebhook: await app.webhook('payment.captured', events.payment({ id: 'pay_x' }), { secret: 'wrong' }),
  };
  assert.equal(responses.ownerNoKey.status, 403);
  assert.equal(responses.unknownRoute.status, 404);
  assert.equal(responses.wrongType.status, 415);
  assert.equal(responses.badWebhook.status, 400);
  for (const [name, r] of Object.entries(responses)) {
    assert.match(r.headers.get('x-robots-tag') || '', /noindex/, `${name} (${r.status}) has no noindex`);
    assert.match(r.headers.get('cache-control') || '', /no-store/, `${name} (${r.status}) may be cached`);
  }
});

test('data files are created readable by the app user only (files 0600, folders 0700)', T, async () => {
  // Make every kind of file exist: gift, order and payment index, media, upload, invoice, ledger,
  // webhook claim.
  await app.uploadPhoto();
  const uploadId = await app.uploadPhoto();
  const gift = await app.createGift({ photos: [{ uploadId, caption: 'x', w: 1, h: 1 }] });
  const payment = rzp.createPayment({ orderId: gift.orderId, status: 'captured' });
  const r = await app.webhook('payment.captured', events.payment(rzp.payment(payment.id)));
  assert.equal(r.status, 200, r.text);
  assert.equal((await app.unlock(gift.id, GIFT_TEXT.pin)).status, 200);
  await waitFor(() => app.readGift(gift.id).firstOpenedAt, { what: 'firstOpenedAt' });

  const files = [];
  const dirs = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      let st;
      try { st = fs.lstatSync(full); } catch { continue; } // a temp file that just went away
      if (st.isDirectory()) { dirs.push([full, st.mode & 0o777]); walk(full); } else files.push([full, st.mode & 0o777]);
    }
  };
  walk(app.dataDir);
  const rel = (f) => path.relative(app.dataDir, f);
  const kinds = new Set(files.map(([f]) => rel(f).split(path.sep)[0]));
  for (const k of ['gifts', 'orders', 'payments', 'media', 'uploads', 'invoices', 'ledger', 'webhook-events']) assert.ok(kinds.has(k), `a file in ${k}/ was checked`);
  const looseFiles = files.filter(([, m]) => m !== 0o600).map(([f, m]) => `${rel(f)} ${m.toString(8)}`);
  assert.deepEqual(looseFiles, [], 'files that are not 0600');
  const looseDirs = dirs.filter(([, m]) => m !== 0o700).map(([d, m]) => `${rel(d)} ${m.toString(8)}`);
  assert.deepEqual(looseDirs, [], 'folders that are not 0700');
});

test('hermetic: no request left the machine (fetch guard never fired)', () => {
  assert.deepEqual(app.blockedRequests(), []);
});
