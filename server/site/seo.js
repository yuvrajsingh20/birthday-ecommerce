/**
 * Search metadata for the public site: canonical URLs, <head> tags, JSON-LD, sitemap.xml,
 * robots.txt and llms.txt. Everything is built from config + the content registry, so a page
 * added under content/ shows up in all of them, and nothing is hard-coded to a domain.
 */
import { config } from '../config.js';
import { metaPixelScript } from '../meta-pixel.js';
import { linkLife } from '../link-life.js';
import { esc, escXml, jsonForScript, stripTags } from './html.js';
import { allPages, articles, lastModified } from './content.js';

export const SITE_LANG = 'en-IN';
export const OG_IMAGE = { path: '/img/site/og-default.jpg', width: 1200, height: 630, alt: 'A birthday surprise film on a phone: a cake with lit candles, balloons and a letter' };
export const LOGO = { path: '/img/site/logo-512.png', width: 512, height: 512 };

/** The canonical origin: SITE_URL (or BASE_URL); locally, the request's own origin. */
export function siteOrigin(req) {
  if (config.siteUrl) return config.siteUrl;
  const proto = config.trustProxy && req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).split(',')[0].trim() : (req.socket.encrypted ? 'https' : 'http');
  const host = (config.trustProxy && req.headers['x-forwarded-host'] ? String(req.headers['x-forwarded-host']).split(',')[0].trim() : req.headers.host) || `localhost:${config.port}`;
  return `${proto}://${host}`;
}

