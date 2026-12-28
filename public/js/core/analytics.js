/**
 * Analytics for every page (marketing pages, builder, gift, demo). See docs/seo/ORGANIC_ANALYTICS_SPEC.md.
 *
 *   initAnalytics({ pageType, title })   once per page; loads GA4 if <meta name="ga4-id"> exists,
 *                                        and Meta Pixel if <meta name="meta-pixel-id"> exists
 *   track(name, params)                  send an event (dropped silently when GA4 is off)
 *   attributionForServer()               first-touch info sent with a new gift, for the server-side purchase
 *   trackMeta(event, params, eventId)    Meta Pixel standard event; eventId matches the server's copy
 *   metaForServer()                      the browser's Meta ids (_fbp/_fbc), sent with a new gift for
 *                                        the server's Conversions API events (server/meta.js)
 *
 * Privacy rules enforced here, whatever the caller passes:
 *  - event parameters are allow-listed, and values must be numbers, booleans or short tokens
 *    (no spaces), so names, letters, captions, PINs, phones or emails can't be sent;
 *  - gift links (/g/<id>) are reported as /g/[gift]; query strings keep only utm_* and lang;
 *  - page titles on the builder and gift pages are replaced by fixed labels (their tab titles
 *    contain the recipient's name);
 *  - Google signals and ad personalisation are turned off.
 */

import { getOccasion, isCard, isChristmas, isMixtape, isRecap } from './occasion.js';
import { CARDS } from './cards.js';

const META = typeof document !== 'undefined' ? document.querySelector('meta[name="ga4-id"]') : null;
const GA_ID = META && /^G-[A-Z0-9]{4,20}$/.test(META.content) ? META.content : '';
const PIXEL_META = typeof document !== 'undefined' ? document.querySelector('meta[name="meta-pixel-id"]') : null;
const PIXEL_ID = PIXEL_META && /^\d{10,20}$/.test(PIXEL_META.content) ? PIXEL_META.content : '';
const ATTR_KEY = 'bd.attr.v1';
/** The fbclid of a Meta ad click, kept in case the _fbc cookie is blocked (listed in the privacy policy). */
const FBC_KEY = 'bd.fbc.v1';
const FBC_TTL_MS = 90 * 24 * 3600 * 1000;
const FBP_RE = /^fb\.\d\.\d{10,13}\.\d{1,30}$/;
const FBC_RE = /^fb\.\d\.\d{10,13}\.[A-Za-z0-9_\-.]{8,500}$/;
const FBCLID_RE = /^[A-Za-z0-9_\-.]{8,480}$/;
/** Same product id as the GA4 item and the server's Meta events (server/occasion.js). */
const META_PRODUCT = isCard() ? CARDS[getOccasion()].product : isChristmas() ? 'christmas-surprise' : isMixtape() ? 'mixtape-recap' : isRecap() ? 'yearly-recap' : 'birthday-surprise';

const PARAMS = new Set(['page_type', 'cta_location', 'step', 'method', 'traffic_type', 'source_type', 'lang', 'value', 'currency', 'photo_count', 'reason_count', 'has_age', 'cake', 'link_path']);
const TOKEN = /^[A-Za-z0-9_\-./[\]]{1,60}$/;

let ready = false;
let pixelReady = false;
let pageTypeLabel = 'page';

/** Path only, with gift ids masked and only harmless query parameters kept. */
export function sanitizeUrl(href) {
  try {
    const u = new URL(href, location.href);
    if (u.origin !== location.origin) return `${u.origin}/`;
    let p = u.pathname.replace(/^\/g\/[A-Za-z0-9]{8,32}\/?$/, '/g/[gift]').replace(/^\/(m|u)\/.*$/, '/$1/[media]');
    const keep = new URLSearchParams();
    for (const [k, v] of u.searchParams) if ((/^utm_[a-z]+$/.test(k) || k === 'lang') && TOKEN.test(v)) keep.set(k, v);
    const q = keep.toString();
    return `${u.origin}${p}${q ? `?${q}` : ''}`;
  } catch {
    return `${location.origin}/`;
  }
}

