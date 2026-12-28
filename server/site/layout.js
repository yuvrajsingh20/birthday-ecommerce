/**
 * Page chrome (header, footer), reusable content components and the page templates for the
 * server-rendered public site. Pages are complete HTML on first response: no JavaScript is needed
 * to read them. /js/site.js only adds analytics and small enhancements.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, ROOT } from '../config.js';
import { linkLife } from '../link-life.js';
import { esc, attrs, humanDate, stripTags } from './html.js';
import { allPages, articles, getPage, lastModified } from './content.js';
import { SERIES_NAME, cardOf } from '../cards.js';
import { addressedEnvelope, archCard, cakeEnvelope, clapperboard, openEnvelope, recapTicket, record, sealedLetter, tape, treeTag, waterBottle, wiltedFlower } from './art.js';
import { headTags, robotsFor, isIndexable, graph, organization, website, webApplication, breadcrumbList, webPage, article, OG_IMAGE, analyticsMetaTags } from './seo.js';

const PUBLIC = path.join(ROOT, 'public');
export const CREATE_PATH = '/birthday';
/** Post-payment thank-you URL (Meta ads conversion / URL rules). */
export const THANKS_PATH = '/thank-you';
/** Locally a draft still opens at its address, but nothing leads there: the links are the ones the live site has. */
const isPublished = (p) => getPage(p)?.status === 'published';
/**
 * The Christmas surprise: its page (content/pages/christmas.html, drawn by site/christmas.js) and its
 * builder. Set that file's "status" to "draft" when the season is over: the page and every link to it
 * go away. Gifts already sent keep working, and the builder still answers at its address, because
 * that is where buyers come back to for their gift's link, PIN and invoice.
 */
export const CHRISTMAS_PATH = '/christmas';
export const CHRISTMAS_MAKER_PATH = '/maker';
export const CHRISTMAS_CREATE_PATH = '/christmas/make';
export const christmasIsOn = () => isPublished(CHRISTMAS_PATH);
/**
 * The recaps: one page where people pick between the two (content/pages/yearly-recaps.html), and a
 * builder for each. The menu, the home page and the footer all lead to that page.
 */
export const RECAPS_PATH = '/yearly-recaps';
export const RECAP_CREATE_PATH = '/yearly-recap/make';
export const MIXTAPE_CREATE_PATH = '/mixtape-recap/make';
export const recapIsOn = () => isPublished(RECAPS_PATH);

/** The four cards. They have no page of their own: the home page and every footer lead straight to their makers. */
export const CARD_LIST = [
  { id: 'apology', art: wiltedFlower, title: 'Apology card', text: 'Say sorry properly, in your own words.', go: 'Make an apology card' },
  { id: 'series', art: clapperboard, title: `${SERIES_NAME} card`, text: 'The two of you as a series, with a quiz.', go: `Make a ${SERIES_NAME} card` },
  { id: 'period', art: waterBottle, title: 'Period card', text: 'A care packet for a rough first day.', go: 'Make a period card' },
  { id: 'wedding', art: archCard, title: 'Wedding invitation', text: 'One link for every guest, a poster and a video.', go: 'Make an invitation' },
].map((c) => ({ ...c, href: cardOf({ occasion: c.id }).builderPath }));

/* ------------------------------------------------------------------ assets */
const hashes = new Map();
/** '/css/site.css' -> '/css/site.css?v=<content hash>' so it can be cached for a year. */
export function asset(p) {
  const file = path.join(PUBLIC, p);
  let st;
  try { st = fs.statSync(file); } catch { return p; }
  const key = `${p}:${st.mtimeMs}:${st.size}`;
  if (!hashes.has(key)) hashes.set(key, crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 10));
  return `${p}?v=${hashes.get(key)}`;
}

/**
 * A page's sheet (site.css, or home.css on the home page), inlined: one fewer round trip before
 * first paint (most search visitors see a single page, so this beats caching it separately). Font
 * URLs inside get their ?v= hash so the fonts themselves can be cached for a year.
 */
const cssCache = new Map(); // sheet -> { key, css }
function inlineCss(sheet) {
  const file = path.join(PUBLIC, `css/${sheet}.css`);
  let st;
  try { st = fs.statSync(file); } catch { return ''; }
  const key = `${st.mtimeMs}:${st.size}`;
  if (cssCache.get(sheet)?.key !== key) {
    const raw = fs.readFileSync(file, 'utf8');
    const css = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/url\('(\/fonts\/[^']+)'\)/g, (m, u) => `url('${asset(u)}')`)
      .replace(/\s*\n\s*/g, '\n')
      .replace(/<\/style/gi, '<\\/style');
    cssCache.set(sheet, { key, css });
  }
  return cssCache.get(sheet).css;
}

let manifest = null;
let manifestMtime = 0;
function images() {
  const file = path.join(PUBLIC, 'img/site/manifest.json');
  try {
    const m = fs.statSync(file).mtimeMs;
    if (!manifest || m !== manifestMtime) { manifest = JSON.parse(fs.readFileSync(file, 'utf8')); manifestMtime = m; }
  } catch { manifest = {}; }
  return manifest;
}

