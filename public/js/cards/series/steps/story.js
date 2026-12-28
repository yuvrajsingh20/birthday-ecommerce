/** Step 4: the story, in four parts: the cover, the reasons, the hidden message and the last page. */
import { h } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { getDraft } from '../../../core/store.js';
import { picksField, textField } from '../../kit/fields.js';
import { offer } from '../words/index.js';
import { lineArea, part, setCard } from './parts.js';
import { reasonsField } from './reasons.js';
import { messageField } from './message.js';

const L = CARD_LIMITS.series;

export function storyStep({ photos, changed }) {
  const { card } = getDraft();
  const ours = offer(card.group);
  /** What this step was built for: the photos of the roll are shown beside the reasons. */
  const from = () => JSON.stringify([getDraft().card.group, photos.field('roll').toDraft().map(({ id }) => id)]);
  const built = from();

  const title = textField({ label: `Title, up to ${L.title} letters`, value: card.title, max: L.title, required: true, last: true, onText: (text) => { setCard({ title: text }); titles.mark(text); changed(); } });
  const titles = picksField({ label: 'Titles', options: ours.titles, value: card.title, chips: true, onPick: title.set });
  const line = (key, max, list, more) => lineArea({ value: card[key], max, lines: 1, optional: true, idea: { list }, onText: (text) => setCard({ [key]: text }), ...more }).el;
  const reasons = reasonsField({ photos, changed });

  return {
    title: 'The story',
    sub: 'It is written already, so you could go straight on. Better with a few words of your own.',
    body: h('div', { class: 'sr-mk-parts' },
      part('On the cover', '',
        h('div', { class: 'sr-mk-title' }, title.el, titles.el),
        line('tagline', L.tagline, ours.taglines, { label: 'The line under it' }),
        line('note', L.note, ours.notes, { label: 'A note by hand', paper: true })),
      reasons.el,
      part('The hidden message', 'Our film titles hang in the cinema’s window, one by one. Read together they say this.', messageField({ photos })),
      part('The last page', '',
        line('closing', L.closing, ours.closings, { label: 'Closing line' }),
        line('signoff', L.signoff, ours.signoffs, { label: 'Last words by hand', paper: true }))),
    foot() {
      const missing = title.input.value.trim() ? reasons.missing() : 'It needs a title.';
      return { label: 'Continue →', off: Boolean(missing), note: missing };
    },
    leave: reasons.tidy,
    stale: () => reasons.stale() || from() !== built,
    destroy: reasons.destroy,
  };
}
