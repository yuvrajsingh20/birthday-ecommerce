/**
 * Owner analytics aggregates: India-time ranges, conversion window, capture gaps, and no personal data.
 * node --test tests/unit/admin-analytics.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAnalytics, istDay, parseAnalyticsQuery } from '../../server/admin-analytics.js';

const IST = 330 * 60 * 1000;
/** 26 Dec 2026, 21:00 IST. */
const NOW = Date.UTC(2026, 11, 26, 15, 30, 0);

function istMs(day, hour = 12, minute = 0) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hour, minute) - IST;
}

function gift(over = {}) {
  const createdAt = over.createdAt ?? istMs('2026-12-26', 19);
  const paid = over.paid !== false && over.status !== 'pending';
  return {
    id: over.id || 'giftabc123',
    status: over.status || (paid ? 'active' : 'pending'),
    createdAt,
    activatedAt: paid ? (over.activatedAt ?? createdAt + 60_000) : undefined,
    firstOpenedAt: over.firstOpenedAt,
    lang: over.lang || 'en',
    occasion: over.occasion,
    content: over.content === undefined ? { recipient: 'Asha', sender: 'Riya', letter: 'secret letter', photos: [] } : over.content,
    contact: over.contact === undefined ? { phone: '9876543210', email: 'buyer@example.com' } : over.contact,
    hint: 'hint',
    pin: { sealed: 'v1.secret' },
    analytics: over.analytics === undefined ? { type: 'campaign', source: 'ig', medium: 'paid', campaign: 'xmas-reels', landing: '/birthday' } : over.analytics,
    payment: {
      provider: over.provider || 'razorpay',
      amount: over.amount ?? 14900,
      paymentId: paid && over.provider !== 'free' ? (over.paymentId || 'pay_123') : undefined,
      paidAt: paid ? (over.paidAt ?? createdAt + 60_000) : undefined,
      captured: paid && over.provider !== 'free',
      method: over.method || (over.provider === 'free' ? 'coupon' : 'upi'),
      offer: over.offer,
      coupon: over.coupon,
      refunds: over.refunds,
    },
  };
}

test('India-time day rolls at 00:00 IST, not at UTC midnight', () => {
  assert.equal(istDay(Date.UTC(2026, 11, 25, 18, 29, 0)), '2026-12-25');
  assert.equal(istDay(Date.UTC(2026, 11, 25, 18, 30, 0)), '2026-12-26');
});

test('query parsing accepts the admin ranges and rejects a bad day', () => {
  assert.deepEqual(parseAnalyticsQuery(new URLSearchParams('range=week')), { range: 'week', day: '' });
  assert.equal(parseAnalyticsQuery(new URLSearchParams('range=day&day=2026-02-31')).error, 'bad_day');
  assert.equal(parseAnalyticsQuery(new URLSearchParams('range=nope')).error, 'bad_range');
});

test('demo gifts stay out, free coupons count as orders with ₹0 revenue', () => {
  const report = buildAnalytics([
    gift({ id: 'demo1', provider: 'demo', paymentId: 'demo' }),
    gift({ id: 'paid1', amount: 14900 }),
    gift({ id: 'free1', provider: 'free', amount: 0, coupon: { code: 'HEYJIYA', kind: 'free' } }),
  ], { now: NOW, range: 'all' });
  assert.equal(report.sales.paid, 1);
  assert.equal(report.sales.free, 1);
  assert.equal(report.sales.revenueInr, 149);
  assert.equal(report.sales.aovInr, 149);
});

test('today uses the India payment day, and a late payment counts on the paid day', () => {
  const report = buildAnalytics([
    gift({ id: 'late', createdAt: istMs('2026-12-25', 23, 10), paidAt: istMs('2026-12-26', 0, 20), activatedAt: istMs('2026-12-26', 0, 20) }),
    gift({ id: 'yday', createdAt: istMs('2026-12-25', 20), paidAt: istMs('2026-12-25', 20, 5), activatedAt: istMs('2026-12-25', 20, 5) }),
  ], { now: NOW, range: 'today' });
  assert.equal(report.sales.paid, 1);
  assert.equal(report.sales.latePay, 1);
});

