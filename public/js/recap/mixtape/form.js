/**
 * What the buyer of a mixtape can still change after paying (../edit.js shows it and saves it): the three
 * moments, and the year's photos with their captions. The wizard's own fields in one page.
 */
import { momentsField } from '../fields.js';
import { LIMITS, groupOf } from './copy.js';
import { tracksField } from './fields.js';

export function mixtapeForm({ recap, photos, onChange }) {
  const captions = [0, 1, 2].map((i) => recap.moments[i] || '');
  const trimmed = () => captions.map((c) => c.trim());
  const moments = momentsField({
    slots: photos.slots,
    captions: [...captions],
    moments: groupOf(recap.group).moments,
    max: LIMITS.caption,
    onCaption: (i, text) => { captions[i] = text; },
    onChange,
  });
  const tracks = tracksField({ roll: photos.roll, onChange });
  return {
    parts: [['Your three moments', moments], ['Your year in photos', tracks]],
    state: trimmed,
    missing: () => '', // a moment or a photo may go without a caption
    ready: () => Promise.resolve(),
    body: () => ({ moments: trimmed() }),
  };
}