function cleanParams(params = {}) {
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    if (!PARAMS.has(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && TOKEN.test(v)) out[k] = v;
  }
  return out;
}

/* ------------------------------------------------------------------ traffic source */
const SEARCH = /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|yandex\.[a-z.]+|ecosia\.org|baidu\.com|search\.brave\.com|startpage\.com|qwant\.com)$/;
const AI = /(^|\.)(chatgpt\.com|chat\.openai\.com|perplexity\.ai|copilot\.microsoft\.com|gemini\.google\.com|claude\.ai|you\.com|phind\.com|meta\.ai|chat\.deepseek\.com|grok\.com)$/;
const SOCIAL = /(^|\.)(facebook\.com|instagram\.com|t\.co|twitter\.com|x\.com|linkedin\.com|lnkd\.in|pinterest\.[a-z.]+|reddit\.com|youtube\.com|whatsapp\.com|wa\.me|snapchat\.com|threads\.net|quora\.com)$/;

/** search | ai_assistant | social | referral | campaign | direct | internal */
export function classifyTraffic(referrer, params) {
  const src = (params.get('utm_source') || '').toLowerCase();
  const medium = (params.get('utm_medium') || '').toLowerCase();
  let host = '';
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ''; } catch { host = ''; }
  if (host && host === location.hostname) return { type: 'internal', host };
  // ChatGPT and some other assistants tag their links with utm_source.
  if (AI.test(src) || /^(chatgpt|perplexity|copilot|gemini|claude)/.test(src)) return { type: 'ai_assistant', host: host || src };
  if (AI.test(host)) return { type: 'ai_assistant', host };
  if (medium && medium !== 'organic') return { type: 'campaign', host };
  if (SEARCH.test(host) || medium === 'organic') return { type: 'search', host };
  if (SOCIAL.test(host)) return { type: 'social', host };
  if (host) return { type: 'referral', host };
  return { type: 'direct', host: '' };
}

/** First page of the visit: where they landed and how they got there (kept for this tab session). */
function rememberLanding() {
  let stored = null;
  try { stored = JSON.parse(sessionStorage.getItem(ATTR_KEY) || 'null'); } catch { stored = null; }
  if (stored) return { landing: stored, isLanding: false };
  const params = new URLSearchParams(location.search);
  const { type, host } = classifyTraffic(document.referrer, params);
  if (type === 'internal') return { landing: null, isLanding: false };
  const pick = (k) => { const v = params.get(k) || ''; return TOKEN.test(v.replace(/ /g, '_')) ? v.slice(0, 60) : ''; };
  const landing = {
    landing: sanitizeUrl(location.href).replace(location.origin, '').split('?')[0] || '/',
    type,
    ref: host.slice(0, 80),
    source: pick('utm_source') || host.replace(/^www\./, '').slice(0, 60),
    medium: pick('utm_medium') || (type === 'search' ? 'organic' : type === 'direct' ? '(none)' : type),
    campaign: pick('utm_campaign'),
  };
  try { sessionStorage.setItem(ATTR_KEY, JSON.stringify(landing)); } catch { /* storage blocked */ }
  return { landing, isLanding: true };
}

/* ------------------------------------------------------------------ GA4 */
function cookieJar() {
  return Object.fromEntries(document.cookie.split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
}

function gaCookieIds() {
  const jar = cookieJar();
  const ga = jar._ga || '';
  const cid = (/^GA\d\.\d\.(\d+\.\d+)$/.exec(ga) || [])[1] || '';
  const sess = GA_ID ? jar[`_ga_${GA_ID.slice(2)}`] || '' : '';
  const sid = (/^GS\d\.\d\.(\d+)\./.exec(sess) || /[.$]s(\d+)/.exec(sess) || [])[1] || '';
  return { cid, sid };
}

function loadGtag(config) {
  window.dataLayer = window.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, config);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  document.head.appendChild(s);
}

