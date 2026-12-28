/**
 * Routes for the public, crawlable part of the site:
 *
 *   /                         the home page, with a look of its own (content/pages/home.html, home.js)
 *   content pages             server-rendered HTML from content/ (see content.js, layout.js)
 *   /blog                     generated article list
 *   /birthday                 the builder app (public/birthday.html) with SEO head tags added
 *   /thank-you                post-payment thank-you (same shell; Meta ads conversion URL)
 *   /christmas                a quiet Christmas page (content/pages/christmas.html)
 *   /christmas/make           the same builder, for a Christmas surprise
 *   /yearly-recaps            pick one of the two recaps (content/pages/yearly-recaps.html)
 *   /yearly-recap/make        the yearly recap maker, an app of its own (public/recap.html)
 *   /mixtape-recap/make       the mixtape recap maker, on the same flow (public/mixtape.html)
 *   /apology-card/make …      the makers of the four cards, each an app of its own (../cards.js)
 *   /demo                     a sample surprise anyone can watch (public/demo.html)
 *   /sitemap.xml /robots.txt /llms.txt  /<INDEXNOW_KEY>.txt
 *
 * URL policy: lowercase paths, no trailing slash (except "/"), query strings never change the
 * canonical URL. /index.html and /birthday/ redirect to /birthday.
 */
import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from '../config.js';
import { sendText, allowFrame, YOUTUBE_PLAYER } from '../http.js';
import { esc } from './html.js';
import { getPage } from './content.js';
import { renderPage, renderBlogIndex, renderNotFound, asset, CREATE_PATH, THANKS_PATH, CHRISTMAS_PATH, CHRISTMAS_MAKER_PATH, CHRISTMAS_CREATE_PATH, RECAPS_PATH, RECAP_CREATE_PATH, MIXTAPE_CREATE_PATH, fillTokens } from './layout.js';
import { renderHome } from './home.js';
import { renderChristmas } from './christmas.js';
import { renderRecaps } from './recaps.js';
import { cardAt, cardOf } from '../cards.js';
import { siteOrigin, absUrl, robotsFor, isIndexable, sitemapEntries, sitemapFiles, sitemapXml, robotsTxt, llmsTxt, OG_IMAGE, analyticsMetaTags } from './seo.js';

const PUBLIC = path.join(ROOT, 'public');
// Marketing HTML is the same for every visitor. Short browser TTL, long CDN TTL
// so Mumbai edge serves HITs without calling the function. Deploy invalidates CDN.
const PAGE_CACHE = 'public, max-age=60, s-maxage=86400, stale-while-revalidate=604800';
const PAGE_CDN_CACHE = 'public, s-maxage=86400, stale-while-revalidate=604800';
const SHELL_CACHE = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400';
const SHELL_CDN_CACHE = 'public, s-maxage=3600, stale-while-revalidate=86400';
const cacheHeaders = (cdn) => (cdn ? { 'Vercel-CDN-Cache-Control': cdn } : {});
const memos = new Map(); // response cache entries for sendText (compressed copies + ETag)
const memo = (key) => { if (!memos.has(key)) memos.set(key, {}); return memos.get(key); };

function redirect(res, status, location) {
  res.writeHead(status, { Location: location, 'Cache-Control': status === 301 ? 'public, max-age=3600' : 'no-store' });
  res.end();
}

/** Headers for HTML that must stay out of search results. */
const noindexHeaders = (strong = false) => ({ 'X-Robots-Tag': strong ? 'noindex, nofollow, noarchive' : 'noindex' });

/**
 * CANONICAL_REDIRECT=on: send GET requests for another host or plain http to SITE_URL.
 * Only for page requests: API calls, webhooks and health checks are never redirected.
 */
