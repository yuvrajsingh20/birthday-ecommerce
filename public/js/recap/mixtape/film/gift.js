/**
 * The mixtape as the film reads it, from a maker's draft or from the server's answer to the PIN.
 *
 *   { sender, recipient, group,
 *     moments   three { caption, photo, sample }: the memories inside the heart
 *     tracks    0..12 { caption, photo, sample }: Side A, one photo after the other
 *     pictures  every photo once, for the heart and the tape that turns over: never empty
 *     reel      the photos of the year, for the tape's window, the wall and the film strip at the end. The
 *               memories are a surprise until the heart opens them: they are in it only when there is
 *               nothing else to show. Never empty
 *     letter    the note on Side B, or ''
 *     items     0..3 things to do next year }
 * A photo is { url, w, h }; sample says it is one of our own drawings.
 */
import { SLOTS, ROLL } from '../../film/gift.js';
import { SAMPLE_MOMENTS, SAMPLE_ROLL, HEART_PRINTS } from '../../film/samples.js';
import { TRACK_HINTS } from '../copy.js';

const [cafe, road, sofa] = SAMPLE_MOMENTS;
const [, chai, beach, concert, cake, train, , picnic, kitchen, balcony] = SAMPLE_ROLL;
/** For the captions the maker starts with (copy.js). */
const MOMENTS_OF = { partner: [cafe, road, sofa], family: [road, sofa, kitchen], friends: [road, concert, cafe] };
/** For the first captions of TRACK_HINTS. */
const TRACKS = [picnic, beach, cake, balcony, train, chai];

const clean = (s) => String(s || '').trim();
const picture = (p) => ({ url: p.url, w: Number(p.w) || 0, h: Number(p.h) || 0 });

/**
 * preview: what is still missing is filled with our own drawings, so the buyer sees the whole film. For
 * the recipient nothing is pretended: a memory without a photo shows a quiet print, and without photos,
 * a letter or a list the film skips that part.
 */
export function mixtapeGift(src, { preview = false } = {}) {
  const all = (src.photos || []).filter((p) => p && p.url);
  const group = MOMENTS_OF[src.group] ? src.group : 'partner';
  const moments = SLOTS.map((slot, i) => {
    const photo = all.find((p) => p.slot === slot);
    return {
      caption: clean((src.moments || [])[i]),
      photo: photo ? picture(photo) : (preview ? MOMENTS_OF[group] : HEART_PRINTS)[i],
      sample: !photo,
    };
  });
  const roll = all.filter((p) => p.slot === ROLL).map((p) => ({ caption: clean(p.caption), photo: picture(p), sample: false }));
  const tracks = roll.length || !preview ? roll : TRACKS.map((photo, i) => ({ caption: TRACK_HINTS[i], photo, sample: true }));
  const items = (src.wishes || []).slice(0, 3).map(clean).filter(Boolean);
  // Drawings fill the wall only next to other drawings: between real photos they would look like a mistake.
  const own = [...moments, ...tracks].filter((shot) => !shot.sample);
  const shown = own.length ? own : [...moments, ...tracks];
  const year = shown.filter((shot) => tracks.includes(shot));
  return {
    sender: clean(src.sender),
    recipient: clean(src.recipient),
    group,
    moments,
    tracks,
    pictures: shown.map((shot) => shot.photo),
    reel: (year.length ? year : shown).map((shot) => shot.photo),
    letter: String(src.letter || '').trim(),
    items,
  };
}