/** Image metadata from public/img/site/manifest.json (built by scripts/build-site-images.mjs). */
export function imageInfo(name) {
  const m = images()[name];
  return m ? { path: m.src, width: m.w, height: m.h, alt: m.alt } : null;
}

/**
 * Responsive <img> for a manifest image: WebP srcset, intrinsic width/height (no layout shift),
 * lazy unless `eager` (use eager + high priority only for the main image above the fold). `at` is the
 * point to keep when the CSS crops it.
 */
export function img(name, { alt, sizes = '100vw', eager = false, cls = '', at = '' } = {}) {
  const m = images()[name];
  if (!m) return '';
  const srcset = m.variants.map((v) => `${asset(v.src)} ${v.w}w`).join(', ');
  return `<img${attrs({
    class: cls || false,
    src: asset(m.src),
    srcset,
    sizes,
    width: m.w,
    height: m.h,
    alt: alt ?? m.alt ?? '',
    loading: eager ? 'eager' : 'lazy',
    decoding: eager ? 'sync' : 'async',
    fetchpriority: eager ? 'high' : false,
    style: at ? `object-position:${at}` : false,
  })}>`;
}

/* ------------------------------------------------------------------ text tokens */
/** {{price}} {{linkLife}} {{brand}} … in content files, filled from config so copy never goes stale. */
const tokenProviders = [];
/**
 * Let another module add {{tokens}} (e.g. business details for policy pages) without editing this
 * file. `fn()` returns { name: 'plain text value' }; values are HTML-escaped where they are used.
 * Built-in names win over provider names.
 */
export function registerTokenProvider(fn) {
  tokenProviders.push(fn);
}

function tokenValues() {
  const values = {};
  for (const fn of tokenProviders) {
    try { Object.assign(values, fn() || {}); } catch (err) { console.error('[content] token provider failed:', err); }
  }
  return Object.assign(values, {
    brand: config.brandName,
    price: String(config.priceInr),
    mrp: config.mrpInr > config.priceInr ? String(config.mrpInr) : '',
    linkLife: linkLife(config.linkExpiryDays),
    createUrl: CREATE_PATH,
    photos: String(config.limits.photos),
    reasons: String(config.limits.reasons),
    letterMax: String(config.limits.letterMax),
    year: String(new Date().getFullYear()),
  });
}

/**
 * Replace {{name}} tokens. `html: true` (default) escapes the values for HTML bodies; use
 * `html: false` for text that is escaped later (titles, descriptions, headings). Unknown tokens
 * are left as they are, so a typo is visible on the page instead of silently disappearing.
 */
export function fillTokens(text, { html = true } = {}) {
  const values = tokenValues();
  return String(text).replace(/\{\{(\w+)\}\}/g, (m, k) => (k in values ? (html ? esc(values[k]) : String(values[k])) : m));
}
const fillText = (text) => fillTokens(text, { html: false });

/* ------------------------------------------------------------------ links */
const RELATIONSHIP_PREFIX = '/birthday-surprise-for-';
/** The steps, from making one to sending it. */
const HOW_PATH = '/about#how-it-works';

export function navLinks() {
  return [
    { href: CREATE_PATH, label: 'Birthday' },
    ...(recapIsOn() ? [{ href: RECAPS_PATH, label: 'Yearly recap' }] : []),
    ...(christmasIsOn() ? [{ href: CHRISTMAS_PATH, label: 'Christmas' }] : []),
    { href: HOW_PATH, label: 'How it works' },
    { href: '/demo', label: 'See an example' },
    { href: '/blog', label: 'Ideas' },
  ];
}

/** Footer groups, built from the content registry so new pages are linked automatically. */
export function footerGroups() {
  const published = allPages().filter((p) => p.status === 'published');
  const pages = published.filter(isIndexable);
  const byPath = (a, b) => a.path.localeCompare(b.path);
  const COMPANY = ['/about', '/contact', '/pricing'];
  const relation = pages.filter((p) => p.path.startsWith(RELATIONSHIP_PREFIX)).sort(byPath);
  const guides = pages.filter((p) => p.type === 'page' && p.path !== '/' && p.path !== CHRISTMAS_PATH && p.path !== RECAPS_PATH && !p.path.startsWith(RELATIONSHIP_PREFIX) && !COMPANY.includes(p.path)).sort(byPath);
  // Business and policy pages are always linked from every page (payment providers check for
  // them), even if a page asks to stay out of search results.
  const company = [...COMPANY.map((p) => published.find((x) => x.path === p)), ...published.filter((p) => p.type === 'legal').sort(byPath)].filter(Boolean);
  const label = (p) => p.navLabel || p.breadcrumb || p.h1;
  return [
    { title: 'Make one', links: [{ href: CREATE_PATH, label: 'Birthday surprise' }, ...(recapIsOn() ? [{ href: RECAPS_PATH, label: 'Yearly recap' }] : []), ...(christmasIsOn() ? [{ href: CHRISTMAS_PATH, label: 'Christmas surprise' }] : []), ...CARD_LIST.map((c) => ({ href: c.href, label: c.title })), { href: '/demo', label: 'See an example' }, { href: getPage('/pricing') ? '/pricing' : '/#pricing', label: 'Price' }, { href: HOW_PATH, label: 'How it works' }] },
    { title: 'Surprise ideas for', links: relation.map((p) => ({ href: p.path, label: label(p) })) },
    { title: 'Guides', links: [...guides.map((p) => ({ href: p.path, label: label(p) })), { href: '/blog', label: 'All ideas and guides' }] },
    { title: config.brandName, links: company.map((p) => ({ href: p.path, label: label(p) })) },
  ].filter((g) => g.links.length);
}

