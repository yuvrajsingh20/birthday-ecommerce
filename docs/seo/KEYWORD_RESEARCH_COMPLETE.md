# Keyword research: complete (sprint, 4 December 2026)

This document extends [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md). It does not replace it. It reuses that file's batch 1 and 2 autocomplete evidence and adds a new batch 3. Each keyword's landing page is in [KEYWORD_TO_URL_MAPPING.md](KEYWORD_TO_URL_MAPPING.md).

## 1. Read this first: what the data can and cannot say

- **Autocomplete presence is not search volume, and search volume is not purchase demand.** A suggestion shows that people type the wording. It does not show how many people do, or that any of them would pay ₹149.
- **Search volume: NOT VERIFIED for every keyword.** This session had no access to Google Keyword Planner, Search Console, Ahrefs or Semrush. No volume, keyword difficulty, CPC or domain-authority number appears in this document, and none should be added without a named source and date.
- **Competition: NOT VERIFIED.** Where a row describes competition, it describes the *kinds* of pages seen in one WebSearch sample (a US-only tool, run on 2026-12-04). That is labelled "observed". It is not a ranking report: Google India results may differ.
- **The country split is mostly NOT VERIFIED.** Batch 3 ran 9 seeds with `gl=us`, `gb`, `ca` or `au`; it did not re-run those seeds with `gl=in`. Compared with batch 1's `gl=in` lists for the same seeds, they were almost identical (shared suggestions: 10/10 "online birthday surprise", 10/10 "birthday surprise for girlfriend", 7/10 "birthday website", 7/10 "digital birthday gift"). For example, `gl=us`, `gl=gb`, `gl=ca` and `gl=au` "birthday surprise for girlfriend" all returned "…in mumbai / delhi / bangalore / hyderabad". So the suggest endpoint localised to the requester's Indian IP, not to `gl`. This confirms what KEYWORD_RESEARCH.md found for `gl=us`. A few differences did show up: "digital birthday cards **canada**" appeared only under `gl=ca`, but "…**uk**" appeared under gb, ca and au, and "…**australia**" under gb and au. These were observed from an Indian IP; demand in those countries is NOT VERIFIED. Treat every international row as **India-IP data** until someone re-runs it from an IP in that country (see owner actions).

## 2. Sources and evidence

| ID | Source | URL / file | Accessed | What was observed | Label |
|---|---|---|---|---|---|
| B1 | Google autocomplete, 35 seeds × gl=in, us (earlier session) | `docs/seo/evidence/autocomplete-2026-12-04-batch1.json` | 2026-12-04 | See KEYWORD_RESEARCH.md | VERIFIED (presence only) |
| B2 | Google autocomplete, 22 seeds (earlier session) | `docs/seo/evidence/autocomplete-2026-12-04-batch2.json` | 2026-12-04 | See KEYWORD_RESEARCH.md | VERIFIED (presence only) |
| B3 | Google autocomplete, 53 new requests: 24 India seeds, plus 8 US, 7 GB, 7 CA and 7 AU seeds (`client=firefox`, `hl=en`, about 2 requests/s, 0 errors) | `docs/seo/evidence/autocomplete-2026-12-04-batch3.json` (query, gl, hl, UTC time, URL, suggestions) | 2026-12-04 15:27:04–15:27:41 UTC (per-request `utc` in file) | Raw suggestions per query | VERIFIED (presence only) |
| WS1 | WebSearch "online birthday surprise website maker" | Results incl. wix.com invitation maker, adobe.com/express birthday video, vidday.com, typito.com, renderforest.com, fiverr.com custom birthday website, framer.com template "Many Happy Returns", paperlesspost.com | 2026-12-04 | Mostly **video, card and invitation makers**. One template and one freelancer gig. No dedicated "surprise website" product in the sample. | Observed (one sample) |
| WS2 | WebSearch "personalized birthday website with photos and music" | framer.com templates (Birthday Wish, Birthday Times, Birthday Gift), github.com repo, several fiverr.com gigs, justmeantforyou.com/blog/birthday/birthday-website.php, nicepage.com builder, video makers (vimeo, canva, adobe, flexclip, veed) | 2026-12-04 | **Templates, DIY code, freelancers and video makers.** One competitor blog article on the topic. | Observed (one sample) |
| WS3 | WebSearch "digital birthday gift ideas" | dundle.com, vidday.com/post, fastcompany.com, aarp.org, idropnews.com, aol/yahoo lists, thankbox.com, giftsong.ai, surprises.gift/online-birthday-gift-ideas.html, vistaprint.com, tribute.co | 2026-12-04 | **Listicles** from publishers, gift-card sellers and gift-tool brands | Observed (one sample) |
| WS4 | WebSearch "how to make a birthday website for someone" | github.com repos, codepal.ai, framer.com, replit.com builder, nicepage.com, mobirise.com, wegic.ai, fiverr.com | 2026-12-04 | **DIY code, AI or no-code builders, templates** | Observed (one sample) |
| WS5 | WebSearch "virtual birthday cake you can blow out online" | dev.to post, many apps.apple.com candle apps, bdaycake.com, minted.com, paperlesspost.com, teambuilding.com | 2026-12-04 | **Single-purpose apps and a browser cake site** | Observed (one sample) |
| WS6 | WebSearch "birthday surprise for long distance girlfriend online" | momjunction.com, stylecraze.com, theknot.com, memento.com (incl. /blog/online-birthday-surprise-ideas), lastingthedistance.com, confettigifts.in, today.com | 2026-12-04 | **Idea listicles and gift guides.** One Indian gift shop. | Observed (one sample) |
| CA | Competitor notes (earlier session) | [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md), `evidence/competitor-notes-2026-12-04.txt` | 2026-12-04 | MailMyCard `/birthday-surprise-link`, OurMoments product page | Reused |

