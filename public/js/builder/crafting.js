/**
 * The crafting loader between the wizard and the preview (spec §3.2 "Crafting loader"): the box being
 * made on the bench, with its checklist on a rag-paper slip at the lower left (Anek 15, ink,
 * line-drawn ticks). The lines name the real work: printing the name on the lid, folding the cake,
 * standing up the balloons, binding the photos, folding the letter, tying it shut.
 *
 * runCrafting(draft, photosCount, { onStage }?) resolves when the checklist is done (4.6 s the first
 * time, 1.8 s after, at most 1.2 s with reduced motion) with { remove(): Promise, veil(color): Promise,
 * el, stage }.
 * `.craft__stage` (empty, full screen, behind the slip) is where the workbench mounts its canvas
 * (builder/workbench.js craft(): the finished box, one slow 20° arc while the checklist runs);
 * onStage(stageEl, { ms }) is called as soon as it is in the page, with how long the checklist takes.
 * veil(color) fades the whole screen to the room colour in 300 ms: it covers the hand-over of the same
 * WebGL canvas from the bench to the preview's room (spec §3.2 "Crafting loader").
 */
import { h, sleep, prefersReducedMotion, animate, cleanName } from '../core/dom.js';
import { t } from '../core/i18n.js';
import * as audio from '../core/audio.js';
import { icon } from '../core/ui.js';
import { firstName } from './steps.js';

let craftedOnce = false;

export async function runCrafting(draft, photosCount, { onStage } = {}) {
  const name = firstName(draft.recipient);
  const fullName = cleanName(draft.recipient || '');
  const reasons = draft.reasons.filter((r) => r.trim()).length;
  const lines = [
    fullName ? t('craft.name', { name: fullName }) : t('craft.nameAnon'),
    t('craft.cake', { cake: t(`cake.${draft.cake || 'chocolate'}`) }),
    reasons ? t('craft.balloons', { n: reasons }) : null,
    photosCount ? t('craft.photos', { n: photosCount }) : null,
    t('craft.letter'),
    t('craft.tie'),
  ].filter(Boolean);

  const items = lines.map((text) => h('li', { class: 'craft-line' },
    h('span', { class: 'craft-tick', attrs: { 'aria-hidden': 'true' } }, icon('check')),
    h('span', { text })));
  const stage = h('div', { class: 'craft__stage', attrs: { 'aria-hidden': 'true' } });
  const el = h('div', { class: 'craft', attrs: { role: 'status', 'aria-live': 'polite' } },
    stage,
    h('div', { class: 'craft-slip' },
      h('h2', { class: 'craft-title', text: name ? t('craft.title', { name }) : t('craft.titleAnon') }),
      h('ul', { class: 'craft-list' }, items)));
  document.body.appendChild(el);

  let total = craftedOnce ? 1800 : 4600;
  if (prefersReducedMotion()) total = Math.min(total, 1200);
  craftedOnce = true;
  const step = total / items.length;
  if (onStage) { try { onStage(stage, { ms: total }); } catch (err) { console.error(err); } }

  for (let i = 0; i < items.length; i++) {
    if (i > 0) {
      items[i - 1].classList.remove('is-doing');
      items[i - 1].classList.add('is-done');
    }
    items[i].classList.add('is-doing');
    audio.sfx('tap');
    await sleep(i === items.length - 1 ? Math.max(0, step - 250) : step);
  }
  const lastItem = items[items.length - 1];
  lastItem.classList.remove('is-doing');
  lastItem.classList.add('is-done');
  await sleep(260);
  audio.sfx('chime', { notes: 4 });
  return {
    el,
    stage,
    /** A flat fade to the room colour over everything (300 ms), before the canvas changes hands. */
    veil: (color = '#21150E') => {
      const v = h('div', { class: 'craft__veil', attrs: { 'aria-hidden': 'true' } });
      v.style.backgroundColor = color;
      el.appendChild(v);
      return animate(v, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease' }).then(() => {});
    },
    remove: async () => {
      el.classList.add('is-leaving');
      await animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 320 });
      el.remove();
    },
  };
}