export const ctaAttrs = (where) => attrs({ 'data-track': 'cta_click', 'data-cta': where });

/* ------------------------------------------------------------------ chrome */
/**
 * nav and cta are for a page with its own menu or button (the Christmas page, the recaps). On phones
 * the menu is a popover: the browser opens it, closes it on a tap outside or Esc, and tells screen
 * readers whether it is open, all without a script.
 */
export function header(currentPath, { nav = navLinks(), cta = { href: CREATE_PATH, label: 'Create a surprise' } } = {}) {
  const links = nav.map((l) => `<a href="${esc(l.href)}"${currentPath === l.href ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`).join('');
  return `<header class="site-header">
  <div class="wrap site-header__in">
    <a class="brand" href="/"${currentPath === '/' ? ' aria-current="page"' : ''}><img class="brand__badge" src="/img/brand/wishora-mark-128.png" width="34" height="34" alt="" decoding="async"><span class="brand__name">${esc(config.brandName)}</span></a>
    <nav class="site-nav" id="site-nav" aria-label="Main" popover>${links}</nav>
    <button type="button" class="site-menu" popovertarget="site-nav">Menu</button>
    <a class="btn btn--primary btn--sm" href="${esc(cta.href)}"${ctaAttrs('header')}>${esc(cta.label)}</a>
  </div>
</header>`;
}

export function footer() {
  const groups = footerGroups().map((g) => `<div class="site-footer__col"><h2 class="site-footer__title">${esc(g.title)}</h2><ul>${g.links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join('')}</ul></div>`).join('');
  return `<footer class="site-footer">
  <div class="wrap site-footer__in">
    <div class="site-footer__about">
      <p class="site-footer__name">${esc(config.brandName)}</p>
      <p class="site-footer__note">${config.brandTagline ? `${esc(config.brandTagline)} Personalised` : 'Personalised'} online birthday surprises, made in a few minutes and shared as a private link. Prices in Indian rupees.</p>
    </div>
    <div class="site-footer__grid">${groups}</div>
    <p class="site-footer__copy"><button type="button" class="site-footer__copy-btn" data-admin-gate aria-label="© ${new Date().getFullYear()} ${esc(config.brandName)}">© ${new Date().getFullYear()} ${esc(config.brandName)}</button></p>
  </div>
</footer>`;
}

function stickyCta(label = 'Create a birthday surprise') {
  return `<div class="sticky-cta"><a class="btn btn--primary btn--block" href="${CREATE_PATH}"${ctaAttrs('sticky')}>${esc(label)}</a></div>`;
}

function breadcrumbs(trail) {
  if (trail.length < 2) return '';
  const items = trail.map((c, i) => (i === trail.length - 1
    ? `<li><span aria-current="page">${esc(c.name)}</span></li>`
    : `<li><a href="${esc(c.path)}">${esc(c.name)}</a></li>`)).join('');
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}

function trailFor(page) {
  const trail = [{ name: 'Home', path: '/' }];
  if (page.type === 'article') trail.push({ name: 'Ideas', path: '/blog' });
  if (page.path !== '/') trail.push({ name: page.breadcrumb || page.h1, path: page.path });
  return trail;
}

/**
 * The whole document. headEnd: extra tags that must come after the site's own CSS and script.
 * css and fonts are for a page with a look of its own (the home page): the sheet it uses instead of
 * site.css, and the fonts its first screen needs.
 */
