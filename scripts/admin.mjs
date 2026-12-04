#!/usr/bin/env node
/**
 * Support and compliance tools for the shop owner. Run on the server, from the project folder:
 *
 *   npm run admin -- check                       what still blocks taking real payments (exit 1 if anything)
 *   npm run admin -- show <giftId>               status, payment, refunds, invoice (never the gift's content)
 *   npm run admin -- find <order_…|pay_…|INV/…>  which gift a Razorpay receipt or invoice belongs to
 *   npm run admin -- refund <giftId> --reason "duplicate payment" [--amount 199] [--payment pay_x] [--revoke] --yes
 *   npm run admin -- refund:payment <paymentId> --amount 199 --reason "no gift for this payment" --yes
 *   npm run admin -- refund:sync <giftId>        fetch refund status from Razorpay
 *   npm run admin -- delete <giftId> [--reason "customer request"] --yes
 *   npm run admin -- needs-refund                captured payments that still need a refund (orphans, duplicates)
 *   npm run admin -- reconcile                   activate paid-but-unconfirmed gifts, then list needs-refund
 *   npm run admin -- maintenance                 run the full housekeeping pass now
 *   npm run admin -- invoice <giftId>            print the invoice record
 *   npm run admin -- ledger [--month YYYY-MM] [--type refund_processed]
 *
 * It works on the same files as the running server, safely: every gift change goes through
 * store.updateGift() and the server notices changes written here on its next read.
 * Money-moving and deleting commands do nothing without --yes (they print what they would do).
 */
import { config } from '../server/config.js';
import * as store from '../server/store.js';
import * as orders from '../server/orders.js';
import * as ledger from '../server/ledger.js';
import * as payments from '../server/payments.js';
import { complianceWarnings, missingBusinessFields, OPTIONAL_FIELDS, business } from '../server/business.js';
import { readInvoice } from '../server/invoices.js';

const [cmd, ...rest] = process.argv.slice(2);
const args = { _: [] };
for (let i = 0; i < rest.length; i++) {
  const a = rest[i];
  if (a.startsWith('--')) {
    const key = a.slice(2);
    const next = rest[i + 1];
    if (next !== undefined && !next.startsWith('--')) { args[key] = next; i++; } else args[key] = true;
  } else args._.push(a);
}

const print = (v) => console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 2));
const rupees = (paise) => `₹${(paise / 100).toFixed(2)}`;
function fail(msg, code = 1) {
  console.error(`error: ${msg}`);
  process.exit(code);
}

/** Payment/support view of a gift. Deliberately leaves out names, messages, photos, PIN and contact. */
function summary(g) {
  return {
    id: g.id,
    status: orders.giftStatus(g),
    createdAt: iso(g.createdAt),
    activatedAt: iso(g.activatedAt),
    expiresAt: iso(g.expiresAt),
    firstOpenedAt: iso(g.firstOpenedAt),
    purgedAt: iso(g.purgedAt),
    deletedBy: g.deletedBy || undefined,
    invoiceNo: g.invoiceNo || undefined,
    payment: {
      provider: g.payment.provider,
      amount: rupees(g.payment.amount),
      orderId: g.payment.orderId,
      paymentId: g.payment.paymentId || undefined,
      method: g.payment.method || undefined,
      via: g.payment.via || undefined,
      duplicates: g.payment.duplicates,
      failures: g.payment.failures,
      refunds: g.payment.refunds,
    },
  };
}
const iso = (ms) => (ms ? new Date(ms).toISOString() : undefined);

async function giftOrFail(id) {
  const g = await store.readGiftFile(id);
  if (!g) fail(`no gift with id ${id}`);
  return g;
}

/** Captured payments the ledger flagged as needing a refund, minus those already refunded. */
async function needsRefund() {
  const flagged = new Map();
  for (const month of (await ledger.ledgerMonths()).reverse()) {
    for (const e of await ledger.readLedger({ month })) {
      if (e.status === 'needs_refund' && e.paymentId) flagged.set(e.paymentId, e);
      if ((e.type === 'refund_processed' || e.type === 'refund_pending' || e.type === 'refund_created') && e.paymentId) flagged.delete(e.paymentId);
    }
  }
  return [...flagged.values()].map((e) => ({ type: e.type, at: e.at, giftId: e.giftId, orderId: e.orderId, paymentId: e.paymentId, amount: e.amount != null ? rupees(e.amount) : undefined, note: e.note }));
}

