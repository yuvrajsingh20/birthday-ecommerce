/**
 * "Now showing": the films of the hidden sentence hang in the cinema's window. Their lamps go on one by one, then
 * the sentence is written, with the titles in their places.
 */
import { h } from '../../../../core/dom.js';
import { poster, posterAlt, posterInk } from '../../posters/index.js';
import { INK } from '../../posters/kit.js';
import { fitText } from '../bits.js';

const LAMPS = 580; // ms from one lamp to the next

/** Loose letters on the board over the window: each a little crooked. */
const board = (text) => [...text].map((letter, i) => (letter === ' ' ? ' ' : h('span', { text: letter, style: { transform: `translateY(${((i * 7) % 3) - 1}px) rotate(${(((i * 37) % 11) - 5) * 0.5}deg)` } })));

export function showing(f) {
  const { secret } = f.gift;
  const films = secret.filter((part) => part.film);
  const titles = films.map(({ lines, scene }) => h('b', { class: 'sr-case__title', style: { color: posterInk(scene) } }, lines.map((line) => h('span', { text: line }))));
  const cases = films.map(({ scene }, i) => h('figure', { class: ['sr-case', posterInk(scene) === INK.cream && 'is-dark'] }, h('i', { class: 'sr-case__lamp' }), h('div', { class: 'sr-case__poster' }, h('img', { src: poster(scene), attrs: { alt: posterAlt(scene), draggable: 'false' } }), titles[i])));
  const whole = secret.map((part) => part.film || part.text).join('');
  // The comma or full stop after a title belongs to it: it must not begin a line.
  const parts = secret.map((part, i) => {
    if (part.film) return { film: part.film, mark: ((secret[i + 1] || {}).text || '').match(/^[.,;:!?’”]*/)[0] };
    return { text: i ? part.text.replace(/^[.,;:!?’”]+/, '') : part.text };
  });
  const words = parts.map(({ film, mark, text }) => (film
    ? h('span', { class: 'is-film is-waiting', text: film }, mark && h('i', { text: mark }))
    : h('span', { class: 'is-waiting', text })));
  const button = h('button', { class: 'sr-btn', type: 'button', text: 'Show it again', on: { click: () => { play(); } } });
  const el = h('section', { class: 'sr-showing' },
    h('h2', { class: 'sr-board', attrs: { 'aria-label': 'Now showing' } }, h('span', { attrs: { 'aria-hidden': 'true' } }, board('Now showing'))),
    h('div', { class: ['sr-window', `is-${films.length}`] }, cases),
    h('p', { class: 'sr-sentence' }, h('span', { class: 'sr-only', text: whole }), h('span', { attrs: { 'aria-hidden': 'true' } }, words)),
    button);

  let run = 0;
  async function play() {
    run += 1;
    const mine = run;
    for (const node of cases) node.classList.remove('is-lit', 'is-named');
    for (const [i, word] of words.entries()) {
      if (parts[i].text) word.textContent = parts[i].text;
      word.classList.add('is-waiting');
    }
    button.classList.add('is-waiting');
    await f.wait(f.reduced ? 0 : 450);
    for (const node of cases) {
      if (mine !== run) return;
      node.classList.add('is-lit');
      f.sfx('light');
      await f.wait(f.reduced ? 0 : LAMPS);
    }
    let film = 0;
    for (const [i, word] of words.entries()) {
      if (mine !== run) return;
      word.classList.remove('is-waiting');
      if (parts[i].film) {
        cases[film].classList.add('is-named');
        film += 1;
        f.sfx('tap');
        await f.wait(f.reduced ? 0 : 420);
      } else {
        await f.type(word, parts[i].text, { cps: 32, caret: false });
      }
    }
    if (mine === run) button.classList.remove('is-waiting');
  }

  return {
    el,
    fit() {
      for (const title of titles) {
        const most = title.clientHeight / title.children.length;
        for (const line of title.children) fitText(line, { from: most * 1.12, to: 8, height: most * 1.2 });
      }
    },
    seen: play,
    stop: () => el.offsetTop,
    async auto(hand) {
      const letters = secret.reduce((n, part) => n + (part.film ? 0 : part.text.length), 0);
      await hand.wait(450 + films.length * (LAMPS + 420) + letters * 38 + 1200);
    },
  };
}
