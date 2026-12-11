/**
 * The business behind the shop: who runs it, how to reach them, how tax applies, and the policy
 * settings the public pages, invoices, checkout and admin checks share.
 *
 * Every value comes from the environment (see .env.example, "Business details"). Nothing is invented:
 * a value the owner has not set stays '' and is shown as a marked placeholder on the public pages,
 * and `npm run admin -- check` plus the startup log list what is still missing.
 *
 * Importing config.js first makes sure .env has been loaded into process.env.
 */
import { config } from './config.js';

const env = process.env;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const int = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Math.round(Number(v)));
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
const DAY_MS = 24 * 3600 * 1000;

export const business = Object.freeze({
  legalName: str(env.BUSINESS_LEGAL_NAME),
  brandName: str(env.BUSINESS_BRAND_NAME) || config.brandName,
  address: str(env.BUSINESS_ADDRESS),
  // One support address: BUSINESS_EMAIL, or SUPPORT_EMAIL (used by the public site's pages).
  email: str(env.BUSINESS_EMAIL) || str(config.supportEmail),
  phone: str(env.BUSINESS_PHONE),
  whatsapp: config.supportWhatsApp || '',
  supportHours: str(env.BUSINESS_SUPPORT_HOURS),
  country: str(env.BUSINESS_COUNTRY),
  currency: (str(env.BUSINESS_CURRENCY) || 'INR').toUpperCase(),
  gstin: str(env.BUSINESS_GSTIN).toUpperCase(),
  state: str(env.BUSINESS_STATE),
  jurisdictionCity: str(env.BUSINESS_JURISDICTION_CITY),
  grievanceOfficerName: str(env.GRIEVANCE_OFFICER_NAME),
  grievanceOfficerEmail: str(env.GRIEVANCE_OFFICER_EMAIL),
  hostingProvider: str(env.HOSTING_PROVIDER),
  dataStorageLocations: str(env.DATA_STORAGE_LOCATIONS),
});

export const tax = Object.freeze({
  /** GST applies only when BUSINESS_GSTIN is set. Prices are always the total the customer pays. */
  gstRatePercent: num(env.GST_RATE_PERCENT, 18),
  sac: str(env.GST_SAC),
});

export const invoiceSettings = Object.freeze({
  /** Up to 4 letters/digits. Numbers look like INV/2627/000001: at most 16 characters (CGST rule 46). */
  prefix: str(env.INVOICE_PREFIX).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'INV',
});

export const policy = Object.freeze({
  /** A paid gift that nobody has opened yet can be cancelled for a full refund within this many hours. */
  cancellationWindowHours: Math.max(0, int(env.CANCELLATION_WINDOW_HOURS, 24)),
  /** 'Last updated' date printed on the policy pages (YYYY-MM-DD). */
  lastUpdated: /^\d{4}-\d{2}-\d{2}$/.test(str(env.POLICY_LAST_UPDATED)) ? str(env.POLICY_LAST_UPDATED) : '2026-12-12',
});

/** How long data lives when nobody pays for it. Paid gifts follow config.linkExpiryDays. */
export const retention = Object.freeze({
  uploadTtlMs: 7 * DAY_MS,
  pendingTtlMs: 7 * DAY_MS,
  webhookEventTtlMs: 30 * DAY_MS,
});

/** Owner facts the public pages, invoices and the Razorpay review need: [key, env var, label]. */
export const REQUIRED_FIELDS = Object.freeze([
  ['legalName', 'BUSINESS_LEGAL_NAME', 'Legal name of the business or proprietor'],
  ['address', 'BUSINESS_ADDRESS', 'Business address'],
  ['email', 'BUSINESS_EMAIL', 'Support email address'],
  ['phone', 'BUSINESS_PHONE', 'Support phone number'],
  ['supportHours', 'BUSINESS_SUPPORT_HOURS', 'Customer support hours'],
  ['country', 'BUSINESS_COUNTRY', 'Country where the business is based'],
  ['grievanceOfficerName', 'GRIEVANCE_OFFICER_NAME', 'Grievance officer name'],
  ['jurisdictionCity', 'BUSINESS_JURISDICTION_CITY', 'City for the courts clause in the terms'],
]);

