/**
 * Checkout: the receipt sheet, Razorpay (or demo) payment, and the one-time exit nudge.
 *
 * openCheckout({ draft, photos, config }) -> Promise<{ status: 'paid', order } | { status: 'closed' }>
 * On success the order ({ giftId, ownerKey, url, pin, ... }) is saved with setOrder().
 *
 * The bill is a rag receipt slip (spec §3.6): the brand, "Birthday box for {name} … ₹199", one line per
 * picked extra in catalog order with a Remove link on its price row (setAddOn(id, false): the lines,
 * the total and the Pay label re-render at once), a dashed rule and the total. The Pay button always
 * states the amount; on phones it rides in a footer that sticks to the bottom of the scrolling sheet.
 * Prices come from the server's catalog (/api/config); the server prices the order again itself and
 * refuses (409 price_changed) when its total isn't the `expectedAmount` this sheet showed on Pay.
 * Once a payment may be under way for this bill, the Remove links stop working (a changed bill would
 * mean a new order, and a second charge). A pending order made at another total than the one shown is
 * never reopened: Pay asks the server about it, then finishes with it (paid after all) or makes a new
 * order at the shown total (unpaid).
 */
import { h, vibrate, toAsciiDigits } from '../core/dom.js';
import { firstName } from './steps.js';
import { t, has, register } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { createGift, confirmPayment, ownerStatus, getConfig, ApiError } from '../core/api.js';
import { getOrder, setOrder, getDraft, setAddOn, hasAddOnText, cleanAddOnText } from '../core/store.js';
import addOnStrings from '../i18n/addons.js';

register(addOnStrings);

let nudgeShown = false;

/**
 * A fingerprint of what is being bought (the contact and the shown total left out), so a pending or
 * paid-but-unconfirmed order is recognised when the same bill is paid again.
 */
function snapshot(payload) {
  const { contact, expectedAmount, ...rest } = payload;
  void contact;
  void expectedAmount;
  const s = JSON.stringify(rest);
  let hsh = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    hsh ^= s.charCodeAt(i);
    hsh = Math.imul(hsh, 0x01000193) >>> 0;
  }
  return hsh.toString(16);
}

/**
 * The picked add-ons the server still sells (catalog from /api/config). A text extra counts only once
 * it says something visible, and is sent as the server will store it: the same rule as the running
 * total and the extras rows (core/store.js hasAddOnText / cleanAddOnText, mirrored on the server).
 */
export function pickedAddOns(draft, catalog) {
  // No catalog (config failed to load) means no extras were shown or billed, so none are sent:
  // the server must never charge for a line the Pay button did not include.
  if (!Array.isArray(catalog)) return {};
  const known = new Map(catalog.map((a) => [a.id, a]));
  const out = {};
  for (const [id, v] of Object.entries(draft.addOns || {})) {
    const def = known.get(id);
    if (!def) continue;
    if (def.textMax) { if (hasAddOnText(v)) out[id] = cleanAddOnText(v); }
    else if (v === true) out[id] = true;
  }
  return out;
}

/** Bill lines for the picked add-ons: [{ id, price }], in catalog order. */
export function addOnLines(draft, catalog) {
  const picked = pickedAddOns(draft, catalog);
  return (catalog || []).filter((a) => picked[a.id] !== undefined).map((a) => ({ id: a.id, price: a.price }));
}

/**
 * The POST /api/gifts body. `expectedAmount`: the whole-rupee total shown on the Pay button; the
 * server only compares it with its own total (it never takes a price from the page).
 */
