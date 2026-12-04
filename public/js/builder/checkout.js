/**
 * Checkout: the paywall card, Razorpay (or demo) payment, and the one-time exit nudge.
 *
 * openCheckout({ draft, photos, config }) -> Promise<{ status: 'paid', order } | { status: 'closed' }>
 * On success the order ({ giftId, ownerKey, url, pin, ... }) is saved with setOrder().
 */
import { h, fromHTML, vibrate, toAsciiDigits } from '../core/dom.js';
import { firstName } from './steps.js';
import { t } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { createGift, confirmPayment, ownerStatus, ApiError } from '../core/api.js';
import { getOrder, setOrder } from '../core/store.js';
import { cakeThumb } from '../art/cakes.js';

let nudgeShown = false;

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

export function openCheckout({ draft, photos, config }) {
  return new Promise((resolve) => {
    const name = firstName(draft.recipient);
    const price = config.price.amount;
    const mrp = config.price.mrp;
    const days = config.linkExpiryDays || 90;
    const demo = config.payments.provider === 'demo';

    /* ---------- left column: what you get */
    const feats = [
      name ? t('pay.f1', { name }) : t('pay.f1Anon'),
      t('pay.f2'),
      t('pay.f3'),
      t('pay.f4', { days }),
    ].map((text) => h('li', {}, icon('check'), h('span', { text })));
    const left = h('div', { class: 'pay-left' },
      h('div', { class: 'pay-head' },
        h('span', { class: 'pay-icon' }, icon('cake')),
        h('div', {}, h('p', { class: 'pay-eyebrow', text: t('pay.eyebrow') }), h('h2', { class: 'pay-heading', text: name ? t('pay.heading', { name }) : t('pay.headingAnon') }))),
      h('ul', { class: 'pay-feats' }, feats),
      h('div', { class: 'pay-preview' },
        h('span', { class: 'cake-thumb' }, fromHTML(cakeThumb(draft.cake))),
        h('p', {}, h('strong', { text: t(`cake.${draft.cake}`) }), h('span', { text: [draft.letter.trim().slice(0, 70), draft.letter.trim().length > 70 ? '…' : ''].join('') }))));

    /* ---------- right column: bill + contact + pay */
    const bill = h('div', { class: 'pay-bill' },
      mrp ? h('div', { class: 'pay-bill-row' },
        h('span', { class: 'pay-launch', text: t('pay.launch') }),
        h('span', {}, h('span', { class: 'pay-mrp', text: `₹${mrp}` }), h('span', { class: 'pay-save', text: t('pay.save', { n: mrp - price }) }))) : null,
      h('div', { class: 'pay-bill-row' },
        h('span', { class: 'pay-total-label', text: t('pay.total') }),
        h('span', { class: 'pay-total', text: `₹${price}` })));

    const phone = h('input', { type: 'tel', attrs: { inputmode: 'numeric', autocomplete: 'tel-national', placeholder: t('pay.phonePh'), maxlength: '16', 'aria-label': t('pay.phone') } });
    const phoneBox = h('div', { class: 'pay-input' }, h('span', { class: 'pay-prefix', text: '+91' }), phone);
    const phoneErr = h('p', { class: 'pay-err', attrs: { role: 'alert' } });
    const email = h('input', { type: 'email', attrs: { autocomplete: 'email', placeholder: t('pay.emailPh'), maxlength: '120', 'aria-label': t('pay.email') } });
    const emailBox = h('div', { class: 'pay-input' }, icon('mail'), email);
    const emailErr = h('p', { class: 'pay-err', attrs: { role: 'alert' } });
    phoneErr.hidden = true;
    emailErr.hidden = true;

    const order = getOrder();
    if (order && order.contact) {
      phone.value = order.contact.phone || '';
      email.value = order.contact.email || '';
    }

    const payBtn = h('button', { class: 'btn btn-primary pay-btn', type: 'button', text: demo ? t('pay.ctaDemo') : t('pay.cta', { price }) });
    const right = h('div', { class: 'pay-right' },
      h('h3', { class: 'pay-title', text: t('pay.title') }),
      bill,
      h('div', { class: 'pay-fields' },
        h('div', {}, h('label', { class: 'pay-label' }, t('pay.phone'), ' ', h('small', { text: t('pay.phoneOptional') })), phoneBox, phoneErr),
        h('div', {}, h('label', { class: 'pay-label' }, t('pay.email'), ' ', h('small', { text: t('pay.emailOptional') })), emailBox, emailErr)),
      h('p', { class: 'pay-info' }, icon('lock'), h('span', { text: t('pay.info') })),
      demo ? h('p', { class: 'pay-demo', text: t('pay.demo') }) : null,
      !demo && isInAppBrowser() ? h('p', { class: 'pay-iab', text: t('pay.iab') }) : null,
      h('div', { class: 'pay-foot' },
        payBtn,
        h('div', { class: 'pay-trust' },
          h('span', {}, icon('lock'), t('pay.trust1')),
          h('span', {}, icon('clock'), t('pay.trust2')),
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

    const modal = openModal({
      content,
      label: name ? t('pay.heading', { name }) : t('pay.headingAnon'),
      className: 'pay-modal',
      sheet: true,
      dismissible: true,
      onClose: () => {
        if (done) return;
        // Closed mid-payment: the attempt in flight settles the promise (paid, or closed on failure).
        if (paying) { closedWhilePaying = true; return; }
        if (!nudgeShown) {
          nudgeShown = true;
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
      const n = openModal({ content: content2, className: 'nudge', sheet: false, label: t('nudge.eyebrow'), onClose: (r) => { if (r !== 'finish') resolve({ status: 'closed' }); } });
      finish.addEventListener('click', () => {
        n.close('finish');
        openCheckout({ draft, photos, config }).then(resolve);
      });
      later.addEventListener('click', () => n.close());
    }

    function validateContact() {
      const p = checkPhone(phone.value);
      const e = checkEmail(email.value);
      phoneErr.textContent = p.error ? t(p.error) : '';
      phoneErr.hidden = !p.error;
      phoneBox.classList.toggle('is-bad', !!p.error);
      phoneBox.classList.toggle('is-ok', !p.error && !!p.value);
      emailErr.textContent = e.error ? t(e.error) : '';
      emailErr.hidden = !e.error;
      emailBox.classList.toggle('is-bad', !!e.error);
      return !p.error && !e.error ? { phone: p.value, email: e.value } : null;
    }
    phone.addEventListener('blur', () => { if (phone.value) validateContact(); });
    phone.addEventListener('input', () => {
      phoneBox.classList.remove('is-bad');
      phoneErr.hidden = true;
      const p = checkPhone(phone.value);
      phoneBox.classList.toggle('is-ok', !p.error && p.value.length === 10);
    });
    email.addEventListener('blur', () => { if (email.value) validateContact(); });

    function finishPaid(orderRec) {
      done = true;
      setOrder(orderRec);
      audio.sfx('success');
      vibrate([12, 40, 12]);
      modal.close();
      resolve({ status: 'paid', order: orderRec });
    }

    async function confirmAndFinish(base, body) {
      payBtn.textContent = t('pay.confirming');
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await confirmPayment(base.giftId, { ownerKey: base.ownerKey, ...body });
          finishPaid({ ...base, status: 'active', url: res.url, expiresAt: res.expiresAt });
          return;
        } catch (err) {
          if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.status !== 429) break;
          await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        }
      }
      setOrder({ ...base, status: 'paid-unconfirmed', confirmBody: body });
      toast(t('pay.errPending'), { ms: 6000 });
      stopPaying();
      setBusy(payBtn, false);
      payBtn.textContent = t('pay.cta', { price });
    }

    payBtn.addEventListener('click', async () => {
      if (paying) return;
      audio.unlock();
      audio.sfx('tap');
      const contact = validateContact();
      if (!contact) { (phoneErr.hidden ? email : phone).focus(); return; }
      paying = true;
      setBusy(payBtn, true);
      const payload = { ...buildPayload(draft, photos), contact };
      const snap = snapshot(payload);
      try {
        let base = getOrder();
        // A payment that went through but wasn't confirmed: never charge again, just re-confirm.
        if (base && base.snap === snap && base.status === 'paid-unconfirmed') {
          if (base.confirmBody) { await confirmAndFinish(base, base.confirmBody); return; }
          const st = await ownerStatus(base.giftId, base.ownerKey).catch(() => null);
          if (st && st.status === 'active' && st.url) { finishPaid({ ...base, status: 'active', url: st.url, expiresAt: st.expiresAt }); return; }
          throw new ApiError(202, 'pending');
        }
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
        const ok = await loadRazorpay();
        if (!ok) throw new Error('load');
        setBusy(payBtn, false);
        payBtn.textContent = t('pay.wait');
        payBtn.disabled = true;
        const rzp = new window.Razorpay({
          key: payment.keyId,
          amount: payment.amount,
          currency: payment.currency,
          name: payment.name || config.brand,
          description: name ? t('pay.heading', { name }) : t('pay.headingAnon'),
          order_id: payment.orderId,
          prefill: { contact: contact.phone ? `+91${contact.phone}` : '', email: contact.email || '' },
          notes: { giftId: base.giftId },
          theme: { color: '#c2401c' },
          modal: {
            confirm_close: true,
            ondismiss: () => {
              if (done) return;
              stopPaying();
              payBtn.disabled = false;
              payBtn.textContent = t('pay.cta', { price });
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
          const code = resp && resp.error && resp.error.code;
          const reason = resp && resp.error && resp.error.reason;
          toast(code === 'GATEWAY_ERROR' || reason === 'payment_timeout' ? t('pay.errBank') : t('pay.errFailed'), { ms: 4500 });
        });
        rzp.open();
      } catch (err) {
        stopPaying();
        setBusy(payBtn, false);
        payBtn.disabled = false;
        payBtn.textContent = demo ? t('pay.ctaDemo') : t('pay.cta', { price });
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