export const absUrl = (origin, p) => (/^https?:\/\//.test(p) ? p : `${origin}${p === '/' ? '/' : p}`);

/** robots meta for a page, honouring SEO_INDEXING. */
export function robotsFor(indexable) {
  if (!config.indexing) return 'noindex, nofollow';
  return indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow';
}

const validCanonical = (c) => (typeof c === 'string' && /^https:\/\/[^\s"<>]+$/.test(c) ? c : '');

/** Is a page eligible for the index and the sitemap? */
export function isIndexable(page) {
  if (page.status !== 'published') return false;
  if (typeof page.indexable === 'function') return !!page.indexable();
  return page.indexable !== false;
}

/**
 * <head> tags shared by every public page. `page` needs: title (full, already branded),
 * description, path. Optional: robots, ogType, image {path,width,height,alt}, jsonLd, extraHead.
 */
export function headTags(page, origin) {
  // "canonical" in front matter (absolute https URL) is for content first published elsewhere.
  const url = validCanonical(page.canonical) || absUrl(origin, page.path);
  const img = page.image || OG_IMAGE;
  const imgUrl = absUrl(origin, img.path);
  const tags = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta name="robots" content="${esc(page.robots || robotsFor(true))}">`,
    `<meta property="og:site_name" content="${esc(config.brandName)}">`,
    `<meta property="og:type" content="${esc(page.ogType || 'website')}">`,
    `<meta property="og:title" content="${esc(page.ogTitle || page.title)}">`,
    `<meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:locale" content="en_IN">`,
    `<meta property="og:image" content="${esc(imgUrl)}">`,
    img.width ? `<meta property="og:image:width" content="${img.width}">` : '',
    img.height ? `<meta property="og:image:height" content="${img.height}">` : '',
    img.alt ? `<meta property="og:image:alt" content="${esc(img.alt)}">` : '',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(page.ogTitle || page.title)}">`,
    `<meta name="twitter:description" content="${esc(page.description)}">`,
    `<meta name="twitter:image" content="${esc(imgUrl)}">`,
    page.published ? `<meta property="article:published_time" content="${esc(page.published)}">` : '',
    page.updated ? `<meta property="article:modified_time" content="${esc(page.updated)}">` : '',
    ...verificationTags(page.path),
  ];
  if (page.jsonLd) tags.push(`<script type="application/ld+json">${jsonForScript(page.jsonLd)}</script>`);
  return tags.filter(Boolean).join('\n  ');
}

/**
 * GA4 / Meta Pixel ids as <meta> tags for public/js/core/analytics.js, plus Meta's base code
 * (inline: server/meta-pixel.js) and its noscript fallback.
 * `meta: false` leaves Meta out: gift pages, whose URL is the gift's private link.
 */
export function analyticsMetaTags({ meta = true } = {}) {
  const tags = [];
  if (config.ga4.measurementId) tags.push(`<meta name="ga4-id" content="${esc(config.ga4.measurementId)}">`);
  if (meta && config.metaPixel.id) {
    tags.push(`<meta name="meta-pixel-id" content="${esc(config.metaPixel.id)}">`);
    tags.push(`<script>${metaPixelScript()}</script>`);
    tags.push(`<noscript><img height="1" width="1" style="display:none" src="https://www.facebook.com/tr?id=${esc(config.metaPixel.id)}&ev=PageView&noscript=1" alt="" /></noscript>`);
  }
  return tags.join('\n  ');
}

/** Search engine verification tokens: placed on the home page only, which is where they look. */
export function verificationTags(p) {
  if (p !== '/') return [];
  return [
    config.googleSiteVerification ? `<meta name="google-site-verification" content="${esc(config.googleSiteVerification)}">` : '',
    config.bingSiteVerification ? `<meta name="msvalidate.01" content="${esc(config.bingSiteVerification)}">` : '',
    config.metaPixel.domainVerification ? `<meta name="facebook-domain-verification" content="${esc(config.metaPixel.domainVerification)}">` : '',
  ];
}

/* ------------------------------------------------------------------ JSON-LD */
export const orgId = (origin) => `${origin}/#organization`;
export const siteId = (origin) => `${origin}/#website`;

/** The business, from config only. Nothing here is invented: unset details are simply left out. */
export function organization(origin) {
  const org = {
    '@type': 'Organization',
    '@id': orgId(origin),
    name: config.brandName,
    url: `${origin}/`,
    logo: { '@type': 'ImageObject', url: absUrl(origin, LOGO.path), width: LOGO.width, height: LOGO.height },
    description: brandDescription(),
  };
  if (config.brandTagline) org.slogan = config.brandTagline;
  if (config.supportEmail) org.email = config.supportEmail;
  const phone = whatsappNumber();
  if (config.supportEmail || phone) {
    org.contactPoint = [{
      '@type': 'ContactPoint',
      contactType: 'customer support',
      ...(config.supportEmail ? { email: config.supportEmail } : {}),
      ...(phone ? { telephone: `+${phone}` } : {}),
      availableLanguage: ['English', 'Hindi'],
      areaServed: 'IN',
    }];
  }
  if (config.socialProfiles.length) org.sameAs = config.socialProfiles;
  return org;
}

export function website(origin) {
  return {
    '@type': 'WebSite',
    '@id': siteId(origin),
    url: `${origin}/`,
    name: config.brandName,
    description: brandDescription(),
    publisher: { '@id': orgId(origin) },
    inLanguage: SITE_LANG,
  };
}

/** The product as a web application with its one real offer (price from PRICE_INR). */
export function webApplication(origin) {
  return {
    '@type': 'WebApplication',
    '@id': `${origin}/#app`,
    name: `${config.brandName} maker`,
    url: absUrl(origin, '/birthday'),
    applicationCategory: 'LifestyleApplication',
    operatingSystem: 'Any (runs in a web browser)',
    browserRequirements: 'Requires JavaScript and a modern web browser',
    inLanguage: ['en', 'hi'],
    description: brandDescription(),
    publisher: { '@id': orgId(origin) },
    offers: {
      '@type': 'Offer',
      price: String(config.priceInr),
      priceCurrency: 'INR',
      url: absUrl(origin, '/birthday'),
      availability: 'https://schema.org/InStock',
      description: `One-time payment per birthday surprise. The private link stays open for ${linkLife(config.linkExpiryDays)}. Building and previewing the whole surprise is free.`,
    },
  };
}

export function breadcrumbList(origin, trail) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${absUrl(origin, trail[trail.length - 1].path)}#breadcrumb`,
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absUrl(origin, c.path) })),
  };
}

/** WebPage node tying a URL to the site, its breadcrumb and its main image. */
export function webPage(origin, page, { type = 'WebPage', breadcrumb = true } = {}) {
  const url = absUrl(origin, page.path);
  const node = {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': siteId(origin) },
    inLanguage: SITE_LANG,
  };
  if (breadcrumb && page.path !== '/') node.breadcrumb = { '@id': `${url}#breadcrumb` };
  if (page.image) node.primaryImageOfPage = { '@type': 'ImageObject', url: absUrl(origin, page.image.path) };
  if (page.updated || page.published) node.dateModified = page.updated || page.published;
  return node;
}

