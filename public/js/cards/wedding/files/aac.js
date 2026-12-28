/**
 * Takes the sound out of an .aac file (ADTS: every frame has a header of its own) as an MP4 wants it, without
 * decoding it.
 *
 *   readAdts(bytes)   { rate, channels, config, frames: [Uint8Array] }, or null if there is no AAC in it
 *     config          the AudioSpecificConfig: what a decoder has to know before the first frame
 *     frames          each FRAME_SAMPLES samples long, without its header. A damaged stretch is left out, and so is a
 *                     last frame that is cut off
 */
export const FRAME_SAMPLES = 1024;

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/** The header at `at`; null if there is none, or if its frame is not all there. */
function headerAt(bytes, at) {
  if (at + 7 > bytes.length || bytes[at] !== 0xff || (bytes[at + 1] & 0xf6) !== 0xf0) return null;
  const [b1, b2, b3, b4, b5, b6] = bytes.subarray(at + 1, at + 7);
  const head = {
    kind: b1 << 12 | b2 << 4 | b3 >> 4, // the bits that stay the same through a whole file
    size: b1 & 1 ? 7 : 9, // without or with a checksum
    length: (b3 & 3) << 11 | b4 << 3 | b5 >> 5, // of the frame, header included
    type: (b2 >> 6) + 1, // 2: AAC-LC
    rate: b2 >> 2 & 15,
    channels: (b2 & 1) << 2 | b3 >> 6,
  };
  const single = (b6 & 3) === 0; // several blocks behind one header could not be told apart
  return single && RATES[head.rate] && head.channels && head.length > head.size && at + head.length <= bytes.length ? head : null;
}

export function readAdts(bytes) {
  const frames = [];
  let first = null;
  let at = 0;
  while (at < bytes.length) {
    const head = headerAt(bytes, at);
    const end = head ? at + head.length : 0;
    // The first bits of a header turn up in other data too: the first frame counts only if another one, or the end of
    // the file, comes right after it. From then on every header has to be like that one.
    const good = head && (first ? head.kind === first.kind : end === bytes.length || headerAt(bytes, end));
    if (!good) { at += 1; continue; }
    first = head;
    frames.push(bytes.subarray(at + head.size, end));
    at = end;
  }
  if (!first) return null;
  const bits = first.type << 11 | first.rate << 7 | first.channels << 3;
  return { rate: RATES[first.rate], channels: first.channels, config: Uint8Array.of(bits >> 8, bits & 255), frames };
}