export function documentHtml({ head, body, bodyClass = '', headEnd = '', css = 'site', fonts = ['newsreader-display-latin', 'schibsted-grotesk-latin'] }) {
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ${head}
  <meta name="theme-color" content="#ffffff">
  <link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/img/favicon-32.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="/img/site/apple-touch-icon.png">
  ${fonts.map((f) => `<link rel="preload" href="${asset(`/fonts/${f}.woff2`)}" as="font" type="font/woff2" crossorigin>`).join('\n  ')}
  <style>${inlineCss(css)}</style>
  ${analyticsMetaTags()}
  <script type="module" src="${asset('/js/site.js')}"></script>${headEnd ? `\n  ${headEnd}` : ''}
</head>
<body class="site ${esc(bodyClass)}">
<a class="skip" href="#main">Skip to content</a>
${body}
</body>
</html>
`;
}

/* ------------------------------------------------------------------ components */
/** The film in order. `at` is the part of the screenshot that shows on its stamp (CSS object-position). */
const SCENES = [
  { img: 'scene-tree', at: '50% 84%', title: 'Their name in hearts', text: 'After an arrow finds a heart, a tree grows into one big heart around their name and new age.' },
  { img: 'scene-cake', at: '50% 43%', title: 'Their cake, their candles', text: 'They light each candle, press and hold to blow them out, then cut the first slice.' },
  { img: 'scene-balloons', at: '50% 23%', title: 'Balloons full of reasons', text: 'Every balloon they pop shows one reason you love them, in your words.' },
  { img: 'scene-memories', at: '50% 42%', title: 'Photos on fairy lights', text: 'Up to {{photos}} of your photos, each with a short caption.' },
  { img: 'scene-letter', at: '50% 50%', title: 'Your letter', text: 'An envelope they tap open, with your letter inside, signed by you.' },
  { img: 'scene-finale', at: '50% 46%', title: 'The finale', text: 'Happy Birthday with their name, a little party, and a button to watch it all again.' },
];
const cropOf = (name) => (SCENES.find((s) => s.img === name) || { at: '50% 40%' }).at;
const phone = (picture) => `<div class="phone">${picture}</div>`;

const COMPONENTS = {
  /**
   * Every surprise on sale, side by side: an envelope, a ticket and a gift tag. A seasonal one leaves with its page.
   * No page uses products or minis since the home page got a layout of its own (home.js).
   */
  products() {
    const items = [
      { on: true, href: CREATE_PATH, id: 'birthday', art: cakeEnvelope, title: 'Birthday surprise', text: 'A cake they light and cut, balloons that hold your reasons, your photos and a letter.', go: 'Make a birthday surprise' },
      { on: recapIsOn(), href: RECAPS_PATH, id: 'recap', art: recapTicket, title: 'Yearly recap', text: 'Your year together, on a record or a mixtape: photos, a letter and wishes for next year.', go: 'See both recaps' },
      { on: christmasIsOn(), href: CHRISTMAS_PATH, id: 'christmas', art: treeTag, title: 'Christmas surprise', text: 'A tree that lights up with your words, gifts from Santa, your photos and a letter.', go: 'See the Christmas surprise' },
    ].filter((p) => p.on);
    return `<ul class="products">${items.map((p) => `<li class="product product--${p.id}"><a href="${p.href}"${ctaAttrs(`product-${p.id}`)}>
    ${p.art()}
    <div class="product__body"><h3 class="product__title">${esc(p.title)}</h3><p class="product__text">${esc(p.text)}</p><span class="link">${esc(p.go)}</span></div></a></li>`).join('')}</ul>
<p class="products__note">Each one is ₹{{price}}, paid once. Free to build and preview.</p>`;
  },

  /** The four cards, smaller, under the surprises. */
  minis() {
    return `<h3 class="minis__title">A card for any other day</h3>
<p class="minis__lead">An apology, a series about the two of you, care on a rough day, a wedding. ₹{{price}} each, paid once, with a full preview first.</p>
<ul class="minis">${CARD_LIST.map((c) => `<li class="mini mini--${c.id}"><a href="${c.href}"${ctaAttrs(`product-${c.id}`)}>
    ${c.art()}
    <div class="mini__body"><h4 class="mini__title">${esc(c.title)}</h4><p class="mini__text">${esc(c.text)}</p><span class="link">${esc(c.go)}</span></div></a></li>`).join('')}</ul>`;
  },

  /** Primary call to action, the price line, and a way to see one first. args: { label, secondary } */
  cta(args = {}) {
    const label = args.label || 'Create your birthday surprise';
    const where = args.where || 'inline';
    return `<div class="cta-row"><a class="btn btn--primary" href="${CREATE_PATH}"${ctaAttrs(where)}>${esc(label)}</a></div>
<p class="cta-note">Free to build and preview. ₹{{price}} once when you are happy with it.</p>
${args.secondary === false ? '' : `<p class="cta-more"><a class="link" href="/demo"${attrs({ 'data-track': 'demo_click', 'data-cta': where })}>Watch a 3-minute example</a></p>`}`;
  },

  /** Screenshots of the real film, in order, as one sheet of stamps. */
  demo(args = {}) {
    const items = SCENES.map((s) => `<li class="stamp"><figure class="shot">
    ${img(s.img, { alt: `${s.title}: ${s.text}`, sizes: '(min-width: 1000px) 234px, 42vw', at: s.at })}
    <figcaption><strong>${esc(s.title)}</strong> ${esc(s.text)}</figcaption>
  </figure></li>`).join('\n  ');
    return `<ul class="shots sheet"${args.label ? ` aria-label="${esc(args.label)}"` : ''}>
  ${items}
</ul>`;
  },

  /** How it works, four steps, printed on a folded leaflet. */
  steps() {
    const steps = [
      ['Add the birthday star', 'Their name and, if you like, the age they are turning. Then pick one of three cakes.'],
      ['Fill it with your words', 'Up to {{reasons}} reasons you love them (one per balloon), up to {{photos}} photos with captions, and a letter of up to {{letterMax}} characters. Starter lines help if you get stuck.'],
      ['Watch the whole preview', 'See the complete film yourself, exactly as they will. Building and previewing cost nothing.'],
      ['Set a PIN, pay once and send the link', 'Choose a 4- or 6-digit PIN and an optional hint, then pay ₹{{price}} to create the private link. It stays open for {{linkLife}}. Share it on WhatsApp or anywhere, and tell them the PIN yourself.'],
    ];
    return `<ol class="steps">${steps.map(([t, d], i) => `<li class="step"><span class="step__n" aria-hidden="true">${i + 1}</span><h3>${esc(t)}</h3><p>${d}</p></li>`).join('')}</ol>`;
  },

  /** What the recipient experiences, in film order. */
  inside() {
    const rows = [
      ['The opening', 'They pull back a bow and shoot an arrow into a heart. "Happy Birthday" appears, then a little tree grows until its crown is one big heart, with their name (and their new age, if you added it).'],
      ['The cake', 'The cake you chose is built in front of them. They light the candles, press and hold to blow them out, make a wish and tap to cut the first slice.'],
      ['The balloons', 'Each balloon they pop shows one of your reasons. Skip this part if you prefer; the film adjusts.'],
      ['The photos', 'Your photos appear one by one with their captions, like a walk down memory lane.'],
      ['The letter', 'An envelope opens to your letter: "Dear [their name]", your words, and your name at the end.'],
      ['The finale', 'A short birthday clip or a sky of fireworks they launch by tapping, then a last "Happy Birthday" with their name and yours. They can watch it all again as often as they like while the link is open.'],
    ];
    return `<dl class="inside">${rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  },

  /** The real price, from PRICE_INR / MRP_INR / LINK_EXPIRY_DAYS, on a ticket. args: { title, text } */
  pricing(args = {}) {
    const mrp = config.mrpInr > config.priceInr ? `<s class="price__mrp" aria-label="Regular price ₹${config.mrpInr}">₹${config.mrpInr}</s>` : '';
    return `<div class="price-card price-card--ticket">
  <div class="price-card__stub">
    <p class="price"><span class="price__amount">₹{{price}}</span>${mrp} <span class="price__per">per surprise, paid once</span></p>
    <a class="btn btn--primary btn--block" href="${CREATE_PATH}"${ctaAttrs('pricing')}>Start making it</a>
  </div>
  <div class="price-card__body">
    ${args.title ? `<h2>${esc(args.title)}</h2>` : ''}${args.text ? `<p>${esc(args.text)}</p>` : ''}
    <ul class="ticks">
      <li>Everything included: cake, balloons, up to {{photos}} photos, your letter and music</li>
      <li>Build and watch the full preview free, pay only when you are happy</li>
      <li>Opens on any phone or computer. No app, no account, no subscription</li>
      <li>Private link, locked with your PIN, open for {{linkLife}} with unlimited views. Then it closes, and its photos and messages are deleted</li>
      <li>Pay with UPI, cards and other methods offered by Razorpay</li>
    </ul>
  </div>
</div>`;
  },

  /** How private gifts stay private (true statements about the product only). */
  privacy() {
    const items = [
      ['Locked with a PIN', 'You choose a 4- or 6-digit PIN. Before it is typed, the link shows only their name, your name and your hint. Your reasons, photos and letter are sent only after the right PIN, and repeated wrong guesses are blocked.'],
      ['Kept out of search', `Gift pages tell search engines not to list them${config.ogShowRecipientName ? '' : ', link previews show no names, photos or messages,'} and every link is a long random code that cannot be guessed.`],
      ['Deleted when it ends', 'After {{linkLife}} the link closes, and its photos and messages are deleted from our servers.'],
    ];
    return `${sealedLetter()}
<ul class="privacy">${items.map(([t, d]) => `<li><h3>${esc(t)}</h3><p>${d}</p></li>`).join('')}</ul>`;
  },

  /**
   * Visible FAQ from front matter. No FAQPage JSON-LD: Google stopped showing FAQ rich results on
   * 7 May 2026, and the questions are plain HTML that any crawler or answer engine can read.
   */
  faq(args = {}, page) {
    if (!page.faqs || !page.faqs.length) return '';
    const title = args.title || 'Questions people ask';
    return `<section class="faq" aria-labelledby="faq-title">
  <h2 id="faq-title">${esc(title)}</h2>
  ${page.faqs.map((f) => `<details class="faq__item"><summary><h3>${f.q}</h3></summary><div class="faq__a">${f.a}</div></details>`).join('\n  ')}
</section>`;
  },

  /** Related pages, listed in front matter "related". */
  related(args = {}, page) {
    const list = (page.related || []).map((p) => getPage(p)).filter((p) => p && p.status === 'published');
    if (!list.length) return '';
    return `<section class="related" aria-labelledby="related-title">
  <h2 id="related-title">${esc(args.title || 'Keep reading')}</h2>
  <ul class="cards">${list.map((p) => `<li class="card"><a href="${esc(p.path)}"><span class="card__title">${esc(p.h1)}</span><span class="card__text">${esc(fillText(p.description))}</span></a></li>`).join('')}</ul>
</section>`;
  },

  /** Drawings, for pages that place them in their own content. */
  record, tape, tag: treeTag,

  /** A single screenshot. args: { name, alt, caption } */
  shot(args = {}) {
    const caption = args.caption ? `<figcaption>${esc(args.caption)}</figcaption>` : '';
    return `<figure class="shot shot--single">${phone(img(args.name, { alt: args.alt, sizes: '232px' }))}${caption}</figure>`;
  },
};

