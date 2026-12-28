/**
 * After payment.
 * openThanks({ order }) -> Promise (resolves when closed)
 *   The small thank-you popup shown right after paying: the gift link (tap to copy), the PIN and
 *   WhatsApp. It is the only thing that opens by itself then.
 * openShare({ order, config, onAnother }) -> Promise (resolves when closed)
 *   The share sheet ("Share options" on the sealed page; a return visit before the link was shared):
 *   the gift link ticket, the PIN, WhatsApp / copy buttons, and a quiet row for the order itself
 *   (invoice, help & refunds, delete).
 *
 * A free order (a ₹0 coupon) has no invoice and no payment: those lines and words are left out.
 *
 * Privacy: the WhatsApp controls are buttons that call window.open(), not <a href="https://wa.me/...">
 * links, because analytics' outbound-click tracking watches links and that URL holds the gift link
 * and the recipient's name. The gift id appears in no other URL except the invoice page's own
 * (same site, which reads the owner key from this browser).
 */
import { h, copyText, vibrate } from '../core/dom.js';
import { t, tIn, getLang } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon, toast, openModal, setBusy } from '../core/ui.js';
import { setOrder, getOrder, isFreeOrder } from '../core/store.js';
import { getConfig, ownerStatus } from '../core/api.js';
import { LINK_DAYS } from '../core/limits.js';
import { deleteGift } from '../core/orders.js';
import { track } from '../core/analytics.js';
import { getOccasion } from '../core/occasion.js';
import { CARDS } from '../core/cards.js';
import { firstName } from './steps.js';
import { pageLink, policyPath, contactLinks, joinDots, richText } from './checkout.js';

/** An invitation opens without a PIN: there is none to show or to miss. */
const hasPin = () => !(CARDS[getOccasion()] && CARDS[getOccasion()].open);

let notSentShown = false;