export function canonicalRedirect(req, res, url) {
  // Only toward a SITE_URL someone set: the built-in default could loop against a host-level redirect.
  if (!config.canonicalRedirect || !config.siteUrl || config.siteUrlIsDefault) return false;
  if (!['GET', 'HEAD'].includes(req.method) || url.pathname.startsWith('/api/')) return false;
  let want;
  try { want = new URL(config.siteUrl); } catch { return false; } // a malformed SITE_URL must not break pages
  const host = String((config.trustProxy && req.headers['x-forwarded-host']) || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const proto = config.trustProxy && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : (req.socket.encrypted ? 'https' : 'http');
  if (!host) return false;
  if (host === want.host.toLowerCase() && `${proto}:` === want.protocol) return false;
  redirect(res, 301, `${want.origin}${url.pathname}${url.search}`);
  return true;
}

/**
 * Public pages asked for on a former production host (config.legacyHosts: birthday-ecommerce.vercel.app,
 * mylifafa.co, www.mylifafa.co by default) 301 to the same path on the canonical origin, so search
 * engines fold the old hosts into the real domain. Only page-like paths move: API calls (webhooks, cron),
 * gift links, media, the builder, the demo and static files keep answering on the old host.
 * Called from handleSite, which only sees GET/HEAD requests that no app route answered.
 */
export function legacyHostRedirect(req, res, url) {
  if (!config.legacyHosts.length || !config.siteUrl) return false;
  const host = String((config.trustProxy && req.headers['x-forwarded-host']) || req.headers.host || '').split(',')[0].trim().toLowerCase();
  if (!host || !config.legacyHosts.includes(host)) return false;
  let want;
  try { want = new URL(config.siteUrl); } catch { return false; } // a malformed SITE_URL must not break pages
  if (want.host.toLowerCase() === host) return false; // SITE_URL is the old host: nothing to move to
  const p = url.pathname;
  if (/^\/(?:api|g|m|u|dev|demo|secret|secrete)(?:\/|$)/.test(p) || p === CREATE_PATH || p.startsWith(`${CREATE_PATH}/`) || p === THANKS_PATH || p.startsWith(`${THANKS_PATH}/`)) return false;
  if (/\.[a-z0-9]{1,8}$/i.test(p) && !/^\/(?:robots\.txt|llms\.txt|sitemap(?:-\d+)?\.xml)$/.test(p)) return false;
  redirect(res, 301, `${want.origin}${p}${url.search}`);
  return true;
}

/* ------------------------------------------------------------------ editorial redirects */
let redirectMap = null;
/** content/redirects.json: 301s for retired or renamed pages (read once in production). */
function editorialRedirect(p) {
  if (!redirectMap || !config.isProd) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/redirects.json'), 'utf8')).redirects || {};
      redirectMap = new Map(Object.entries(raw).filter(([from, to]) => /^\/[a-z0-9\-/]*$/.test(from) && /^\/[a-z0-9\-/#]*$/.test(to) && from !== to));
    } catch {
      redirectMap = new Map();
    }
  }
  return redirectMap.get(p) || null;
}

/* ------------------------------------------------------------------ app shells with SEO tags */
const shells = new Map();
function readShell(file) {
  if (!shells.has(file) || !config.isProd) shells.set(file, fs.readFileSync(path.join(PUBLIC, file), 'utf8'));
  return shells.get(file);
}

/**
 * Add canonical, robots and absolute Open Graph tags to an app page without editing its file.
 * The builder and the demo are apps, not articles: they are crawlable (so links through them
 * count) but kept out of the index, and the content pages are the ones meant to rank.
 */
/** Stamp ?v=<hash> on local /css|/js|/fonts|/img URLs so the CDN can cache them for a year. */
function versionLocalAssets(html) {
  return String(html).replace(/\b(href|src)="(\/(?:css|js|fonts|img)\/[^"?#]+)"/g, (m, attr, path) => `${attr}="${asset(path)}"`);
}

function shellHead(html, { origin, pathName, title, description, image = OG_IMAGE, analytics = true }) {
  const url = absUrl(origin, pathName);
  const tags = [
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="robots" content="${robotsFor(false)}">`,
    `<meta property="og:site_name" content="${esc(config.brandName)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta property="og:image:width" content="${image.width}">`,
    `<meta property="og:image:height" content="${image.height}">`,
    analytics ? analyticsMetaTags() : '',
  ].filter(Boolean).join('\n  ');
  let out = versionLocalAssets(html)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(absUrl(origin, image.path))}">`)
    .replace('</head>', `  ${tags}\n</head>`);
  if (title) {
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
      .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(title)}">`);
  }
  if (description) {
    out = out.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(description)}">`);
  }
  return out;
}

