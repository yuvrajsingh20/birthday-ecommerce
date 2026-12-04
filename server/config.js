/**
 * Runtime configuration from environment variables (and an optional .env file).
 * See .env.example for every setting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Project root. Under Next.js (NEXT_RUNTIME is set) this module is bundled, and import.meta.url then
 * names the build machine's path, not the deployed one; Next runs with the project root as cwd.
 */
// turbopackIgnore: paths built from ROOT are runtime data (DATA_DIR, drop-in media); without it the
// bundler traces the whole project into every server function. next.config.mjs lists what ships.
export const ROOT = process.env.NEXT_RUNTIME
  ? path.join(/* turbopackIgnore: true */ process.cwd())
  : path.resolve(/* turbopackIgnore: true */ path.dirname(fileURLToPath(import.meta.url)), '..');

loadDotEnv(path.join(/* turbopackIgnore: true */ ROOT, '.env'));

function loadDotEnv(file) {
  let text;
  try { text = fs.readFileSync(/* turbopackIgnore: true */ file, 'utf8'); } catch { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

const env = process.env;

/** '/<rel>' if public/<rel> exists, else '' — lets media be added by dropping a file in place. */
function dropIn(rel) {
  try { return fs.statSync(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ ROOT, 'public', rel)).isFile() ? `/${rel}` : ''; } catch { return ''; }
}
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Math.round(Number(v)));
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
/** TRUST_PROXY: how many reverse proxies sit in front of the app (true/yes/on = 1). */
const proxyHops = (v) => (/^(true|yes|on)$/i.test(String(v || '')) ? 1 : Math.max(0, int(v, 0)));

const isProd = env.NODE_ENV === 'production';
/** Serverless hosts (Vercel) have a read-only, per-instance disk: gifts and photos must live elsewhere. */
const serverless = Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME);
const databaseUrl = env.DATABASE_URL || '';
const razorpayKeyId = env.RAZORPAY_KEY_ID || '';
const razorpayKeySecret = env.RAZORPAY_KEY_SECRET || '';
const hasRazorpay = Boolean(razorpayKeyId && razorpayKeySecret);

export const config = Object.freeze({
  isProd,
  port: int(env.PORT, 3000),
  host: env.HOST || '0.0.0.0',
  /** Public origin used in share links, e.g. https://gifts.example.com (no trailing slash). */
  baseUrl: (env.BASE_URL || '').replace(/\/+$/, ''),
  dataDir: path.resolve(/* turbopackIgnore: true */ ROOT, env.DATA_DIR || 'data'),
  /**
   * Number of trusted proxies (0 = none). The client address is read that many entries from the
   * right of X-Forwarded-For, so a forged value sent by the client is never used. Use 2 when a
   * CDN sits in front of the host's proxy.
   */
  // Vercel overwrites X-Forwarded-For with the client's address, so one hop is right there by default.
  trustProxy: env.TRUST_PROXY === undefined || env.TRUST_PROXY === '' ? (env.VERCEL ? 1 : 0) : proxyHops(env.TRUST_PROXY),
  serverless,

  /** Postgres (Prisma) for gifts + orders. The .env.example placeholder password counts as unset. */
  database: Object.freeze({
    enabled: /^postgres(ql)?:\/\//.test(databaseUrl) && !databaseUrl.includes('[YOUR-PASSWORD]'),
  }),

  brandName: env.BRAND_NAME || 'Birthday Surprise',
  priceInr: int(env.PRICE_INR, 199),
  /** Optional "regular price" shown struck through. Leave empty to show no discount. */
  mrpInr: int(env.MRP_INR, 0),
  linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 90),
  /** Optional licensed background track that replaces the built-in theme. */
  musicUrl: env.MUSIC_URL || dropIn('audio/licensed-theme.mp3'),
  /**
   * Optional birthday video (9:16 MP4, H.264/AAC, a few seconds long) played between the letter and
   * the finale. Defaults to public/video/birthday-wish.mp4 when that file exists; set VIDEO_URL=off
   * to turn the scene off.
   */
  /** Built-in theme when no MUSIC_URL is set: 'acoustic' (default) or 'musicbox'. */
  musicTheme: env.MUSIC_THEME === 'musicbox' ? 'musicbox' : 'acoustic',
  videoUrl: env.VIDEO_URL === 'off' ? '' : (env.VIDEO_URL || dropIn('video/birthday-wish.mp4')),
  supportWhatsApp: env.SUPPORT_WHATSAPP || '',

  /**
   * Supabase Storage for photos/videos. Enabled when SUPABASE_URL + SUPABASE_SECRET_KEY are set.
   * New keys: sb_publishable_… (client) and sb_secret_… (server only).
   */
  supabase: Object.freeze({
    url: (env.SUPABASE_URL || '').replace(/\/+$/, ''),
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY || '',
    secretKey: env.SUPABASE_SECRET_KEY || '',
    bucket: env.SUPABASE_BUCKET || 'gift-media',
  }),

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
