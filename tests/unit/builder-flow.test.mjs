/**
 * The builder's order: five steps, the whole preview, then the PIN, then checkout.
 * node --test tests/unit/builder-flow.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LETTER_STEP, PIN_STEP, hasPin, nextAfter, resumeStep } from '../../public/js/builder/flow.js';

const draft = (over = {}) => ({ recipient: 'Asha', step: 1, pinLength: 4, pin: '', previewed: false, ...over });

test('a new buyer goes: steps 1-5, preview, PIN, checkout', () => {
  const d = draft();
  const visited = [];
  for (let at = 1; at !== 'checkout';) {
    visited.push(at);
    if (at === PIN_STEP) d.pin = '1234';
    at = nextAfter(at, d);
  }
  assert.deepEqual(visited, [1, 2, 3, 4, 5, 'preview', 6]);
});

test('the preview starts straight after the letter, with or without a PIN', () => {
  assert.equal(nextAfter(LETTER_STEP, draft()), 'preview');
  assert.equal(nextAfter(LETTER_STEP, draft({ pin: '1234' })), 'preview');
  assert.equal(nextAfter('preview', draft({ pin: '1234' })), PIN_STEP, 'and the PIN is always shown before paying');
});

test('checkout needs a complete PIN', () => {
  for (const [pinLength, pin, ok] of [[4, '1234', true], [6, '123456', true], [4, '', false], [4, '123', false], [6, '1234', false], [4, '123456', false], [4, '12a4', false], [4, undefined, false]]) {
    assert.equal(hasPin(draft({ pinLength, pin })), ok, `${pinLength}: ${pin}`);
    assert.equal(nextAfter(PIN_STEP, draft({ pinLength, pin })), ok ? 'checkout' : PIN_STEP);
  }
});

test('a saved draft opens on the PIN step only if its preview was watched', () => {
  assert.equal(resumeStep(draft({ step: 3 })), 3);
  assert.equal(resumeStep(draft({ step: 6 })), LETTER_STEP, 'saved by the old builder, which asked for the PIN first');
  assert.equal(resumeStep(draft({ step: 6, pin: '1234' })), LETTER_STEP);
  assert.equal(resumeStep(draft({ step: 6, previewed: true })), PIN_STEP);
  assert.equal(resumeStep(draft({ step: 6, previewed: true, recipient: '' })), 1);
  assert.equal(resumeStep(draft({ step: 'x' })), 1);
});
