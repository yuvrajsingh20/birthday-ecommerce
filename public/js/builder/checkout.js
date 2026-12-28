/**
 * Checkout: the paywall card, Razorpay (or demo) payment, the coupon box and the one-time exit nudge.
 *
 * openCheckout({ draft, photos, config }) -> Promise<{ status: 'paid', order } | { status: 'closed' }>
 * On success the order ({ giftId, ownerKey, url, pin, invoiceNo, payment, ... }) is saved with setOrder().
 * A free coupon makes a ₹0 order: no Razorpay, order.payment.provider === 'free'.
 *
 * Prices: core/pricing.js priceFor (the same rule as the server) picks the comeback offer or the
 * coupon, whichever is better. Only the coupon's code is sent; the server works out what to charge.
 *
 * The caller's config can be a fallback (its /api/config request failed), so the live config is
 * fetched again before the sheet opens: demo-vs-real always comes from the server.
 *
 * Also exports the small helpers the share sheet and the shell reuse for policy and support links.
 */
import { h, fromHTML, vibrate, toAsciiDigits, prefersReducedMotion, easeOutCubic } from '../core/dom.js';
import { firstName } from './steps.js';
import { t } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { getConfig, createGift, confirmPayment, ownerStatus, checkCoupon, ApiError } from '../core/api.js';
import { LINK_DAYS } from '../core/limits.js';
import { getOrder, setOrder, hasExitOffer, getExitOfferContact, unlockExitOffer, clearExitOffer, getCoupon, setCoupon, clearCoupon, takeCouponLink } from '../core/store.js';
import { priceFor } from '../core/pricing.js';
import { normalizeCouponCode, isCouponCode } from '../core/coupon-link.js';
import { staleOrderAction } from '../core/pending-order.js';
import { trackMeta, setMetaUser } from '../core/analytics.js';
import { getOccasion, isCard, isChristmas, isMixtape, isRecap } from '../core/occasion.js';
import { CARDS } from '../core/cards.js';
import { cakeThumb } from '../art/cakes.js';
import { treeThumb } from '../art/trees.js';
import { cardThumb } from '../art/card-thumbs.js';

/** The gift's picture and its name in the bill and the exit nudge: the chosen cake, the tree, a recap's record or tape, or the card. */
const recapThumb = () => '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28" fill="#1a1420"/><circle cx="32" cy="32" r="18" fill="none" stroke="#3a3144" stroke-width="1.2"/><circle cx="32" cy="32" r="10" fill="#c9a15b"/><circle cx="32" cy="32" r="2.4" fill="#1a1420"/></svg>';
const tapeThumb = () => '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="4" y="12" width="56" height="40" rx="6" fill="#b0217a"/><rect x="9" y="17" width="46" height="23" rx="3" fill="#fff4e6"/><path d="M14 21.5h22" fill="none" stroke="#e08ab8" stroke-width="1.8" stroke-linecap="round"/><rect x="15" y="25.5" width="34" height="11" rx="5.5" fill="#45102f"/><circle cx="22" cy="31" r="3.4" fill="#fff4e6"/><circle cx="42" cy="31" r="3.4" fill="#fff4e6"/><circle cx="22" cy="31" r="1.3" fill="#45102f"/><circle cx="42" cy="31" r="1.3" fill="#45102f"/><path d="M18 52l2.6-7.5h22.8L46 52z" fill="#831659"/></svg>';
const giftThumb = (draft) => (isCard() ? cardThumb(getOccasion()) : isMixtape() ? tapeThumb() : isRecap() ? recapThumb() : isChristmas() ? treeThumb(draft.tree) : cakeThumb(draft.cake));
const giftPick = (draft) => (isCard() ? t('pay.card') : isRecap() ? (draft.songTitle || t('pay.recap')) : isChristmas() ? t(`tree.${draft.tree || 'classic'}`) : t(`cake.${draft.cake}`));

/**
 * A recap or a card: its PIN (an invitation's link) is made here and kept only in its order, so an order that
 * may be paid for is never replaced by a new one.
 */
const keepsOrder = () => isRecap() || isCard();

/** Customer DM screenshots shown in the checkout trust carousel (birthday gifts only: they are about those). */
const TRUST_SHOTS = Object.freeze([
  '/img/trust/t1.png',
  '/img/trust/t2.png',
  '/img/trust/t3.png',
  '/img/trust/t4.jpg',
  '/img/trust/t5.jpg',
  '/img/trust/t6.jpg',
  '/img/trust/t7.jpg',
  '/img/trust/t8.jpg',
]);

/* ------------------------------------------------------------------ policy + support links */
/** The public business and policy pages (server/business.js POLICY_PATHS; they are stable). */
export const POLICY_PATHS = Object.freeze({
  about: '/about',
  contact: '/contact',
  pricing: '/pricing',
  terms: '/terms-and-conditions',
  privacy: '/privacy-policy',
  delivery: '/shipping-and-delivery-policy',
});

export function policyPath(business, key) {
  const p = business && business.policies && business.policies[key];
  return typeof p === 'string' && /^\/[a-z0-9\-/]*$/.test(p) ? p : POLICY_PATHS[key];
}

/** A link to one of our pages, in a new tab so the open sheet (and the draft) stay where they are. */
export function pageLink(href, text, className) {
  return h('a', { class: className, text, attrs: { href, target: '_blank', rel: 'noopener' } });
}

/**
 * A translated sentence with nodes in it, without innerHTML: the string is split on its
 * {placeholders} and each one is replaced by parts[name] (a string, a node or an array of them).
 */
