/**
 * Harness for the compliance suite. It runs the real server (node server/index.js) and the owner CLI
 * (node scripts/admin.mjs) as child processes, each app against its own fresh temporary DATA_DIR.
 *
 * Hermetic by construction:
 * - Every variable the app reads (and every name found in .env / .env.example) is set explicitly,
 *   to '' unless a test gives a value. config.js only fills variables that are unset, so the
 *   developer's .env can never leak keys, Supabase, GA4 or a data folder into a test.
 * - Every child process starts with a fetch guard (--import of a data: module) that refuses any
 *   host other than 127.0.0.1/localhost and prints "[test-guard] blocked ...". Razorpay, Supabase
 *   and Google can't be reached even by mistake; tests assert the guard never fired.
 * - Razorpay is the in-process mock (mock-razorpay.mjs) via RAZORPAY_API_BASE (honoured only
 *   outside production). The CLI therefore runs asynchronously (spawn), never with execFileSync:
 *   a blocked test process could not answer the CLI's calls to the mock.
 *
 * Rate limits are per client address. The app runs with TRUST_PROXY=1 and every request gets its
 * own X-Forwarded-For address, so the suite never trips them; a test that needs a stable address
 * (PIN attempts) passes { ip }.
 *
 *   const app = await startApp({ mock: rzp });
 *   const gift = await app.createGift();            // POST /api/gifts
 *   await app.confirm(gift, payment.id);            // signed like Razorpay Checkout
 *   await app.webhook('payment.captured', events.payment(entity));
 *   app.readGift(id); app.ledger(); app.invoices(); await app.admin('maintenance');
 *   await app.close();                              // stops the server, removes DATA_DIR
 *
 * KEEP_COMPLIANCE_DATA=1 keeps the temporary folders for debugging (their paths are printed).
 */
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Test-only Razorpay credentials (the mock checks Basic auth against them). */
export const KEYS = Object.freeze({
  keyId: 'rzp_test_ComplianceKey01',
  keySecret: 'compliance-key-secret-3f9a7c1e5b',
  webhookSecret: 'compliance-webhook-secret-b42d90a7',
});
/** PRICE_INR=199 in every test app: orders must always be for 19900 paise. */
export const PRICE_PAISE = 19900;
export const DAY_MS = 24 * 3600 * 1000;
export const IS_ROOT = typeof process.getuid === 'function' && process.getuid() === 0;
export const ROOT_SKIP = IS_ROOT ? 'running as root: chmod cannot make a folder unwritable for root, so this storage-failure test cannot run' : false;

/* ------------------------------------------------------------------ environment */

/** Everything the server, the site and the CLI read from the environment (grep of server/ and scripts/). */
const APP_ENV_NAMES = [
  'PORT', 'HOST', 'BASE_URL', 'NODE_ENV', 'TRUST_PROXY', 'DATA_DIR', 'BRAND_NAME', 'PRICE_INR', 'MRP_INR',
  'EXIT_DISCOUNT_INR', 'LINK_EXPIRY_DAYS', 'MUSIC_URL', 'MUSIC_THEME', 'VIDEO_URL', 'SUPPORT_WHATSAPP', 'SUPPORT_EMAIL',
  'SITE_URL', 'SEO_INDEXING', 'CANONICAL_REDIRECT', 'GOOGLE_SITE_VERIFICATION', 'BING_SITE_VERIFICATION',
  'INDEXNOW_KEY', 'SOCIAL_PROFILES', 'OG_SHOW_RECIPIENT_NAME', 'AI_TRAINING_CRAWLERS',
  'GA4_MEASUREMENT_ID', 'GA4_API_SECRET', 'META_PIXEL_ID', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY',
  'SUPABASE_BUCKET', 'DATABASE_URL', 'DIRECT_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET',
  'RAZORPAY_WEBHOOK_SECRET', 'RAZORPAY_API_BASE', 'ALLOW_DEMO_PAYMENTS', 'BUSINESS_LEGAL_NAME',
  'BUSINESS_BRAND_NAME', 'BUSINESS_ADDRESS', 'BUSINESS_EMAIL', 'BUSINESS_PHONE', 'BUSINESS_SUPPORT_HOURS',
  'BUSINESS_COUNTRY', 'BUSINESS_CURRENCY', 'BUSINESS_GSTIN', 'BUSINESS_STATE', 'BUSINESS_JURISDICTION_CITY',
  'GRIEVANCE_OFFICER_NAME', 'GRIEVANCE_OFFICER_EMAIL', 'HOSTING_PROVIDER', 'DATA_STORAGE_LOCATIONS',
  'GST_RATE_PERCENT', 'GST_SAC', 'INVOICE_PREFIX', 'CANCELLATION_WINDOW_HOURS', 'POLICY_LAST_UPDATED',
];
const APP_ENV_PREFIX = /^(BUSINESS_|GRIEVANCE_|RAZORPAY_|SUPABASE_|GA4_|GST_|INVOICE_|POLICY_|SEO_|META_)/;
const SYSTEM_ENV = new Set(['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'TMP', 'TEMP', 'LANG', 'SystemRoot', 'ComSpec']);

/** Names (never values) of the variables in .env and .env.example. */
function envFileNames() {
  const names = new Set();
  for (const file of ['.env', '.env.example']) {
    let text = '';
    try { text = fs.readFileSync(path.join(ROOT, file), 'utf8'); } catch { continue; }
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*=/gm)) names.add(m[1]);
  }
  return names;
}

