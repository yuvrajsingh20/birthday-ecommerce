/**
 * Analytics for every page (marketing pages, builder, gift, demo). See docs/seo/ORGANIC_ANALYTICS_SPEC.md.
 *
 *   initAnalytics({ pageType, title })   once per page; loads GA4 if <meta name="ga4-id"> exists,
 *                                        and Meta Pixel if <meta name="meta-pixel-id"> exists
 *   track(name, params)                  send an event (dropped silently when GA4 is off)
 *   attributionForServer()               first-touch info sent with a new gift, for the server-side purchase
 *
 * Privacy rules enforced here, whatever the caller passes:
 *  - event parameters are allow-listed, and values must be numbers, booleans or short tokens
 *    (no spaces), so names, letters, captions, PINs, phones or emails can't be sent;
 *  - gift links (/g/<id>) are reported as /g/[gift]; query strings keep only utm_* and lang;
 *  - page titles on the builder and gift pages are replaced by fixed labels (their tab titles
 *    contain the recipient's name);
 *  - Google signals and ad personalisation are turned off.
 */

const META = typeof document !== 'undefined' ? document.querySelector('meta[name="ga4-id"]') : null;
const GA_ID = META && /^G-[A-Z0-9]{4,20}$/.test(META.content) ? META.content : '';
const PIXEL_META = typeof document !== 'undefined' ? document.querySelector('meta[name="meta-pixel-id"]') : null;
const PIXEL_ID = PIXEL_META && /^\d{10,20}$/.test(PIXEL_META.content) ? PIXEL_META.content : '';
const ATTR_KEY = 'bd.attr.v1';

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
function gaCookieIds() {
  const jar = Object.fromEntries(document.cookie.split(/;\s*/).filter(Boolean).map((c) => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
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

/** Meta Pixel base code (same as Events Manager), loaded only when META_PIXEL_ID is configured. */
function loadMetaPixel() {
  if (!PIXEL_ID || pixelReady) return;
  pixelReady = true;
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
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');
}

/**
 * pageType: home | landing | article | blog | builder | gift | demo | other.
 * title: a fixed label for pages whose document.title can hold personal data.
 */
export function initAnalytics({ pageType = 'other', title = '' } = {}) {
  pageTypeLabel = pageType;
  const { landing, isLanding } = rememberLanding();
  loadMetaPixel();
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
 * Meta Pixel standard event (e.g. Purchase on /thank-you). Amount and currency only — never
 * names, PINs, phones, emails or gift links. No-op when the pixel is off.
 */
export function trackMeta(event, params = {}) {
  if (!PIXEL_ID || typeof window.fbq !== 'function' || !/^[A-Za-z][A-Za-z0-9_]{2,40}$/.test(event)) return;
  const out = {};
  if (typeof params.value === 'number' && Number.isFinite(params.value)) out.value = params.value;
  if (typeof params.currency === 'string' && /^[A-Z]{3}$/.test(params.currency)) out.currency = params.currency;
  if (typeof params.content_name === 'string' && TOKEN.test(params.content_name)) out.content_name = params.content_name;
  window.fbq('track', event, out);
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
