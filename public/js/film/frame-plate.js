/**
 * A canvas plate for a short clip. The clip's frames are decoded ahead of time with WebCodecs and
 * drawn on a canvas once per screen refresh, at the frame that belongs to the time since playback
 * started. A <video> element hands its frames to the screen on the video's own clock, and a clip
 * whose frame rate does not divide the refresh rate is then shown with frames held for uneven
 * lengths of time, which looks like a stutter. Drawing from the display clock keeps each refresh
 * on the frame for that moment.
 *
 * The plate has the same shape as videoPlate() in film/plate.js. Where WebCodecs is missing, or the
 * clip cannot be decoded, the plate falls back to that video plate.
 *
 *   warmFramePlate(src)
 *   const plate = framePlate({ src, poster, end, cls, fit, position, fps })
 */
import { h } from '../core/dom.js';
import { videoPlate, warmPlate } from './plate.js';

const supported = () => typeof window !== 'undefined'
  && typeof window.VideoDecoder === 'function'
  && typeof window.EncodedVideoChunk === 'function'
  && typeof window.createImageBitmap === 'function';

/** Decoded clips by src, shared by the warm-up and the plate that plays them. */
const clips = new Map();

/* ------------------------------------------------------------------ MP4 reading */

function readBoxes(view, start, end) {
  const out = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos);
    const type = String.fromCharCode(view.getUint8(pos + 4), view.getUint8(pos + 5), view.getUint8(pos + 6), view.getUint8(pos + 7));
    let header = 8;
    if (size === 1) {
      size = Number(view.getBigUint64(pos + 8));
      header = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < header || pos + size > end) break;
    out.push({ type, start: pos + header, end: pos + size });
    pos += size;
  }
  return out;
}

const child = (view, box, type) => readBoxes(view, box.start, box.end).find((b) => b.type === type) || null;

function findBox(view, box, path) {
  let current = box;
  for (const type of path) {
    current = child(view, current, type);
    if (!current) return null;
  }
  return current;
}

