# Technical SEO implementation

The goal was to add a crawlable, server-rendered public site to the existing Node server without changing its architecture. There is no framework, no build step and no new dependency.

## Files

| File | Role |
|---|---|
| `server/site/content.js` | Loads `content/{pages,blog,legal}/*.html` (JSON front matter plus HTML body), validates it, and builds the page registry. Reloads on every request outside production. |
| `server/site/layout.js` | Header, footer, components (`<!--@steps-->`, `<!--@pricing-->`…), `{{tokens}}`, page templates (landing, article, legal, blog index, 404), JSON-LD assembly, inlined CSS, versioned asset URLs, responsive images |
| `server/site/seo.js` | Canonical origin, `<head>` tags, JSON-LD builders, `sitemap.xml`, `robots.txt`, `llms.txt`, the shared brand description |
| `server/site/index.js` | Routes for public pages, `/birthday`, `/demo`, sitemap, robots, llms, IndexNow key, redirects, 404 page, canonical host redirect |
| `server/site/html.js` | Escaping helpers |
| `server/http.js` | Brotli/gzip compression for text, `sendText()` with ETag/304, year-long caching for `?v=` URLs, conditional CSP for GA4, `X-Robots-Tag` on API JSON |
| `server/routes.js` | Wires the above in. Adds private-media headers and generic gift link previews. |
| `server/analytics.js` | Attribution cleaning and the server-side GA4 purchase |
| `public/css/site.css` | Marketing page styles (inlined into each page at serve time). The home page has its own: `server/site/home.js`, `public/css/home.css` |
| `public/js/site.js`, `public/js/core/analytics.js` | Analytics only. The pages work without them. |
| `public/fonts/*.woff2` | Self-hosted Baloo 2 and Nunito, Latin subset, OFL (`public/fonts/LICENSE.txt`) |
| `public/img/site/*` | Product screenshots (WebP, 300/450/600w), OG image, logo, manifest (`scripts/build-site-images.mjs`) |
| `public/demo.html`, `public/js/demo.js` | Example film |
| `tests/seo.mjs`, `tests/unit/*.test.mjs` | Validation ([section 10](#10-testing)) |

## 1. Server-rendered pages

Every public page is complete HTML in the first response, with one `<h1>`, a logical H2/H3 hierarchy, intro text, internal links, images with `alt`, `width` and `height`, a canonical tag, Open Graph and Twitter tags, robots meta and JSON-LD. `tests/seo.mjs` asserts at least 300 words of server-rendered text inside `<main>` for every sitemap page.

The builder, the recipient film and the demo stay client-side apps, unchanged except for:

- tags added at serve time (canonical, robots, absolute `og:image`);
- analytics hooks;
- the "make your own" link now going to `/birthday`.

## 2. URL policy

- Lowercase paths with dashes, no trailing slash except `/`, no file extensions.
- `/birthday/`, `/index.html` and `/birthday/index.html` 301 to `/birthday`. `/demo.html` and `/demo/` 301 to `/demo`. `/gift.html` 301s to `/`.
- `/Some-Page` and `/some-page/` 301 to `/some-page` when that page exists.
- Query strings never change the canonical: every page's canonical is its clean absolute URL, so `?utm_source=…` and `?lang=` variants consolidate.
- Unknown paths return a real **404** HTML page with `noindex` (previously a 302 to `/`, which is a soft 404). Missing assets return a plain-text 404.

## 3. Canonical origin and host redirects

- `SITE_URL` (falling back to `BASE_URL`) is the only source of the canonical origin. Nothing is hard-coded.
- If it is unset, the request's origin is used, which is correct locally. In production the server logs a warning at start-up.
- `CANONICAL_REDIRECT=on` sends GET and HEAD requests for any other host, or for plain `http`, to `SITE_URL` with a 301. It never redirects `/api/*`, so webhooks and health checks are safe.
- It reads `X-Forwarded-Proto` and `X-Forwarded-Host` only when `TRUST_PROXY` is set. Turn it on after confirming your host's proxy sends those headers; otherwise every request would look like `http` and loop.
- Many hosts can also force HTTPS and choose www or non-www in their panel. Use one place, not both.

## 4. Robots and indexing

| Surface | robots meta | `X-Robots-Tag` | Sitemap | Cache-Control |
|---|---|---|---|---|
| Landing pages, articles, `/blog` | `index, follow, max-image-preview:large, max-snippet:-1` | none | yes | `public, max-age=300, stale-while-revalidate=600` |
| Draft content (local only) | `noindex` | `noindex` | no | `no-store` |
| `/birthday`, `/demo` | `noindex, follow` | `noindex` | no | `no-cache` |
| `/g/:id` (gift) | `noindex, nofollow, noarchive` | `noindex, nofollow, noarchive` | no | `no-store` |
| `/m/…`, `/u/…` (photos) | n/a | `noindex, noimageindex, nofollow` | no | `private` |
| `/api/*` | n/a | `noindex` | no | `no-store` |
| 404 page | `noindex, follow` | `noindex` | no | `no-store` |
| `/sitemap.xml`, `/llms.txt` | n/a | `noindex` | n/a | `public, max-age=3600` |

- `SEO_INDEXING=off` (the default outside production) turns every page into `noindex, nofollow` and serves a `Disallow: /` robots.txt. Use it on staging and preview hosts.
- **robots.txt is not access control.** Gift privacy comes from unguessable IDs, the server-side PIN check, rate limits and `noindex`.
  - `/g/` is deliberately *not* disallowed, so crawlers can see its `noindex`. Google cannot see a noindex on a page that robots.txt blocks.
  - `/api/`, `/m/`, `/u/` and `/dev/` are disallowed.
  - CSS, JS, fonts and images are never blocked.

## 5. robots.txt

Generated by `robotsTxt()`:

- **A `*` group** with the private disallows.
- **An explicit group for search and answer crawlers** (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Applebot, DuckDuckBot), with the same rules. A crawler follows only its most specific group, so each group repeats the disallows.
- **An AI-training group** (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot), allowed or blocked with `AI_TRAINING_CRAWLERS=allow|block`. The default is `allow`.
- **The `Sitemap:` line**, using the canonical origin.

The reasons behind the crawler policy are in [GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md).

## 6. Sitemap

- `/sitemap.xml` is built from published, indexable content plus `/blog` (once there are articles).
- It uses absolute canonical URLs and `lastmod` from each page's `updated`, else `published`, else the file's modification date. Keep `updated` honest: Google uses `lastmod` only when it is consistently accurate.
- There is no `priority` or `changefreq`; Google ignores both.
- Past 45,000 URLs it automatically becomes a sitemap index pointing to `/sitemap-1.xml`, `/sitemap-2.xml` and so on.
- Private, app and draft URLs can never appear. `tests/unit` and `tests/seo.mjs` both assert this.

## 7. Metadata system

`headTags()` produces:

- title and description;
- canonical;
- robots;
- `og:site_name`, `og:type`, `og:title`, `og:description`, `og:url`, `og:locale` and `og:image` (absolute, with width, height and alt);
- the Twitter `summary_large_image` card;
- article published and modified times;
- verification tokens (home page only);
- a JSON-LD `@graph`.

Rules for titles and descriptions:

- Titles get " | brand" appended only if the total stays within 65 characters.
- Descriptions are written per page (140–158 characters is the target).
- `tests/seo.mjs` fails on any duplicate title, description or H1, on an unfilled `{{token}}`, or on a missing tag.

**Link previews.** Marketing pages use `/img/site/og-default.jpg` (1200×630, rendered from real product screenshots). Gift links use the existing `og-gift.jpg` with a **generic** title and description. The recipient's name appears only if `OG_SHOW_RECIPIENT_NAME=on`. Photos, letters and the sender's name never appear.

## 8. Structured data

Details and reasoning are in [AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md).

| Node | Where |
|---|---|
| Organization, WebSite, WebApplication with Offer | Home page |
| WebPage (AboutPage / ContactPage / CollectionPage where relevant) | Every page |
| BreadcrumbList | Every page except home |
| Article | Blog posts |

There are no ratings, reviews or invented business details.

## 9. Performance

Measured results are in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md).

- **Compression:** brotli (or gzip) for HTML, CSS, JS, JSON, SVG, XML and text, cached in memory per file version.
- **CSS:** `site.css` is inlined (about 4 KB compressed). There are no render-blocking stylesheets on marketing pages.
- **Fonts:** two self-hosted variable fonts with `font-display: swap`. The heading font is preloaded. No third-party font CSS.
- **Images:** responsive WebP with `srcset` and `sizes`, intrinsic dimensions, `loading="lazy"` below the fold, and `fetchpriority="high"` on the hero.
- **Caching:** content-hashed `?v=` URLs (fonts, images) are served `public, max-age=31536000, immutable`. HTML uses ETags with 304 responses.
- **JavaScript:** one small module script (analytics) on marketing pages.

## 10. Testing

```bash
npm run test:unit                                    # no server needed
SEO_INDEXING=on PORT=3000 npm start &
node tests/seo.mjs --base http://localhost:3000      # crawl + checks; exits 1 on failure
node tests/e2e.mjs --base http://localhost:3000 --lang en   # builder → payment (demo) → recipient
# with GA4_MEASUREMENT_ID=G-TEST12345 on the server:
node tests/e2e.mjs --base http://localhost:3000 --lang en --gacheck   # analytics privacy
```

`tests/seo.mjs` checks:

- Every sitemap URL and every page linked from it: status 200 and server-rendered word count.
- Tags: unique title, description and H1, a self-referencing canonical, robots, OG and Twitter tags, and the `lang` attribute.
- JSON-LD: it parses, has the expected nodes, and contains no ratings or reviews.
- Images: `alt`, `width` and `height`, and that each image loads.
- Links and content: internal links resolve; no near-duplicate pages; no orphan pages.
- Crawl files: robots.txt rules and sitemap format (absolute URLs, no private paths, no duplicates); `llms.txt` format and links.
- Privacy: noindex on app and private routes, and gift previews with no name.
- Routing: redirects, and a real 404.
- Delivery: compression, 304 responses, immutable caching and inlined CSS.

## 11. Adding a page

See [BLOG_PUBLISHING_GUIDELINES.md](BLOG_PUBLISHING_GUIDELINES.md). In short:

1. Add `content/pages/<name>.html` or `content/blog/<slug>.html` with front matter.
2. Run the server and `tests/seo.mjs`.
3. Deploy. The sitemap, footer and `llms.txt` update automatically.
4. Run `npm run indexnow` and, for important pages, request indexing in Search Console.

## 2026-12-04 — 40-minute run

Audit: [MYLIFAFA_40MIN_AUDIT.md](MYLIFAFA_40MIN_AUDIT.md). Live evidence: [evidence/live-technical-check-2026-12-04-techseo.txt](evidence/live-technical-check-2026-12-04-techseo.txt). AEO/GEO: [MYLIFAFA_AEO_GEO_IMPLEMENTATION.md](MYLIFAFA_AEO_GEO_IMPLEMENTATION.md).
Everything below was checked against a hermetic production-mode server (`NODE_ENV=production SEO_INDEXING=on
SITE_URL=https://mylifafa.co`, all `.env` / `.env.example` names blanked, scratch `DATA_DIR`, non-localhost fetch blocked).

### What changed

| Change | Where | Why |
|---|---|---|
| Homepage FAQ rewritten to answer the target questions directly (9 questions; old "How does it work", "Is it free?", "app or account", "How long does the link last?", "midnight" merged in, nothing duplicated) | `content/pages/home.html:14-24` | AEO: direct answers to "What is MyLifafa?", "How do I create a birthday website?", "How can I surprise someone online?", features, cost, preview, sharing link |
| Hero intro names the brand in the first screen: "MyLifafa makes personalised online birthday surprises: …" | `content/pages/home.html:9` | Entity clarity for search and answer engines |
| `llmsTxt(origin, fill)` fills `{{tokens}}` in page titles/descriptions; router passes the layout filler | `server/site/seo.js:293-301`, `server/site/index.js:19,152` | llms.txt printed `{{polPrice}}` and `{{brand}}` raw (bug) |
| Versioned public assets (`/img`, `/fonts`, `/css`, `/js`, `/audio`, `/video` with `?v=`) get `Cache-Control: public, max-age=31536000, immutable` on Vercel too; mirrors the Node router rule (`server/routes.js:567-568`). Matching uses `has: [{ type: 'query', key: 'v' }]` (Next 16 docs, `next-config-js/headers.md` line 185: no value = any value). Unversioned files are unchanged | `next.config.mjs` `headers()` | Live (15:33 UTC) versioned image and font URLs returned `public, max-age=0, must-revalidate`, so every repeat visit revalidated every asset |
| New unit test: drafts never in `sitemapEntries()`, `articles()` or llms.txt; `getPage()` is null in production; outside production a draft is served only as noindex; served llms.txt has no raw tokens | `tests/unit/seo-drafts.test.mjs` | Five pillar drafts are being added now; guards the publish workflow |

The test copies `content/{pages,blog,legal}` into a temporary root (plus a draft fixture) and points the server modules at it
through `AWS_LAMBDA_FUNCTION_NAME` + `cwd` (config.js uses `process.cwd()` as ROOT on serverless hosts), so it never writes to
`content/` and never reads `.env`. It also checks every real draft it finds (today: `personalised-birthday-website-guide`).

### Verified unchanged (no edit needed)

- `SITE_URL` drives canonical, `og:url`, `og:image`, `twitter:image`, sitemap `<loc>`, robots `Sitemap:` and JSON-LD URLs (all
  `https://mylifafa.co/…` in the rendered output).
- Homepage `<title>` = `MyLifafa – Create Personalised Online Birthday Surprises` and the owner's description render exactly; no
  other sitemap URL shares the title or description (20 URLs fetched and compared).
- robots.txt: search bots and `*` allowed except `/api/ /m/ /u/ /dev/`; training bots (GPTBot, ClaudeBot, Google-Extended,
  Applebot-Extended, CCBot) follow `AI_TRAINING_CRAWLERS`, default **allow** (owner's decision). `/g/` is intentionally crawlable so
  its `noindex` header is seen; gift content needs the PIN.
- Private routes: `/g/<id>` → `X-Robots-Tag: noindex, nofollow, noarchive` + robots meta; `/m/`, `/u/`, `/api/` → `noindex`.
- JSON-LD parses on home and an article; WebApplication offer is the real price (199 INR), no rating or review.
- Hero image eager + `fetchpriority="high"` with width/height; other images lazy; no third-party script by default.

### Tests run

- `node --test tests/unit/seo-drafts.test.mjs` — 3/3 pass (re-run 15:34 UTC with all five pillar drafts present in
  `content/blog/`, each `"status": "draft"`, plus the fixture: none in sitemap, blog index or llms.txt; all 404 in production).
- `npm run test:unit` (after all changes, 15:31 UTC) — 20/20 pass.
- `npm run test:compliance` (hermetic harness, after all changes) — 104/104 pass.
- Manual: hermetic production-mode server on 127.0.0.1:3901 — `/`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/g/<id>`, `/m/`, `/u/`, `/api/health`, draft URL (404) checked with curl; server stopped afterwards.

### Left to do

- OWNER ACTION REQUIRED: the canonical host is `https://www.wishora.store`. Live today: `mylifafa.co` 308 → `www.mylifafa.co`, and the live canonical,
  `og:url` and sitemap say `https://birthday-ecommerce.vercel.app/`. Set
  `SITE_URL=https://www.wishora.store`. Then redeploy.
- OWNER ACTION REQUIRED: check `BRAND_NAME` on Vercel; use `Wishora` or leave it unset so the code default applies.
- NOT VERIFIED ON VERCEL: the new `next.config.mjs` cache rule (below) only takes effect after a deploy; check with
  `curl -sI 'https://<host>/img/site/scene-cake-600.webp?v=<hash>'` that `cache-control` is `public, max-age=31536000, immutable`.