export function richText(key, parts = {}) {
  const s = t(key);
  const out = [];
  const re = /\{(\w+)\}/g;
  let last = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const v = parts[m[1]];
    if (Array.isArray(v)) out.push(...v);
    else out.push(v == null ? m[0] : v);
    last = re.lastIndex;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

/** a · b · c */
export const joinDots = (items) => items.flatMap((x, i) => (i ? [' · ', x] : [x]));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** SUPPORT_WHATSAPP as international digits (as server/site/seo.js does), or ''. */
function waDigits(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : '';
}

/** The support email and WhatsApp the business set (an empty list when neither is set). */
export function contactLinks(business) {
  const out = [];
  const email = business && business.email;
  if (email) out.push(EMAIL_RE.test(email) ? h('a', { text: email, attrs: { href: `mailto:${email}` } }) : email);
  const wa = business && business.whatsapp;
  if (wa) {
    const d = waDigits(wa);
    const shown = d.length === 12 && d.startsWith('91') ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : String(wa);
    const label = t('pay.whatsapp', { n: shown });
    out.push(d ? h('a', { text: label, attrs: { href: `https://wa.me/${d}`, target: '_blank', rel: 'noopener' } }) : label);
  }
  return out;
}

/* ------------------------------------------------------------------ helpers */
// The exit nudge shows once per browser tab session, and never after a Razorpay attempt the
// shopper closed or that failed (they know where the button is).
const NUDGE_KEY = 'bd.nudge.v1';
let nudgeShown = false;
function nudgeSeen() {
  if (nudgeShown) return true;
  try { return sessionStorage.getItem(NUDGE_KEY) === '1'; } catch { return false; }
}
function markNudge() {
  nudgeShown = true;
  try { sessionStorage.setItem(NUDGE_KEY, '1'); } catch { /* storage blocked: this page load only */ }
}

// Razorpay's own answer that this payment did not go through (or isn't for this gift): there is
// nothing to confirm later, so the proof of payment is not kept.
const NOT_PAID = new Set(['payment_not_captured', 'payment_mismatch', 'payment_not_found']);
// The server's answer when there is nothing left to confirm: the gift was refunded or deleted, or the
// server dropped the order because Razorpay had no payment for it (see core/pending-order.js).
const GONE = new Set(['removed', 'not_found']);

/**
 * A fingerprint of the order: this gift at this price (the contact details don't count).
 * core: the gift alone, without the comeback offer or the coupon (see the paid-unconfirmed check).
 */
function snapshot(payload, { core = false } = {}) {
  const { contact, offer, coupon, ...rest } = payload;
  void contact;
  // Photos may carry optional `ext` (a Pay speed hint). Fingerprint without it so pending orders
  // from before that field still match the same gift.
  const photos = Array.isArray(rest.photos)
    ? rest.photos.map(({ uploadId, caption, w, h, slot }) => ({ uploadId, caption, w, h, ...(slot ? { slot } : {}) }))
    : rest.photos;
  const body = { ...rest, photos };
  // Same keys in the same order as before coupons existed, so orders saved then still match.
  const s = JSON.stringify(core ? body : { ...body, offer, coupon });
  let hsh = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    hsh ^= s.charCodeAt(i);
    hsh = Math.imul(hsh, 0x01000193) >>> 0;
  }
  return hsh.toString(16);
}

/** File extension from an upload URL (`/u/<id>.webp`), for a single Storage lookup on Pay. */
function photoExt(url) {
  const m = typeof url === 'string' && /\.(webp|jpe?g|png)(?:\?|#|$)/i.exec(url);
  if (!m) return undefined;
  const e = m[1].toLowerCase();
  return e === 'jpeg' ? 'jpg' : e;
}

export function buildPayload(draft, photos) {
  return {
    recipient: draft.recipient.trim(),
    sender: draft.sender.trim(),
    age: draft.age ? Number(draft.age) : '',
    cake: draft.cake,
    reasons: draft.reasons.map((r) => r.trim()).filter(Boolean),
    photos: photos.map((p) => {
      const ext = photoExt(p.url);
      return { uploadId: p.id, caption: p.caption || '', w: p.w || 0, h: p.h || 0, ...(ext ? { ext } : {}), ...(p.slot ? { slot: p.slot } : {}) };
    }),
    letter: draft.letter.trim(),
    pinLength: draft.pinLength,
    pin: draft.pin,
    hint: draft.hint.trim(),
    lang: draft.lang,
    clientRef: draft.id,
    // Only on a Christmas gift: a birthday order's fingerprint (snapshot) must stay what it was, so
    // a payment waiting to be confirmed still matches.
    ...(draft.occasion === 'christmas' ? { occasion: 'christmas', tree: draft.tree } : {}),
    ...(draft.occasion === 'recap' ? {
      occasion: 'recap',
      moments: (draft.moments || []).map((m) => String(m || '').trim()),
      wishes: (draft.wishes || []).map((w) => String(w || '').trim()),
      songTitle: String(draft.songTitle || '').trim(),
      songArtist: String(draft.songArtist || '').trim(),
      songUrl: String(draft.songUrl || '').trim(),
    } : {}),
    ...(draft.occasion === 'mixtape' ? {
      occasion: 'mixtape',
      group: draft.group || 'partner',
      moments: (draft.moments || []).map((m) => String(m || '').trim()),
      wishes: (draft.wishes || []).map((w) => String(w || '').trim()),
    } : {}),
    // A card: its maker hands over a draft whose `card` is ready to be sent (js/cards/kit/flow.js).
    ...(draft.card && CARDS[draft.occasion] ? { occasion: draft.occasion, card: draft.card } : {}),
  };
}

/** Indian mobile validation. Returns { value, error } where error is an i18n key or ''. */
function checkPhone(raw) {
  let d = toAsciiDigits(raw).replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (!d) return { value: '', error: '' };
  if (d.length < 10) return { value: d, error: 'pay.errPhoneShort' };
  if (d.length > 10) return { value: d, error: 'pay.errPhoneLong' };
  if (!/^[6-9]/.test(d)) return { value: d, error: 'pay.errPhoneSeries' };
  if (/^(\d)\1{9}$/.test(d)) return { value: d, error: 'pay.errPhoneSame' };
  return { value: d, error: '' };
}

function checkEmail(raw) {
  const v = String(raw || '').trim();
  if (!v) return { value: '', error: '' };
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120 ? { value: v, error: '' } : { value: v, error: 'pay.errEmail' };
}

const isInAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|Twitter|; wv\)|WhatsApp|LinkedInApp|Pinterest/i.test(navigator.userAgent);

let razorpayLoading = null;
function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  if (!razorpayLoading) {
    razorpayLoading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve(!!window.Razorpay);
      s.onerror = () => { razorpayLoading = null; resolve(false); };
      document.head.appendChild(s);
    });
  }
  return razorpayLoading;
}

