# MyLifafa international SEO (US, UK, Canada, Australia, and Hindi)

Sprint document, 2026-12-04 (15:18 to 15:40 UTC). It extends [INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md) and [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md) and does not repeat them. The phase structure (Hindi first, then English-speaking markets), the `/hi/` URL idea, the "don't" list (no symbol-only country pages, no IP redirects, no INR in structured data on non-India pages) and the per-market question table are still valid. This file adds what the code really supports today, new evidence by market, and a decision on each open question.

Labels: **VERIFIED** (seen directly in code or in a cited source), **ESTIMATED** (method stated), **NOT VERIFIED**, **OWNER ACTION REQUIRED**, **NOT APPLICABLE**.

No Keyword Planner, Search Console, Ahrefs or Semrush data was available. **Search volume, difficulty and CPC are NOT VERIFIED for every market.** Autocomplete presence shows that a phrase gets searched at all. It does not measure volume or purchase demand.

---

## 1. What the platform supports today (VERIFIED from code, 2026-12-04)

| Area | What the code does | Where | International impact |
|---|---|---|---|
| Price | `priceInr: int(env.PRICE_INR, 199)`. The only price setting is in INR. There is no USD, GBP, CAD or AUD price. | `server/config.js:76` (and `mrpInr`, line 78) | No local-currency pricing exists. |
| Order currency | Razorpay orders are created with `currency: 'INR'` hard-coded. Capture and refund code defaults to `'INR'` too. | `server/payments.js:85, 90, 116, 138, 209` | Every buyer is charged in INR. A foreign card can only pay if international cards are activated on the Razorpay account, and the buyer's bank does the currency conversion. |
| Price display | The paywall shows `₹${price}` (and `₹${mrp}`) as literal strings. | `public/js/builder/checkout.js:236, 239, 333` | There is no currency switch and no "about US$x" hint. |
| Razorpay Checkout options | `key, amount, currency, name, description, image, order_id, prefill, notes, theme, modal, handler`. There is no `method` or `config` block, so the payment methods shown are whatever the merchant account has enabled. | `checkout.js:458-480` | International cards, PayPal or wallets appear only if they are enabled on the Razorpay account. **OWNER ACTION REQUIRED.** |
| Phone field | Optional ("the optional phone field", line 219), but when it is filled in it must be a 10-digit Indian mobile number starting 6 to 9, with a fixed `+91` prefix shown. It is prefilled into Razorpay as `+91…`. | `checkout.js:72, 144-147, 219, 245, 465` | A buyer abroad can leave it blank. They cannot enter a foreign number. That is a small friction point, not a blocker. |
| Link validity | `linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 90)` | `server/config.js:79` | Same everywhere. |
| Pricing page | "Your bank or card issuer may charge its own fees, for example on a card issued outside India" | `content/pages/pricing.html:73` | The site already expects some foreign cards, but it does not promise that they work. |
| Terms | "A gift costs {{polPrice}}: a one-time payment, in Indian rupees (INR), for one gift"; buyers must be "legally able to enter into a contract under Indian law" | `content/legal/terms-and-conditions.html:96, 213` | Legal pages are written for India and INR. Any move into another market needs legal review (see [INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md), "Refunds and consumer law"). |
| Privacy | "your data may be stored or processed outside India" | `content/legal/privacy-policy.html:206` | Written from an Indian point of view. There is no UK GDPR or EU GDPR consent banner (as already noted in the earlier plan). |
| Product languages | The builder and film support `en` and `hi` (`public/js/core/i18n.js:20-32`). `?lang=hi` switches the language (`i18n.js:37, 51`; `public/js/demo.js:17`). Gifts store `lang` (`server/routes.js:434`). | as listed | Hindi exists inside the product only. |
| Marketing-site language | `<html lang="en-IN">` (`server/site/layout.js:220`), `SITE_LANG = 'en-IN'` and `og:locale en_IN` (`server/site/seo.js:10, 58`). The JSON-LD `inLanguage: ['en','hi']` (`seo.js:137`) describes the product. | as listed | All marketing pages are English, marked for India. |
| Localised marketing pages | None. `content/pages/`, `content/blog/` and `content/legal/` contain English files only. There is no `content/pages/hi/` or any country folder. `server/site/content.js` has no `lang` or `alternates` front-matter field. Nothing in `server/site/*.js` outputs hreflang. | `ls content/*`, `grep hreflang server/site` | **hreflang has nothing to point at** (see section 4). |

