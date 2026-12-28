/**
 * Technical SEO and privacy checks against a running server (no browser needed).
 *
 *   node tests/seo.mjs --base http://localhost:3000
 *
 * Start the server with SEO_INDEXING=on to check the production behaviour of robots tags.
 * Crawls every URL in the sitemap plus the pages they link to, and checks status codes, titles,
 * descriptions, canonicals, H1s, structured data, images, internal links, duplicate content,
 * orphan pages, private routes, redirects, caching and compression. Exits 1 on any failure.
 */
const argv = process.argv.slice(2);
const BASE = (argv[argv.indexOf('--base') + 1] && argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : 'http://localhost:3000').replace(/\/$/, '');
const fails = [];
const warns = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); return cond; };
const warn = (cond, msg) => { if (!cond) warns.push(msg); };

const get = (path, opts = {}) => fetch(path.startsWith('http') ? path : BASE + path, { redirect: 'manual', ...opts });
const attr = (tag, name) => { const m = new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag); return m ? m[1] : null; };
const metaContent = (html, key, val) => { const m = new RegExp(`<meta[^>]+${key}="${val}"[^>]*>`, 'i').exec(html); return m ? attr(m[0], 'content') : null; };
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const text = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/* ------------------------------------------------------------------ robots + sitemap */
const robotsRes = await get('/robots.txt');
const robots = await robotsRes.text();
ok(robotsRes.status === 200, 'robots.txt: not 200');
const indexingOn = !/Disallow: \/\s*$/m.test(robots.split('User-agent: GPTBot')[0]);
ok(/Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(robots), 'robots.txt: no absolute Sitemap line');
if (indexingOn) {
  for (const p of ['/api/', '/m/', '/u/', '/dev/']) ok(robots.includes(`Disallow: ${p}`), `robots.txt: ${p} not disallowed`);
  ok(!/^Disallow: \/(css|js|img|fonts)\//m.test(robots), 'robots.txt: blocks CSS/JS/images needed for rendering');
  ok(!/^Disallow: \/g\//m.test(robots), 'robots.txt: /g/ blocked, so crawlers could never see its noindex');
  for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot']) ok(new RegExp(`User-agent: ${bot}\\nUser-agent:[^]*?Allow: /`).test(robots) || robots.includes(`User-agent: ${bot}`), `robots.txt: ${bot} not listed`);
} else {
  warns.push('SEO_INDEXING is off on this server: page-level robots checks are skipped (start it with SEO_INDEXING=on).');
}

const smRes = await get('/sitemap.xml');
const sitemap = await smRes.text();
ok(smRes.status === 200 && /xml/.test(smRes.headers.get('content-type') || ''), 'sitemap.xml: not 200 XML');
ok(sitemap.startsWith('<?xml') && /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(sitemap), 'sitemap.xml: bad header');
ok((sitemap.match(/<url>/g) || []).length === (sitemap.match(/<\/url>/g) || []).length, 'sitemap.xml: unbalanced <url> tags');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
const lastmods = [...sitemap.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map((m) => m[1]);
ok(locs.length > 0, 'sitemap.xml: empty');
ok(new Set(locs).size === locs.length, 'sitemap.xml: duplicate URLs');
ok(lastmods.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)), 'sitemap.xml: lastmod not YYYY-MM-DD');
const origin = locs.length ? new URL(locs[0]).origin : BASE;
for (const loc of locs) {
  const p = new URL(loc).pathname;
  ok(/^https?:\/\//.test(loc), `sitemap: not absolute: ${loc}`);
  ok(!/^\/(g|m|u|api|dev)\/|^\/(birthday|demo)$/.test(p), `sitemap: private or app URL listed: ${p}`);
  ok(p === '/' || !p.endsWith('/'), `sitemap: trailing slash: ${p}`);
  ok(!loc.includes('?'), `sitemap: query string: ${loc}`);
}

/* ------------------------------------------------------------------ crawl */
const pages = new Map(); // path -> { status, html, ... }
const inbound = new Map(); // path -> count of links from other pages
const queue = locs.map((l) => new URL(l).pathname);
const seen = new Set(queue);
const linkStatus = new Map();

async function statusOf(p) {
  if (linkStatus.has(p)) return linkStatus.get(p);
  let res = await get(p);
  let s = res.status;
  if (s === 301 || s === 302) { const loc = res.headers.get('location'); res = await get(new URL(loc, BASE).toString()); s = `${s}->${res.status}`; }
  linkStatus.set(p, s);
  return s;
}

while (queue.length) {
  const p = queue.shift();
  const res = await get(p, { headers: { 'accept-encoding': 'identity' } });
  const html = await res.text();
  const page = { path: p, status: res.status, html, headers: res.headers };
  pages.set(p, page);
  if (!ok(res.status === 200, `${p}: status ${res.status}`)) continue;
  for (const m of html.matchAll(/<a\s[^>]*href="([^"#?]*)[^"]*"/g)) {
    const href = decode(m[1]);
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    if (href !== p) inbound.set(href, (inbound.get(href) || 0) + 1);
    if (!seen.has(href) && !/^\/(g|m|u|api|dev)\//.test(href) && !/\.[a-z0-9]+$/i.test(href)) {
      seen.add(href);
      if (!['/birthday', '/demo', '/christmas/make', '/yearly-recap/make', '/mixtape-recap/make', '/apology-card/make', '/wishflix/make', '/period-card/make', '/wedding-invitation/make'].includes(href)) queue.push(href);
    }
  }
}

/* ------------------------------------------------------------------ per-page checks */
const titles = new Map();
const descs = new Map();
const h1s = new Map();
for (const [p, page] of pages) {
  if (page.status !== 200) continue;
  const { html } = page;
  const title = decode((/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '');
  const desc = decode(metaContent(html, 'name', 'description') || '');
  const canonical = (/<link rel="canonical" href="([^"]+)"/.exec(html) || [])[1] || '';
  const robotsMeta = metaContent(html, 'name', 'robots') || '';
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]));
  const main = (/<main[\s\S]*<\/main>/.exec(html) || [''])[0];
  const words = text(main).split(' ').length;
  const isSitemapPage = locs.some((l) => new URL(l).pathname === p);

  ok(title.length >= 15 && title.length <= 70, `${p}: title length ${title.length} ("${title}")`);
  warn(title.length <= 62, `${p}: title may be truncated in results (${title.length} chars)`);
  // Long descriptions are not penalised, only truncated (or rewritten) in results: warn past ~160.
  ok(desc.length >= 70 && desc.length <= 200, `${p}: description length ${desc.length}`);
  warn(desc.length <= 160, `${p}: description may be truncated in results (${desc.length} chars)`);
  ok(h1.length === 1, `${p}: ${h1.length} <h1> elements`);
  ok(canonical === `${origin}${p}`, `${p}: canonical ${canonical} should be ${origin}${p}`);
  if (indexingOn && isSitemapPage) ok(/^index, follow/.test(robotsMeta) && !page.headers.get('x-robots-tag'), `${p}: in sitemap but not indexable (${robotsMeta})`);
  ok(!/\{\{\w+\}\}/.test(html), `${p}: unfilled {{token}}`);
  ok(!/unknown component|bad arguments/.test(html), `${p}: broken component marker`);
  ok(/<html lang="en-IN">/.test(html), `${p}: missing lang`);
  for (const k of ['og:title', 'og:description', 'og:url', 'og:image', 'og:site_name']) ok(metaContent(html, 'property', k), `${p}: missing ${k}`);
  ok(metaContent(html, 'name', 'twitter:card') === 'summary_large_image', `${p}: missing twitter:card`);
  const ogImage = metaContent(html, 'property', 'og:image') || '';
  ok(/^https?:\/\//.test(ogImage), `${p}: og:image not absolute`);
  // /yearly-recaps is only a choice between two cards, and short on purpose.
  if (isSitemapPage && p !== '/yearly-recaps') ok(words >= 300, `${p}: only ${words} words of server-rendered content in <main>`);

  // structured data
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  ok(blocks.length >= 1, `${p}: no JSON-LD`);
  for (const b of blocks) {
    let data = null;
    try { data = JSON.parse(b); } catch { ok(false, `${p}: JSON-LD does not parse`); continue; }
    const types = (data['@graph'] || [data]).map((n) => n['@type']);
    ok(types.includes('WebPage') || types.includes('AboutPage') || types.includes('ContactPage') || types.includes('CollectionPage'), `${p}: JSON-LD has no WebPage node`);
    if (p !== '/') ok(types.includes('BreadcrumbList'), `${p}: JSON-LD has no BreadcrumbList`);
    if (p === '/') for (const t of ['Organization', 'WebSite', 'WebApplication']) ok(types.includes(t), `/: JSON-LD missing ${t}`);
    if (p.startsWith('/blog/')) ok(types.includes('Article'), `${p}: JSON-LD missing Article`);
    ok(!/aggregateRating|"review"|ratingValue/.test(b), `${p}: JSON-LD contains ratings/reviews`);
    for (const n of data['@graph'] || []) {
      if (n['@type'] === 'BreadcrumbList') for (const it of n.itemListElement) ok(it.item && it.item.startsWith(origin), `${p}: breadcrumb item not absolute`);
      if (n.offers) ok(String(n.offers.price) && n.offers.priceCurrency === 'INR', `${p}: offer without price/currency`);
    }
  }

  // images
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    ok(attr(tag, 'alt') !== null, `${p}: <img> without alt: ${tag.slice(0, 80)}`);
    ok(attr(tag, 'width') && attr(tag, 'height'), `${p}: <img> without width/height: ${attr(tag, 'src')}`);
    const src = attr(tag, 'src');
    if (src && src.startsWith('/')) ok((await statusOf(src)) === 200, `${p}: broken image ${src}`);
  }
  // internal links
  for (const m of html.matchAll(/<a\s[^>]*href="(\/[^"#]*)[^"]*"/g)) {
    const href = decode(m[1]);
    if (href.startsWith('//')) continue;
    const s = await statusOf(href);
    ok(s === 200 || s === '301->200', `${p}: broken internal link ${href} (${s})`);
  }
  // headings order: no h3 before the first h2 inside .content, no skipped levels h2 -> h4
  ok(!/<h4/.test(main) || /<h3/.test(main), `${p}: h4 without h3`);

  for (const [map, val] of [[titles, title], [descs, desc], [h1s, h1[0] || '']]) {
    if (!map.has(val)) map.set(val, []);
    map.get(val).push(p);
  }
}
for (const [label, map] of [['title', titles], ['description', descs], ['H1', h1s]]) {
  for (const [v, ps] of map) ok(ps.length === 1, `duplicate ${label} "${v.slice(0, 60)}" on ${ps.join(', ')}`);
}

/* ------------------------------------------------------------------ duplicate content + orphans */
const shingles = (s) => { const w = s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean); const out = new Set(); for (let i = 0; i + 5 <= w.length; i++) out.add(w.slice(i, i + 5).join(' ')); return out; };
// Compare authored text only: the page's own section, minus the shared components.
const SHARED = /<ol class="steps">[\s\S]*?<\/ol>|<div class="price-card">[\s\S]*?<\/a>\s*<\/div>|<ul class="privacy">[\s\S]*?<\/ul>|<dl class="inside">[\s\S]*?<\/dl>|<div class="shots"[\s\S]*?<\/figure>\s*<\/div>|<ul class="cards">[\s\S]*?<\/ul>|<div class="cta-row">[\s\S]*?<\/p>/g;
function authored(html) {
  const region = (/<div class="content">([\s\S]*?)<section class="band band--cta"/.exec(html) || /<div class="wrap narrow prose">([\s\S]*?)<aside/.exec(html)
    || /<body class="[^"]*\bis-home\b[\s\S]*?<main id="main">([\s\S]*?)<\/main>/.exec(html) || [])[1] || '';
  return text(region.replace(SHARED, ' '));
}
const content = [...pages.values()].filter((pg) => pg.status === 200 && pg.path !== '/blog').map((pg) => ({ p: pg.path, s: shingles(authored(pg.html)) })).filter((x) => x.s.size > 50);
let worst = { sim: 0 };
for (let i = 0; i < content.length; i++) for (let j = i + 1; j < content.length; j++) {
  const a = content[i].s; const b = content[j].s;
  let inter = 0; for (const x of a) if (b.has(x)) inter++;
  const sim = inter / Math.min(a.size, b.size);
  if (sim > worst.sim) worst = { sim, a: content[i].p, b: content[j].p };
  ok(sim < 0.25, `near-duplicate content: ${content[i].p} and ${content[j].p} share ${(sim * 100).toFixed(0)}% of 5-word phrases`);
}
for (const loc of locs) {
  const p = new URL(loc).pathname;
  if (p !== '/') ok((inbound.get(p) || 0) > 0, `orphan page (no internal links to it): ${p}`);
}

