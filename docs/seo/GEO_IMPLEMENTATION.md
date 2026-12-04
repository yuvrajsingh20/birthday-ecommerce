# GEO: generative engine optimisation

The aim is for AI-powered search and answer tools (ChatGPT search, Google AI Overviews and AI Mode, Bing and Copilot, Perplexity, Claude, Apple) to be able to find, understand and correctly describe the product.

Allowing a crawler is not the same as being included or cited, and nothing here guarantees either. Google states that AI Overviews and AI Mode are built on its normal Search ranking and indexing, and that a page must be indexed and eligible for a snippet. So everything in [TECHNICAL_SEO_IMPLEMENTATION.md](TECHNICAL_SEO_IMPLEMENTATION.md) is also the foundation for GEO.

## 1. Crawler access policy

Implemented in `robotsTxt()` (`server/site/seo.js`). The facts come from each vendor's documentation, read on 4 December 2026 (sources in `evidence/official-docs-facts-2026-12-04.txt`).

| Crawler | Purpose (vendor docs) | Our setting | Why |
|---|---|---|---|
| Googlebot | Google Search, including AI Overviews and AI Mode | Allow public pages | Core discovery |
| Bingbot | Bing search; it also grounds Copilot answers | Allow | Core discovery |
| OAI-SearchBot | ChatGPT search results. Sites that block it are not shown in ChatGPT search answers. | Allow | We want to appear in ChatGPT search |
| ChatGPT-User | Fetches a page when a user asks ChatGPT to. OpenAI says robots.txt rules may not apply. | Allow (listed) | Honest default; these fetches are user-driven |
| Claude-SearchBot, Claude-User | Anthropic search quality and user-requested fetches | Allow | Visibility in Claude |
| PerplexityBot, Perplexity-User | Perplexity search (PerplexityBot does not collect training data). Perplexity-User "generally ignores robots.txt". | Allow | Visibility in Perplexity |
| Applebot, DuckDuckBot | Apple (Spotlight, Siri) and DuckDuckGo search | Allow | Discovery |
| GPTBot | OpenAI model training. Independent of search. | `AI_TRAINING_CRAWLERS`, default **allow** | Owner's choice; see below |
| ClaudeBot | Anthropic training | Same | |
| Google-Extended | Gemini training and grounding. Does **not** affect Search inclusion, ranking or AI Overviews. | Same | |
| Applebot-Extended | Apple generative AI training (it does not crawl; it only controls use) | Same | |
| CCBot | Common Crawl, a widely used training corpus | Same | |

**Why training crawlers default to allow:**

- Only public marketing copy is reachable. Gift content is behind the PIN and the API, which no crawler can get past, and `/api/`, `/m/` and `/u/` are disallowed for every agent.
- For a new brand, being known to models can help people discover it.

This is a business choice. Set `AI_TRAINING_CRAWLERS=block` to opt out. Blocking does **not** remove the site from the search and answer crawlers above.

Related controls outside robots.txt:

- **Google Search Console** has a "Search generative AI control" that excludes a site from AI Overviews and AI Mode. Leave it at the default (included) unless you decide otherwise.
- **Bing** announced page-level training and grounding preferences on 30 October 2026, set by robots.txt, meta tag or `X-Robots-Tag`. Not used; the default is allow.
- **Google** plans to support an IETF shared training opt-out token in 2027. Revisit then.

## 2. llms.txt

`/llms.txt` follows the llmstxt.org format:

- an H1 with the brand name;
- a blockquote summary;
- key facts (price, free preview, link lifetime, PIN, content limits, languages, India and INR);
- H2 sections linking the product, the example, every indexable landing page and guide, and the company pages.

It is generated from config and the content registry, so it stays accurate.

**Set expectations:** Google has said Search does not use llms.txt ("will neither harm nor help"), and no official statement from OpenAI about using other sites' llms.txt was found. It is cheap, accurate and optional, nothing more. It is served with `noindex` so it never competes with real pages in search.

## 3. Entity consistency

One description of the business, `brandDescription()` in `server/site/seo.js`, is reused in:

- Organization and WebSite JSON-LD;
- the WebApplication JSON-LD;
- `llms.txt`;
- the footer note.

The brand name comes from `BRAND_NAME` everywhere: titles, `og:site_name`, JSON-LD, header and footer, the OG image (`npm run images -- --brand "…"`), and Razorpay Checkout.

**Gaps that need the owner** (see [OWNER_ACTION_REQUIRED.md](OWNER_ACTION_REQUIRED.md)):

1. **The brand name "Birthday Surprise" is generic.** Search engines and language models cannot tell it apart from the phrase "birthday surprise", so brand queries and AI mentions can't be attributed to it. A distinctive name is the single biggest GEO improvement available.
2. **Contact details, legal entity and social profiles** are left out until real: `SUPPORT_EMAIL`, `SUPPORT_WHATSAPP` and `SOCIAL_PROFILES` add them to Organization data automatically. Use the same name, logo and one-line description on every profile you create.
3. **Business and policy pages** (about, contact, pricing, terms, privacy, refunds, delivery) are being added by the payments workstream. Their facts must match the JSON-LD.

## 4. AI-readable structure

- Complete HTML on first response. No content behind JavaScript (`tests/seo.mjs` requires 300+ server-rendered words per page).
- One H1, logical H2 and H3 headings, short answer boxes, tables for comparisons, lists for steps and ideas.
- Descriptive link text and breadcrumbs.
- Images with accurate `alt` text describing real product screenshots.
- Consistent terminology: "birthday surprise", "private link", "PIN", "preview", "film". Avoid introducing synonyms for product parts.

## 5. Original content and authority

- **Original material:** relationship-specific ideas and examples, comparison guides, and four long articles. No invented statistics, studies, experts or testimonials (forbidden by [BLOG_PUBLISHING_GUIDELINES.md](BLOG_PUBLISHING_GUIDELINES.md)).
- **Authority grows from things that have to be earned:** real reviews (collected with permission), press, a Product Hunt launch, honest mentions in gift guides ([COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md)), and named authors with real bios.

## 6. Measuring AI visibility

- **AI referrals:** `public/js/core/analytics.js` classifies visits whose referrer is chatgpt.com, perplexity.ai, copilot.microsoft.com, gemini.google.com, claude.ai, you.com and others, or whose `utm_source` names an assistant, as `ai_assistant`. It fires `organic_landing_page_view` with `source_type=ai_assistant`, and the type is saved with any resulting purchase.
- **Limits:** many AI apps strip the referrer, so some AI traffic shows up as direct. Treat the numbers as a lower bound.
- **Manual checks:** monthly, ask the main assistants questions such as "how can I send an online birthday surprise in India" and "birthday website maker with photos". Note whether and how the brand appears, and correct any wrong facts on the site, not by arguing with the model.
