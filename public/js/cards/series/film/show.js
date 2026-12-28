/**
 * [show] The curtain opens on one long page: the cover with its note, the reasons, the hidden sentence, the quiz
 * and the end. A finger scrolls it as any page; the preview's hand stops at every part.
 *
 * Each part (show/*.js) is (f) => ({ el, fit(size), seen(), stop(), auto(hand) }); only el and auto are needed
 *   fit      sizes its texts. Asked again when the fonts are in and when the window changes
 *   seen     it has come into view for the first time
 *   stop     where the page has to be scrolled to for it (px)
 *   auto     what the preview does there
 */
import { h } from '../../../core/dom.js';
import { whenDrawn } from './bits.js';
import { cover, note } from './show/cover.js';
import { reasons } from './show/reasons.js';
import { showing } from './show/showing.js';
import { quiz } from './show/quiz.js';
import { end } from './show/end.js';

const OPENS = 1100; // ms, as in film.css .sr-curtain

export const show = {
  id: 'show',
  create(f) {
    const { gift } = f;
    const curtain = h('div', { class: 'sr-curtain is-closed', attrs: { 'aria-hidden': 'true' } }, h('i'), h('i'));
    const parts = [
      cover(f),
      gift.note && note(f),
      reasons(f),
      showing(f),
      gift.quiz.length && quiz(f),
      end(f, { again }),
    ].filter(Boolean);
    const page = h('div', { class: 'sr-page', attrs: { tabindex: '0', role: 'region', 'aria-label': gift.title } }, parts.map((part) => part.el));
    let watch = null;
    let here = [parts[0].el, 0.5]; // the part in the middle of the window, and how far down it (0..1) that is

    function open() {
      f.sfx('whoosh');
      curtain.classList.remove('is-closed');
    }
    /** "Back to the top": the curtain falls, and opens on the cover. */
    async function again() {
      curtain.classList.add('is-closed');
      f.sfx('swoosh');
      await f.wait(f.reduced ? 0 : OPENS);
      page.scrollTop = 0;
      page.focus({ preventScroll: true });
      open();
    }
    const fit = () => { for (const part of parts) if (part.fit) part.fit(f.size()); };
    f.on(page, 'scroll', () => {
      const middle = page.scrollTop + page.clientHeight / 2;
      const el = parts.map((part) => part.el).filter((node) => node.offsetTop <= middle).pop();
      here = [el, (middle - el.offsetTop) / el.offsetHeight];
    });

    return {
      el: [page, curtain],
      enter() {
        whenDrawn(page, fit);
        // The stage gives the focus to the scene, but the keys scroll only the page itself.
        if (page.parentElement === document.activeElement) page.focus({ preventScroll: true });
        watch = new IntersectionObserver((entries) => {
          for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            watch.unobserve(target);
            parts.find((part) => part.el === target).seen();
          }
        }, { root: page, threshold: 0.5 });
        for (const part of parts) if (part.seen) watch.observe(part.el);
        f.after(f.reduced ? 0 : 260, open);
      },
      /** A phone that is turned: every part gets another height, and the reader stays where they are. */
      resize() {
        const [el, share] = here;
        fit();
        page.scrollTop = el.offsetTop + share * el.offsetHeight - page.clientHeight / 2;
      },
      async auto(hand) {
        await hand.wait(OPENS);
        for (const part of parts) {
          if (part !== parts[0]) await hand.scroll(page, part.stop, { speed: 640 });
          await part.auto(hand);
        }
      },
      destroy() { if (watch) watch.disconnect(); },
    };
  },
};