const COMMANDS = {
  async check() {
    const warnings = complianceWarnings();
    print(`Razorpay readiness (${config.isProd ? 'production' : 'NODE_ENV=' + (process.env.NODE_ENV || 'development')}): payments=${payments.provider()}`);
    if (!warnings.length) print('OK: nothing in the configuration blocks going live.');
    for (const w of warnings) print(`BLOCKED  ${w}`);
    const optional = OPTIONAL_FIELDS.filter(([key]) => !business[key]).map(([, env, label]) => `optional ${env}: ${label}`);
    for (const o of optional) print(`note     ${o}`);
    print('\nNot checkable from here (owner): Razorpay KYC and website approval, live webhook in the Dashboard (events: payment.captured, order.paid, payment.failed, refund.created, refund.processed, refund.failed), HTTPS certificate, licences for music/video/images, legal review of the policy pages.');
    process.exitCode = warnings.length || missingBusinessFields().length ? 1 : 0;
  },

  async show() {
    print(summary(await giftOrFail(args._[0] || fail('usage: show <giftId>'))));
  },

  /** A customer quotes the order or payment id from Razorpay's receipt, or an invoice number. */
  async find() {
    const ref = args._[0] || fail('usage: find <order_… | pay_… | INV/2627/000001>');
    let id = null;
    if (/^order_/.test(ref) || /^demo_/.test(ref)) id = await store.giftIdForOrder(ref);
    else if (/^pay_/.test(ref)) id = await store.giftIdForPayment(ref);
    else { const inv = await readInvoice(ref); id = inv && inv.giftId; }
    if (!id) fail(`nothing found for ${ref}`);
    print(summary(await giftOrFail(id)));
  },

  async refund() {
    const id = args._[0] || fail('usage: refund <giftId> --reason "…" [--amount <inr>] [--payment <paymentId>] [--revoke] --yes');
    if (!args.reason || args.reason === true) fail('--reason "<why>" is required (it is stored with the refund)');
    const g = await giftOrFail(id);
    const pid = args.payment || g.payment.paymentId;
    const plan = { gift: id, payment: pid, amount: args.amount ? `₹${args.amount}` : `the rest of ${rupees(g.payment.amount)}`, reason: args.reason, revokeLink: Boolean(args.revoke) };
    if (!args.yes) { print({ dryRun: true, wouldRefund: plan, hint: 'add --yes to do it' }); return; }
    const refund = await orders.requestRefund(id, { amountInr: args.amount, paymentId: args.payment, reason: args.reason, revoke: Boolean(args.revoke) });
    print({ refunded: refund, note: 'Razorpay refunds to the original payment method; normal refunds usually reach the customer in 5-7 working days.' });
  },

  async 'refund:payment'() {
    const pid = args._[0] || fail('usage: refund:payment <paymentId> --amount <inr> --reason "…" --yes');
    if (!args.reason || args.reason === true) fail('--reason "<why>" is required');
    const amount = Math.round(Number(args.amount) * 100);
    if (!Number.isInteger(amount) || amount <= 0) fail('--amount <inr> is required');
    if (!args.yes) { print({ dryRun: true, wouldRefund: { payment: pid, amount: rupees(amount), reason: args.reason }, hint: 'add --yes to do it' }); return; }
    await ledger.record('refund_requested', { paymentId: pid, amount, via: 'admin', note: args.reason });
    const r = payments.refundSummary(await payments.createRefund(pid, { amount, receipt: `rf_${pid.slice(-20)}_1`, notes: { reason: String(args.reason).slice(0, 200) } }));
    await orders.recordRefund({ refund: r, via: 'admin', reason: args.reason });
    print({ refunded: r });
  },

  async 'refund:sync'() {
    const id = args._[0] || fail('usage: refund:sync <giftId>');
    await giftOrFail(id);
    print({ refunds: await orders.syncRefunds(id) });
  },

  async delete() {
    const id = args._[0] || fail('usage: delete <giftId> [--reason "…"] --yes');
    const g = await giftOrFail(id);
    if (!args.yes) { print({ dryRun: true, wouldDelete: { gift: id, status: orders.giftStatus(g), keeps: 'payment record and invoice' }, hint: 'add --yes to do it' }); return; }
    const after = await orders.purgeGift(id, { by: 'support', status: 'deleted', reason: args.reason && args.reason !== true ? args.reason : 'support request' });
    print(summary(after));
  },

  async 'needs-refund'() {
    const list = await needsRefund();
    print(list.length ? list : 'Nothing waiting for a refund.');
  },

  async reconcile() {
    let activated = 0;
    for (const id of await store.listGiftIds()) {
      const g = await store.readGiftFile(id);
      if (!g || g.status !== 'pending') continue;
      const after = await orders.reconcileGift(g, 'admin-reconcile');
      if (after && after.status === 'active') { activated++; print(`activated ${id} (${after.invoiceNo})`); }
    }
    print({ activated, needsRefund: await needsRefund() });
  },

  async maintenance() {
    print(await orders.runMaintenance());
  },

  async invoice() {
    const g = await giftOrFail(args._[0] || fail('usage: invoice <giftId>'));
    print((await orders.invoiceFor(g)) || 'This gift has no invoice (it was never paid).');
  },

  async ledger() {
    const rows = await ledger.readLedger({ month: args.month });
    print(args.type ? rows.filter((r) => r.type === args.type) : rows);
  },
};

const run = COMMANDS[cmd];
if (!run) {
  console.log('Commands: ' + Object.keys(COMMANDS).join(', ') + '\nSee the comment at the top of scripts/admin.mjs for usage.');
  process.exit(cmd ? 1 : 0);
}
run().catch((err) => fail(err.message || String(err)));
