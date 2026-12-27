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
/** Vercel preview/development deployments run with NODE_ENV=production too; they must not be indexed. */
const vercelNonProduction = onVercel && Boolean(env.VERCEL_ENV) && env.VERCEL_ENV !== 'production';
/** The live production deployment on Vercel (not a preview, not a local run). */
const vercelProduction = onVercel && env.VERCEL_ENV === 'production';

/**
 * The production site's canonical origin, in one place. On the Vercel production deployment it is
 * used whenever SITE_URL (or BASE_URL) is empty, not an http(s) URL, a *.vercel.app host or a former
 * production host (LEGACY_HOSTS), so a stale project setting can never put an old host into canonical
 * tags, the sitemap or robots.txt. SITE_URL set to another https domain still wins.
 *
 * www.wishora.store rather than the bare domain: wishora.store redirects to www on Vercel (308), and
 * a canonical that redirects is a broken signal. To make the bare domain canonical, make it the
 * primary domain in Vercel Domains and change this value to https://wishora.store.
 */
export const PRODUCTION_SITE_URL = 'https://www.wishora.store';
/**
 * Hosts that served the production site before the domain change (comma-separated). Their public
 * pages 301 to the canonical origin, and none of them can ever be the canonical origin.
 */
const DEFAULT_LEGACY_HOSTS = 'birthday-ecommerce.vercel.app,mylifafa.co,www.mylifafa.co';
const LEGACY_HOSTS = env.LEGACY_HOSTS === 'off' ? [] : (env.LEGACY_HOSTS || DEFAULT_LEGACY_HOSTS).split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);

const isVercelAppUrl = (u) => { try { return /\.vercel\.app$/i.test(new URL(u).hostname); } catch { return false; } };
const isHttpUrl = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
const isLegacyUrl = (u) => { try { return LEGACY_HOSTS.includes(new URL(u).host.toLowerCase()); } catch { return false; } };
const configuredSiteUrl = (env.SITE_URL || env.BASE_URL || '').trim().replace(/\/+$/, '');
/**
 * Canonical origin by environment:
 *  - Vercel production: SITE_URL, then BASE_URL, unless empty, not http(s), *.vercel.app or a former
 *    host: then PRODUCTION_SITE_URL.
 *  - Vercel preview/development: '' so each deployment uses its own host (it is noindex too) and
 *    never publishes production URLs for pages that may not exist there.
 *  - Anywhere else (local, tests, another host): SITE_URL, then BASE_URL, else the request's origin.
 */
