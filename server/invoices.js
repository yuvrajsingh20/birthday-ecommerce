/**
 * Invoices for paid gifts.
 *
 *   DATA_DIR/invoices/<PREFIX>-<FY>/<seq>.json   one immutable record per invoice
 *
 * Numbers look like INV/2627/000001: prefix, Indian financial year (April-March, India time) and a
 * running number. That is at most 16 characters, unique within the financial year, and consecutive
 * (CGST Rules, rule 46(b), for when the business is GST-registered). Demo payments use a separate
 * DEMO series so they never consume real numbers.
 *
 * A number is taken by creating its file exclusively, so two processes (the server and the admin
 * CLI) can never issue the same one. Records are kept after a gift's content is purged: they are
 * accounting records, and they hold no message, photo or recipient data.
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { businessInfo, taxInfo, splitTax, invoiceSettings } from './business.js';

const ROOT_DIR = path.join(config.dataDir, 'invoices');
const IST_OFFSET_MS = 330 * 60 * 1000;
const NUMBER_RE = /^([A-Z0-9]{1,4})\/(\d{4})\/(\d{6})$/;

/** '2627' for any date from 1 April 2026 to 31 March 2027, in India time. */
export function financialYear(ms = Date.now()) {
  const d = new Date(ms + IST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const start = d.getUTCMonth() >= 3 ? y : y - 1; // April = month 3
  return `${String(start).slice(2)}${String(start + 1).slice(2)}`;
}

const seriesDir = (prefix, fy) => path.join(ROOT_DIR, `${prefix}-${fy}`);
const pad = (n) => String(n).padStart(6, '0');

/** Highest number already used in a series (0 when empty). */
async function lastNumber(dir) {
  const names = await fsp.readdir(dir).catch(() => []);
  let max = 0;
  for (const n of names) {
    const m = /^(\d{6})\.json$/.exec(n);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max;
}

/**
 * Issue an invoice for a paid gift and return the record. `gift` must be active with a payment.
 * Callers (orders.activate) make sure this runs once per gift.
 */
export async function issueInvoice(gift, { now = Date.now() } = {}) {
  const demo = gift.payment.provider !== 'razorpay';
  const prefix = demo ? 'DEMO' : invoiceSettings.prefix;
  const fy = financialYear(now);
  const dir = seriesDir(prefix, fy);
  await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
  const record = buildRecord(gift, { now, demo });
  for (let seq = (await lastNumber(dir)) + 1; seq < 1e6; seq++) {
    const file = path.join(dir, `${pad(seq)}.json`);
    let handle;
    try {
      handle = await fsp.open(file, 'wx', 0o600);
    } catch (err) {
      if (err.code === 'EEXIST') continue; // taken a moment ago by another process: try the next one
      throw err;
    }
    try {
      record.number = `${prefix}/${fy}/${pad(seq)}`;
      await handle.writeFile(JSON.stringify(record, null, 1));
    } finally {
      await handle.close();
    }
    return record;
  }
  throw new Error('invoice series full');
}

function buildRecord(gift, { now, demo }) {
  const b = businessInfo();
  const t = taxInfo();
  const total = gift.payment.amount;
  const days = config.linkExpiryDays;
  return {
    v: 1,
    number: '',
    issuedAt: now,
    demo,
    giftId: gift.id,
    orderId: gift.payment.orderId || '',
    paymentId: gift.payment.paymentId || '',
    method: gift.payment.method || '',
    paidAt: gift.payment.paidAt || now,
    gateway: demo ? 'Demo (no money charged)' : 'Razorpay',
    seller: {
      legalName: b.legalName,
      brandName: b.brandName,
      address: b.address,
      email: b.email,
      phone: b.phone,
      gstin: t.registered ? t.gstin : '',
      state: b.state,
    },
    // The buyer as they named themselves in the gift ("from"), and their email only if they gave one.
    buyer: {
      name: (gift.content && gift.content.sender) || '',
      email: (gift.contact && gift.contact.email) || '',
    },
    item: {
      description: `Personalised digital birthday surprise: private link and PIN, valid ${days} days`,
      sac: t.registered ? t.sac : '',
      quantity: 1,
      unitPaise: total,
      amountPaise: total,
    },
    currency: gift.payment.currency || 'INR',
    totalPaise: total,
    tax: splitTax(total),
  };
}

/** Read an invoice by number ('INV/2627/000001'), or null. */
export async function readInvoice(number) {
  const m = NUMBER_RE.exec(String(number || ''));
  if (!m) return null;
  try {
    return JSON.parse(await fsp.readFile(path.join(seriesDir(m[1], m[2]), `${m[3]}.json`), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

/** A clearly marked sample built from the current settings (for the Razorpay review). Not stored. */
export function sampleInvoice(now = Date.now()) {
  const gift = {
    id: 'SAMPLE',
    content: { sender: 'Sample Customer' },
    contact: { email: 'customer@example.com' },
    payment: {
      provider: 'razorpay',
      amount: config.priceInr * 100,
      currency: 'INR',
      orderId: 'order_SAMPLE0000000',
      paymentId: 'pay_SAMPLE00000000',
      method: 'upi',
      paidAt: now,
    },
  };
  return { ...buildRecord(gift, { now, demo: false }), number: 'SAMPLE', sample: true };
}

/**
 * What the buyer (and support) see: the record plus where the payment stands now (refunds).
 * `gift` may be purged; payment and refund data survive purging.
 */
export function invoiceView(record, gift) {
  const refunds = (gift && gift.payment && Array.isArray(gift.payment.refunds) ? gift.payment.refunds : [])
    .filter((r) => r.paymentId === record.paymentId)
    .map((r) => ({ id: r.id, amountPaise: r.amount, status: r.status, createdAt: r.createdAt, processedAt: r.processedAt || null }));
  const refundedPaise = refunds.filter((r) => r.status !== 'failed').reduce((s, r) => s + r.amountPaise, 0);
  const status = refundedPaise <= 0 ? 'paid' : refundedPaise >= record.totalPaise ? 'refunded' : 'partially_refunded';
  return { ...record, payment: { status, refundedPaise, refunds } };
}
