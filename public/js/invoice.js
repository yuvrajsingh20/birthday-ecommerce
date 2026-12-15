/**
 * Invoice page (/invoice.html).
 *
 *   ?gift=<id>   the buyer's invoice, fetched with the owner key this browser saved at payment
 *                (localStorage bd.order.v1, or bd.order.xmas.v1 for a Christmas gift). The key
 *                never goes into a URL.
 *   ?sample=1    the sample invoice for the Razorpay review, marked SAMPLE.
 *
 * The gift id is the private link token, so it is never displayed: the Razorpay order and payment
 * ids are the references. No analytics on this page.
 */
import { register, t, has, getLang, onLangChange, mountLangSwitch } from './core/i18n.js';
import builderStrings from './i18n/builder.js';
import { h } from './core/dom.js';
import { getInvoice, getSampleInvoice } from './core/orders.js';
import { findOrder } from './core/store.js';

register(builderStrings);

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const giftId = /^[A-Za-z0-9]{8,32}$/.test(params.get('gift') || '') ? params.get('gift') : '';
const sample = params.get('sample') === '1';

/* ------------------------------------------------------------------ rendering helpers */
let view = null; // () => Node; drawn again when the language changes
function show(render) {
  view = render;
  app.replaceChildren(view());
}
onLangChange(() => { if (view) app.replaceChildren(view()); });

function money(paise, currency = 'INR') {
  const n = (Number(paise) || 0) / 100;
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `₹${n.toFixed(2)}`;
  }
}

