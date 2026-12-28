/**
 * The invitation's five steps on the card every maker has (recap/card.js). A step (wizard/*.js) knows nothing of
 * buttons or of where its words are kept, so the page that changes an invitation later (edit.js) shows the same ones:
 *
 *   step({ store, photos, changed }) returns
 *     { title, sub, body, lack(), skip(), leave(), stale(), destroy() }
 *       store     { get(), set(patch) }: the saved draft here, one in memory on the edit page
 *       changed   call it whenever something was typed or chosen
 *       lack()    what is missing or wrong, in words, or ''
 *       skip()    a step that may stay empty: what its button says while it is, or ''
 *       leave()   tidies up what was typed; stale(): an earlier step changed what this one shows
 *
 *   createWizard({ root, photos, onHome, onPreview })   { goTo(step), show(), hide(), destroy() }
 */
import { getDraft, updateDraft } from '../../core/store.js';
import { createCard } from '../../recap/card.js';
import { LACK } from './copy.js';
import { garland } from './wizard/garland.js';
import { namesStep } from './wizard/names.js';
import { placeStep } from './wizard/place.js';
import { eventsStep } from './wizard/events.js';
import { replyStep } from './wizard/reply.js';
import { photoStep } from './wizard/photo.js';

const STEPS = [namesStep, placeStep, eventsStep, replyStep, photoStep];
const LATER = 'You can change this after payment, too.';

/** The first step with something missing in this draft, or 0. */
const unfinished = (draft) => Object.values(LACK).findIndex((lack) => lack(draft)) + 1;

export function createWizard({ root, photos, onHome, onPreview }) {
  const store = { get: getDraft, set: updateDraft };

  const card = createCard({
    root,
    progress: garland(STEPS.length),
    backLabel: (step) => (step > 1 ? 'Back to the step before' : 'Back to the shop'),
    onHome,
    // A date can be gone again by now: cleared in another tab, or lost with a damaged draft.
    onPreview() {
      const gap = unfinished(getDraft());
      if (gap) card.goTo(gap);
      else onPreview();
    },
    steps: STEPS.map((step, i) => ({ changed }) => {
      let said = ''; // what is under the card now
      const foot = () => {
        const lack = view.lack();
        const skip = !lack && view.skip ? view.skip() : '';
        return { label: skip || (i === STEPS.length - 1 ? 'See the invitation' : 'Continue'), later: Boolean(skip), off: Boolean(lack), note: lack, hint: LATER };
      };
      // Only when it says something else: the button's text is written again each time, and in Safari a tap is lost
      // when that happens under the finger (a field that tidies itself up as it loses the focus).
      const view = step({ store, photos, changed: () => { if (JSON.stringify(foot()) !== said) changed(); } });
      return { ...view, foot() { const now = foot(); said = JSON.stringify(now); return now; } };
    }),
  });

  return {
    ...card,
    goTo(step) {
      const gap = unfinished(getDraft());
      card.goTo(gap ? Math.min(step, gap) : step);
    },
  };
}