/** Lines between <!--christmas--> and <!--/christmas--> are left out when the Christmas page is off. */
const seasonal = (body) => (christmasIsOn() ? body : body.replace(/<!--christmas-->[\s\S]*?<!--\/christmas-->/g, '')).replace(/<!--\/?christmas-->/g, '');

/** Replace <!--@name {json}--> markers in body HTML with components, then fill {{tokens}}. */
/**
 * Plain tables get the site's table styles. In one of three columns or more every cell also carries its
 * column's name, because on a phone each row stands as a block of its own (.table--rows in site.css);
 * the roles keep it a table for screen readers while the styles take it apart.
 */
function withTables(html) {
  return html.replace(/<table>([\s\S]*?)<\/thead>([\s\S]*?)<\/table>/g, (table, head, rows) => {
    const names = [...head.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').replace(/"/g, '&quot;').trim());
    if (names.length < 3) return table.replace('<table>', '<table class="table">');
    const roles = (part) => part.replace(/<(thead|tbody)>/g, '<$1 role="rowgroup">').replace(/<tr>/g, '<tr role="row">');
    const cells = (row) => { let i = 0; return row.replace(/<(t[hd])\b([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, rest, text) => { const name = names[i++]; return i === 1 ? `<${tag}${rest} role="rowheader">${text}</${tag}>` : `<${tag}${rest} role="cell" data-label="${name}"><span>${text}</span></${tag}>`; }); };
    return `<table class="table table--rows" role="table">${roles(head).replace(/<th\b/g, '<th role="columnheader"')}</thead>${roles(rows.replace(/<tr>[\s\S]*?<\/tr>/g, cells))}</table>`;
  });
}

export function renderBody(body, page) {
  const out = seasonal(String(body)).replace(/<!--@([a-z]+)(\s+\{[\s\S]*?\})?\s*-->/g, (m, name, json) => {
    const fn = COMPONENTS[name];
    if (!fn) return `<!-- unknown component "${esc(name)}" -->`;
    let args = {};
    if (json) {
      try { args = JSON.parse(json); } catch { return `<!-- bad arguments for "${esc(name)}" -->`; }
    }
    return fn(args, page);
  });
  return fillTokens(withTables(out));
}

/* ------------------------------------------------------------------ JSON-LD per page */
function structuredData(page, origin) {
  const nodes = [];
  const trail = trailFor(page);
  if (page.path === '/') nodes.push(organization(origin), website(origin), webApplication(origin));
  else nodes.push({ '@type': 'Organization', '@id': `${origin}/#organization`, name: config.brandName, url: `${origin}/` });
  const type = page.type === 'article' ? 'WebPage' : page.path === '/about' ? 'AboutPage' : page.path === '/contact' ? 'ContactPage' : page.path === '/blog' ? 'CollectionPage' : 'WebPage';
  nodes.push(webPage(origin, page, { type }));
  if (page.path !== '/') nodes.push(breadcrumbList(origin, trail));
  if (page.type === 'article') nodes.push(article(origin, page));
  return graph(nodes);
}

/* ------------------------------------------------------------------ templates */
/**
 * "<title> | <brand>" when that fits in about 65 characters, else the page title alone: results
 * truncate long titles, and Google shows the site name on its own line anyway.
 */
function titleFor(page) {
  const t = fillText(page.title);
  if (page.titleAbsolute) return t;
  const branded = `${t} | ${config.brandName}`;
  return branded.length <= 65 ? branded : t;
}

export function headFor(page, origin, { indexable, shareImage = null }) {
  const image = page.image ? (imageInfo(page.image) || OG_IMAGE) : OG_IMAGE;
  return headTags({
    ...page,
    title: titleFor(page),
    description: fillText(page.description),
    robots: robotsFor(indexable),
    ogType: page.type === 'article' ? 'article' : 'website',
    image: shareImage || (page.ogImage ? (imageInfo(page.ogImage) || OG_IMAGE) : (page.type === 'article' && page.image ? image : OG_IMAGE)),
    jsonLd: structuredData({ ...page, title: titleFor(page), h1: fillText(page.h1), description: fillText(page.description), faqs: (page.faqs || []).map((f) => ({ q: fillText(f.q), a: fillText(f.a) })), image: page.image ? image : null }, origin),
  }, origin);
}

export function draftBanner(page) {
  return page.status === 'draft' ? '<div class="draft-banner" role="note">Draft: visible on this machine only. Not served in production, not in the sitemap.</div>' : '';
}

/**
 * The first screen of a page: the headline, then the words and the button on one line under it, and
 * the page's own scene sliding out of an envelope. The front matter can choose the card it is printed
 * on ("tone": "blue", "peach" or "lavender") and what is written on the envelope ("envelope": "…").
 */
function opening(page, { crumbs = '', act = '' } = {}) {
  const hero = page.hero || {};
  const words = fillText(hero.envelope || (/^For /.test(page.eyebrow || '') ? page.eyebrow : config.brandTagline || ''));
  const picture = hero.image ? phone(img(hero.image, { alt: hero.alt, eager: true, sizes: '(min-width: 1000px) 250px, 210px' })) : '';
  return `<section class="hero hero--${esc(hero.tone || (picture ? 'blue' : 'lavender'))}${picture ? '' : ' hero--plain'}">
  <div class="wrap hero__in">
    ${crumbs}
    <h1>${esc(fillText(page.h1))}</h1>
    ${page.intro ? `<p class="hero__intro">${fillTokens(page.intro)}</p>` : ''}
    ${act ? `<div class="hero__act">${act}</div>` : ''}
    ${picture ? openEnvelope({ phone: picture, words: esc(words).replace(', ', ',<br>') }) : ''}
  </div>
</section>`;
}

/** Landing pages, about, contact. */
function renderLanding(page, ctx) {
  const indexable = isIndexable(page);
  const act = page.hero && page.hero.cta === false ? '' : renderBody(`<!--@cta {"where":"hero"${page.hero && page.hero.ctaLabel ? `,"label":${JSON.stringify(page.hero.ctaLabel)}` : ''}}-->`, page);
  const body = `${draftBanner(page)}${header(page.path)}
<main id="main">
${opening(page, { act, crumbs: breadcrumbs(trailFor(page)) })}
<div class="content">
${renderBody(page.body, page)}
</div>
${page.closingCta === false ? '' : closingCta(page)}
</main>
${footer()}
${page.stickyCta === false ? '' : stickyCta()}`;
  return documentHtml({ head: headFor(page, ctx.origin, { indexable }), body, bodyClass: 'is-landing' });
}

function closingCta(page) {
  const title = page.closingTitle || 'Make their birthday feel like a premiere';
  return `<section class="band band--cta">
  <div class="wrap">
    <h2>${esc(fillText(title))}</h2>
    <p class="band--cta__say">Five short steps, a free preview, and a private link they can open on any phone.</p>
    <div class="band--cta__act">${renderBody('<!--@cta {"where":"closing"}-->', page)}</div>
    ${addressedEnvelope()}
  </div>
</section>`;
}

function readingMinutes(html) {
  return Math.max(1, Math.round(stripTags(html).split(/\s+/).length / 200));
}

/** Blog articles. */
function renderArticle(page, ctx) {
  const indexable = isIndexable(page);
  const bodyHtml = renderBody(page.body, page);
  const author = page.author && page.author.name ? page.author.name : `The ${config.brandName} team`;
  const updated = page.updated && page.updated !== page.published ? `, updated <time datetime="${esc(page.updated)}">${esc(humanDate(page.updated))}</time>` : '';
  // One stamp off the sheet: the screenshot cropped to its best part.
  const featured = page.image ? `<figure class="article__image sheet">${img(page.image, { alt: page.imageAlt, eager: true, sizes: '(min-width: 1000px) 260px, 200px', at: cropOf(page.image) })}</figure>` : '';
  const body = `${draftBanner(page)}${header('/blog')}
<main id="main">
<article class="article">
  <header class="hero hero--lavender hero--article">
    <div class="wrap hero__in">
      ${breadcrumbs(trailFor(page))}
      <h1>${esc(fillText(page.h1))}</h1>
      ${page.intro ? `<p class="hero__intro">${fillTokens(page.intro)}</p>` : ''}
      <p class="byline">By ${esc(author)}<br><time datetime="${esc(page.published)}">${esc(humanDate(page.published))}</time>${updated}<br>${readingMinutes(bodyHtml)} min read</p>
      ${featured}
    </div>
  </header>
  <div class="band">
  <div class="wrap narrow prose">
${bodyHtml}
  </div>
  </div>
  <aside class="band band--cta">
    <div class="wrap">
      <h2>Want to send something they will open twice?</h2>
      <p class="band--cta__say">Turn your reasons, photos and a letter into a short birthday film with a cake they light and cut.</p>
      <div class="band--cta__act">${renderBody('<!--@cta {"where":"article"}-->', page)}</div>
      ${addressedEnvelope()}
    </div>
  </aside>
  <div class="band"><div class="wrap narrow">${COMPONENTS.related({ title: 'Read next' }, page)}</div></div>
</article>
</main>
${footer()}
${stickyCta()}`;
  return documentHtml({ head: headFor(page, ctx.origin, { indexable }), body, bodyClass: 'is-article' });
}

/** Policy pages: plain reading layout, no hero. */
function renderLegal(page, ctx) {
  const indexable = isIndexable(page);
  const body = `${draftBanner(page)}${header(page.path)}
<main id="main">
<article class="article">
  <header class="hero hero--lavender hero--plain">
    <div class="wrap hero__in">
      ${breadcrumbs(trailFor(page))}
      <h1>${esc(fillText(page.h1))}</h1>
      <p class="hero__intro">Last updated <time datetime="${esc(lastModified(page))}">${esc(humanDate(lastModified(page)))}</time></p>
    </div>
  </header>
  <div class="band">
  <div class="wrap narrow prose">
${renderBody(page.body, page)}
  </div>
  </div>
</article>
</main>
${footer()}`;
  return documentHtml({ head: headFor(page, ctx.origin, { indexable }), body, bodyClass: 'is-legal' });
}

/** /blog: generated list of published articles. */
export function renderBlogIndex(ctx) {
  const list = articles();
  const newest = list.map((a) => lastModified(a)).sort().pop();
  const page = {
    type: 'page',
    path: '/blog',
    status: 'published',
    title: 'Birthday surprise ideas and guides',
    description: `Practical ideas for birthday surprises, letters and digital gifts: what to write, how to plan from far away, and how to make it personal. From ${config.brandName}.`,
    h1: 'Birthday surprise ideas and guides',
    breadcrumb: 'Ideas',
    updated: newest,
  };
  const cards = list.map((a) => `<li class="stamp"><a href="${esc(a.path)}">
      ${a.image ? img(a.image, { alt: '', sizes: '(min-width: 1000px) 260px, 42vw', at: cropOf(a.image) }) : ''}
      <strong>${esc(a.h1)}</strong>
      <span class="stamp__text">${esc(fillText(a.description))}</span>
      <span class="stamp__meta">${esc(a.category || 'Guide')}, <time datetime="${esc(a.published)}">${esc(humanDate(a.published))}</time></span></a></li>`).join('\n    ');
  const body = `${header('/blog')}
<main id="main">
<section class="hero hero--plain hero--lavender">
  <div class="wrap hero__in">
    ${breadcrumbs(trailFor(page))}
    <h1>${esc(page.h1)}</h1>
    <p class="hero__intro">Honest, practical ideas for making someone feel celebrated, whether you are across the table or across the country.</p>
  </div>
</section>
<section class="band band--peach" aria-label="Guides">
  <div class="wrap">
  ${list.length ? `<ul class="sheet sheet--articles">\n    ${cards}\n  </ul>` : '<p>New guides are on their way.</p>'}
  </div>
</section>
${byRelationship()}
${closingCta(page)}
</main>
${footer()}
${stickyCta()}`;
  return { html: documentHtml({ head: headFor(page, ctx.origin, { indexable: list.length > 0 }), body, bodyClass: 'is-blog' }), page, indexable: list.length > 0 };
}

/** "Ideas by who it's for" on /blog: the relationship and guide pages, with their summaries. */
function byRelationship() {
  const pages = allPages().filter((p) => p.status === 'published' && isIndexable(p) && p.type === 'page' && !['/', CHRISTMAS_PATH, RECAPS_PATH, '/about', '/contact', '/pricing'].includes(p.path));
  if (!pages.length) return '';
  const rel = pages.filter((p) => p.path.startsWith(RELATIONSHIP_PREFIX));
  const other = pages.filter((p) => !p.path.startsWith(RELATIONSHIP_PREFIX));
  const item = (p) => `<li class="card"><a href="${esc(p.path)}"><span class="card__title">${esc(fillText(p.h1))}</span><span class="card__text">${esc(fillText(p.description))}</span></a></li>`;
  return `<section class="band">
  <div class="wrap narrow">
    <h2>Ideas by who it is for</h2>
    <p>Each of these pages has its own ideas, example reasons and letter openings for that relationship, and how to put them into a birthday surprise.</p>
    <ul class="cards">${rel.map(item).join('')}</ul>
    ${other.length ? `<h2>Guides</h2><ul class="cards">${other.map(item).join('')}</ul>` : ''}
  </div>
</section>`;
}

/** Friendly 404 with useful links (served with status 404 and noindex). */
export function renderNotFound(ctx) {
  const page = { type: 'page', path: ctx.path || '/404', status: 'published', title: 'Page not found', description: 'This page does not exist. Make a birthday surprise or browse ideas instead.', h1: 'This page floated away' };
  const body = `${header('')}
<main id="main">
<section class="hero hero--peach">
  <div class="wrap hero__in">
    <h1>${esc(page.h1)}</h1>
    <p class="hero__intro">We could not find that page. If you were sent a birthday surprise, check that you opened the whole link. Or start again from <a href="/">the home page</a> or <a href="/blog">our ideas and guides</a>.</p>
    <div class="hero__act">${renderBody('<!--@cta {"where":"404"}-->', page)}</div>
    ${openEnvelope({ phone: '', words: 'Nothing in here' })}
  </div>
</section>
</main>
${footer()}`;
  const head = headTags({ ...page, title: `${page.h1} | ${config.brandName}`, robots: 'noindex, follow' }, ctx.origin);
  return documentHtml({ head, body, bodyClass: 'is-404' });
}

/** Render any content page by its type. */
export function renderPage(page, ctx) {
  if (page.type === 'article') return renderArticle(page, ctx);
  if (page.type === 'legal') return renderLegal(page, ctx);
  return renderLanding(page, ctx);
}
