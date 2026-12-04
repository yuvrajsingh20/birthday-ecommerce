# MyLifafa: Google ranking and visibility baseline

Date: 2026-12-04. Sprint task `research:ranking-baseline`, worked 15:26 to 15:37 UTC.
Raw evidence: `docs/seo/evidence/live-production-check-2026-12-04.txt` (curl output, captured 15:27:13Z and 15:28:51Z).
Related: `docs/seo/SEARCH_CONSOLE_SETUP.md`, `docs/seo/BING_WEBMASTER_SETUP.md`, `docs/seo/COMPETITOR_ANALYSIS.md`, `docs/seo/KEYWORD_RESEARCH.md`.

**This is not a ranking report.** No Search Console, Bing Webmaster, rank tracker, Keyword Planner, Ahrefs or Semrush data was available. Section 3 is a small sample from a search tool whose engine and locale are not disclosed. Nothing here claims a Google position, an indexing status or a search volume.

## Summary

| # | Finding | Label |
|---|---|---|
| 1 | No Google Search Console or Bing Webmaster connection exists in this session, so there are no impressions, clicks, positions or index-coverage data. | VERIFIED (tool search) / OWNER ACTION REQUIRED |
| 2 | Production splits across three hosts: `https://mylifafa.co/` 308-redirects to `https://www.mylifafa.co/` (200), but the canonical tags, robots.txt `Sitemap:` line, all 20 sitemap `<loc>` values and every llms.txt link point to a third host, `https://birthday-ecommerce.vercel.app/`, which also answers 200. Google may treat the vercel.app URLs as canonical and the custom domain as duplicates. **This is the most urgent fix.** | VERIFIED (live curl) |
| 3 | Production shows unrendered template tokens: the /pricing `<title>` is `Pricing: {{polPrice}} per surprise, paid once \| mylifafa`, and llms.txt contains `{{brand}}` x7, `{{polPrice}}` x2 and `{{price}}` x2. | VERIFIED (live curl) |
| 4 | mylifafa.co did not appear in any of the 13 sampled result lists, including the brand queries. The tool also ignored `site:`, so the sample says nothing about whether Google has indexed the site. | VERIFIED as an observation of this tool only (independent re-run of all 13 queries, 15:38 to 15:40 UTC: absent from every list); indexing status NOT VERIFIED |

## 1. Search Console and Bing Webmaster access

- Checked 2026-12-04 at about 15:26 UTC with ToolSearch:
  - `search console`: returned only unrelated tools (WebSearch, AWS documentation search, LiveKit docs/code search, reverse-engineering string/byte search, an artifacts database query). No Google Search Console tool.
  - `webmaster`: "No matching deferred tools found".
- Result: no GSC or Bing Webmaster connection exists. There are no performance, coverage, URL Inspection or sitemap-status data. **OWNER ACTION REQUIRED**: follow `docs/seo/SEARCH_CONSOLE_SETUP.md` and `docs/seo/BING_WEBMASTER_SETUP.md`.
- Because production uses both the apex domain and www (section 2), verify a **Domain property** (DNS TXT record) for `mylifafa.co`. It covers the apex, www, http and https; a URL-prefix property for only one host would miss part of the data. Submit the sitemap only after the host issue in section 2 is fixed. As served today, the sitemap lists vercel.app URLs, and Search Console will not accept those in a mylifafa.co property.

## 2. Live production check (VERIFIED, 2026-12-04 15:27 to 15:29 UTC)

Method: `curl -sI`, `curl -sIL` and `curl -sL` from this session's network (Vercel served the requests from edge `bom1`), UA `Mozilla/5.0 (compatible; MyLifafaResearch/1.0)`. The full output is in the evidence file.

Independent re-check, 2026-12-04 15:37:06 to 15:38:17 UTC (`curl -sIL`, edge `bom1`): every status code, redirect, canonical, meta robots value, robots.txt `Sitemap:` line, sitemap `<loc>` list (20, all on vercel.app, identical to the evidence file), llms.txt host and token count and /pricing title in sections 2.1 to 2.3 matched. Several 200 responses came from the Vercel edge cache (`x-vercel-cache: HIT` or `STALE`), so this confirms what is served now, not a fresh render.

### 2.1 Status codes and redirect chains