/** Reads the H.264 samples of the first video track: where each one is, its time, and the decoder setup. */
function readSamples(buffer) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const top = { start: 0, end: buffer.byteLength };
  const moov = child(view, top, 'moov');
  if (!moov) throw new Error('no moov');

  let stbl = null;
  let timescale = 0;
  for (const trak of readBoxes(view, moov.start, moov.end).filter((b) => b.type === 'trak')) {
    const hdlr = findBox(view, trak, ['mdia', 'hdlr']);
    if (!hdlr) continue;
    const kind = String.fromCharCode(...bytes.subarray(hdlr.start + 8, hdlr.start + 12));
    if (kind !== 'vide') continue;
    const mdhd = findBox(view, trak, ['mdia', 'mdhd']);
    stbl = findBox(view, trak, ['mdia', 'minf', 'stbl']);
    if (mdhd) {
      const version = view.getUint8(mdhd.start);
      timescale = view.getUint32(mdhd.start + (version === 1 ? 20 : 12));
    }
    break;
  }
  if (!stbl || !timescale) throw new Error('no video track');

  const stsd = child(view, stbl, 'stsd');
  const entry = stsd && readBoxes(view, stsd.start + 8, stsd.end)[0];
  if (!entry || (entry.type !== 'avc1' && entry.type !== 'avc3')) throw new Error('not H.264');
  // the avc1 sample entry has 78 bytes of its own fields before its child boxes
  const avcC = readBoxes(view, entry.start + 78, entry.end).find((b) => b.type === 'avcC');
  if (!avcC) throw new Error('no avcC');
  const description = bytes.slice(avcC.start, avcC.end);
  const codec = `avc1.${[description[1], description[2], description[3]].map((b) => b.toString(16).padStart(2, '0')).join('')}`;

  const table = (type) => {
    const box = child(view, stbl, type);
    if (!box) throw new Error(`no ${type}`);
    return box;
  };

  const stsz = table('stsz');
  const fixedSize = view.getUint32(stsz.start + 4);
  const count = view.getUint32(stsz.start + 8);
  const sizes = Array.from({ length: count }, (_, i) => (fixedSize || view.getUint32(stsz.start + 12 + i * 4)));

  const stts = table('stts');
  const sttsCount = view.getUint32(stts.start + 4);
  const durations = [];
  for (let i = 0; i < sttsCount; i++) {
    const n = view.getUint32(stts.start + 8 + i * 8);
    const delta = view.getUint32(stts.start + 12 + i * 8);
    for (let k = 0; k < n; k++) durations.push(delta);
  }

  const offsets = new Array(count).fill(0);
  const ctts = child(view, stbl, 'ctts');
  if (ctts) {
    const version = view.getUint8(ctts.start);
    const n = view.getUint32(ctts.start + 4);
    let sample = 0;
    for (let i = 0; i < n && sample < count; i++) {
      const run = view.getUint32(ctts.start + 8 + i * 8);
      const off = version === 1 ? view.getInt32(ctts.start + 12 + i * 8) : view.getUint32(ctts.start + 12 + i * 8);
      for (let k = 0; k < run && sample < count; k++, sample++) offsets[sample] = off;
    }
  }

  const sync = new Set();
  const stss = child(view, stbl, 'stss');
  if (stss) {
    const n = view.getUint32(stss.start + 4);
    for (let i = 0; i < n; i++) sync.add(view.getUint32(stss.start + 8 + i * 4) - 1);
  } else {
    for (let i = 0; i < count; i++) sync.add(i);
  }

  const co64 = child(view, stbl, 'co64');
  const stco = co64 || table('stco');
  const chunkCount = view.getUint32(stco.start + 4);
  const chunkOffsets = Array.from({ length: chunkCount }, (_, i) => (co64
    ? Number(view.getBigUint64(stco.start + 8 + i * 8))
    : view.getUint32(stco.start + 8 + i * 4)));

  const stsc = table('stsc');
  const stscCount = view.getUint32(stsc.start + 4);
  const runs = Array.from({ length: stscCount }, (_, i) => ({
    first: view.getUint32(stsc.start + 8 + i * 12),
    perChunk: view.getUint32(stsc.start + 12 + i * 12),
  }));

  const samples = [];
  let sample = 0;
  let dts = 0;
  let run = 0;
  for (let c = 0; c < chunkCount && sample < count; c++) {
    while (run + 1 < runs.length && runs[run + 1].first <= c + 1) run++;
    let offset = chunkOffsets[c];
    for (let k = 0; k < runs[run].perChunk && sample < count; k++, sample++) {
      const size = sizes[sample];
      samples.push({
        offset,
        size,
        key: sync.has(sample),
        timestamp: ((dts + offsets[sample]) * 1e6) / timescale,
        duration: (durations[sample] * 1e6) / timescale,
      });
      offset += size;
      dts += durations[sample] || 0;
    }
  }
  return { codec, description, samples, bytes, count };
}

/* ------------------------------------------------------------------ decoding */

/** How many decoded frames may wait ahead of the frame on screen. Keeps memory bounded on phones. */
const AHEAD = 36;

function decodeClip(src) {
  const clip = {
    src,
    frames: new Map(),
    count: 0,
    width: 0,
    height: 0,
    failed: false,
    done: false,
    shown: 0,
    first: null,
    waiters: [],
    disposed: false,
  };
  clip.first = new Promise((resolve) => { clip.resolveFirst = resolve; });

  const fail = () => {
    if (clip.failed) return;
    clip.failed = true;
    clip.resolveFirst(false);
    for (const wake of clip.waiters.splice(0)) wake();
  };
  clip.fail = fail;

  const notify = () => {
    for (const wake of clip.waiters.splice(0)) wake();
  };
  clip.notify = notify;

  (async () => {
    const response = await fetch(src);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    if (clip.disposed) return;
    const media = readSamples(buffer);
    clip.count = media.count;

    let nextSample = 0;
    let outputIndex = 0;
    let flushed = false;
    let pendingBitmaps = 0;
    // Decoded frames are copied into bitmaps one at a time. Copying a burst of them together
    // holds up the animation frames that draw the clip, which shows as a pause and a jump.
    const copyQueue = [];
    let copying = false;

    const copyNext = () => {
      if (copying) return;
      const item = copyQueue.shift();
      if (!item) return;
      copying = true;
      const { frame, index } = item;
      createImageBitmap(frame).then((bitmap) => {
        frame.close();
        pendingBitmaps--;
        copying = false;
        if (clip.disposed || index < clip.shown - 2) {
          bitmap.close();
        } else {
          clip.frames.set(index, bitmap);
          if (index === 0) clip.resolveFirst(true);
        }
        notify();
        copyNext();
        pump();
      }, () => {
        frame.close();
        pendingBitmaps--;
        copying = false;
        fail();
      });
    };
    clip.closeQueued = () => {
      for (const item of copyQueue.splice(0)) item.frame.close();
    };

    const decoder = new VideoDecoder({
      output(frame) {
        const index = outputIndex++;
        if (!clip.width) {
          clip.width = frame.displayWidth || frame.codedWidth;
          clip.height = frame.displayHeight || frame.codedHeight;
        }
        if (clip.disposed) {
          frame.close();
          return;
        }
        pendingBitmaps++;
        copyQueue.push({ frame, index });
        copyNext();
      },
      error: fail,
    });
    clip.decoder = decoder;
    decoder.configure({ codec: media.codec, description: media.description, optimizeForLatency: true });

    function pump() {
      if (clip.disposed || clip.failed || decoder.state !== 'configured') return;
      // Stay a little ahead of the picture on screen, and leave room for frames that are still
      // being turned into bitmaps. Frames further ahead are decoded as playback reaches them.
      while (nextSample < media.samples.length
        && outputIndex + pendingBitmaps < clip.shown + AHEAD
        && decoder.decodeQueueSize < 8) {
        const s = media.samples[nextSample++];
        decoder.decode(new EncodedVideoChunk({
          type: s.key ? 'key' : 'delta',
          timestamp: Math.round(s.timestamp),
          duration: Math.round(s.duration),
          data: media.bytes.subarray(s.offset, s.offset + s.size),
        }));
      }
      if (nextSample >= media.samples.length && !flushed) {
        flushed = true;
        decoder.flush().then(() => {
          clip.done = true;
          notify();
        }, fail);
      }
    }
    clip.pump = pump;
    pump();
  })().catch(fail);

  return clip;
}

