/**
 * Page chrome (header, footer), reusable content components and the page templates for the
 * server-rendered public site. Pages are complete HTML on first response: no JavaScript is needed
 * to read them. /js/site.js only adds analytics and small enhancements.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, ROOT } from '../config.js';
import { esc, attrs, humanDate, stripTags } from './html.js';
import { allPages, articles, getPage, lastModified } from './content.js';
import { headTags, robotsFor, isIndexable, graph, organization, website, webApplication, breadcrumbList, webPage, article, OG_IMAGE, analyticsMetaTags } from './seo.js';

const PUBLIC = path.join(ROOT, 'public');
export const CREATE_PATH = '/birthday';
/** Post-payment thank-you URL (Meta ads conversion / URL rules). */
export const THANKS_PATH = '/thank-you';
/**
 * The Christmas surprise: its page (content/pages/christmas.html, drawn by site/christmas.js) and its
 * builder. Set that file's "status" to "draft" when the season is over: the page and every link to it
 * go away. Gifts already sent keep working, and the builder still answers at its address, because
 * that is where buyers come back to for their gift's link, PIN and invoice.
 */
export const CHRISTMAS_PATH = '/christmas';
export const CHRISTMAS_MAKER_PATH = '/maker';
export const CHRISTMAS_CREATE_PATH = '/christmas/make';
export const christmasIsOn = () => Boolean(getPage(CHRISTMAS_PATH));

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
 * site.css, inlined into every marketing page: one fewer round trip before first paint (most
 * search visitors see a single page, so this beats caching it separately). Font URLs inside get
 * their ?v= hash so the fonts themselves can be cached for a year.
 */
let cssCache = { key: '', css: '' };
function inlineCss() {
  const file = path.join(PUBLIC, 'css/site.css');
  let st;
  try { st = fs.statSync(file); } catch { return ''; }
  const key = `${st.mtimeMs}:${st.size}`;
  if (cssCache.key !== key) {
    const raw = fs.readFileSync(file, 'utf8');
    const css = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/url\('(\/fonts\/[^']+)'\)/g, (m, u) => `url('${asset(u)}')`)
      .replace(/\s*\n\s*/g, '\n')
      .replace(/<\/style/gi, '<\\/style');
    cssCache = { key, css };
  }
  return cssCache.css;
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
 * lazy unless `eager` (use eager + high priority only for the main image above the fold).
 */