/** Shown when set; not blocking. */
export const OPTIONAL_FIELDS = Object.freeze([
  ['gstin', 'BUSINESS_GSTIN', 'GSTIN (only if the business is registered under GST)'],
  ['state', 'BUSINESS_STATE', 'State of the business (needed for GST invoices)'],
  ['grievanceOfficerEmail', 'GRIEVANCE_OFFICER_EMAIL', 'Grievance officer email (defaults to the support email)'],
  ['hostingProvider', 'HOSTING_PROVIDER', 'Name of the web hosting provider'],
  ['dataStorageLocations', 'DATA_STORAGE_LOCATIONS', 'Countries/regions where customer data is stored'],
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// 15 characters: 2-digit state code, 10-character PAN, entity number, 'Z', check character.
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function missingBusinessFields() {
  return REQUIRED_FIELDS.filter(([key]) => !business[key]).map(([key, envName, label]) => ({ key, env: envName, label }));
}

/** Values that are set but malformed (missing ones are reported by missingBusinessFields). */
export function invalidBusinessFields() {
  const out = [];
  const bad = (key, envName, problem) => out.push({ key, env: envName, problem });
  if (business.email && !EMAIL_RE.test(business.email)) bad('email', 'BUSINESS_EMAIL', 'is not a valid email address');
  if (business.grievanceOfficerEmail && !EMAIL_RE.test(business.grievanceOfficerEmail)) bad('grievanceOfficerEmail', 'GRIEVANCE_OFFICER_EMAIL', 'is not a valid email address');
  if (business.phone && business.phone.replace(/\D/g, '').length < 8) bad('phone', 'BUSINESS_PHONE', 'does not look like a phone number');
  if (business.gstin && !GSTIN_RE.test(business.gstin)) bad('gstin', 'BUSINESS_GSTIN', 'is not in GSTIN format (15 characters, e.g. 22AAAAA0000A1Z5)');
  if (business.gstin && !business.state) bad('state', 'BUSINESS_STATE', 'is needed on GST invoices when BUSINESS_GSTIN is set');
  if (business.currency !== 'INR') bad('currency', 'BUSINESS_CURRENCY', 'must be INR: prices and Razorpay orders are in Indian rupees');
  if (!(tax.gstRatePercent >= 0 && tax.gstRatePercent <= 28)) bad('gstRatePercent', 'GST_RATE_PERCENT', 'must be between 0 and 28');
  return out;
}

/** Business facts for pages and invoices. Empty strings mean "not provided yet". */
export function businessInfo() {
  return { ...business, grievanceOfficerEmail: business.grievanceOfficerEmail || business.email };
}

/** How GST applies. Without a GSTIN the business charges no GST. */
export function taxInfo() {
  const registered = Boolean(business.gstin);
  return {
    registered,
    gstin: business.gstin,
    ratePercent: registered ? tax.gstRatePercent : 0,
    sac: registered ? tax.sac : '',
    inclusive: true,
  };
}

/**
 * Split a tax-inclusive total (paise) into taxable value and GST, or null when not GST-registered.
 * With no recipient address on record, the place of supply of this B2C service is the supplier's
 * location, so the split is CGST + SGST (intra-state); SGST takes any odd paisa. Owner/CA to confirm.
 */
export function splitTax(totalPaise) {
  const t = taxInfo();
  if (!t.registered || !t.ratePercent) return null;
  const taxable = Math.round((totalPaise * 100) / (100 + t.ratePercent));
  const gst = totalPaise - taxable;
  const cgst = Math.floor(gst / 2);
  return { taxablePaise: taxable, gstPaise: gst, cgstPaise: cgst, sgstPaise: gst - cgst, igstPaise: 0, ratePercent: t.ratePercent, placeOfSupply: business.state || '' };
}

/**
 * Everything that blocks taking real payments, as one-line messages (startup log in production and
 * `npm run admin -- check`). An empty list means nothing in the configuration blocks going live.
 */
export function complianceWarnings() {
  const out = [];
  for (const f of missingBusinessFields()) out.push(`${f.env} is not set (${f.label}): public pages show a placeholder instead`);
  for (const f of invalidBusinessFields()) out.push(`${f.env} ${f.problem}`);
  const origin = config.siteUrl || config.baseUrl || '';
  if (!/^https:\/\//.test(origin)) out.push('BASE_URL (or SITE_URL) must be the live https:// address of the site');
  const rz = config.razorpay;
  if (Boolean(rz.keyId) !== Boolean(rz.keySecret)) out.push('Only one of RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET is set: both are needed');
  else if (!rz.keyId) out.push('RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set: real payments are off');
  else if (/^rzp_test_/.test(rz.keyId) && config.isProd) out.push('Razorpay TEST keys are in use in production: switch to live keys after activation');
  if (!rz.webhookSecret) out.push('RAZORPAY_WEBHOOK_SECRET is not set: closed-tab payments, failures and refunds will not sync automatically');
  const mp = config.metaPixel;
  if (mp.id && !mp.capiToken) out.push('META_CAPI_TOKEN is not set: purchases reach Meta only from the browser pixel, so sales from blocked pixels or tabs that never come back from the UPI app are not credited to your ads');
  if (mp.capiToken && !mp.id) out.push('META_CAPI_TOKEN is set without META_PIXEL_ID: the Conversions API stays off');
  if (mp.id && mp.capiToken && mp.testEventCode && config.isProd) out.push('META_TEST_EVENT_CODE is set in production: every server event is marked as a test event. Remove it once testing is done');
  if (config.demoPayments && config.isProd) out.push('Demo payments are on in production (ALLOW_DEMO_PAYMENTS): gifts activate without payment');
  // A struck-through 'regular price' must be a real price the product was sold at (CCPA dark-patterns guidelines).
  if (config.mrpInr > config.priceInr) out.push(`MRP_INR=${config.mrpInr} shows a struck-through regular price: keep it only if the product really sold at that price (otherwise remove it)`);
  return out;
}

/** Public business and policy pages. Paths are stable: they go into the Razorpay dashboard. */
export const POLICY_PATHS = Object.freeze({
  about: '/about',
  contact: '/contact',
  pricing: '/pricing',
  terms: '/terms-and-conditions',
  privacy: '/privacy-policy',
  delivery: '/shipping-and-delivery-policy',
});

/** What the browser app may know about the business (all of it is public anyway). */
export function publicBusinessConfig() {
  const t = taxInfo();
  return {
    brandName: business.brandName,
    legalName: business.legalName || null,
    email: business.email || null,
    phone: business.phone || null,
    whatsapp: business.whatsapp || null,
    supportHours: business.supportHours || null,
    tax: { gstRegistered: t.registered, ratePercent: t.ratePercent, inclusive: true },
    cancellationWindowHours: policy.cancellationWindowHours,
    policies: POLICY_PATHS,
  };
}
