/**
 * Pictures into H.264, with the encoder of the browser (WebCodecs).
 *
 *   encodePictures({ paint, count, fps, width, height, bitrate, onPicture, signal })
 *     paint(ctx, i)     draws picture i on a canvas of that size
 *     onPicture(n)      n pictures are done. It begins again from 1 when another encoder has to start over
 *     gives a promise for { avcC, samples, colour }, as muxMp4() takes them (mp4.js). It rejects with an AbortError, or,
 *     when no encoder here could do it, with the last thing that went wrong
 *
 * Encoders differ a lot from phone to phone. One that says it can may still fail, or never answer: then the next one has
 * its turn, from the first picture on. One that had already worked is tried again first: a phone takes the encoder away
 * from a page while another app is open.
 */
import { abortError, isAbort } from '../../../core/dom.js';
import { toYuv } from './yuv.js';

/** H.264 High, Main and Baseline at level 3.1, which is just enough for 720 x 1280 at 30 pictures a second; then at 4.0. */
const CODECS = ['avc1.64001f', 'avc1.4d001f', 'avc1.42e01f', 'avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
const KEY_EVERY_S = 2;
/** So many pictures may wait for the encoder. */
const QUEUE = 4;
/** An encoder that gives no sign for so long has died, and two that do are enough. */
const SILENCE_MS = 15000;
const SILENT_MAX = 2;
/** The page gets a turn at least this often (ms), between two steps of the work. */
const BREATH_MS = 16;
/** What toYuv() makes, and a browser that does it well by itself: as WebCodecs calls it, and in the numbers of an MP4. */
const VIDEO_COLOURS = { primaries: 'bt709', transfer: 'iec61966-2-1', matrix: 'bt709', fullRange: false };
const COLOUR = [1, 13, 1];

const errorWith = (code, message) => Object.assign(new Error(message), { code });
const bytesOf = (data) => (ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data)).slice();

/** Lets the page paint and answer taps in between. Not with a timer: those nearly stand still in a tab in the background. */
function breather() {
  const { port1, port2 } = new MessageChannel();
  let last = performance.now();
  return {
    async breathe() {
      if (performance.now() - last < BREATH_MS) return;
      await new Promise((resolve) => { port1.onmessage = resolve; port2.postMessage(0); });
      last = performance.now();
    },
    close: () => port1.close(),
  };
}

/** Every encoder worth a try, the best one first: for each codec the browser's own choice, then one in software. */
async function encodersFor({ width, height, fps, bitrate }) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return [];
  const out = [];
  for (const codec of CODECS) {
    for (const hardwareAcceleration of ['no-preference', 'prefer-software']) {
      const config = { codec, width, height, bitrate, framerate: fps, hardwareAcceleration, avc: { format: 'avc' } };
      const answer = await VideoEncoder.isConfigSupported(config).catch(() => null); // some throw at what they don't know
      if (answer && answer.supported) out.push(config);
    }
  }
  return out;
}

/** What the encoder gets: the canvas as it is, or with `convert` its colours in the form of a video (yuv.js). */
function camera(width, height, convert) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const [pixels, yuv] = convert ? [new Uint8Array(width * height * 4), new Uint8Array(width * height * 1.5)] : [];
  return {
    ctx,
    async shoot(timing) {
      const direct = new VideoFrame(canvas, timing);
      if (!convert) return direct;
      try {
        const order = /^(RGB|BGR)[AX]$/.exec(direct.format);
        if (order) await direct.copyTo(pixels);
        else pixels.set(ctx.getImageData(0, 0, width, height).data); // it may keep its format to itself
        toYuv(pixels, width, height, yuv, Boolean(order) && order[1] === 'BGR');
      } finally { direct.close(); }
      return new VideoFrame(yuv, { ...timing, format: 'I420', codedWidth: width, codedHeight: height, colorSpace: VIDEO_COLOURS });
    },
    close() { canvas.width = 0; }, // Safari keeps a canvas's memory for a long time otherwise
  };
}

async function encodeWith(config, convert, { paint, count, fps, width, height, onPicture, signal }) {
  const samples = [];
  let avcC = null;
  let problem = null;
  let onSign = () => {};
  const fail = (err) => { if (!problem) problem = err; onSign(); };
  const encoder = new VideoEncoder({
    output(chunk, about) {
      const { description, colorSpace } = (about && about.decoderConfig) || {};
      if (description) {
        const mine = bytesOf(description);
        if (avcC && avcC.join() !== mine.join()) { fail(errorWith('changed', 'The encoder has changed its stream.')); return; }
        avcC = mine;
        if (!convert && !(colorSpace && colorSpace.fullRange === false && colorSpace.matrix === 'bt709')) { fail(errorWith('colours', 'This browser makes other colours.')); return; }
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      samples.push({ data, at: chunk.timestamp / 1e6, key: chunk.type === 'key' });
      onSign();
    },
    error: fail,
  });
  const onAbort = () => onSign();
  const check = () => {
    if (signal && signal.aborted) throw abortError();
    if (problem) throw problem;
  };
  /** Waits for whatever the encoder does next. */
  const sign = () => new Promise((resolve, reject) => {
    let timer = 0;
    const listen = () => {
      const from = performance.now();
      timer = setTimeout(() => {
        if (performance.now() - from > SILENCE_MS * 1.2) listen(); // much too late: the page itself was asleep
        else reject(errorWith('silent', 'The encoder does not answer.'));
      }, SILENCE_MS);
    };
    listen();
    onSign = () => { clearTimeout(timer); resolve(); };
  });
  const { breathe, close } = breather();
  const { ctx, shoot, close: shut } = camera(width, height, convert);
  if (signal) signal.addEventListener('abort', onAbort);
  encoder.ondequeue = () => onSign();
  try {
    encoder.configure(config);
    for (let i = 0; i < count; i += 1) {
      while (encoder.encodeQueueSize > QUEUE) { await sign(); check(); }
      paint(ctx, i);
      await breathe();
      const from = Math.round((i * 1e6) / fps);
      const picture = await shoot({ timestamp: from, duration: Math.round(((i + 1) * 1e6) / fps) - from });
      try {
        check();
        encoder.encode(picture, { keyFrame: i % (KEY_EVERY_S * fps) === 0 });
      } finally { picture.close(); }
      onPicture(i + 1);
      await breathe();
      check();
    }
    let flushed = false;
    encoder.flush().then(() => { flushed = true; onSign(); }, fail);
    while (!flushed) { await sign(); check(); }
    check();
    if (!avcC || !samples.length) throw errorWith('empty', 'The encoder gave nothing.');
    return { avcC, samples, colour: COLOUR };
  } catch (err) {
    // An encoder that has died throws at the next call. What it died of says more
    const why = isAbort(err) ? err : problem || err;
    if (samples.length) why.worked = true;
    throw why;
  } finally {
    if (signal) signal.removeEventListener('abort', onAbort);
    if (encoder.state !== 'closed') encoder.close();
    close();
    shut();
  }
}

export async function encodePictures(job) {
  const encoders = await encodersFor(job);
  let problem = errorWith('unsupported', 'This browser has no encoder for H.264.');
  let convert = false;
  let again = null; // the one that had its second try
  let silent = 0;
  while (encoders.length && silent < SILENT_MAX) {
    const config = encoders.shift();
    try {
      return await encodeWith(config, convert, job);
    } catch (err) {
      if (isAbort(err)) throw err;
      problem = err;
      if (err.code === 'silent') silent += 1;
      if (err.code === 'colours') convert = true;
      else if (err.worked && again !== config) again = config;
      else continue;
      encoders.unshift(config);
    }
  }
  throw problem;
}
