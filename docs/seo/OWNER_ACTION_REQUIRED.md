# Owner action required

Only the business owner can decide or provide these. Nothing on this list was invented or filled in on your behalf. Where a value is missing, the site leaves the field out or shows a visible placeholder.

## Decisions

| # | Decision | Why it matters | Where it goes |
|---|---|---|---|
| 1 | ~~A distinctive brand name.~~ **Decided 2026-12-04: MyLifafa**, tagline "Digital Surprises, Wrapped With Love." (code defaults). Set or delete `BRAND_NAME` in Vercel so production stops showing lowercase "mylifafa". | A generic name can't become a recognisable entity in search or AI answers, and it competes with the phrase itself. Brand searches are the easiest traffic to win. | `BRAND_NAME`, `BRAND_TAGLINE`, then `npm run images -- --brand "…"` for the preview image |
| 2 | **Production domain: wishora.store, with www as the canonical host.** Vercel currently redirects the apex to www, and production `SITE_URL` still points at `*.vercel.app`. See `/MYLIFAFA_NEXT_STEPS.md` step 1. | Canonicals, sitemap, previews and structured data all use it | `SITE_URL`, `BASE_URL`, Vercel Domains |
| 3 | AI training crawlers: allow (default) or block | Public pages only, and search and answer crawlers are unaffected either way ([GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md)) | `AI_TRAINING_CRAWLERS` |
| 4 | Analytics consent approach under India's DPDP Act (with legal advice), and a consent banner before any UK or EU marketing | GA4 sets cookies. No banner is implemented. | [ORGANIC_ANALYTICS_SPEC.md](ORGANIC_ANALYTICS_SPEC.md) |
| 5 | The `/` home page replaced the builder at `/`. The builder now lives at `/birthday`, as on the reference product. | Search needs a crawlable home page. If you prefer the builder as the first screen, the home page can link straight into it, but keep `/` server-rendered. | `server/site/index.js`, `content/pages/home.html` |
| 6 | Whether gift link previews may show the recipient's first name | Off by default: previews are cached by chat apps and travel with forwarded links | `OG_SHOW_RECIPIENT_NAME` (also edit the pages that promise no names) |
| 7 | Whether to build scheduled (midnight) unlock, your own music, or more photos | Competitors offer these, and the content currently says honestly that you can't | Product roadmap, then update the FAQs |

## Accounts and tokens (real values only)

- [ ] Google Search Console: DNS record or `GOOGLE_SITE_VERIFICATION` ([SEARCH_CONSOLE_SETUP.md](SEARCH_CONSOLE_SETUP.md))
- [ ] Bing Webmaster Tools: import from Search Console or `BING_SITE_VERIFICATION`; `INDEXNOW_KEY` ([BING_WEBMASTER_SETUP.md](BING_WEBMASTER_SETUP.md))
- [ ] GA4 property: `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`. **Required:** turn off Enhanced measurement outbound clicks, form interactions, site search and history page views.
- [ ] Optional: Google Keyword Planner (India) to fill in the volume columns in [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md)

## Business identity (never invented)

- [ ] `SUPPORT_EMAIL` and/or `SUPPORT_WHATSAPP`
- [ ] Legal entity name, address and grievance officer for the policy and contact pages. India's Consumer Protection (E-Commerce) Rules, 2020 require these to be displayed. The payments and compliance workstream's pages show placeholders until they are set.
- [ ] `SOCIAL_PROFILES`: only profiles that exist. Use the same name, logo and one-line description on each.
- [ ] Optional: real author names and short bios for articles (front matter `author`), with consent

## Content

- [ ] Read every landing page and article once on a phone. They were written to a strict factual brief, but a human review is the final check. Pages:
  - `/`, `/birthday-website`, `/digital-birthday-gifts`
  - `/birthday-surprise-for-girlfriend`, `-boyfriend`, `-best-friend`, `-husband`, `-wife`
  - `/blog/what-to-write-in-a-birthday-letter`, `/blog/long-distance-birthday-surprise-ideas`, `/blog/how-to-write-reasons-why-i-love-you`, `/blog/midnight-birthday-surprise-ideas`
- [ ] The example film at `/demo` and the photo screenshot use the party-cat pictures from `public/img/cats/` as "photos". Confirm you are licensed to use them publicly, or replace them with photos you own.
- [ ] Hindi pages: find a fluent writer ([INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md))
- [ ] Collect real reviews and testimonials, with written permission, before showing any. Don't add Review markup until they are on the page.

## Repository and deployment

- [ ] **Remove the committed Next.js build output.** `.next/` (including a Turbopack cache of tens of MB) was committed in `86dfff1` and is not used by the Node server. Suggested commands, run when you are ready:
  ```bash
  git rm -r --cached .next && echo ".next/" >> .gitignore && git commit -m "Stop tracking Next.js build output"
  ```
- [ ] Deploy with the environment variables in `.env.example` (section "Public site, search and analytics").
- [ ] Work through [SEO_GO_LIVE_CHECKLIST.md](SEO_GO_LIVE_CHECKLIST.md).