export function article(origin, page) {
  const url = absUrl(origin, page.path);
  const author = page.author && page.author.type === 'Person'
    ? { '@type': 'Person', name: page.author.name, ...(page.author.url ? { url: absUrl(origin, page.author.url) } : {}) }
    : { '@id': orgId(origin) };
  return {
    '@type': 'Article',
    '@id': `${url}#article`,
    headline: page.h1,
    description: page.description,
    datePublished: page.published,
    dateModified: page.updated || page.published,
    author,
    publisher: { '@id': orgId(origin) },
    mainEntityOfPage: { '@id': `${url}#webpage` },
    image: absUrl(origin, (page.image || OG_IMAGE).path),
    inLanguage: SITE_LANG,
    ...(page.category ? { articleSection: page.category } : {}),
    ...(Array.isArray(page.tags) && page.tags.length ? { keywords: page.tags.join(', ') } : {}),
  };
}

export const graph = (nodes) => ({ '@context': 'https://schema.org', '@graph': nodes.filter(Boolean) });

/* ------------------------------------------------------------------ shared facts */
/** One description of the business, reused by JSON-LD, llms.txt and the about page. */
export function brandDescription() {
  return `${config.brandName} lets you make a personalised online birthday surprise: their name, a cake they light and cut, balloons carrying reasons they are loved, up to ${config.limits.photos} photos and a letter, played as a short interactive film with music. It is locked with a PIN and shared as a private link. In English and Hindi.`;
}

/** SUPPORT_WHATSAPP as international digits (Indian 10-digit numbers get 91 in front). */
export function whatsappNumber() {
  const d = String(config.supportWhatsApp || '').replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  return d.length >= 11 && d.length <= 15 ? d : '';
}

/* ------------------------------------------------------------------ sitemap */
const SITEMAP_MAX = 45000; // the protocol allows 50,000; stay under it

/**
 * A page that names another URL as its canonical (content first published elsewhere) stays
 * indexable, so the canonical can be followed, but is left out of the sitemap.
 */
export function inSitemap(page) {
  if (!isIndexable(page)) return false;
  const c = validCanonical(page.canonical);
  return !c || Boolean(config.siteUrl && c === `${config.siteUrl}${page.path}`);
}

/** Every URL that belongs in the sitemap: published, indexable pages only. */
export function sitemapEntries(extra = []) {
  const items = [...extra];
  for (const p of allPages()) if (inSitemap(p)) items.push({ path: p.path, lastmod: lastModified(p) });
  const seen = new Set();
  return items
    .filter((i) => (seen.has(i.path) ? false : seen.add(i.path)))
    .sort((a, b) => (a.path === '/' ? -1 : b.path === '/' ? 1 : a.path.localeCompare(b.path)));
}

