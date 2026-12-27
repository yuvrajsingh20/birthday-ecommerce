/** The mixtape maker's own words: they fit their fields, and they follow the buyer's answers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS, LIMITS, TRACK_HINTS, follow, offer } from '../../public/js/recap/mixtape/copy.js';

const LONG_NAME = 'M'.repeat(LIMITS.name);
const texts = (group) => [
  ...group.moments.flatMap((m) => [m.label, ...m.options]),
  ...group.items,
  ...Object.values(group.letters).flat(),
];

test('every sample letter fits, whatever the name', () => {
  for (const { id } of GROUPS) {
    const { letters } = offer({ group: id, recipient: LONG_NAME });
    assert.deepEqual(letters.map((l) => l.tone), ['Sweet', 'Funny', 'Warm']);
    for (const text of letters.flatMap((l) => l.letters)) {
      assert.ok(text.length <= LIMITS.letter, `${text.length} characters: ${text}`);
      assert.ok(!text.includes('{'), text);
    }
  }
});

test('captions and list items fit their fields', () => {
  assert.equal(TRACK_HINTS.length, LIMITS.roll);
  for (const hint of TRACK_HINTS) assert.ok(hint.length <= LIMITS.track, hint);
  for (const group of GROUPS) {
    assert.equal(group.moments.length, 3);
    assert.equal(group.items.length, 6);
    assert.equal(new Set(group.items).size, 6);
    for (const { options } of group.moments) for (const text of options) assert.ok(text.length <= LIMITS.caption, text);
    for (const text of group.items) assert.ok(text.length <= LIMITS.item, text);
  }
});

test('no promise the shop does not keep, and no long dashes', () => {
  for (const group of GROUPS) for (const text of texts(group)) assert.doesNotMatch(text, /forever|\u2014|\u2013/i);
});

test('our own words follow the group and the name, the buyer\'s own stay', () => {
  const from = offer({ group: 'partner', recipient: 'Anaya' });
  const draft = {
    group: 'partner',
    recipient: 'Anaya',
    moments: [from.moments[0].options[1], 'Our own words', ''],
    letter: from.letters[1].letters[0],
    wishes: [from.items[0], 'See the sea', from.items[5]],
  };
  const to = offer({ group: 'family', recipient: 'Maa' });
  assert.deepEqual(follow(draft, { group: 'family', recipient: 'Maa' }), {
    group: 'family',
    recipient: 'Maa',
    moments: [to.moments[0].options[1], 'Our own words', ''],
    letter: to.letters[1].letters[0],
    wishes: [to.items[0], 'See the sea', to.items[5]],
  });
  assert.equal(follow({ ...draft, letter: 'Hello' }, { recipient: 'Maa' }).letter, 'Hello');
});

test('a name with signs in it is put in as it is', () => {
  assert.match(offer({ group: 'partner', recipient: '$& $1' }).letters[0].letters[0], /^\$& \$1, /);
});