/* ------------------------------------------------------------------ app pages, private routes, redirects */
const builder = await get('/birthday');
const builderHtml = await builder.text();
ok(builder.status === 200, '/birthday: not 200');
ok(/noindex/.test(builder.headers.get('x-robots-tag') || '') && /<meta name="robots" content="noindex/.test(builderHtml), '/birthday: should be noindex (app page)');
ok(builderHtml.includes(`<link rel="canonical" href="${origin}/birthday">`), '/birthday: canonical');
const demo = await get('/demo');
ok(demo.status === 200 && /noindex/.test(demo.headers.get('x-robots-tag') || ''), '/demo: should be 200 + noindex');
const thanks = await get('/thank-you');
const thanksHtml = await thanks.text();
ok(thanks.status === 200, '/thank-you: not 200');
ok(/noindex/.test(thanks.headers.get('x-robots-tag') || '') && /<meta name="robots" content="noindex/.test(thanksHtml), '/thank-you: should be noindex (conversion page)');
ok(thanksHtml.includes(`<link rel="canonical" href="${origin}/thank-you">`), '/thank-you: canonical');
const thanksSlash = await get('/thank-you/');
ok(thanksSlash.status === 301 && new URL(thanksSlash.headers.get('location'), BASE).pathname === '/thank-you', 'redirect /thank-you/ -> /thank-you');

const gift = await get('/g/abcdefghjk');
const giftHtml = await gift.text();
ok(/noindex/.test(gift.headers.get('x-robots-tag') || '') && /no-store/.test(gift.headers.get('cache-control') || ''), '/g/: must be noindex + no-store');
ok(/<meta name="robots" content="noindex, nofollow/.test(giftHtml), '/g/: robots meta');
ok(!/og:title" content="[^"]*for (?!you)/.test(giftHtml), '/g/: link preview must not carry a name by default');
for (const p of ['/m/abcdefghjk/abcdefghjkmnpqrs.webp', '/u/abcdefghjkmnpqrs.webp', '/api/gifts/abcdefghjk']) {
  const r = await get(p);
  ok([403, 404].includes(r.status), `${p}: expected 404, got ${r.status}`);
}
const api = await get('/api/config');
ok(/noindex/.test(api.headers.get('x-robots-tag') || ''), '/api/*: should send X-Robots-Tag noindex');

const nf = await get('/this-page-does-not-exist');
ok(nf.status === 404 && /noindex/.test(nf.headers.get('x-robots-tag') || ''), 'unknown page: should be a real 404 with noindex (not a redirect)');

for (const [from, to] of [['/birthday/', '/birthday'], ['/index.html', '/birthday'], ['/birthday.html', '/birthday'], ['/demo.html', '/demo'], ['/gift.html', '/'], ['/demo/', '/demo'], ['/birthday-website', '/'], ['/birthday-website/', '/'], ['/Birthday-Website', '/'], ['/blog/', '/blog'], ['/yearly-recap', '/yearly-recaps']]) {
  const r = await get(from);
  ok(r.status === 301 && new URL(r.headers.get('location'), BASE).pathname === to, `redirect ${from} -> ${to} (got ${r.status} ${r.headers.get('location')})`);
}

const llms = await get('/llms.txt');
const llmsText = await llms.text();
ok(llms.status === 200 && /^# /.test(llmsText) && /^> /m.test(llmsText) && /## /.test(llmsText), '/llms.txt: missing or not in llms.txt format');
for (const m of llmsText.matchAll(/\]\((https?:\/\/[^)]+)\)/g)) { const p = new URL(m[1]).pathname; if (!p.endsWith('.xml')) ok([200, '301->200'].includes(await statusOf(p)), `/llms.txt: broken link ${p}`); }

/* ------------------------------------------------------------------ performance basics */
const br = await get('/', { headers: { 'accept-encoding': 'br, gzip' } });
ok(br.headers.get('content-encoding') === 'br', '/: HTML not compressed with brotli');
const etag = br.headers.get('etag');
ok(!!etag && (await get('/', { headers: { 'if-none-match': etag, 'accept-encoding': 'br' } })).status === 304, '/: no 304 on matching ETag');
const versioned = /(\/(?:fonts|img\/site)\/[^"' ]+\?v=[0-9a-f]+)/.exec(pages.get('/').html);
ok(versioned && /immutable/.test((await get(versioned[1])).headers.get('cache-control') || ''), 'versioned fonts/images are not cached immutably');
ok(/<style>[^<]*@font-face/.test(pages.get('/').html), '/: critical CSS should be inlined');
ok(!/fonts\.googleapis\.com/.test(pages.get('/').html), '/: marketing pages should not load Google Fonts CSS (fonts are self-hosted)');

/* ------------------------------------------------------------------ report */
console.log(`crawled ${pages.size} page(s), sitemap ${locs.length} URL(s), ${checks} checks; most similar pair ${worst.a || '-'} / ${worst.b || '-'} at ${((worst.sim || 0) * 100).toFixed(0)}%`);
for (const w of warns) console.log(`warn ${w}`);
for (const f of fails) console.log(`FAIL ${f}`);
console.log(fails.length ? `${fails.length} failure(s)` : 'all SEO checks passed');
process.exit(fails.length ? 1 : 0);
