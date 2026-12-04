# MyLifafa: owner action required (SEO sprint, 2026-12-04)

Only you can do, decide or provide the items below. Nothing here was done on your behalf: no email was sent, no account was created, nothing was published, committed or deployed.

This list adds to [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md), which still applies (legal entity details, support contacts, GA4, the `.next/` clean-up and the cat-photo licence). The independent check of this sprint's work is in [MYLIFAFA_INDEPENDENT_QA_REPORT.md](MYLIFAFA_INDEPENDENT_QA_REPORT.md).

## P0: production is pointing search engines at the wrong domain

Live checks on 2026-12-04 between 15:27 and 15:34 UTC (evidence: `docs/seo/evidence/live-production-check-2026-12-04.txt` and `live-technical-check-2026-12-04-techseo.txt`) found:

- `https://mylifafa.co/` redirects (308) to `https://www.mylifafa.co/`.
- On www, the canonical tag, `og:url` and every sitemap `<loc>` point to `https://birthday-ecommerce.vercel.app/`.
- `https://birthday-ecommerce.vercel.app/` serves the same site with a 200, so it is a duplicate.
- **Every live legal page and `/pricing` shows raw `{{…}}` tokens** in visible text, the title and JSON-LD. This includes the legal entity name, address and grievance officer. Counts at 15:50 UTC: privacy 40, terms 44, refunds 30, shipping 16, pricing 17. `/llms.txt` also has raw tokens. The fix is in the working tree (`server/routes.js:21`, from another session; its test passes) but not deployed. After deploying, the business-identity values must also be set, or the pages will show placeholders; see "Business identity" in [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md).
- The live brand name is lowercase "mylifafa". This suggests `BRAND_NAME=mylifafa` is set in Vercel, but that is inferred, not seen.

| # | Action |
|---|---|
| 1 | Choose one host. Either (a) make `mylifafa.co` the primary domain in Vercel → Domains, so www redirects to the apex, and set `SITE_URL=https://mylifafa.co`; or (b) keep www as primary and set `SITE_URL=https://www.mylifafa.co`. `SITE_URL` must be the host that answers 200. |
| 2 | Make `birthday-ecommerce.vercel.app` redirect (308) to the chosen host. |
| 3 | In Vercel Production, set `BRAND_NAME=MyLifafa` or delete it so the code default applies. Check your local `.env` too. |
| 4 | Review the working-tree changes, then commit and deploy them yourself. Another Claude session ("birthday-ecommerce-47") was fixing the code side of the domain migration in this same working tree during the sprint. Check that its work is finished, and read its `MYLIFAFA_DOMAIN_MIGRATION_AUDIT.md`, before you commit. |
| 5 | After deploying, re-check with curl: the canonical tag on `/`; the host in sitemap `<loc>`; no `{{` in `/pricing` or `/llms.txt`; and `cache-control: public, max-age=31536000, immutable` on a `?v=` image. |
| 6 | Git index: 29 files are staged (`A`/`M`), including unreviewed drafts and early skeleton versions of docs. No Claude session's log shows a `git add`, so who staged them is unknown (perhaps your editor's source control). The staged set differs from the tested working tree. After both other sessions report done, run `git restore --staged .`, review `git diff`, and stage deliberately. |
| 6b | Your local `.env` was modified at 15:39:41 UTC by another Claude session (`bf1822e2`, "birthday-ecommerce-47"), which changed its `SITE_URL` line. Confirm you want that change. Vercel's variables are separate and unchanged. |
| 6a | Deploy order: the other session's working-tree change (`resolveSiteUrl()` in `server/config.js`) makes production canonical URLs default to `https://mylifafa.co`. While Vercel still redirects the apex to www, those canonicals would point at a redirect. Switch the Vercel primary domain to the apex first, or in the same release. |

## P1: search consoles

| # | Action |
|---|---|
| 7 | Verify a Google Search Console Domain property for `mylifafa.co` (DNS TXT), following [SEARCH_CONSOLE_SETUP.md](SEARCH_CONSOLE_SETUP.md). Submit the sitemap only after P0 is fixed. Use URL Inspection on `/`, `/pricing`, `/birthday-website`, `/digital-birthday-gifts` and `/birthday-surprise-for-girlfriend`, and on each pillar once it is published. |
| 8 | Set up Bing Webmaster Tools by importing from Search Console ([BING_WEBMASTER_SETUP.md](BING_WEBMASTER_SETUP.md)) and set `INDEXNOW_KEY`. |
| 9 | After 2–4 weeks, export GSC Performance (queries, pages, countries) as the first real ranking baseline. Until then rankings, impressions, clicks and indexing are NOT VERIFIED. |

## Content you need to review

