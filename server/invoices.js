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
 * A number is taken by linking a fully written temp file into its slot (link() fails if the slot is
 * taken), so two processes (the server and the admin CLI) can never issue the same number and a slot
 * is never left half-written. Each gift also claims invoices/by-gift/<giftId>.json, so a retried
 * activation gets the same invoice back instead of a second number. Records are kept after a
 * gift's content is purged: they are accounting records, and they hold no message, photo or
 * recipient data.
 */
import fsp from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';
import { businessInfo, taxInfo, splitTax, invoiceSettings } from './business.js';
import { getPrisma } from './prisma.js';
import { detailsFor } from './occasion.js';
import { isOpen } from './cards.js';
import { linkLife, openDays } from './link-life.js';

const ROOT_DIR = path.join(config.dataDir, 'invoices');
const BY_GIFT_DIR = path.join(ROOT_DIR, 'by-gift');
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

let tmpSeq = 0;
/** Write `data` to a temp file, then link it to `target`. Resolves false if `target` already exists. */
async function createComplete(target, data) {
  const tmp = `${target}.${process.pid}.${Date.now()}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, data, { flag: 'wx', mode: 0o600 });
  try {
    await fsp.link(tmp, target);
    return true;
  } catch (err) {
    if (err.code === 'EEXIST') return false;
    throw err;
  } finally {
    await fsp.rm(tmp, { force: true });
  }
}

const byGiftFile = (giftId) => path.join(BY_GIFT_DIR, `${giftId}.json`);

/** Mark a number we took but won't use as void, so the series shows an honest gap, never a 2nd invoice. */
async function voidSlot(slot, number, now, note) {
  const tmp = `${slot}.void.${process.pid}.${++tmpSeq}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify({ v: 1, number, issuedAt: now, void: true, note }, null, 1), { mode: 0o600 });
  await fsp.rename(tmp, slot);
}

/** The invoice already issued for a gift, or null. */
export async function invoiceForGift(giftId) {
  if (config.useDb) {
    const row = await getPrisma().invoice.findFirst({ where: { giftId, void: false } });
    return row && !row.data?.void ? row.data : null;
  }
  try {
    const { number } = JSON.parse(await fsp.readFile(byGiftFile(giftId), 'utf8'));
    return await readInvoice(number);
  } catch {
    return null;
  }
}

async function issueInvoiceDb(gift, now) {
  const existing = await invoiceForGift(gift.id);
  if (existing) return existing;
  const demo = gift.payment.provider !== 'razorpay';
  const prefix = demo ? 'DEMO' : invoiceSettings.prefix;
  const fy = financialYear(now);
  const record = buildRecord(gift, { now, demo });
  const prisma = getPrisma();
  const prefixFy = `${prefix}/${fy}/`;
  for (let attempt = 0; attempt < 20; attempt++) {
    const latest = await prisma.invoice.findMany({
      where: { number: { startsWith: prefixFy } },
      select: { number: true },
      orderBy: { number: 'desc' },
      take: 1,
    });
    let seq = 1;
    if (latest[0]) {
      const m = NUMBER_RE.exec(latest[0].number);
      if (m) seq = Number(m[3]) + 1;
    }
    record.number = `${prefix}/${fy}/${pad(seq)}`;
    try {
      await prisma.invoice.create({
        data: {
          number: record.number,
          giftId: gift.id,
          data: record,
          issuedAt: BigInt(now),
          void: false,
        },
      });
      return record;
    } catch (err) {
      if (err.code === 'P2002') {
        const again = await invoiceForGift(gift.id);
        if (again) return again;
        continue;
      }
      throw err;
    }
  }
  throw new Error('invoice series full');
}

/**
 * Issue the invoice for a paid gift and return the record, or the one already issued for it (a retry
 * after a failed save, a second process): one gift never gets two invoice numbers.
 */
export async function issueInvoice(gift, { now = Date.now() } = {}) {
  if (config.useDb) return issueInvoiceDb(gift, now);
  const existing = await invoiceForGift(gift.id);
  if (existing) return existing;
  const demo = gift.payment.provider !== 'razorpay';
  const prefix = demo ? 'DEMO' : invoiceSettings.prefix;
  const fy = financialYear(now);
  const dir = seriesDir(prefix, fy);
  await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
  await fsp.mkdir(BY_GIFT_DIR, { recursive: true, mode: 0o700 });
  const record = buildRecord(gift, { now, demo });
  for (let seq = (await lastNumber(dir)) + 1; seq < 1e6; seq++) {
    record.number = `${prefix}/${fy}/${pad(seq)}`;
    // Taken a moment ago by another process: try the next number.
    if (!(await createComplete(path.join(dir, `${pad(seq)}.json`), JSON.stringify(record, null, 1)))) continue;
    const slot = path.join(dir, `${pad(seq)}.json`);
    let claimed;
    try {
      claimed = await createComplete(byGiftFile(gift.id), JSON.stringify({ number: record.number, at: now }));
    } catch (err) {
      // The claim couldn't be written (disk full, permissions): void the number so a later retry,
      // which takes a new number, never leaves two invoices for one sale.
      await voidSlot(slot, record.number, now, `not used: claim write failed (${err.code || err.message})`).catch(() => {});
      throw err;
    }
    if (!claimed) {
      // Another process issued this gift's invoice at the same moment (the per-gift lock normally
      // prevents this): keep theirs and void ours.
      await voidSlot(slot, record.number, now, 'not used: invoice already issued for this sale');
      return (await invoiceForGift(gift.id)) || record;
    }
    return record;
  }
  throw new Error('invoice series full');
}

function buildRecord(gift, { now, demo }) {
  const b = businessInfo();
  const t = taxInfo();
  const total = gift.payment.amount;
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
      description: `${detailsFor(gift).invoiceItem}: private link${isOpen(gift) ? '' : ' and PIN'}, valid ${linkLife(openDays(gift))}`,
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
  if (config.useDb) {
    const row = await getPrisma().invoice.findUnique({ where: { number: String(number) } });
    if (!row || row.void || row.data?.void) return null;
    return row.data;
  }
  try {
    return JSON.parse(await fsp.readFile(path.join(seriesDir(m[1], m[2]), `${m[3]}.json`), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT' || err instanceof SyntaxError) return null;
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
  const sum = (st) => refunds.filter((r) => r.status === st).reduce((s, r) => s + r.amountPaise, 0);
  const refundedPaise = sum('processed'); // money actually returned
  const refundPendingPaise = sum('pending'); // accepted by Razorpay, on its way to the customer
  const total = record.totalPaise;
  const status = refundedPaise >= total ? 'refunded'
    : refundedPaise + refundPendingPaise >= total ? 'refund_initiated'
    : refundedPaise + refundPendingPaise > 0 ? 'partially_refunded'
    : 'paid';
  return { ...record, payment: { status, refundedPaise, refundPendingPaise, refunds } };
}