/**
 * Meta Pixel. Its base code normally runs inline in <head> (server/meta-pixel.js) and has already
 * sent the PageView. This loads it only for a page served without that script (e.g. a copy cached
 * before it existed), with the same settings.
 */
function loadMetaPixel() {
  if (!PIXEL_ID || pixelReady) return;
  pixelReady = true;
  if (typeof window.fbq === 'function') return;
  /* eslint-disable prefer-rest-params, no-unused-expressions */
  !(function (f, b, e, v, n, t, s) {
    if (f.fbq) return;
    n = f.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    };
    if (!f._fbq) f._fbq = n;
    n.push = n;
    n.loaded = !0;
    n.version = '2.0';
    n.queue = [];
    t = b.createElement(e);
    t.async = !0;
    t.src = v;
    s = b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t, s);
  })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable prefer-rest-params, no-unused-expressions */
  // No automatic events, page metadata or matching of emails/phones found in the page (it read the
  // footer's support email as every visitor's email). Buyers are matched by the server instead.
  window.fbq('set', 'autoConfig', false, PIXEL_ID);
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');
}

/** Keep the fbclid of a Meta ad click (as an _fbc value), for when the _fbc cookie is blocked. */
function rememberAdClick() {
  let id = '';
  try { id = new URLSearchParams(location.search).get('fbclid') || ''; } catch { id = ''; }
  if (!FBCLID_RE.test(id)) return;
  try {
    const prev = JSON.parse(localStorage.getItem(FBC_KEY) || 'null');
    if (prev && typeof prev.fbc === 'string' && prev.fbc.endsWith(`.${id}`)) return; // same click: keep its first time
    const now = Date.now();
    localStorage.setItem(FBC_KEY, JSON.stringify({ fbc: `fb.1.${now}.${id}`, at: now }));
  } catch { /* storage blocked */ }
}

function storedFbc() {
  try {
    const v = JSON.parse(localStorage.getItem(FBC_KEY) || 'null');
    if (v && typeof v.fbc === 'string' && FBC_RE.test(v.fbc) && Date.now() - Number(v.at) < FBC_TTL_MS) return v.fbc;
  } catch { /* storage blocked or bad JSON */ }
  return '';
}

/**
 * The browser's Meta ids for the server's Conversions API events (null when the pixel is off):
 * _fbp (this browser) and _fbc (the Meta ad click that brought the visitor), from the pixel's
 * cookies, or the remembered ad click when the cookie is missing.
 */
export function metaForServer() {
  if (!PIXEL_ID) return null;
  let jar = {};
  try { jar = cookieJar(); } catch { jar = {}; }
  const out = {};
  if (FBP_RE.test(jar._fbp || '')) out.fbp = jar._fbp;
  const fbc = FBC_RE.test(jar._fbc || '') ? jar._fbc : storedFbc();
  if (fbc) out.fbc = fbc;
  return Object.keys(out).length ? out : null;
}

/**
 * pageType: home | landing | article | blog | builder | gift | demo | other.
 * title: a fixed label for pages whose document.title can hold personal data.
 */