/** Defaults for every test app: development mode, the 199 INR price, loopback only. */
const BASE_ENV = {
  NODE_ENV: 'development',
  HOST: '127.0.0.1',
  PRICE_INR: '199',
  LINK_EXPIRY_DAYS: '365',
  TRUST_PROXY: '1',
  BRAND_NAME: 'Wishora',
};

/**
 * A child-process environment that ignores .env: every app variable is '' unless `overrides`
 * (or the defaults above) give it a value. NODE_ENV '' behaves like an unset NODE_ENV.
 */
export function hermeticEnv(overrides = {}) {
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  delete env.NODE_TEST_CONTEXT;
  for (const k of Object.keys(env)) if (APP_ENV_PREFIX.test(k)) env[k] = '';
  for (const k of [...APP_ENV_NAMES, ...envFileNames()]) if (!SYSTEM_ENV.has(k)) env[k] = '';
  Object.assign(env, BASE_ENV, overrides);
  for (const [k, v] of Object.entries(env)) env[k] = v === undefined || v === null ? '' : String(v);
  return env;
}

/** Razorpay settings that point the app at the mock with the test keys. */
export function razorpayEnv(mock) {
  return {
    RAZORPAY_KEY_ID: KEYS.keyId,
    RAZORPAY_KEY_SECRET: KEYS.keySecret,
    RAZORPAY_WEBHOOK_SECRET: KEYS.webhookSecret,
    RAZORPAY_API_BASE: mock.apiBase,
  };
}

/* ------------------------------------------------------------------ network guard */

const GUARD_SOURCE = `
const realFetch = globalThis.fetch;
const allowed = new Set(['127.0.0.1', 'localhost', '[::1]']);
globalThis.fetch = function guardedFetch(input, init) {
  let host = '';
  try { host = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url).hostname; } catch {}
  if (!allowed.has(host)) {
    console.error('[test-guard] blocked a request to ' + (host || String(input)));
    return Promise.reject(new TypeError('test guard: network access to ' + host + ' is blocked'));
  }
  return realFetch.call(this, input, init);
};`;
/** Preloaded into every child process (node --import <this>). */
export const GUARD_IMPORT = `data:text/javascript,${encodeURIComponent(GUARD_SOURCE)}`;

/* ------------------------------------------------------------------ small helpers */

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
export const checkoutSignature = (orderId, paymentId, secret = KEYS.keySecret) => hmac(secret, `${orderId}|${paymentId}`);

/** Poll until fn() returns something truthy (or throw after timeoutMs). */
export async function waitFor(fn, { timeout = 5000, interval = 25, what = 'condition' } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(interval);
  }
}

/**
 * Indian financial year ('2627' = April 2026 to March 2027) of a moment, worked out from the
 * Asia/Kolkata calendar (independently of the app's own fixed-offset arithmetic).
 */
