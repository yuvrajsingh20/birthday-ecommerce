/**
 * The card in the envelope, for a guest whose phone is still busy with the film's drawings when the envelope opens: the
 * two names, the day, and between them a gold ornament that is filled in as the drawings get ready. On a quick phone the
 * film itself comes out of the envelope, and nobody sees this (index.js).
 *
 *   createCard()   returns {
 *     el
 *     show({ gift, colour, high, density })   writes it. colour: one of COLOURS; high, density: as in movie.js
 *     done(share)                             0..1 of the drawings are ready
 *   }
 */
import { h, fromHTML } from '../../../../core/dom.js';
import { markup } from '../art.js';
import { loadFaces } from '../text.js';
import { print, draw } from './arrive.js';
import { row, setColumn } from './column.js';
import { ornaments } from './ornaments.js';
import { namesRows } from './parts.js';
import { TYPE, loadType, text } from './type.js';

const RULE = 196; // how wide the ornament is

export function createCard() {
  const words = h('canvas', { class: 'wd-card__words' });
  const [pale, gold] = ['', 'is-done'].map((name) => h('div', { class: ['wd-card__rule', name] }));
  const el = h('div', { class: 'wd-card', attrs: { 'aria-hidden': 'true' } }, words, pale, gold);
  let most = 0;

  return {
    el,
    async show({ gift, colour, high, density }) {
      await Promise.all([loadType(gift.names), loadFaces(gift.names)]); // the envelope has them already
      const env = { ink: { title: colour.ink, accent: colour.goldDeep }, box: { x: 32, y: 60, w: 326, h: high - 120 } };
      const rule = ornaments(colour)['text-rule'];
      const line = (string, face, size, ink, gap) => row(text(string, { face, size, colour: ink, max: env.box.w, lines: 1 }), gap);
      const pieces = setColumn(env.box, (k) => [
        ...namesRows(gift.names, env, 0, 1.14 * k),
        row({ w: RULE, h: (RULE * rule.h) / rule.w, rule: true }, 25 * k),
        ...(gift.day ? [line(gift.day.weekday, TYPE.italic, 23 * k, env.ink.accent, 25 * k), line(gift.day.text, TYPE.serif, 25 * k, env.ink.title, 11 * k)] : []),
      ], { largest: 1 });

      Object.assign(words, { width: Math.round(390 * density), height: Math.round(high * density) });
      const ctx = words.getContext('2d');
      ctx.setTransform(density, 0, 0, density, 0, 0);
      const prints = print(pieces, density);
      draw(ctx, prints, { t: Infinity });
      for (const { pixels } of prints) pixels.width = 0;
      const { x, y } = pieces.find((piece) => piece.rule);
      for (const one of [pale, gold]) {
        one.replaceChildren(fromHTML(markup(rule, RULE, (RULE * rule.h) / rule.w)));
        Object.assign(one.style, { left: `${x}px`, top: `${y}px`, width: `${RULE}px` });
      }
    },
    done(share) {
      most = Math.max(most, share); // another window begins from the beginning
      gold.style.setProperty('--wd-done', most.toFixed(3));
    },
  };
}