function resolveSiteUrl() {
  if (vercelNonProduction) return '';
  if (vercelProduction && (!isHttpUrl(configuredSiteUrl) || isVercelAppUrl(configuredSiteUrl) || isLegacyUrl(configuredSiteUrl))) return PRODUCTION_SITE_URL;
  return configuredSiteUrl;
}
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

  brandName: env.BRAND_NAME || 'Wishora',
  /** Short brand line, used in the footer, Organization "slogan" and llms.txt. BRAND_TAGLINE=off hides it. */
  brandTagline: env.BRAND_TAGLINE === 'off' ? '' : (env.BRAND_TAGLINE || 'Digital Surprises, Wrapped With Love.'),
  priceInr: int(env.PRICE_INR, 149),
  /** Optional "regular price" shown struck through. Leave empty to show no discount. */
  mrpInr: int(env.MRP_INR, 0),
  /**
   * Comeback offer: when a shopper leaves checkout after filling details, the next Pay
   * can request offer "exit" and pay this many rupees less. 0 disables it. Capped below PRICE_INR.
   */
  exitDiscountInr: Math.max(0, int(env.EXIT_DISCOUNT_INR, 20)),
  /** Days a paid link stays open. Then it closes, and the gift's photos and messages are deleted. (0 or less would close it at once: 365.) */
  linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 365) > 0 ? int(env.LINK_EXPIRY_DAYS, 365) : 365,
  /**
   * Background track for the birthday film. Defaults to Blue (Yung Kai) in public/audio.
   * Override with MUSIC_URL, or set MUSIC_URL=off to use the built-in MUSIC_THEME loop instead.
   * The Christmas film uses its music-box theme and plays Snowman when the tree lights.
   */
  musicUrl: env.MUSIC_URL === 'off' ? '' : (env.MUSIC_URL || '/audio/blue-yung-kai.mp3'),
  /** Cron secret for GET /api/cron/cleanup (Vercel Cron Authorization: Bearer …). */
  cronSecret: env.CRON_SECRET || '',
  /**
   * Hidden owner admin (footer copyright → login). Set ADMIN_ID + ADMIN_PASSWORD in .env.
   * Session tokens are HMAC-signed with ADMIN_SESSION_SECRET (falls back to CRON_SECRET).
   */
  admin: Object.freeze({
    id: env.ADMIN_ID || '',
    password: env.ADMIN_PASSWORD || '',
    sessionSecret: env.ADMIN_SESSION_SECRET || env.CRON_SECRET || '',
  }),
  /**
   * Gmail (or any SMTP) for purchase confirmation emails.
   * Set SMTP_USER + SMTP_PASS (Gmail app password). Optional SMTP_HOST/PORT/FROM.
   */
  mail: Object.freeze({
    host: env.SMTP_HOST || (env.SMTP_USER || env.SMTP_PASS ? 'smtp.gmail.com' : ''),
    port: int(env.SMTP_PORT, 465),
    secure: (env.SMTP_SECURE || 'on') !== 'off',
    user: env.SMTP_USER || '',
    pass: env.SMTP_PASS || '',
    fromEmail: env.SMTP_FROM || env.SMTP_USER || env.BUSINESS_EMAIL || env.SUPPORT_EMAIL || '',
  }),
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
   * locally but must not happen in production (the server warns at start-up). On Vercel see
   * resolveSiteUrl(): production never uses a *.vercel.app or former host, previews use their own.
   */
  siteUrl: resolveSiteUrl(),
  /** True when siteUrl is the built-in production default, not a SITE_URL/BASE_URL someone set. */
  siteUrlIsDefault: vercelProduction && resolveSiteUrl() !== configuredSiteUrl,
  /**
   * LEGACY_HOSTS: host names that used to serve the production site (comma-separated; default
   * birthday-ecommerce.vercel.app, mylifafa.co, www.mylifafa.co; "off" for none). Their public
   * pages, sitemap, robots.txt and llms.txt 301 to the canonical origin. API calls, gift links (/g/),
   * media, the builder, the demo and static files are not redirected, so webhooks, the cron job and
   * links already sent keep working there (server/site/index.js legacyHostRedirect).
   */
  legacyHosts: LEGACY_HOSTS,
  /**
   * SEO_INDEXING=on|off. Off sends "noindex" on every page and a robots.txt that disallows
   * everything: for staging and preview hosts. Defaults to on in production, off elsewhere
   * (including Vercel preview deployments, which also run with NODE_ENV=production).
   */
  indexing: bool(env.SEO_INDEXING, isProd && !vercelNonProduction),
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
   * Meta (Facebook) Pixel. Off unless META_PIXEL_ID is a numeric pixel id. Its base code is inlined
   * in <head> (server/meta-pixel.js); public/js/core/analytics.js sends the funnel events.
   * META_CAPI_TOKEN turns on the Conversions API (server/meta.js): the server reports AddPaymentInfo
   * and verified purchases itself. META_TEST_EVENT_CODE sends those to Events Manager > Test events
   * only (remove it after testing). META_DOMAIN_VERIFICATION is the content of Meta's
   * facebook-domain-verification meta tag (home page only).
   */
  metaPixel: Object.freeze({
    id: /^\d{10,20}$/.test(env.META_PIXEL_ID || '') ? env.META_PIXEL_ID : '',
    capiToken: /^[A-Za-z0-9_\-|.]{20,1000}$/.test(env.META_CAPI_TOKEN || '') ? env.META_CAPI_TOKEN : '',
    testEventCode: /^[A-Za-z0-9]{4,32}$/.test(env.META_TEST_EVENT_CODE || '') ? env.META_TEST_EVENT_CODE : '',
    apiVersion: /^v\d{2,3}\.\d$/.test(env.META_API_VERSION || '') ? env.META_API_VERSION : 'v27.0',
    domainVerification: /^[A-Za-z0-9]{10,64}$/.test(env.META_DOMAIN_VERIFICATION || '') ? env.META_DOMAIN_VERIFICATION : '',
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
    momentMax: 80,
    mixtapeMomentMax: 120,
    wishMax: 50,
    songMax: 80,
    photos: 8,
    mixtapePhotos: 15,
    captionMax: 60,
    letterMin: 10,
    letterMax: 500,
    hintMax: 60,
    uploadBytes: 3 * 1024 * 1024,
  }),
});

export const paymentProvider = hasRazorpay ? 'razorpay' : config.demoPayments ? 'demo' : 'none';

/**
 * A wrong canonical origin is invisible on the page itself, so say it in the logs. This runs on
 * every cold start, including Vercel functions (server/index.js start-up warnings do not run there).
 */
function siteUrlProblem(u) {
  if (!u) return '';
  let host = '';
  try { host = new URL(u).host; } catch { return `SITE_URL "${u}" is not a valid URL`; }
  if (!u.startsWith('https://')) return `SITE_URL "${u}" is not https`;
  if (/\.vercel\.app$/i.test(host)) return `SITE_URL "${u}" is a *.vercel.app host, so canonical tags, the sitemap, robots.txt and Open Graph URLs point there instead of your own domain`;
  if (LEGACY_HOSTS.includes(host.toLowerCase())) return `SITE_URL "${u}" is a former production host (LEGACY_HOSTS), so canonical tags, the sitemap, robots.txt and Open Graph URLs point at a retired domain`;
  return '';
}
if (vercelProduction && configuredSiteUrl !== config.siteUrl) {
  const why = !configuredSiteUrl ? 'SITE_URL and BASE_URL are not set'
    : !isHttpUrl(configuredSiteUrl) ? `SITE_URL/BASE_URL "${configuredSiteUrl}" is not a valid http(s) URL`
    : isVercelAppUrl(configuredSiteUrl) ? `SITE_URL/BASE_URL "${configuredSiteUrl}" is a *.vercel.app host`
    : `SITE_URL/BASE_URL "${configuredSiteUrl}" is a former production host`;
  console.warn(`[site] ${why}: using ${PRODUCTION_SITE_URL} for canonical tags, the sitemap, robots.txt, Open Graph and structured data. Set SITE_URL=${PRODUCTION_SITE_URL} in Vercel (Production) to make this explicit.`);
}
if (isProd && !vercelNonProduction && siteUrlProblem(config.siteUrl)) {
  console.warn(`[site] ${siteUrlProblem(config.siteUrl)}. Set SITE_URL to the domain that serves the site with a 200 (see .env.example).`);
}
