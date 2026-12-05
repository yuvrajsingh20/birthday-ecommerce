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
import { t, tIn, getLang } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { getConfig, createGift, confirmPayment, ownerStatus, ApiError } from '../core/api.js';
import { getOrder, setOrder } from '../core/store.js';
import { track } from '../core/analytics.js';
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
    const price = config.price.amount;
    const mrp = config.price.mrp;
    const days = config.linkExpiryDays || 90;
    const provider = config.payments && config.payments.provider;
    const demo = provider === 'demo';
    const paused = provider === 'none'; // no payment keys on the server
    const business = config.business || {};
    const tax = business.tax || null;
    const ctaText = () => {
      if (demo) return t('pay.ctaDemo');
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
    const bill = h('div', { class: 'pay-bill' },
      // A struck-through regular price only when the owner configured a real one (MRP_INR).
      mrp ? h('div', { class: 'pay-bill-row' },
        h('span', { class: 'pay-regular', text: t('pay.regular') }),
        h('span', { class: 'pay-mrp', text: `₹${mrp}` })) : null,
      h('div', { class: 'pay-bill-row' },
        h('span', { class: 'pay-total-label', text: t('pay.total') }),
        h('span', { class: 'pay-total', text: `₹${price}` })),
      tax ? h('p', { class: 'pay-tax', text: tax.gstRegistered ? t('pay.taxIncl', { rate: tax.ratePercent }) : t('pay.taxNone') }) : null);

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
    phoneOptional.hidden = true; // WhatsApp send is on by default, so the number is required

    const sendWa = h('input', {
      type: 'checkbox',
      attrs: { id: `${uid}-send-wa`, checked: 'checked' },
    });
    sendWa.checked = true;
    const sendWaBox = h('label', { class: 'pay-sendwa' },
      sendWa,
      h('span', { class: 'pay-sendwa-body' },
        h('span', { class: 'pay-sendwa-rec', text: t('pay.sendWaRec') }),
        h('span', { class: 'pay-sendwa-text', text: t('pay.sendWa') })),
      h('span', { class: 'pay-sendwa-icon', attrs: { 'aria-hidden': 'true' } }, icon('whatsapp')));

    const trustTrack = h('div', {
      class: 'pay-trust-track',
      attrs: { role: 'list', tabindex: '0', 'aria-label': t('pay.customers') },
    }, ...TRUST_SHOTS.map((src, i) => h('figure', {
      class: 'pay-trust-shot',
      attrs: { role: 'listitem' },
    }, h('img', {
      attrs: {
        src,
        alt: '',
        loading: i < 2 ? 'eager' : 'lazy',
        decoding: 'async',
        draggable: 'false',
      },
    }))));
    const customers = h('section', { class: 'pay-customers' },
      h('h4', { class: 'pay-customers-title' }, icon('chat'), h('span', { text: t('pay.customers') })),
      trustTrack);

    const order = getOrder();
    if (order && order.contact) {
      phone.value = order.contact.phone || '';
      email.value = order.contact.email || '';
      if (order.contact.sendWa === false) {
        sendWa.checked = false;
        phoneOptional.hidden = false;
      }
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
      h('p', { class: 'pay-info pay-wahint' }, icon('info'), h('span', { text: t('pay.waHint') })),
      customers,
      sendWaBox,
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
    // Pre-opened on Pay press (user gesture) so post-confirm WhatsApp isn’t blocked.
    let pendingWaWin = null;
    const closePendingWa = () => {
      if (pendingWaWin && !pendingWaWin.closed) {
        try { pendingWaWin.close(); } catch { /* ignore */ }
      }
      pendingWaWin = null;
    };
    // A payment attempt ended without success: give the button back, or settle if the sheet is gone.
    const stopPaying = () => {
      paying = false;
      if (closedWhilePaying && !done) resolve({ status: 'closed' });
    };
    const resetButton = () => {
      closePendingWa();
      setBusy(payBtn, false);
      payBtn.disabled = false;
      payBtn.textContent = ctaText();
    };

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
        if (!paused && !nudgeSeen()) {
          markNudge();
          showNudge();
        } else resolve({ status: 'closed' });
      },
    });

    function showNudge() {
      const finish = h('button', { class: 'btn btn-primary btn-block', type: 'button', text: t('nudge.finish') });
      const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('nudge.later') });
      const content2 = h('div', {},
        h('p', { class: 'nudge-eyebrow', text: t('nudge.eyebrow') }),
        h('h3', { class: 'nudge-title', text: name ? t('nudge.title', { name }) : t('nudge.titleAnon') }),
        h('div', { class: 'nudge-row' },
          h('span', { class: 'cake-thumb' }, fromHTML(cakeThumb(draft.cake))),
          h('div', {}, h('strong', { text: name ? t('pay.heading', { name }) : t('pay.headingAnon') }), h('span', { text: t(`cake.${draft.cake}`) })),
          h('div', { class: 'nudge-price' }, mrp ? h('s', { text: `₹${mrp}` }) : null, `₹${price}`)),
        h('p', { class: 'nudge-sub', text: t('nudge.sub') }),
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
      const wantWa = !!sendWa.checked;
      const p = checkPhone(phone.value);
      let phoneError = p.error;
      if (wantWa && !p.value && !phoneError) phoneError = 'pay.errPhoneRequired';
      const e = checkEmail(email.value);
      showFieldError(phone, phoneBox, phoneErr, phoneError);
      syncPhoneOk(!phoneError && !!p.value);
      showFieldError(email, emailBox, emailErr, e.error);
      return !phoneError && !e.error
        ? { phone: p.value, email: e.value, sendWa: wantWa }
        : null;
    }
    sendWa.addEventListener('change', () => {
      phoneOptional.hidden = !!sendWa.checked;
      if (phone.value || sendWa.checked) validateContact();
      else {
        showFieldError(phone, phoneBox, phoneErr, '');
        syncPhoneOk(false);
      }
    });
    phone.addEventListener('blur', () => { if (phone.value || sendWa.checked) validateContact(); });
    phone.addEventListener('input', () => {
      showFieldError(phone, phoneBox, phoneErr, '');
      const p = checkPhone(phone.value);
      syncPhoneOk(!p.error && p.value.length === 10);
    });
    email.addEventListener('blur', () => { if (email.value) validateContact(); });

    function finishPaid(orderRec) {
      done = true;
      setOrder(orderRec);
      audio.sfx('success');
      vibrate([12, 40, 12]);
      // Open WhatsApp to the buyer's number with the gift link pre-filled (they tap Send).
      // No WhatsApp Business API — plain wa.me click-to-chat.
      if (orderRec.contact && orderRec.contact.sendWa && orderRec.contact.phone && orderRec.url) {
        openBuyerWhatsApp(orderRec, pendingWaWin);
        pendingWaWin = null;
      } else {
        closePendingWa();
      }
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
      // Open under the Pay click so the later wa.me navigation isn’t treated as a popup.
      closePendingWa();
      if (contact.sendWa && contact.phone) {
        try {
          pendingWaWin = window.open('about:blank', 'wishora-wa');
          if (pendingWaWin && pendingWaWin.document) {
            // Honest copy: WhatsApp opens only after payment confirms (not immediately).
            pendingWaWin.document.write('<!doctype html><title>Wishora</title><p style="font:600 16px/1.4 system-ui,sans-serif;padding:28px;color:#333">Finish payment — WhatsApp opens next.</p>');
            pendingWaWin.document.close();
          } else if (!pendingWaWin) {
            pendingWaWin = null;
          }
        } catch { pendingWaWin = null; }
      }
      const payload = { ...buildPayload(draft, photos), contact };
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
          };
          setOrder(base);
          payment = res.payment;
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

