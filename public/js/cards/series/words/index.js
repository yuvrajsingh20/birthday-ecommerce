/**
 * What we offer, for each group: a partner, the family, friends. Plain data; whatever a buyer types replaces it.
 *
 *   GROUPS       in the order the maker shows them. Each has
 *                  label, scene     its name, and the poster (../posters/index.js) that stands for it
 *                  relations        what they can be to the buyer
 *                  titles           [title, scene]: the poster of the cover while there is no photo
 *                  taglines, notes, closings, signoffs
 *                  heading          "Five reasons …"
 *                  reasons          [scene, text]: the poster that shows what the text says. The first five are
 *                                   there from the start, and so are the first four questions of the quiz
 *                  quiz             { q, options, right, note }. The answers {to} and {from} are the two of them:
 *                                   they stay so in the draft, and always show the names of the moment
 *                  scores           what we say to a low score, one in the middle and full marks
 *                  secrets          the hidden sentence. Film titles stand in it in [brackets], with a / where the
 *                                   poster breaks the line; scenes are their posters, spare the ones to take when
 *                                   the cover or a reason shows that poster already
 *   groupOf(id)
 *   offer(id)                             the group with its titles and reasons as plain texts
 *   named(answer, { recipient, sender })  an answer as it is read: a first name for {to} and {from}
 *   coverScene(card)                      the poster of the cover
 *   sentence(id)                          a secret in parts: [{ text } or { film, lines, scene, spare }]
 *   reasonsTitle(card, n)                 'Five reasons it's you'
 */
import { giftName } from '../../../core/occasion.js';
import { clipChars } from '../../../core/dom.js';
import { CARD_LIMITS } from '../../../core/cards.js';
import { partner } from './partner.js';
import { family } from './family.js';
import { friends } from './friends.js';

export const GROUPS = Object.freeze([partner, family, friends]);
export const groupOf = (id) => GROUPS.find((group) => group.id === id) || GROUPS[0];

export function offer(id) {
  const group = groupOf(id);
  return { ...group, titles: group.titles.map(([title]) => title), reasons: group.reasons.map(([, text]) => text) };
}

/** Before there are names, "You" and "Me". */
export function named(answer, { recipient, sender }) {
  const first = (name) => clipChars(giftName(name), CARD_LIMITS.series.option);
  if (answer === '{to}') return first(recipient) || 'You';
  if (answer === '{from}') return first(sender) || 'Me';
  return answer;
}

export function coverScene({ group: id, title }) {
  const { titles } = groupOf(id);
  return (titles.find(([ours]) => ours === title) || titles[0])[1];
}

export function sentence(id) {
  const [group, n] = String(id).split('-');
  const { text, scenes, spare } = groupOf(group).secrets[n - 1] || groupOf(group).secrets[0];
  let i = -1;
  return text.split(/(\[[^\]]+\])/).filter(Boolean).map((part) => {
    if (!part.startsWith('[')) return { text: part };
    i += 1;
    const lines = part.slice(1, -1).split(' / ');
    return { film: lines.join(' '), lines, scene: scenes[i], spare: spare[i] };
  });
}

export function reasonsTitle(id, n) {
  const many = ['', 'One reason', 'Two reasons', 'Three reasons', 'Four reasons', 'Five reasons'][n];
  return `${many} ${groupOf(id).heading}`;
}