| Requested URL | First response | Chain | Final |
|---|---|---|---|
| https://mylifafa.co/ | 308, `location: https://www.mylifafa.co/` | 1 hop | 200 https://www.mylifafa.co/ |
| https://www.mylifafa.co/ | 200 | none | 200 (x-vercel-cache HIT, x-matched-path `/[[...rest]]`, no X-Robots-Tag) |
| http://mylifafa.co/ | 308 to https://mylifafa.co/ | **2 hops** (then 308 to www) | 200 https://www.mylifafa.co/ |
| http://www.mylifafa.co/ | 308 to https://www.mylifafa.co/ | 1 hop | 200 |
| https://mylifafa.co/robots.txt | 308 to www | 1 hop | 200, no X-Robots-Tag |
| https://mylifafa.co/sitemap.xml | 308 to www | 1 hop | 200, `x-robots-tag: noindex` |
| https://mylifafa.co/llms.txt | 308 to www | 1 hop | 200, `x-robots-tag: noindex` |
| https://birthday-ecommerce.vercel.app/ | 200 | none | 200 (a second live copy of the site) |

All responses came from `server: Vercel`, with HSTS on both hosts. `noindex` on sitemap.xml and llms.txt keeps those files out of search results; Google still reads a sitemap that carries it.

### 2.2 Home page as served (https://www.mylifafa.co/, 49,666 bytes)

- `<title>`: Online Birthday Surprise Link: Cake, Photos and a Letter
- canonical: `<link rel="canonical" href="https://birthday-ecommerce.vercel.app/">` (**wrong host**)
- meta robots: `index, follow, max-image-preview:large, max-snippet:-1`
- meta description: "Make a personalised online birthday surprise: a cake they light and cut, balloons with your reasons, photos and a letter. Free preview, then ₹199 once."
- H1: "A birthday surprise they open like a little film"
- JSON-LD: one block, with types WebSite, WebPage, Organization, WebApplication, Offer, ImageObject. No hreflang links.
- /pricing: canonical `https://birthday-ecommerce.vercel.app/pricing`; title `Pricing: {{polPrice}} per surprise, paid once | mylifafa` (**unrendered token in the title Google would show**).

### 2.3 robots.txt, sitemap.xml, llms.txt

- robots.txt: `User-agent: *` allows `/` and disallows `/api/`, `/m/`, `/u/`, `/dev/`. The search/answer crawlers (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, Applebot, DuckDuckBot) get the same rules. The training crawlers (GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot) are allowed (`AI_TRAINING_CRAWLERS=allow`). **`Sitemap: https://birthday-ecommerce.vercel.app/sitemap.xml`** (wrong host).
- sitemap.xml: **20 `<loc>` URLs, all on `https://birthday-ecommerce.vercel.app`; 0 on `https://mylifafa.co`, 0 on www.** The 20 are /, /about, the five /birthday-surprise-for-* pages, /birthday-website, /blog, the four existing blog posts, /cancellation-and-refund-policy, /contact, /digital-birthday-gifts, /pricing, /privacy-policy, /shipping-and-delivery-policy and /terms-and-conditions. /birthday and /demo are not in the sitemap; this task did not check whether that is intended.
- llms.txt: 6,893 bytes, heading `# mylifafa`. Every link uses the vercel.app host. Its key facts agree with the home FAQ as summarised in the brief (₹199 once via Razorpay, free preview, 90-day link, 4- or 6-digit PIN, up to 5 reasons and 5 photos, 500-character letter, English and Hindi, no app or account). This task did not re-check those numbers against server/config.js. (Independent check: the defaults ₹199 (`priceInr`, line 103), 90 days (`linkExpiryDays`, line 106), 5 reasons, 5 photos and a 500-character letter (`limits`, lines 204 to 209) are VERIFIED in the working-tree server/config.js. Production environment overrides and the PIN length were NOT VERIFIED.) The unrendered `{{brand}}`, `{{price}}` and `{{polPrice}}` tokens appear in link titles and descriptions.

### 2.4 Discrepancies with the local repo (production may predate the uncommitted changes)