Product facts used for fit scoring (VERIFIED in the repo, `server/config.js`):

- price ₹149 (`PRICE_INR`, default 149)
- link valid `LINK_EXPIRY_DAYS` days, default 365
- 5 reasons, 8 photos
- letter of 10–500 characters

Also used: the home FAQ (`content/pages/home.html`), which says there is no custom song or video upload, the gift is sealed after payment, it works in English and Hindi, and no app or account is needed. The product has **no** reveal scheduling and **no** video upload, so any keyword that needs those features is scored low on fit.

## 3. Scoring method (disclosed)

`Score = Fit (0–3) + Commercial intent (0–3) + Wording evidence (0–2) + Page readiness (0–2)`. The maximum is 10.

- **Fit:**
  - 3: the query describes the product.
  - 2: the product is a strong answer.
  - 1: the product is a partial answer.
  - 0: no fit, for example a physical or city-based gift.
- **Commercial intent:** ESTIMATED from the modifiers in the query. "maker", "link", "website", "create" or a named recipient score high. "ideas" or "how to" score medium or low. "near me", "delivery" or a city score 0 for this product.
- **Wording evidence:**
  - 2: the wording appeared verbatim in autocomplete under 2 or more seeds, or in 2 or more batches.
  - 1: it appeared once.
  - 0: it was not observed.
- **Readiness:**
  - 2: an existing page answers the query.
  - 1: a pillar draft is in progress.
  - 0: a new page is needed.
- **Priority:**
  - **P1** = 8–10
  - **P2** = 6–7
  - **P3** = 5 or below

Search volume is deliberately **not** part of the score, because no verified volume data exists.

Column conventions in the tables below:

- **Vol** = search volume. Always NOT VERIFIED.
- **Comp** = competition, shown as observed SERP composition or NOT VERIFIED.
- **CI** = commercial intent (ESTIMATED).
- **Fun** = funnel stage: BOFU, MOFU or TOFU.
- **Label** applies to the *wording's existence*: VERIFIED = seen in autocomplete. Every other attribute in the row (volume, competition) stays NOT VERIFIED unless stated.

## 4. Transactional keywords (want to make or buy it now)