let logoCheck = null;
/** Our logo for the Razorpay modal, only if the file is really there (checked once). */
function logoUrl() {
  if (!logoCheck) {
    const url = `${location.origin}/img/site/logo-512.png`;
    // Allow the browser cache: this only checks that the logo file exists for the Razorpay modal.
    logoCheck = fetch(url, { method: 'HEAD', cache: 'force-cache' }).then((r) => (r.ok ? url : null), () => null);
  }
  return logoCheck;
}

/* ------------------------------------------------------------------ coupon box */
// What the server may answer about a code that can't be used (POST /api/coupons/check, POST /api/gifts).
const COUPON_REASONS = new Set(['not_found', 'expired', 'used_up']);
const couponReason = (err) => (err && COUPON_REASONS.has(err.reason) ? err.reason : 'not_found');

/**
 * The coupon box under the bill: a "Have a coupon code?" link that opens a code field with Apply.
 * It only draws; the pay sheet owns the coupon, the bill and the price.
 *   onApply(rawCode)  Apply pressed (or Enter / the keyboard's Done)
 */
function couponBox({ onApply }) {
  const uid = `cpn${Math.random().toString(36).slice(2, 8)}`;
  const link = h('button', { class: 'pay-coupon-link', type: 'button', text: t('pay.couponLink') });
  const err = h('p', { class: 'pay-coupon-err', attrs: { role: 'alert', id: `${uid}-err` } });
  const input = h('input', {
    type: 'text',
    attrs: {
      id: `${uid}-code`,
      placeholder: t('pay.couponPh'),
      autocapitalize: 'characters',
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
      maxlength: '20',
      enterkeyhint: 'done',
      'aria-describedby': err.id,
      'aria-invalid': 'false',
    },
  });
  const field = h('div', { class: 'pay-input pay-coupon-input' }, input);
  const apply = h('button', { class: 'btn btn-secondary pay-coupon-apply', type: 'submit', text: t('pay.couponApply') });
  // A form, so Enter and the phone keyboard's Done key both apply the code.
  const form = h('form', { class: 'pay-coupon-form', attrs: { novalidate: true } },
    h('label', { class: 'sr-only', text: t('pay.couponLabel'), attrs: { for: input.id } }),
    field,
    apply);
  form.hidden = true;
  // Polite, and never hidden, so screen readers announce "WISH20 applied" when it is filled in.
  const note = h('p', { class: 'pay-coupon-note', attrs: { 'aria-live': 'polite' } });
  const el = h('div', { class: 'pay-coupon' }, link, form, err, note);

  const box = {
    el,
    link,
    input,
    /** The link only (no code applied, or it was just removed). */
    collapse() {
      link.hidden = false;
      form.hidden = true;
    },
    /** The code field, with a code in it when one is given. */
    open(code) {
      link.hidden = true;
      form.hidden = false;
      if (code != null) input.value = code;
    },
    /** A code is applied: the bill shows it (with its remove button), so neither the link nor the field. */
    applied() {
      link.hidden = true;
      form.hidden = true;
      box.error('');
    },
    busy(on) {
      setBusy(apply, on);
      input.readOnly = !!on;
    },
    error(text) {
      err.textContent = text || '';
      field.classList.toggle('is-bad', !!text);
      input.setAttribute('aria-invalid', text ? 'true' : 'false');
    },
    note(text, ok = false) {
      note.textContent = text || '';
      note.classList.toggle('is-ok', !!(text && ok));
    },
  };
  link.addEventListener('click', () => {
    box.open();
    box.error('');
    box.note('');
    input.focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    onApply(input.value);
  });
  input.addEventListener('input', () => box.error(''));
  return box;
}

export function openCheckout({ draft, photos, config }) {
  // getConfig() asks the server again if its last try failed; without the real settings we can't
  // know whether a press would charge money, so the sheet doesn't open.
  return getConfig().then(
    (live) => paywall({ draft, photos, config: { ...config, ...live } }),
    () => {
      toast(t('pay.errLoad'));
      return { status: 'closed' };
    },
  );
}

