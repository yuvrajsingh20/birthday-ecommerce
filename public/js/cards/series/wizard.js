/**
 * The series card's maker: five steps on the recaps' card (recap/card.js), one file each in steps/. Everything goes
 * into the draft while it is typed.
 *
 *   createWizard({ root, photos, onHome(), onPreview() })   photos: createCardPhotos (kit/photos.js)
 *     returns { goTo(step), show(), hide(), destroy() }
 */
import { h } from '../../core/dom.js';
import { createCard } from '../../recap/card.js';
import { groupStep } from './steps/group.js';
import { namesStep } from './steps/names.js';
import { photosStep } from './steps/photos.js';
import { storyStep } from './steps/story.js';
import { quizStep } from './steps/quiz.js';

const STEPS = [groupStep, namesStep, photosStep, storyStep, quizStep];

/** "Step 2 of 5" over a strip of film: the frames so far are lit. */
function createProgress() {
  const frames = STEPS.map(() => h('i'));
  const count = h('span');
  return {
    el: h('p', { class: 'sr-mk-progress' }, count, h('span', { class: 'sr-mk-film', attrs: { 'aria-hidden': 'true' } }, frames)),
    show(step, last) {
      count.textContent = `Step ${step} of ${last}`;
      frames.forEach((frame, i) => frame.classList.toggle('is-lit', i < step));
    },
  };
}

export function createWizard({ root, photos, onHome, onPreview }) {
  return createCard({
    root,
    steps: STEPS.map((step) => ({ changed }) => {
      let built = false; // a step that is being built has no button yet
      const view = step({ photos, changed: () => { if (built) changed(); } });
      built = true;
      return view;
    }),
    progress: createProgress(),
    onHome,
    onPreview,
  });
}
