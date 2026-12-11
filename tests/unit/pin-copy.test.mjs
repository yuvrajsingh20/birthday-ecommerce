/**
 * The sealed PIN copy the owner admin reads back (server/security.js sealPin / openPin).
 * node --test tests/unit/pin-copy.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sealPin, openPin } from '../../server/security.js';

const SECRET = 'admin-session-secret';
const GIFT = 'GiftAbc123';

test('round-trips 4- and 6-digit PINs, keeping leading zeros', () => {
  for (const pin of ['1357', '0007', '024680', '999999']) {
    const sealed = sealPin(pin, SECRET, GIFT);
    assert.match(sealed, /^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]+$/);
    assert.equal(openPin(sealed, SECRET, GIFT), pin);
  }
});

test('every seal is different (random IV)', () => {
  assert.notEqual(sealPin('1357', SECRET, GIFT), sealPin('1357', SECRET, GIFT));
});

test('opens nothing with another secret, for another gift, after tampering, or from junk', () => {
  const sealed = sealPin('1357', SECRET, GIFT);
  assert.equal(openPin(sealed, 'another-secret', GIFT), null, 'a changed secret');
  assert.equal(openPin(sealed, SECRET, 'OtherGift99'), null, 'a copy moved to another gift');
  const parts = sealed.split('.');
  const ct = Buffer.from(parts[3], 'base64url');
  ct[0] ^= 1;
  assert.equal(openPin([parts[0], parts[1], parts[2], ct.toString('base64url')].join('.'), SECRET, GIFT), null, 'a flipped bit');
  for (const junk of [null, undefined, '', 'v1', 'v1.a.b.c', `v2.${parts.slice(1).join('.')}`, 42, {}]) {
    assert.equal(openPin(junk, SECRET, GIFT), null, `junk: ${String(junk)}`);
  }
  assert.equal(openPin(sealed, '', GIFT), null, 'no secret');
  assert.equal(openPin(sealed, SECRET, ''), null, 'no gift id');
});

test('seals only a 4-6 digit PIN, and only with a secret and a gift id', () => {
  assert.equal(sealPin('1357', '', GIFT), null);
  assert.equal(sealPin('1357', SECRET, ''), null);
  for (const bad of ['', '123', '1234567', '12a4', ' 1234', null, undefined]) assert.equal(sealPin(bad, SECRET, GIFT), null, `pin: ${String(bad)}`);
});
