# Keyword research

Researched 4 December 2026 for the Indian market first.

## Method, and what this data can and cannot tell you

- **Source:** Google autocomplete, collected through the public suggest endpoint (`client=firefox`, `hl=en`) for 57 seed phrases. Each seed was queried with `gl=in` and with `gl=us`. The raw responses are in `evidence/autocomplete-2026-12-04-batch{1,2}.json`.
- **What autocomplete shows:** a phrase appears in autocomplete only when enough people search for it, and the order loosely reflects popularity. That makes it good evidence that a query has *some* real demand and of how people word it.
- **What it cannot show:** search volume, difficulty, or cost per click.
- **Location:** results for `gl=in` and `gl=us` were almost identical. This suggests the suggestions were localised to the requester's Indian IP address rather than the `gl` parameter, so treat all of them as India-leaning.
- **SERP observations:** these come from the competitor research ([COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md)). It used a US-based search tool, so Google India result pages may differ.
- **No volume or difficulty numbers.** No keyword tool with verified data (Google Keyword Planner, Search Console, a paid tool) was available. Every volume and difficulty cell below says **unverified**. Do not replace those cells with guesses. Fill them from:
  1. Google Keyword Planner, with location set to India. This needs a Google Ads account; ranges are free.
  2. Search Console, once the site is live: real impressions for the queries you already appear for. This is the most reliable source.
  3. A paid tool, if you buy one later.
- **Priority:** P1 means build now, P2 means build next, P3 means later. Priority is based on:
  - how well the product answers the intent;
  - commercial intent;
  - evidence that the wording is in demand (it appears in autocomplete, often under several seeds);
  - whether competitors already target it.

## Clusters

### A. Product: "online birthday surprise", "birthday surprise link"

| Keyword (verbatim autocomplete) | Intent | Conversion intent | Recommended page | Priority |
|---|---|---|---|---|
| online birthday surprise | Commercial | High | `/` | P1 |
| online birthday surprise link / birthday surprise link | Commercial | High | `/` | P1 |
| birthday surprise link free / online birthday surprise link free / …free | Commercial, price-sensitive | Medium | `/` (FAQ "Is it free?") | P1 |
| online birthday surprise website / interactive birthday surprise website | Commercial | High | `/`, `/birthday-website` | P1 |
| online birthday surprise maker / birthday surprise link maker / …generator | Commercial | High | `/` | P1 |
| birthday surprise link with name / birthday wish with name and photo | Commercial | Medium | `/` | P2 |
| virtual birthday surprise (link / website / free) | Commercial | High | `/`, `/digital-birthday-gifts` | P2 |
| happy birthday surprise link for whatsapp (free) | Commercial | High | `/` (WhatsApp sending is covered) | P2 |
| interactive birthday surprise | Commercial | High | `/` | P2 |

Volume and difficulty: **unverified** for every row. This is where competitors are most active: MailMyCard has `/birthday-surprise-link`, and OurMoments has a product page.

### B. Birthday website

| Keyword | Intent | Conversion | Page | Priority |
|---|---|---|---|---|
| birthday website | Mixed (commercial and DIY) | Medium | `/birthday-website` | P1 |
| birthday website maker (free) | Commercial | High | `/birthday-website` | P1 |
| birthday website for girlfriend / boyfriend / best friend / friend / sister | Commercial | High | Relationship pages, with links from `/birthday-website` | P1 |
| how to create a birthday website (for free) / how to make a website for someone's birthday / how to make birthday surprise website | Informational, DIY | Medium | `/birthday-website` (compares DIY, builders and makers) | P1 |
| birthday website template(s) (free) / github / source code | DIY (developers) | Low | `/birthday-website` (honest DIY section) | P3 |
| birthday website with photo(s) / with music / with song | Commercial | High | `/birthday-website` | P2 |
| happy birthday website (maker / animation / link) | Commercial | Medium | `/birthday-website` | P2 |
| birthday wishes website (free / with name / link) | Commercial | Medium | `/birthday-website` | P2 |
| personalised / personalized / custom birthday website | Commercial | High | `/birthday-website` | P2 |
| birthday gift website with photos and qr code | Commercial | Medium | `/birthday-website` (QR FAQ) | P3 |

### C. Relationships (strongest commercial modifiers)

Every relationship seed returned a long tail.