export function openShare({ order, config, onAnother }) {
  // The stored record is the freshest (shared flag, invoice number, a deletion made earlier).
  const stored = getOrder();
  const rec = stored && stored.giftId === order.giftId ? { ...order, ...stored } : order;
  if (rec.status === 'deleted') return showDeleted({ order: rec, onAnother });
  return new Promise((resolve) => {
    const name = firstName(rec.recipient);
    const days = (config && config.linkExpiryDays) || LINK_DAYS;
    const free = isFreeOrder(rec); // no invoice was made, nothing was paid
    const url = rec.url;
    const pretty = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const until = rec.expiresAt ? formatDate(rec.expiresAt) : '';
    let business = (config && config.business) || null;
    let shared = !!rec.shared;
    let pinCopied = false;

    const markShared = () => {
      if (shared) return;
      shared = true;
      setOrder({ ...(getOrder() || rec), shared: true });
      copyPill.classList.remove('share-pulse');
      if (pinBtn && !pinCopied) pinBtn.classList.add('share-pulse');
    };

    const copyPillLabel = h('span', { text: t('share.tapCopy') });
    const copyPill = h('span', { class: ['share-pill', !shared && 'share-pulse'] }, icon('copy'), copyPillLabel);
    const ticket = h('button', { class: 'share-ticket', type: 'button', attrs: { 'aria-label': t('share.copyLink') } },
      h('span', { class: 'share-label', text: name ? t('share.linkFor', { name }) : t('share.linkFor', { name: '' }) }),
      h('span', { class: 'share-url', text: pretty }),
      copyPill,
      h('span', { class: 'share-stub' },
        h('span', {}, icon('clock'), until ? t('share.openUntil', { date: until }) : t('share.validFor', { days })),
        h('span', {}, icon('heart'), t('share.unlimited'))));

    let pinBtn = null;
    let pinBlock = null;
    if (rec.pin) {
      pinBtn = h('button', { class: 'btn btn-secondary', type: 'button', text: t('share.copyPin') });
      pinBlock = h('div', {},
        h('div', { class: 'share-pin' },
          h('div', {}, h('span', { class: 'share-label', text: name ? t('share.pinFor', { name }) : t('share.pinFor', { name: '' }) }), h('span', { class: 'share-pin-value', text: rec.pin })),
          pinBtn),
        h('p', { class: 'share-note', text: t('share.pinNote', { name: name || '' }) }));
      pinBtn.addEventListener('click', async () => {
        const ok = await copyText(rec.pin);
        pinCopied = true;
        pinBtn.classList.remove('share-pulse');
        pinBtn.textContent = ok ? t('share.pinCopied') : rec.pin;
        audio.sfx('tap');
        setTimeout(() => { pinBtn.textContent = t('share.copyPin'); }, 2200);
      });
    } else if (hasPin()) {
      pinBlock = h('p', { class: 'share-note', text: t(free ? 'share.pinUnknownFree' : 'share.pinUnknown') });
    }

    const wa = h('button', { class: 'btn btn-wa btn-block', type: 'button' }, icon('whatsapp'), h('span', { text: t('share.whatsapp') }));
    const copyBtn = h('button', { class: 'btn btn-outline btn-block', type: 'button' }, icon('link', 'btn-icon'), h('span', { text: t('share.copyLink') }));
    const watch = h('a', { class: 'btn btn-ghost btn-block', attrs: { href: url, target: '_blank', rel: 'noopener' } }, icon('eye', 'btn-icon'), h('span', { text: t('share.watch') }));
    const another = h('button', { class: 'btn btn-link share-another', type: 'button' }, t('share.another'));

    /* ---------- the order itself: support, invoice, help & refunds, delete, references */
    const support = h('p', { class: 'share-support' });
    const help = pageLink(policyPath(business, 'contact'), t(free ? 'share.helpFree' : 'share.help'), 'share-tool');
    const paintSupport = () => {
      // Email / WhatsApp only when the business set them; "Help & refunds" is always there.
      const links = contactLinks(business);
      support.replaceChildren(...(links.length ? richText('share.support', { contacts: joinDots(links) }) : []));
      support.hidden = !links.length;
      help.setAttribute('href', policyPath(business, 'contact'));
    };
    paintSupport();
    if (!business) getConfig().then((c) => { business = c.business || null; paintSupport(); }, () => {});

    const invoiceLink = free ? null : h('a', { class: 'share-tool', text: t('share.invoice'), attrs: { href: invoiceHref(rec.giftId), target: '_blank', rel: 'noopener' } });
    const delBtn = h('button', { class: 'share-tool', type: 'button', text: t('share.delete') });
    const refs = h('p', { class: 'share-ref' });
    // A Razorpay order id (order_...) is what support can look up. Demo ids embed the gift id: never shown.
    const orderId = rec.payment && /^order_[A-Za-z0-9]+$/.test(rec.payment.orderId || '') ? rec.payment.orderId : '';
    let invoiceNo = rec.invoiceNo || '';
    const paintRefs = () => {
      const parts = [];
      if (orderId) parts.push(t('share.orderRef', { id: orderId }));
      if (invoiceNo && !free) parts.push(t('share.invoiceNo', { n: invoiceNo }));
      refs.textContent = parts.join(' · ');
      refs.hidden = !parts.length;
    };
    paintRefs();
    if (!invoiceNo && rec.ownerKey && !free) {
      // Confirmed by a reload or the webhook: the number wasn't stored with the order yet.
      ownerStatus(rec.giftId, rec.ownerKey).then((st) => {
        if (!st || !st.invoiceNo) return;
        invoiceNo = st.invoiceNo;
        const cur = getOrder();
        if (cur && cur.giftId === rec.giftId) setOrder({ ...cur, invoiceNo });
        paintRefs();
      }, () => {});
    }
    const sep = () => h('span', { class: 'share-sep', text: '·', attrs: { 'aria-hidden': 'true' } });
    const tools = h('div', { class: 'share-tools' },
      support,
      h('div', { class: 'share-tools-row' }, invoiceLink, invoiceLink ? sep() : null, help, sep(), delBtn),
      refs);

    const content = h('div', {},
      h('h2', { class: 'share-h', text: name ? t('share.heading', { name }) : t('share.headingAnon') }),
      ticket,
      pinBlock,
      h('p', { class: 'share-save' }, icon('bulb'), h('span', { text: t('share.saveNow') })),
      h('div', { class: 'share-actions' }, wa, copyBtn, watch),
      h('p', { class: 'share-sealed', text: t('share.sealed') }),
      h('div', { style: { textAlign: 'center' } }, another),
      tools);

    async function copyLink(btnLabel) {
      const ok = await copyText(url);
      audio.sfx('tap');
      vibrate(10);
      if (ok) {
        track('birthday_link_shared', { method: 'copy' });
        toast(t('share.toastCopied'));
        if (btnLabel) {
          btnLabel.textContent = t('share.linkCopied');
          setTimeout(() => { btnLabel.textContent = t('share.copyLink'); }, 2200);
        }
        copyPillLabel.textContent = t('share.copied');
        setTimeout(() => { copyPillLabel.textContent = t('share.tapCopy'); }, 2200);
        markShared();
      } else toast(t('share.copyFail'));
    }

    ticket.addEventListener('click', () => {
      const sel = window.getSelection && String(window.getSelection());
      if (sel && sel.length > 3) return;
      copyLink();
    });
    copyBtn.addEventListener('click', () => copyLink(copyBtn.querySelector('span')));
    wa.addEventListener('click', () => { audio.sfx('tap'); openWhatsApp(rec, url); markShared(); });
    another.addEventListener('click', () => {
      if (!window.confirm(t(free ? 'share.anotherConfirmFree' : 'share.anotherConfirm'))) return;
      closing = true;
      modal.close('another');
      if (onAnother) onAnother();
    });

    /* ---------- delete: a confirmation inside the sheet (a second dialog on top would share Escape) */
    const delNo = h('button', { class: 'btn btn-secondary btn-block', type: 'button', text: t('share.deleteNo') });
    const delYes = h('button', { class: 'btn btn-block share-del-yes', type: 'button', text: t('share.deleteYes') });
    const delErr = h('p', { class: 'share-del-err', attrs: { role: 'alert' } });
    delErr.hidden = true;
    const delView = h('div', { class: 'share-del' },
      h('h2', { class: 'share-h', text: t('share.deleteTitle') }),
      h('p', { class: 'share-del-text', text: t(free ? 'share.deleteTextFree' : 'share.deleteText') }),
      delErr,
      h('div', { class: 'share-del-actions' }, delYes, delNo));

    delBtn.addEventListener('click', () => {
      audio.sfx('tap');
      closing = true; // closing from here is a decision, not a forgotten share: no "not sent" reminder
      delErr.hidden = true;
      content.replaceWith(delView);
      modal.modal.setAttribute('aria-label', t('share.deleteTitle'));
      delNo.focus({ preventScroll: true });
    });
    delNo.addEventListener('click', () => {
      closing = false;
      delView.replaceWith(content);
      modal.modal.setAttribute('aria-label', t('share.headingAnon'));
      delBtn.focus({ preventScroll: true });
    });
    delYes.addEventListener('click', async () => {
      setBusy(delYes, true);
      delNo.disabled = true;
      delErr.hidden = true;
      try {
        const res = await deleteGift(rec.giftId, rec.ownerKey);
        const cur = getOrder();
        const base = cur && cur.giftId === rec.giftId ? cur : rec;
        // Keep the gift id and owner key (the invoice needs them); the PIN is of no use any more.
        const { pin, confirmBody, ...rest } = base;
        void pin;
        void confirmBody;
        const next = { ...rest, status: 'deleted', invoiceNo: (res && res.invoiceNo) || invoiceNo || null };
        setOrder(next);
        toast(t('share.deletedToast'));
        modal.close('deleted');
        showDeleted({ order: next, onAnother });
      } catch (err) {
        setBusy(delYes, false);
        delNo.disabled = false;
        delErr.textContent = err && (err.status === 403 || err.status === 404) ? t(free ? 'share.deleteDeniedFree' : 'share.deleteDenied') : t('share.deleteFailed');
        delErr.hidden = false;
      }
    });

    let closing = false;
    const modal = openModal({
      content,
      className: 'share',
      label: t('share.headingAnon'),
      sheet: true,
      closeLabel: t('pay.close'),
      onClose: (reason) => {
        if (reason === 'another' || reason === 'deleted') { resolve(reason); return; }
        if (!shared && !notSentShown && !closing) {
          notSentShown = true;
          notSent().then(() => resolve('closed'));
          return;
        }
        resolve('closed');
      },
    });

    function notSent() {
      return new Promise((done) => {
        const wa2 = h('button', { class: 'btn btn-wa btn-block', type: 'button' }, icon('whatsapp'), h('span', { text: t('share.whatsapp') }));
        const copy2 = h('button', { class: 'btn btn-outline btn-block', type: 'button', text: t('share.copyLink') });
        const later = h('button', { class: 'btn btn-ghost btn-block', type: 'button', text: t('share.later') });
        const m = openModal({
          className: 'notsent',
          sheet: true,
          label: t('share.notSentTitleAnon'),
          closeLabel: t('pay.close'),
          content: h('div', {},
            h('span', { class: 'notsent-icon' }, icon('link')),
            h('h3', { class: 'notsent-title', text: name ? t('share.notSentTitle', { name }) : t('share.notSentTitleAnon') }),
            h('p', { class: 'notsent-sub', text: t('share.notSentSub') }),
            h('div', { class: 'notsent-actions' }, wa2, copy2, later)),
          onClose: () => done(),
        });
        wa2.addEventListener('click', () => { openWhatsApp(rec, url); markShared(); setTimeout(() => m.close(), 300); });
        copy2.addEventListener('click', async () => { await copyLink(); m.close(); });
        later.addEventListener('click', () => m.close());
      });
    }
  });
}

