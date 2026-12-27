/**
 * The surprises. They open in order: the next one glows and lifts, the ones after it are faded and do
 * nothing yet, and an opened one can be opened again. Without a song there are two of them.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { iconCamera, iconCassette, iconEnvelope } from '../icons.js';

const SURPRISES = {
  memories: { name: 'the memories', icon: iconCamera, scene: 'memories' },
  song: { name: 'our song', icon: iconCassette, scene: 'song' },
  message: { name: 'a message for you', icon: iconEnvelope, scene: 'letter' },
};
const COUNT = { 2: 'Two', 3: 'Three' };

/** A four-pointed star; `hollow` cuts a smaller one out of its middle. */
const STAR = 'M7 0C8.4 4.1 9.9 5.6 14 7 9.9 8.4 8.4 9.9 7 14 5.6 9.9 4.1 8.4 0 7 4.1 5.6 5.6 4.1 7 0z';
const HOLE = 'M7 2.2C7.9 5.2 8.8 6.1 11.2 7 8.8 7.9 7.9 8.8 7 11.8 6.1 8.8 5.2 7.9 2.8 7 5.2 6.1 6.1 5.2 7 2.2z';
const sparkle = (hollow) => fromHTML(`<svg class="rf-chooser-spark" viewBox="0 0 14 14" aria-hidden="true"><path fill-rule="evenodd" d="${STAR}${hollow ? HOLE : ''}"/></svg>`);

export default {
  id: 'chooser',
  create(f) {
    const next = f.items.find((item) => !f.done.has(item));
    const open = (item) => f.go(SURPRISES[item].scene);

    const cards = f.items.map((item, i) => {
      const { name, icon } = SURPRISES[item];
      const opened = f.done.has(item);
      return h('button', {
        class: ['rf-chooser-card', opened ? 'is-opened' : item === next ? 'is-next' : 'is-later'],
        type: 'button',
        disabled: !opened && item !== next,
        on: { click: () => { f.sfx('tap'); open(item); } },
      },
      h('span', { class: 'rf-chooser-icon' }, fromHTML(icon())),
      h('span', { class: 'rf-chooser-name' }, h('i', { text: String(i + 1) }), ` ${name}`),
      h('span', { class: 'rf-chooser-state', text: opened ? '✓ opened' : '' }));
    });

    // Someone came back here with everything opened: there is nothing left to pick, so the film goes on.
    if (!next) f.after(1500, () => f.go('opened'));

    return {
      el: [
        sparkle(), sparkle(), sparkle(true),
        f.head({ eyebrow: `${COUNT[f.items.length]} things from our year`, title: ['Pick a ', { em: 'surprise' }], className: 'rf-chooser-head' }),
        h('div', { class: 'rf-chooser-cards' }, cards),
        h('p', { class: 'rf-chooser-count', text: `${f.done.size} of ${f.items.length} opened` }),
      ],
      auto: next ? [[1500, () => open(next)]] : [],
    };
  },
};
