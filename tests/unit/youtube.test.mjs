/**
 * YouTube links for a yearly recap: only real YouTube watch URLs are kept, and the browser and
 * the server agree (server/youtube.js, public/js/core/youtube.js).
 * node --test tests/unit/youtube.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as server from '../../server/youtube.js';
import * as browser from '../../public/js/core/youtube.js';

const OK = [
  ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['https://youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['http://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
  ['', ''],
];
const BAD = ['javascript:alert(1)', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/short', 'not a url', 'https://youtube.com/watch?v=bad id!!'];

test('the browser and the server keep the same YouTube watch URLs', () => {
  for (const [input, want] of OK) {
    assert.equal(server.youtubeWatchUrl(input), want, input);
    assert.equal(browser.youtubeWatchUrl(input), want, input);
  }
  for (const input of BAD) {
    assert.equal(server.youtubeWatchUrl(input), null, input);
    assert.equal(browser.youtubeWatchUrl(input), null, input);
  }
});