| Keyword | Country | Fun | Vol | Comp (observed) | CI | Landing page | Score → P | Evidence | Label |
|---|---|---|---|---|---|---|---|---|---|
| online birthday surprise | IN (also seen under us/gb/ca/au gl) | BOFU | NOT VERIFIED | Competitor product pages exist (CA) | High: describes the product | `/` | 3+3+2+2=10 → **P1** | B1, B3 | VERIFIED |
| online birthday surprise link / birthday surprise link | IN | BOFU | NOT VERIFIED | MailMyCard has a dedicated page (CA) | High: "link" is the delivery format | `/` | 10 → **P1** | B1, B2, B3 (`digital birthday surprise`, all 4 intl gl) | VERIFIED |
| online birthday surprise link free / birthday surprise link free | IN | BOFU | NOT VERIFIED | NOT VERIFIED | Medium: price-sensitive; answer with the free preview | `/` (FAQ "Is it free?") | 3+2+2+2=9 → **P1** | B1, B3 | VERIFIED |
| birthday surprise maker (free / online / website) / birthday surprise link maker | IN | BOFU | NOT VERIFIED | WS1: video, card and invitation makers dominate | High: "maker" | `/` | 3+3+2+2=10 → **P1** | B1 ("online birthday surprise maker"), B3 | VERIFIED |
| virtual birthday surprise (link / website / free) | IN | BOFU | NOT VERIFIED | NOT VERIFIED | High | `/` (secondary) | 3+3+2+1=9 → **P1** | B1, B3 | VERIFIED |
| digital birthday surprise (website / free) | IN | BOFU | NOT VERIFIED | NOT VERIFIED | High | `/` (secondary) | 3+3+1+2=9 → **P1** | B3 | VERIFIED |
| birthday surprise website (free / maker) | IN | BOFU | NOT VERIFIED | WS1/WS2: templates, GitHub, Fiverr | High | `/birthday-website` (secondary) | 3+3+2+2=10 → **P1** | B1, B3 | VERIFIED |
| birthday website maker (free) | IN | BOFU | NOT VERIFIED | WS4: builders (nicepage, mobirise, replit, wegic) | High | `/birthday-website` (secondary) | 3+3+2+2=10 → **P1** | B1, B3 (all gl) | VERIFIED |
| interactive birthday website (free / maker) / interactive birthday surprise | IN | BOFU | NOT VERIFIED | NOT VERIFIED | High | `/` (interactive surprise); `/birthday-website` (interactive website) | 3+2+2+2=9 → **P1** | B1, B3 | VERIFIED |
| create a personalized birthday website / personalized birthday wish website | US spelling (India IP) | BOFU | NOT VERIFIED | NOT VERIFIED | High | pillar 01 `/blog/personalised-birthday-website-guide` | 3+3+2+1=9 → **P1** | B1, B3 (us, ca) | VERIFIED |
| birthday surprise website for girlfriend / for boyfriend | IN | BOFU | NOT VERIFIED | WS2: Fiverr "romantic surprise website" gigs | High | `/birthday-surprise-for-girlfriend`, `/birthday-surprise-for-boyfriend` | 3+3+2+2=10 → **P1** | B1, B3 | VERIFIED |
| online birthday surprise for girlfriend / boyfriend / husband / best friend | IN | BOFU | NOT VERIFIED | WS6: listicles | High | girlfriend: pillar 03; others: relationship pages | 3+3+2+1/2 → **P1** | B3, B1 | VERIFIED |
| online birthday gift maker (free) / birthday gift maker (online / website) | IN | BOFU | NOT VERIFIED | NOT VERIFIED | Medium: "gift maker" also matches craft makers and physical makers ("near me") | `/` (secondary) | 2+2+2+2=8 → **P1** | B1, B3 | VERIFIED |
| digital birthday gift website | IN | BOFU | NOT VERIFIED | NOT VERIFIED | High | `/digital-birthday-gifts` | 3+3+2+2=10 → **P1** | B3 (all gl) | VERIFIED |
| long distance birthday gift website | IN | BOFU | NOT VERIFIED | NOT VERIFIED | High | pillar 04 | 3+3+1+1=8 → **P1** | B3 | VERIFIED |

## 5. Commercial investigation keywords (comparing options)

