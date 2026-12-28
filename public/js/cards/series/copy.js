/**
 * The series card's draft. fill, clean and words are for kit/flow.js; what we offer is in words/index.js.
 *
 *   follow(draft, group)   the card for another group: our own texts become the ones for it, what the buyer wrote
 *                          stays
 */
import { CARD_LIMITS, SERIES_GROUPS, SERIES_SECRETS } from '../../core/cards.js';
import { clipChars } from '../../core/dom.js';
import { named, offer } from './words/index.js';

const L = CARD_LIMITS.series;
/** How many of our reasons and questions are there from the start. */
const START = { reasons: 5, quiz: 4 };

const isText = (value) => typeof value === 'string';
/** Every text of the card is one paragraph. */
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const secretOf = (group, secret) => {
  const n = Number(String(secret).split('-')[1]);
  return `${group}-${n >= 1 && n <= SERIES_SECRETS ? Math.floor(n) : 1}`;
};

/** A question as the maker needs it: two to four answers, one of them right. */
function question({ q, options, right, note }) {
  const answers = (Array.isArray(options) ? options : []).filter(isText).slice(0, L.options).map((text) => clipChars(text, L.option));
  while (answers.length < 2) answers.push('');
  return {
    q: isText(q) ? clipChars(q, L.question) : '',
    options: answers,
    right: Number.isInteger(right) && right >= 0 && right < answers.length ? right : 0,
    note: isText(note) ? clipChars(note, L.answer) : '',
  };
}

export function fill(draft) {
  const card = draft.card && typeof draft.card === 'object' ? draft.card : {};
  const group = SERIES_GROUPS.includes(card.group) ? card.group : SERIES_GROUPS[0];
  const ours = offer(group);
  const text = (key, first) => (isText(card[key]) ? clipChars(card[key], L[key]) : first);
  const reasons = (Array.isArray(card.reasons) ? card.reasons : []).filter(isText).slice(0, L.reasons).map((reason) => clipChars(reason, L.reason));
  return {
    card: {
      group,
      relation: text('relation', ''),
      title: text('title', ours.titles[0]),
      tagline: text('tagline', ours.taglines[0]),
      note: text('note', ours.notes[0]),
      reasons: reasons.length ? reasons : ours.reasons.slice(0, START.reasons),
      closing: text('closing', ours.closings[0]),
      signoff: text('signoff', ours.signoffs[0]),
      secret: secretOf(group, card.secret),
      quiz: Array.isArray(card.quiz)
        ? card.quiz.filter((item) => item && typeof item === 'object').slice(0, L.quiz).map(question)
        : ours.quiz.slice(0, START.quiz),
    },
  };
}

export function clean(draft) {
  const { card } = fill(draft);
  const trimmed = Object.fromEntries(['relation', 'title', 'tagline', 'note', 'closing', 'signoff'].map((key) => [key, tidy(card[key])]));
  const quiz = card.quiz
    .map(({ q, options, right, note }) => ({ q: tidy(q), options: options.map((text) => named(tidy(text), draft)), right, note: tidy(note) }))
    .filter(({ q, options, right }) => q && options[right] && options.filter(Boolean).length > 1)
    .map(({ options, right, ...item }) => ({ ...item, options: options.filter(Boolean), right: options.slice(0, right).filter(Boolean).length }));
  return { card: { ...card, ...trimmed, reasons: card.reasons.map(tidy).filter(Boolean), quiz }, letter: '' };
}

export function words(draft) {
  const { title, tagline } = clean(draft).card;
  return tagline ? `${title}: ${tagline}` : title;
}

export function follow({ card }, group) {
  const [was, now] = [offer(card.group), offer(group)];
  const swap = (text, list) => now[list][was[list].indexOf(text) % now[list].length] ?? text;
  const ours = (item) => was.quiz.findIndex(({ q, options, right, note }) => q === item.q && note === item.note && right === item.right && String(options) === String(item.options));
  return {
    ...card,
    group,
    relation: was.relations.includes(card.relation) ? '' : card.relation,
    title: swap(card.title, 'titles'),
    tagline: swap(card.tagline, 'taglines'),
    note: swap(card.note, 'notes'),
    reasons: card.reasons.map((text) => swap(text, 'reasons')),
    closing: swap(card.closing, 'closings'),
    signoff: swap(card.signoff, 'signoffs'),
    secret: secretOf(group, card.secret),
    quiz: card.quiz.map((item) => now.quiz[ours(item)] || item),
  };
}
