# MyLifafa: next steps for the owner

**Current domain (2026-12-04): `https://www.wishora.store`.** References to `mylifafa.co` below that describe the live site before the switch record the previous domain.

Everything here needs you: a dashboard, an account, or a decision. Steps are in priority order. Detailed guides already in the repo are linked rather than repeated.

Labels: **OWNER INPUT REQUIRED** (only you have the value), **NOT VERIFIED** (could not be checked from the repository or the public site).

---

## 1. Fix the production canonical domain (do this first)

**Why it matters.** On 2026-12-04, `https://www.mylifafa.co/` returned these tags, which tell Google that every page's main copy lives on the Vercel test host, not on your domain:

```
<link rel="canonical" href="https://birthday-ecommerce.vercel.app/">
robots.txt:  Sitemap: https://birthday-ecommerce.vercel.app/sitemap.xml
sitemap.xml: all 20 <loc> URLs on https://birthday-ecommerce.vercel.app/
```

The code builds all of these from the `SITE_URL` environment variable. The domain changed again on 2026-12-04: the site now lives at `https://www.wishora.store`, and `wishora.store` redirects to www on Vercel. On the Vercel production deployment the code ignores a `SITE_URL` that is empty, not https, a `*.vercel.app` host or a former host (`mylifafa.co`, `www.mylifafa.co`, `birthday-ecommerce.vercel.app`), and uses `https://www.wishora.store` instead. A real https domain in `SITE_URL` still wins. The function logs warn when this override applies. Set `SITE_URL` in Vercel anyway, so the setting and the code agree.

**Step 1: choose one host.** `https://wishora.store/` answers `308 -> https://www.wishora.store/`, so Vercel treats **www** as primary. `SITE_URL` must be the host that answers **200**, never one that redirects. The code uses `https://www.wishora.store`, which matches that. To make the bare domain primary instead, make `wishora.store` serve the project with no redirect and set `www.wishora.store` to redirect (308) to it in Vercel -> Project -> Settings -> Domains. Then change `PRODUCTION_SITE_URL` in `server/config.js` and `SITE_URL` to `https://wishora.store`. The domain settings and `SITE_URL` must always agree: a canonical that redirects is a broken signal.

**Step 2: set the variables.** Vercel -> Project -> Settings -> Environment Variables -> **Production**:

| Variable | Value |
|---|---|
| `SITE_URL` | `https://www.wishora.store` |
| `BASE_URL` | Same value as `SITE_URL`. Share links for new gifts are built from it. Links already sent on the vercel.app host keep working while that host stays attached to the project, which Vercel does by default. |
| `BRAND_NAME` | `MyLifafa`, or delete the variable (the code default is now `MyLifafa`). Production currently shows lowercase `mylifafa`. |
| `BRAND_TAGLINE` | Optional. Defaults to `Digital Surprises, Wrapped With Love.` |
| `SEO_INDEXING` | Leave empty. Production indexes by default, and preview deployments now default to noindex. |
| `CANONICAL_REDIRECT` | Leave **off**. Let Vercel's Domains settings handle www/apex. Turning it on while Vercel redirects the other way would loop. |

Your local `.env` now has `SITE_URL` and `BASE_URL` set to `https://www.wishora.store`. No other line was changed, so your keys are untouched.

**Step 3: redeploy.** Variable changes only apply to new deployments.

**Step 4: verify (expected output in comments):**

```bash
curl -sI https://wishora.store/ | head -1                                  # 308 -> https://www.wishora.store/ (www is primary)
curl -sI https://www.wishora.store/ | head -1                              # 200
curl -s https://www.wishora.store/ | grep -o '<link rel="canonical"[^>]*>' # <link rel="canonical" href="https://www.wishora.store/">
curl -s https://www.wishora.store/robots.txt | grep Sitemap                # Sitemap: https://www.wishora.store/sitemap.xml
curl -s https://www.wishora.store/sitemap.xml | grep -c "<loc>https://www.wishora.store/"   # every URL (20 today)
curl -sI https://birthday-ecommerce.vercel.app/about | grep -i '^location' # https://www.wishora.store/about (former host, 301)
```

If `SITE_URL` still points at `*.vercel.app` after a deploy, the server now writes this warning to the Vercel function logs: `[site] SITE_URL "…" is a *.vercel.app host…`.

## 2. Google Search Console

Full guide: [docs/seo/SEARCH_CONSOLE_SETUP.md](docs/seo/SEARCH_CONSOLE_SETUP.md).

1. Add a **Domain property** for `wishora.store` (verified with a DNS TXT record at your DNS provider). It covers both apex and www. Which DNS provider you use is **NOT VERIFIED**. Keep the old `mylifafa.co` property as well while its redirects are watched.
   - Alternative: a URL-prefix property for your `SITE_URL`, verified with the HTML tag. Put only the token in `GOOGLE_SITE_VERIFICATION` and redeploy. The tag is emitted on the home page only.
2. Submit `<SITE_URL>/sitemap.xml` under Sitemaps.
3. URL Inspection -> the home page -> Test live URL. Confirm "User-declared canonical" is your domain, then Request indexing.
4. Over the next weeks, watch Pages -> "Alternate page with proper canonical tag" and "Page with redirect". Some vercel.app URLs may show there while Google re-crawls. That is expected. Index status is **NOT VERIFIED** today: nothing in this sprint had Search Console access.

## 3. Bing Webmaster Tools and IndexNow