| Keyword | Country | Fun | Vol | Comp (observed) | CI | Landing page | Score → P | Evidence | Label |
|---|---|---|---|---|---|---|---|---|---|
| birthday website | IN | MOFU | NOT VERIFIED | WS2/WS4: templates, DIY code, builders, Fiverr | Medium: mixed DIY and buy | `/birthday-website` | 3+2+2+2=9 → **P1** | B1, B3 (all gl) | VERIFIED |
| personalised birthday website / personalized … / custom birthday website | IN; UK/AU spelling "personalised", US/CA "personalized" (both returned) | MOFU | NOT VERIFIED | WS2: Framer templates, Fiverr, a competitor blog | High | pillar 01 | 3+2+2+1=8 → **P1** | B1, B3 | VERIFIED |
| digital birthday gifts / digital birthday gift (for her / him / girlfriend / boyfriend) | IN | MOFU | NOT VERIFIED | WS3: publisher and brand listicles | Medium–high | `/digital-birthday-gifts` | 3+2+2+2=9 → **P1** | B1, B3 | VERIFIED |
| birthday surprise for girlfriend / boyfriend / best friend / husband / wife | IN | MOFU | NOT VERIFIED | WS6: listicles (girlfriend); city services implied by modifiers | Medium: many ideas are offline | the five relationship pages | 2+2+2+2=8 → **P1** | B1, B3 | VERIFIED |
| long distance birthday gift ideas / long distance birthday gifts (for him / her / boyfriend / girlfriend / husband) | IN | MOFU | NOT VERIFIED | WS6: listicles and gift guides | Medium | pillar 04 | 3+2+2+1=8 → **P1** | B3 | VERIFIED |
| birthday surprise for long distance boyfriend / girlfriend / husband / friend / relationship | IN | MOFU | NOT VERIFIED | WS6 | Medium | `/blog/long-distance-birthday-surprise-ideas` (with links out to the relationship pages) | 3+2+2+2=9 → **P1** | B2, B3 | VERIFIED |
| birthday website with photo(s) / birthday wish website with photo / birthday gift website with photos and qr code | IN | MOFU | NOT VERIFIED | WS2: templates and video makers | High | pillar 05 `/blog/birthday-website-with-photos-and-messages` | 3+2+2+1=8 → **P1** | B1 | VERIFIED |
| birthday website with music / with song | IN | MOFU | NOT VERIFIED | WS2 | Medium. The product has music but no custom song upload (home FAQ), so do not promise one. | pillar 05 (section) | 2+2+1+1=6 → **P2** | B1 (B3 "…photos and music" returned nothing) | VERIFIED (B1 only) |
| virtual birthday cake (with name and candles / cutting / website / free / with candles to blow out) / online birthday cake cutting (website) | IN | MOFU | NOT VERIFIED | WS5: candle-blowing apps, bdaycake.com | Low–medium: the cake is one scene of a paid surprise; many searchers want a free standalone toy | PROPOSED `/virtual-birthday-cake` | 2+1+2+0=5 → **P3** (strong wording evidence, weak fit; revisit) | B3 | VERIFIED |
| interactive birthday cake (free / code / github) | IN | MOFU/DIY | NOT VERIFIED | NOT VERIFIED | Low: DIY and toy intent | none (a section on the proposed cake page) | 2+1+1+0=4 → **P3** | B3 | VERIFIED |
| digital birthday cards (free / maker / animated / that everyone can sign / uk / canada / australia) | gl=us/gb/ca/au, observed from an Indian IP; demand in those countries NOT VERIFIED ("…canada" only under ca; "…uk" under gb/ca/au; "…australia" under gb/au) | MOFU | NOT VERIFIED | NOT VERIFIED; earlier session notes UK card retailers dominate e-cards | Medium: an adjacent category, not the same product | Not now; international phase | 1+2+2+0=5 → **P3** | B3 | VERIFIED |
| interactive birthday card(s) (online / maker / template) | US gl (India IP) | MOFU | NOT VERIFIED | NOT VERIFIED | Medium | Not now (international phase) | 2+2+1+0=5 → **P3** | B3 | VERIFIED |
| personalised birthday surprise / customized birthday surprise | IN | MOFU | NOT VERIFIED | NOT VERIFIED | Medium. Suggestions drift to physical "personalised birthday gift…". | `/` (secondary) | 2+2+1+2=7 → **P2** | B3 | VERIFIED |
| unique birthday gift ideas | IN | MOFU | NOT VERIFIED | NOT VERIFIED | Low–medium: mostly physical gifts | PROPOSED `/blog/unique-birthday-gift-ideas` | 1+2+1+0=4 → **P3** | B1 | VERIFIED |

## 6. Informational keywords

