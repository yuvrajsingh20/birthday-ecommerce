/**
 * Recap scene "rwishes": three wishes for 2027 rise up.
 * Wish text is user input: textContent only.
 */
import { h } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/rvinyl.js';

register(strings);

export default {
  id: 'rwishes',
  backdrop: 'dawn',
  chrome: 'light',
  async play(stage, ctx) {
    const wishes = (ctx.gift.wishes || []).slice(0, 3);
    const title = h('h2', { class: 'rw-title' });
    const list = h('ol', { class: 'rw-list' });
    wishes.forEach((text, i) => {
      const item = h('li', { class: 'rw-item' }, h('span', { class: 'rw-num', text: String(i + 1) }), h('span', { class: 'rw-text' }));
      item.querySelector('.rw-text').textContent = text;
      list.appendChild(item);
    });
    stage.append(title, list);
    const paint = () => { title.textContent = ctx.t('rwishes.title'); };
    paint();
    ctx.onLang(paint);
    await ctx.sleep(400);
    if (ctx.signal.aborted) return;
    list.classList.add('is-in');
    await ctx.continueButton({ label: () => ctx.t('rwishes.next') });
  },
};
