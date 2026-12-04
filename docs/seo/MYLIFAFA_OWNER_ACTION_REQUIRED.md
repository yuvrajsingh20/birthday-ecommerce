# MyLifafa: owner action required (40-minute SEO run, 2026-12-04)

Only the business owner can do, decide or provide the items below. Nothing here has been done on your behalf. No emails were sent, nothing was published, nothing was deployed or committed.

This list adds to [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md) from the earlier session, which still applies: legal entity details, support contacts, GA4, the `.next/` cleanup and the cat-photo licence. Items are ordered by impact.

<!-- RUN-FINDINGS: filled in at the end of the run from the agents' reports -->

## 1. Before anything can rank

| # | Action | Why | Where |
|---|---|---|---|
| 1.1 | Set `SITE_URL=https://mylifafa.co` in Vercel (Production) and redeploy. Make the apex the primary domain (Vercel → Domains: `www.mylifafa.co` → redirect to `mylifafa.co`), or else set `SITE_URL=https://www.mylifafa.co`. | Canonical tags, the sitemap, robots.txt, Open Graph URLs and structured data all come from `SITE_URL`. It must be the host that answers 200. | Vercel → Project → Settings → Environment Variables; Vercel → Domains |
| 1.2 | Deploy the current working tree after reviewing it (it holds this run's changes and the earlier session's uncommitted ones). | Production cannot show any of this work until it is deployed. | `git diff`, then commit and deploy yourself |
| 1.3 | Verify `mylifafa.co` in Google Search Console (Domain property, DNS TXT) and submit `https://mylifafa.co/sitemap.xml`. | Without it there is no real ranking, impression or indexing data. The baseline in this run is a limited search sample. | [SEARCH_CONSOLE_SETUP.md](SEARCH_CONSOLE_SETUP.md) |
| 1.4 | Add the site to Bing Webmaster Tools (import from Search Console) and set `INDEXNOW_KEY`. | Bing's index also feeds Copilot and some ChatGPT search results. | [BING_WEBMASTER_SETUP.md](BING_WEBMASTER_SETUP.md) |

## 2. Content you need to review

| # | Action | Why |
|---|---|---|
| 2.1 | Read the 5 pillar drafts (run the site locally and open `/blog/<slug>`; drafts show a banner and are `noindex`). Fact-check them, then change `"status": "draft"` to `"published"` one at a time. | Nothing was auto-published. Drafts never appear in production, the sitemap, the blog index or llms.txt until you flip that field. |
| 2.2 | After publishing each pillar, add the internal links listed for it in [MYLIFAFA_30_ARTICLE_CONTENT_LIBRARY.md](MYLIFAFA_30_ARTICLE_CONTENT_LIBRARY.md) to the existing published pages. | Adding links before publishing would point at URLs that 404 in production. |
| 2.3 | Pick which of the 25 briefs to write next (the library suggests an order). | Briefs are outlines, not articles. |

## 3. Decisions

| # | Decision | Notes |
|---|---|---|
| 3.1 | AI training crawlers (GPTBot, Google-Extended, CCBot and others): allow (current default) or block with `AI_TRAINING_CRAWLERS`. | Search and answer crawlers (Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User and others) are allowed either way. Blocking training does not remove you from ChatGPT Search or Google results. |
| 3.2 | International sales: decide whether to accept non-INR cards. That depends on Razorpay international payments being enabled on your account, which only you can check. | Until then the site should not target the US, UK, Canada or Australia with pricing pages. See [MYLIFAFA_INTERNATIONAL_SEO.md](MYLIFAFA_INTERNATIONAL_SEO.md). |

## 4. Outreach (nothing has been sent)

| # | Action |
|---|---|
| 4.1 | Review the prospects in [MYLIFAFA_BACKLINK_OPPORTUNITIES.md](MYLIFAFA_BACKLINK_OPPORTUNITIES.md) and the templates in [MYLIFAFA_LINK_OUTREACH_TEMPLATES.md](MYLIFAFA_LINK_OUTREACH_TEMPLATES.md). Send from your own address, one at a time, personalised. |
| 4.2 | Set up a free test surprise (or a promo flow) you can give editors to try. The templates refer to it. |
| 4.3 | Never buy links, swap links or submit fake guest posts. Any paid placement must be `rel="sponsored"`. |

## 5. Data this session could not access

| Item | Status |
|---|---|
| Search volumes, keyword difficulty, CPC | NOT VERIFIED. Needs Google Keyword Planner (India) or a paid tool, connected by you. |
| Domain authority, backlinks, referring domains (yours and competitors') | NOT VERIFIED. Needs Ahrefs, Semrush, Moz or Search Console Links. |
| Rankings, impressions, clicks, indexed pages | NOT VERIFIED. Needs Search Console. |
| AI citations (ChatGPT, Google AI Overviews, Copilot) | NOT VERIFIED. Check manually after the site has been live and indexed for a few weeks. |
