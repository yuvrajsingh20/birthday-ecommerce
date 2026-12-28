/**
 * /: the home page. What the gift is, a tile for each surprise in season and for each card, what is inside a
 * surprise, and the questions people ask. The headline, the cells and the questions are in
 * content/pages/home.html; the menu, the buttons and the line under them, the tiles and the footer are here.
 * The look is the page's own (public/css/home.css): no other page uses it, and this page does not load site.css.
 */
import { config } from '../config.js';
import { esc } from './html.js';
import { CARD_LIST, CHRISTMAS_CREATE_PATH, CREATE_PATH, RECAPS_PATH, christmasIsOn, ctaAttrs, documentHtml, draftBanner, fillTokens, footerGroups, headFor, img, navLinks, recapIsOn, renderBody } from './layout.js';
import { isIndexable } from './seo.js';

/**
 * The surprises that are on, in the menu's order. Christmas leaves this page when its own page becomes a
 * draft (layout.js). Its tile says "Create", so it leads to the maker; the menu leads to the Christmas page.
 */
const surprises = () => [
  { on: true, id: 'birthday', href: CREATE_PATH, name: 'Birthday', text: 'Cake, five reasons, and a letter.', go: 'Create Birthday', image: 'scene-cake' },
  { on: recapIsOn(), id: 'recap', href: RECAPS_PATH, name: 'Yearly recap', text: 'Your year together, on a record or a mixtape.', go: 'Create a recap', image: 'scene-recap' },
  { on: christmasIsOn(), id: 'christmas', href: CHRISTMAS_CREATE_PATH, name: 'Christmas', text: 'A tree that lights up with your words.', go: 'Create Christmas', image: 'scene-christmas' },
].filter((s) => s.on);

const arrow = '<span aria-hidden="true">›</span>';

/** The menu is every page's, without the two links that this page has elsewhere. "How it works" stays on this page. */
function bar() {
  const links = navLinks().filter((l) => !['/demo', '/blog'].includes(l.href)).map((l) => `<a href="${l.href.replace(/^.*#/, '#')}">${esc(l.label)}</a>`).join('');
  return `<header class="bar">
  <div class="bar__in">
    <a class="bar__brand" href="/" aria-current="page">${esc(config.brandName)}</a>
    <nav class="bar__nav" aria-label="Main">${links}</nav>
    <a class="pill pill--sm" href="${CREATE_PATH}"${ctaAttrs('header')}>Create</a>
  </div>
</header>`;
}

/** Its last two words stay together if they fit on a phone's line, so that every browser breaks it in the same place. */
const headline = (text) => esc(fillTokens(text, { html: false })).replace(/\S+ \S+$/, (pair) => (pair.length > 13 ? pair : `<span>${pair}</span>`));

function hero(page) {
  return `<section class="hero">
  <h1>${headline(page.h1)}</h1>
  ${page.intro ? `<p class="hero__intro">${fillTokens(page.intro)}</p>` : ''}
  <div class="hero__act">
    <a class="pill" href="${CREATE_PATH}"${ctaAttrs('hero')}>Create free preview</a>
    <a class="hero__demo" href="/demo" data-track="demo_click" data-cta="hero">Try live demo ${arrow}</a>
  </div>
  <p class="hero__note">Preview&nbsp;free · Pay&nbsp;once&nbsp;via&nbsp;UPI · Opens&nbsp;in&nbsp;any&nbsp;browser</p>
  ${page.hero ? `<div class="phone phone--hero">${img(page.hero.image, { alt: page.hero.alt, eager: true, sizes: '(min-width: 40em) 294px, 264px' })}</div>` : ''}
</section>`;
}

function tiles() {
  return `<section class="wrap" id="surprises" aria-label="Surprises">
  <ul class="grid">${surprises().map((s) => `
    <li><a class="tile tile--${s.id}" href="${s.href}"${ctaAttrs(`product-${s.id}`)}>
      <h2>${esc(s.name)}</h2>
      <p>${esc(s.text)}</p>
      <span class="tile__go">${esc(s.go)} ${arrow}</span>
      <div class="phone">${img(s.image, { alt: '', sizes: '(min-width: 40em) 228px, 208px' })}</div>
    </a></li>`).join('')}
  </ul>
</section>`;
}

function cards() {
  return `<section class="wrap cards" id="cards" aria-labelledby="cards-title">
  <h2 id="cards-title">A card for any other day.</h2>
  <ul class="grid grid--cards">${CARD_LIST.map((c) => `
    <li><a class="tile tile--card" href="${c.href}"${ctaAttrs(`product-${c.id}`)}>
      <h3>${esc(c.title)}</h3>
      <p>${esc(c.text)}</p>
      <span class="tile__go">Create ${arrow}</span>
      <div class="phone">${img(`scene-${c.id}`, { alt: '', sizes: '(min-width: 48em) 152px, 122px' })}</div>
    </a></li>`).join('')}
  </ul>
</section>`;
}

/** The same links as every other page's footer: the makers, the guides, and the policies payment providers look for. */
function footer() {
  const groups = footerGroups().map((g) => `<div><h2>${esc(g.title)}</h2><ul>${g.links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join('')}</ul></div>`).join('\n    ');
  const copyright = `© ${new Date().getFullYear()} ${esc(config.brandName)}`;
  return `<footer class="foot">
  <div class="foot__in">
    <div class="foot__links">
    ${groups}
    </div>
    <div class="foot__line">
      <p>${fillTokens('Preview free · Active for {{linkLife}} · Works in any browser')}</p>
      <button type="button" data-admin-gate>${copyright}</button>
    </div>
  </div>
</footer>`;
}

export function renderHome(page, { origin }) {
  const body = `${draftBanner(page)}${bar()}
<main id="main">
${hero(page)}
${tiles()}
${cards()}
${renderBody(page.body, page)}
</main>
${footer()}`;
  return documentHtml({
    head: headFor(page, origin, { indexable: isIndexable(page) }),
    body,
    bodyClass: 'is-home',
    css: 'home',
    fonts: ['schibsted-grotesk-latin'],
  });
}