function serveBuilder(req, res, origin) {
  const html = shellHead(readShell('birthday.html'), {
    origin,
    pathName: CREATE_PATH,
    title: `Create a birthday surprise | ${config.brandName}`,
  });
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo('builder') });
}

/** The yearly recap maker. Its preview plays the buyer's song in YouTube's own player. */
function serveRecapBuilder(req, res, origin) {
  const html = shellHead(readShell('recap.html'), {
    origin,
    pathName: RECAP_CREATE_PATH,
    title: `Create a yearly recap | ${config.brandName}`,
  });
  allowFrame(res, YOUTUBE_PLAYER);
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo('recap-builder') });
}

/** The mixtape recap maker. */
function serveMixtapeBuilder(req, res, origin) {
  const html = shellHead(readShell('mixtape.html'), {
    origin,
    pathName: MIXTAPE_CREATE_PATH,
    title: `Create a mixtape recap | ${config.brandName}`,
  });
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo('mixtape-builder') });
}

/** The maker of a card, or the same page as its thank-you page: it knows by its address. */
function serveCardMaker(req, res, origin, { id, card }, { thanks = false } = {}) {
  const html = shellHead(readShell(card.shell), {
    origin,
    pathName: thanks ? THANKS_PATH : card.builderPath,
    title: `${thanks ? 'Thank you for your order' : card.makerTitle} | ${config.brandName}`,
    image: { path: `/img/og-${id}.jpg`, width: 1200, height: 630 },
  });
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo(`${thanks ? 'thanks' : 'card'}-${id}`) });
}

/** The builder again, for a Christmas surprise: the page's address tells the app (core/occasion.js). */
function serveChristmasBuilder(req, res, origin) {
  const html = shellHead(readShell('birthday.html'), {
    origin,
    pathName: CHRISTMAS_CREATE_PATH,
    title: `Create a Christmas surprise | ${config.brandName}`,
    description: 'A tree that lights up with your words, a plum cake, photos on coloured bulbs and a letter, made into a little film. Build it in a few minutes, in English or Hindi, and share a private link.',
    image: { path: '/img/og-christmas.jpg', width: 1200, height: 630 },
  }).replace('make a birthday surprise.', 'make a Christmas surprise.');
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo('christmas-builder') });
}

/** A recap's colours and type on the shop's own page: its sheets, and the classes they hang off. */
const recapLook = (html, mixtape) => html
  .replace('</head>', `${['fonts', 'base', 'maker', 'preview', ...(mixtape ? ['mixtape/theme'] : [])].map((file) => `  <link rel="stylesheet" href="/css/recap/${file}.css">\n`).join('')}</head>`)
  .replace('<body class="page-builder">', `<body class="page-builder page-recap${mixtape ? ' page-mixtape' : ''}">`);

/** Same builder shell at /thank-you so Meta can track the conversion URL after payment. */
function serveThanks(req, res, origin, occasion) {
  const card = cardOf({ occasion });
  if (card) { serveCardMaker(req, res, origin, { id: occasion, card }, { thanks: true }); return; }
  const mixtape = occasion === 'mixtape';
  const recap = occasion === 'recap' || mixtape;
  const shell = readShell('birthday.html');
  const html = shellHead(recap ? recapLook(shell, mixtape) : shell, {
    origin,
    pathName: THANKS_PATH,
    title: `Thank you for your order | ${config.brandName}`,
    // Orders of every occasion land here.
    description: 'Your surprise is ready. Copy the link, note the PIN, and send it.',
  });
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo(recap ? `thanks-${occasion}` : 'thanks') });
}

function serveDemo(req, res, origin) {
  const html = shellHead(readShell('demo.html'), {
    origin,
    pathName: '/demo',
    title: `See an example birthday surprise | ${config.brandName}`,
    description: `Watch a sample ${config.brandName}: a cake to light and cut, balloons with reasons, photos, a letter and a finale. Then make one for someone you love.`,
  });
  sendText(req, res, 200, html, { cache: SHELL_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(SHELL_CDN_CACHE) }, memo: memo('demo') });
}

