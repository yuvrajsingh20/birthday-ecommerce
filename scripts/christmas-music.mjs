#!/usr/bin/env node
/**
 * Gets the Christmas film's soundtrack ready: public/audio/christmas-main.mp3, one track from Mixkit
 * (https://mixkit.co/free-stock-music/tag/christmas/). Check the licence named on that track's page:
 * Mixkit's free music licence allows it inside a commercial product like this film, but not passing the
 * track on as music by itself. The film loops it from the first tap to the finale
 * (public/js/core/audio.js CHRISTMAS_SONG).
 *
 *   npm run music:christmas                         the file already saved at public/audio/christmas-main.mp3
 *   npm run music:christmas -- ~/Downloads/x.mp3     a download: written to public/audio/christmas-main.mp3
 *   options  --out <file>    write there instead of public/audio/christmas-main.mp3
 *            --keep <dir>    where the untouched original is kept (default data/audio-originals/)
 *            --target <lufs> loudness target (default -19, as the built-in themes)
 *            --force         process a file this script has already made
 *
 * 1. Keeps a copy of the untouched original outside public/ (never served, never deployed: data/ is
 *    git-ignored) and prints where.
 * 2. Trims the silence at both ends (below -60 dBFS), so the loop goes round without a gap.
 * 3. Normalises the loudness to the built-in themes' target (scripts/make-music.mjs: -19 LUFS
 *    integrated) with one static gain, a limiter at -1 dBFS and 10 ms fades at the two cuts.
 * 4. Encodes MP3 (128 kbps, 44.1 kHz, stereo, like the themes) to a temporary file next to the output
 *    and renames it into place: the site never serves half a file.
 * 5. Writes the result into public/audio/manifest.json (only when the output is in public/audio).
 *
 * Needs ffmpeg and ffprobe (with libmp3lame) on PATH, or FFMPEG / FFPROBE set to them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_FILE = path.join(ROOT, 'public', 'audio', 'christmas-main.mp3');
export const DEFAULT_KEEP = path.join(ROOT, 'data', 'audio-originals');
/** The loudness of the built-in themes (scripts/make-music.mjs encodeMp3(..., -19)). */
export const TARGET_LUFS = -19;
/** Below this (peak) the start and the end count as silence. */
const SILENCE_DB = -60;
const MARK = 'wishora:christmas-music';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';

/** argv (without node and the script) -> { input, out, keep, target, force } */
export function parseArgs(argv) {
  const opts = { input: '', out: '', keep: '', target: TARGET_LUFS, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--out') opts.out = value();
    else if (a === '--keep') opts.keep = value();
    else if (a === '--target') {
      opts.target = Number(value());
      if (!Number.isFinite(opts.target) || opts.target > -6 || opts.target < -40) throw new Error('--target is a loudness in LUFS, e.g. -19');
    } else if (a === '--force') opts.force = true;
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else if (!opts.input) opts.input = a;
    else throw new Error(`one input file only (got ${opts.input} and ${a})`);
  }
  opts.input = path.resolve(opts.input || DEFAULT_FILE);
  opts.out = path.resolve(opts.out || DEFAULT_FILE);
  opts.keep = path.resolve(opts.keep || DEFAULT_KEEP);
  return opts;
}

/** The summary ffmpeg's ebur128 filter prints: { lufs, truePeak } (null where it is missing). */
export function parseLoudness(stderr) {
  const text = String(stderr || '');
  const at = text.lastIndexOf('Summary:');
  const summary = at >= 0 ? text.slice(at) : text;
  const num = (re) => { const m = re.exec(summary); return m ? Number(m[1]) : null; };
  return {
    lufs: num(/Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+|-inf) LUFS/),
    truePeak: num(/True peak:\s*\n\s*Peak:\s*(-?[\d.]+|-inf) dBFS/),
  };
}

