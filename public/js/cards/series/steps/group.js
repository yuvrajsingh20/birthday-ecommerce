/** Step 1: who the card is for. What we offer in the steps after it follows from it (../words/). */
import { h } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { getDraft, updateDraft } from '../../../core/store.js';
import { picksField, textField } from '../../kit/fields.js';
import { follow } from '../copy.js';
import { poster } from '../posters/index.js';
import { GROUPS, groupOf } from '../words/index.js';
import { setCard } from './parts.js';

/** Three tickets. Each shows a part of its group's poster, from here to here (of 360). */
const SHOWN = { cups: [176, 350], cooker: [138, 338], scooter: [126, 322] };

function ticket({ id, label, scene, relations }, onChoose) {
  const [from, to] = SHOWN[scene];
  const radio = h('input', { type: 'radio', attrs: { name: 'sr-group', value: id }, on: { change: () => onChoose(id) } });
  radio.checked = id === getDraft().card.group;
  const picture = h('img', { src: poster(scene, 420), attrs: { alt: '' } });
  picture.style.height = `${(360 / (to - from)) * 100}%`;
  picture.style.top = `${(-from / (to - from)) * 100}%`;
  return h('label', { class: 'sr-mk-choice' }, radio,
    h('span', { class: 'sr-mk-choice__text' }, h('b', { text: label }), h('span', { text: `${relations.slice(0, 2).join(', ')}…` })),
    h('span', { class: 'sr-mk-choice__pic' }, picture));
}

export function groupStep() {
  let chips = null;
  const relation = textField({
    label: 'What are they to you?',
    optional: true,
    hint: 'Shown on the cover',
    value: getDraft().card.relation,
    max: CARD_LIMITS.series.relation,
    last: true,
    onText: (text) => { setCard({ relation: text }); chips.mark(text); },
  });
  const under = h('div', { class: 'sr-mk-relation' });

  function paint() {
    const { relations } = groupOf(getDraft().card.group);
    chips = picksField({ label: 'Ideas', options: relations, value: relation.input.value, chips: true, onPick: (text) => relation.set(relation.input.value.trim() === text ? '' : text) });
    under.replaceChildren(relation.el, chips.el);
  }
  function choose(group) {
    updateDraft({ card: follow(getDraft(), group) });
    relation.input.value = getDraft().card.relation;
    paint();
  }
  paint();

  return {
    title: 'Who is it for?',
    sub: 'The whole story is written for them. You can change every word of it.',
    body: h('div', { class: 'ck-step' }, h('div', { class: 'sr-mk-choices', attrs: { role: 'radiogroup', 'aria-label': 'Who is it for?' } }, GROUPS.map((group) => ticket(group, choose))), under),
    foot: () => ({ label: 'Continue →' }),
  };
}