export function financialYear(ms = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric' }).formatToParts(new Date(ms));
  const year = Number(parts.find((p) => p.type === 'year').value);
  const month = Number(parts.find((p) => p.type === 'month').value);
  const start = month >= 4 ? year : year - 1;
  return `${String(start).slice(2)}${String(start + 1).slice(2)}`;
}

/** A 1x1 PNG (the upload endpoint sniffs real image bytes). */
export const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

/** The names and texts the default gift is made of (tests check they never leak). */
export const GIFT_TEXT = Object.freeze({
  recipient: 'Asha Verma',
  sender: 'Ravi Kumar',
  letter: 'Happy birthday, Asha! Wishing you a wonderful year ahead.',
  reason: 'Your laugh lights up every room',
  hint: 'the year we met',
  email: 'buyer.contact.5518@example.com',
  phone: '9876543210',
  pin: '1357',
});

/** A valid builder payload; `overrides` replaces top-level fields. */
export function giftPayload(overrides = {}) {
  return {
    recipient: GIFT_TEXT.recipient,
    sender: GIFT_TEXT.sender,
    age: 27,
    cake: 'vanilla',
    reasons: [GIFT_TEXT.reason],
    photos: [],
    letter: GIFT_TEXT.letter,
    pinLength: 4,
    pin: GIFT_TEXT.pin,
    hint: GIFT_TEXT.hint,
    lang: 'en',
    contact: { email: GIFT_TEXT.email, phone: GIFT_TEXT.phone },
    analytics: { cid: '1234567890.1700000000', sid: '1700000000', landing: '/', type: 'direct' },
    ...overrides,
  };
}

/** Webhook payload builders (Razorpay wraps every entity as { entity }). */
export const events = {
  payment: (payment) => ({ payment: { entity: payment } }),
  orderPaid: (payment, order) => ({ payment: { entity: payment }, order: { entity: order } }),
  refund: (refund, payment) => ({ refund: { entity: refund }, ...(payment ? { payment: { entity: payment } } : {}) }),
};

/** A Razorpay refund entity (for refund.* webhooks). */
export function refundEntity({ id = `rfnd_${crypto.randomBytes(7).toString('hex')}`, paymentId, amount = PRICE_PAISE, status = 'pending', receipt = null } = {}) {
  return { id, entity: 'refund', amount, currency: 'INR', payment_id: paymentId, notes: {}, receipt, acquirer_data: { arn: null }, created_at: Math.floor(Date.now() / 1000), batch_id: null, status, speed_processed: null, speed_requested: 'normal' };
}

export const newEventId = () => `evt_${crypto.randomBytes(8).toString('hex')}`;

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Give every folder under dir its owner's rwx back (after a chmod test), so it can be removed. */
function restoreModes(dir) {
  let st;
  try { st = fs.lstatSync(dir); } catch { return; }
  if (!st.isDirectory()) return;
  try { fs.chmodSync(dir, 0o700); } catch { /* not ours */ }
  for (const name of fs.readdirSync(dir)) restoreModes(path.join(dir, name));
}

/**
 * Every top-level JSON value printed on stdout, in order. The CLI pretty-prints values (each starts
 * and ends at column 0) and may print log lines ("[gift] … activated") or plain text around them.
 */
function parseJsonValues(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^[[{]/.test(lines[i])) continue;
    for (let j = i; j < lines.length; j++) {
      if (j > i && !/^[\]}]/.test(lines[j])) continue;
      try {
        out.push(JSON.parse(lines.slice(i, j + 1).join('\n')));
        i = j;
        break;
      } catch { /* not complete (or not JSON) yet */ }
    }
  }
  return out;
}

/** The payments `admin needs-refund` lists (a bare array, or { needsRefund: [...] }). */
export function needsRefundEntries(result) {
  const out = [];
  for (const v of result.values || []) {
    if (Array.isArray(v)) out.push(...v);
    else if (v && Array.isArray(v.needsRefund)) out.push(...v.needsRefund);
  }
  return out;
}

const live = new Set(); // child processes to kill if the test process exits early
process.on('exit', () => { for (const c of live) { try { c.kill('SIGKILL'); } catch { /* gone */ } } });