/**
 * After pay: open WhatsApp chat to the buyer's number with the gift link ready to send.
 * Prefer navigating a tab opened under the Pay click (avoids popup blockers). Falls back to
 * window.open. Not an <a href>, so outbound-click analytics never capture the gift URL.
 */
function openBuyerWhatsApp(order, preopened) {
  const phone = String(order.contact && order.contact.phone || '').replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(phone) || !order.url) {
    if (preopened && !preopened.closed) {
      try { preopened.close(); } catch { /* ignore */ }
    }
    return;
  }
  const lang = order.lang === 'hi' ? 'hi' : (getLang() === 'hi' ? 'hi' : 'en');
  const name = firstName(order.recipient);
  const msg = name
    ? tIn(lang, 'pay.waSelfMsg', { name, url: order.url })
    : tIn(lang, 'pay.waSelfMsgAnon', { url: order.url });
  const href = `https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`;
  track('birthday_link_shared', { method: 'whatsapp_self' });

  let usedPreopened = false;
  if (preopened && !preopened.closed) {
    try {
      // replace() is more reliable than assigning .location after a long async payment.
      preopened.location.replace(href);
      usedPreopened = true;
    } catch {
      try { preopened.close(); } catch { /* ignore */ }
      preopened = null;
    }
  }

  if (usedPreopened && preopened && !preopened.closed) {
    // Some browsers (notably Brave) accept replace() but stay on about:blank.
    // Wait long enough that a real wa.me navigation can leave about:blank first.
    window.setTimeout(() => {
      if (!preopened || preopened.closed) return;
      let stuck = false;
      try {
        const cur = String(preopened.location.href || '');
        stuck = !cur || cur === 'about:blank' || cur.startsWith('about:');
      } catch {
        // Cross-origin after a real navigation — WhatsApp loaded.
        return;
      }
      if (!stuck) return;
      try { preopened.close(); } catch { /* ignore */ }
      openWaHref(href);
    }, 1200);
    return;
  }

  openWaHref(href);
}

/** Open wa.me; toast if the browser blocks the tab. */
function openWaHref(href) {
  let win = null;
  try { win = window.open(href, '_blank', 'noopener'); } catch { win = null; }
  if (!win) toast(t('pay.waBlocked'), { ms: 6000 });
}