- When this task ran, the staged `server/config.js` (line 105) took `siteUrl` from `SITE_URL || BASE_URL`, and lines 185 to 194 warned in production when SITE_URL was a `*.vercel.app` host. **Correction (independent check, 15:40 UTC):** those line numbers no longer match the working tree, which another session is still editing. It now sets `siteUrl: resolveSiteUrl()` (line 133). In Vercel production it replaces an empty or `*.vercel.app` SITE_URL/BASE_URL with `PRODUCTION_SITE_URL = 'https://mylifafa.co'` (lines 56 to 71). This change is uncommitted and not deployed, and production still served vercel.app canonicals at 15:37 UTC. Note that the apex `https://mylifafa.co/` currently 308-redirects to www. If this code is deployed before the owner picks a host (next bullet), canonicals would point at a redirecting URL (OWNER ACTION REQUIRED). Production output is consistent with SITE_URL (or BASE_URL) being set to `https://birthday-ecommerce.vercel.app` in the Vercel production environment. That is ESTIMATED from the output: this task could not read Vercel settings.
- The brief and docs assume the canonical domain is `https://mylifafa.co`, but Vercel currently makes **www** the primary host. **OWNER ACTION REQUIRED**: pick one host. Either (a) make `mylifafa.co` primary in Vercel Domains, redirect www to the apex and set `SITE_URL=https://mylifafa.co`, or (b) keep www primary and set `SITE_URL=https://www.mylifafa.co`. Then redeploy. Also make `birthday-ecommerce.vercel.app` 308-redirect to the chosen host, or at least make sure its canonicals point there. Then re-run the checks in this section.
- Unrendered tokens. `content/pages/pricing.html` front matter has `"title": "Pricing: {{polPrice}} per surprise, paid once"`, and `polPrice` is defined in `server/policy-tokens.js` (line 71). The uncommitted diff of `server/site/seo.js` changes `llmsTxt(origin)` to `llmsTxt(origin, fill)`, with the comment "`fill` replaces {{tokens}} ({{brand}}, {{polPrice}} …) in page titles and descriptions". So the llms.txt part appears to be addressed locally, but only in uncommitted code that this task did not run or test (NOT VERIFIED that it works). Whether the /pricing `<title>` is also fixed locally is NOT VERIFIED. After the next deploy, check `/pricing` `<title>` and `/llms.txt` for `{{`.
- `http://mylifafa.co/` takes two hops. This is minor, and choosing the apex as primary in option (a) removes the second hop.

## 3. Search sampling (WebSearch tool, 2026-12-04)

- Engine: WebSearch tool. The underlying engine and locale are not disclosed, and the tool description says "US-only". **This is NOT a Google India SERP.** Device unknown. Logged-in state and personalisation unknown.
- Time: all 13 queries were sent together at about 15:26:50 UTC (results back by 15:27:30 UTC). This time is self-reported: no raw log of these calls was saved (NOT VERIFIED). All 13 were independently re-run with the same tool (standard mode) at 15:38 to 15:40 UTC. See the note under the table.
- "Position" means the item's place in this tool's returned list. It is not a Google rank.