Full guide: [docs/seo/BING_WEBMASTER_SETUP.md](docs/seo/BING_WEBMASTER_SETUP.md).

1. Sign in and use **Import from Google Search Console** (fastest), or verify with `BING_SITE_VERIFICATION`.
2. Submit the sitemap.
3. Optional: set `INDEXNOW_KEY` (8 to 128 letters, digits or dashes), redeploy, then run `npm run indexnow` after publishing pages. The key file is served at `/<key>.txt`.

## 4. Google Analytics 4

Spec: [docs/seo/ORGANIC_ANALYTICS_SPEC.md](docs/seo/ORGANIC_ANALYTICS_SPEC.md). Nothing loads until you set the ID.

1. Create a GA4 property and a web data stream for your `SITE_URL`.
2. Set `GA4_MEASUREMENT_ID` (format `G-XXXXXXX`) and, for the server-side purchase event, `GA4_API_SECRET`. Redeploy.
3. In the stream's Enhanced measurement, turn off outbound clicks, form interactions, site search and history page views. The spec explains why: gift URLs must never reach analytics.
4. **OWNER INPUT REQUIRED:** your consent approach under India's DPDP Act. No consent banner is implemented.
5. To see AI-assistant referrals, add an exploration filtered on session source containing `chatgpt.com`, `perplexity.ai`, `copilot.microsoft.com` or `gemini.google.com`. That shows clicks, not citations.

## 5. Instagram (and other profiles)

1. Create the profile. Handle availability is **NOT VERIFIED**. Use the display name **MyLifafa**, the tagline "Digital Surprises, Wrapped With Love.", the same logo as `public/img/site/logo-512.png`, and the link `<SITE_URL>`.
2. Only after it exists, set `SOCIAL_PROFILES=https://www.instagram.com/<handle>` (comma-separate any others) and redeploy. It becomes `sameAs` in the Organization structured data. Never list a profile that does not exist yet.
3. **OWNER INPUT REQUIRED:** `SUPPORT_EMAIL` and/or `SUPPORT_WHATSAPP`. Without them, the Organization data carries no contact point.

## 6. Remaining landing pages (only with distinct content)

Already live: home, `/birthday-website`, `/digital-birthday-gifts`, five relationship pages, four guides, `/pricing`, `/about`, `/contact` and the policies. Candidates, with their conditions, are listed in [docs/seo/KEYWORD_TO_PAGE_MAPPING.md](docs/seo/KEYWORD_TO_PAGE_MAPPING.md) ("Planned pages"):

1. `/blog/how-to-surprise-someone-on-their-birthday-online`. The home page now answers this briefly; a full guide can own the query.
2. Family pages (`/birthday-surprise-for-sister`, `-brother`, `-mom`, `-dad`), each only with its own ideas, examples and FAQs.
3. `/blog/last-minute-birthday-ideas` and `/blog/unique-ways-to-wish-happy-birthday`.
4. Hindi pages under `/hi/`, written by a fluent writer, with hreflang ([docs/seo/INTERNATIONAL_SEO_PLAN.md](docs/seo/INTERNATIONAL_SEO_PLAN.md)).

Search volumes for these are **NOT VERIFIED**. [docs/seo/KEYWORD_RESEARCH.md](docs/seo/KEYWORD_RESEARCH.md) records autocomplete evidence only.

## 7. Content strategy (short version)

See [docs/seo/CONTENT_STRATEGY.md](docs/seo/CONTENT_STRATEGY.md) and [docs/seo/BLOG_PUBLISHING_GUIDELINES.md](docs/seo/BLOG_PUBLISHING_GUIDELINES.md).

- One new guide every two weeks is sustainable. Each should answer one question better than the current top results, and link to the builder and two related pages.
- Use your own screenshots and real examples (with written permission). No stock "testimonials", ratings or invented numbers.
- Review every page on a phone before publishing. `tests/seo.mjs` fails on thin, duplicate or orphan pages.

## 8. Future AEO / GEO work

- **Genuine reviews first.** Collect real customer feedback with permission and show it on the site. Add structured data for it only once it is on the page. Never add `aggregateRating` without real ratings. Google's Software App rich result requires ratings, so expect Search Console to call the `WebApplication` item ineligible until then. That is not an error to "fix" with made-up numbers.
- **Consistent entity facts.** Use the same name, tagline, one-line description, price and URL on Instagram, any directory listings and press mentions.
- **Crawler policy decision (OWNER INPUT REQUIRED).** `OAI-SearchBot` is OpenAI's search crawler and is allowed. `GPTBot` is OpenAI's training crawler and is also allowed today (`AI_TRAINING_CRAWLERS=allow`). Blocking GPTBot does not remove the site from ChatGPT search. See [docs/seo/GEO_IMPLEMENTATION.md](docs/seo/GEO_IMPLEMENTATION.md).
- **Monthly check.** Ask ChatGPT search, Perplexity, Copilot and Google the six home-page questions (for example "how much does MyLifafa cost?"). Record whether MyLifafa is mentioned and what it says. Today this is **NOT VERIFIED**: no AI engine was tested in this sprint.
- **Keep `/llms.txt` true.** It is generated from config and the content files. If the product changes (new cakes, longer letters, more photos), update `server/config.js` limits and the content, and `/llms.txt` follows.
- **International (US, UK, Canada, Australia).** Don't add hreflang or regional pages until there are real localised prices and copy. Plan: [docs/seo/INTERNATIONAL_SEO_PLAN.md](docs/seo/INTERNATIONAL_SEO_PLAN.md).
