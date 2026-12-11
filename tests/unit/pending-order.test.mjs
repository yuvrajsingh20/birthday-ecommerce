/**
 * The builder's choice for a checkout saved in this browser at another price (the price or the
 * comeback offer changed since): public/js/core/pending-order.js. A new Razorpay order is made only
 * when the old one is known to be unpaid or its gift is closed, so nobody is charged twice.
 * node --test tests/unit/pending-order.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staleOrderAction } from '../../public/js/core/pending-order.js';

test('an old order that was paid after all is finished, never charged again', () => {
  assert.equal(staleOrderAction({ status: 'active', url: 'https://example.test/g/Xy7Kp2mQr9' }), 'paid');
  assert.equal(staleOrderAction({ status: 'active', url: null }), 'wait');
});

test('a pending old order is replaced only when Razorpay confirmed it unpaid', () => {
  assert.equal(staleOrderAction({ status: 'pending', orderState: 'unpaid' }), 'replace');
  assert.equal(staleOrderAction({ status: 'pending', orderState: 'unknown' }), 'wait');
  assert.equal(staleOrderAction({ status: 'pending', orderState: null }), 'wait');
  assert.equal(staleOrderAction({ status: 'pending' }), 'wait', 'a server that does not report orderState');
});

test('a closed or deleted old gift is replaced', () => {
  for (const status of ['expired', 'deleted', 'revoked', 'missing']) {
    assert.equal(staleOrderAction({ status }), 'replace', status);
  }
});

test('anything unexpected waits', () => {
  for (const st of [null, undefined, 'pending', 404, {}, { status: 'paid' }, { status: '' }]) {
    assert.equal(staleOrderAction(st), 'wait', JSON.stringify(st));
  }
});
