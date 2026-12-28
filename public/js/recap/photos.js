/**
 * A recap's photos: one for each of the three moments and a few for its roll. Each place is its own
 * photo manager (builder/photos.js compresses, uploads and retries); this only says which place a photo
 * belongs to (slot: 'm1' | 'm2' | 'm3' | 'roll').
 */
import { createPhotoManager } from '../builder/photos.js';
import { LIMITS } from './copy.js';
import { SLOTS, ROLL } from './film/gift.js';

/** What can go wrong with a photo, in the maker's own words (the keys are builder/photos.js's). */
export const NOTES = {
  's4.full': () => 'That\'s all the photos that fit here.',
  's4.onlyMore': ({ n }) => (n === 1 ? 'Only 1 photo fits here.' : `Only ${n} more photos fit.`),
  's4.notPhoto': () => 'That file isn\'t a photo.',
  's4.tooBig': () => 'That photo is too big. Please choose one under 20 MB.',
  's4.badFormat': () => 'That photo didn\'t open. Try a JPG or PNG.',
  's4.expired': ({ n }) => (n === 1 ? 'A photo is no longer there. Please add it again.' : `${n} photos are no longer there. Please add them again.`),
};

/** onToast(text); rollMax: how many photos the roll takes */
export function createRecapPhotos({ draftId = '', onToast = () => {}, rollMax = LIMITS.roll } = {}) {
  const listeners = new Set();
  let restoring = false; // each place reports its own expired photos: restore() says it once, for all of them
  const say = (key, vars = {}) => {
    if (NOTES[key] && !(restoring && key === 's4.expired')) onToast(NOTES[key](vars));
  };
  const manager = (max) => {
    const m = createPhotoManager({ max, draftId, onToast: say });
    m.subscribe(() => { for (const fn of [...listeners]) fn(); });
    return m;
  };
  const slots = SLOTS.map(() => manager(1));
  const roll = manager(rollMax);
  const all = [...slots, roll];
  return {
    /** One manager per moment (at most one photo each) and one for the roll. */
    slots,
    roll,
    all,
    /** Called on every change: a photo added, uploaded, failed or removed, and upload progress. */
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    busy: () => all.some((m) => m.busy()),
    failed: () => all.some((m) => m.failed()),
    /** Uploaded photos only, each with its slot. */
    toDraft: () => [
      ...slots.flatMap((m, i) => m.toDraft().map((p) => ({ ...p, slot: SLOTS[i] }))),
      ...roll.toDraft().map((p) => ({ ...p, slot: ROLL })),
    ],
    /** Bring back saved photos; resolves to how many had expired on the server. */
    async restore(saved) {
      const list = saved || [];
      restoring = true;
      const gone = await Promise.all([
        ...slots.map((m, i) => m.restore(list.filter((p) => p.slot === SLOTS[i]))),
        roll.restore(list.filter((p) => !SLOTS.includes(p.slot))),
      ]);
      restoring = false;
      const n = gone.reduce((a, b) => a + b, 0);
      if (n) say('s4.expired', { n });
      return n;
    },
  };
}