| # | Action |
|---|---|
| 10 | Read the 5 pillar drafts in a local render (they show a draft banner and are noindex) and fact-check them. Then change `"status": "draft"` to `"published"`. |
| 11 | Publish linked drafts together, because drafts return 404 in production: `personalised-birthday-website-guide` and `birthday-website-with-photos-and-messages` link to each other, and `digital-birthday-gifts-long-distance` links to `online-birthday-surprise-ideas`. Otherwise remove those links first. |
| 12 | After publishing, add the inbound internal links listed in [MYLIFAFA_30_ARTICLE_CONTENT_LIBRARY.md](MYLIFAFA_30_ARTICLE_CONTENT_LIBRARY.md), then run `npm run test:unit` and `node tests/seo.mjs`. |
| 13 | Apply the keyword split in [KEYWORD_TO_URL_MAPPING.md](KEYWORD_TO_URL_MAPPING.md) to the older [KEYWORD_TO_PAGE_MAPPING.md](KEYWORD_TO_PAGE_MAPPING.md). `/birthday-website` keeps "birthday website" and "birthday website maker", and the how-to and "with photos" phrases move to pillars 01 and 05. |
| 14 | Pillar 03 (girlfriend, digital) and `/birthday-surprise-for-girlfriend` are close in intent. If the article cannot stay clearly digital-only, merge it into the landing page and 301-redirect the slug. |
| 15 | For each family relationship (mom, dad, sister, brother; briefs 07–10), choose one URL: a blog post or a landing page, never both. |
| 16 | Hindi (briefs 20–21): choose the URL pattern, confirm the layout can set `lang="hi"` per page, plan hreflang, and hire a fluent Hindi writer. Do not machine-translate. |
| 17 | Before using them in copy, measure or test these: time a first-time build (the "15 minutes" in brief 14) and the demo film (brief 27); check the WhatsApp preview of a `/g/` link leaks nothing private (brief 29); check how Devanagari counts against the 500-character letter limit (brief 21). |

## Decisions

| # | Decision |
|---|---|
| 18 | AI training crawlers (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot): allow (current default) or block with `AI_TRAINING_CRAWLERS`. Search and answer crawlers stay allowed either way. |
| 19 | A scheduled or midnight unlock. Competitors lead with it. Until it exists, content must not imply scheduling. |
| 20 | International sales. Check Razorpay Dashboard → International payments (cards, PayPal) and test a foreign card in test mode only. Get legal and tax review per market before targeting the US, UK, Canada or Australia. See [MYLIFAFA_INTERNATIONAL_SEO.md](MYLIFAFA_INTERNATIONAL_SEO.md). |
| 21 | Collect real reviews with written permission before any Review or AggregateRating markup. |

## Outreach (nothing has been sent)

| # | Action |
|---|---|
| 22 | Decide how editors get a free test surprise. Nothing like this exists in code; the templates use a `{{test_offer}}` placeholder. |
| 23 | Publish the relevant pillar before pitching, so pitches point to a live page. |
| 24 | Send High-priority pitches yourself, one at a time, from your own address. Find contact routes manually where the prospect list says "find on site". Check directory terms (free or paid, eligibility) and subreddit self-promotion rules before posting, and always say you are the maker. |
| 25 | Keep an outreach log, and check any reported link with curl before recording it. Never buy or swap links. Any paid placement must be `rel="sponsored"`. |

## Data this sprint could not access

| Item | Status |
|---|---|
| Search volume, keyword difficulty, CPC | NOT VERIFIED. Needs Google Keyword Planner. Set the location separately to India, the US, the UK, Canada and Australia: autocomplete from this machine followed its Indian IP whatever the country parameter. |
| Domain authority, backlinks, referring domains, traffic (yours and competitors') | NOT VERIFIED. Needs Ahrefs, Semrush, Moz or Search Console Links. |
| Google India results | NOT VERIFIED. The search tool used was US-based, did not disclose its engine, and ignores `site:`. |
| AI citations (ChatGPT, Google AI Overviews, Copilot) | NOT VERIFIED. Check manually a few weeks after the site is indexed. |
| Brand search | Search "mylifafa" and "my lifafa" once live. "Lifafa" is the Hindi word for envelope, so you may share results with unrelated pages. |

## Local environment

| # | Action |
|---|---|
| 26 | `npm run test:e2e` needs Playwright's Chromium build 1255; only 1248 is installed. Run `npx playwright install chromium`, or export `CHROME_PATH` pointing at the installed binary. The e2e flows passed with that workaround. |
| 27 | `tests/unit/seo-deploy.test.mjs` (from another session) leaves an empty `/tmp/seo-deploy-*` directory on every call; there are 242 so far. Add an `after(() => fs.rmSync(dir, { recursive: true }))` clean-up. |
| 28 | `.gitignore` un-ignores `MYLIFAFA_SEO_AUDIT.md` and `MYLIFAFA_SEO_CHECKLIST.md`, which don't exist, and repeats `.vercel`. Tidy it up when you commit. |
| 29 | The homepage description you specified is 186 characters. Results usually truncate around 160, and `tests/seo.mjs` was relaxed from 170 to 200 by another session to accept it. Shorten it to 160 or fewer, or accept the truncation. |