| Keyword | Country | Fun | Vol | Comp (observed) | CI | Landing page | Score → P | Evidence | Label |
|---|---|---|---|---|---|---|---|---|---|
| online birthday surprise ideas / digital birthday surprise ideas / virtual birthday surprise ideas (for boyfriend / best friend / girlfriend) | IN (also under all intl gl) | TOFU→MOFU | NOT VERIFIED | WS6: memento.com/blog/online-birthday-surprise-ideas exists | Medium | pillar 02 `/blog/online-birthday-surprise-ideas` | 3+2+2+1=8 → **P1** | B3 | VERIFIED |
| how to make a birthday website (for free / on canva / interactive / wish) | IN | TOFU | NOT VERIFIED | WS4: GitHub, AI builders, templates | Medium | pillar 01 (how-to section); `/birthday-website` keeps the comparison | 3+1+2+1=7 → **P2** | B1, B3 | VERIFIED |
| how to make birthday surprise website / how to make birthday gift website | IN | TOFU | NOT VERIFIED | WS4 | Medium | pillar 01 | 3+2+1+1=7 → **P2** | B3 | VERIFIED |
| how to surprise someone on their birthday (the "…online" form was a B3 seed and was not returned as a suggestion: NOT VERIFIED) / how to give birthday surprise online / how to surprise boyfriend on his birthday online | IN | TOFU | NOT VERIFIED | NOT VERIFIED | Medium | PROPOSED `/blog/how-to-surprise-someone-on-their-birthday-online` (already planned in KEYWORD_TO_PAGE_MAPPING.md) | 3+2+2+0=7 → **P2** | B1, B2, B3 | VERIFIED |
| online birthday gift ideas (reddit) / e birthday gift ideas / electronic birthday gift ideas | IN | TOFU | NOT VERIFIED | WS3: listicles (surprises.gift has a page with this exact title) | Medium | `/digital-birthday-gifts` (secondary) | 3+2+2+2=9 → **P1** | B1, B3 | VERIFIED |
| online birthday celebration ideas (for boyfriend) / virtual birthday celebration ideas (for work) | IN | TOFU | NOT VERIFIED | WS5: virtual-party guides (minted, teambuilding) | Low: group-party intent | pillar 02 (one section, not the primary keyword) | 2+1+2+1=6 → **P2** | B1, B3 | VERIFIED |
| long distance birthday surprise ideas | IN | TOFU | NOT VERIFIED | WS6 | Medium | `/blog/long-distance-birthday-surprise-ideas` | 3+2+2+2=9 → **P1** | B1, B2 | VERIFIED |
| midnight birthday surprise ideas | IN (Indian habit) | TOFU | NOT VERIFIED | NOT VERIFIED | Medium. The product can't schedule a reveal (manual send at midnight). | `/blog/midnight-birthday-surprise-ideas` | 2+2+2+2=8 → **P1** | B2 | VERIFIED |
| what to write in a birthday letter / birthday letter example | IN | TOFU | NOT VERIFIED | NOT VERIFIED | Low–medium | `/blog/what-to-write-in-a-birthday-letter` | 2+1+2+2=7 → **P2** | B1, B2, B3 | VERIFIED |
| reasons why i love you | IN | TOFU | NOT VERIFIED | NOT VERIFIED | Low–medium | `/blog/how-to-write-reasons-why-i-love-you` | 2+1+2+2=7 → **P2** | B2 | VERIFIED |
| birthday surprise website template (free) / github | IN | TOFU (DIY developers) | NOT VERIFIED | WS2/WS4: GitHub repos and templates dominate | Low | `/birthday-website` (honest DIY section only) | 2+0+2+2=6 → **P2** for the section, never the primary | B1, B3 | VERIFIED |
| birthday surprise kaise de / बर्थडे सरप्राइज कैसे दे / [x] ko birthday surprise kaise de | IN (Hindi/Hinglish) | TOFU | NOT VERIFIED | NOT VERIFIED | Medium | PROPOSED `/hi/…` (see INTERNATIONAL_SEO_PLAN.md) | 3+2+2+0=7 → **P2** | B2 | VERIFIED |

## 7. Navigational keywords

| Keyword | Country | Fun | Vol | Comp | CI | Landing page | P | Evidence | Label |
|---|---|---|---|---|---|---|---|---|---|
| mylifafa / my lifafa | All | BOFU | NOT VERIFIED | NOT VERIFIED. "Lifafa" is also a common Hindi word for envelope, so the brand may share a results page with unrelated uses. | High | `/` | P1 (brand defence) | None: not collected; check in Search Console after launch | NOT VERIFIED / OWNER ACTION REQUIRED |
| mylifafa price / pricing | All | BOFU | NOT VERIFIED | — | High | `/pricing` | P1 | None | NOT VERIFIED |
| mylifafa refund / cancellation | All | BOFU | NOT VERIFIED | — | Low | `/cancellation-and-refund-policy` | P2 | None | NOT VERIFIED |
| mylifafa contact / support | All | BOFU | NOT VERIFIED | — | Low | `/contact` | P2 | None | NOT VERIFIED |
| mylifafa demo / example | All | MOFU | NOT VERIFIED | — | Medium | `/demo` (noindex): brand searches land on `/`, which links to the demo | P3 | None | NOT VERIFIED |
| Competitor brand terms (ourmoments, mailmycard) | IN | — | NOT VERIFIED | — | — | Not targeted (no comparison pages without verified facts) | — | CA | NOT APPLICABLE |