/**
 * Right after payment: thank you, the link (tap to copy), the PIN, WhatsApp, Done. It stays open
 * after WhatsApp, so the PIN is still there when they come back. Done, ✕, Esc and a tap outside
 * just close it, with no "not sent" reminder. The sealed page behind keeps "Share options" for the
 * full sheet (invoice, help & refunds, delete).
 */
export function openThanks({ order }) {
  const stored = getOrder();
  const rec = stored && stored.giftId === order.giftId ? { ...order, ...stored } : order;
  return new Promise((resolve) => {
    const name = firstName(rec.recipient);
    const url = rec.url;
    const pretty = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    let shared = !!rec.shared;
    // Copied or sent from here counts as shared, as in the share sheet: a return visit won't reopen it.
    const markShared = () => {
      if (shared) return;
      shared = true;
      const cur = getOrder();
      setOrder({ ...(cur && cur.giftId === rec.giftId ? cur : rec), shared: true });
    };

    // Focus starts on the title (not the link button), so screen readers begin with the thank-you.
    const title = h('h2', { class: 'thanks-title', text: t('thanks.title'), attrs: { tabindex: '-1', autofocus: true } });
    const copyMark = h('span', { class: 'thanks-copy', attrs: { 'aria-hidden': 'true' } }, icon('copy'));
    const linkBtn = h('button', { class: 'thanks-link', type: 'button', attrs: { 'aria-label': `${t('share.copyLink')}: ${pretty}` } },
      h('span', { class: 'thanks-url', text: pretty }),
      copyMark);
    const pinLine = rec.pin
      ? h('p', { class: 'thanks-pin' }, richText(name ? 'thanks.pin' : 'thanks.pinAnon', { pin: h('strong', { text: rec.pin }), name }))
      : null;
    const wa = h('button', { class: 'btn btn-wa btn-block', type: 'button' }, icon('whatsapp'), h('span', { text: t('share.whatsapp') }));
    const done = h('button', { class: 'btn btn-secondary btn-block thanks-done', type: 'button', text: t('thanks.done') });

    const content = h('div', {},
      h('div', { class: 'thanks-emoji', text: '💛', attrs: { 'aria-hidden': 'true' } }),
      title,
      h('p', { class: 'thanks-sub', text: t(isFreeOrder(rec) ? 'thanks.subFree' : 'thanks.sub') }),
      linkBtn,
      pinLine,
      h('div', { class: 'thanks-actions' }, wa, done));

    let copiedTimer = 0;
    // Always copies: a click on the URL selects all of it (user-select: all), so a selection here
    // never means "only part of it". The selection is kept only if copying fails (copy by hand).
    linkBtn.addEventListener('click', async () => {
      const ok = await copyText(url);
      audio.sfx('tap');
      vibrate(10);
      if (!ok) { toast(t('share.copyFail')); return; }
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
      track('birthday_link_shared', { method: 'copy' });
      toast(t('share.toastCopied'));
      markShared();
      linkBtn.classList.add('is-copied');
      copyMark.replaceChildren(icon('check'));
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        linkBtn.classList.remove('is-copied');
        copyMark.replaceChildren(icon('copy'));
      }, 2200);
    });
    wa.addEventListener('click', () => { audio.sfx('tap'); openWhatsApp(rec, url); markShared(); });

    const m = openModal({
      content,
      className: 'thanks',
      sheet: false,
      label: t('thanks.title'),
      closeLabel: t('pay.close'),
      onClose: () => { clearTimeout(copiedTimer); resolve('closed'); },
    });
    done.addEventListener('click', () => m.close('done'));
  });
}

