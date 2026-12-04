# MyLifafa — 40-minute technical SEO audit (2026-12-04)

Run: 15:26–15:44 UTC, 2026-12-04. Builds on [TECHNICAL_SEO_IMPLEMENTATION.md](TECHNICAL_SEO_IMPLEMENTATION.md),
[AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md) and [GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md) (earlier session today); not repeated here.

Labels: VERIFIED (observed directly, method given) / NOT VERIFIED / OWNER ACTION REQUIRED.

Local checks used a hermetic production-mode server: `NODE_ENV=production SEO_INDEXING=on SITE_URL=https://mylifafa.co`,
every variable named in `.env` / `.env.example` set to `''`, a fresh scratch `DATA_DIR`, and a fetch guard that blocks every
non-localhost host (pattern of `tests/compliance/helpers/app.mjs`). No payment provider was configured, so no Razorpay or
Supabase call was possible. Live checks: `curl -A "Mozilla/5.0 (compatible; MyLifafaResearch/1.0)"` at about 15:27 UTC.

## 1. Architecture (VERIFIED: package.json, server/, app/)

- Next.js `^16.5.0` with catch-all route handlers (`app/[[...rest]]/route.js`, `app/api`, `app/g`, `app/m`, `app/u`) around a
  plain Node HTTP router (`server/routes.js`). Public site: `server/site/index.js` (router), `layout.js` (HTML), `seo.js`
  (canonical, JSON-LD, sitemap, robots, llms.txt), `content.js` (file content registry with `published` / `draft`).
- No client-side rendering for marketing pages: the HTML is built on the server from `content/**/*.html`.
- Deploy: Vercel (`vercel.json` has only a 6-hourly cleanup cron); `next.config.mjs` adds noindex headers for `/dev/*` and
  `/invoice.html` (uncommitted change from the earlier session, left as is).

## 2. Public routes and initial HTML (VERIFIED: local production-mode server)

- `GET /` returns 200 with the full page in the first response: `<title>MyLifafa – Create Personalised Online Birthday Surprises</title>`,
  the owner's meta description, `<h1>An online birthday surprise they open like a little film</h1>`, the hero intro and all FAQ
  questions and answers as `<details><summary><h3>…</h3></summary>…</details>`. No JavaScript is needed to read any of it.
- 0 unfilled `{{tokens}}` in the homepage HTML.
- Hero image: `loading="eager" fetchpriority="high" decoding="sync"` with `width`/`height`; every other image `loading="lazy"`.
  One module script (`/js/site.js`, type=module, so deferred); fonts preloaded; no third-party script in the HTML (GA4 is off
  when `GA4_MEASUREMENT_ID` is empty).
- Title / description uniqueness: fetched every URL in the local sitemap (20 URLs); no two share a `<title>` or a meta description.
- Draft article `/blog/personalised-birthday-website-guide` (`"status": "draft"`, written by another agent today) returns **404**
  in production mode and is absent from the sitemap, blog index and llms.txt.

## 3. robots.txt, sitemap.xml, llms.txt, metadata, JSON-LD (VERIFIED: local)

- Canonical, `og:url`, `og:image`, `twitter:image`, sitemap `<loc>`, robots `Sitemap:` line and JSON-LD URLs all use
  `https://mylifafa.co` when `SITE_URL=https://mylifafa.co` (all built from `config.siteUrl`).