export function buildPayload(draft, photos, { catalog, expectedAmount } = {}) {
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
    addOns: pickedAddOns(draft, catalog),
    clientRef: draft.id,
    ...(Number.isSafeInteger(expectedAmount) && expectedAmount >= 0 ? { expectedAmount } : {}),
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

let fieldSeq = 0;

/** An add-on's name for the bill (its i18n name; the id if the strings are missing). */
const addOnName = (id) => (has(`addon.${id}`) ? t(`addon.${id}`) : id);

export function openCheckout({ draft: draftIn, photos, config }) {
  return new Promise((resolve) => {
    let draft = draftIn;
    const name = firstName(draft.recipient);
    const days = config.linkExpiryDays || 90;
    const demo = config.payments.provider === 'demo';
    // Priced from the server's catalog (config.price, config.addOns). The server prices the order again
    // and refuses a total it didn't compute; then the catalog is read afresh (refreshPrices).
    let giftPrice = 0;
    let mrp = 0;
    let lines = [];
    let price = 0;
    const reprice = () => {
      giftPrice = config.price.amount;
      mrp = config.price.mrp;
      lines = addOnLines(draft, config.addOns);
      price = giftPrice + lines.reduce((sum, l) => sum + l.price, 0);
    };
    reprice();
    const payLabel = () => (demo ? t('pay.ctaDemo', { price }) : t('pay.cta', { price }));

    let paying = false;    // an attempt is in flight
    let attempted = false; // Pay was pressed in this sheet: the server may hold an order for this bill
    let done = false;
    let closedWhilePaying = false;

    /* ---------- the receipt slip */
    const billLines = h('div', { class: 'pay-lines' });
    const totalEl = h('span', { class: 'pay-total', text: `₹${price}` });
    // Said only when someone tries to change a bill that is being paid (one line under the bill).
    const lockNote = h('p', { class: 'pay-locknote', attrs: { role: 'status' } });
    lockNote.hidden = true;
    // The sheet opens on the bill (focusable, not a control), so Enter can't remove or pay by accident
    // (it is marked [autofocus] once the sheet is open: see below).
    const receipt = h('section', { class: 'pay-receipt', attrs: { 'aria-label': t('pay.receiptAria'), tabindex: '-1' } },
      h('p', { class: 'pay-brand', text: config.brand || t('brand.product') }),
      h('p', { class: 'pay-eyebrow', text: t('pay.eyebrow') }),
      billLines,
      h('div', { class: 'pay-total-row', attrs: { 'aria-live': 'polite' } },
        h('span', { class: 'pay-total-label', text: t('pay.total') }),
        totalEl),
      lockNote);

    /**
     * name … dotted leader … price. An extra's Remove link sits on the same row, after its name (beside
     * the name's last line when a long name wraps), so each extra costs one row, not two.
     */
    const line = (label, priceNode, remove = null) => h('div', { class: 'pay-line' },
      h('span', { class: 'pay-line-name', text: label }),
      remove,
      h('span', { class: 'pay-leader', attrs: { 'aria-hidden': 'true' } }),
      h('span', { class: 'pay-line-price' }, priceNode));

    function renderLines() {
      const gift = h('div', { class: 'pay-item is-gift' },
        line(name ? t('pay.itemGift', { name }) : t('pay.itemGiftAnon'),
          // The struck-through regular price is for the gift alone, so only next to the gift's own price.
          [mrp ? h('s', { class: 'pay-mrp', text: `₹${mrp}` }) : null, mrp ? ' ' : null, `₹${giftPrice}`]),
        mrp ? h('p', { class: 'pay-save', text: `${t('pay.launch')} · ${t('pay.save', { n: mrp - giftPrice })}` }) : null);
      const locked = billLocked();
      const extras = lines.map((l) => {
        const label = addOnName(l.id);
        const remove = h('button', {
          class: 'pay-remove',
          type: 'button',
          text: t('pay.remove'),
          attrs: { 'aria-label': t('pay.removeAria', { item: label }), 'aria-disabled': locked ? 'true' : null },
        });
        remove.addEventListener('click', () => removeAddOn(l.id));
        return h('div', { class: 'pay-item is-addon', dataset: { addon: l.id } }, line(label, `+ ₹${l.price}`, remove));
      });
      billLines.replaceChildren(gift, ...extras);
    }

    /** The bill, its total and the Pay label, from the current draft and catalog. */
    function renderBill() {
      reprice();
      renderLines();
      totalEl.textContent = `₹${price}`;
      if (!paying) payBtn.textContent = payLabel();
    }

    /**
     * A pending order made at another total than this sheet shows (a price changed since it was made).
     * It is never reopened: the Pay button must state what is charged (spec §2.7 rule 13).
     */
    const staleOrder = (o) => !!(o && o.payment && Number.isFinite(o.payment.amount) && o.payment.amount !== price * 100);

    /**
     * Can the bill still change? Not once Pay was pressed in this sheet, and not while an order for
     * exactly this bill is pending or paid but unconfirmed: removing an extra would change what is
     * bought, so the next Pay would make a new order and charge a second time. A pending order at a
     * stale total doesn't hold the bill: Pay replaces it anyway (once the server says it is unpaid).
     */
    function billLocked() {
      if (paying || attempted) return true;
      const o = getOrder();
      if (!o || (o.status !== 'pending' && o.status !== 'paid-unconfirmed')) return false;
      if (o.snap !== snapshot(buildPayload(draft, photos, { catalog: config.addOns }))) return false;
      return o.status === 'paid-unconfirmed' || !staleOrder(o);
    }

    /** Disable (or give back) the Remove links as the lock changes. */
    function syncLock() {
      const locked = billLocked();
      for (const el of billLines.querySelectorAll('.pay-remove')) {
        if (locked) el.setAttribute('aria-disabled', 'true');
        else el.removeAttribute('aria-disabled');
      }
      if (!locked) lockNote.hidden = true;
    }

    /** Remove a picked extra from the bill (and the gift): lines, total and Pay label follow at once. */
    function removeAddOn(id) {
      if (billLocked()) {
        lockNote.textContent = t('pay.billLocked');
        lockNote.hidden = false;
        lockNote.scrollIntoView({ block: 'nearest' });
        return;
      }
      audio.sfx('tap');
      const at = lines.findIndex((l) => l.id === id);
      setAddOn(id, false);
      draft = getDraft();
      renderBill();
      // Keep the focus in the bill: the next Remove link, else the previous one, else the bill itself.
      // Never Pay: pressing Enter twice must not start a payment.
      const links = billLines.querySelectorAll('.pay-remove');
      const next = at >= 0 ? links[Math.min(at, links.length - 1)] : null;
      (next || receipt).focus({ preventScroll: true });
    }

    /**
     * The server priced the bill differently (409 price_changed): read the catalog afresh and show the
     * new lines, total and Pay label. The page's config object (main.js state.config) is updated in
     * place, so the extras rows and the footer's running total read the same prices from then on, and
     * `bd:config-change` tells the page to re-render what it already shows.
     */
    async function refreshPrices() {
      let read = false;
      try {
        const fresh = await getConfig({ fresh: true });
        if (fresh && fresh.price && Number.isFinite(fresh.price.amount)) config.price = fresh.price;
        if (fresh) config.addOns = Array.isArray(fresh.addOns) ? fresh.addOns : undefined;
        read = true;
        window.dispatchEvent(new CustomEvent('bd:config-change', { detail: { config } }));
      } catch { /* keep the old prices: the server refuses again until they match */ }
      draft = getDraft();
      renderBill();
      return read;
    }

    /* ---------- what you get: plain lines with line-drawn ticks */
    const feats = [
      name ? t('pay.f1', { name }) : t('pay.f1Anon'),
      t('pay.f2'),
      t('pay.f3'),
      t('pay.f4', { days }),
    ].map((text) => h('li', {}, icon('check'), h('span', { text })));
    const left = h('div', { class: 'pay-left' },
      receipt,
      h('ul', { class: 'pay-feats', attrs: { 'aria-label': t('pay.featsAria') } }, feats));

    /* ---------- contact + pay */
    const phoneId = `pay-phone-${++fieldSeq}`;
    const emailId = `pay-email-${fieldSeq}`;
    const phone = h('input', { id: phoneId, type: 'tel', attrs: { inputmode: 'numeric', autocomplete: 'tel-national', placeholder: t('pay.phonePh'), maxlength: '16', 'aria-label': t('pay.phone') } });
    const phoneBox = h('div', { class: 'pay-input' }, h('span', { class: 'pay-prefix', text: '+91' }), phone);
    const phoneErr = h('p', { class: 'pay-err', attrs: { role: 'alert' } });
    const email = h('input', { id: emailId, type: 'email', attrs: { autocomplete: 'email', placeholder: t('pay.emailPh'), maxlength: '120', 'aria-label': t('pay.email') } });
    const emailBox = h('div', { class: 'pay-input' }, icon('mail'), email);
    const emailErr = h('p', { class: 'pay-err', attrs: { role: 'alert' } });
    phoneErr.hidden = true;
    emailErr.hidden = true;

    const order = getOrder();
    if (order && order.contact) {
      phone.value = order.contact.phone || '';
      email.value = order.contact.email || '';
    }

    const payBtn = h('button', { class: 'btn btn-primary pay-btn', type: 'button', text: payLabel() });
    renderLines();
    const right = h('div', { class: 'pay-right' },
      h('h3', { class: 'pay-title', text: t('pay.title') }),
      h('div', { class: 'pay-fields' },
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: phoneId } }, t('pay.phone'), ' ', h('small', { text: t('pay.phoneOptional') })), phoneBox, phoneErr),
        h('div', {}, h('label', { class: 'pay-label', attrs: { for: emailId } }, t('pay.email'), ' ', h('small', { text: t('pay.emailOptional') })), emailBox, emailErr)),
      h('p', { class: 'pay-info' }, icon('lock'), h('span', { text: t('pay.info') })),
      demo ? h('p', { class: 'pay-demo', text: t('pay.demo') }) : null,
      !demo && isInAppBrowser() ? h('p', { class: 'pay-iab', text: t('pay.iab') }) : null);
    // Pay and its amount: a direct child of the sheet (not of a column), so on phones it sticks to the
    // bottom of the scrolling sheet and is on screen from the moment the sheet opens.
    const foot = h('div', { class: 'pay-foot' },
      payBtn,
      h('div', { class: 'pay-trust' },
        h('span', {}, icon('lock'), t('pay.trust1')),
        h('span', {}, icon('clock'), t('pay.trust2')),
        h('span', {}, icon('calendar'), t('pay.trust3', { days }))));

    const content = h('div', { class: 'pay-grid' }, left, right, foot);
    content.style.display = 'contents';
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
    // openModal focuses the [autofocus] element. Marked only now, after the sheet is in the page, so the
    // browser's own autofocus (which would scroll the sheet down to the bill on a phone) never runs.
    receipt.setAttribute('autofocus', '');

    function showNudge() {
      const finish = h('button', { class: 'btn btn-primary btn-block', type: 'button', text: t('nudge.finish') });
      const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('nudge.later') });
      const content2 = h('div', {},
        h('p', { class: 'nudge-eyebrow', text: t('nudge.eyebrow') }),
        h('h3', { class: 'nudge-title', text: name ? t('nudge.title', { name }) : t('nudge.titleAnon') }),
        h('div', { class: 'nudge-row' },
          h('div', { class: 'nudge-what' },
            h('strong', { text: name ? t('pay.itemGift', { name }) : t('pay.itemGiftAnon') }),
            h('span', { text: lines.length ? t('pay.withExtras', { n: lines.length }) : (draft.cake ? t(`cake.${draft.cake}`) : '') })),
          h('span', { class: 'pay-leader', attrs: { 'aria-hidden': 'true' } }),
          // The struck-through regular price is for the gift alone, so only next to the gift alone.
          h('div', { class: 'nudge-price' }, mrp && !lines.length ? h('s', { text: `₹${mrp}` }) : null, mrp && !lines.length ? ' ' : null, `₹${price}`)),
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
      payBtn.textContent = payLabel();
    }

    payBtn.addEventListener('click', async () => {
      if (paying) return;
      audio.unlock();
      audio.sfx('tap');
      const contact = validateContact();
      if (!contact) { (phoneErr.hidden ? email : phone).focus(); return; }
      paying = true;
      attempted = true; // from here the bill stays as it is (see billLocked)
      syncLock();
      setBusy(payBtn, true);
      // expectedAmount: the total on the Pay button. The server charges nothing if its own differs.
      const payload = { ...buildPayload(draft, photos, { catalog: config.addOns, expectedAmount: price }), contact };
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
        let payment = null;
        if (base && base.snap === snap && base.status === 'pending') {
          if (!staleOrder(base)) payment = base.payment;
          else {
            // Made at another total (a price changed since), so it is not reopened: the Pay button must
            // state what is charged. If the server has it paid after all (the server also asks Razorpay),
            // finish with it; if it is unpaid, a new order is made at the shown total. Unknown: stop.
            const st = await ownerStatus(base.giftId, base.ownerKey).catch(() => null);
            if (!st) throw new ApiError(0, 'network');
            if (st.status === 'active' && st.url) { finishPaid({ ...base, status: 'active', url: st.url, expiresAt: st.expiresAt }); return; }
          }
        }
        if (!payment) {
          let res;
          try {
            res = await createGift(payload);
          } catch (err) {
            // Refused before anything was stored (a price or the catalog changed, a photo expired, too
            // many tries, payments off): no order exists for this bill, so it may change again.
            if (err instanceof ApiError && [400, 409, 429, 503].includes(err.status)) attempted = false;
            throw err;
          }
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
          theme: { color: '#B8361F' }, // sindoor (spec §2.1)
          modal: {
            confirm_close: true,
            ondismiss: () => {
              if (done) return;
              stopPaying();
              payBtn.disabled = false;
              payBtn.textContent = payLabel();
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
        const code = err instanceof ApiError ? err.code : err && err.message;
        const addOnsRefused = code === 'invalid' && err.data && /^addOns/.test(String(err.data.field || ''));
        // A price or the catalog changed under the open page: show the server's prices (the button
        // stays busy meanwhile). Never retried by itself: they check the new total and press Pay again.
        const repriced = code === 'price_changed' || addOnsRefused ? await refreshPrices() : false;
        stopPaying();
        setBusy(payBtn, false);
        payBtn.disabled = false;
        payBtn.textContent = payLabel();
        syncLock();
        if (code === 'price_changed') toast(repriced ? t('extras.priceChanged') : t('pay.errLoad'), { ms: 6000 });
        else if (code === 'pending') toast(t('pay.errPending'), { ms: 6000 });
        else if (code === 'photo_missing') toast(t('pay.errPhoto'), { ms: 5000 });
        else if (addOnsRefused) toast(t('pay.errAddOns'), { ms: 5000 });
        else if (code === 'payments_unavailable') toast(t('pay.errUnavailable'));
        else if (code === 'rate_limited') toast(t('pay.errRate'));
        else if (code === 'load' || code === 'network' || code === 'timeout') toast(t('pay.errLoad'));
        else toast(t('pay.errGeneric'));
      }
    });
  });
}