| # | Exact query | Results | mylifafa.co present? | Result URLs/domains in the order returned |
|---|---|---|---|---|
| 1 | online birthday surprise | 23 | No | memento.com/blog/online-birthday-surprise-ideas; paperlesspost.com/blog/birthday-surprise-ideas; essence.com; microsoft.com (learning-center); paperlesspost.com/blog/how-to-throw-a-surprise-party; surprises.gift/online-birthday-gift-ideas.html; vidday.com/birthday-video-surprise; houzz.co.uk; ideas.hallmark.com (x2); greenvelope.com; newsbytesapp.com; kudoboard.com; vidday.com (60th video maker); kudoboard.com; goodmorningamerica.com; aol.com; wwwstag.nelson-atkins.org; flexclip.com; virgingifts.com; lbb.in/delhi/digital-gifting-for-birthdays; classpop.com; flexclip.com |
| 2 | birthday website | 18 | No | framer.com/marketplace/templates/many-happy-returns; github.com/maorazoulay/birthday-website; paperlesspost.com/birthday; nicepage.com (builder); paperlesspost.com (invitations); github.com/rkruk/bday.website; eventcreate.com; lsfellowship.missouri.edu; replit.com/build/birthday-website-builder; renderforest.com; rsvpify.com (NOT VERIFIED: not returned on the 15:38 UTC re-run); template.net; nicepage.com (templates); justmeantforyou.com/blog/birthday/birthday-website.php; aisotools.com/tool/birthday-website; canva.com/collection/birthday; producthunt.com (MyBirthday.Ninja); wix.com (template) |
| 3 | personalised birthday website | 21 | No | cardfactory.co.uk; framer.com (many-happy-returns); adobe.com/uk/express; fiverr.com (custom birthday website gig, on hold); adobe.com/uk/express; moonpig.com/uk; framer.com/templates/birthday-times; trickle.so; moonpig.com/uk; ebay.com; papier.com; mobirise.com (birthday wishes builder); renderforest.com; justmeantforyou.com (birthday-website); yoursurprise.eu; creativepool.com; yorkshireeveningpost.co.uk; medium.com; thankbox.com; replit.com (builder); touchnote.com |
| 4 | digital birthday gift | 26 | No | github.com/topics/birthday-gift; dundle.com; vidday.com (digital gift ideas); apps.apple.com; blogs.windows.com; surprises.gift/online-birthday-gift-ideas.html; blogs.windows.com; apps.apple.com; scotsman.com; apps.microsoft.com; etsy.com; giftory.com; woom.com; newegg.com; idropnews.com; kudoboard.com (x2); punchbowl.com; myskylight.com; giftsong.ai; vanillagift.com; keyweb.de; swagmagic.com; greenvelope.com; zazzle.com; fastcompany.com |
| 5 | birthday surprise for girlfriend | 16 | No | theknot.com/content/gifts-for-girlfriend; lovetoknow.com; wwwstag.nelson-atkins.org; underluckystars.com (x2); wwwstag.nelson-atkins.org; aol.com; wwwstag.nelson-atkins.org; stylecraze.com; golflink.com; theknot.com (30th); ehow.com; marriage.com; buyagift.co.uk; marriage.com; virgingifts.com |
| 6 | birthday website with photos | 17 | No | framer.com (many-happy-returns); canva.com/photos; framer.com/marketplace/templates/birthday-wish; adobe.com/uk/express; adobe.com/se/express; paperlesspost.com; framer.com/marketplace/templates/birthday-gift; paperlesspost.com; framer.com/templates/birthday-times; adobe.com/express; adobe.com/dk/express; adobe.com/express; adobe.com/in/express/create/photo-collage/birthday; shutterfly.com; canva.com/collection/birthday; paperlesspost.com; canva.com/create/photo-collages/birthday |
| 7 | online birthday surprise for girlfriend | 18 | No | adobe.com/in/express/discover/wishes/birthday/girlfriend; aol.com; vidday.com/post/surprise-birthday-video-for-girlfriend; theknot.com; aol.com; pinkvilla.com; aol.com; stylecraze.com; momjunction.com; zikoko.com; momjunction.com (long-distance ideas); international.projectwet.org; updf.com; underluckystars.com (x2); memento.com/blog/online-birthday-surprise-ideas; kudoboard.com; lovetoknow.com |
| 8 | birthday surprise maker | 23 | No | apps.apple.com/gb (Bday Present Surprise Maker, an iPad game); vidday.com/birthday-video-surprise; adobe.com/uk/express; ideas.hallmark.com; animaker.com; ideas.hallmark.com; adobe.com/in/express/create/video/birthday; scratch.mit.edu; tribute.co/for/birthday; scratch.mit.edu; flixier.com; renderforest.com; animaker.com; typito.com; tribute.co; printful.com; vidday.com; venngage.com; filmora.wondershare.com; movavi.com; shutterfly.com; canva.com; hallmark.ca |
| 9 | how to make a birthday website | 18 | No | replit.com/build/birthday-website-builder; nicepage.com; codepal.ai; adobe.com/express; renderforest.com; appmaster.io; wegic.ai/ai-website-builder/birthday; wix.com/wixel; codepal.ai; adobe.com (x3); codepal.ai; framer.com (many-happy-returns); paperlesspost.com/blog; codepal.ai (x2); nicepage.com |
| 10 | long distance birthday surprise ideas | 19 | No | blog.tribute.co/long-distance-birthday-ideas; momjunction.com; 1800flowers.com; ideas.hallmark.com; blog.tribute.co; ideas.hallmark.com; memento.com/blog/long-distance-birthday-gift-ideas; greenvelope.com; zixgate.hioscar.com (spam-like PDF); outsideonline.com; lastingthedistance.com; fnp.sg/blog; lastingthedistance.com; wwwstag.nelson-atkins.org; memento.com/blog/online-birthday-surprise-ideas; theknot.com; bullocksbuzz.com; theknot.com; greenvelope.com |
| B1 | mylifafa | 10 | No | huggingface.co/MLLife; gitlab.com; substack.com; scratch.mit.edu; famousbirthdays.com (milfaya); awesome.ecosyste.ms; scratch.mit.edu; audiomack.com; github.com; podcasts.apple.com. The tool's own summary: no results for "mylifafa" itself. |
| B2 | MyLifafa birthday surprise | 23 | No | edx.ipeindia.org (spam-like, "MyLifeInMiami"); hellotalk.com; houzz.co.uk; nation.africa; docs.google.com; madeeveryday.com; aol.com; goodreads.com; myjoyonline.com; pressreader.com; essence.com; goodmorningamerica.com (x2); mb.com.ph; ecr.co.za; speakerdeck.com; says.com; lifestyle.thecable.ng; legit.ng (x2); mrlove.wiki.gg; mustsharenews.com; gmanetwork.com |
| B3 | site:mylifafa.co | 12 | No | gitlab.com; sejarah.upi.edu; urlscan.io; sejarah.upi.edu; huggingface.co; ekitistate.gov.ng; goodreads.com; huggingface.co; idhayam.lekhafoods.com; saig.upi.edu; nominalx.com; ipaddress.com. **The tool did not apply the `site:` operator** (every result is off-domain), so this is not an index check. |

