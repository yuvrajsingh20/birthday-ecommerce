# SEO go-live checklist

Work through this before the public launch and after every major deploy. Items marked **(owner)** need decisions or accounts only the owner has.

## Before deploy

- [ ] **(owner)** Final brand name chosen and set in `BRAND_NAME`. Then regenerate the preview image: `npm run images -- --shots <dir> --base <url> --brand "<Name>"`.
- [ ] **(owner)** Production domain chosen. `SITE_URL=https://<domain>` set, with the www/non-www choice made.
- [ ] `NODE_ENV=production`. `SEO_INDEXING` unset or `on` on production, `off` on staging and preview hosts.
- [ ] `TRUST_PROXY` set for your host. Then either turn on the host's force-HTTPS and canonical-host settings, or `CANONICAL_REDIRECT=on` (one of the two, not both).
- [ ] **(owner)** `SUPPORT_EMAIL` and/or `SUPPORT_WHATSAPP` set (contact page and Organization data).
- [ ] Business and policy pages published (about, contact, pricing, terms, privacy, refunds, delivery), with no `[to be added by the business owner]` markers left.
- [ ] `AI_TRAINING_CRAWLERS` decided (default `allow`) ([GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md)).
- [ ] `OG_SHOW_RECIPIENT_NAME` left off. If you turn it on, edit the copy that promises no names in previews.
- [ ] Content reviewed by a person: every landing page and article read once on a phone, and the product facts still true.
- [ ] `npm run test:unit` passes.
- [ ] Locally with `SEO_INDEXING=on`: `node tests/seo.mjs --base http://localhost:3000` passes.
- [ ] `node tests/e2e.mjs --lang en` and `--lang hi --mobile` pass.

## Right after deploy

Run against the live domain:

- [ ] `node tests/seo.mjs --base https://<domain>` passes. This covers status codes, tags, canonicals, links, images, schema, robots, sitemap, redirects and 404s.
- [ ] `https://<domain>/robots.txt` shows the `Sitemap:` line with the right domain, and no `Disallow: /` for `*`.
- [ ] `https://<domain>/sitemap.xml` lists only `https://<domain>/…` URLs, with no `/birthday`, `/demo`, `/g/` or `/api/`.
- [ ] `curl -sI http://<domain>/` and `curl -sI https://<other-www-variant>/` both 301 to `https://<domain>/`.
- [ ] `curl -sI https://<domain>/birthday/` 301s to `/birthday`. An unknown URL returns 404.
- [ ] View source on `/`: canonical equals `https://<domain>/`, robots is `index, follow…`, and the JSON-LD has Organization, WebSite and WebApplication with the correct price.
- [ ] Make a real gift, open its `/g/…` link, and check:
  - `X-Robots-Tag: noindex, nofollow, noarchive` and `Cache-Control: no-store`;
  - the WhatsApp preview shows the generic title and no name;
  - photo URLs carry `X-Robots-Tag: noindex, noimageindex`.
- [ ] Share `/` on WhatsApp, LinkedIn and Facebook (or use their preview debuggers): brand, title, description and image all show.
- [ ] Rich Results Test (https://search.google.com/test/rich-results) on `/` and one article: no errors.
- [ ] Schema Markup Validator (https://validator.schema.org): no errors.
- [ ] PageSpeed Insights on `/`, one landing page and one article. Record the results in [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md).

## Search engines and analytics

- [ ] **(owner)** Search Console property verified, sitemap submitted, key pages requested ([SEARCH_CONSOLE_SETUP.md](SEARCH_CONSOLE_SETUP.md)).
- [ ] **(owner)** Bing Webmaster Tools set up (import from Search Console). `INDEXNOW_KEY` set, then `npm run indexnow` ([BING_WEBMASTER_SETUP.md](BING_WEBMASTER_SETUP.md)).
- [ ] **(owner)** GA4:
  - property created, `GA4_MEASUREMENT_ID` and `GA4_API_SECRET` set;
  - **Enhanced measurement outbound clicks, form interactions, site search and history page views turned off**;
  - custom dimensions registered;
  - Search Console linked;
  - consent decision recorded ([ORGANIC_ANALYTICS_SPEC.md](ORGANIC_ANALYTICS_SPEC.md)).
- [ ] With GA on, use GA4 DebugView while making a demo gift: events arrive, page locations show `/g/[gift]`, and no names appear anywhere.
- [ ] First real payment: one `purchase` with value 199 INR in GA4 (after up to a day). Not sent for demo payments.

## First month

- [ ] Weekly Search Console review: indexing status, queries per page, anything unexpected in "Excluded".
- [ ] `npm run report -- --days 30`: sales by landing page and traffic type.
- [ ] Fix pages with impressions but no clicks (titles and descriptions).
- [ ] Start the legitimate outreach list in [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md).