test('all-time conversion only uses the days unpaid checkouts are still kept', () => {
  const report = buildAnalytics([
    gift({ id: 'oldpaid', createdAt: istMs('2026-12-06', 18), paidAt: istMs('2026-12-06', 18, 2), activatedAt: istMs('2026-12-06', 18, 2) }),
    gift({ id: 'newpaid', createdAt: istMs('2026-12-24', 18), paidAt: istMs('2026-12-24', 18, 2), activatedAt: istMs('2026-12-24', 18, 2) }),
    gift({ id: 'abandon', status: 'pending', paid: false, createdAt: istMs('2026-12-25', 21), contact: { phone: '', email: '' } }),
  ], { now: NOW, range: 'all', pendingTtlMs: 7 * 24 * 3600 * 1000 });
  assert.equal(report.sales.paid, 2);
  assert.equal(report.conversion.clipped, true);
  assert.equal(report.conversion.from, '2026-12-20');
  assert.equal(report.conversion.started, 2);
  assert.equal(report.conversion.converted, 1);
  assert.equal(report.conversion.abandoned, 1);
  assert.equal(report.conversion.abandonedNoContact, 1);
  assert.equal(report.conversion.rate, 50);
});

test('purged contact still counts the sale and drops out of phone rates', () => {
  const report = buildAnalytics([
    gift({ id: 'live', contact: { phone: '9876543210', email: '' } }),
    gift({ id: 'gone', contact: null, content: null }),
  ], { now: NOW, range: 'today' });
  assert.equal(report.sales.paid, 2);
  assert.equal(report.capture.contactGone, 1);
  assert.equal(report.capture.phone, 1);
  assert.equal(report.capture.phoneRate, 100);
  assert.equal(report.buyers.ordersWithoutBuyerKey, 1);
});

test('repeat buyers match on phone, and the report never carries contact or gift text', () => {
  const report = buildAnalytics([
    gift({ id: 'a', contact: { phone: '9876543210', email: 'one@example.com' } }),
    gift({ id: 'b', contact: { phone: '+91 98765 43210', email: '' } }),
    gift({ id: 'c', contact: { phone: '', email: 'two@example.com' } }),
  ], { now: NOW, range: 'today' });
  assert.equal(report.buyers.unique, 2);
  assert.equal(report.buyers.repeat, 1);
  const blob = JSON.stringify(report);
  for (const secret of ['9876543210', 'one@example.com', 'two@example.com', 'Asha', 'secret letter', 'giftabc123', 'v1.secret', '/g/']) {
    assert.equal(blob.includes(secret), false, secret);
  }
});

test('missing attribution, Meta preview traffic and ₹1 orders are flagged', () => {
  const report = buildAnalytics([
    gift({ id: 'old', analytics: null, amount: 9900 }),
    gift({ id: 'preview', analytics: { type: 'referral', source: 'eventsmanager.facebook.com', landing: '/birthday' } }),
    gift({ id: 'rupee', amount: 100, coupon: { code: 'SELF', kind: 'flat' } }),
    ...Array.from({ length: 8 }, (_, i) => gift({ id: `p${i}`, contact: { phone: '', email: '' } })),
  ], { now: NOW, range: 'today' });
  assert.equal(report.capture.missingAttribution, 1);
  assert.equal(report.capture.testOrders >= 2, true);
  assert.equal(report.capture.lowAmount, 1);
  assert.equal(report.plays.some((p) => /test-looking/i.test(p.title)), true);
  assert.equal(report.plays.some((p) => /phone or email/i.test(p.title)), true);
});

test('refunds reduce net revenue, and an active unopened gift is counted', () => {
  const report = buildAnalytics([
    gift({ id: 'open', firstOpenedAt: NOW, refunds: [{ status: 'processed', amount: 14900 }] }),
    gift({ id: 'closed' }),
  ], { now: NOW, range: 'today' });
  assert.equal(report.sales.revenueInr, 298);
  assert.equal(report.sales.refundedInr, 149);
  assert.equal(report.sales.netInr, 149);
  assert.equal(report.sales.opened, 1);
  assert.equal(report.sales.unopenedActive, 1);
});

test('a small sample warns before it recommends a spend change', () => {
  const report = buildAnalytics([gift({ id: 'one' })], { now: NOW, range: 'today' });
  assert.equal(report.plays[0].title, 'Small sample');
});

test('hour buckets follow India time', () => {
  const report = buildAnalytics([
    gift({ id: 'night', paidAt: istMs('2026-12-26', 23, 5), activatedAt: istMs('2026-12-26', 23, 5), createdAt: istMs('2026-12-26', 23) }),
  ], { now: NOW, range: 'today' });
  const hour = report.breakdowns.hour.find((h) => h.key === '23');
  assert.equal(hour.count, 1);
  assert.equal(hour.label, '11 pm');
});
