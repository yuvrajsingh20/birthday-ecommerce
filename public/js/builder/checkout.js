/**
 * Checkout: the paywall card, Razorpay (or demo) payment, and the one-time exit nudge.
 *
 * openCheckout({ draft, photos, config }) -> Promise<{ status: 'paid', order } | { status: 'closed' }>
 * On success the order ({ giftId, ownerKey, url, pin, invoiceNo, ... }) is saved with setOrder().
 *
 * The caller's config can be a fallback (its /api/config request failed), so the live config is
 * fetched again before the sheet opens: demo-vs-real always comes from the server.
 *
 * Also exports the small helpers the share sheet and the shell reuse for policy and support links.
 */
import { h, fromHTML, vibrate, toAsciiDigits } from '../core/dom.js';
import { firstName } from './steps.js';
import { t } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { getConfig, createGift, confirmPayment, ownerStatus, ApiError } from '../core/api.js';
import { getOrder, setOrder, hasExitOffer, getExitOfferContact, unlockExitOffer, clearExitOffer } from '../core/store.js';
import { staleOrderAction } from '../core/pending-order.js';
import { trackMeta, setMetaUser } from '../core/analytics.js';
import { cakeThumb } from '../art/cakes.js';

/** Customer DM screenshots shown in the checkout trust carousel. */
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

function snapshot(payload) {
  const { contact, ...rest } = payload;
  void contact;
  const s = JSON.stringify(rest);
  let hsh = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    hsh ^= s.charCodeAt(i);
    hsh = Math.imul(hsh, 0x01000193) >>> 0;
  }
  return hsh.toString(16);
}

