/**
 * {{tokens}} for the business and policy pages (content/pages/{about,contact,pricing}.html and
 * content/legal/*.html), registered with the public site's token system (server/site/layout.js).
 *
 * Every value is plain text built from configuration or from the code's own limits, so the pages
 * can't drift from what the product really does. An owner fact that is not set yet becomes a
 * visible "[To be added by the business owner: …]" marker, never an invented value.
 * Token names start with biz (who we are) or pol (how the service and policies work).
 */
import { config } from './config.js';
import { business, businessInfo, taxInfo, policy, retention } from './business.js';
import { supabaseEnabled } from './supabase.js';
import { registerTokenProvider } from './site/layout.js';

const DAY = 24 * 3600 * 1000;
const todo = (label) => `[To be added by the business owner: ${label}]`;
const or = (value, label) => value || todo(label);

function longDate(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function taxNote() {
  const t = taxInfo();
  if (t.registered) return `The price includes GST at ${t.ratePercent}%. Our GSTIN is ${t.gstin}.`;
  return 'No GST is added: the price shown is the total you pay.';
}

function analyticsNote() {
  const parts = [];
  if (config.ga4 && config.ga4.measurementId) {
    parts.push(
      'We use Google Analytics 4, a service provided by Google, to understand how visitors use the website: for example which pages are visited, whether people start or finish making a surprise, and where visitors came from. '
      + 'It sets Google\'s first-party cookies (_ga and _ga_<id>, which last up to 2 years unless you delete them) and Google receives your browser\'s technical details (such as browser type, screen size and language) and your IP address, which Google says it uses for approximate location and does not store. '
      + 'We never send names, messages, photos, PINs, phone numbers, email addresses or gift links to Google Analytics, and Google signals and ad personalisation are switched off. '
      + 'When a payment is confirmed, our server reports the sale (amount and a one-way code, not the gift\'s id) to Google Analytics.',
    );
  }
  if (config.metaPixel && config.metaPixel.id) {
    parts.push(
      'We use the Meta Pixel (provided by Meta Platforms, Inc.) to measure visits from Meta ads (Facebook and Instagram), to understand which pages people open after clicking those ads, and to record when a purchase is completed on the thank-you page (amount and currency only). '
      + 'It may set Meta cookies such as _fbp (and _fbc when someone arrives from a Meta ad) and Meta may receive your browser\'s technical details and IP address. '
      + 'We do not send names, messages, photos, PINs, phone numbers, email addresses or gift links to Meta through this pixel.',
    );
  }
  if (!parts.length) return 'We do not use analytics, advertising or tracking cookies.';
  return `${parts.join(' ')} You can block these cookies in your browser settings or with a browser add-on; the website still works without them.`;
}

function photoStorageNote() {
  if (supabaseEnabled) {
    return `Photos are stored in a private storage bucket with our cloud storage provider, Supabase, in ${or(business.dataStorageLocations, 'the country/region where photos are stored (DATA_STORAGE_LOCATIONS)')}. They can only be fetched through our server, and only while the gift is active.`;
  }
  return 'Photos are stored on our own server, in a folder that only the application can read. They can only be fetched while the gift is active.';
}

function paymentMethodsNote() {
  return 'You pay through Razorpay Checkout, which offers the methods enabled for our account, such as UPI, debit and credit cards, net banking and wallets.';
}

export function policyTokens() {
  const b = businessInfo();
  return {
    // Who we are
    bizLegalName: or(b.legalName, 'legal name of the business or proprietor'),
    bizAddress: or(b.address, 'business address'),
    bizEmail: or(b.email, 'support email address'),
    bizPhone: or(b.phone, 'support phone number'),
    // For tel: links (digits and +), e.g. <a href="tel:{{bizPhoneHref}}">{{bizPhone}}</a>
    bizPhoneHref: b.phone ? b.phone.replace(/[^\d+]/g, '') : '',
    bizSupportHours: or(b.supportHours, 'customer support hours'),
    bizCountry: or(b.country, 'country where the business is based'),
    bizJurisdiction: or(b.jurisdictionCity, 'city for the courts clause'),
    bizGrievanceName: or(b.grievanceOfficerName, 'grievance officer name'),
    bizGrievanceEmail: or(b.grievanceOfficerEmail, 'grievance officer email address'),
    bizHosting: or(b.hostingProvider, 'name of the web hosting provider'),
    bizStorageRegions: or(b.dataStorageLocations, 'countries/regions where customer data is stored'),
    bizWhatsapp: b.whatsapp ? `WhatsApp: ${b.whatsapp}` : '',
    bizGstNote: taxNote(),
    // How the service works (all from configuration or the code's own limits)
    polPrice: `₹${config.priceInr}`,
    polDays: String(config.linkExpiryDays),
    polCancelHours: String(policy.cancellationWindowHours),
    polUploadDays: String(Math.round(retention.uploadTtlMs / DAY)),
    polPendingDays: String(Math.round(retention.pendingTtlMs / DAY)),
    polEventDays: String(Math.round(retention.webhookEventTtlMs / DAY)),
    polPhotosMax: String(config.limits.photos),
    polUploadMb: String(Math.round(config.limits.uploadBytes / (1024 * 1024))),
    polUpdated: longDate(policy.lastUpdated),
    polTaxNote: taxNote(),
    polAnalyticsNote: analyticsNote(),
    polPhotoStorageNote: photoStorageNote(),
    polPaymentMethods: paymentMethodsNote(),
  };
}

registerTokenProvider(policyTokens);