/** Date in India time, e.g. "4 December 2026" / "4 दिसंबर 2026". */
function day(ms) {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(getLang() === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

const pct = (n) => `${Number((Number(n) || 0).toFixed(2))}`;
const label = (key, fallback) => (has(key) ? t(key) : fallback);
/** A visible marker where the business owner still has to fill something in. */
const missing = () => h('span', { class: 'inv-missing', text: t('inv.placeholder') });
const line = (name, value, cls) => h('div', { class: ['inv-line', cls] }, h('span', { class: 'inv-key', text: name }), h('span', { class: 'inv-val' }, value));

/** A reference that is safe to show: never the gift id (demo order ids embed it). */
function safeRef(inv, v) {
  const s = String(v || '');
  if (!s || /^demo_/i.test(s) || (inv.giftId && s.includes(inv.giftId))) return '';
  return s;
}

function toolbar({ print = false } = {}) {
  const langHost = h('div', { class: 'inv-lang' });
  mountLangSwitch(langHost);
  let btn = null;
  if (print) {
    btn = h('button', { class: 'btn btn-primary inv-print', type: 'button', text: t('inv.print') });
    btn.addEventListener('click', () => window.print());
  }
  return h('div', { class: 'inv-bar' }, langHost, btn);
}

/* ------------------------------------------------------------------ the invoice */
function invoiceView(inv) {
  const s = inv.seller || {};
  const b = inv.buyer || {};
  const item = inv.item || {};
  const cur = inv.currency || 'INR';
  const tx = inv.tax || null;
  const pay = inv.payment || { status: 'paid', refundedPaise: 0, refunds: [] };
  const title = s.gstin ? t('inv.titleTax') : t('inv.title');
  document.title = [title, inv.number].filter(Boolean).join(' ');
  const mark = inv.sample ? t('inv.sampleMark') : inv.demo ? t('inv.demoMark') : '';
  const note = inv.sample ? t('inv.sampleNote') : inv.demo ? t('inv.demoNote') : '';

  const seller = h('div', { class: 'inv-seller' },
    h('p', { class: 'inv-seller-name' }, s.legalName || missing()),
    s.brandName && s.brandName !== s.legalName ? h('p', { text: s.brandName }) : null,
    h('p', { class: 'inv-address' }, s.address || missing()),
    s.email ? h('p', { text: t('inv.email', { v: s.email }) }) : null,
    s.phone ? h('p', { text: t('inv.phone', { v: s.phone }) }) : null,
    s.gstin ? h('p', { text: t('inv.gstin', { v: s.gstin }) }) : null);

  const head = h('header', { class: 'inv-head' },
    h('div', {}, h('h1', { class: 'inv-title', text: title }), seller),
    h('div', { class: 'inv-meta' },
      line(t('inv.number'), inv.number || '—'),
      line(t('inv.date'), day(inv.issuedAt) || '—')));

  const billed = h('section', { class: 'inv-billed' },
    h('h2', { class: 'inv-h', text: t('inv.billedTo') }),
    h('p', { class: 'inv-strong', text: b.name || '—' }),
    b.email ? h('p', { text: b.email }) : null);

  const hasSac = !!item.sac;
  const items = h('div', { class: 'inv-table-wrap' }, h('table', { class: 'inv-items' },
    h('thead', {}, h('tr', {},
      h('th', { attrs: { scope: 'col' }, text: t('inv.description') }),
      hasSac ? h('th', { attrs: { scope: 'col' }, text: t('inv.sac') }) : null,
      h('th', { class: 'num', attrs: { scope: 'col' }, text: t('inv.qty') }),
      h('th', { class: 'num', attrs: { scope: 'col' }, text: t('inv.unitPrice') }),
      h('th', { class: 'num', attrs: { scope: 'col' }, text: t('inv.amount') }))),
    h('tbody', {}, h('tr', {},
      h('td', { text: item.description || '' }),
      hasSac ? h('td', { text: item.sac }) : null,
      h('td', { class: 'num', text: String(item.quantity || 1) }),
      h('td', { class: 'num', text: money(item.unitPaise, cur) }),
      h('td', { class: 'num', text: money(item.amountPaise, cur) })))));

  // GST lines only for a GST-registered seller; otherwise say plainly that none was charged.
  let taxLines;
  if (tx) {
    const split = tx.igstPaise > 0
      ? [line(t('inv.igst', { rate: pct(tx.ratePercent) }), money(tx.igstPaise, cur))]
      : [line(t('inv.cgst', { rate: pct(tx.ratePercent / 2) }), money(tx.cgstPaise, cur)), line(t('inv.sgst', { rate: pct(tx.ratePercent / 2) }), money(tx.sgstPaise, cur))];
    taxLines = [line(t('inv.taxable'), money(tx.taxablePaise, cur)), ...split, line(t('inv.placeOfSupply'), tx.placeOfSupply || missing())];
  } else {
    taxLines = [h('p', { class: 'inv-nogst', text: t('inv.noGst') })];
  }
  const totals = h('section', { class: 'inv-totals' },
    taxLines,
    line(t('inv.total'), money(inv.totalPaise, cur), 'is-total'),
    line(t('inv.currency'), cur));

  const refunds = Array.isArray(pay.refunds) ? pay.refunds : [];
  const payment = h('section', { class: 'inv-pay' },
    line(t('inv.method'), inv.method ? label(`inv.method.${inv.method}`, inv.method) : '—'),
    line(t('inv.paymentId'), safeRef(inv, inv.paymentId) || '—'),
    line(t('inv.orderId'), safeRef(inv, inv.orderId) || '—'),
    line(t('inv.status'), label(`inv.status.${pay.status}`, pay.status || '—')),
    refunds.length ? h('div', { class: 'inv-refunds' },
      h('p', { class: 'inv-key', text: t('inv.refunds') }),
      h('ul', {}, refunds.map((r) => h('li', {},
        h('span', { class: 'inv-ref-id', text: r.id || '' }),
        h('span', { text: money(r.amountPaise, cur) }),
        h('span', { text: label(`inv.refund.${r.status}`, r.status || '') }),
        h('span', { text: day(r.processedAt || r.createdAt) }))))) : null,
    inv.demo ? null : h('p', { class: 'inv-via', text: t('inv.paidVia', { gateway: inv.gateway || 'Razorpay' }) }));

  const foot = h('footer', { class: 'inv-foot' },
    h('p', { text: t('inv.footer') }),
    h('p', {}, s.email ? t('inv.support', { email: s.email }) : [t('inv.support', { email: '' }).trim(), ' ', missing()]));

  const doc = h('article', { class: ['inv', mark && 'is-marked'] },
    mark ? h('div', { class: 'inv-mark', text: mark, attrs: { 'aria-hidden': 'true' } }) : null,
    note ? h('p', { class: 'inv-note', text: note }) : null,
    head,
    billed,
    items,
    h('div', { class: 'inv-sums' }, payment, totals),
    foot);
  return h('div', {}, toolbar({ print: true }), doc);
}

/* ------------------------------------------------------------------ states */
const loadingView = () => {
  document.title = t('inv.docTitle');
  return h('div', {}, toolbar(), h('p', { class: 'inv-msg', text: t('inv.loading') }));
};

function messageView(titleKey, textKey, { retry = false } = {}) {
  return () => {
    document.title = t('inv.docTitle');
    const again = retry ? h('button', { class: 'btn btn-primary', type: 'button', text: t('inv.retry') }) : null;
    if (again) again.addEventListener('click', () => load());
    return h('div', {},
      toolbar(),
      h('section', { class: 'inv inv-box' },
        h('h1', { class: 'inv-title', text: t(titleKey) }),
        h('p', { class: 'inv-box-text', text: t(textKey) }),
        h('div', { class: 'inv-actions' }, again, h('a', { class: 'btn btn-secondary', text: t('inv.contact'), attrs: { href: '/contact' } }))));
  };
}

function errorView(err) {
  if (err && err.code === 'no_invoice') return messageView('inv.notYetTitle', 'inv.errNotYet', { retry: true });
  if (err && (err.status === 403 || err.status === 404)) return messageView('inv.errTitle', 'inv.errOtherBrowser');
  return messageView('inv.errTitle', 'inv.errNetwork', { retry: true });
}

async function load() {
  show(loadingView);
  let inv;
  try {
    if (sample) inv = await getSampleInvoice();
    else {
      const order = giftId ? findOrder(giftId) : null;
      if (!order || !order.ownerKey) {
        show(messageView('inv.errTitle', 'inv.errOtherBrowser'));
        return;
      }
      inv = await getInvoice(giftId, order.ownerKey);
    }
  } catch (err) {
    show(errorView(err));
    return;
  }
  show(() => invoiceView(inv));
}

load();
