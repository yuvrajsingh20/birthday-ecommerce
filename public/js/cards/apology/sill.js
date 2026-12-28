/**
 * The window sill at the foot of the maker's page, and on it the plant from the film: with every step of the maker it
 * feels a little better. It stands where there is room for it, under the card or beside it, and is gone where there
 * is none.
 *
 *   createSill(page)   page: the maker's <main>. Returns { show(step), destroy() }
 */
import { h, lerp, prefersReducedMotion } from '../../core/dom.js';
import { createPlant } from './film/plant.js';

const LIMP = { lift: 0, leaf: 0, sprout: 0, open: 0, fresh: 0.1, wet: 0.2 };
const BY_STEP = [LIMP, { ...LIMP, lift: 0.42, leaf: 0.45, fresh: 0.45, wet: 1 }, { ...LIMP, lift: 0.72, leaf: 0.8, fresh: 0.75, wet: 1 }, { lift: 1, leaf: 1, sprout: 1, open: 0, fresh: 1, wet: 1 }];
const MS = 1300;
/** How high it stands by then, with a little air (px). */
const ROOM = [122, 138, 162, 184];
/** Beside the card there has to be this much. */
const BESIDE = 240;
const soft = (p) => p * p * (3 - 2 * p);

export function createSill(page) {
  const plant = createPlant();
  const el = h('div', { class: 'ap-shelf', attrs: { 'aria-hidden': 'true' } }, h('div', { class: 'ap-shelf__plant' }, plant.el));
  const card = page.querySelector('.rk-wz__card');
  let now = LIMP;
  let at = 1;
  let raf = 0;
  plant.draw(now);
  page.prepend(el);

  function fit() {
    const { bottom, right } = card.getBoundingClientRect();
    const beside = innerWidth - right > BESIDE;
    el.classList.toggle('is-beside', beside);
    el.classList.toggle('has-room', beside || innerHeight - bottom > ROOM[at - 1]);
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(card);
  sizes.observe(document.documentElement);

  return {
    show(step) {
      at = step;
      fit();
      const [from, goal] = [now, BY_STEP[step - 1]];
      cancelAnimationFrame(raf);
      const start = performance.now();
      const tick = (t) => {
        const p = prefersReducedMotion() ? 1 : soft(Math.min(1, Math.max(0, t - start) / MS));
        now = Object.fromEntries(Object.keys(goal).map((key) => [key, lerp(from[key], goal[key], p)]));
        plant.draw(now);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    destroy() {
      cancelAnimationFrame(raf);
      sizes.disconnect();
      el.remove();
    },
  };
}
