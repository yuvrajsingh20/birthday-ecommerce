/**
 * Coupon rules that must never drift: the browser shows the price the server will charge (both
 * priceFor implementations agree on every combination), codes normalise the same way, and "ends on"
 * dates mean the whole day in India.
 * node --test tests/unit/coupon-pricing.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as server from '../../server/coupons.js';
import * as browser from '../../public/js/core/pricing.js';

/** The rules written out once more, independently: lower price wins, tie -> coupon, flat never below ₹1. */
function reference({ priceInr, exitOffInr, exit, coupon }) {
  const exitPrice = exit && exitOffInr > 0 && exitOffInr < priceInr ? priceInr - exitOffInr : priceInr;
  if (coupon) {
    const couponPrice = coupon.kind === 'free' ? 0 : Math.max(1, priceInr - coupon.amountInr);
    if (couponPrice <= exitPrice) return { amountInr: couponPrice, applied: 'coupon' };
  }
  return { amountInr: exitPrice, applied: exitPrice < priceInr ? 'exit' : null };
}

test('server and browser charge the same price for every coupon and comeback-offer combination', () => {
  const coupons = [null, { code: 'FREE1', kind: 'free', amountInr: 0 }];
  for (const amountInr of [1, 5, 19, 20, 21, 50, 98, 99, 150]) coupons.push({ code: `OFF${amountInr}`, kind: 'flat', amountInr });
  let n = 0;
  for (const priceInr of [1, 2, 49, 99, 199]) {
    for (const exitOffInr of [0, 10, 20, 99, 200]) {
      for (const exit of [false, true]) {
        for (const coupon of coupons) {
          const input = { priceInr, exitOffInr, exit, coupon };
          const s = server.priceFor(input);
          const b = browser.priceFor(input);
          const r = reference(input);
          const label = JSON.stringify(input);
          assert.deepEqual(b, s, `browser and server differ for ${label}`);
          assert.equal(s.amountInr, r.amountInr, label);
          assert.equal(s.applied, r.applied, label);
          assert.equal(s.offInr, priceInr - s.amountInr, label);
          assert.ok(s.amountInr >= 0 && Number.isInteger(s.amountInr), label);
          if (!coupon || coupon.kind !== 'free') assert.ok(s.amountInr >= 1, `only a free coupon reaches ₹0: ${label}`);
          if (s.applied === 'coupon') assert.deepEqual(s.coupon, { code: coupon.code, kind: coupon.kind });
          else assert.equal(s.coupon, null);
          n++;
        }
      }
    }
  }
  assert.ok(n > 500);
});

test('the owner settings examples: ₹99, ₹20 comeback offer', () => {
  const p = (exit, coupon) => server.priceFor({ priceInr: 99, exitOffInr: 20, exit, coupon }).amountInr;
  assert.equal(p(false, null), 99);
  assert.equal(p(true, null), 79);
  assert.equal(p(false, { code: 'WISH20', kind: 'flat', amountInr: 20 }), 79);
  assert.equal(p(true, { code: 'WISH30', kind: 'flat', amountInr: 30 }), 69, 'coupon better than the comeback offer');
  assert.equal(p(true, { code: 'WISH10', kind: 'flat', amountInr: 10 }), 79, 'comeback offer better: kept, never stacked');
  assert.equal(p(true, { code: 'FREEBDAY', kind: 'free', amountInr: 0 }), 0);
});

test('codes are case-insensitive and ignore spaces and dashes', () => {
  assert.equal(server.normalizeCode(' wish-20 '), 'WISH20');
  assert.equal(server.normalizeCode('Diwali 2026'), 'DIWALI2026');
  assert.equal(server.normalizeCode(null), '');
  assert.ok(server.isCode('ABC'));
  assert.ok(server.isCode('A1B2C3D4E5F6G7H8I9J0'));
  for (const bad of ['AB', 'A1B2C3D4E5F6G7H8I9J0K', 'WISH_20', 'WISH!', 'wish20', '']) assert.ok(!server.isCode(bad), bad);
});

test('"ends on" covers that whole day in India time, and impossible dates are refused', () => {
  const end = server.endOfDayIst('2026-12-31');
  assert.equal(end, Date.parse('2027-01-01T00:00:00+05:30'));
  assert.equal(server.endsOnFor(end), '2026-12-31');
  const c = { active: true, maxUses: null, usedCount: 0, expiresAt: end };
  assert.equal(server.couponStatus(c, Date.parse('2026-12-31T23:59:59+05:30')), 'live');
  assert.equal(server.couponStatus(c, Date.parse('2027-01-01T00:00:00+05:30')), 'expired');
  for (const bad of ['2026-02-31', '2026-13-01', '2026-00-10', '31-12-2026', '', null]) assert.equal(server.endOfDayIst(bad), null, String(bad));
  assert.equal(server.endOfDayIst('2028-02-29') !== null, true, 'leap day');
  assert.equal(server.endsOnFor(null), null);
});

test('coupon status: off, then expired, then used up', () => {
  const now = Date.parse('2026-12-13T12:00:00+05:30');
  const base = { active: true, maxUses: 2, usedCount: 2, expiresAt: now - 1 };
  assert.equal(server.couponStatus({ ...base, active: false }, now), 'off');
  assert.equal(server.couponStatus(base, now), 'expired');
  assert.equal(server.couponStatus({ ...base, expiresAt: null }, now), 'used_up');
  assert.equal(server.couponStatus({ ...base, expiresAt: null, usedCount: 3 }, now), 'used_up', 'paid uses can pass the limit');
  assert.equal(server.couponStatus({ ...base, expiresAt: null, maxUses: null }, now), 'live');
  assert.equal(server.publicReason('off'), 'not_found', 'a switched-off code never reveals itself');
  assert.equal(server.publicReason('expired'), 'expired');
  assert.equal(server.publicReason('used_up'), 'used_up');
});
