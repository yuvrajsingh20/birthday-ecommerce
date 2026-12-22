/**
 * npm run music:christmas (scripts/christmas-music.mjs): its arguments, how it reads ffmpeg's loudness
 * meter and the gain it picks. The ffmpeg run itself is not repeated here (it needs ffmpeg and a file).
 * node --test tests/unit/christmas-music.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { parseArgs, parseLoudness, gainFor, DEFAULT_FILE, DEFAULT_KEEP, TARGET_LUFS } from '../../scripts/christmas-music.mjs';

test('by default it works on public/audio/christmas-main.mp3 and keeps the original outside public/', () => {
  const o = parseArgs([]);
  assert.equal(o.input, DEFAULT_FILE);
  assert.equal(o.out, DEFAULT_FILE);
  assert.ok(DEFAULT_FILE.endsWith(path.join('public', 'audio', 'christmas-main.mp3')));
  assert.ok(!o.keep.includes(`${path.sep}public${path.sep}`), o.keep);
  assert.equal(o.keep, DEFAULT_KEEP);
  assert.equal(o.target, -19);
  assert.equal(TARGET_LUFS, -19, 'the built-in themes are made at -19 LUFS (scripts/make-music.mjs)');
});

test('a downloaded file, --out, --keep, --target and --force', () => {
  const o = parseArgs(['/tmp/x/download.mp3', '--out', '/tmp/x/out.mp3', '--keep', '/tmp/x/k', '--target', '-20', '--force']);
  assert.deepEqual(o, { input: '/tmp/x/download.mp3', out: '/tmp/x/out.mp3', keep: '/tmp/x/k', target: -20, force: true });
  assert.equal(parseArgs(['/tmp/x/download.mp3']).out, DEFAULT_FILE, 'a download is written to the site file');
  assert.throws(() => parseArgs(['--out']), /needs a value/);
  assert.throws(() => parseArgs(['--bogus']), /unknown option/);
  assert.throws(() => parseArgs(['a.mp3', 'b.mp3']), /one input file/);
  assert.throws(() => parseArgs(['--target', 'loud']), /LUFS/);
});

test('it reads the summary of ffmpeg ebur128', () => {
  const stderr = `[Parsed_ebur128_0 @ 0x1] t: 1.2  M: -20.1 S: -21.0 I: -19.9 LUFS
[Parsed_ebur128_0 @ 0x7f] Summary:

  Integrated loudness:
    I:         -10.8 LUFS
    Threshold: -20.9 LUFS

  Loudness range:
    LRA:         0.8 LU

  True peak:
    Peak:       -1.3 dBFS
`;
  assert.deepEqual(parseLoudness(stderr), { lufs: -10.8, truePeak: -1.3 });
  assert.deepEqual(parseLoudness('no summary'), { lufs: null, truePeak: null });
});

test('one static gain toward the target, never more than +9 dB', () => {
  assert.equal(gainFor(-10.8), -8.2);
  assert.equal(gainFor(-40), 9);
  assert.equal(gainFor(null), 0);
  assert.equal(gainFor(-19), 0);
  assert.equal(gainFor(-25, -20), 5);
});