export function img(name, { alt, sizes = '100vw', eager = false, cls = '' } = {}) {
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
  })}>`;
}

/* ------------------------------------------------------------------ text tokens */
/** {{price}} {{days}} {{brand}} … in content files, filled from config so copy never goes stale. */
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
    days: String(config.linkExpiryDays),
    months: String(Math.round(config.linkExpiryDays / 30)),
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

/* ------------------------------------------------------------------ icons (decorative) */
const ICON = {
  cake: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 20h16M5.5 20v-6.5a1.5 1.5 0 011.5-1.5h10a1.5 1.5 0 011.5 1.5V20M5.5 15.5c1.2 0 1.2 1 2.4 1s1.2-1 2.4-1 1.2 1 2.4 1 1.2-1 2.4-1 1.2 1 2.4 1M12 12V9M12 4.5c.9 1 1.2 1.8.9 2.4a1 1 0 01-1.8 0c-.3-.6 0-1.4.9-2.4z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M13 6l6 6-6 6"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 5.5v13a1 1 0 001.5.86l10.4-6.5a1 1 0 000-1.72L9.5 4.64A1 1 0 008 5.5z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.2 4.2L19 7"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M6.5 10.5h11a1 1 0 011 1v7a1 1 0 01-1 1h-11a1 1 0 01-1-1v-7a1 1 0 011-1zM8.5 10.5V8a3.5 3.5 0 017 0v2.5"/></svg>',
};

/* ------------------------------------------------------------------ links */
const RELATIONSHIP_PREFIX = '/birthday-surprise-for-';

function navLinks() {
  return [
    ...(christmasIsOn() ? [{ href: CHRISTMAS_PATH, label: 'Christmas' }] : []),
    { href: '/#how-it-works', label: 'How it works' },
    { href: '/demo', label: 'See an example' },
    { href: '/blog', label: 'Ideas' },
  ];
}

/** Footer groups, built from the content registry so new pages are linked automatically. */
function footerGroups() {
  const published = allPages().filter((p) => p.status === 'published');
  const pages = published.filter(isIndexable);
  const byPath = (a, b) => a.path.localeCompare(b.path);
  const COMPANY = ['/about', '/contact', '/pricing'];
  const relation = pages.filter((p) => p.path.startsWith(RELATIONSHIP_PREFIX)).sort(byPath);
  const guides = pages.filter((p) => p.type === 'page' && p.path !== '/' && p.path !== CHRISTMAS_PATH && !p.path.startsWith(RELATIONSHIP_PREFIX) && !COMPANY.includes(p.path)).sort(byPath);
  // Business and policy pages are always linked from every page (payment providers check for
  // them), even if a page asks to stay out of search results.
  const company = [...COMPANY.map((p) => published.find((x) => x.path === p)), ...published.filter((p) => p.type === 'legal').sort(byPath)].filter(Boolean);
  const label = (p) => p.navLabel || p.breadcrumb || p.h1;
  return [
    { title: 'Make one', links: [{ href: CREATE_PATH, label: 'Create a birthday surprise' }, ...(christmasIsOn() ? [{ href: CHRISTMAS_PATH, label: 'Create a Christmas surprise' }] : []), { href: '/demo', label: 'See an example' }, { href: getPage('/pricing') ? '/pricing' : '/#pricing', label: 'Price' }, { href: '/#how-it-works', label: 'How it works' }] },
    { title: 'Surprise ideas for', links: relation.map((p) => ({ href: p.path, label: label(p) })) },
    { title: 'Guides', links: [...guides.map((p) => ({ href: p.path, label: label(p) })), { href: '/blog', label: 'All ideas and guides' }] },
    { title: config.brandName, links: company.map((p) => ({ href: p.path, label: label(p) })) },
  ].filter((g) => g.links.length);
}

const ctaAttrs = (where) => attrs({ 'data-track': 'cta_click', 'data-cta': where });

/* ------------------------------------------------------------------ chrome */
/** nav and cta are for a page with its own menu and button (the Christmas page). */
export function header(currentPath, { nav = navLinks(), cta = { href: CREATE_PATH, label: 'Create a surprise' } } = {}) {
  const links = nav.map((l) => `<a href="${esc(l.href)}"${currentPath === l.href ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`).join('');
  return `<header class="site-header">
  <div class="wrap site-header__in">
    <a class="brand" href="/"${currentPath === '/' ? ' aria-current="page"' : ''}><img class="brand__badge" src="/img/brand/wishora-mark-128.png" width="34" height="34" alt="" decoding="async"><span class="brand__name">${esc(config.brandName)}</span></a>
    <nav class="site-nav" aria-label="Main">${links}</nav>
    <a class="btn btn--primary btn--sm" href="${esc(cta.href)}"${ctaAttrs('header')}>${esc(cta.label)}</a>
  </div>
</header>`;
}

export function footer() {
  const groups = footerGroups().map((g) => `<div class="site-footer__col"><h2 class="site-footer__title">${esc(g.title)}</h2><ul>${g.links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join('')}</ul></div>`).join('');
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="site-footer__grid">${groups}</div>
    <p class="site-footer__note">${config.brandTagline ? `${esc(config.brandName)} · ${esc(config.brandTagline)} Personalised` : `${esc(config.brandName)}: personalised`} online birthday surprises, made in a few minutes and shared as a private link. Prices in Indian rupees.</p>
    <p class="site-footer__copy"><button type="button" class="site-footer__copy-btn" data-admin-gate aria-label="© ${new Date().getFullYear()} ${esc(config.brandName)}">© ${new Date().getFullYear()} ${esc(config.brandName)}</button></p>
  </div>
</footer>`;
}

function stickyCta(label = 'Create a birthday surprise') {
  return `<div class="sticky-cta"><a class="btn btn--primary btn--block" href="${CREATE_PATH}"${ctaAttrs('sticky')}>${esc(label)} ${ICON.arrow}</a></div>`;
}

