/**
 * /yearly-recaps: where people pick one of the two recaps. Each card leads to its own maker.
 * The page's words live in content/pages/yearly-recaps.html like every other page; this file adds
 * the shared layout and the page's own look.
 */
import { asset, documentHtml, draftBanner, footer, header, headFor, renderBody } from './layout.js';
import { isIndexable } from './seo.js';

export function renderRecaps(page, { origin }) {
  const head = headFor(page, origin, { indexable: isIndexable(page) });
  const headEnd = `<link rel="stylesheet" href="${asset('/css/recaps.css')}">`;
  const body = `${draftBanner(page)}${header(page.path, { cta: { href: '/#surprises', label: 'Create a surprise' } })}
<main id="main">
${renderBody(page.body, page)}
</main>
${footer()}`;
  return documentHtml({ head, headEnd, body, bodyClass: 'is-landing is-recaps' });
}
