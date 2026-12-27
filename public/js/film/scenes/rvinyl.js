/**
 * Recap scene "rvinyl": a spinning record with both names on the label.
 * Tap the record (or the continue button) to drop the needle and go on.
 * Names are user text and only ever go in with textContent.
 */
import { h, prefersReducedMotion } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/rvinyl.js';

register(strings);

export default {
  id: 'rvinyl',
  backdrop: 'night',
  chrome: 'dark',
  async play(stage, ctx) {
    const kicker = h('p', { class: 'rv-kicker' });
    const title = h('h2', { class: 'rv-title' });
    const record = h('button', { class: 'rv-record', type: 'button', attrs: { 'aria-label': '' } },
      h('span', { class: 'rv-grooves', attrs: { 'aria-hidden': 'true' } }),
      h('span', { class: 'rv-label' },
        h('span', { class: 'rv-to' }),
        h('span', { class: 'rv-from' })));
    const arm = h('span', { class: 'rv-arm', attrs: { 'aria-hidden': 'true' } });
    const deck = h('div', { class: 'rv-deck' }, record, arm);
    const hint = h('p', { class: 'rv-hint' });
    stage.append(kicker, title, deck, hint);
    if (!prefersReducedMotion()) record.classList.add('is-spinning');

    const paint = () => {
      kicker.textContent = ctx.t('rvinyl.kicker');
      title.textContent = ctx.t('rvinyl.title', { name: ctx.names.toFirst || ctx.names.to });
      record.querySelector('.rv-to').textContent = ctx.names.to || ctx.t('rvinyl.you');
      record.querySelector('.rv-from').textContent = ctx.names.from ? ctx.t('rvinyl.from', { from: ctx.names.from }) : '';
      hint.textContent = ctx.t('rvinyl.hint');
      record.setAttribute('aria-label', ctx.t('rvinyl.play'));
    };
    paint();
    ctx.onLang(paint);
    ctx.audio.playMusic('theme');

    await new Promise((resolve) => {
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        ctx.audio.sfx('tap');
        record.classList.add('is-playing');
        deck.classList.add('is-playing');
        resolve();
      };
      ctx.listen(record, 'click', go);
      ctx.cleanup(() => { done = true; resolve(); });
    });
    if (ctx.signal.aborted) return;
    await ctx.continueButton({ label: () => ctx.t('rvinyl.next') });
  },
};