export function initAnalytics({ pageType = 'other', title = '' } = {}) {
  pageTypeLabel = pageType;
  const { landing, isLanding } = rememberLanding();
  loadMetaPixel();
  if (PIXEL_ID) rememberAdClick();
  if (!GA_ID || ready) return { landing, isLanding };
  ready = true;
  const ref = document.referrer ? sanitizeUrl(document.referrer) : '';
  loadGtag({
    send_page_view: false,
    page_location: sanitizeUrl(location.href),
    page_referrer: ref,
    page_title: title || document.title,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  track('page_view', { page_type: pageType });
  if (isLanding && landing && (landing.type === 'search' || landing.type === 'ai_assistant')) {
    track('organic_landing_page_view', { page_type: pageType, source_type: landing.type });
  }
  return { landing, isLanding };
}

export function track(name, params = {}) {
  if (!GA_ID || !ready || typeof window.gtag !== 'function' || !/^[a-z_]{3,40}$/.test(name)) return;
  window.gtag('event', name, cleanParams({ page_type: pageTypeLabel, ...params }));
}

/**
 * Meta Pixel standard event (ViewContent, CustomizeProduct, InitiateCheckout, AddPaymentInfo,
 * Purchase). The product id, amount and currency only — never names, PINs, phones, emails or gift
 * links. `eventId` is the id the server's copy of the same event uses (server/meta.js), so Meta
 * counts it once. No-op when the pixel is off.
 */
export function trackMeta(event, params = {}, eventId = '') {
  if (!PIXEL_ID || typeof window.fbq !== 'function' || !/^[A-Za-z][A-Za-z0-9_]{2,40}$/.test(event)) return;
  const out = { content_ids: [META_PRODUCT], content_type: 'product', contents: [{ id: META_PRODUCT, quantity: 1 }] };
  if (typeof params.value === 'number' && Number.isFinite(params.value)) out.value = params.value;
  if (typeof params.currency === 'string' && /^[A-Z]{3}$/.test(params.currency)) out.currency = params.currency;
  if (typeof params.content_name === 'string' && TOKEN.test(params.content_name)) out.content_name = params.content_name;
  if (Number.isInteger(params.num_items) && params.num_items > 0 && params.num_items < 100) out.num_items = params.num_items;
  if (typeof eventId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(eventId)) window.fbq('track', event, out, { eventID: eventId });
  else window.fbq('track', event, out);
}

/**
 * Advanced matching: give the pixel the buyer's email and mobile number for this page's later
 * events (AddPaymentInfo, Purchase). The pixel hashes them (SHA-256) before anything is sent.
 * Meta keeps the browser copy of an event that both the browser and the server send within a few
 * minutes, so the browser copy needs them too. The base code's init had no user data, so this
 * second init applies them; once per page.
 */
let metaUserSet = false;
export function setMetaUser(contact) {
  if (!PIXEL_ID || metaUserSet || typeof window.fbq !== 'function' || !contact) return;
  const ud = {};
  const email = typeof contact.email === 'string' ? contact.email.trim().toLowerCase() : '';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) ud.em = email;
  const phone = typeof contact.phone === 'string' ? contact.phone.replace(/\D/g, '') : '';
  if (/^[6-9]\d{9}$/.test(phone)) ud.ph = `91${phone}`;
  if (!ud.em && !ud.ph) return;
  metaUserSet = true;
  window.fbq('init', PIXEL_ID, ud);
}

/** trackMeta at most once per key in this browser tab (e.g. once per draft, or per order). */
export function trackMetaOnce(event, key, params, eventId) {
  if (!PIXEL_ID) return;
  const k = `bd.evt.meta.${event}.${key}`;
  try {
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch { /* storage blocked: may send twice (Meta still drops repeats that carry an event id) */ }
  trackMeta(event, params, eventId);
}

/** Sent with POST /api/gifts so the server can attribute the verified purchase (no personal data). */
export function attributionForServer() {
  let landing = null;
  try { landing = JSON.parse(sessionStorage.getItem(ATTR_KEY) || 'null'); } catch { landing = null; }
  const { cid, sid } = GA_ID ? gaCookieIds() : { cid: '', sid: '' };
  const out = {};
  if (cid) out.cid = cid;
  if (sid) out.sid = sid;
  if (landing) {
    if (landing.landing) out.landing = landing.landing;
    if (landing.type) out.type = landing.type;
    if (landing.ref) out.ref = landing.ref;
    for (const k of ['source', 'medium', 'campaign']) if (landing[k]) out[k] = landing[k];
  }
  return out;
}

/** Fire `name` at most once per key in this browser tab (e.g. once per draft). */
export function trackOnce(name, key, params) {
  const k = `bd.evt.${name}.${key}`;
  try {
    if (sessionStorage.getItem(k)) return;
    sessionStorage.setItem(k, '1');
  } catch { /* storage blocked: may send twice */ }
  track(name, params);
}
