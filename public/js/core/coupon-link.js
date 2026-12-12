/**
 * Coupon codes in links: /birthday?coupon=WISH20 (or any public page) saves the code for this
 * browser, and the pay sheet tries it the next time it opens (store.js takeCouponLink).
 *
 * No imports on purpose: the marketing pages (site.js) run this too, and the builder modules
 * (store.js, i18n.js) change the page's language and read the draft as soon as they load.
 */
export const COUPON_LINK_KEY = 'bd.couponLink.v1';
/** A code from a link waits this long for the buyer to reach the pay sheet. */
export const COUPON_LINK_TTL_MS = 7 * 24 * 3600 * 1000;

/** Same rule as the server (server/coupons.js normalizeCode): codes are case-insensitive. */
export function normalizeCouponCode(raw) {
  return String(raw ?? '').trim().toUpperCase().replace(/[\s-]+/g, '');
}

export function isCouponCode(code) {
  return typeof code === 'string' && /^[A-Z0-9]{3,20}$/.test(code);
}

/** The name of one `key=value` part of a query string ('' when it can't be decoded). */
function paramName(part) {
  try { return decodeURIComponent(part.split('=')[0].replace(/\+/g, ' ')); } catch { return ''; }
}

/**
 * Save ?coupon=CODE (well-formed codes only) and take it out of the address bar, so it isn't
 * shared or bookmarked with the page. Every other parameter and the #hash stay exactly as they were.
 */
export function captureCouponParam() {
  let raw;
  try { raw = new URLSearchParams(location.search).get('coupon'); } catch { return; }
  if (raw === null) return;
  const code = normalizeCouponCode(raw);
  if (isCouponCode(code)) {
    try { localStorage.setItem(COUPON_LINK_KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* storage blocked: the buyer can still type it */ }
  }
  const kept = location.search.slice(1).split('&').filter((part) => part && paramName(part) !== 'coupon');
  try {
    history.replaceState(history.state, '', `${location.pathname}${kept.length ? `?${kept.join('&')}` : ''}${location.hash}`);
  } catch { /* history unavailable (sandboxed frame): the code stays in the address bar */ }
}