/**
 * Run `node <args>` in the project folder with the fetch guard, asynchronously.
 * Resolves { code, signal, stdout, stderr, out, values, json }: values = every JSON value printed
 * on stdout, json = the first of them (or null).
 */
export function runNode(args, { env, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', GUARD_IMPORT, ...args], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    live.add(child);
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
    child.on('error', (err) => { clearTimeout(timer); live.delete(child); reject(err); });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      live.delete(child);
      const values = parseJsonValues(stdout);
      resolve({ code, signal, stdout, stderr, out: stdout + stderr, values, json: values.length ? values[0] : null });
    });
  });
}

/** Run scripts/admin.mjs with an environment (see hermeticEnv), asynchronously. */
export function runAdmin(args, env, opts = {}) {
  return runNode(['scripts/admin.mjs', ...args], { env, ...opts });
}

/** A fresh, private temporary folder (os.tmpdir(); set TMPDIR to move it). */
export async function tempDataDir() {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'bday-compliance-'));
  if (process.env.KEEP_COMPLIANCE_DATA) console.log(`[compliance] data folder: ${dir}`);
  return dir;
}

/* ------------------------------------------------------------------ the app */

/**
 * Start the server on a free port with a fresh DATA_DIR. With `mock`, payments go to the mock
 * Razorpay with the test keys; without it there are no keys (demo in development, 'none' when
 * NODE_ENV is '' or production). `env` overrides anything.
 */
export async function startApp({ mock = null, env = {} } = {}) {
  const dataDir = await tempDataDir();
  const app = new App({ mock, dataDir, env: hermeticEnv({ DATA_DIR: dataDir, ...(mock ? razorpayEnv(mock) : {}), ...env }) });
  try {
    await app.start();
  } catch (err) {
    await app.close();
    throw err;
  }
  return app;
}

export class App {
  constructor({ mock, dataDir, env }) {
    this.mock = mock;
    this.dataDir = dataDir;
    this.env = env;
    this.child = null;
    this.port = 0;
    this.base = '';
    this.logText = '';
    this.ipSeq = 0;
  }

  get running() {
    return Boolean(this.child && this.child.exitCode === null && this.child.signalCode === null);
  }

  /** Start (or restart, on the same DATA_DIR) the server and wait for /api/health. */
  async start() {
    if (this.running) return;
    let lastError = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const port = this.port && attempt === 0 ? this.port : await freePort();
      const child = spawn(process.execPath, ['--import', GUARD_IMPORT, 'server/index.js'], {
        cwd: ROOT,
        env: { ...this.env, PORT: String(port) },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      live.add(child);
      let text = '';
      const collect = (d) => { text += d; this.logText += d; };
      child.stdout.setEncoding('utf8').on('data', collect);
      child.stderr.setEncoding('utf8').on('data', collect);
      child.on('exit', () => live.delete(child));
      this.child = child;
      this.port = port;
      this.base = `http://127.0.0.1:${port}`;
      if (await this.#waitForHealth(child, 20000)) return;
      lastError = new Error(`server did not start (port ${port}):\n${text}`);
      await this.stop();
      if (!/EADDRINUSE/.test(text)) break;
    }
    throw lastError;
  }

  async #waitForHealth(child, timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (child.exitCode !== null || child.signalCode !== null) return false;
      try {
        const res = await fetch(`${this.base}/api/health`, { signal: AbortSignal.timeout(1000) });
        await res.arrayBuffer();
        if (res.ok) return true;
      } catch { /* not listening yet */ }
      await sleep(40);
    }
    return false;
  }

  /** Stop the server (SIGTERM, then SIGKILL). DATA_DIR stays. */
  async stop() {
    const child = this.child;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGTERM');
    const timer = setTimeout(() => child.kill('SIGKILL'), 6000);
    await exited;
    clearTimeout(timer);
  }

  /** Stop the server and delete DATA_DIR (unless KEEP_COMPLIANCE_DATA is set). */
  async close() {
    await this.stop();
    restoreModes(this.dataDir);
    if (!process.env.KEEP_COMPLIANCE_DATA) await fsp.rm(this.dataDir, { recursive: true, force: true });
  }