export function buildPayload(draft, photos) {
  return {
    recipient: draft.recipient.trim(),
    sender: draft.sender.trim(),
    age: draft.age ? Number(draft.age) : '',
    cake: draft.cake,
    reasons: draft.reasons.map((r) => r.trim()).filter(Boolean),
    photos: photos.map((p) => ({ uploadId: p.id, caption: p.caption || '', w: p.w || 0, h: p.h || 0 })),
    letter: draft.letter.trim(),
    pinLength: draft.pinLength,
    pin: draft.pin,
    hint: draft.hint.trim(),
    lang: draft.lang,
    clientRef: draft.id,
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
    logoCheck = fetch(url, { method: 'HEAD', cache: 'no-store' }).then((r) => (r.ok ? url : null), () => null);
  }
  return logoCheck;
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
    const fullPrice = config.price.amount;
    const mrp = config.price.mrp;
    const exitOff = Number(config.price && config.price.exitDiscount) || 0;
    const days = config.linkExpiryDays || 90;
    const provider = config.payments && config.payments.provider;
    const demo = provider === 'demo';
    const paused = provider === 'none'; // no payment keys on the server
    const business = config.business || {};
    const tax = business.tax || null;
    let offerActive = !paused && exitOff > 0 && exitOff < fullPrice && hasExitOffer();
    const priceNow = () => (offerActive ? fullPrice - exitOff : fullPrice);
    const ctaText = () => {
      if (demo) return t('pay.ctaDemo');
      const price = priceNow();
      return name ? t('pay.cta', { price, name }) : t('pay.ctaAnon', { price });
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
        h('span', { class: 'pay-icon' }, icon('cake')),
        h('div', {}, h('p', { class: 'pay-eyebrow', text: t('pay.eyebrow') }), heading)),
      h('ul', { class: 'pay-feats' }, feats),
      h('div', { class: 'pay-preview' },
        h('span', { class: 'cake-thumb' }, fromHTML(cakeThumb(draft.cake))),
        h('p', {}, h('strong', { text: t(`cake.${draft.cake}`) }), h('span', { text: [draft.letter.trim().slice(0, 70), draft.letter.trim().length > 70 ? '…' : ''].join('') }))));

    /* ---------- right column: bill + contact + pay */
    const billWas = h('div', { class: 'pay-bill-row pay-bill-was' });
    const billTotal = h('div', { class: 'pay-bill-row' },
      h('span', { class: 'pay-total-label', text: t('pay.total') }),
      h('span', { class: 'pay-total' }));
    const bill = h('div', { class: 'pay-bill' },
      billWas,
      billTotal,
      tax ? h('p', { class: 'pay-tax', text: tax.gstRegistered ? t('pay.taxIncl', { rate: tax.ratePercent }) : t('pay.taxNone') }) : null);
    const paintBill = () => {
      const price = priceNow();
      billWas.replaceChildren();
      if (offerActive) {
        billWas.append(
          h('span', { class: 'pay-regular', text: t('pay.offer') }),
          h('span', { class: 'pay-mrp' }, h('s', { text: `₹${fullPrice}` }), ` −₹${exitOff}`),
        );
        billWas.hidden = false;
      } else if (mrp) {
        // A struck-through regular price only when the owner configured a real one (MRP_INR).
        billWas.append(
          h('span', { class: 'pay-regular', text: t('pay.regular') }),
          h('span', { class: 'pay-mrp', text: `₹${mrp}` }),
        );
        billWas.hidden = false;
      } else {
        billWas.hidden = true;
      }
      billTotal.replaceChildren(
        h('span', { class: 'pay-total-label', text: t('pay.total') }),
        h('span', { class: 'pay-total', text: `₹${price}` }),
      );
    };
    paintBill();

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
    const customers = h('section', { class: 'pay-customers' },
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
    const legal = h('div', { class: 'pay-legal' },
      h('p', {}, richText('pay.legal', {
        seller: business.legalName || business.brandName || config.brand || '',
        terms: link('terms', t('pay.termsLink')),
        privacy: link('privacy', t('pay.privacyLink')),
      })),
      hours > 0 ? h('p', {}, richText('pay.refundLine', { hours })) : null,
      h('p', {}, richText('pay.help', { contact: link('contact', t('pay.contactUs')) }), contactLinks(business).flatMap((x) => [' · ', x])));
    const right = h('div', { class: 'pay-right' },
      h('h3', { class: 'pay-title', text: t('pay.title') }),
      bill,
      h('div', { class: 'pay-fields' },
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: phone.id } }, t('pay.phone'), ' ', phoneOptional), phoneBox, phoneErr),
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: email.id } }, t('pay.email'), ' ', h('small', { text: t('pay.emailOptional') })), emailBox, emailErr)),
      customers,
      provider === 'razorpay' ? h('p', { class: 'pay-info' }, icon('lock'), h('span', { text: t('pay.rzp') })) : null,
      !demo && !paused && isInAppBrowser() ? h('p', { class: 'pay-iab', text: t('pay.iab') }) : null,
      h('div', { class: 'pay-foot' },
        demo ? h('p', { class: 'pay-demo', text: t('pay.demo') }) : null,
        paused ? h('p', { class: 'pay-demo' }, richText('pay.pausedNote', { contact: link('contact', t('pay.contactUsInline')) })) : null,
        payBtn,
        legal,
        h('div', { class: 'pay-trust' },
          h('span', {}, icon('lock'), t('pay.trust1')),
          h('span', {}, icon('bolt'), t('pay.trust2')),
          h('span', {}, icon('calendar'), t('pay.trust3', { days })))));

    const content = h('div', { class: 'pay-grid' }, left, right);
    content.style.display = 'contents';
    let paying = false;
    let done = false;
    let closedWhilePaying = false;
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
      const wasActive = offerActive;
      unlockExitOffer(contact);
      offerActive = true;
      paintBill();
      if (!paying) resetButton();
      if (toastOffer && !wasActive) toast(t('pay.offerToast', { off: exitOff, price: priceNow() }), { ms: 4500 });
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

    function showNudge() {
      const offer = offerActive && exitOff > 0;
      const price = priceNow();
      const finish = h('button', {
        class: 'btn btn-primary btn-block',
        type: 'button',
        text: offer ? t('nudge.finishOffer', { price }) : t('nudge.finish'),
      });
      const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('nudge.later') });
      const content2 = h('div', {},
        h('p', { class: 'nudge-eyebrow', text: t('nudge.eyebrow') }),
        h('h3', { class: 'nudge-title', text: name ? t('nudge.title', { name }) : t('nudge.titleAnon') }),
        h('div', { class: 'nudge-row' },
          h('span', { class: 'cake-thumb' }, fromHTML(cakeThumb(draft.cake))),
          h('div', {}, h('strong', { text: name ? t('pay.heading', { name }) : t('pay.headingAnon') }), h('span', { text: t(`cake.${draft.cake}`) })),
          h('div', { class: 'nudge-price' },
            offer || mrp ? h('s', { text: `₹${offer ? fullPrice : mrp}` }) : null,
            `₹${price}`)),
        h('p', { class: 'nudge-sub', text: offer ? t('nudge.subOffer', { off: exitOff, price }) : t('nudge.sub') }),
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
      setOrder(orderRec);
      audio.sfx('success');
      vibrate([12, 40, 12]);
      // Stay on-site after pay: the builder navigates to /thank-you next. WhatsApp opens only when the buyer taps it there.
      modal.close();
      resolve({ status: 'paid', order: orderRec });
    }

    async function confirmAndFinish(base, body) {
      payBtn.textContent = t('pay.confirming');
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
      if (lastErr instanceof ApiError && NOT_PAID.has(lastErr.code)) {
        // Razorpay says this payment didn't go through: keep the gift pending at its Razorpay order,
        // so the next press pays again instead of re-sending a proof that will never pass.
        const { confirmBody, ...rest } = base;
        void confirmBody;
        setOrder({ ...rest, status: 'pending' });
        toast(t('pay.errNotConfirmed'), { ms: 9000 });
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
      // offer is part of the fingerprint: a full-price pending order is not reused after the discount unlocks.
      const payload = {
        ...buildPayload(draft, photos),
        contact,
        ...(offerActive ? { offer: 'exit' } : {}),
      };
      const snap = snapshot(payload);
      try {
        let base = getOrder();
        // A payment that went through but wasn't confirmed: never charge again, just re-confirm.
        if (base && base.snap === snap && base.status === 'paid-unconfirmed') {
          if (base.confirmBody) { await confirmAndFinish(base, base.confirmBody); return; }
          const st = await ownerStatus(base.giftId, base.ownerKey).catch(() => null);
          if (st && st.status === 'active' && st.url) { finishPaid({ ...base, status: 'active', url: st.url, expiresAt: st.expiresAt, invoiceNo: st.invoiceNo || null }); return; }
          throw new ApiError(202, 'pending');
        }
        // Start checkout.js load in parallel with gift creation when it wasn't warmed yet.
        const razorpayReady = (!demo && provider === 'razorpay')
          ? Promise.all([loadRazorpay(), logoUrl()])
          : Promise.resolve([true, null]);
        let payment = base && base.snap === snap && base.status === 'pending' ? base.payment : null;
        if (payment && Number(payment.amount) !== Math.round(priceNow() * 100)) {
          // Made at another price (the price or the comeback offer changed since): Razorpay would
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
          const res = await createGift(payload);
          base = {
            giftId: res.giftId,
            ownerKey: res.ownerKey,
            status: 'pending',
            snap,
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
          if (payment.provider !== 'demo') {
            setMetaUser(contact);
            trackMeta('AddPaymentInfo', { value: Number(payment.amount) / 100, currency: payment.currency || 'INR' }, base.meta && base.meta.payinfo);
          }
        }
        if (payment.provider === 'demo') {
          await confirmAndFinish(base, { provider: 'demo' });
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
          theme: { color: '#c2401c' },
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
        stopPaying();
        resetButton();
        const code = err instanceof ApiError ? err.code : err && err.message;
        if (code === 'pending') toast(t('pay.errPending'), { ms: 6000 });
        else if (code === 'photo_missing') toast(t('pay.errPhoto'), { ms: 5000 });
        else if (code === 'payments_unavailable') toast(t('pay.errUnavailable'));
        else if (code === 'rate_limited') toast(t('pay.errRate'));
        else if (code === 'load' || code === 'network' || code === 'timeout') toast(t('pay.errLoad'));
        else toast(t('pay.errGeneric'));
      }
    });
  });
}