## 8. Deliberately excluded (scored Fit 0)

These are excluded because the product can't serve the intent. Pages written for them would mislead the reader.

- City modifiers: "birthday surprise for girlfriend in mumbai / delhi / bangalore / hyderabad" (B1, B3).
- "birthday gift maker near me" (B3).
- "online birthday cake order / delivery" (B3).
- "online birthday surprise delivery" (B3).
- "online birthday gift for kids" (B3).
- "how to get birthday gift on sephora / ulta website" (B3).
- "digital birthday gift card(s)" (B3). Gift cards are a different product.
- "digital surprise birthday invitations" (B3). This is invitation intent.

## 9. International: equivalents and spelling (India-IP caveat applies)

| Seed tested | gl | Notable verbatim suggestions (B3) | Takeaway | Label |
|---|---|---|---|---|
| personalized birthday website | us, ca | "…free", "custom birthday website", "personalized birthday wish website", "create a personalized birthday website" | US/CA spelling returns a product-intent tail | VERIFIED (presence, India IP) |
| personalised birthday website | gb, au | "…free", "custom birthday website", "personalised birthday wishes website", "personalised birthday ideas" | UK/AU spelling also returns a tail, but a shorter one | VERIFIED (presence, India IP) |
| online birthday surprise | us, gb, ca, au | Same 10 suggestions in all four, including "online birthday surprise delivery" | Not localised. Do not infer country demand from it. | NOT VERIFIED (per country) |
| digital birthday card | us, gb, ca, au | "…that everyone can sign", "…uk" (gb, ca, au), "…canada" (ca), "…australia" (gb, au) | Group e-card wording was observed under all four gl values from an Indian IP; demand abroad NOT VERIFIED | VERIFIED (presence, India IP) |
| interactive birthday card | us | "…online", "…maker", "…template", "…free download" | A possible "card" framing for the US later (observed with gl=us from an Indian IP; US demand NOT VERIFIED) | VERIFIED (presence, India IP) |

Spelling recommendation (ESTIMATED):

- Sapling's usage table (sapling.ai/usage/personalized-vs-personalised, fetched 2026-12-04) shows India split almost evenly: 51% "personalized", 49% "personalised". Neither spelling dominates in India. Keep the brand's existing "personalised" as a style choice, and use "personalized" once naturally in the body or FAQ.
- US or Canada pages, if built later, should use "personalized".
- Do not create duplicate pages that differ only in spelling.

## 10. Best initial 20 target keywords

1. **online birthday surprise** (`/`): describes the product exactly, and appears in B1 and B3 under every gl tested.
2. **birthday surprise link / online birthday surprise link** (`/`): the delivery format is in the query, and a competitor built a page for it.
3. **birthday surprise maker / online birthday surprise maker** (`/`): "maker" is tool intent that converts in the builder.
4. **virtual birthday surprise (link)** (`/`, secondary): a synonym with its own "link / website / free" tail.
5. **birthday website** (`/birthday-website`): the head term for the category. The page answers both the DIY and the buy intent.
6. **birthday website maker** (`/birthday-website`): explicit tool intent. The observed results are generic builders, not dedicated products.
7. **birthday surprise website (for girlfriend)** (`/birthday-website`, and the girlfriend page for the variant): seen verbatim with "maker", "free" and the recipient modifiers.
8. **digital birthday gifts** (`/digital-birthday-gifts`): a category comparison where MyLifafa is one honest option.
9. **online birthday gift ideas** (`/digital-birthday-gifts`, secondary): the observed results are listicles that a comparison table can beat.
10. **birthday surprise for girlfriend** (relationship page): the strongest relationship tail in B1 and B3.
11. **birthday surprise for boyfriend**: same reasoning, with "website" and "online" modifiers.
12. **birthday surprise for husband**: married-couple intent, with "long distance" and "at home" modifiers.
13. **birthday surprise for wife**: same reasoning.
14. **birthday surprise for best friend**: friendship intent, with "online ideas for best friend" observed.
15. **online birthday surprise ideas** (pillar 02): the ideas intent, kept separate from the product page.
16. **online birthday surprise for girlfriend** (pillar 03): seen verbatim under "online birthday surprise for". It is the digital-only angle of the girlfriend page.
17. **long distance birthday gift ideas** (pillar 04): a fresh B3 tail that includes "long distance birthday gift website".
18. **personalised birthday website** (pillar 01): returned with both spellings, plus "create a personalized birthday website".
19. **birthday website with photos** (pillar 05): the plural "birthday website with photos" was a B1 seed and was NOT returned as a suggestion; the singular "birthday website with photo" and "birthday wish website with photo" were (B1). Photos are a core feature (up to 8 photos).
20. **long distance birthday surprise ideas** (existing post): an established page; the wording was observed in B1 and B2.

