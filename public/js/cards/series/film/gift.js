/**
 * What the film reads, from a maker's draft or from the server's answer (kit/gift.js giftData): the names, the
 * card's own texts, and
 *   cover      { photo, scene }                 the photo behind the title, or the painted poster instead
 *   reasons    [{ text, photo, scene }]         the same for each reason
 *   stills     the photos that found no place in it: the last section shows them
 *   secret     [{ text } or { film, lines, scene }]   the hidden sentence in parts (words/index.js)
 *   scores     what we say to a low score, one in the middle and full marks
 */
import { giftData } from '../../kit/gift.js';
import { fill } from '../copy.js';
import { SCENES } from '../posters/index.js';
import { coverScene, groupOf, sentence } from '../words/index.js';

/** Typographer's quotes in every text of the card: large type shows the difference. */
function curly(value) {
  if (Array.isArray(value)) return value.map(curly);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inside]) => [key, curly(inside)]));
  if (typeof value !== 'string') return value;
  return value.replace(/(^|[\s([])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([“])'/g, '$1‘').replace(/'/g, '’');
}

export function toGift(src) {
  const { recipient, sender, to, from, photos, ...data } = giftData(src);
  const { card } = fill({ ...data, recipient, sender });
  const cover = { photo: (photos.cover || [])[0] || null, scene: coverScene(card) };

  const own = card.reasons.map((_, i) => (photos[`r${i + 1}`] || [])[0] || null);
  const free = own.flatMap((photo, i) => (photo ? [] : [i]));
  const stills = [...(photos.still || [])];
  // The other photos go to the reasons without one, spread evenly: painted posters in between keep them apart.
  const n = Math.min(stills.length, free.length);
  for (let k = 0; k < n; k += 1) own[free[Math.floor((k * free.length) / n)]] = stills.shift();

  const taken = new Set([...(cover.photo ? [] : [cover.scene])]);
  const drawn = new Map(groupOf(card.group).reasons.map(([scene, text]) => [text, scene]));
  const reasons = card.reasons.map((text, i) => ({ text, photo: own[i], scene: own[i] ? '' : drawn.get(text) || '' }));
  for (const { scene } of reasons) taken.add(scene);
  const secret = sentence(card.secret).map(({ spare, ...part }) => {
    if (!part.film) return part;
    const scene = taken.has(part.scene) && !taken.has(spare) ? spare : part.scene;
    taken.add(scene);
    return { ...part, scene };
  });
  // A reason in the buyer's own words gets a poster that nothing else shows.
  const others = SCENES.filter((scene) => !taken.has(scene));
  for (const reason of reasons) if (!reason.photo && !reason.scene) reason.scene = others.shift();

  return { recipient, sender, to, from, cover, stills, ...curly({ ...card, reasons, secret, scores: groupOf(card.group).scores }) };
}