function paywall({ draft, photos, config }) {
  return new Promise((resolve) => {
    const name = firstName(draft.recipient);
    const words = (draft.words || draft.letter).trim(); // words: what a card without a letter says about itself
    const fullPrice = config.price.amount;
    const mrp = config.price.mrp;
    const exitOff = Number(config.price && config.price.exitDiscount) || 0;
    const days = config.linkExpiryDays || LINK_DAYS;
    const provider = config.payments && config.payments.provider;
    const demo = provider === 'demo';
    const paused = provider === 'none'; // no payment keys on the server
    const business = config.business || {};
    const tax = business.tax || null;
    let offerActive = !paused && exitOff > 0 && exitOff < fullPrice && hasExitOffer();
    // The applied coupon (saved, so it survives the nudge and a reload). None while payments are paused.
    let coupon = paused ? null : getCoupon();
    /** Today's price for this buyer, by the server's rule: the comeback offer or the coupon, whichever is lower. */
    const quote = (c = coupon) => priceFor({
      priceInr: fullPrice,
      exitOffInr: exitOff,
      exit: offerActive,
      coupon: c ? { code: c.code, kind: c.kind, amountInr: c.offInr } : null,
    });
    // The comeback offer was unlocked after the coupon was applied (another tab, an older sheet) and is lower.
    const keptExit = Boolean(coupon && quote().applied !== 'coupon');
    if (keptExit) {
      coupon = null;
      clearCoupon();
    }
    const priceNow = () => quote().amountInr;
    const ctaText = () => {
      const price = priceNow();
      if (price === 0) return t('pay.ctaFree');
      if (demo) return t('pay.ctaDemo');
      return t('pay.cta', { price });
    };
    const link = (key, text) => pageLink(policyPath(business, key), text);

    // Warm Razorpay + logo while the shopper fills contact — don't start that on Pay press.
    if (!demo && !paused && provider === 'razorpay') {
      loadRazorpay();
      logoUrl();
    }

    /* ---------- left column: what you get */
    const feats = [
      name ? t('pay.f1', { name }) : t('pay.f1Anon'),
      t('pay.f2'),
      t('pay.f3'),
      t('pay.f4', { days }),
      t('pay.f5'),
    ].map((text) => h('li', {}, icon('check'), h('span', { text })));
    // Focus lands here when the sheet opens (not on the optional phone field, which would pop the
    // keyboard over the price on phones).
    const heading = h('h2', { class: 'pay-heading', text: name ? t('pay.heading', { name }) : t('pay.headingAnon'), attrs: { tabindex: '-1', autofocus: true } });
    const left = h('div', { class: 'pay-left' },
      h('div', { class: 'pay-head' },
        h('span', { class: 'pay-icon' }, icon(isChristmas() || isRecap() || isCard() ? 'gift' : 'cake')),
        h('div', {}, h('p', { class: 'pay-eyebrow', text: t('pay.eyebrow') }), heading)),
      h('ul', { class: 'pay-feats' }, feats),
      h('div', { class: 'pay-preview' },
        h('span', { class: 'cake-thumb' }, fromHTML(giftThumb(draft))),
        h('p', {}, h('strong', { text: giftPick(draft) }), h('span', { text: [words.slice(0, 70), words.length > 70 ? '…' : ''].join('') }))));

    /* ---------- right column: bill + coupon + contact + pay */
    const billWas = h('div', { class: 'pay-bill-row pay-bill-was' });
    // With a coupon: "Price ₹99" and "Coupon WISH20 ✕ −₹20" above "To pay ₹79".
    const billPrice = h('div', { class: 'pay-bill-row' });
    const billCoupon = h('div', { class: 'pay-bill-row pay-bill-coupon' });
    const couponX = h('button', { class: 'pay-coupon-x', type: 'button' }, icon('close'));
    const total = h('span', { class: 'pay-total' });
    const billTotal = h('div', { class: 'pay-bill-row' },
      h('span', { class: 'pay-total-label', text: t('pay.total') }),
      total);
    const taxLine = tax ? h('p', { class: 'pay-tax', text: tax.gstRegistered ? t('pay.taxIncl', { rate: tax.ratePercent }) : t('pay.taxNone') }) : null;
    const bill = h('div', { class: 'pay-bill' }, billWas, billPrice, billCoupon, billTotal, taxLine);

    // "To pay" counts to a new price (about 400 ms) so the change is easy to see; the Pay button
    // shows the new price at once. With reduced motion it just changes.
    let shownTotal = null;
    let countFrame = 0;
    const totalText = (n) => (n === 0 ? t('pay.free') : `₹${n}`);
    function showTotal(amount, animate) {
      cancelAnimationFrame(countFrame);
      const from = shownTotal;
      shownTotal = amount;
      if (!animate || from === null || from === amount || prefersReducedMotion()) {
        total.classList.remove('is-counting');
        total.textContent = totalText(amount);
        return;
      }
      total.classList.add('is-counting');
      const start = performance.now();
      const step = (now) => {
        const k = Math.min(1, Math.max(0, (now - start) / 400));
        if (k < 1) {
          total.textContent = `₹${Math.round(from + (amount - from) * easeOutCubic(k))}`;
          countFrame = requestAnimationFrame(step);
          return;
        }
        total.textContent = totalText(amount);
        total.classList.remove('is-counting');
      };
      countFrame = requestAnimationFrame(step);
    }

    const codeBox = couponBox({
      onApply: (raw) => {
        if (paying || checking) return;
        audio.sfx('tap');
        checkCode(raw);
      },
    });
    codeBox.el.hidden = paused;
    if (keptExit) codeBox.note(t('pay.couponExitBetter'));
    if (coupon) codeBox.applied();
    else codeBox.collapse();

    const uid = `pay${Math.random().toString(36).slice(2, 8)}`;
    const phoneErr = h('p', { class: 'pay-err', attrs: { role: 'alert', id: `${uid}-phone-err` } });
    const phone = h('input', { type: 'tel', attrs: { id: `${uid}-phone`, inputmode: 'numeric', autocomplete: 'tel-national', placeholder: t('pay.phonePh'), maxlength: '16', 'aria-describedby': phoneErr.id, 'aria-invalid': 'false' } });
    const phoneOk = h('span', { class: 'pay-ok', attrs: { 'aria-hidden': 'true' } }, icon('check'));
    phoneOk.hidden = true;
    const phoneBox = h('div', { class: 'pay-input' }, h('span', { class: 'pay-prefix', text: '+91' }), phone, phoneOk);
    const emailErr = h('p', { class: 'pay-err', attrs: { role: 'alert', id: `${uid}-email-err` } });
    const email = h('input', { type: 'email', attrs: { id: `${uid}-email`, autocomplete: 'email', placeholder: t('pay.emailPh'), maxlength: '120', 'aria-describedby': emailErr.id, 'aria-invalid': 'false' } });
    const emailBox = h('div', { class: 'pay-input' }, icon('mail'), email);
    phoneErr.hidden = true;
    emailErr.hidden = true;

    const phoneOptional = h('small', { text: t('pay.phoneOptional') });

    // Auto-drifting marquee: the shots are rendered twice in one rail and the rail slides by
    // exactly half its width, so the loop is seamless. The second copy is hidden from assistive
    // tech. Hover, keyboard focus or press-and-hold pauses it; reduced motion gets a swipe row.
    const trustShot = (src, i, clone) => h('figure', {
      class: clone ? 'pay-trust-shot is-clone' : 'pay-trust-shot',
      attrs: clone ? { 'aria-hidden': 'true' } : { role: 'listitem' },
    }, h('img', {
      attrs: {
        src,
        alt: '',
        // Eager: lazy images inside a clipped, transformed rail can stay blank as they slide in.
        loading: 'eager',
        fetchpriority: i < 3 && !clone ? null : 'low',
        decoding: 'async',
        draggable: 'false',
      },
    }));
    const trustRail = h('div', {
      class: 'pay-trust-rail',
      attrs: { role: 'list', 'aria-label': t('pay.customers'), style: `--trust-count:${TRUST_SHOTS.length}` },
    }, ...TRUST_SHOTS.map((src, i) => trustShot(src, i, false)),
      ...TRUST_SHOTS.map((src, i) => trustShot(src, i, true)));
    const holdOn = () => trustRail.classList.add('is-held');
    const holdOff = () => trustRail.classList.remove('is-held');
    const trustTrack = h('div', {
      class: 'pay-trust-track',
      attrs: { tabindex: '0' },
      on: {
        pointerdown: holdOn,
        pointerup: holdOff,
        pointercancel: holdOff,
        pointerleave: holdOff,
      },
    }, trustRail);
    const customers = isChristmas() || isRecap() || isCard() ? null : h('section', { class: 'pay-customers' },
      h('h4', { class: 'pay-customers-title' }, icon('chat'), h('span', { text: t('pay.customers') })),
      trustTrack);

    const order = getOrder();
    const savedContact = (order && order.contact) || getExitOfferContact();
    if (savedContact) {
      phone.value = savedContact.phone || '';
      email.value = savedContact.email || '';
      const restored = checkPhone(phone.value);
      if (!restored.error && restored.value.length === 10) {
        phoneBox.classList.add('is-ok');
        phoneOk.hidden = false;
      }
    }

    const payBtn = h('button', { class: 'btn btn-primary pay-btn', type: 'button', text: paused ? t('pay.pausedCta') : ctaText() });
    if (paused) payBtn.disabled = true;
    const hours = Number(business.cancellationWindowHours) || 0;
    const seller = business.legalName || business.brandName || config.brand || '';
    const termsLink = link('terms', t('pay.termsLink'));
    const privacyLink = link('privacy', t('pay.privacyLink'));
    const legalLine = h('p'); // "By paying…", or "By continuing…" for a free order (see paint)
    const refundLine = hours > 0 ? h('p', {}, richText('pay.refundLine', { hours })) : null;
    const legal = h('div', { class: 'pay-legal' },
      legalLine,
      refundLine,
      h('p', {}, richText('pay.help', { contact: link('contact', t('pay.contactUs')) }), contactLinks(business).flatMap((x) => [' · ', x])));
    const rzpLine = provider === 'razorpay' ? h('p', { class: 'pay-info' }, icon('lock'), h('span', { text: t('pay.rzp') })) : null;
    const iabLine = !demo && !paused && isInAppBrowser() ? h('p', { class: 'pay-iab', text: t('pay.iab') }) : null;
    const right = h('div', { class: 'pay-right' },
      h('h3', { class: 'pay-title', text: t('pay.title') }),
      bill,
      codeBox.el,
      h('div', { class: 'pay-fields' },
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: phone.id } }, t('pay.phone'), ' ', phoneOptional), phoneBox, phoneErr),
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: email.id } }, t('pay.email'), ' ', h('small', { text: t('pay.emailOptional') })), emailBox, emailErr)),
      customers,
      rzpLine,
      iabLine,
      h('div', { class: 'pay-foot' },
        demo ? h('p', { class: 'pay-demo', text: t('pay.demo') }) : null,
        paused ? h('p', { class: 'pay-demo' }, richText('pay.pausedNote', { contact: link('contact', t('pay.contactUsInline')) })) : null,
        payBtn,
        legal,
        h('div', { class: 'pay-trust' },
          h('span', {}, icon('lock'), t('pay.trust1')),
          h('span', {}, icon('bolt'), t('pay.trust2')),
          h('span', {}, icon('calendar'), t('pay.trust3', { days })))));

    /**
     * The bill, and every line that depends on the price. A free order mentions no payment: no
     * Razorpay, refund, tax or in-app-browser lines, and "By continuing" instead of "By paying".
     */
    function paint({ animate = false } = {}) {
      const q = quote();
      const free = q.amountInr === 0;
      billWas.replaceChildren();
      if (q.applied === 'exit') {
        billWas.append(
          h('span', { class: 'pay-regular', text: t('pay.offer') }),
          h('span', { class: 'pay-mrp' }, h('s', { text: `₹${fullPrice}` }), ` −₹${exitOff}`),
        );
      } else if (mrp && !q.applied) {
        // A struck-through regular price only when the owner configured a real one (MRP_INR).
        billWas.append(
          h('span', { class: 'pay-regular', text: t('pay.regular') }),
          h('span', { class: 'pay-mrp', text: `₹${mrp}` }),
        );
      }
      billWas.hidden = !billWas.childNodes.length;
      const withCoupon = q.applied === 'coupon';
      billPrice.hidden = !withCoupon;
      billCoupon.hidden = !withCoupon;
      if (withCoupon) {
        billPrice.replaceChildren(
          h('span', { class: 'pay-regular', text: t('pay.price') }),
          h('span', { class: 'pay-regular', text: `₹${fullPrice}` }),
        );
        couponX.setAttribute('aria-label', t('pay.couponRemove', { code: q.coupon.code }));
        billCoupon.replaceChildren(
          h('span', { class: 'pay-coupon-name' }, h('span', { text: t('pay.couponRow') }), h('strong', { class: 'pay-coupon-code', text: q.coupon.code }), couponX),
          h('span', { class: 'pay-coupon-off', text: `−₹${q.offInr}` }),
        );
      }
      showTotal(q.amountInr, animate);
      for (const line of [taxLine, rzpLine, iabLine, refundLine]) if (line) line.hidden = free;
      legalLine.replaceChildren(...richText(free ? 'pay.legalFree' : 'pay.legal', { seller, terms: termsLink, privacy: privacyLink }));
    }
    paint();

    const content = h('div', { class: 'pay-grid' }, left, right);
    content.style.display = 'contents';
    let paying = false;
    let done = false;
    let closedWhilePaying = false;
    let checking = null; // the coupon check in flight: Pay waits for its answer
    // A payment attempt ended without success: give the button back, or settle if the sheet is gone.
    const stopPaying = () => {
      paying = false;
      if (closedWhilePaying && !done) resolve({ status: 'closed' });
    };
    const resetButton = () => {
      setBusy(payBtn, false);
      payBtn.disabled = false;
      payBtn.textContent = ctaText();
    };

    /* ---------- coupon */
    /**
     * Ask the server about a code, and apply it when it can be used and is better than the comeback
     * offer. auto: a code from a ?coupon= link, tried as the sheet opens (focus stays put).
     */
    function checkCode(raw, { auto = false } = {}) {
      const code = normalizeCouponCode(raw);
      if (!isCouponCode(code)) {
        // The server would only say "not found", without this costing one of the buyer's tries.
        codeBox.error(code ? t('pay.couponErr.not_found') : '');
        codeBox.input.focus();
        return;
      }
      codeBox.open(code);
      codeBox.error('');
      codeBox.note('');
      codeBox.busy(true);
      const run = checkCoupon(code).then((res) => {
        const c = res && res.coupon;
        if (!c || !isCouponCode(c.code) || (c.kind !== 'flat' && c.kind !== 'free')) throw new ApiError(500, 'error');
        codeBox.busy(false);
        const next = {
          code: c.code,
          kind: c.kind,
          offInr: Math.max(0, Math.round(Number(c.offInr) || 0)),
          finalInr: Math.max(0, Math.round(Number(c.finalInr) || 0)),
          source: auto ? 'link' : 'box',
          at: Date.now(),
        };
        if (quote(next).applied !== 'coupon') {
          // The comeback offer is the lower price: the better one wins, never both.
          codeBox.collapse();
          codeBox.note(t('pay.couponExitBetter'));
          if (!auto) codeBox.link.focus({ preventScroll: true });
          return;
        }
        coupon = next;
        setCoupon(next);
        paint({ animate: true });
        if (!paying) payBtn.textContent = ctaText();
        codeBox.applied();
        codeBox.note(next.kind === 'free' ? t('pay.couponAppliedFree', { code: next.code }) : t('pay.couponApplied', { code: next.code, off: quote().offInr }), true);
        if (!auto) couponX.focus({ preventScroll: true });
      }).catch((err) => {
        codeBox.busy(false);
        const invalid = err instanceof ApiError && err.code === 'coupon_invalid';
        if (invalid && auto) {
          codeBox.collapse();
          codeBox.note(t(`pay.couponLinkNote.${couponReason(err)}`, { code }));
          return;
        }
        // Keep the code in the field, so the buyer can fix it or just press Apply again.
        codeBox.open(code);
        const why = invalid ? couponReason(err) : err instanceof ApiError && err.code === 'rate_limited' ? 'rate_limited' : 'other';
        codeBox.error(t(`pay.couponErr.${why}`));
        if (!auto) codeBox.input.focus();
      }).finally(() => {
        if (checking === run) checking = null;
      });
      checking = run;
    }

    couponX.addEventListener('click', () => {
      if (paying) return;
      audio.sfx('tap');
      coupon = null;
      clearCoupon();
      paint({ animate: true });
      payBtn.textContent = ctaText();
      codeBox.collapse();
      codeBox.note('');
      codeBox.link.focus({ preventScroll: true });
    });

    /** The server says the coupon can't be used any more: drop it and show the price without it. */
    function couponGone(reason) {
      coupon = null;
      clearCoupon();
      paint({ animate: true });
      codeBox.collapse();
      codeBox.note('');
      codeBox.error(reason ? t(`pay.couponErr.${reason}`) : '');
      toast(t('pay.couponEnded', { price: priceNow() }), { ms: 6000 });
    }

    /** Soft contact check for the exit offer: at least one valid phone or email. */
    function filledContact() {
      const p = checkPhone(phone.value);
      const e = checkEmail(email.value);
      if (p.error || e.error) return null;
      if (!p.value && !e.value) return null;
      return { phone: p.value, email: e.value };
    }

    /** Unlock ₹off after leaving checkout with details filled; refresh the open bill when possible. */
    function maybeGrantExitOffer({ toastOffer = false } = {}) {
      if (paused || exitOff <= 0 || exitOff >= fullPrice) return false;
      const contact = filledContact();
      if (!contact) return false;
      const before = quote();
      unlockExitOffer(contact);
      offerActive = true;
      if (coupon && quote().applied !== 'coupon') {
        // The comeback offer is now the lower price: the better one wins, never both.
        coupon = null;
        clearCoupon();
        codeBox.collapse();
        codeBox.note(t('pay.couponExitBetter'));
      }
      paint();
      if (!paying) resetButton();
      const now = quote();
      // "₹20 off unlocked" only when the comeback offer is the discount the buyer now gets.
      if (toastOffer && before.applied !== 'exit' && now.applied === 'exit') toast(t('pay.offerToast', { off: exitOff, price: now.amountInr }), { ms: 4500 });
      return true;
    }

    const modal = openModal({
      content,
      label: name ? t('pay.heading', { name }) : t('pay.headingAnon'),
      className: 'pay-modal',
      sheet: true,
      dismissible: true,
      closeLabel: t('pay.close'),
      onClose: () => {
        if (done) return;
        // Closed mid-payment: the attempt in flight settles the promise (paid, or closed on failure).
        if (paying) { closedWhilePaying = true; return; }
        maybeGrantExitOffer();
        if (!paused && !nudgeSeen()) {
          markNudge();
          showNudge();
        } else resolve({ status: 'closed' });
      },
    });

    // A code from a ?coupon= link waits for this moment: try it once (taking it uses it up), unless
    // a coupon is already applied. While payments are paused it keeps waiting.
    const linkCode = paused ? null : takeCouponLink();
    if (linkCode && !coupon) checkCode(linkCode, { auto: true });

    function showNudge() {
      const q = quote();
      const price = q.amountInr;
      const free = price === 0;
      // Struck through: the list price under a discount, else the MRP when the owner set one.
      const struck = q.applied ? fullPrice : mrp;
      const finish = h('button', {
        class: 'btn btn-primary btn-block',
        type: 'button',
        text: free ? t('pay.ctaFree') : q.applied ? t('nudge.finishOffer', { price }) : t('nudge.finish'),
      });
      const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('nudge.later') });
      const content2 = h('div', {},
        h('p', { class: 'nudge-eyebrow', text: t('nudge.eyebrow') }),
        h('h3', { class: 'nudge-title', text: name ? t('nudge.title', { name }) : t('nudge.titleAnon') }),
        h('div', { class: 'nudge-row' },
          h('span', { class: 'cake-thumb' }, fromHTML(giftThumb(draft))),
          h('div', {}, h('strong', { text: name ? t('pay.heading', { name }) : t('pay.headingAnon') }), h('span', { text: giftPick(draft) })),
          h('div', { class: 'nudge-price' },
            struck ? h('s', { text: `₹${struck}` }) : null,
            free ? t('pay.free') : `₹${price}`)),
        h('p', { class: 'nudge-sub', text: q.applied === 'exit' ? t('nudge.subOffer', { off: exitOff, price }) : free ? t('nudge.subFree') : t('nudge.sub') }),
        h('div', { class: 'nudge-actions' }, finish, later));
      const n = openModal({ content: content2, className: 'nudge', sheet: false, label: t('nudge.eyebrow'), closeLabel: t('pay.close'), onClose: (r) => { if (r !== 'finish') resolve({ status: 'closed' }); } });
      finish.addEventListener('click', () => {
        n.close('finish');
        openCheckout({ draft, photos, config }).then(resolve);
      });
      later.addEventListener('click', () => n.close());
    }

    function showFieldError(input, box, errEl, error) {
      errEl.textContent = error ? t(error) : '';
      errEl.hidden = !error;
      box.classList.toggle('is-bad', !!error);
      input.setAttribute('aria-invalid', error ? 'true' : 'false');
    }

    function syncPhoneOk(ok) {
      phoneBox.classList.toggle('is-ok', ok);
      phoneOk.hidden = !ok;
    }

    function validateContact() {
      const p = checkPhone(phone.value);
      const e = checkEmail(email.value);
      showFieldError(phone, phoneBox, phoneErr, p.error);
      syncPhoneOk(!p.error && !!p.value);
      showFieldError(email, emailBox, emailErr, e.error);
      return !p.error && !e.error
        ? { phone: p.value, email: e.value }
        : null;
    }
    phone.addEventListener('blur', () => { if (phone.value) validateContact(); });
    phone.addEventListener('input', () => {
      showFieldError(phone, phoneBox, phoneErr, '');
      const p = checkPhone(phone.value);
      syncPhoneOk(!p.error && p.value.length === 10);
    });
    email.addEventListener('blur', () => { if (email.value) validateContact(); });

    function finishPaid(orderRec) {
      done = true;
      clearExitOffer();
      clearCoupon();
      setOrder(orderRec);
      audio.sfx('success');
      vibrate([12, 40, 12]);
      // Stay on-site after pay: the builder shows the thank-you next (on /thank-you, or right here
      // for a free order). WhatsApp opens only when the buyer taps it there.
      modal.close();
      resolve({ status: 'paid', order: orderRec });
    }

    /** This order, if it is paid for: by what this browser knows, or by what the server says. */
    async function paidOrder(base) {
      if (base.status === 'active' && base.url) return base;
      const st = await ownerStatus(base.giftId, base.ownerKey).catch(() => null);
      return st && st.status === 'active' && st.url
        ? { ...base, status: 'active', url: st.url, expiresAt: st.expiresAt, invoiceNo: st.invoiceNo || null }
        : null;
    }

    async function confirmAndFinish(base, body) {
      const free = base.payment && base.payment.provider === 'free';
      payBtn.textContent = t(free ? 'pay.confirmingFree' : 'pay.confirming');
      let lastErr = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await confirmPayment(base.giftId, { ownerKey: base.ownerKey, ...body });
          // The Razorpay proof isn't needed once the gift is active.
          const { confirmBody, ...rest } = base;
          void confirmBody;
          finishPaid({ ...rest, status: 'active', url: res.url, expiresAt: res.expiresAt, invoiceNo: res.invoiceNo || null });
          return;
        } catch (err) {
          lastErr = err;
          // A 4xx (except 429) is final. Network errors, 5xx and 503 'gateway_unavailable'
          // (Razorpay didn't answer the server) are temporary: wait and try again.
          if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) break;
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        }
      }
      const { confirmBody, ...rest } = base;
      void confirmBody;
      if (lastErr instanceof ApiError && lastErr.code === 'coupon_ended') {
        // The free coupon ran out (or was switched off) before this gift could use it. Nothing was
        // charged and the gift stays unmade: start again at the price without the coupon.
        setOrder(null);
        couponGone(null);
      } else if (free) {
        // Nothing was charged, so there's no proof to keep. A temporary failure keeps the order (the
        // next press confirms this same gift again); a final answer starts over with a new one.
        const temporary = !(lastErr instanceof ApiError) || lastErr.status === 0 || lastErr.status === 429 || lastErr.status >= 500;
        setOrder(temporary ? { ...rest, status: 'pending' } : null);
        toast(t('pay.errFreeRetry'), { ms: 6000 });
      } else if (lastErr instanceof ApiError && NOT_PAID.has(lastErr.code)) {
        // Razorpay says this payment didn't go through: keep the gift pending at its Razorpay order,
        // so the next press pays again instead of re-sending a proof that will never pass.
        setOrder({ ...rest, status: 'pending' });
        toast(t('pay.errNotConfirmed'), { ms: 9000 });
      } else if (keepsOrder() && lastErr instanceof ApiError && GONE.has(lastErr.code)) {
        // A recap's order stays whatever the buyer changes (see the pay button), so this is where it ends:
        // the next press makes a new one.
        setOrder(null);
        toast(t('pay.errGeneric'), { ms: 6000 });
      } else {
        // Maybe paid, not confirmed yet: keep the proof, so the next press re-confirms and never charges twice.
        setOrder({ ...base, status: 'paid-unconfirmed', confirmBody: body });
        toast(t('pay.errPending'), { ms: 6000 });
      }
      stopPaying();
      resetButton();
    }

    payBtn.addEventListener('click', async () => {
      if (paying || paused) return;
      audio.unlock();
      audio.sfx('tap');
      const contact = validateContact();
      if (!contact) { (phoneErr.hidden ? email : phone).focus(); return; }
      paying = true;
      payBtn.textContent = t('pay.wait');
      setBusy(payBtn, true);
      // A coupon still being checked (a link code, or Apply just pressed): pay the price it settles on.
      if (checking) await checking.catch(() => {});
      const q = quote();
      // offer and coupon are part of the fingerprint: a pending order made at another price is not reused.
      // offer: the server compares the comeback offer with the coupon itself. coupon: only when it is the
      // better one (a lower comeback offer wins, and an ended coupon then doesn't stop the payment).
      const payload = {
        ...buildPayload(draft, photos),
        contact,
        ...(offerActive ? { offer: 'exit' } : {}),
        ...(q.applied === 'coupon' ? { coupon: q.coupon.code } : {}),
      };
      const snap = snapshot(payload);
      const snapCore = snapshot(payload, { core: true });
      try {
        let base = getOrder();
        const unchanged = Boolean(base) && (base.snapCore ? base.snapCore === snapCore : base.snap === snap);
        // A recap's PIN is made for the buyer and kept only in this order. So a paid one is never replaced:
        // not when the buyer paid in another tab, and not when they changed the text after paying.
        if (keepsOrder() && base && (base.status === 'active' || !unchanged)) {
          const paid = await paidOrder(base);
          if (paid) { finishPaid(paid); return; }
        }
        // A payment that went through but wasn't confirmed: never charge again, just re-confirm.
        // Matched on the gift alone, so an offer or coupon changed since can't lead to a second
        // charge. (Orders saved before snapCore existed match on the full fingerprint.)
        if (base && base.status === 'paid-unconfirmed' && (unchanged || keepsOrder())) {
          if (base.confirmBody) { await confirmAndFinish(base, base.confirmBody); return; }
          const st = await ownerStatus(base.giftId, base.ownerKey).catch(() => null);
          if (st && st.status === 'active' && st.url) { finishPaid({ ...base, status: 'active', url: st.url, expiresAt: st.expiresAt, invoiceNo: st.invoiceNo || null }); return; }
          throw new ApiError(202, 'pending');
        }
        // Start checkout.js load in parallel with gift creation when it wasn't warmed yet.
        const razorpayReady = (!demo && provider === 'razorpay' && q.amountInr > 0)
          ? Promise.all([loadRazorpay(), logoUrl()])
          : Promise.resolve([true, null]);
        // An order already made for this same gift, whatever its price, offer or coupon was then.
        const sameGift = base && base.status === 'pending' && unchanged;
        let payment = sameGift ? base.payment : null;
        if (payment && (base.snap !== snap || Number(payment.amount) !== Math.round(q.amountInr * 100))) {
          // Made at another price (the price, coupon or comeback offer changed since): Razorpay would
          // charge the old amount. Ask the server first (it checks with Razorpay): a payment that did
          // go through is finished, never charged twice; a new order is made only once the old one
          // is known to be unpaid.
          let st;
          try {
            st = await ownerStatus(base.giftId, base.ownerKey);
          } catch (err) {
            if (!(err instanceof ApiError && err.status === 404)) throw err;
            st = { status: 'missing' };
          }
          const action = staleOrderAction(st);
          if (action === 'paid') { finishPaid({ ...base, status: 'active', url: st.url, expiresAt: st.expiresAt, invoiceNo: st.invoiceNo || null }); return; }
          if (action !== 'replace') throw new ApiError(503, 'payments_unavailable');
          setOrder(null);
          payment = null;
        }
        if (!payment) {
          // 409 'coupon_invalid' if the coupon stopped working since it was applied (caught below).
          const res = await createGift(payload);
          base = {
            giftId: res.giftId,
            ownerKey: res.ownerKey,
            status: 'pending',
            snap,
            snapCore,
            payment: res.payment,
            recipient: payload.recipient,
            pin: payload.pin,
            pinLength: payload.pinLength,
            lang: payload.lang,
            contact,
            createdAt: Date.now(),
            // Ids of this order's Meta events, shared with the server's copies (server/meta.js).
            ...(res.meta && typeof res.meta === 'object' ? { meta: { payinfo: String(res.meta.payinfo || ''), purchase: String(res.meta.purchase || '') } } : {}),
          };
          setOrder(base);
          payment = res.payment;
          // Meta: the buyer pressed Pay and the order exists (the server reports the same event).
          // Not for a demo or a free order: nothing is being paid.
          if (payment.provider !== 'demo' && payment.provider !== 'free') {
            setMetaUser(contact);
            trackMeta('AddPaymentInfo', { value: Number(payment.amount) / 100, currency: payment.currency || 'INR' }, base.meta && base.meta.payinfo);
          }
        }
        // No Razorpay for these: the server activates the gift on confirm.
        if (payment.provider === 'demo' || payment.provider === 'free') {
          await confirmAndFinish(base, { provider: payment.provider });
          return;
        }
        const [ok, logo] = await razorpayReady;
        if (!ok) throw new Error('load');
        payBtn.textContent = t('pay.wait');
        setBusy(payBtn, true);
        const rzp = new window.Razorpay({
          key: payment.keyId,
          amount: payment.amount,
          currency: payment.currency,
          name: payment.name || config.brand,
          // What the product is, never whom it is for: this text is kept in Razorpay's records.
          description: t('pay.rzpDescription', { days }),
          ...(logo ? { image: logo } : {}),
          order_id: payment.orderId,
          prefill: { contact: contact.phone ? `+91${contact.phone}` : '', email: contact.email || '' },
          notes: { giftId: base.giftId },
          theme: { color: isCard() ? CARDS[getOccasion()].theme : isMixtape() ? '#b0217a' : isRecap() ? '#9e1b2a' : '#c2401c' },
          modal: {
            confirm_close: true,
            ondismiss: () => {
              if (done) return;
              markNudge();
              maybeGrantExitOffer({ toastOffer: true });
              stopPaying();
              resetButton();
            },
          },
          handler: (resp) => {
            setBusy(payBtn, true);
            const body = {
              provider: 'razorpay',
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            };
            // Remember the proof of payment first, so a dropped connection can't lead to paying twice.
            setOrder({ ...base, status: 'paid-unconfirmed', confirmBody: body });
            confirmAndFinish(base, body);
          },
        });
        rzp.on('payment.failed', (resp) => {
          markNudge();
          maybeGrantExitOffer();
          const code = resp && resp.error && resp.error.code;
          const reason = resp && resp.error && resp.error.reason;
          toast(code === 'GATEWAY_ERROR' || reason === 'payment_timeout' ? t('pay.errBank') : t('pay.errFailed'), { ms: 4500 });
        });
        rzp.open();
      } catch (err) {
        const code = err instanceof ApiError ? err.code : err && err.message;
        // The coupon stopped working since it was applied: show the new price, never charge it unasked.
        if (code === 'coupon_invalid') couponGone(couponReason(err));
        stopPaying();
        resetButton();
        if (code === 'coupon_invalid') return;
        if (code === 'pending') toast(t('pay.errPending'), { ms: 6000 });
        else if (code === 'photo_missing') toast(t('pay.errPhoto'), { ms: 5000 });
        else if (code === 'payments_unavailable') toast(t('pay.errUnavailable'));
        else if (code === 'coupons_unavailable') toast(t('pay.couponErr.other'));
        else if (code === 'rate_limited') toast(t('pay.errRate'));
        else if (code === 'load' || code === 'network' || code === 'timeout') toast(t('pay.errLoad'));
        else toast(t('pay.errGeneric'));
      }
    });
  });
}
