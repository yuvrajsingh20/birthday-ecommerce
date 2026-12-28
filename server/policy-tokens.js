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
import { linkLifeExact } from './link-life.js';
import { SERIES_NAME } from './cards.js';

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

/** The Meta Pixel runs on the website (META_PIXEL_ID). */
const metaOn = () => Boolean(config.metaPixel && config.metaPixel.id);
/** The buyer's email and mobile number reach Meta, hashed: from the pixel at payment (advanced matching). */
const contactToMeta = () => metaOn();
/** The server also reports to Meta (META_CAPI_TOKEN, server/meta.js). */
const serverToMeta = () => Boolean(metaOn() && config.metaPixel.capiToken);

/** Sentences about advertising that depend on whether Meta's tools are on (privacy policy, terms). */
function adsTokens() {
  const ads = metaOn();
  const contact = contactToMeta();
  return {
    polAdsSummary: ads
      ? 'We don\'t sell your data or send you marketing. We share some data with Meta to measure and improve our ads on Facebook and Instagram (see section 10).'
      : 'We don\'t sell your data, use it for advertising or send you marketing.',
    polProviderList: ads ? 'Razorpay, our hosting and storage providers, Google and Meta' : 'Razorpay, our hosting and storage providers and Google',
    polAdsUse: ads
      ? 'We do not sell your data. We use it for advertising only as section 10 describes: to measure and improve our ads on Facebook and Instagram.'
      : 'We do not sell your data, and we do not use it for advertising.',
    // The same for the about page, which has no "section 10".
    polAboutAds: ads
      ? 'We share some of it with Meta, as the Privacy Policy describes, to measure and improve our own ads.'
      : 'We don\'t use it for advertising.',
    // OG_SHOW_RECIPIENT_NAME puts the first name in the preview's title (server/occasion.js linkPreview).
    polLinkPreview: config.ogShowRecipientName
      ? 'its preview shows a general description and picture, and a title that can include the recipient\'s name. It never shows photos or messages.'
      : 'its preview shows a general title, description and picture, with no names, photos or messages.',
    polAdsShare: ads
      ? 'We do not sell personal data. The only data we share for advertising is what section 10 describes under Analytics, for Meta.'
      : 'We do not sell personal data, and we do not share it with anyone for advertising.',
    polOtherCookies: ads
      ? 'Razorpay\'s payment form, Google\'s services (fonts, and analytics if we use it) and the Meta Pixel may set or read their own cookies or similar data in your browser, under their own policies.'
      : 'Razorpay\'s payment form and Google\'s services (fonts, and analytics if we use it) may set or read their own cookies or similar data in your browser, under their own policies.',
    polCheckoutContactUse: contact
      ? 'We use them to help you with this order, for example to contact you about a payment, a refund or a complaint about the gift. They are also sent to Meta in hashed form, to measure and improve our ads on Facebook and Instagram (see section 10).'
      : 'We use them only to help you with this order, for example to contact you about a payment, a refund or a complaint about the gift.',
    polTermsContactUse: contact
      ? 'We use the phone number and email you give at checkout to help with your order, for example with your invoice or a refund, and, in hashed form, to measure our ads on Facebook and Instagram. We don\'t send marketing messages, and we don\'t sell personal data.'
      : 'We use the phone number and email you give at checkout only to help with your order, for example with your invoice or a refund. We don\'t send marketing messages, and we don\'t sell personal data or use it for advertising.',
  };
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
  if (metaOn()) {
    parts.push(
      'We use the Meta Pixel, a tool provided by Meta Platforms, Inc., to measure and improve our ads on Facebook and Instagram. '
      + 'It runs on our website, except on gift pages. It records which of our pages you visit and the steps of buying: viewing the product, finishing a preview, opening checkout, starting a payment and completing a purchase, with the amount and currency. '
      + 'When you start a payment and on the thank-you page, it also sends your mobile number and email address if you gave them, in hashed form: the pixel makes them unreadable (SHA-256) in your browser before sending them. '
      + 'It sets Meta\'s cookies _fbp, which identifies your browser, and _fbc, when you arrive from one of our ads. Both last up to 90 days. Meta receives your browser\'s technical details and your IP address. '
      + 'If you arrive from one of our ads, the app also keeps the ad\'s click code in your browser (bd.fbc.v1, below), so that the purchase can be credited to that ad even if cookies are blocked.',
    );
    if (serverToMeta()) {
      parts.push(
        'When you start a payment and when it is confirmed, our server also reports these two steps directly to Meta (Meta\'s Conversions API), so that they count even if your browser blocks the pixel. '
        + 'It sends the amount and currency, a one-way code for the order, your mobile number and email address if you gave them, in hashed form (made unreadable with SHA-256 before they leave our server), the _fbp and _fbc codes, and the IP address and browser details you used when you started the payment.',
      );
    }
    parts.push(
      'Meta uses this to work out which purchases came from our ads, to report the results to us and to show our ads to people more likely to be interested in them, under its own terms and privacy policy. '
      + 'We never send names, messages, photos, PINs or gift links to Meta. '
      + 'You can limit ads based on your activity on other websites in your Facebook or Instagram ad settings (Accounts Center, Ad preferences).',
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
    polLinkLife: linkLifeExact(config.linkExpiryDays),
    polCancelHours: String(policy.cancellationWindowHours),
    polUploadDays: String(Math.round(retention.uploadTtlMs / DAY)),
    polPendingDays: String(Math.round(retention.pendingTtlMs / DAY)),
    polEventDays: String(Math.round(retention.webhookEventTtlMs / DAY)),
    polPhotosMax: String(config.limits.photos),
    polUploadMb: String(Math.round(config.limits.uploadBytes / (1024 * 1024))),
    polUpdated: longDate(policy.lastUpdated),
    polSeriesName: SERIES_NAME,
    polTaxNote: taxNote(),
    polAnalyticsNote: analyticsNote(),
    ...adsTokens(),
    polPhotoStorageNote: photoStorageNote(),
    polPaymentMethods: paymentMethodsNote(),
  };
}

registerTokenProvider(policyTokens);
