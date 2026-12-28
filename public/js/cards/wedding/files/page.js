/**
 * /g/<id>#files (core/cards.js WEDDING_FILES): the poster and the video for everybody who has the link, without the film. The link shows all of it
 * anyway. A buyer who paid in the browser inside another app opens this page in Chrome or Safari and saves them there.
 *
 *   showFiles({ root, gift })   gift: ../film/gift.js toGift()
 */
import { h } from '../../../core/dom.js';
import { paidPage } from '../../../recap/ready.js';
import { button, createFiles, part } from './parts.js';

export function showFiles({ root, gift }) {
  const page = paidPage(root, { title: gift.names.join(' & '), sub: 'The poster and the video of the invitation. Save them, then send them to your groups.' });
  page.el.classList.add('wm-ready', 'wm-files');
  const files = createFiles({ load: () => Promise.resolve(gift), address: location.href });
  const link = part('link', 'The link', gift.reply && gift.reply.link ? 'The invitation itself, with the map and the reply button.' : 'The invitation itself, with the map.', button('Open the invitation', () => location.assign(location.pathname), { line: true }));
  page.card.append(h('div', { class: 'wm-parts' }, files.els, link.el));
}