/** One static gain toward the target, never more than +9 dB (as scripts/make-music.mjs). */
export function gainFor(measured, target = TARGET_LUFS) {
  if (measured == null || !Number.isFinite(measured)) return 0;
  return Math.min(9, target - measured);
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error && r.error.code === 'ENOENT') throw new Error(`${cmd} not found: install ffmpeg (with ffprobe and libmp3lame), or set FFMPEG / FFPROBE`);
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} failed:\n${(r.stderr || '').split('\n').slice(-12).join('\n')}`);
  return r;
}

function probe(file) {
  const r = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:format_tags', '-of', 'json', file]);
  const format = JSON.parse(r.stdout || '{}').format || {};
  const tags = {};
  for (const [k, v] of Object.entries(format.tags || {})) tags[k.toLowerCase()] = v;
  return { seconds: Number(format.duration) || 0, tags };
}

function measure(file) {
  const r = run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  return parseLoudness(r.stderr);
}

function sha1(file) {
  return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
}

const fmt = (v, unit, digits = 1) => (v == null ? '?' : `${v.toFixed(digits)} ${unit}`);
const mb = (bytes) => `${(bytes / 1048576).toFixed(2)} MB`;

/** Atomically replace `file` with `text`. */
function writeAtomic(file, text) {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`music:christmas: ${err.message}`);
    process.exit(2);
  }
  const { input, out, keep, target, force } = opts;
  if (!fs.existsSync(input)) {
    console.error(`music:christmas: ${input.startsWith(ROOT + path.sep) ? path.relative(ROOT, input) : input} not found.`);
    console.error('Download one Christmas track from https://mixkit.co/free-stock-music/tag/christmas/ and save it as');
    console.error('public/audio/christmas-main.mp3 (or pass the downloaded file: npm run music:christmas -- <file>).');
    process.exit(1);
  }
  const before = probe(input);
  if (!force && String(before.tags.comment || '').includes(MARK)) {
    console.log(`music:christmas: ${input} was already made by this script (${before.tags.comment}). Nothing to do (--force to redo it).`);
    return;
  }

  // 1. The untouched original, outside public/.
  fs.mkdirSync(keep, { recursive: true });
  const hash = sha1(input).slice(0, 10);
  const kept = path.join(keep, `${path.basename(input, path.extname(input))}.${hash}.original${path.extname(input) || '.mp3'}`);
  if (!fs.existsSync(kept)) fs.copyFileSync(input, kept);

  const loudBefore = measure(input);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'christmas-music-'));
  const tmpOut = path.join(path.dirname(out), `.${path.basename(out, '.mp3')}.${process.pid}.tmp.mp3`);
  try {
    // 2. Trim the silence at both ends (float WAV in between, so nothing is lost before the encode).
    const trimmed = path.join(tmpDir, 'trimmed.wav');
    const trim = `silenceremove=start_periods=1:start_threshold=${SILENCE_DB}dB:detection=peak`;
    run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-map', '0:a:0',
      '-af', `${trim},areverse,${trim},areverse`, '-c:a', 'pcm_f32le', trimmed]);
    const cut = probe(trimmed).seconds;
    if (cut < 5) throw new Error(`only ${cut.toFixed(2)} s are left after trimming the silence: is this the right file?`);

    // 3 + 4. One gain to the target, a limiter, tiny fades at the cuts; MP3 into a temporary file.
    const loudTrim = measure(trimmed);
    const fade = 0.01;
    const comment = `${MARK} ${target} LUFS, silence trimmed; original sha1 ${hash}`;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    const encode = (gain) => {
      const filters = [
        `volume=${gain.toFixed(2)}dB`,
        'alimiter=limit=0.89:level=false:latency=true',
        `afade=t=in:st=0:d=${fade}`,
        `afade=t=out:st=${Math.max(0, cut - fade).toFixed(4)}:d=${fade}`,
      ].join(',');
      run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', trimmed, '-i', input,
        '-map', '0:a:0', '-map_metadata', '1', '-af', filters,
        '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-id3v2_version', '3',
        '-metadata', `comment=${comment}`, tmpOut]);
      return measure(tmpOut);
    };
    let gainDb = gainFor(loudTrim.lufs, target);
    let loudAfter = encode(gainDb);
    // The encoder's low-pass and the limiter move it a little: one corrected pass lands within 0.3 LU.
    if (loudAfter.lufs != null && Math.abs(loudAfter.lufs - target) > 0.3 && gainDb < 9) {
      gainDb = Math.min(9, gainDb + (target - loudAfter.lufs));
      loudAfter = encode(gainDb);
    }
    const after = probe(tmpOut);
    if (!(after.seconds > cut - 0.5)) throw new Error(`the new file is ${after.seconds.toFixed(2)} s long, expected about ${cut.toFixed(2)} s`);
    fs.renameSync(tmpOut, out);

    // 5. The manifest, when this is the site's own file.
    const audioDir = path.join(ROOT, 'public', 'audio');
    if (path.dirname(out) === audioDir) {
      const manifestPath = path.join(audioDir, 'manifest.json');
      let manifest = {};
      try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); } catch { manifest = {}; }
      manifest.christmas = {
        file: path.basename(out),
        seconds: +after.seconds.toFixed(2),
        lufs: loudAfter.lufs,
        title: `${before.tags.title || 'Christmas soundtrack'}${before.tags.artist ? `, ${before.tags.artist}` : ''} (Mixkit, mixkit.co)`,
      };
      writeAtomic(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    }

    const rel = (p) => (p.startsWith(ROOT + path.sep) ? path.relative(ROOT, p) : p);
    console.log(`music:christmas: ${rel(out)}`);
    console.log(`  before  ${fmt(before.seconds, 's', 2)}, ${fmt(loudBefore.lufs, 'LUFS')}, true peak ${fmt(loudBefore.truePeak, 'dBFS')}, ${mb(fs.statSync(kept).size)}`);
    console.log(`  trimmed ${fmt(before.seconds - cut, 's', 2)} of silence (start + end), gain ${gainDb >= 0 ? '+' : ''}${gainDb.toFixed(1)} dB`);
    console.log(`  after   ${fmt(after.seconds, 's', 2)}, ${fmt(loudAfter.lufs, 'LUFS')}, true peak ${fmt(loudAfter.truePeak, 'dBFS')}, ${mb(fs.statSync(out).size)}`);
    console.log(`  original kept, untouched, at ${rel(kept)}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (fs.existsSync(tmpOut)) fs.rmSync(tmpOut, { force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(`music:christmas: ${err.message}`);
    process.exit(1);
  }
}
