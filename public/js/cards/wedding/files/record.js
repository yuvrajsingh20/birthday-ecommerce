/**
 * The film recorded while it plays, for a browser that can't encode single pictures (encode.js): an older iPhone, or one
 * without H.264. It takes as long as the film, and it stands still while the page is out of sight.
 *
 *   openSpeaker()     an AudioContext, or null. Call it inside a tap: an iPhone gives it no sound otherwise. Nothing is
 *                     played out loud
 *   recordFilm({ paint, seconds, fps, width, height, bitrate, music, speaker, onProgress, signal })
 *     paint(ctx, i)   draws picture i on a canvas of that size
 *     music           the .aac file (Uint8Array), or null
 *     speaker         from openSpeaker(), or null: then it tries to open one, late as it is
 *     gives a promise for { blob, sound, video }. blob: what the browser has recorded, an MP4 if it can, a WebM otherwise.
 *     sound: whether the music is in it. video: the pictures in it as muxMp4() takes them (mp4.js), or null if they can't be
 *     taken out. A recorded MP4 is a row of loose pieces, which not every app and gallery takes, and its sound has been
 *     through a second encoder
 *     It rejects with an AbortError, or with an error whose code is 'unsupported'
 */
import { abortError } from '../../../core/dom.js';
import { readFragments } from './fragments.js';

const KINDS = [
  'video/mp4;codecs=avc1.64001f,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E',
  'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm',
];
/** Safari's recorder takes no notice of a bitrate. It is sharp for a second after each piece, and a blur from then on. */
const PIECE_MS = 1000;
/** For so long (ms) an AudioContext may think about whether it may start. Without a tap it never answers. */
const SPEAKER_MS = 1000;

export function openSpeaker() {
  const Context = window.AudioContext || window.webkitAudioContext;
  try {
    const speaker = new Context();
    speaker.resume().catch(() => {});
    return speaker;
  } catch { return null; }
}

/** Puts the music on the stream. Returns the source to start, or null: then the recording is silent. */
async function addMusic(stream, music, speaker) {
  if (!music || !speaker) return null;
  try {
    await Promise.race([speaker.resume(), new Promise((resolve) => { setTimeout(resolve, SPEAKER_MS); })]);
    if (speaker.state !== 'running') return null;
    const source = speaker.createBufferSource();
    source.buffer = await speaker.decodeAudioData(music.slice().buffer);
    const ear = speaker.createMediaStreamDestination();
    source.connect(ear);
    for (const track of ear.stream.getAudioTracks()) stream.addTrack(track);
    return source;
  } catch { return null; }
}

export async function recordFilm({ paint, seconds, fps, width, height, bitrate, music, speaker: tapped, onProgress, signal }) {
  const canvas = document.createElement('canvas');
  const mimeType = typeof MediaRecorder !== 'undefined' && canvas.captureStream ? KINDS.find((kind) => MediaRecorder.isTypeSupported(kind)) : '';
  if (!mimeType) throw Object.assign(new Error('This browser can not record a video.'), { code: 'unsupported' });
  const type = mimeType.split(';')[0];
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const speaker = tapped || openSpeaker();
  const stream = canvas.captureStream(fps);
  const parts = [];
  let recorder = null;
  let source = null;
  let played = 0; // seconds, up to the last time the page went out of sight
  let since = 0;
  let drawn = 0;
  let raf = 0;
  let onAbort = () => {};
  const clock = () => played + (performance.now() - since) / 1000;
  const onSight = () => {
    if (document.hidden && recorder.state === 'recording') {
      played = clock();
      recorder.pause();
      if (source) speaker.suspend();
    } else if (!document.hidden && recorder.state === 'paused') {
      since = performance.now();
      recorder.resume();
      if (source) speaker.resume();
    }
  };
  try {
    paint(ctx, 0);
    source = await addMusic(stream, music, speaker);
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate, audioBitsPerSecond: 128000 });
    await new Promise((resolve, reject) => {
      onAbort = () => reject(abortError());
      if (signal && signal.aborted) onAbort();
      if (signal) signal.addEventListener('abort', onAbort);
      document.addEventListener('visibilitychange', onSight);
      recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
      recorder.onerror = (e) => reject(e.error || new Error('The recording has failed.'));
      recorder.onstop = resolve;
      recorder.start(PIECE_MS);
      if (source) source.start();
      since = performance.now();
      onSight();
      raf = requestAnimationFrame(function tick() {
        const now = clock();
        if (now >= seconds) { recorder.stop(); return; }
        raf = requestAnimationFrame(tick);
        const i = Math.floor(now * fps);
        if (i === drawn || recorder.state !== 'recording') return;
        drawn = i;
        paint(ctx, i);
        onProgress(now / seconds);
      });
    });
    const blob = new Blob(parts, { type });
    const video = type === 'video/mp4' ? readFragments(new Uint8Array(await blob.arrayBuffer())) : null;
    return { blob, sound: Boolean(source), video: video && { ...video, samples: video.samples.filter(({ at }) => at < seconds) } };
  } finally {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onSight);
    if (signal) signal.removeEventListener('abort', onAbort);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    for (const track of stream.getTracks()) track.stop();
    if (speaker) speaker.close().catch(() => {});
    canvas.width = 0;
  }
}