Each row follows the tool's order. "(x2)" or "(x3)" marks entries from the same domain that came back next to each other.

**Independent re-run (2026-12-04, 15:38 to 15:40 UTC, WebSearch standard mode, same US-only caveat, device n/a):**
- **Same domains in the same order:** rows 1, 3, 4, 5, 7, 8 and 10, and B1, B2 and B3. These are VERIFIED.
- **Same domains, minor order changes:** rows 6 and 9. In row 6, paperlesspost.com came back twice instead of three times (16 results). These are VERIFIED at domain level.
- **Row 2:** rsvpify.com was not returned, and adobe.com/uk/express and framer.com/marketplace/templates/birthday-wish were new. The other 17 recorded entries reappeared. The row is VERIFIED except rsvpify.com (NOT VERIFIED).
- mylifafa.co was absent from all 13 re-run lists.
- The tool again ignored `site:`.
- The near-identical output suggests the tool may cache results. The re-run confirms the record, not stability over time.
- The stated result counts match the listed entries in all 13 rows.

### 3.1 Notable competitors seen in this sample (observation only, no traffic or DA claims)

- **Same job ("make a personal birthday page or gift link")**: justmeantforyou.com (rows 2 and 3, "Birthday Website: Create a Personal Gift They Can Open Anywhere"); aisotools.com/tool/birthday-website (row 2); Framer templates Many Happy Returns, Birthday Wish, Birthday Gift and Birthday Times (rows 2, 3, 6 and 9; Birthday Times also offers a done-for-you service); MyBirthday.Ninja on Product Hunt (row 2); Fiverr custom birthday website gigs (row 3); Replit, Mobirise and Wegic AI builders (rows 2, 3 and 9).
- **Adjacent formats**: video montage (VidDay, Tribute, FlexClip, Animaker, Canva), group boards and e-cards (Kudoboard, Memento, Greenvelope, Punchbowl, Paperless Post), e-gift cards (Giftory, Vanilla).
- **Content publishers holding the "ideas" queries**: memento.com (rows 1, 7 and 10), The Knot, MomJunction, StyleCraze, Hallmark Ideas, Marriage.com, blog.tribute.co, lastingthedistance.com.
- **Indian domains or India-locale pages seen even in this US-oriented tool**: lbb.in (row 1), pinkvilla.com (row 7), adobe.com/in (rows 6, 7 and 8). FNP appeared as fnp.sg (row 10).
- **Low-quality or spam-like pages** ranked in several lists (wwwstag.nelson-atkins.org, lsfellowship.missouri.edu, international.projectwet.org, zixgate.hioscar.com, edx.ipeindia.org). This suggests some of these queries are weakly served. That is NOT VERIFIED for Google India.
- Compare with `docs/seo/COMPETITOR_ANALYSIS.md` (earlier session). This task did not reconcile the two lists.

