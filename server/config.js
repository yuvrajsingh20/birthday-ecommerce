/**
 * Runtime configuration from environment variables (and an optional .env file).
 * See .env.example for every setting.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Project root for content/, public/, data/.
 * On Vercel/Lambda, webpack can bake a machine-local file:// path into import.meta.url;
 * process.cwd() is the function bundle root where NFT placed those folders.
 */
export const ROOT = (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME)
  ? process.cwd()
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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

/** '/<rel>' if public/<rel> exists, else '' — lets media be added by dropping a file in place. */
function dropIn(rel) {
  try { return fs.statSync(path.join(ROOT, 'public', rel)).isFile() ? `/${rel}` : ''; } catch { return ''; }
}
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Math.round(Number(v)));
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|on)$/i.test(v));
/** TRUST_PROXY: how many reverse proxies sit in front of the app (true/yes/on = 1). */
const proxyHops = (v) => (/^(true|yes|on)$/i.test(String(v || '')) ? 1 : Math.max(0, int(v, 0)));

const isProd = env.NODE_ENV === 'production';
const onVercel = Boolean(env.VERCEL);
const razorpayKeyId = env.RAZORPAY_KEY_ID || '';
const razorpayKeySecret = env.RAZORPAY_KEY_SECRET || '';
const hasRazorpay = Boolean(razorpayKeyId && razorpayKeySecret);
/**
 * Postgres gift store: always on Vercel; locally only when USE_DB=on (needs a reachable DATABASE_URL).
 * Keeps DATA_DIR working for offline/local when the Supabase pooler is unreachable.
 */
const useDb = onVercel || bool(env.USE_DB, false);

export const config = Object.freeze({
  isProd,
  onVercel,
  /** True when gifts/orders live in Postgres (Prisma) instead of DATA_DIR JSON. */
  useDb,
  port: int(env.PORT, 3000),
  host: env.HOST || '0.0.0.0',
  /** Public origin used in share links, e.g. https://gifts.example.com (no trailing slash). */
  baseUrl: (env.BASE_URL || '').replace(/\/+$/, ''),
  dataDir: path.resolve(ROOT, env.DATA_DIR || 'data'),
  /**
   * Number of trusted proxies (0 = none). The client address is read that many entries from the
   * right of X-Forwarded-For, so a forged value sent by the client is never used. Use 2 when a
   * CDN sits in front of the host's proxy. Defaults to 1 on Vercel.
   */
  trustProxy: proxyHops(env.TRUST_PROXY !== undefined && env.TRUST_PROXY !== '' ? env.TRUST_PROXY : (onVercel ? '1' : '0')),

  brandName: env.BRAND_NAME || 'Birthday Surprise',
  priceInr: int(env.PRICE_INR, 199),
  /** Optional "regular price" shown struck through. Leave empty to show no discount. */
  mrpInr: int(env.MRP_INR, 0),
  linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 90),
  /**
   * Background track for the film/builder. Defaults to Blue Yung Kai in public/audio.
   * Override with MUSIC_URL, or set MUSIC_URL=off to use the built-in MUSIC_THEME loop instead.
   */
  musicUrl: env.MUSIC_URL === 'off' ? '' : (env.MUSIC_URL || '/audio/blue-yung-kai.mp3'),
  /** Cron secret for GET /api/cron/cleanup (Vercel Cron Authorization: Bearer …). */
  cronSecret: env.CRON_SECRET || '',
  /**
   * Optional birthday video (9:16 MP4, H.264/AAC, a few seconds long) played between the letter and
   * the finale. Defaults to public/video/birthday-wish.mp4 when that file exists; set VIDEO_URL=off
   * to turn the scene off.
   */
  /** Built-in theme when no MUSIC_URL is set: 'acoustic' (default) or 'musicbox'. */
  musicTheme: env.MUSIC_THEME === 'musicbox' ? 'musicbox' : 'acoustic',
  videoUrl: env.VIDEO_URL === 'off' ? '' : (env.VIDEO_URL || dropIn('video/birthday-wish.mp4')),
  supportWhatsApp: env.SUPPORT_WHATSAPP || '',
  /** Public support email shown on the contact page and in Organization structured data. */
  supportEmail: env.SUPPORT_EMAIL || '',

  /**
   * Search and discovery (see docs/seo/TECHNICAL_SEO_IMPLEMENTATION.md).
   * SITE_URL is the canonical origin used in canonical tags, the sitemap, Open Graph and JSON-LD.
   * It falls back to BASE_URL. When both are empty the request's own origin is used, which is fine
   * locally but must not happen in production (the server warns at start-up).
   */
  siteUrl: (env.SITE_URL || env.BASE_URL || '').replace(/\/+$/, ''),
  /**
   * SEO_INDEXING=on|off. Off sends "noindex" on every page and a robots.txt that disallows
   * everything: for staging and preview hosts. Defaults to on in production, off elsewhere.
   */
  indexing: bool(env.SEO_INDEXING, isProd),
  /**
   * CANONICAL_REDIRECT=on 301-redirects GET requests for another host (www vs non-www, a temporary
   * host name) or plain http to SITE_URL. Off by default: turn it on once the proxy in front of the
   * app is known to send X-Forwarded-Proto / X-Forwarded-Host (and TRUST_PROXY is set).
   */
  canonicalRedirect: bool(env.CANONICAL_REDIRECT, false),
  /** Search engine ownership tokens (only the token value, never the whole meta tag). */
  googleSiteVerification: env.GOOGLE_SITE_VERIFICATION || '',
  bingSiteVerification: env.BING_SITE_VERIFICATION || '',
  /** IndexNow key (8–128 letters, digits or dashes); served at /<key>.txt when set. */
  indexNowKey: /^[A-Za-z0-9-]{8,128}$/.test(env.INDEXNOW_KEY || '') ? env.INDEXNOW_KEY : '',
  /** Public profiles of the business (comma-separated URLs) for Organization "sameAs". */
  socialProfiles: (env.SOCIAL_PROFILES || '').split(',').map((s) => s.trim()).filter((s) => /^https:\/\/\S+$/.test(s)),
  /**
   * Link previews of a gift (/g/:id) are generic by default, so a forwarded or cached preview never
   * shows a customer's name. OG_SHOW_RECIPIENT_NAME=on puts the recipient's first name back in.
   */
  ogShowRecipientName: bool(env.OG_SHOW_RECIPIENT_NAME, false),

  /**
   * Analytics (see docs/seo/ORGANIC_ANALYTICS_SPEC.md). Off unless GA4_MEASUREMENT_ID is set.
   * GA4_API_SECRET enables the server-side purchase event (Measurement Protocol).
   */
  ga4: Object.freeze({
    measurementId: /^G-[A-Z0-9]{4,20}$/.test(env.GA4_MEASUREMENT_ID || '') ? env.GA4_MEASUREMENT_ID : '',
    apiSecret: env.GA4_API_SECRET || '',
  }),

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
  // Only with NODE_ENV=development/test (or ALLOW_DEMO_PAYMENTS=yes): a live host that forgot
  // NODE_ENV must refuse orders, not hand out free gifts.
  demoPayments: hasRazorpay ? false : bool(env.ALLOW_DEMO_PAYMENTS, env.NODE_ENV === 'development' || env.NODE_ENV === 'test'),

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
