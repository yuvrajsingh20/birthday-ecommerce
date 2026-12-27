/**
 * Recap scene "rsong": the song of the year on a record sleeve.
 * Wishora's own music plays. If the buyer pasted a YouTube link, a button opens that song
 * on YouTube. The player is never embedded and never hidden.
 * Song title is user text: textContent only. The link is a sanitised https YouTube URL.
 */
import { h } from '../../core/dom.js';
import { register } from '../../core/i18n.js';
import strings from '../../i18n/scenes/rvinyl.js';

register(strings);

export default {
  id: 'rsong',
  backdrop: 'night',
  chrome: 'dark',
  async play(stage, ctx) {
    const title = h('h2', { class: 'rs-title' });
    const sleeve = h('div', { class: 'rs-sleeve' },
      h('div', { class: 'rs-disc', attrs: { 'aria-hidden': 'true' } }),
      h('p', { class: 'rs-kicker' }),
      h('p', { class: 'rs-song' }),
      h('p', { class: 'rs-note' }));
    const yt = ctx.gift.songUrl
      ? h('a', { class: 'btn btn-secondary rs-yt', attrs: { href: ctx.gift.songUrl, target: '_blank', rel: 'noopener noreferrer' } })
      : null;
    stage.append(title, sleeve);
    if (yt) stage.append(yt);
    const paint = () => {
      title.textContent = ctx.t('rsong.title');
      sleeve.querySelector('.rs-kicker').textContent = ctx.t('rsong.kicker');
      sleeve.querySelector('.rs-song').textContent = ctx.gift.songTitle || ctx.t('rsong.untitled');
      sleeve.querySelector('.rs-note').textContent = ctx.t('rsong.note');
      if (yt) yt.textContent = ctx.t('rsong.youtube');
    };
    paint();
    ctx.onLang(paint);
    ctx.audio.playMusic('theme');
    await ctx.continueButton({ label: () => ctx.t('rsong.next') });
  },
};
