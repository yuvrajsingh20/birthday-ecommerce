/**
 * /christmas: a quiet Christmas page with Santa, a deer, gifts and small thoughts.
 * Making a surprise happens only at /christmas/make. The page's words live in
 * content/pages/christmas.html like every other page; this file adds the shared layout,
 * its own menu, and the Christmas picture for link previews.
 */
import { asset, documentHtml, draftBanner, footer, header, headFor, renderBody } from './layout.js';
import { isIndexable } from './seo.js';

/** Also the preview picture of a Christmas gift link (server/occasion.js): no names in it. */
const SHARE_IMAGE = { path: '/img/og-christmas.jpg', width: 1200, height: 630, alt: 'A Christmas tree made of little hearts, standing in the snow at night' };

const NAV = [
  { href: '/christmas/make', label: 'Make a surprise' },
  { href: '/birthday', label: 'Birthday surprise' },
];

export function renderChristmas(page, { origin }) {
  const head = headFor(page, origin, { indexable: isIndexable(page), shareImage: SHARE_IMAGE });
  const headEnd = `<link rel="stylesheet" href="${asset('/css/christmas.css')}">`;
  const body = `${draftBanner(page)}${header(page.path, { nav: NAV, cta: { href: '/christmas/make', label: 'Make a surprise' } })}
<main id="main">
${renderBody(page.body, page)}
</main>
${footer()}`;
  return documentHtml({ head, headEnd, body, bodyClass: 'is-christmas is-intro' });
}