**Bottom line (VERIFIED):** today MyLifafa is an India product: INR only, Razorpay only, Indian phone format, Indian-law terms. It can be found and used in English from anywhere. It can only be **paid for** from abroad if international cards are active on the Razorpay account, which this session cannot check (**OWNER ACTION REQUIRED**).

---

## 2. Market-by-market findings

### 2.1 Autocomplete evidence (new in this sprint)

- **Source:** Google suggest endpoint `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&gl={us|gb|ca|au}&q=…`, accessed 2026-12-04 at about 15:27 UTC. There were 10 seeds × 4 countries = 40 requests. Raw JSON: [`evidence/autocomplete-2026-12-04-intl.json`](evidence/autocomplete-2026-12-04-intl.json).
- **Location caveat (VERIFIED):** `birthday surprise for girlfriend` returned the same 10 suggestions for us, gb, ca and au, including "in mumbai", "in delhi", "in bangalore" and "in hyderabad". The `gl` parameter does **not** override the requester's Indian location for that phrase. This confirms the caveat in KEYWORD_RESEARCH.md. Treat this data as **India-IP suggestions with some country influence**, not as a real US, UK, CA or AU panel. A real local view needs Keyword Planner with each country as the location (**OWNER ACTION REQUIRED**).
- `gl` **did** change some lists (VERIFIED, raw file). These lists were observed with each `gl` from an Indian IP; whether they reflect demand in that country is NOT VERIFIED:
  - `personalised birthday`: gl=au added "personalised birthday cards australia"; gl=gb added "pyjamas", "invitations", "bunting" and "stickers" (gl=ca also returned "pyjamas", "invitations" and "bunting").
  - `digital birthday card`: "digital birthday cards canada" appeared only under gl=ca; "digital birthday cards uk" appeared under gb, ca and au; "digital birthday cards australia" under gb and au. None appeared under gl=us.
  - `online birthday surprise` and `virtual birthday surprise` returned identical lists in all four countries, including "online birthday surprise delivery" (an Indian same-day-delivery idea) and "…link", "…link free" and "…website". These are probably India-driven too.

| Finding | Observed (raw file) | Label | What it means for MyLifafa |
|---|---|---|---|
| "personalised" and "personalized" are both completed in every gl | Both seeds returned 10 completions in all 4 countries, mostly physical products (cards, banners, cakes, plates, balloons, pyjamas, bunting) | VERIFIED (presence only) | "Personalised birthday …" is mostly a physical-gift query set. The one digital match is "personalized birthday song", which MyLifafa does **not** offer (no custom song; see the home FAQ). Don't target it. |
| "digital birthday cards that everyone can sign" | Appears in all 4 gl | VERIFIED (presence) | That is group-card intent (Kudoboard and similar). MyLifafa is one-to-one. Do not target it; at most a comparison line. |
| "digital birthday card website / maker / animated" | gb, ca, au (and us for maker/animated) | VERIFIED (presence) | The nearest Western wording for the product. Fits `/birthday-website` and `/digital-birthday-gifts`. |
| "birthday e cards (free / online / funny / maker / template)" | All 4 gl, near-identical | VERIFIED (presence) | "e-card" intent is free and template-led. It is a poor fit for a paid ₹199 personal film. P3 at most. |
| "birthday website (free / maker / link / for girlfriend / ideas for gf / github)" | All 4 gl, except "ideas for gf" (us only) and "github" (gb, ca, au only) | VERIFIED (presence) | Same cluster as India. The existing `/birthday-website` page plus pillar 01 and pillar 05 already cover it. No country page needed. |
| "digital birthday gift(s) (ideas / website / for girlfriend / for boyfriend / free)" | All 4 gl ("digital birthday present ideas" too) | VERIFIED (presence) | Covered by `/digital-birthday-gifts` and pillar 04. "digital birthday present ideas" appeared under every gl tested, including us (batch 3, intl) and in (batch 1). This evidence does not show "present" to be a UK, AU or CA usage: NOT VERIFIED. |
| "birthday surprise ideas for mom" (us, ca) vs "…husband at home / in home" (gb, au, ca; "…in home" gb and au only) | Raw file, India IP | VERIFIED (presence) | "mom" vs "mum" matters if mother pages are ever built. Mother/parent pages do not exist yet. |

