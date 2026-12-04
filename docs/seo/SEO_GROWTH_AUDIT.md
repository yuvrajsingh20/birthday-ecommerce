# SEO growth audit

Audit date: 4 December 2026. Baseline: commit `cf73e7f` plus the uncommitted builder styling changes that were in the working tree that morning. "Now" describes the tree after this work.

## 1. Architecture (unchanged)

- **Server:** Node 20.10+ `node:http` server with no framework (`server/index.js`, `server/routes.js`). Its only runtime dependency is `@prisma/client`, which is listed but not used by the request path.
- **Storage:** gifts and orders are JSON files under `DATA_DIR`. Photos live on local disk or in Supabase Storage (a private bucket).
- **Payments:** Razorpay Orders and Checkout, with a demo mode. A parallel workstream has since moved this into `server/orders.js` and related files.
- **Front end:** plain ES modules in `public/` with no build step. The builder is `public/index.html` plus `js/builder/*`. The recipient film is `public/gift.html` plus `js/film/*`.
- **Not in use:** the `.next/` build output and a Turbopack cache (tens of MB) from an abandoned Next.js experiment are committed to git. Next.js is not used. See [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md).

## 2. Page inventory

| Type | Before | Now |
|---|---|---|
| Public marketing | None. `/` was the builder. | `/` (server-rendered home), `/birthday-website`, `/digital-birthday-gifts` |
| SEO landing pages | None | `/birthday-surprise-for-{girlfriend,boyfriend,best-friend,husband,wife}` |
| Blog | None | `/blog` plus articles in `content/blog/` |
| Creator app | `/`, `/birthday`, `/birthday/` and `/index.html`: four URLs, one page | `/birthday` only. The others 301 to it. `noindex, follow`. |
| Example | None | `/demo` (sample film, `noindex`) |
| Private gift | `/g/:id`: PIN-locked, noindex meta and header, OG title showed the recipient's name | Same lock. OG preview is generic by default; noindex, nofollow, noarchive. |
| Private media | `/m/:id/:file` and `/u/:file` had no robots header | `X-Robots-Tag: noindex, noimageindex, nofollow`, disallowed in robots.txt |
| Checkout | A modal inside the builder; there is no checkout URL | Unchanged. Owned by the payments workstream. |
| Support and policy | None | `/about`, `/contact`, `/pricing` and the four policy pages are being added by the payments workstream in the same content system |

## 3. SEO condition before this work

| Area | Finding | Severity |
|---|---|---|
| Rendering | Every page shipped an empty `<div id="app">`. The H1 and all copy were injected by JavaScript, so the homepage had no crawlable text. | Critical |
| Content | One indexable URL, made up of a wizard form. No landing pages, no informational content, no FAQ. | Critical |
| robots.txt | Returned 404 | High |
| sitemap.xml | Returned 404 | High |
| Canonicals | None. The same page answered at `/`, `/birthday`, `/birthday/` and `/index.html`. | High |
| Unknown URLs | 302 redirect to `/`, which search engines treat as soft 404s | Medium |
| Open Graph | `og:image` was relative (`/img/og-gift.jpg`), which most scrapers reject. No `og:url`, no Twitter card. | Medium |
| Structured data | None | Medium |
| Privacy in previews | Gift link previews put the recipient's name in `og:title`, which chat apps and social networks cache | Medium |
| Compression | None. HTML, CSS and JS were sent uncompressed. | Medium |
| Fonts | Six Google Font families in one render-blocking request on every page | Medium (performance) |
| Analytics | None. No way to measure organic acquisition. | High (measurement) |
| Hosts | No canonical host or HTTPS redirect logic. No staging noindex switch. | Medium |
| Repo hygiene | `.gitignore` ignores `*.md`, so Markdown content and docs could never be deployed. | Medium (process) |

## 4. Opportunities found

- **AEO:** the questions buyers ask are easy to answer honestly: is it free, how long does it last, can it open at midnight, is it private, does it need an app. Competitors bury these answers or leave them out.
- **GEO:** the product is easy to describe in one paragraph. One consistent description (`brandDescription()` in `server/site/seo.js`) now feeds JSON-LD, `llms.txt` and the pages.
- **Content gaps** (from [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md)):
  - Hindi
  - honest no-code "how to make a birthday website" content
  - family relationships
  - privacy as a selling point
  - INR one-time vs subscription comparisons
  - midnight and long-distance guides
  - the closest Indian competitor has no blog at all

## 5. Risks

| Risk | Mitigation |
|---|---|
| Doorway pages (relationship and keyword variants) | Only five relationship pages, each with distinct ideas, examples and FAQs. `tests/seo.mjs` fails any pair of pages sharing ≥25% of five-word phrases. Other variants are planned only with distinct content ([KEYWORD_TO_PAGE_MAPPING.md](KEYWORD_TO_PAGE_MAPPING.md)). |
| Staging or temporary hosts indexed | `SEO_INDEXING` defaults to off outside production. `CANONICAL_REDIRECT` sends other hosts to `SITE_URL`. |
| `SITE_URL` missing in production | Canonicals and the sitemap fall back to the request host. The server logs a warning at start-up. |
| Private data in analytics | Parameter allow-list, masked gift URLs, fixed page titles on app pages. Tested end to end with `tests/e2e.mjs --gacheck`. |
| Thin builder page competing with landing pages | `/birthday` is `noindex, follow` and not in the sitemap. |
| Generic brand name ("Birthday Surprise") | It cannot become a recognisable entity in search or AI answers. This is an owner decision; see [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md). |

## 6. Recommended architecture (implemented)

- Server-side rendering of public pages from `content/*.html`: HTML bodies with JSON front matter, rendered by `server/site/`. No framework, no build step, no new dependencies.
- `sitemap.xml`, `robots.txt` and `llms.txt` are generated from the same content registry and config, so they cannot drift apart.
- The app pages (`/birthday`, `/demo`, `/g/:id`) are served as before, with SEO and privacy headers added at serve time. Their HTML files are not edited.

## 7. Priority and effort

| # | Item | Impact | Effort | Status |
|---|---|---|---|---|
| 1 | Server-rendered home and landing pages | Very high | M | Done |
| 2 | robots.txt, sitemap, canonicals, 404s, redirects | High | S | Done |
| 3 | Privacy: OG previews, media headers, analytics rules | High | S | Done |
| 4 | Structured data (Organization, WebSite, WebApplication, Breadcrumb, Article) | Medium | S | Done |
| 5 | Content: 5 relationship pages, 2 guides, 4 articles | High | M | Done (review before launch) |
| 6 | Analytics events and server-side purchase | High | M | Done (needs GA4 property) |
| 7 | Performance: compression, self-hosted fonts, inline CSS, responsive WebP | Medium | S | Done |
| 8 | Search Console, Bing, IndexNow | High | S | Owner (needs domain) |
| 9 | Distinct brand name and real business identity | High | Owner | Owner |
| 10 | Hindi landing pages | Medium–high | M | Planned ([INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md)) |
| 11 | Builder performance (six font families, five CSS files) | Low (noindex page) | S | Recommended ([PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md)) |