/** Owner admin shell — login + payment/buyer contact records. Never indexed. */
function serveSecret(req, res, origin) {
  const html = shellHead(readShell('secret.html'), {
    origin,
    pathName: '/secret',
    title: `Owner admin | ${config.brandName}`,
    description: 'Private owner admin.',
    // No analytics or Meta pixel here: this page lists every active gift's link and PIN.
    analytics: false,
  });
  sendText(req, res, 200, html, { cache: 'no-store', headers: noindexHeaders(true), memo: memo('secret') });
}

/* ------------------------------------------------------------------ handler */
/** Returns true when the request was answered. */
export function handleSite(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const p = url.pathname;
  const origin = siteOrigin(req);

  if (legacyHostRedirect(req, res, url)) return true;

  const moved = editorialRedirect(p.toLowerCase().replace(/\/+$/, '') || '/');
  if (moved) { redirect(res, 301, `${moved}${url.search}`); return true; }

  // One URL per page.
  // (On Vercel, public/*.html is served before this router runs: next.config.mjs repeats these.)
  if (p === '/index.html' || p === '/birthday.html' || p === '/birthday/' || p === '/birthday/index.html') { redirect(res, 301, `${CREATE_PATH}${url.search}`); return true; }
  if (p === '/demo.html' || p === '/demo/') { redirect(res, 301, `/demo${url.search}`); return true; }
  if (p === '/gift.html') { redirect(res, 301, '/'); return true; }
  if (p === '/recap.html') { redirect(res, 301, `${RECAP_CREATE_PATH}${url.search}`); return true; }
  if (p === '/mixtape.html') { redirect(res, 301, `${MIXTAPE_CREATE_PATH}${url.search}`); return true; }
  if (p.length > 1 && p.endsWith('/') && !p.startsWith('/g/')) {
    const trimmed = p.replace(/\/+$/, '');
    if (trimmed === '/blog' || getPage(trimmed)) { redirect(res, 301, `${trimmed}${url.search}`); return true; }
  }
  if (p !== p.toLowerCase() && (getPage(p.toLowerCase()) || p.toLowerCase() === '/blog')) { redirect(res, 301, `${p.toLowerCase()}${url.search}`); return true; }

  // The address as it was first shared, with its spelling, and the ways people are likely to type it.
  if (/^\/(?:crismistmas|christmas|xmas)(?:[-_]day)?\/?$/i.test(p) && p !== CHRISTMAS_PATH) { redirect(res, 301, `${CHRISTMAS_PATH}${url.search}`); return true; }
  // Out of season (the page is a draft), the links in gifts already sent and in the makers lead home.
  if ((p === CHRISTMAS_PATH || p === RECAPS_PATH) && !getPage(p)) { redirect(res, 302, `/${url.search}`); return true; }
  if (p === CHRISTMAS_MAKER_PATH || p === `${CHRISTMAS_MAKER_PATH}/`) { redirect(res, 301, `${CHRISTMAS_CREATE_PATH}${url.search}`); return true; }
  if (p === `${CHRISTMAS_CREATE_PATH}/`) { redirect(res, 301, `${CHRISTMAS_CREATE_PATH}${url.search}`); return true; }
  if (p === CHRISTMAS_CREATE_PATH) { serveChristmasBuilder(req, res, origin); return true; }
  if (p === `${RECAP_CREATE_PATH}/`) { redirect(res, 301, `${RECAP_CREATE_PATH}${url.search}`); return true; }
  if (p === RECAP_CREATE_PATH) { serveRecapBuilder(req, res, origin); return true; }
  if (p === `${MIXTAPE_CREATE_PATH}/`) { redirect(res, 301, `${MIXTAPE_CREATE_PATH}${url.search}`); return true; }
  if (p === MIXTAPE_CREATE_PATH) { serveMixtapeBuilder(req, res, origin); return true; }
  // The mixtape has no page of its own: the one that lists both recaps presents it.
  if (p === '/mixtape-recap' || p === '/mixtape-recap/') { redirect(res, 302, `${RECAPS_PATH}${url.search}`); return true; }

  const made = cardAt(p);
  if (made) {
    if (made.at === 'make') serveCardMaker(req, res, origin, made);
    // 302: the short address may get a page of its own one day.
    else redirect(res, made.at === 'short' ? 302 : 301, `${made.card.builderPath}${url.search}`);
    return true;
  }

  if (p === CREATE_PATH) { serveBuilder(req, res, origin); return true; }
  if (p === `${THANKS_PATH}/` || p === `${THANKS_PATH}/index.html`) { redirect(res, 301, `${THANKS_PATH}${url.search}`); return true; }
  if (p === THANKS_PATH) { serveThanks(req, res, origin, url.searchParams.get('occasion')); return true; }
  if (p === '/demo') { serveDemo(req, res, origin); return true; }
  if (p === '/secrete' || p === '/secrete/' || p === '/secret/') { redirect(res, 301, `/secret${url.search}`); return true; }
  if (p === '/secret.html') { redirect(res, 301, `/secret${url.search}`); return true; }
  if (p === '/secret') { serveSecret(req, res, origin); return true; }

  if (p === '/robots.txt') {
    sendText(req, res, 200, robotsTxt(origin), { type: 'text/plain; charset=utf-8', cache: PAGE_CACHE, headers: cacheHeaders(PAGE_CDN_CACHE), memo: memo('robots') });
    return true;
  }
  if (p === '/llms.txt') {
    sendText(req, res, 200, llmsTxt(origin, (text) => fillTokens(text, { html: false })), { type: 'text/plain; charset=utf-8', cache: PAGE_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(PAGE_CDN_CACHE) }, memo: memo('llms') });
    return true;
  }
  if (config.indexNowKey && p === `/${config.indexNowKey}.txt`) {
    sendText(req, res, 200, config.indexNowKey, { type: 'text/plain; charset=utf-8', cache: 'public, max-age=86400' });
    return true;
  }
  const sm = /^\/sitemap(?:-(\d+))?\.xml$/.exec(p);
  if (sm) {
    const blog = renderBlogIndex({ origin });
    const entries = sitemapEntries(blog.indexable ? [{ path: '/blog', lastmod: blog.page.updated }] : []);
    const { index, parts } = sitemapFiles(origin, entries);
    let xml = null;
    if (!sm[1]) xml = index || sitemapXml(origin, parts[0]);
    else if (index && parts[Number(sm[1]) - 1]) xml = sitemapXml(origin, parts[Number(sm[1]) - 1]);
    if (!xml) return false;
    sendText(req, res, 200, xml, { type: 'application/xml; charset=utf-8', cache: PAGE_CACHE, headers: { ...noindexHeaders(), ...cacheHeaders(PAGE_CDN_CACHE) }, memo: memo(p) });
    return true;
  }

  if (p === '/blog') {
    const { html, indexable } = renderBlogIndex({ origin });
    const headers = { ...(indexable && config.indexing ? {} : noindexHeaders()), ...cacheHeaders(PAGE_CDN_CACHE) };
    sendText(req, res, 200, html, { cache: PAGE_CACHE, headers, memo: memo('/blog') });
    return true;
  }

  const page = getPage(p);
  if (!page) return false;
  const html = page.template === 'home' ? renderHome(page, { origin })
    : page.template === 'christmas' ? renderChristmas(page, { origin })
      : page.template === 'recaps' ? renderRecaps(page, { origin })
        : renderPage(page, { origin });
  const indexable = isIndexable(page) && config.indexing;
  const headers = { ...(indexable ? {} : noindexHeaders()), ...(page.status === 'draft' ? {} : cacheHeaders(PAGE_CDN_CACHE)) };
  sendText(req, res, 200, html, { cache: page.status === 'draft' ? 'no-store' : PAGE_CACHE, headers, memo: memo(p) });
  return true;
}

/** A real 404 page for unknown page paths (it used to be a redirect home, a "soft 404"). */
export function notFoundPage(req, res, url) {
  const html = renderNotFound({ origin: siteOrigin(req), path: url.pathname });
  sendText(req, res, 404, html, { cache: 'no-store', headers: noindexHeaders() });
}