  /** Everything the server printed so far (all starts). */
  logs() {
    return this.logText;
  }

  /** Requests the fetch guard refused (must stay empty). */
  blockedRequests() {
    return this.logText.split('\n').filter((l) => l.includes('[test-guard]'));
  }

  /* ---------------------------------------------------------------- HTTP */

  nextIp() {
    const n = ++this.ipSeq;
    return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`;
  }

  /**
   * One request. body: JSON value (sent as application/json) | rawBody: string/Buffer.
   * Resolves { status, headers, body (parsed JSON or null), text, buffer }.
   */
  async request(method, urlPath, { body, rawBody, headers = {}, ip } = {}) {
    const h = { 'X-Forwarded-For': ip || this.nextIp(), ...headers };
    let payload;
    if (rawBody !== undefined) payload = rawBody;
    else if (body !== undefined) {
      payload = JSON.stringify(body);
      if (!Object.keys(h).some((k) => k.toLowerCase() === 'content-type')) h['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${this.base}${urlPath}`, { method, headers: h, body: payload });
    const buffer = Buffer.from(await res.arrayBuffer());
    const text = buffer.toString('utf8');
    let json = null;
    if (/json/.test(res.headers.get('content-type') || '')) { try { json = JSON.parse(text); } catch { json = null; } }
    return { status: res.status, headers: res.headers, body: json, text, buffer };
  }

  get(urlPath, opts = {}) { return this.request('GET', urlPath, opts); }
  post(urlPath, body, opts = {}) { return this.request('POST', urlPath, { ...opts, body }); }

  /** Upload a photo (default: a 1x1 PNG). Resolves the upload id. */
  async uploadPhoto(buffer = PNG_1X1, type = 'image/png') {
    const r = await this.request('POST', '/api/uploads', { rawBody: buffer, headers: { 'Content-Type': type } });
    if (r.status !== 201) throw new Error(`upload failed: ${r.status} ${r.text}`);
    return r.body.id;
  }

  /**
   * Create a gift through the builder API (POST /api/gifts). Resolves
   * { id, ownerKey, orderId, amount, currency, provider, keyId, response }. Throws unless 201.
   */
  async createGift(overrides = {}) {
    const r = await this.post('/api/gifts', giftPayload(overrides));
    if (r.status !== 201) throw new Error(`createGift: expected 201, got ${r.status} ${r.text}`);
    const p = r.body.payment || {};
    return { id: r.body.giftId, ownerKey: r.body.ownerKey, orderId: p.orderId, amount: p.amount, currency: p.currency, provider: p.provider, keyId: p.keyId, response: r.body };
  }

  /** The checkout handler's call: POST /api/gifts/:id/confirm, signed with the key secret. */
  confirm(gift, paymentId, { orderId = gift.orderId, signature, ownerKey = gift.ownerKey, ip } = {}) {
    return this.post(`/api/gifts/${gift.id}/confirm`, {
      ownerKey,
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature ?? checkoutSignature(orderId, paymentId),
    }, { ip });
  }

  /** GET /api/gifts/:id/owner with the owner key in the header. */
  owner(gift, key = gift.ownerKey) {
    return this.get(`/api/gifts/${gift.id}/owner`, { headers: key ? { 'X-Owner-Key': key } : {} });
  }

  /** GET /api/gifts/:id/invoice with the owner key in the header. */
  invoice(gift, key = gift.ownerKey) {
    return this.get(`/api/gifts/${gift.id}/invoice`, { headers: key ? { 'X-Owner-Key': key } : {} });
  }

  unlock(giftId, pin, { ip } = {}) {
    return this.post(`/api/gifts/${giftId}/unlock`, { pin }, { ip });
  }

  meta(giftId) {
    return this.get(`/api/gifts/${giftId}`);
  }

  /**
   * Deliver a webhook like Razorpay: the raw body is signed with HMAC-SHA256 (hex).
   * opts: eventId (null = no header), secret, raw (exact body), signature (override), headers.
   */
  webhook(event, payload, { eventId = newEventId(), secret = KEYS.webhookSecret, raw, signature, headers = {} } = {}) {
    const body = raw ?? JSON.stringify({ entity: 'event', account_id: 'acc_ComplianceTest1', event, contains: Object.keys(payload || {}), payload, created_at: Math.floor(Date.now() / 1000) });
    const h = { 'Content-Type': 'application/json', ...headers };
    const sig = signature === undefined ? hmac(secret, body) : signature;
    if (sig !== null) h['X-Razorpay-Signature'] = sig;
    if (eventId) h['X-Razorpay-Event-Id'] = eventId;
    return this.request('POST', '/api/payments/razorpay/webhook', { rawBody: body, headers: h });
  }

  /** A paid, active gift: create, capture a payment at the mock, confirm. Resolves { gift, payment, invoiceNo }. */
  async paidGift(overrides = {}) {
    const gift = await this.createGift(overrides);
    const payment = this.mock.createPayment({ orderId: gift.orderId, status: 'captured' });
    const r = await this.confirm(gift, payment.id);
    if (r.status !== 200) throw new Error(`paidGift: confirm answered ${r.status} ${r.text}`);
    return { gift, payment, invoiceNo: r.body.invoiceNo, url: r.body.url };
  }

  /* ---------------------------------------------------------------- files */

  path(...parts) { return path.join(this.dataDir, ...parts); }
  giftFile(id) { return this.path('gifts', `${id}.json`); }
  exists(...parts) { return fs.existsSync(this.path(...parts)); }

  /** The gift as stored (null when its file is gone). */
  readGift(id) {
    try { return JSON.parse(fs.readFileSync(this.giftFile(id), 'utf8')); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
  }

  /**
   * Change a stored gift like another process would (atomic rename). The server's gift cache is
   * validated by modification time, which has ~1 ms resolution, so the new file is given an mtime
   * strictly after the old one: the server must see the change, as it would after any real delay.
   */
  async writeGift(id, mutate) {
    const file = this.giftFile(id);
    const before = fs.statSync(file);
    const gift = JSON.parse(fs.readFileSync(file, 'utf8'));
    const out = (await mutate(gift)) ?? gift;
    const tmp = `${file}.${process.pid}.test.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(out, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, file);
    const t = new Date(Math.max(Date.now(), before.mtimeMs + 10));
    fs.utimesSync(file, t, t);
    return out;
  }

  /** Every ledger entry (all months), oldest first. filter: { type, giftId, paymentId, orderId }. */
  ledger(filter = {}) {
    const dir = this.path('ledger');
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d{4}-\d{2}\.jsonl$/.test(f)).sort() : [];
    const rows = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    return rows.filter((e) => Object.entries(filter).every(([k, v]) => e[k] === v));
  }

  /** Raw ledger text (for "never contains" checks). */
  ledgerText() {
    const dir = this.path('ledger');
    if (!fs.existsSync(dir)) return '';
    return fs.readdirSync(dir).sort().map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  }

  /** Every invoice record on disk: [{ series, number, file, record }], ordered by series and number. */
  invoices({ giftId } = {}) {
    const root = this.path('invoices');
    if (!fs.existsSync(root)) return [];
    const out = [];
    for (const series of fs.readdirSync(root).sort()) {
      const m = /^([A-Z0-9]{1,4})-(\d{4})$/.exec(series);
      if (!m) continue;
      for (const f of fs.readdirSync(path.join(root, series)).sort()) {
        const n = /^(\d{6})\.json$/.exec(f);
        if (!n) continue;
        const file = path.join(root, series, f);
        let record = null;
        try { record = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* empty or partial */ }
        out.push({ series, number: `${m[1]}/${m[2]}/${n[1]}`, file, record });
      }
    }
    return giftId ? out.filter((i) => i.record && i.record.giftId === giftId) : out;
  }

  /** Run scripts/admin.mjs against this app's DATA_DIR and mock, asynchronously. */
  admin(...args) {
    return runAdmin(args, this.env);
  }

  /** `admin needs-refund`: resolves { result, entries } (entries: the payments still to refund). */
  async needsRefund() {
    const result = await this.admin('needs-refund');
    if (result.code !== 0) throw new Error(`admin needs-refund failed: ${result.out}`);
    return { result, entries: needsRefundEntries(result) };
  }
}
