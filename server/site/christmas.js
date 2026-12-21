/**
 * /christmas: the Christmas surprise's own page. Its words and sections live in
 * content/pages/christmas.html like every other page; this file only adds what that page needs on
 * top of the shared layout: the film's styles (the hero holds the film's real opening scene), its
 * own menu and button, and its picture for link previews.
 *
 * CSS order matters: the film's base.css and site.css both style .btn and headings, so the film's
 * files come first, then site.css (inlined by documentHtml), then this page's own sheet.
 *
 * Most visitors come from an ad, on a phone: the tree should appear quickly. So the film's fonts skip
 * the ones site.css already has (else they download twice), and every script the tree needs is named
 * in the page, instead of being found one import at a time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from '../config.js';
import { esc } from './html.js';
import { asset, documentHtml, draftBanner, footer, header, headFor, renderBody } from './layout.js';
import { isIndexable } from './seo.js';

/** Also the preview picture of a Christmas gift link (server/occasion.js): no names in it. */
const SHARE_IMAGE = { path: '/img/og-christmas.jpg', width: 1200, height: 630, alt: 'A Christmas tree made of little hearts, standing in the snow at night' };

const PUBLIC = path.join(ROOT, 'public');
const read = (file) => fs.readFileSync(path.join(PUBLIC, file), 'utf8');

/** The @font-face rules of css/fonts.css for fonts site.css doesn't have, with their ?v= addresses. */
function filmFonts() {
  const faces = (css) => css.match(/@font-face\s*\{[^}]*\}/g) || [];
  const file = (face) => (/url\('([^']+)'\)/.exec(face) || [])[1];
  const have = new Set(faces(read('css/site.css')).map(file));
  return faces(read('css/fonts.css')).filter((f) => !have.has(file(f)))
    .map((f) => f.replace(file(f), asset(file(f))).replace(/\s*\n\s*/g, '')).join('\n');
}

/** Every module reachable by static imports from these, as the browser will ask for them. */
function modulesFrom(entries) {
  const seen = new Set();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const m of read(file).matchAll(/^\s*(?:import|export)\b[^'"]*?(?:from\s*)?['"](\.{1,2}\/[^'"]+\.js)['"]/gm)) visit(path.posix.join(path.posix.dirname(file), m[1]));
  };
  entries.forEach(visit);
  return [...seen];
}

/** Worked out once in production, on every request elsewhere (like the rest of the site). */
let built = null;
function filmHead() {
  if (!built || !config.isProd) {
    built = {
      fonts: filmFonts(),
      // Plain addresses: an import inside a module can't carry a ?v=.
      preloads: [
      `<link rel="preload" href="${asset('/img/christmas/tree/wide/classic/base.webp')}" as="image" type="image/webp" fetchpriority="high">`,
      `<link rel="preload" href="${asset('/img/christmas/tree/wide/star.webp')}" as="image" type="image/webp">`,
      ...modulesFrom(['js/christmas.js', 'js/film/scenes/xtree.js']).filter((f) => f !== 'js/christmas.js').map((f) => `<link rel="modulepreload" href="/${f}">`),
    ].join('\n  '),
    };
  }
  return built;
}

const FILM_CSS = ['/css/tokens.css', '/css/base.css', '/css/film.css', '/css/scenes/xtree.css'];
const sheet = (href) => `<link rel="stylesheet" href="${asset(href)}">`;

const NAV = [
  { href: '#see', label: 'What they’ll see' },
  { href: '#how', label: 'How it works' },
  { href: '#price', label: 'Price' },
  { href: '/birthday', label: 'Birthday surprise' },
];

export function renderChristmas(page, { origin }) {
  const { fonts, preloads } = filmHead();
  const head = [
    `<style>${fonts}</style>`,
    ...FILM_CSS.map(sheet),
    preloads,
    headFor(page, origin, { indexable: isIndexable(page), shareImage: SHARE_IMAGE }),
  ].join('\n  ');
  const headEnd = [
    sheet('/css/christmas.css'),
    `<script type="module" src="${asset('/js/christmas.js')}"></script>`,
  ].join('\n  ');
  const body = `${draftBanner(page)}${header(page.path, { nav: NAV, cta: { href: '#make', label: 'Make a tree' } })}
<main id="main">
${renderBody(page.body, page)}
</main>
${footer()}
<noscript><p class="xh__noscript">${esc(config.brandName)} needs JavaScript to show the tree and to make one. Please turn it on.</p></noscript>`;
  return documentHtml({ head, headEnd, body, bodyClass: 'is-christmas' });
}