| Keyword | Notable modifiers in autocomplete | Page | Priority |
|---|---|---|---|
| birthday surprise for girlfriend | long distance, online, in mumbai / delhi / bangalore / hyderabad | `/birthday-surprise-for-girlfriend` | P1 |
| birthday surprise for boyfriend | ideas, long distance, ldr, website, online, in room | `/birthday-surprise-for-boyfriend` | P1 |
| birthday surprise for best friend | ideas, quotes | `/birthday-surprise-for-best-friend` | P1 |
| birthday surprise for husband | at home, caption, near me, ideas, quotes, in car, in hotel, long distance | `/birthday-surprise-for-husband` | P1 |
| birthday surprise for wife | at home, near me, ideas, quotes, in [city], restaurant | `/birthday-surprise-for-wife` | P1 |
| birthday surprise for sister / mom / daughter / kids / friend | ideas, caption, quotes | Not built yet (see the doorway note below) | P2 |
| \[x\] ko birthday surprise kaise de (husband, wife, pati, boyfriend) / बर्थडे सरप्राइज कैसे दे | Hindi and Hinglish "how to" | Future Hindi pages ([INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md)) | P2 |

City modifiers ("…in mumbai") signal intent to buy physical decoration services. They are **not** a fit for a digital product. Do not make city pages: they would be doorway pages.

### D. Digital and online gifts

| Keyword | Intent | Page | Priority |
|---|---|---|---|
| digital birthday gift(s) / ideas / for her / for him / for girlfriend / for boyfriend | Commercial and informational | `/digital-birthday-gifts` | P1 |
| online birthday gift ideas / virtual birthday gift ideas | Informational | `/digital-birthday-gifts` | P1 |
| digital gift for gf / bf / best friend / wife / birthday | Commercial | `/digital-birthday-gifts` and relationship pages | P2 |
| online birthday gift maker (free) | Commercial | `/` | P2 |
| last minute birthday gifts / ideas / for friend / for her | Commercial | `/digital-birthday-gifts` (decision guide) | P2 |
| birthday gift under 200 (rupees) | Commercial, price-led | `/digital-birthday-gifts` (FAQ) | P2 |
| online birthday gift (delivery / same day delivery) | Physical delivery | Not a fit | — |

### E. Informational (blog)

| Keyword | Intent | Page | Priority |
|---|---|---|---|
| what to write in a birthday letter / for your best friend / boyfriend; birthday letter for [relation] | Informational | `/blog/what-to-write-in-a-birthday-letter` | P1 |
| long distance birthday surprise ideas / for him / her / husband / girlfriend / boyfriend; birthday gift for long distance relationship | Informational | `/blog/long-distance-birthday-surprise-ideas` | P1 |
| reasons why i love you / jar / gift / cards / boyfriend / best friend / a to z | Informational | `/blog/how-to-write-reasons-why-i-love-you` | P1 |
| midnight birthday surprise / ideas / for husband / for boyfriend; birthday surprise at midnight | Informational (very Indian) | `/blog/midnight-birthday-surprise-ideas` | P1 |
| how to surprise someone on their birthday (long distance / online) | Informational | Future article | P2 |
| how to wish birthday (in different / unique ways) / to friend / sister / girlfriend | Informational | Future article | P2 |
| unique birthday gift ideas (for best friend / husband / her / him) | Commercial research | Future article | P2 |
| online birthday celebration (ideas / website / for boyfriend) | Mixed (virtual parties) | Future article | P3 |
| e card birthday (free / online / wishes) | Commercial (UK card retailers dominate) | Not targeted | — |
| birthday party website (rsvp / template) | Event invitations | Not a fit | — |

## Long-tail phrases with strong purchase intent

These are the closest wordings to "I want to buy exactly this", all seen verbatim in autocomplete:

- birthday surprise website for girlfriend
- birthday surprise website for boyfriend
- online birthday surprise for girlfriend
- online birthday surprise for boyfriend
- birthday surprise link for girlfriend / for boyfriend / for best friend / for love
- birthday surprise link maker / birthday surprise link generator
- online birthday surprise maker / online birthday gift maker
- personalized birthday wish website
- create a personalized birthday website
- birthday website maker
- interactive birthday surprise website
- digital birthday gift website

## Target audience notes (India first)

- **Senders:** people in relationships, best friends, and adult children or siblings, often living in another city for work or study (the long-distance and LDR modifiers are frequent).
- **Price sensitivity:** "free" appears under almost every product seed. Pages must state plainly what is free (building and preview) and what is paid (the link). That clarity is also the honest answer for AEO.
- **Midnight:** the 12 AM birthday wish is a strong cultural habit ("midnight birthday surprise" has its own long tail). The product cannot schedule a reveal, so the content says so and suggests sending at midnight by hand.
- **Language:** Hinglish and Hindi queries exist ("birthday surprise kaise de", "बर्थडे सरप्राइज कैसे दे"), and no competitor checked has a Hindi interface.

## Next steps

1. When the domain is live, add the site to Search Console. After four to six weeks, export queries and compare them with this list.
2. Fill in the volume ranges from Keyword Planner (India) and record them here with the date and source.
3. Re-run the autocomplete collection quarterly (the script is described in [CONTENT_STRATEGY.md](CONTENT_STRATEGY.md)) to catch new phrasings.
