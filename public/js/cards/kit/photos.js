/**
 * A card's photos. Every place for one (its `slot`, CARD_PLACES in core/cards.js) belongs to a field of the
 * maker, and every field has a photo manager of its own (builder/photos.js compresses, uploads and retries).
 *
 *   createCardPhotos({ id, draftId, onToast(text) }) returns
 *     field(name)            the manager of a field (FIELDS below), for photosField and photoField (fields.js)
 *     room(name)             how many photos that field takes
 *     first(name, localId)   puts one photo of a field in front. The first photo of a series is its cover
 *     shift(names, i)        takes the photo of field names[i] out, and the ones after it move up: a reason with a
 *                            photo of its own was removed. Ask for field() again afterwards
 *     all                    every manager
 *     subscribe(fn), busy(), failed(), toDraft(), restore(saved)   like createRecapPhotos (recap/photos.js)
 */
import { createPhotoManager } from '../../builder/photos.js';
import { CARD_PLACES } from '../../core/cards.js';
import { NOTES } from '../../recap/photos.js';

/** The slots of each field, in order: the first photo gets the first one, all others the last. */
const FIELDS = {
  apology: { roll: ['photo'] },
  series: { roll: ['cover', 'still'], r1: ['r1'], r2: ['r2'], r3: ['r3'], r4: ['r4'], r5: ['r5'] },
  period: { roll: ['photo'] },
  wedding: { couple: ['couple'] },
};

/** A photo manager that can also say that its photos have changed places: changed(). */
function reorderable(manager) {
  const listeners = new Set();
  const tell = (...args) => { for (const fn of [...listeners]) fn(...args); };
  manager.subscribe(tell);
  return {
    ...manager,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    changed: () => tell(manager.items),
  };
}

export function createCardPhotos({ id, draftId = '', onToast = () => {} }) {
  const listeners = new Set();
  const changed = () => { for (const fn of [...listeners]) fn(); };
  let restoring = false; // each field reports its own expired photos: restore() says it once, for all of them
  const say = (key, vars = {}) => {
    if (NOTES[key] && !(restoring && key === 's4.expired')) onToast(NOTES[key](vars));
  };
  const room = (name) => FIELDS[id][name].reduce((n, slot) => n + CARD_PLACES[id][slot], 0);
  const managers = new Map(Object.keys(FIELDS[id]).map((name) => {
    const manager = reorderable(createPhotoManager({ max: room(name), draftId, onToast: say }));
    manager.subscribe(changed);
    return [name, manager];
  }));
  const all = [...managers.values()];

  return {
    all,
    room,
    field: (name) => managers.get(name),
    first(name, localId) {
      const manager = managers.get(name);
      const at = manager.items.findIndex((photo) => photo.localId === localId);
      if (at < 1) return;
      manager.items.unshift(...manager.items.splice(at, 1));
      manager.changed();
    },
    shift(names, i) {
      const list = names.map((name) => managers.get(name));
      const [out] = list.splice(i, 1);
      list.push(out);
      names.forEach((name, n) => managers.set(name, list[n]));
      for (const photo of [...out.items]) out.remove(photo.localId);
      changed();
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    busy: () => all.some((m) => m.busy()),
    failed: () => all.some((m) => m.failed()),
    /** Uploaded photos only, each with its slot. */
    toDraft: () => [...managers].flatMap(([name, manager]) => {
      const slots = FIELDS[id][name];
      return manager.toDraft().map((photo, i) => ({ ...photo, slot: slots[Math.min(i, slots.length - 1)] }));
    }),
    /** Bring back saved photos; resolves to how many had expired on the server. */
    async restore(saved) {
      restoring = true;
      const gone = await Promise.all([...managers].map(([name, manager]) => (
        manager.restore(FIELDS[id][name].flatMap((slot) => (saved || []).filter((photo) => photo.slot === slot))))));
      restoring = false;
      const n = gone.reduce((a, b) => a + b, 0);
      if (n) say('s4.expired', { n });
      return n;
    },
  };
}