## 11. Owner actions (OWNER ACTION REQUIRED)

1. **Get volume ranges.** Open Google Keyword Planner (Google Ads account, location India, then US/UK/CA/AU) and pull ranges for the 20 targets above. Record each with its source and date in a new column. Until then, volume stays NOT VERIFIED.
2. **Collect real query data.** Four to six weeks after launch, export Search Console queries. Compare them with these tables, and promote or demote keywords by real impressions and clicks.
3. **Re-collect country data.** Re-run batch 3's international seeds from a non-Indian IP (VPN or cloud host in each country) to get country-true autocomplete.
4. **Check the brand results page.** Search "mylifafa" and "my lifafa" once the domain is live. "Lifafa" is a common word, so the brand needs its own check.

## 12. Not done in this sprint

- No SERP sample was taken from Google India itself: WebSearch is US-only. Competition columns are therefore observed composition, not rankings.
- Hindi and Hinglish autocomplete was not extended beyond batch 2.
- "birthday memory website" and "birthday memories website" returned **no suggestions** in B3. Treat "online birthday memory website" as unproven wording and do not target it as a primary keyword.
- "birthday website with photos and music" also returned no suggestions in B3.
- Parallel agents saved `evidence/autocomplete-2026-12-04-intl.json` (international seeds) and `evidence/autocomplete-2026-12-04-briefs.json` (brief seeds, e.g. "birthday surprise for dad") during this sprint. They are **not yet merged** into the tables above. Cross-check them in the next pass, especially for family keywords.
- The brand query ("mylifafa") was not sampled in autocomplete.

## Independent verification (2026-12-04)

Method: node script parsed all 47 keyword rows in sections 4-7 (149 expanded phrases) and matched each against the cited evidence JSON (B1, B2, B3, plus intl and briefs files). 5 saved queries were re-run live at 15:38 UTC (same seed and gl); all 5 matched the saved lists exactly, in order. No volume, KD, CPC or competition number appears in this file.

- Section 1: "Batch 3 repeated the same seeds ... almost identical to gl=in" was INCORRECT as worded. B3 never ran those seeds with gl=in. Reworded, using the B1 gl=in comparison.
- Section 1: "…uk / …canada / …australia appeared only under the matching gl" was INCORRECT. Only "…canada" was gl-exclusive. Corrected here and in the section 5 country column.
- "online birthday gift maker website" was UNSUPPORTED (only "birthday gift maker website" was returned). Row reworded.
- "birthday surprise for long distance wife" was UNSUPPORTED (not in B2 or B3). Removed.
- "birthday surprise website code" was UNSUPPORTED. Removed.
- "how to surprise someone on their birthday online" was UNSUPPORTED as wording (seed only). Labelled.
- Best-20 item 19: "birthday website with photos" (plural) was UNSUPPORTED as verbatim wording. Labelled. All other 19 best-20 items are in the tables.
- Best-20 items 1 and 20: "every batch" was UNSUPPORTED. Reworded to the batches that show it.
- Section 9: "Indian English follows British spelling" was INCORRECT. Sapling shows India at 51/49 personalized/personalised. Corrected.
- Section 9: country-demand wording was UNSUPPORTED given the Indian IP. Reworded as gl-observed.
- WS1 to WS6 (WebSearch samples behind the "Comp (observed)" column): no saved evidence file exists, and they were not re-run. NOT TESTED. Treat that column as unverified observation.
