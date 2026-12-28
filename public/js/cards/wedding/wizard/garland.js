/**
 * Flowers on a thread.
 *
 *   garland(count)   the maker's progress: one flower for each step, open for the steps that are done or on the
 *                    screen, still a bud for the others. { el, show(step, last) } for recap/card.js
 *   strand(count)    a string of marigolds and roses that gets longer while the video is made. { el, show(0..1) }
 */
import { h, fromHTML } from '../../../core/dom.js';

const TURN = 360;
const round = (n, draw) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(TURN / n) * i})">${draw(i)}</g>`).join('');
const ball = (n, at, r, fill) => round(n, () => `<circle cy="${-at}" r="${r}" fill="${fill}"/>`);

/** All drawn around 0,0, about 22 wide, light from the upper left. */
const FLOWERS = {
  marigold: `${ball(11, 7.6, 3.3, '#cf5f0c')}${ball(11, 7, 2.9, '#ee8219')}${ball(9, 4.6, 2.7, '#f9a22c')}${ball(7, 2.3, 2, '#ffc45a')}<circle r="1.7" fill="#d9700f"/>`,
  jasmine: `${round(6, () => '<path d="M0 0C-4.6-3.2-4.2-8 0-11 4.2-8 4.6-3.2 0 0z" fill="#fffaf0"/><path d="M0 0C4.6-3.2 4.2-8 0-11 1.7-7 1.5-3 0 0z" fill="#e6d5bd"/>')}<circle r="2.3" fill="#e9b13c"/><circle cx="-.6" cy="-.6" r="1.1" fill="#ffe08a"/>`,
  lotus: '<path d="M-1 6.5C-7.5 8-11.5 4.5-12-1.5-6.5-2-2 1-1 6.5z" fill="#d86a89"/><path d="M1 6.5C7.5 8 11.5 4.5 12-1.5 6.5-2 2 1 1 6.5z" fill="#c24a6f"/><path d="M-.5 6.8C-6.5 5-9 0-7.5-6.5-2.5-4-.5 1-.5 6.8z" fill="#f09bb1"/><path d="M.5 6.8C6.5 5 9 0 7.5-6.5 2.5-4 .5 1 .5 6.8z" fill="#dd7391"/><path d="M0 7.2C-4.8 3-4.6-5 0-10.5 4.6-5 4.8 3 0 7.2z" fill="#fbc4d0"/><path d="M0 7.2C4.8 3 4.6-5 0-10.5 1.4-5 1.2 2 0 7.2z" fill="#efa0b5"/>',
  rose: `${ball(5, 5, 5.6, '#8a1a34')}${ball(5, 4.3, 5.1, '#b32a46')}<circle r="6.6" fill="#c93a56"/><path d="M-5.8-1.6C-4.4-6.2 3-7 5.2-2.6 3.4-4.4-2.6-4.8-3.2-.4-3.6 3.6 3 4.6 4 .8 4.3-1.4 1-2.6-.2-.6" fill="none" stroke="#7a1329" stroke-width="1.3" stroke-linecap="round"/><path d="M-6.8 2.2C-5 6.8 2.6 8 6 4.2" fill="none" stroke="#7a1329" stroke-width="1.2" stroke-linecap="round"/>`,
  champa: `${round(5, () => '<path d="M0 .8C-5.8-1.8-6-8.4-1.4-11.2 3.4-10.6 4.6-4.6 0 .8z" fill="#fff9ec"/><path d="M0 .8C-3-1.2-3.6-4.4-2.2-7.2.8-6.2 2-2.8 0 .8z" fill="#f8c84a"/><path d="M0 .8C4.6-4.6 3.4-10.6-1.4-11.2 1.4-8.2 1.8-3.6 0 .8z" fill="#ead9bb"/>')}`,
};
const BUDS = { marigold: '#ee8219', jasmine: '#fff6e6', lotus: '#f09bb1', rose: '#b32a46', champa: '#fbe6a8' };
const bud = (fill) => `<path d="M0-6.2C3.2-3.6 3.5 0 1.8 3h-3.6C-3.5 0-3.2-3.6 0-6.2z" fill="${fill}"/><path d="M0 5.8C-2.6 5.6-4 3.4-3.6.6-1.8 1-.6 2 0 3.2.6 2 1.8 1 3.6.6 4 3.4 2.6 5.6 0 5.8z" fill="#6f8f4e"/><path d="M0 5.8C-2.6 5.6-4 3.4-3.6.6-1.8 1-.6 2 0 3.2z" fill="#93b06c"/>`;

const GAP = 33;
const KINDS = Object.keys(FLOWERS);

export function garland(count) {
  const wide = GAP * (count - 1) + 34;
  const low = (i) => 17 + (i % 2 ? 2.5 : 0); // the thread dips a little between its ends
  const x = (i) => 17 + GAP * i;
  const thread = Array.from({ length: count - 1 }, (_, i) => `M${x(i)} ${low(i)}q${GAP / 2} 7 ${GAP} ${low(i + 1) - low(i)}`).join('');
  const picture = fromHTML(`<svg class="wm-garland" viewBox="0 0 ${wide} 34" aria-hidden="true" focusable="false"><path d="${thread}" fill="none" stroke="#b5883a" stroke-width="1.2"/>${Array.from({ length: count }, (_, i) => `<g transform="translate(${x(i)} ${low(i)})"><g class="wm-garland__one"><g class="wm-garland__bud">${bud(BUDS[KINDS[i % KINDS.length]])}</g><g class="wm-garland__open">${FLOWERS[KINDS[i % KINDS.length]]}</g></g></g>`).join('')}</svg>`);
  const flowers = [...picture.querySelectorAll('.wm-garland__one')];
  const words = h('p', { class: 'wm-steps' });
  return {
    el: h('div', { class: 'wm-progress' }, picture, words),
    show(step, last) {
      flowers.forEach((flower, i) => {
        flower.classList.toggle('is-open', i < step);
        flower.classList.toggle('is-now', i === step - 1);
      });
      words.textContent = `Step ${step} of ${last}`;
    },
  };
}

export function strand(count = 14) {
  const sag = (i) => 12 + 9 * (1 - ((2 * i) / (count - 1) - 1) ** 2);
  const at = (i) => 12 + i * 20;
  const wide = at(count - 1) + 12;
  const thread = `M${at(0)} ${sag(0)}${Array.from({ length: count - 1 }, (_, i) => `L${at(i + 1)} ${sag(i + 1)}`).join('')}`;
  const picture = fromHTML(`<svg class="wm-strand" viewBox="0 0 ${wide} 34" aria-hidden="true" focusable="false"><path d="${thread}" fill="none" stroke="#b5883a" stroke-width="1.2"/>${Array.from({ length: count }, (_, i) => `<g transform="translate(${at(i)} ${sag(i)})"><circle r="1.6" fill="#b5883a"/><g class="wm-strand__one"><g transform="scale(.92)">${i % 3 === 1 ? FLOWERS.rose : FLOWERS.marigold}</g></g></g>`).join('')}</svg>`);
  const flowers = [...picture.querySelectorAll('.wm-strand__one')];
  return {
    el: picture,
    show(part) { flowers.forEach((flower, i) => flower.classList.toggle('is-on', part >= (i + 1) / count)); },
  };
}