## 4. What this sample does and does not show

- It is a **limited sample**: 13 queries, one tool, one moment, an undisclosed engine, a US-only locale and an unknown device. It is not an authoritative ranking report and not a Google India SERP.
- mylifafa.co was absent from every list. Absence from this sample **does not prove the site is unindexed** in Google or Bing. The `site:` check was not honoured by the tool, so it proves nothing either way.
- No positions are claimed beyond what was observed: MyLifafa had no observed position in any sampled list.
- Even without indexing data, section 2 shows a real problem: the production canonicals and sitemap tell search engines the preferred URLs live on `birthday-ecommerce.vercel.app`. Until that is fixed, any Google visibility may attach to the vercel.app host rather than mylifafa.co. Indexing on either host is NOT VERIFIED.

## 5. How to establish the real baseline (OWNER ACTION REQUIRED)

Order matters. Fix the host first, then measure.

1. **Fix hosts** (section 2.4): set SITE_URL to the chosen primary host, make Vercel's primary domain match, redirect the vercel.app host to it, redeploy, and fix the `{{...}}` tokens. Re-run section 2's curl checks and expect: canonical equals the final URL, every sitemap `<loc>` on the chosen host, robots.txt `Sitemap:` on the chosen host, and no `{{` in /pricing or llms.txt.
2. **Google Search Console**: add a Domain property for `mylifafa.co` (`docs/seo/SEARCH_CONSOLE_SETUP.md`), submit `/sitemap.xml` on the chosen host, and record the date.
   - **URL Inspection** (live test, then Request indexing) for: `/`, `/pricing`, `/birthday-website`, `/digital-birthday-gifts`, `/birthday-surprise-for-girlfriend`, `/blog/long-distance-birthday-surprise-ideas`, and each of the five pillar posts once published (`/blog/personalised-birthday-website-guide`, `/blog/online-birthday-surprise-ideas`, `/blog/digital-birthday-surprise-for-girlfriend`, `/blog/digital-birthday-gifts-long-distance`, `/blog/birthday-website-with-photos-and-messages`). Record "URL is on Google" yes/no and the Google-selected canonical for each.
   - If the old vercel.app host was ever verified or indexed, check it in GSC as well. A URL-prefix property for it is possible if you can verify it.
   - **Performance export**: after about 2 to 4 weeks of data, export Queries, Pages and Countries for the last 28 days (Search type: Web), filtered to Country = India and then to all countries. That export is the first real baseline.
3. **Bing Webmaster Tools**: import from GSC or verify separately (`docs/seo/BING_WEBMASTER_SETUP.md`), and submit the sitemap. Bing data also feeds some AI answer surfaces. AI citation status is NOT VERIFIED.
4. **Manual checks from India**: use a clean, signed-out private window with no extensions, on Google with `&gl=in&hl=en` (for example `https://www.google.com/search?q=online+birthday+surprise&gl=in&hl=en&pws=0`), on desktop and mobile. Record the date, time, device and the first 20 organic URLs. Treat these as spot checks, not rank tracking: results still vary by location and over time. Do not automate scraping of google.com result pages.
5. **Rank tracker**: track the 10 queries above plus the brand terms, with location India (country-level, optionally Delhi, Mumbai and Bengaluru), desktop and mobile, top 100, weekly. Add US, UK, Canada and Australia only when those markets are targeted (`docs/seo/INTERNATIONAL_SEO_PLAN.md`).

### 5.1 What to record weekly (suggested log columns)

