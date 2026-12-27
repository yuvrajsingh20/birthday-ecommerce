/**
 * Recap scene "rmoments": three moments, opened one by one.
 * Moment text is user input: textContent only.
 */
import { h } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/rvinyl.js';

register(strings);

export default {
  id: 'rmoments',
  backdrop: 'night',
  chrome: 'dark',
  async play(stage, ctx) {
    const moments = (ctx.gift.moments || []).slice(0, 3);
    const title = h('h2', { class: 'rm-title' });
    const sub = h('p', { class: 'rm-sub' });
    const list = h('div', { class: 'rm-list' });
    const cards = moments.map((text, i) => {
      const card = h('button', { class: 'rm-card', type: 'button' },
        h('span', { class: 'rm-num', text: String(i + 1) }),
        h('span', { class: 'rm-face' }),
        h('span', { class: 'rm-text' }));
      card.querySelector('.rm-text').textContent = text;
      list.appendChild(card);
      return card;
    });
    stage.append(title, sub, list);
    const paint = () => {
      title.textContent = ctx.t('rmoments.title');
      sub.textContent = ctx.t('rmoments.sub');
      cards.forEach((card, i) => {
        if (!card.classList.contains('is-open')) card.querySelector('.rm-face').textContent = ctx.t('rmoments.closed', { n: i + 1 });
        card.setAttribute('aria-label', ctx.t('rmoments.open', { n: i + 1 }));
      });
    };
    paint();
    ctx.onLang(paint);

    let opened = 0;
    await new Promise((resolve) => {
      const check = () => { if (opened >= cards.length) resolve(); };
      cards.forEach((card) => {
        ctx.listen(card, 'click', () => {
          if (card.classList.contains('is-open')) return;
          card.classList.add('is-open');
          card.querySelector('.rm-face').textContent = '';
          ctx.audio.sfx('paper');
          opened += 1;
          check();
        });
      });
      ctx.cleanup(resolve);
      if (!cards.length) resolve();
    });
    if (ctx.signal.aborted) return;
    await ctx.continueButton({ label: () => ctx.t('rmoments.next') });
  },
};