Volume, difficulty, CPC: **NOT VERIFIED** for every row.

### 2.2 Market table

| Market | Spelling and terms | Payment expectations (sourced) | Currency display | Can MyLifafa serve it today? |
|---|---|---|---|---|
| **US** | "personalized", "favorite", "mom". Sapling's usage notes describe -ize as the US form ([sapling.ai](https://sapling.ai/usage/personalized-vs-personalised)); a university style guide says American English uses only -z ([UOC](https://15.uoc.edu/portal/en/servei-linguistic/convencions/british-american-english/spelling/index.html)). VERIFIED (secondary sources). | Oberlo, citing "a recent report" it does not name, gives 2023 US e-commerce shares of digital wallets 37%, credit cards 32% and debit cards 19% ([Oberlo](https://www.oberlo.com/statistics/top-us-payment-methods), fetched 2026-12-04). VERIFIED only that Oberlo says so (secondary source). | Buyers expect US$ prices. There is no source in this sprint for a specific display rule: NOT VERIFIED. | **No** for local pricing or wallets: INR only, Razorpay only. Foreign cards only if Razorpay international is activated (OWNER ACTION REQUIRED). |
| **UK** | "personalised", "mum". Sapling says personalise is "predominantly used in British English (used in UK/AU/NZ)" ([sapling.ai](https://sapling.ai/usage/personalize-vs-personalise)). VERIFIED (secondary source, fetched). | Worldpay: digital wallets 40% of UK e-commerce value; direct card use 46% of UK online spending in 2025; BNPL 8% of UK e-commerce value in 2025 ([Worldpay](https://worldpay.com/en-GB/insights/articles/what-63000-shoppers-just-told-us-about-paying)). Airwallex: debit 48% of online transactions, credit 26%, PayPal 20% ([Airwallex](https://www.airwallex.com/uk/blog/top-10-online-payment-statistics-2025)). ecommerceDB: PayPal offered by 82% of UK online stores ([ecommerceDB](https://ecommercedb.com/insights/most-popular-payment-methods-in-the-uk-digital-wallets-challenge-cards/4714)). VERIFIED that these sources say so (pages fetched with curl, 2026-12-04). The figures measure different things. | GBP (£). The UK Consumer Rights Act, digital-content rules and VAT on digital services all need legal and tax review: NOT VERIFIED here. | **No**, same reasons. UK GDPR consent banner missing. |
| **Canada** | Mixed: Sapling's table puts Canada at about 90% "personalized" ([sapling.ai](https://sapling.ai/usage/personalized-vs-personalised)). The Government of Canada language portal says Canadian spelling follows both British and American forms ([our-languages.canada.ca](https://our-languages.canada.ca/en/writing-tips-plus/spelling-international-variations)): NOT VERIFIED, the page returned 403 to curl. "mom" was observed with gl=ca from an Indian IP (Canadian usage NOT VERIFIED). ESTIMATED: US-style -ize is the safer default. | Search found no clear 2025 online ranking. A Statista Consumer Insights survey page lists "Credit card" as the most common online payment answer in Canada, followed by debit card and online payment services or digital wallets; the percentages are paywalled ([Statista](https://www.statista.com/statistics/998504/most-common-online-payments-by-type-in-canada/)). Stripe: in 2024, four out of every five smartphone owners in Canada had at least one mobile or digital wallet app ([Stripe](https://stripe.com/en-cn/resources/more/payments-in-canada-an-in-depth-guide)). Interac online: NOT VERIFIED (no result). | CAD (C$), so the bare "$" is ambiguous next to US$. NOT VERIFIED as a source-backed rule. Bilingual (French) obligations: NOT VERIFIED, needs legal review. | **No.** |
| **Australia** | "personalised", "mum". Sapling's table puts Australia at about 91% "personalised" ([sapling.ai](https://sapling.ai/usage/personalized-vs-personalised)). gl=au returned "personalised birthday cards australia" and "digital birthday cards australia", observed from an Indian IP ("digital birthday cards australia" also appeared under gl=gb). Demand in Australia NOT VERIFIED. Sapling figure: VERIFIED (fetched). | RBA Bulletin, May 2026: cards remain the most widely used consumer payment method overall, all channels ([RBA](https://www.rba.gov.au/publications/bulletin/2026/may/consumer-payment-behaviour-in-australia.html)): NOT VERIFIED, the page returned 403 to curl. PayPal's own index: PayPal 64% of online wallet use, Apple Pay 29%, Google Pay 20% ([PayPal, vendor source](https://history.paypal.com/au/brc/article/uncover-3-consumer-trends-defining-way-australians-pay)). Stripe lists PayID, PayTo, BPAY and BNPL as common too ([Stripe](https://stripe.com/en-de/resources/more/payment-methods-in-australia)). The RBA online-only split is NOT VERIFIED (bulletin not opened). | AUD (A$). Australian Consumer Law and GST on digital services need review: NOT VERIFIED. | **No.** |
| **India (home)** | Either spelling. Sapling's table shows India at 51% "personalized" and 49% "personalised" ([sapling.ai](https://sapling.ai/usage/personalized-vs-personalised), fetched 2026-12-04). "personalised" is the brand's existing style choice, not a demand finding. Hindi and Hinglish queries are in KEYWORD_RESEARCH.md. | Razorpay supports Indian methods. Which ones are active depends on the account: OWNER ACTION REQUIRED to confirm. | ₹ / INR (VERIFIED in code). | **Yes.** This is the only market the product is built for today. |

**Razorpay international payments (VERIFIED: Razorpay docs fetched as Markdown with curl on 2026-12-04 at about 15:30 UTC):**

- **International cards must be activated:** "Navigate to **Account & Settings** → **International payments** (under Payment methods). Click **Activate** to enable the International cards." The documents list says "In case of sales of tangible products, Import/Export code is required" ([international cards](https://razorpay.com/docs/payments/international-payments/international-debit-credit-cards.md)). MyLifafa sells a digital product, so the IEC line probably does not apply. ESTIMATED from the wording; Razorpay decides.
- **Currencies and settlement:** "You can accept payments from your customers in more than 160+ foreign currencies" and "For Indian businesses, international payments are settled in INR". The payment currency is the currency the order is created in ([international payments overview](https://razorpay.com/docs/payments/international-payments.md)). MyLifafa creates every order in INR (`server/payments.js:90`). So even with international cards active, foreign buyers pay ₹199 and their bank converts it. A USD or GBP price would need code changes (order currency, display) **and** the account's currency support.
- **PayPal:** Razorpay documents PayPal as a method "you can integrate with your Razorpay Checkout" to "accept international payments" (India and Malaysia), after linking a PayPal account; "PayPal will activate your account within 48 hours" ([PayPal on Razorpay](https://razorpay.com/docs/payments/payment-methods/wallets/paypal.md)).
- **What is NOT VERIFIED (OWNER ACTION REQUIRED):**
  - whether international cards or PayPal are activated on MyLifafa's account;
  - whether they would appear in the current Checkout without code changes. The code passes no `method` restriction (`checkout.js:458-480`). Test in **test mode** only.

  Apple Pay and Google Pay for foreign buyers through this integration: **NOT VERIFIED**. Do not claim any of these on the site until a test payment works.

### 2.3 SERP composition (WebSearch, US-only tool, not geo-localised)

The WebSearch tool used here is US-only and is not Google, so this is **one sample, not a ranking report** (label: NOT VERIFIED as Google rankings). For `online birthday surprise website personalized for girlfriend` (2026-12-04) the results were:
- group-card or video products: Kudoboard (3 pages) and VidDay;
- Adobe Express wish/message pages;
- GitHub topic "birthday-gift" and a Framer template (DIY);
- a Fiverr gig for custom surprise sites;
- one-to-one "birthday website" products: justmeantforyou.com and msgreplier.pages.dev;
- Memento's "online birthday surprise ideas";
- content from The Knot, Shutterfly and UPDF.

Pattern (ESTIMATED from this one sample): Western results mix group cards, DIY templates, freelancers and wish lists, with a few one-to-one surprise-site makers. That matches the positioning in INTERNATIONAL_SEO_PLAN.md: the interactive one-to-one film is the differentiator. No new competitor deep-dive was done in this sprint (see COMPETITOR_ANALYSIS.md).

---

## 3. Recommended international page strategy

**Decision: one English site and no country pages now.** (Recommendation, based on the code facts in section 1.)

1. **Keep a single English site** (`en-IN` today). Do not create `/us/`, `/uk/`, `/ca/` or `/au/` pages. The product cannot price, charge or legally serve those markets differently yet. Pages that only swap spelling or a currency symbol would be near-duplicates. Google says localised pages count as duplicates when the main content is untranslated, and that you should choose a preferred version for same-language, multi-regional content ([Google Search Central](https://developers.google.com/search/docs/specialty/international/localized-versions), [managing multi-regional sites](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites)). VERIFIED: both pages were fetched with curl on 2026-12-04 at about 15:30 UTC. Quotes: "Localized versions of a page are only considered duplicates if the main content of the page remains untranslated." and, for "URLs in the same language as part of a multi-regional site", "pick a preferred version and use the rel="canonical" element and hreflang tags".
2. **The pillar articles (01 to 05) stay global English.** Write them for India and keep them readable everywhere: say "personalised" (the brand's existing spelling) and mention "personalized" once in the body where natural. That captures both spellings without two pages. Do not promise international payment, PayPal or other currencies in them.
3. **Allow honest NRI/diaspora traffic now, without new pages.** India-related queries are the most realistic overseas demand: a sender abroad surprising someone in India, or the reverse. ESTIMATED: reasoning from the product (India-first, Hindi, Indian relationship pages), not from data. If international cards are activated (OWNER ACTION REQUIRED), add **one FAQ line** to `/pricing` saying that cards issued outside India are accepted and charged in INR, and that the bank converts the amount. Never show a USD figure as if it were the price. Until activation is confirmed, the current wording on `pricing.html:73` is the correct maximum.
4. **Prerequisites before any country page** (all OWNER ACTION REQUIRED, in this order):
   1. A payment path that accepts the market's cards and shows a **local-currency price** (for example `PRICE_USD`, `PRICE_GBP` and so on). Today that means code changes in `server/config.js`, `server/payments.js` (order currency) and `checkout.js` (display and phone field) **plus** a provider or account that supports those currencies. Razorpay's docs say 160+ foreign currencies, settled in INR for Indian businesses (VERIFIED, docs). Whether this account can create non-INR orders is NOT VERIFIED; ask Razorpay before choosing a second provider.
   2. Wallets: PayPal is prominent in UK and AU sources (section 2.2), and Apple Pay and Google Pay are widely used. Razorpay documents a PayPal integration for international payments (VERIFIED, docs). Whether it is activated on this account is NOT VERIFIED. Apple Pay and Google Pay for foreign buyers via Razorpay: NOT VERIFIED.
   3. Legal: terms, refunds and privacy reviewed for the market (UK digital-content and cancellation rules, Australian Consumer Law, US state rules, Canadian rules). Tax registration for digital services where needed (UK VAT, AU GST, CA GST/HST): NOT VERIFIED, ask an accountant.
   4. A cookie consent banner and Consent Mode for UK and EU visitors (already flagged in ORGANIC_ANALYTICS_SPEC and the earlier plan).
   5. Copy written for that market (spelling, "mum"/"mom", habits such as morning wishes rather than midnight ones), not a find-and-replace.
5. **When to add country pages:** only after items 1 to 3 exist **and** Search Console shows real impressions from that country for product queries (Search Console → Performance → Country filter). Until there is data, any threshold is a guess. Start with **one** market page set: whichever country Search Console shows first. ESTIMATED: the diaspora reasoning in point 3 suggests the UK, US or Canada, but this is NOT VERIFIED.
6. **Structure when it happens:** subfolders (`/uk/` or `/en-gb/`) on wishora.store, as already recommended. No IP redirects; offer a country switch instead. Google: "Don't use IP analysis to adapt your content" and "Avoid automatically redirecting users from one language version of a site to a different language version" ([managing multi-regional sites](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), fetched 2026-12-04, VERIFIED). No ccTLDs.

---

## 4. hreflang decision: NOT IMPLEMENTED (correct for now)

- **Checked (VERIFIED):** there are no localised or alternate marketing pages. `content/` has only English pages. There is no `hi/` or country folder, no `lang` or `alternates` front-matter field in `server/site/content.js`, and no hreflang output in `server/site/*.js`. Every page sets `<html lang="en-IN">` and `og:locale en_IN`.
- **Why not implement:** hreflang marks pages as localised versions of the same content, and each version must list itself and every other version ([Google](https://developers.google.com/search/docs/specialty/international/localized-versions)). With one version of each page there is nothing to annotate. A self-only hreflang (`en-IN` pointing to itself) or an `x-default` alone adds no information.
- **`?lang=hi` is not an alternate.** It switches the language inside the builder and demo (client-side JS). The marketing page HTML stays English. Do **not** add `hreflang="hi"` pointing to `?lang=hi` URLs.
- **Trigger to implement:** the first real `/hi/` page pair (section 5). Then add `en-IN`, `hi-IN` and `x-default` reciprocally on both pages, as specified in INTERNATIONAL_SEO_PLAN.md (front-matter `lang` and `alternates` fields, plus `og:locale hi_IN` and `inLanguage`).
- **One small current issue (NOT a code change in this sprint):** `en-IN` is a sensible value for an India-first site. It does not stop the page from ranking elsewhere: Google: "We don't use any code-level language information such as lang attributes, or the URL" and "Google doesn't use hreflang or the HTML lang attribute to detect the language of a page" ([multi-regional sites](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), [localized versions](https://developers.google.com/search/docs/specialty/international/localized-versions), fetched 2026-12-04, VERIFIED). Leave it as it is.

---

## 5. Hindi opportunity

- **Do Hindi marketing pages exist? No (VERIFIED).** Hindi exists in the product (builder, film, demo via `?lang=hi`, `gift.lang`), not on the public site.
- **Should they exist? Yes, before any Western country page.** Reasons:
  1. The product is already bilingual, so a Hindi landing page leads into a Hindi product (`/birthday?lang=hi`). That is a genuine equivalent page, unlike a US page that would still charge in ₹. VERIFIED (code).
  2. KEYWORD_RESEARCH.md and INTERNATIONAL_SEO_PLAN.md record Hindi and Hinglish autocomplete demand ("birthday surprise kaise de", "बर्थडे सरप्राइज कैसे दे", "husband / wife / boyfriend ko birthday surprise kaise de") and found no competitor with a Hindi interface. Those are earlier findings, reused here and not re-collected.
  3. It needs no new payment, currency or legal jurisdiction: INR, Razorpay, Indian law.
- **First Hindi pages (proposal):** `/hi/` (home equivalent) and one Hinglish how-to page, for example `/hi/birthday-surprise-kaise-de`, written by a fluent Hindi writer, not machine-translated. CTAs go to `/birthday?lang=hi` and `/demo?lang=hi`. Then hreflang between `/` and `/hi/` only.
- **Before publishing Hindi pages:**
  - code: front-matter `lang` and `alternates`, `<html lang>` per page, `og:locale hi_IN`, Devanagari font subsets;
  - Hindi FAQ facts taken from the same `{{tokens}}` (price, days);
  - Hindi versions of the legal summaries, or a clear note that the legal pages are in English.

  These code changes belong to other files and other tasks, and are NOT done here.

---

## 6. Prioritised action list

| # | Action | Owner | Label |
|---|---|---|---|
| 1 | Check in the Razorpay Dashboard (Account & Settings → International payments) whether international cards are **Active**, Pending or not activated. Record which methods (cards, wallets, PayPal) are enabled for foreign buyers. | Owner | OWNER ACTION REQUIRED |
| 2 | If active: make one test payment with a foreign card in **test mode** only, then add one honest FAQ line to `/pricing` ("cards issued outside India are accepted and charged in INR; your bank converts"). If not active: change nothing. The current pricing.html line is accurate. | Owner, then dev | OWNER ACTION REQUIRED |
| 3 | Do **not** add hreflang, country pages or non-INR prices now. Keep JSON-LD offers in INR only. | Dev | Decision (section 4) |
| 4 | Build the Hindi pair: `/hi/` and one Hinglish how-to page, with a fluent writer. Then the front-matter `lang`/`alternates` support and reciprocal hreflang `en-IN`/`hi-IN`/`x-default`. | Owner (writer), dev | OWNER ACTION REQUIRED (writer) |
| 5 | In Search Console, once verified, watch Performance → Countries monthly. Expand to a country only when it shows real product-query impressions. | Owner | OWNER ACTION REQUIRED |
| 6 | Run Keyword Planner with location set to US, UK, Canada and Australia separately for: "online birthday surprise", "birthday website", "digital birthday gift", "digital birthday card website", "personalised/personalized birthday website". This replaces the India-IP autocomplete bias with real ranges. | Owner (needs a Google Ads account) | OWNER ACTION REQUIRED |
| 7 | Before any Western market: local-currency price settings, an order currency that is not hard-coded, checkout display, an international phone field, and a provider or account that supports those currencies and wallets. | Dev plus owner (provider choice) | OWNER ACTION REQUIRED |
| 8 | Legal and tax review per target market (consumer digital-content rules, refunds, VAT/GST on digital services, UK GDPR consent). | Owner plus lawyer/accountant | OWNER ACTION REQUIRED |
| 9 | Pillar articles: keep "personalised" spelling; one natural mention of "personalized" where it fits; no international-payment claims. | Content agents | Recommendation |
| 10 | Don't target "digital birthday cards that everyone can sign", "personalized birthday song" or "birthday e cards free". The home FAQ says a gift "is made by one person, not signed by a group" (`content/pages/home.html:95`) and "You cannot upload your own song or video" (`home.html:18`). E-card searches lean free/template. | Content | VERIFIED (raw autocomplete plus home FAQ) |

---

## 7. Not done in this sprint (by 15:40 UTC)

- Source pages behind the search summaries (Worldpay, Airwallex, RBA, PayPal, Stripe, Sapling, Government of Canada) were **not opened in full** by the sprint agent. The independent verification below fetched them. Only the two Google Search Central pages and three Razorpay docs pages (international payments, international cards, PayPal) were fetched and quoted. Figures are quoted as the search tool summarised them and should be checked before public use.
- No Interac (Canada) evidence was found. US Apple Pay and PayPal transaction shares were not found in a reliable source.
- No per-country SERP checks (the WebSearch tool is US-only and not Google; one sample only). No DuckDuckGo fallback runs.
- No currency-display convention sources (for example "US$" vs "$" in Canada).
- No legal or tax research per market (needs professionals).
- No code changes: hreflang is deliberately not implemented, and Hindi page support belongs to other tasks.

## Independent verification (2026-12-04)

Method: a node script checked every country claim against `autocomplete-2026-12-04-intl.json` (40 requests) and batch 3 (29 non-India requests). All 19 cited third-party URLs were fetched with curl at about 15:35 UTC. 5 saved queries were re-run live at 15:38 UTC: in "birthday surprise maker", us "online birthday surprise", gb "digital birthday card", au "personalised birthday website" and ca "birthday surprise for girlfriend". All 5 matched the saved lists exactly, in order. All autocomplete data in this file comes from an Indian IP. A gl value shows observed wording, not demand in that country.

- "gl=gb/ca/au added …uk/…canada/…australia" was INCORRECT. "…uk" appeared under gb, ca and au, and "…australia" under gb and au. Corrected.
- "present" as a UK/AU/CA synonym was INCORRECT. The phrase appeared under every gl, including us and in. Removed from the UK row and reworded in the table.
- US payment shares (40%/32%/16%) were INCORRECT. Oberlo shows 37%/32%/19%. Corrected. The Statista claim that PayPal is the "most used" service was UNSUPPORTED (the fetched page does not say it). Removed.
- UK Worldpay credit 23% and debit 22% were UNSUPPORTED (not on the page). Removed. The page shows 46% direct card use, now quoted.
- The Canada Statista claim ("Worldpay data", "2022") was UNSUPPORTED. Replaced with what the page shows.
- "Indian English follows British spelling" was INCORRECT. Sapling shows India at 51/49. Corrected.
- The RBA and Government of Canada pages returned 403. Their claims are NOT TESTED and are labelled NOT VERIFIED.
- VERIFIED from fetched pages: Sapling (CA 90%, AU 91%, UK/AU/NZ -ise), UOC (US uses only -z, after following its redirect), Airwallex 48/26/20, ecommerceDB 82%, PayPal AU 64/29/20, Stripe AU methods, Stripe CA four in five, Worldpay 40% and 8%, all three Razorpay quotes, all Google Search Central quotes.
- Section 2.3 (one WebSearch SERP sample): no saved evidence file exists, and it was not re-run. NOT TESTED.