function breadcrumbs(trail) {
  if (trail.length < 2) return '';
  const items = trail.map((c, i) => (i === trail.length - 1
    ? `<li><span aria-current="page">${esc(c.name)}</span></li>`
    : `<li><a href="${esc(c.path)}">${esc(c.name)}</a></li>`)).join('');
  return `<nav class="crumbs wrap" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}

function trailFor(page) {
  const trail = [{ name: 'Home', path: '/' }];
  if (page.type === 'article') trail.push({ name: 'Ideas', path: '/blog' });
  if (page.path !== '/') trail.push({ name: page.breadcrumb || page.h1, path: page.path });
  return trail;
}

/** The whole document. headEnd: extra tags that must come after the site's own CSS and script. */
export function documentHtml({ head, body, bodyClass = '', headEnd = '' }) {
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  ${head}
  <meta name="theme-color" content="#fdece2">
  <link rel="icon" href="/img/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/img/favicon-32.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="/img/site/apple-touch-icon.png">
  <link rel="preload" href="${asset('/fonts/baloo2-latin.woff2')}" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${asset('/fonts/nunito-latin.woff2')}" as="font" type="font/woff2" crossorigin>
  <style>${inlineCss()}</style>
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
const SCENES = [
  { img: 'scene-tree', title: 'Their name in hearts', text: 'After an arrow finds a heart, a tree grows into one big heart around their name and new age.' },
  { img: 'scene-cake', title: 'Their cake, their candles', text: 'They light each candle, press and hold to blow them out, then cut the first slice.' },
  { img: 'scene-balloons', title: 'Balloons full of reasons', text: 'Every balloon they pop shows one reason you love them, in your words.' },
  { img: 'scene-memories', title: 'Photos on fairy lights', text: 'Up to {{photos}} of your photos, each with a short caption.' },
  { img: 'scene-letter', title: 'Your letter', text: 'An envelope they tap open, with your letter inside, signed by you.' },
  { img: 'scene-finale', title: 'The finale', text: 'Happy Birthday with their name, a little party, and a button to watch it all again.' },
];

const COMPONENTS = {
  /** Primary call to action with the price line. args: { label, secondary } */
  cta(args = {}) {
    const label = args.label || 'Create your birthday surprise';
    const where = args.where || 'inline';
    return `<div class="cta-row">
  <a class="btn btn--primary btn--lg" href="${CREATE_PATH}"${ctaAttrs(where)}>${esc(label)} ${ICON.arrow}</a>
  ${args.secondary === false ? '' : `<a class="btn btn--ghost btn--lg" href="/demo"${attrs({ 'data-track': 'demo_click', 'data-cta': where })}>${ICON.play} See an example</a>`}
</div>
<p class="cta-note">Free to build and preview. ₹{{price}} once when you are happy with it.</p>`;
  },

  /** Screenshots of the real film, in order. */
  demo(args = {}) {
    const items = SCENES.map((s) => `<li><figure class="shot">
    <div class="phone">${img(s.img, { alt: `${s.title}: ${s.text}`, sizes: '(min-width: 1180px) 160px, (min-width: 900px) 220px, 58vw' })}</div>
    <figcaption><strong>${esc(s.title)}</strong> ${esc(s.text)}</figcaption>
  </figure></li>`).join('\n  ');
    return `<ul class="shots"${args.label ? ` aria-label="${esc(args.label)}"` : ''}>
  ${items}
</ul>`;
  },

  /** How it works, four steps. */
  steps() {
    const steps = [
      ['Add the birthday star', 'Their name and, if you like, the age they are turning. Then pick one of three cakes.'],
      ['Fill it with your words', 'Up to {{reasons}} reasons you love them (one per balloon), up to {{photos}} photos with captions, and a letter of up to {{letterMax}} characters. Starter lines help if you get stuck.'],
      ['Lock it and watch the preview', 'Choose a 4- or 6-digit PIN and an optional hint, then watch the whole film yourself. Building and previewing cost nothing.'],
      ['Pay once and send the link', 'Pay ₹{{price}} to create the private link. It stays open for {{days}} days. Share it on WhatsApp or anywhere, and tell them the PIN yourself.'],
    ];
    return `<ol class="steps">${steps.map(([t, d], i) => `<li class="step"><span class="step__n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3>${esc(t)}</h3><p>${d}</p></li>`).join('')}</ol>`;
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

  /** The real price, from PRICE_INR / MRP_INR / LINK_EXPIRY_DAYS. */
  pricing() {
    const mrp = config.mrpInr > config.priceInr ? `<s class="price__mrp" aria-label="Regular price ₹${config.mrpInr}">₹${config.mrpInr}</s>` : '';
    return `<div class="price-card">
  <p class="price"><span class="price__amount">₹{{price}}</span>${mrp}<span class="price__per">per surprise, paid once</span></p>
  <ul class="ticks">
    <li>${ICON.check}<span>Everything included: cake, balloons, up to {{photos}} photos, your letter and music</span></li>
    <li>${ICON.check}<span>Build and watch the full preview free, pay only when you are happy</span></li>
    <li>${ICON.check}<span>Private link, locked with your PIN, open for {{days}} days with unlimited views</span></li>
    <li>${ICON.check}<span>Opens on any phone or computer. No app, no account, no subscription</span></li>
    <li>${ICON.check}<span>Pay with UPI, cards and other methods offered by Razorpay</span></li>
  </ul>
  <a class="btn btn--primary btn--block" href="${CREATE_PATH}"${ctaAttrs('pricing')}>Start making it ${ICON.arrow}</a>
</div>`;
  },

  /** How private gifts stay private (true statements about the product only). */
  privacy() {
    const items = [
      ['Locked with a PIN', 'You choose a 4- or 6-digit PIN. Before it is typed, the link shows only their name, your name and your hint. Your reasons, photos and letter are sent only after the right PIN, and repeated wrong guesses are blocked.'],
      ['Kept out of search', `Gift pages tell search engines not to list them${config.ogShowRecipientName ? '' : ', link previews show no names, photos or messages,'} and every link is a long random code that cannot be guessed.`],
      ['Deleted when it ends', 'After {{days}} days the link closes, and its photos and messages are deleted from our servers.'],
    ];
    return `<ul class="privacy">${items.map(([t, d]) => `<li>${ICON.lock}<div><h3>${esc(t)}</h3><p>${d}</p></div></li>`).join('')}</ul>`;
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

  /** Cards linking to related pages listed in front matter "related". */
  related(args = {}, page) {
    const list = (page.related || []).map((p) => getPage(p)).filter((p) => p && p.status === 'published');
    if (!list.length) return '';
    return `<section class="related" aria-labelledby="related-title">
  <h2 id="related-title">${esc(args.title || 'Keep reading')}</h2>
  <ul class="cards">${list.map((p) => `<li class="card"><a href="${esc(p.path)}"><span class="card__eyebrow">${esc(p.type === 'article' ? (p.category || 'Guide') : 'Ideas')}</span><span class="card__title">${esc(p.h1)}</span><span class="card__text">${esc(fillText(p.description))}</span></a></li>`).join('')}</ul>
</section>`;
  },

  /** A single screenshot. args: { name, alt, caption } */
  shot(args = {}) {
    const caption = args.caption ? `<figcaption>${esc(args.caption)}</figcaption>` : '';
    return `<figure class="shot shot--single"><div class="phone">${img(args.name, { alt: args.alt, sizes: '(min-width: 900px) 260px, 62vw' })}</div>${caption}</figure>`;
  },
};

/** Lines between <!--christmas--> and <!--/christmas--> are left out when the Christmas page is off. */
const seasonal = (body) => (christmasIsOn() ? body : body.replace(/<!--christmas-->[\s\S]*?<!--\/christmas-->/g, '')).replace(/<!--\/?christmas-->/g, '');

/** Replace <!--@name {json}--> markers in body HTML with components, then fill {{tokens}}. */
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
  return fillTokens(out);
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

function heroImage(page, { sizes = '(min-width: 900px) 300px, 64vw', frameClass = 'phone phone--hero' } = {}) {
  if (!page.hero || !page.hero.image) return '';
  return `<div class="hero__media"><div class="${frameClass}">${img(page.hero.image, { alt: page.hero.alt, eager: true, sizes })}</div></div>`;
}

/** One line under the home page's header while the Christmas page is on. */
function christmasStrip() {
  if (!christmasIsOn()) return '';
  return `
<a class="xmas-strip" href="${CHRISTMAS_PATH}"${ctaAttrs('christmas-strip')}><span><strong>New for Christmas:</strong> a tree that lights up with your words</span> ${ICON.arrow}</a>`;
}

/** Home first viewport: brand + headline, product film, short line + CTA. Media sits in-view on phones. */
function homeHero(page) {
  const intro = page.intro ? `<p class="hero__intro">${fillTokens(page.intro)}</p>` : '';
  const cta = renderBody('<!--@cta {"where":"hero","secondary":false,"label":"Create your birthday surprise"}-->', page);
  const media = page.hero && page.hero.image
    ? `<div class="hero__media">
      <div class="hero__stage" aria-hidden="true"></div>
      <div class="phone phone--hero">${img(page.hero.image, { alt: page.hero.alt, eager: true, sizes: '(min-width: 900px) 320px, 58vw' })}</div>
    </div>`
    : '';
  return `<section class="hero hero--home${page.hero && page.hero.image ? ' hero--media' : ''}">
  <div class="hero__glow" aria-hidden="true"></div>
  <div class="wrap hero__in">
    <div class="hero__copy">
      <div class="hero__lede">
        <p class="hero__brand">${esc(config.brandName)}</p>
        ${config.brandTagline ? `<p class="hero__tagline">${esc(config.brandTagline)}</p>` : ''}
        <h1>${esc(fillText(page.h1))}</h1>
      </div>
      <div class="hero__action">
        ${intro}
        ${cta}
        <p class="hero__demo"><a class="link-arrow" href="/demo" data-track="demo_click" data-cta="hero">Watch a 3-minute example</a></p>
      </div>
    </div>
    ${media}
  </div>
</section>`;
}

/** Landing pages, home, about, contact. */
function renderLanding(page, ctx) {
  const indexable = isIndexable(page);
  const trail = trailFor(page);
  const isHome = page.path === '/';
  const intro = page.intro ? `<p class="hero__intro">${fillTokens(page.intro)}</p>` : '';
  const heroCta = page.hero && page.hero.cta === false ? '' : renderBody(`<!--@cta {"where":"hero"${page.hero && page.hero.ctaLabel ? `,"label":${JSON.stringify(page.hero.ctaLabel)}` : ''}}-->`, page);
  const hero = isHome ? homeHero(page) : `<section class="hero${page.hero && page.hero.image ? ' hero--media' : ''}">
  <div class="wrap hero__in">
    <div class="hero__text">
      ${page.eyebrow ? `<p class="eyebrow">${esc(fillText(page.eyebrow))}</p>` : ''}
      <h1>${esc(fillText(page.h1))}</h1>
      ${intro}
      ${heroCta}
    </div>
    ${heroImage(page)}
  </div>
</section>`;
  const body = `${draftBanner(page)}${header(page.path)}${isHome ? christmasStrip() : ''}
<main id="main">
${isHome ? '' : breadcrumbs(trail)}
${hero}
<div class="content">
${renderBody(page.body, page)}
</div>
${page.closingCta === false ? '' : closingCta(page)}
</main>
${footer()}
${page.stickyCta === false ? '' : stickyCta()}`;
  return documentHtml({ head: headFor(page, ctx.origin, { indexable }), body, bodyClass: isHome ? 'is-home' : 'is-landing' });
}

function closingCta(page) {
  const title = page.closingTitle || 'Make their birthday feel like a premiere';
  return `<section class="band band--cta">
  <div class="wrap narrow center">
    <h2>${esc(fillText(title))}</h2>
    <p>Five short steps, a free preview, and a private link they can open on any phone.</p>
    ${renderBody('<!--@cta {"where":"closing"}-->', page)}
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
  const updated = page.updated && page.updated !== page.published ? ` · Updated <time datetime="${esc(page.updated)}">${esc(humanDate(page.updated))}</time>` : '';
  // Product screenshots are phone-shaped: shown in the same compact phone frame as the hero.
  const featured = page.image ? `<figure class="article__image"><div class="phone phone--article">${img(page.image, { alt: page.imageAlt, eager: true, sizes: '240px' })}</div></figure>` : '';
  const body = `${draftBanner(page)}${header('/blog')}
<main id="main">
${breadcrumbs(trailFor(page))}
<article class="article">
  <header class="wrap narrow article__head">
    ${page.category ? `<p class="eyebrow">${esc(page.category)}</p>` : ''}
    <h1>${esc(fillText(page.h1))}</h1>
    ${page.intro ? `<p class="article__dek">${fillTokens(page.intro)}</p>` : ''}
    <p class="byline">By ${esc(author)} · <time datetime="${esc(page.published)}">${esc(humanDate(page.published))}</time>${updated} · ${readingMinutes(bodyHtml)} min read</p>
  </header>
  ${featured}
  <div class="wrap narrow prose">
${bodyHtml}
  </div>
  <aside class="wrap narrow">
    <div class="cta-box">
      <h2>Want to send something they will open twice?</h2>
      <p>Turn your reasons, photos and a letter into a short birthday film with a cake they light and cut. Free to build and preview.</p>
      ${renderBody('<!--@cta {"where":"article"}-->', page)}
    </div>
  </aside>
  <div class="wrap narrow">${COMPONENTS.related({ title: 'Read next' }, page)}</div>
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
${breadcrumbs(trailFor(page))}
<article class="article">
  <header class="wrap narrow article__head">
    <h1>${esc(fillText(page.h1))}</h1>
    <p class="byline">Last updated <time datetime="${esc(lastModified(page))}">${esc(humanDate(lastModified(page)))}</time></p>
  </header>
  <div class="wrap narrow prose">
${renderBody(page.body, page)}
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
  const cards = list.map((a) => `<li class="card card--article"><a href="${esc(a.path)}">
      ${a.image ? `<span class="card__media">${img(a.image, { alt: '', sizes: '(min-width: 900px) 340px, 92vw' })}</span>` : ''}
      <span class="card__eyebrow">${esc(a.category || 'Guide')} · <time datetime="${esc(a.published)}">${esc(humanDate(a.published))}</time></span>
      <span class="card__title">${esc(a.h1)}</span>
      <span class="card__text">${esc(fillText(a.description))}</span></a></li>`).join('\n    ');
  const body = `${header('/blog')}
<main id="main">
${breadcrumbs(trailFor(page))}
<section class="hero hero--plain">
  <div class="wrap narrow">
    <h1>${esc(page.h1)}</h1>
    <p class="hero__intro">Honest, practical ideas for making someone feel celebrated, whether you are across the table or across the country.</p>
  </div>
</section>
<div class="wrap">
  ${list.length ? `<ul class="cards cards--articles">\n    ${cards}\n  </ul>` : '<p class="center">New guides are on their way.</p>'}
</div>
${byRelationship()}
${closingCta(page)}
</main>
${footer()}
${stickyCta()}`;
  return { html: documentHtml({ head: headFor(page, ctx.origin, { indexable: list.length > 0 }), body, bodyClass: 'is-blog' }), page, indexable: list.length > 0 };
}

/** "Ideas by who it's for" on /blog: the relationship and guide pages, with their summaries. */
function byRelationship() {
  const pages = allPages().filter((p) => p.status === 'published' && isIndexable(p) && p.type === 'page' && !['/', CHRISTMAS_PATH, '/about', '/contact', '/pricing'].includes(p.path));
  if (!pages.length) return '';
  const rel = pages.filter((p) => p.path.startsWith(RELATIONSHIP_PREFIX));
  const other = pages.filter((p) => !p.path.startsWith(RELATIONSHIP_PREFIX));
  const item = (p) => `<li><a href="${esc(p.path)}">${esc(fillText(p.h1))}</a>: ${esc(fillText(p.description))}</li>`;
  return `<section class="band band--soft">
  <div class="wrap narrow">
    <h2>Ideas by who it is for</h2>
    <p>Each of these pages has its own ideas, example reasons and letter openings for that relationship, and how to put them into a birthday surprise.</p>
    <ul>${rel.map(item).join('')}</ul>
    ${other.length ? `<h2>Guides</h2><ul>${other.map(item).join('')}</ul>` : ''}
  </div>
</section>`;
}

/** Friendly 404 with useful links (served with status 404 and noindex). */
export function renderNotFound(ctx) {
  const page = { type: 'page', path: ctx.path || '/404', status: 'published', title: 'Page not found', description: 'This page does not exist. Make a birthday surprise or browse ideas instead.', h1: 'This page floated away' };
  const body = `${header('')}
<main id="main">
<section class="hero hero--plain">
  <div class="wrap narrow center">
    <p class="eyebrow">404</p>
    <h1>${esc(page.h1)}</h1>
    <p class="hero__intro">We could not find that page. If you were sent a birthday surprise, check that you opened the whole link.</p>
    ${renderBody('<!--@cta {"where":"404"}-->', page)}
    <p><a href="/">Home</a> · <a href="/blog">Ideas and guides</a></p>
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