- robots.txt: `User-agent: *` allows `/` and disallows `/api/`, `/m/`, `/u/`, `/dev/`; search/answer bots (Googlebot, Bingbot,
  OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, …) get the same rules; training bots (GPTBot,
  ClaudeBot, Google-Extended, Applebot-Extended, CCBot) are **allowed by default** and controlled by `AI_TRAINING_CRAWLERS`.
  `/g/` is deliberately not disallowed, so crawlers can see its `noindex` (a URL blocked in robots.txt can't show its noindex).
- sitemap.xml: 20 URLs, only published indexable pages; no `/birthday`, `/demo`, `/g/`, `/api/`, `/m/`, `/u/`, drafts.
- JSON-LD (all blocks parse): home = Organization (with `slogan` "Digital Surprises, Wrapped With Love."), WebSite,
  WebApplication (Offer 199 INR, no rating/review), WebPage; article = Organization, WebPage, BreadcrumbList, Article.
  No FAQPage: a deliberate earlier decision (see [AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md) line 49); FAQs are visible HTML.
- **Bug found and fixed:** llms.txt printed raw tokens in link titles: `One price: {{polPrice}} per birthday surprise`,
  `About {{brand}}`, `… for {{brand}}`. Fixed in this run (see TECHNICAL_SEO_IMPLEMENTATION.md, 40-minute run section).

## 4. Private routes (VERIFIED: local)

| Path | Status | X-Robots-Tag |
|---|---|---|
| `/g/AbCdEfGhJk` (gift shell) | 200 | `noindex, nofollow, noarchive` (+ same robots meta) |
| `/m/test` | 404 | `noindex` |
| `/u/test` | 404 | `noindex` |
| `/api/health` | 200 | `noindex` |

PIN logic was not touched in this run. Gift content is sent only after the right PIN (per `server/` code and llms.txt facts
generated from it); not re-tested here beyond the compliance suite (104/104 pass, includes access tests).

## 5. Payment flow (VERIFIED by reading config + compliance suite; no live call)

Razorpay only (`server/payments.js`, `config.paymentProvider`); price `PRICE_INR` default 199 (`server/config.js:76`); orders are
always 19900 paise in tests. Demo payments are refused in production unless explicitly enabled. Nothing SEO-relevant to change.

## 6. Live production site (VERIFIED: curl, 2026-12-04 ~15:27 UTC; re-checked 15:34 UTC, raw output in [evidence/live-technical-check-2026-12-04-techseo.txt](evidence/live-technical-check-2026-12-04-techseo.txt))

| URL | Observed |
|---|---|
| `https://mylifafa.co/` | **308 → `https://www.mylifafa.co/`** (Vercel) |
| `http://mylifafa.co/` | 308 → `https://mylifafa.co/` |
| `https://mylifafa.co/robots.txt`, `/sitemap.xml`, `/llms.txt` | 308 → the `www` host |
| `https://www.mylifafa.co/` | 200, `cache-control: public, max-age=300` |
| canonical on `https://www.mylifafa.co/` | **`https://birthday-ecommerce.vercel.app/`** |
| `og:url` | **`https://birthday-ecommerce.vercel.app/`** |
| sitemap `<loc>` (20 URLs) | all **`https://birthday-ecommerce.vercel.app/…`** |
| robots meta | `index, follow, max-image-preview:large, max-snippet:-1` |
| live `<title>` | `Online Birthday Surprise Link: Cake, Photos and a Letter` (the new title is an uncommitted local change, not deployed) |
| live llms.txt heading | `# mylifafa` (lower case, so `BRAND_NAME` in Vercel is probably set to `mylifafa`; code default is `MyLifafa`) |
| `/css/site.css?v=…` on www | `cache-control: public, max-age=300` |
| `/img/site/scene-cake-600.webp?v=…`, `/fonts/nunito-latin.woff2?v=…` on www | `cache-control: public, max-age=0, must-revalidate` (content-hashed URLs that could be cached for a year) |

## 7. Gaps by priority

| # | Gap | Priority | Status |
|---|---|---|---|
| 1 | Live canonical, og:url and sitemap point to `birthday-ecommerce.vercel.app`; apex redirects to `www`. Pick ONE host: either make `mylifafa.co` primary in Vercel Domains (redirect `www` → apex) and set `SITE_URL=https://mylifafa.co`, or keep `www` primary and set `SITE_URL=https://www.mylifafa.co`. A canonical that redirects is a conflicting signal. | P0 | OWNER ACTION REQUIRED |
| 2 | `BRAND_NAME` on Vercel appears to be `mylifafa`; set `MyLifafa` (or delete it to use the default) so the entity name is identical everywhere. | P1 | OWNER ACTION REQUIRED (NOT VERIFIED which env var is set; inferred from live llms.txt) |
| 3 | llms.txt showed raw `{{polPrice}}` / `{{brand}}` tokens | P1 | FIXED + unit test |
| 4 | Homepage FAQ did not answer "What is MyLifafa?", features, preview, sharing-link questions directly | P1 | FIXED (content/pages/home.html) |
| 5 | Homepage first-screen text did not name the brand | P2 | FIXED (intro now starts "MyLifafa makes personalised online birthday surprises…") |
| 6 | No test that drafts stay out of sitemap/blog index/llms.txt and 404 in production | P1 | FIXED: `tests/unit/seo-drafts.test.mjs` |
| 7 | Content-hashed static assets (`?v=…`) served on Vercel with `public, max-age=0, must-revalidate` (images, fonts) / `max-age=300` (css) | P3 | FIXED in `next.config.mjs` (immutable for `?v=` URLs only); NOT VERIFIED on Vercel until redeploy |
| 8 | Redeploy so the new title/description/FAQ reach production | P0 | OWNER ACTION REQUIRED |

## 8. Not done in this run

- No unit test for the new `next.config.mjs` cache rule (the existing `tests/unit/seo-deploy.test.mjs` imports the config and still passes; it was not extended because it belongs to the earlier session).
- No FAQPage JSON-LD (kept the earlier, documented decision).
- Vercel-side effects (canonical host, BRAND_NAME, cache headers) can only be confirmed after the owner sets the variables and redeploys.
