/**
 * The recap as the film reads it, from a maker's draft or from the server's answer to the PIN.
 *
 * Every photo says where it goes: slot 'm1' | 'm2' | 'm3' is one of the three moments and 'roll' is the
 * camera's film roll. A gift made before slots existed has none: its first three photos are the
 * moments and the rest is the roll.
 */
import { youtubeWatchUrl } from '../../core/youtube.js';
import { SAMPLE_MOMENTS, SAMPLE_ROLL, HEART_PRINTS } from './samples.js';

export const SLOTS = Object.freeze(['m1', 'm2', 'm3']);
export const ROLL = 'roll';

const clean = (s) => String(s || '').trim();
const picture = (p) => ({ url: p.url, w: Number(p.w) || 0, h: Number(p.h) || 0 });

/** The 11-character id of a YouTube link, or ''. */
export function youtubeId(url) {
  const watch = youtubeWatchUrl(url);
  return watch ? watch.slice(-11) : '';
}

/**
 * preview: fills what is still missing with our own drawn pictures, so the buyer sees the whole film.
 * For the recipient nothing is pretended: a moment without a photo shows a paper heart, and a film
 * without a song or a roll skips that part.
 */
export function recapGift(src, { preview = false } = {}) {
  const all = (src.photos || []).filter((p) => p && p.url);
  const marked = all.some((p) => p.slot);
  const inSlot = (i) => (marked ? all.find((p) => p.slot === SLOTS[i]) : all[i]);
  const roll = (marked ? all.filter((p) => p.slot === ROLL) : all.slice(3)).map(picture);
  const id = youtubeId(src.songUrl);
  const title = clean(src.songTitle);
  const song = id || title ? { id, title: title || 'Our song', artist: clean(src.songArtist) } : null;
  return {
    sender: clean(src.sender),
    recipient: clean(src.recipient),
    moments: SLOTS.map((slot, i) => {
      const photo = inSlot(i);
      return {
        caption: clean((src.moments || [])[i]),
        photo: photo ? picture(photo) : (preview ? SAMPLE_MOMENTS : HEART_PRINTS)[i],
        sample: !photo,
      };
    }),
    roll: roll.length || !preview ? roll : SAMPLE_ROLL,
    song: song || (preview ? { id: '', title: 'Our song', artist: '' } : null),
    letter: String(src.letter || '').trim(),
    wishes: [0, 1, 2].map((i) => clean((src.wishes || [])[i])),
  };
}