| Column | Source |
|---|---|
| Week ending (date) | n/a |
| Indexed pages (Pages report: Indexed / Not indexed, with top reasons) | GSC |
| Sitemap: submitted vs discovered URLs, last read date | GSC |
| Clicks, impressions, CTR, average position: site total, India and all countries | GSC Performance |
| Top 20 queries by impressions, with position | GSC Performance export |
| Top pages by clicks, for the 5 pillar posts and the money pages (/, /pricing, /birthday-website, /birthday-surprise-for-girlfriend) | GSC Performance export |
| Google-selected canonical for the key URLs (spot-check 3 a week) | GSC URL Inspection |
| Tracked-keyword positions (India, mobile and desktop) | Rank tracker |
| Brand query check ("mylifafa", "my lifafa"): does the homepage appear? | Manual check, gl=in |
| Bing clicks and impressions, crawl errors | Bing Webmaster |
| Organic sessions, builder starts, previews, purchases (to tie rankings to revenue) | Analytics, see `docs/seo/ORGANIC_ANALYTICS_SPEC.md` |
| Deploys and content published that week (to explain changes) | Changelog |

Repeat the section 2 curl checks after every deploy that touches `server/site/` or the Vercel domain settings.

## 6. Unfinished items and limits of this task

- I traced the unrendered tokens only partly (section 2.4). The uncommitted local fix for llms.txt was neither run nor tested, and whether the /pricing `<title>` is fixed locally is NOT VERIFIED.
- I did not confirm the actual Vercel environment value of SITE_URL or BASE_URL. That needs the owner's Vercel dashboard (OWNER ACTION REQUIRED).
- I did not cross-check the llms.txt facts against server/config.js, pricing.html or the legal pages; another task covers product facts.
- I did not reconcile the competitor list with `docs/seo/COMPETITOR_ANALYSIS.md`.
- I did not save the raw WebSearch result lists as a separate evidence file. The ordered lists are in section 3.
- No Google India SERP, Bing SERP or rank-tracker data was collected. None is available in this session.

## Independent verification (2026-12-04)

The verifier worked from 15:37 to 15:42 UTC. It used `curl -sIL` with the UA `Mozilla/5.0 (compatible; MyLifafaVerify/1.0)` from an Indian IP (edge `bom1`), the WebSearch tool in standard mode, node and grep. It did not use git write commands, `.env` or deploys.

**Checks that passed:**
- **Production checks (section 2):** VERIFIED. All five required URLs matched: https://mylifafa.co/ (308 to www, then 200), https://www.mylifafa.co/ (200), http://mylifafa.co/ (two hops, then 200), /robots.txt (308, then 200) and /sitemap.xml (308, then 200 with `x-robots-tag: noindex`). So did the homepage canonical (`https://birthday-ecommerce.vercel.app/`), the meta robots value, the robots.txt `Sitemap:` line, the 20 sitemap `<loc>` values (all on vercel.app), the llms.txt tokens (7, 2 and 2) and hosts (22 links, all vercel.app), and the /pricing title and canonical. The re-check ran from 15:37:06 to 15:38:17 UTC.
- **Query record (section 3):** VERIFIED. The 10 queries and the 3 brand checks are recorded with the exact query text and a shared statement of engine, US-only locale caveat, device (unknown) and date and time. The result counts are internally consistent in all 13 rows.
- **No Search Console or Bing Webmaster tool (section 1):** VERIFIED. The verifier's own deferred-tool list contains neither.
- **Position and presence claims:** VERIFIED. The doc claims no Google rank and no indexing status. Every presence claim ("absent from the sampled lists") matches both the original lists and the re-run.

**Corrections:**
- **Section 2.4, config.js line numbers:** INCORRECT as of 15:40 UTC. They matched the staged file, but the working tree has changed (another session). The bullet was corrected to the current lines and behaviour, and the canonical-to-redirect risk was flagged as OWNER ACTION REQUIRED.
- **Row 2, rsvpify.com:** NOT VERIFIED. It was absent on the re-run, which is drift, not a contradiction. It was labelled in place.
- **Section 3, original query time:** NOT VERIFIED. There is no raw log, so the time is now labelled self-reported.
- **Section 2.3, llms.txt numbers:** checked against server/config.js and VERIFIED, with the line sources added. PIN length and production environment overrides remain NOT VERIFIED.

**Not checked:**
- Whether these 10 queries are the ones the sprint brief required. The brief is not in the repo.
- Google India SERPs. The WebSearch tool is US-based, and scraping google.com is out of scope.
- The section 3.1 competitor descriptions beyond the domains listed.