/** After "Delete this gift": the invoice is still there (none for a free order); or start a new gift. */
function showDeleted({ order, onAnother }) {
  return new Promise((resolve) => {
    const free = isFreeOrder(order);
    const view = free ? null : h('a', { class: 'btn btn-secondary btn-block', text: t('share.viewInvoice'), attrs: { href: invoiceHref(order.giftId), target: '_blank', rel: 'noopener' } });
    const another = h('button', { class: 'btn btn-primary btn-block', type: 'button', text: t('share.makeAnother') });
    const m = openModal({
      className: 'notsent',
      sheet: true,
      label: t('share.deletedTitle'),
      closeLabel: t('pay.close'),
      content: h('div', {},
        h('span', { class: 'notsent-icon' }, icon('check')),
        h('h3', { class: 'notsent-title', text: t('share.deletedTitle') }),
        h('p', { class: 'notsent-sub', text: t(free ? 'share.deletedTextFree' : 'share.deletedText') }),
        h('div', { class: 'notsent-actions' }, view, another)),
      onClose: (r) => resolve(r === 'another' ? 'another' : 'closed'),
    });
    another.addEventListener('click', () => {
      m.close('another');
      if (onAnother) onAnother();
    });
  });
}

/** Same-site invoice page; it reads the owner key from this browser, never from the URL. */
function invoiceHref(giftId) {
  return `/invoice.html?gift=${encodeURIComponent(giftId)}&lang=${getLang()}`;
}

/** "4 Mar 2027" / "4 मार्च 2027", in India time. */
function formatDate(ms) {
  try {
    return new Intl.DateTimeFormat(getLang() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(ms));
  } catch {
    return '';
  }
}

function openWhatsApp(order, url) {
  track('birthday_link_shared', { method: 'whatsapp' });
  window.open(waLink(order, url), '_blank', 'noopener');
}

function waLink(order, url) {
  const lang = order.lang === 'hi' ? 'hi' : 'en';
  const name = firstName(order.recipient);
  let msg = tIn(lang, 'share.waMsg', { name, url });
  if (order.pin) msg += tIn(lang, 'share.waPin');
  return `https://wa.me/?text=${encodeURIComponent(msg)}`;
}