export function sitemapXml(origin, entries) {
  const urls = entries.map((e) => `  <url>\n    <loc>${escXml(absUrl(origin, e.path))}</loc>${e.lastmod ? `\n    <lastmod>${escXml(e.lastmod)}</lastmod>` : ''}\n  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Splits into a sitemap index once there are too many URLs for one file. */
export function sitemapFiles(origin, entries) {
  if (entries.length <= SITEMAP_MAX) return { index: null, parts: [entries] };
  const parts = [];
  for (let i = 0; i < entries.length; i += SITEMAP_MAX) parts.push(entries.slice(i, i + SITEMAP_MAX));
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${parts.map((part, i) => {
    const last = part.map((e) => e.lastmod || '').sort().pop();
    return `  <sitemap>\n    <loc>${escXml(`${origin}/sitemap-${i + 1}.xml`)}</loc>${last ? `\n    <lastmod>${escXml(last)}</lastmod>` : ''}\n  </sitemap>`;
  }).join('\n')}\n</sitemapindex>\n`;
  return { index, parts };
}

/* ------------------------------------------------------------------ robots.txt */
/** Paths no crawler needs: the API, gift photos, builder uploads and the dev harness. */
const PRIVATE_PATHS = ['/api/', '/m/', '/u/', '/dev/', '/secret', '/secrete'];

/** Search and answer engines that fetch pages to show and cite them. */
export const SEARCH_AGENTS = ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Applebot', 'DuckDuckBot'];
/** Crawlers that collect pages to train AI models. Allowed or blocked by AI_TRAINING_CRAWLERS. */
export const TRAINING_AGENTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot'];

export function robotsTxt(origin) {
  if (!config.indexing) {
    return '# Indexing is turned off on this host (SEO_INDEXING=off).\nUser-agent: *\nDisallow: /\n';
  }
  const rules = PRIVATE_PATHS.map((p) => `Disallow: ${p}`).join('\n');
  const training = (process.env.AI_TRAINING_CRAWLERS || 'allow').toLowerCase() === 'block';
  return [
    `# robots.txt for ${config.brandName}`,
    '# These are crawl rules, not access control. Gift pages are private because their links are',
    '# unguessable and PIN-locked, and they are served with "noindex"; nothing private relies on this file.',
    '',
    'User-agent: *',
    'Allow: /',
    rules,
    '',
    '# Search and answer engines (listed so their access is a deliberate choice; same rules as above).',
    ...SEARCH_AGENTS.map((a) => `User-agent: ${a}`),
    'Allow: /',
    rules,
    '',
    `# AI model-training crawlers: ${training ? 'blocked' : 'allowed on public pages'} (AI_TRAINING_CRAWLERS=${training ? 'block' : 'allow'}).`,
    '# Blocking these does not remove the site from search or AI answer engines listed above.',
    ...TRAINING_AGENTS.map((a) => `User-agent: ${a}`),
    ...(training ? ['Disallow: /'] : ['Allow: /', rules]),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

/* ------------------------------------------------------------------ llms.txt */
/**
 * A plain-language map of the site for AI tools (https://llmstxt.org). Built from live facts.
 * `fill` replaces {{tokens}} ({{brand}}, {{polPrice}} …) in page titles and descriptions; the
 * router passes the layout's filler (seo.js can't import layout.js, which imports this file).
 */
export function llmsTxt(origin, fill = (text) => text) {
  const pages = allPages().filter(isIndexable);
  const line = (p) => `- [${fill(p.h1)}](${absUrl(origin, p.path)}): ${fill(p.description)}`;
  const landing = pages.filter((p) => p.type === 'page' && p.path !== '/' && !['/about', '/contact'].includes(p.path));
  const guides = articles().filter(isIndexable);
  const company = pages.filter((p) => ['/about', '/contact'].includes(p.path) || p.type === 'legal');
  const mrp = config.mrpInr > config.priceInr ? ` (regular price ₹${config.mrpInr})` : '';
  return [
    `# ${config.brandName}`,
    '',
    `> ${brandDescription()}`,
    '',
    ...(config.brandTagline ? [`Tagline: ${config.brandTagline}`, ''] : []),
    `Website: ${origin}/`,
    '',
    'Key facts:',
    `- Price: ₹${config.priceInr}${mrp} per surprise, paid once in Indian rupees through Razorpay (UPI, cards and the other methods Razorpay offers). No subscription.`,
    '- Free to build and preview: the whole film can be watched before choosing a PIN or paying. Payment creates the private link.',
    `- The link stays open for ${linkLife(config.linkExpiryDays)} with unlimited opens; then it closes, and the photos and messages are deleted.`,
    `- Each surprise is locked with a 4- or 6-digit PIN (a wedding invitation is not: it is for every guest); its reasons, photos and letter are sent only after the right PIN. Gift pages are marked noindex${config.ogShowRecipientName ? '' : ', and their link previews carry no names or photos'}.`,
    `- What goes in: recipient name and optional age, one of three cakes, up to ${config.limits.reasons} short reasons they are loved (on balloons), up to ${config.limits.photos} photos with captions, and a letter of up to ${config.limits.letterMax} characters.`,
    '- The recipient opens the link on any phone or computer, types the PIN and plays the film: lighting and cutting the cake, popping balloons, photos on fairy lights, the letter, and a finale. No app or account is needed.',
    '- Languages: English and Hindi. Built for India first; prices are in INR.',
    '- The sender does not need an account. A paid surprise cannot be edited, apart from the photos in a recap or a card, and a wedding invitation; a new one can be made at any time.',
    '',
    '## Product',
    `- [Create a birthday surprise](${absUrl(origin, '/birthday')}): The builder. Five short steps, a free preview, then payment and a private link.`,
    `- [See an example](${absUrl(origin, '/demo')}): A sample surprise to watch without making one.`,
    `- [Home](${absUrl(origin, '/')}): What the product is, how it works, price and questions.`,
    ...landing.map(line),
    '',
    ...(guides.length ? ['## Guides', ...guides.map(line), ''] : []),
    ...(company.length ? ['## Company', ...company.map(line), ''] : []),
    '## Optional',
    `- [Sitemap](${origin}/sitemap.xml): Every public page.`,
    '',
  ].join('\n');
}
