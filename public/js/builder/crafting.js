/**
 * "Crafting {name}'s surprise…", shown for a moment while the preview loads.
 * runCrafting(draft) resolves when its checklist is ticked off: 1.2 s the first time, 0.6 s after.
 */
import { h, sleep, animate } from '../core/dom.js';
import { t } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { isChristmas, isRecap } from '../core/occasion.js';
import { firstName } from './steps.js';

let craftedOnce = false;

export async function runCrafting(draft, photosCount) {
  const name = firstName(draft.recipient);
  const reasons = draft.reasons.filter((r) => r.trim()).length;
  const age = Number(draft.age) || 0;
  const lines = [
    ...(isRecap() ? [
      t('craft.record'),
      t('craft.moments'),
      t('craft.song'),
      t('craft.wishes'),
    ] : isChristmas() ? [
      t('craft.tree', { tree: t(`tree.${draft.tree || 'classic'}`) }),
      reasons ? t('craft.lights', { n: reasons }) : t('craft.star'),
      t('craft.plum'),
    ] : [
      t('craft.cake', { cake: t(`cake.${draft.cake || 'chocolate'}`) }),
      age ? t('craft.candlesAge', { age }) : t('craft.candles'),
      reasons ? t('craft.balloons', { n: reasons }) : null,
    ]),
    photosCount ? t('craft.photos', { n: photosCount }) : null,
    t('craft.letter'),
    t('craft.sign', { from: firstName(draft.sender) || '' }),
  ].filter(Boolean);

  const items = lines.map((text) => h('li', { class: 'craft-line' }, h('span', { class: 'craft-tick', text: '✦', attrs: { 'aria-hidden': 'true' } }), h('span', { text })));
  const fill = h('div', { class: 'craft-fill' });
  const el = h('div', { class: 'craft', attrs: { role: 'status', 'aria-live': 'polite' } },
    h('div', { class: 'craft-card' },
      h('span', { class: 'craft-emoji', text: isRecap() ? '◉' : isChristmas() ? '🎄' : '🎂', attrs: { 'aria-hidden': 'true' } }),
      h('h2', { class: 'craft-title', text: name ? t('craft.title', { name }) : t('craft.titleAnon') }),
      h('ul', { class: 'craft-list' }, items),
      h('div', { class: 'craft-bar' }, fill)));
  document.body.appendChild(el);

  const total = craftedOnce ? 600 : 1200;
  craftedOnce = true;
  const step = total / items.length;

  for (let i = 0; i < items.length; i++) {
    if (i > 0) {
      items[i - 1].classList.remove('is-doing');
      items[i - 1].classList.add('is-done');
      items[i - 1].firstChild.textContent = '✓';
    }
    items[i].classList.add('is-doing');
    fill.style.width = `${((i + 1) / items.length) * 100}%`;
    audio.sfx('tap');
    await sleep(i === items.length - 1 ? Math.max(0, step - 250) : step);
  }
  const lastItem = items[items.length - 1];
  lastItem.classList.remove('is-doing');
  lastItem.classList.add('is-done');
  lastItem.firstChild.textContent = '✓';
  await sleep(260);
  audio.sfx('chime', { notes: 4 });
  return {
    remove: async () => {
      el.classList.add('is-leaving');
      await animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 320 });
      el.remove();
    },
  };
}