function getClip(src) {
  let clip = clips.get(src);
  if (!clip) {
    clip = decodeClip(src);
    clips.set(src, clip);
  }
  return clip;
}

function releaseClip(clip) {
  clip.disposed = true;
  clips.delete(clip.src);
  if (clip.closeQueued) clip.closeQueued();
  try {
    if (clip.decoder && clip.decoder.state !== 'closed') clip.decoder.close();
  } catch { /* already closed */ }
  for (const bitmap of clip.frames.values()) bitmap.close();
  clip.frames.clear();
  for (const wake of clip.waiters.splice(0)) wake();
}

/** Starts downloading and decoding the clip before its scene begins (best effort). */
export function warmFramePlate(src) {
  if (!src) return;
  if (!supported()) {
    warmPlate(src);
    return;
  }
  try { getClip(src); } catch { /* best effort */ }
}

export function framePlate({ src, poster = '', end = '', cls = '', fit = 'cover', position = '50% 50%', fps = 120 } = {}) {
  if (!supported()) return videoPlate({ src, poster, end, cls, fit, position });

  const fill = `position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};object-position:${position};display:block;`;
  const clip = getClip(src);

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  canvas.style.cssText = fill;
  // transparent until the first frame is drawn, so the poster underneath stays visible
  const ctx = canvas.getContext('2d');

  const posterImg = poster
    ? h('img', { attrs: { src: poster, alt: '', draggable: 'false', decoding: 'async' } })
    : null;
  if (posterImg) posterImg.style.cssText = fill;

  const still = end
    ? h('img', { attrs: { src: end, alt: '', draggable: 'false', decoding: 'async' } })
    : null;
  if (still) still.style.cssText = `${fill}opacity:0;transition:opacity 600ms ease;pointer-events:none;`;

  const el = h('div', { class: ['vplate', cls].filter(Boolean), attrs: { 'aria-hidden': 'true' } }, posterImg, canvas, still);

  // The scene listens for "playing" on plate.video to time the carol.
  const video = new EventTarget();
  let fallback = null;
  let raf = 0;
  let disposed = false;
  let drawn = -1;
  let playing = false;

  const useFallback = () => {
    if (fallback || disposed) return fallback;
    fallback = videoPlate({ src, poster, end, cls, fit, position });
    el.replaceChildren(fallback.el);
    return fallback;
  };

  function draw(index) {
    const bitmap = clip.frames.get(index);
    if (!bitmap || !ctx) return false;
    if (canvas.width !== bitmap.width || canvas.height !== bitmap.height) {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (posterImg && posterImg.style.visibility !== 'hidden') posterImg.style.visibility = 'hidden';
    drawn = index;
    // frames already shown are no longer needed
    for (const [i, old] of clip.frames) {
      if (i < index - 2) {
        old.close();
        clip.frames.delete(i);
      }
    }
    clip.shown = index;
    if (clip.pump) clip.pump();
    return true;
  }

  function ready(ms = 2500) {
    if (fallback) return fallback.ready(ms);
    if (clip.frames.has(0)) {
      draw(0);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok && !disposed) draw(0);
        resolve(ok);
      };
      const timer = setTimeout(() => {
        if (clip.frames.has(0)) finish(true);
        else if (posterImg && posterImg.complete && posterImg.naturalWidth > 0 && !clip.failed) finish(true);
        else finish(false);
      }, ms);
      clip.first.then((ok) => {
        if (ok) finish(true);
        else if (!disposed) {
          // decoding is not available for this clip: play it as a normal video instead
          const fb = useFallback();
          fb.ready(ms).then(finish);
        } else finish(false);
      });
      if (posterImg) {
        const showPoster = () => { if (posterImg.naturalWidth > 0 && !clip.failed) finish(true); };
        if (posterImg.decode) posterImg.decode().then(showPoster, () => {});
        else posterImg.addEventListener('load', showPoster, { once: true });
      }
    });
  }

  function play(startWithin = 4000) {
    if (fallback) return fallback.play(startWithin);
    if (clip.failed) {
      const fb = useFallback();
      return fb.play(startWithin);
    }
    return new Promise((resolve) => {
      let startedAt = 0;
      let announced = false;
      let lastIndex = -1;
      const finish = (ok) => {
        cancelAnimationFrame(raf);
        raf = 0;
        playing = false;
        resolve(ok);
      };
      const giveUp = setTimeout(() => {
        if (!announced) {
          cancelAnimationFrame(raf);
          if (clip.failed || !clip.frames.size) {
            const fb = useFallback();
            fb.play(startWithin).then(resolve);
          } else finish(false);
        }
      }, startWithin);

      const tick = (now) => {
        if (disposed) { finish(false); return; }
        if (clip.failed) {
          clearTimeout(giveUp);
          if (!announced) {
            const fb = useFallback();
            fb.play(startWithin).then(resolve);
          } else {
            finish(false);
          }
          return;
        }
        // The clock starts with the first frame that can be drawn, so a frame that is still
        // decoding at the start does not make playback skip ahead once it arrives.
        if (!startedAt) {
          if (!clip.frames.has(0) && drawn < 0) {
            raf = requestAnimationFrame(tick);
            return;
          }
          startedAt = now;
        }
        const elapsed = (now - startedAt) / 1000;
        const total = clip.count || Math.round(1.916667 * fps);
        let index = Math.floor(elapsed * fps);
        const last = total - 1;
        if (index >= total) {
          // hold the last frame
          if (clip.frames.has(last)) draw(last);
          else if (lastIndex >= 0) draw(lastIndex);
          clearTimeout(giveUp);
          finish(true);
          return;
        }
        // If the exact frame is still being decoded, keep the closest earlier frame that is ready.
        let pick = index;
        while (pick > lastIndex && !clip.frames.has(pick)) pick--;
        if (!clip.frames.has(pick)) pick = lastIndex;
        if (pick >= 0 && pick !== drawn && clip.frames.has(pick)) {
          draw(pick);
          lastIndex = pick;
        } else if (pick >= 0) {
          clip.shown = Math.max(clip.shown, pick);
          if (clip.pump) clip.pump();
        }
        if (!announced && drawn >= 0) {
          announced = true;
          playing = true;
          clearTimeout(giveUp);
          video.dispatchEvent(new Event('playing'));
        }
        raf = requestAnimationFrame(tick);
      };
      // draw the first frame as soon as it exists, even before the first refresh
      if (clip.frames.has(0)) draw(0);
      raf = requestAnimationFrame(tick);
    });
  }

  function showEnd(ms = 600) {
    if (fallback) {
      fallback.showEnd(ms);
      return;
    }
    if (!still) return;
    still.style.transitionDuration = `${Math.max(0, ms)}ms`;
    still.style.opacity = '1';
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    if (fallback) fallback.dispose();
    if (clips.get(src) === clip) releaseClip(clip);
    else {
      for (const bitmap of clip.frames.values()) bitmap.close();
      clip.frames.clear();
    }
  }

  return {
    el,
    video,
    ready,
    play,
    showEnd,
    dispose,
    get failed() { return fallback ? fallback.failed : clip.failed && !fallback; },
    get playing() { return playing; },
  };
}
