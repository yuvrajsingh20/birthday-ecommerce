# AEO: answer engine optimisation

The aim is for the site to answer the questions buyers ask, plainly enough that search features and AI answers can quote it accurately, and so that a person gets the answer in the first lines of a page. Nothing here guarantees a featured snippet, rich result or AI citation.

## 1. Answer architecture

| Pattern | Where | Why |
|---|---|---|
| **Short answer box** (`<div class="tldr">`) at the top: 2–4 sentences that answer the page's main question directly | Every landing page and article | The answer comes first and can be quoted without the rest of the page |
| **Visible FAQ** (`faqs` in front matter, rendered with `<details>`, questions as `<h3>`) | Home and every landing page | Real buyer questions, answered accurately. Each page's set is unique (the duplicate tests cover it). |
| **Step-by-step** (`<!--@steps-->`, ordered list) | Home, `/birthday-website`, `/digital-birthday-gifts` | "How does it work" and "how to make a birthday website" |
| **Comparison tables** | `/birthday-website` (code vs builder vs maker), `/digital-birthday-gifts` (12 options) | Answers "which should I use" |
| **Examples** | Relationship pages (reasons, letter openings), letter and reasons articles | Original, quotable, useful |
| **Descriptive internal links** | Throughout | Connects each question to the page that answers it in depth |

## 2. Question inventory

| Question | Answered on | Answer (must stay true) |
|---|---|---|
| How do I create a birthday website? | `/birthday-website` (short answer, comparison, steps) | Three routes. Ours takes a few minutes. |
| How can I surprise my girlfriend online? | `/birthday-surprise-for-girlfriend` | Ideas, plus the online surprise and how to send it at 12 |
| How can I surprise my boyfriend / best friend / husband / wife? | Matching relationship page | Relationship-specific ideas |
| What is a unique digital birthday gift? | `/digital-birthday-gifts` | 12 options with pros and cons |
| Can I create a birthday website with photos? | `/birthday-website`, home | Yes: up to {{photos}} photos with captions |
| How can I send a personalised birthday surprise? | Home ("How it works") | Build, preview, pay, share the link and tell them the PIN |
| How do online birthday surprises work? | Home FAQ | As above, from the recipient's side |
| **Can I create a birthday website for free?** | `/birthday-website` FAQ, home FAQ "Is it free?" | **Building and preview: free. The link: ₹{{price}}, once. No free link.** Free DIY routes are described honestly. |
| What makes a digital birthday gift special? | `/digital-birthday-gifts` ("Making any digital gift feel personal"), home ("Why a link…") | Specific words, timing, pairing |
| Can it open at midnight? | Home FAQ and relationship pages | It can't be scheduled. Send it at 12 yourself. |
| Can I add my own song / video / voice note? | Home FAQ, girlfriend FAQ, `/birthday-website` FAQ | No. The music is built in. |
| How long does it last? Is it private? | Home FAQ, privacy block | {{linkLife}}, then the link closes and the photos and messages are deleted. PIN, noindex, no names in previews. |
| What to write in a birthday letter? | Article | Four-part structure, template, examples |
| How to write reasons why I love you? | Article | Rules plus 30 examples |

**Free vs paid wording rule:** never write "free birthday website" or "free surprise" about the product. Always use "free to build and preview" and "₹{{price}} for the link".

## 3. Structured data

What we added and why:

| Type | Added | Reason |
|---|---|---|
| Organization | Yes, home only | Name, URL, logo (512×512 PNG), description. Email, contact point and `sameAs` only when configured. **No address, founder, founding date or ratings**: those would be invented. |
| WebSite | Yes, home | Site name for search results (`name`, `url`, `publisher`, `inLanguage`) |
| WebApplication with Offer | Yes, home | Accurate type for a browser app. The offer price comes from `PRICE_INR` (INR) and is visible on the page. **No `aggregateRating` or `review`**, so it is not eligible for Google's software-app rich result: that requires ratings or reviews, and we have none to show. That is fine. |
| WebPage / AboutPage / ContactPage / CollectionPage | Every page | Ties each URL to the site and its breadcrumb |
| BreadcrumbList | Every page except home | Matches the visible breadcrumb. Absolute URLs. |
| Article | Blog posts | Headline, dates, image, publisher. The author is the organisation until real author pages exist ([BLOG_PUBLISHING_GUIDELINES.md](BLOG_PUBLISHING_GUIDELINES.md)). |
| FAQPage | **No** | Google stopped showing FAQ rich results on 7 May 2026 and removed the documentation in June 2026. The Q&A stays as visible HTML, which every crawler can read. |
| HowTo | **No** | HowTo rich results were removed in September 2023 |
| Product / Merchant listing | **No** | Merchant listings target shoppable physical products with shipping and returns. WebApplication with an Offer describes this product better. Revisit if Google documents digital goods. |
| Review / AggregateRating | **No** | No real reviews yet. Never add them before they exist and are shown on the page. |

Sources for each decision are in `evidence/official-docs-facts-2026-12-04.txt`.

**Validation:**

- `tests/seo.mjs` parses every JSON-LD block, checks the expected nodes, absolute breadcrumb URLs and offer currency, and rejects ratings and reviews.
- Before launch, also run the live URLs through Google's Rich Results Test (https://search.google.com/test/rich-results) and the Schema Markup Validator (https://validator.schema.org). Both need a public URL, so they couldn't be run locally.

## 4. Keeping answers accurate

- Prices, days and limits come from config tokens (`{{price}}`, `{{linkLife}}`, `{{photos}}`, `{{reasons}}`, `{{letterMax}}`), so they can't drift from the product.
- When the product changes (for example, scheduling or your own music are added), update:
  - the FAQs that say "no", which you can find with `grep -rn "can't be scheduled\|own song" content/`;
  - the brief facts in `server/site/seo.js` (`llmsTxt`, `brandDescription`).
- If `OG_SHOW_RECIPIENT_NAME` is ever turned on, edit the pages that say link previews show no names (`grep -rn "preview shows no" content/ server/site/`).
