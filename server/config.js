/**
 * Runtime configuration from environment variables (and an optional .env file).
 * See .env.example for every setting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

loadDotEnv(path.join(ROOT, '.env'));

function loadDotEnv(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const env = process.env;
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Math.round(Number(v)));
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));

const isProd = env.NODE_ENV === 'production';
const razorpayKeyId = env.RAZORPAY_KEY_ID || '';
const razorpayKeySecret = env.RAZORPAY_KEY_SECRET || '';
const hasRazorpay = Boolean(razorpayKeyId && razorpayKeySecret);

export const config = Object.freeze({
  isProd,
  port: int(env.PORT, 3000),
  host: env.HOST || '0.0.0.0',
  /** Public origin used in share links, e.g. https://gifts.example.com (no trailing slash). */
  baseUrl: (env.BASE_URL || '').replace(/\/+$/, ''),
  dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
  trustProxy: bool(env.TRUST_PROXY, false),

  brandName: env.BRAND_NAME || 'Birthday Surprise',
  priceInr: int(env.PRICE_INR, 199),
  /** Optional "regular price" shown struck through. Leave empty to show no discount. */
  mrpInr: int(env.MRP_INR, 0),
  linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 90),
  /** Optional licensed background track that replaces the built-in theme. */
  musicUrl: env.MUSIC_URL || '',
  supportWhatsApp: env.SUPPORT_WHATSAPP || '',

  razorpay: Object.freeze({
    keyId: razorpayKeyId,
    keySecret: razorpayKeySecret,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || '',
  }),
  /**
   * Demo payments let you test the whole flow without a gateway. They are on automatically when
   * no Razorpay keys are set outside production; in production they must be enabled explicitly.
   */
  demoPayments: hasRazorpay ? false : bool(env.ALLOW_DEMO_PAYMENTS, !isProd),

  limits: Object.freeze({
    nameMax: 30,
    ageMin: 1,
    ageMax: 120,
    reasons: 5,
    reasonMax: 50,
    photos: 5,
    captionMax: 60,
    letterMin: 10,
    letterMax: 500,
    hintMax: 60,
    uploadBytes: 3 * 1024 * 1024,
  }),
});

export const paymentProvider = hasRazorpay ? 'razorpay' : config.demoPayments ? 'demo' : 'none';
