# MyLifafa — AEO / GEO implementation (2026-12-04, 40-minute run)

Extends [AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md) and [GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md) (earlier session today).
All observations come from a hermetic production-mode local server (`SITE_URL=https://mylifafa.co`) unless marked "live".
**No AI citation, answer-engine inclusion, ranking or indexing is claimed anywhere in this file: NOT VERIFIED.**

## AEO question coverage

Homepage FAQ (`content/pages/home.html:14-24`, rendered as visible `<details><summary><h3>` items; facts checked against
`server/config.js` limits and price, and the existing FAQ/legal copy):

| Question | Where answered | Facts used (source) |
|---|---|---|
| What is MyLifafa? | Home FAQ #1 (new); also hero intro (`home.html:9`) and llms.txt summary | name, 5 reasons, 5 photos, letter, music, PIN, private link (`config.limits`, existing FAQ) |
| How do I create a birthday website (with MyLifafa)? | Home FAQ #2 (new, merges the "how it works" build steps); deeper: `/birthday-website`, draft pillar `/blog/personalised-birthday-website-guide` (not published) | five steps, PIN, free preview, pay once |
| How can I surprise someone online? | Home FAQ #3 (new, merges the recipient half of "How does an online birthday surprise work?") | share on WhatsApp or anywhere, PIN told by sender (`layout.js` steps copy) |
| What features are included? | Home FAQ #4 (new; absorbs "Can I use my own song or video?") | cake + name, up to 5 reasons on balloons, up to 5 photos with captions, letter up to 500 characters, music, finale, PIN, private link, English/Hindi; no own song/video upload |
| How much does MyLifafa cost? | Home FAQ #5 (renamed from "Is it free?"); `/pricing` | ₹199 once (`PRICE_INR` default 199), no subscription, no free link |
| Can I preview my birthday surprise? | Home FAQ #6 (new) | whole film free before paying (existing FAQ + pricing copy) |
| How does the birthday sharing link work? | Home FAQ #7 (merges "app or account", "How long does the link last?", "midnight") | works immediately, any browser, no app/account, 90 days from payment (`LINK_EXPIRY_DAYS` default 90), unlimited opens, then deleted |
| Can I change it after paying? | Home FAQ #8 (kept) | sealed after payment |
| Can I make it in Hindi? | Home FAQ #9 (kept) | English and Hindi |

All numbers are `{{tokens}}` (`{{price}}`, `{{days}}`, `{{reasons}}`, `{{photos}}`, `{{letterMax}}`), so the answers follow config;
rendered HTML had 0 unfilled tokens. FAQPage JSON-LD is intentionally **not** emitted (earlier decision,
[AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md) line 49 and `server/site/layout.js:326`); the answers are plain HTML that any crawler reads.
If the owner wants FAQPage markup for non-Google engines, it is a small change in `layout.js`/`seo.js` (not done here).

## GEO: semantic HTML (VERIFIED: local)

| Page | `lang` | `<h1>` | `<main>` | `<header>`/`<nav>`/`<footer>` | `<article>` / `<time>` |
|---|---|---|---|---|---|
| `/` | `en-IN` | 1 | 1 | yes | n/a |
| `/blog/midnight-birthday-surprise-ideas` | `en-IN` | 1 | 1 | yes | 1 / 1 |

Everything is server-rendered in the first response (no client rendering of copy).

## GEO: entity consistency (VERIFIED: local; live differs, see below)

| Signal | Value rendered |
|---|---|
| Organization `name` / WebSite `name` / `og:site_name` / llms.txt heading | `MyLifafa` |
| Tagline: Organization `slogan`, footer, llms.txt `Tagline:` | `Digital Surprises, Wrapped With Love.` |
| URL: Organization/WebSite `url`, canonical, llms.txt `Website:` | `https://mylifafa.co/` |
| WebApplication | `MyLifafa maker`, `https://mylifafa.co/birthday`, `LifestyleApplication`, `inLanguage: ["en","hi"]` |

Live (www.mylifafa.co, ~15:27 UTC): canonical and sitemap say `https://birthday-ecommerce.vercel.app/` and llms.txt heading is
`# mylifafa` (lower case). Both come from Vercel environment variables: OWNER ACTION REQUIRED (`SITE_URL`, `BRAND_NAME`), see
[MYLIFAFA_40MIN_AUDIT.md](MYLIFAFA_40MIN_AUDIT.md) §6–7.

## Structured data (VERIFIED: every block parsed with JSON.parse)

| Page | Types | Notes |
|---|---|---|
| `/` | Organization (slogan), WebSite, WebApplication, WebPage | Offer: `price "199"`, `priceCurrency "INR"`; no `aggregateRating`, no `review` |
| article | Organization, WebPage, BreadcrumbList, Article | |
| FAQPage | none (deliberate, see above) | |

Nothing fabricated: no ratings, reviews, awards, user counts or addresses invented.

## AI crawlers: search vs training (VERIFIED: local robots.txt; `server/site/seo.js` `TRAINING_AGENTS`)

| Purpose | User agents | Rule |
|---|---|---|
| Search / answer (fetch to answer or cite) | Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, … | Allow `/`; disallow `/api/ /m/ /u/ /dev/` |
| Model training | GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot | Same rules by default; `AI_TRAINING_CRAWLERS` lets the owner block them. **Current default: allowed. This is the owner's decision** (OWNER ACTION REQUIRED to confirm). |

robots.txt is a request, not access control. Gift pages stay private through unguessable links, the PIN and `noindex`.

## llms.txt

`/llms.txt` is built from config and the published content registry: brand, tagline, website, price (₹199 once), free preview,
90-day link, PIN, what goes in, languages, product/landing/guide/company links. Drafts are never listed (unit test
`tests/unit/seo-drafts.test.mjs`). Fixed in this run: page titles/descriptions in it printed raw `{{polPrice}}` / `{{brand}}`.

llms.txt is an optional, informal convention (https://llmstxt.org). It guarantees nothing: no search or AI engine is known to be
required to read it, and no citation or traffic is claimed from it (NOT VERIFIED).

## Not verified

- Whether any answer engine (Google AI Overviews, ChatGPT search, Perplexity, Copilot, Claude) cites or shows MyLifafa: NOT VERIFIED.
- Indexing status of any URL (no Search Console / Bing Webmaster access): NOT VERIFIED.
- Search volumes for the FAQ questions: NOT VERIFIED (questions come from the task brief and
  [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md); autocomplete presence is not volume).
