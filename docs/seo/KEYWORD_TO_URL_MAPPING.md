# Keyword to URL mapping (sprint, 4 December 2026)

This file supersedes the "Live pages" table in [KEYWORD_TO_PAGE_MAPPING.md](KEYWORD_TO_PAGE_MAPPING.md). That file's internal linking rules, its "deliberately not targeted" list and its planned family pages still apply.

Evidence and scores are in [KEYWORD_RESEARCH_COMPLETE.md](KEYWORD_RESEARCH_COMPLETE.md): B1–B3 are autocomplete batches, WS1–WS6 are WebSearch samples. Search volume is NOT VERIFIED for every row.

**Rule: exactly one primary keyword per URL, and no two URLs share a primary keyword.** A secondary keyword may be *mentioned* elsewhere, but only the URL listed here should be optimised for it (title, H1, meta description, FAQ).

## 1. Indexable pages: existing

| URL | Primary keyword (unique) | Secondary keywords | Intent | P |
|---|---|---|---|---|
| `/` | online birthday surprise | online birthday surprise link, birthday surprise link (free), birthday surprise maker, online birthday surprise maker, virtual birthday surprise (link), digital birthday surprise (website), interactive birthday surprise, personalised birthday surprise, online birthday gift maker, mylifafa (brand) | Transactional | P1 |
| `/birthday-website` | birthday website | birthday website maker (free), birthday surprise website (maker / free), interactive birthday website, online birthday website, birthday website templates / github (honest DIY section only) | Commercial: compare DIY, builder or maker, then buy | P1 |
| `/digital-birthday-gifts` | digital birthday gifts | digital birthday gift ideas, digital birthday gift website, digital birthday gifts for her / him, online birthday gift ideas, e birthday gift ideas, virtual birthday gift ideas | Commercial investigation: *things to give* | P1 |
| `/birthday-surprise-for-girlfriend` | birthday surprise for girlfriend | birthday surprise website for girlfriend, birthday website for girlfriend, birthday surprise link for girlfriend, birthday surprise for girlfriend long distance (short section linking out) | Commercial: all ideas, online and offline, plus the product | P1 |
| `/birthday-surprise-for-boyfriend` | birthday surprise for boyfriend | birthday surprise website for boyfriend, online birthday surprise for boyfriend, birthday surprise for boyfriend ideas | Same | P1 |
| `/birthday-surprise-for-best-friend` | birthday surprise for best friend | online birthday surprise for best friend, online birthday surprise ideas for best friend, birthday surprise link for best friend | Same | P1 |
| `/birthday-surprise-for-husband` | birthday surprise for husband | online birthday surprise for husband, birthday surprise for husband at home, personalized birthday surprise for husband | Same | P1 |
| `/birthday-surprise-for-wife` | birthday surprise for wife | birthday surprise for wife at home, online birthday gift for wife | Same | P1 |
| `/pricing` | mylifafa price | birthday surprise link price, ₹149 birthday surprise (brand and price wordings NOT VERIFIED: never sampled) | Navigational / transactional | P1 |
| `/about` | about mylifafa | who makes mylifafa | Navigational (trust, E-E-A-T) | P2 |
| `/contact` | mylifafa contact | mylifafa support | Navigational | P2 |
| `/blog` | (hub; no keyword of its own) birthday surprise guides | — | Navigational hub. Do **not** optimise it for "birthday surprise ideas"; pillar 02 owns the online variant. | — |
| `/blog/what-to-write-in-a-birthday-letter` | what to write in a birthday letter | birthday letter for [relation], birthday letter example, birthday letter format | Informational | P2 |
| `/blog/long-distance-birthday-surprise-ideas` | long distance birthday surprise ideas | birthday surprise for long distance boyfriend / girlfriend / husband / friend, birthday ideas for him long distance | Informational: *things to do across the distance* | P1 |
| `/blog/how-to-write-reasons-why-i-love-you` | reasons why i love you | reasons why i love you jar / for him / boyfriend / best friend | Informational | P2 |
| `/blog/midnight-birthday-surprise-ideas` | midnight birthday surprise ideas | birthday surprise at midnight, midnight birthday surprise for husband / boyfriend | Informational | P1 |
| Legal: `/terms-and-conditions`, `/privacy-policy`, `/cancellation-and-refund-policy`, `/shipping-and-delivery-policy` | mylifafa terms / privacy policy / refund policy / delivery policy (one each) | — | Navigational | P3 |

Not indexable, so no keyword is assigned:

- `/birthday` (the builder) and `/demo` (`noindex, follow`).
- `/g/…`, `/m/…`, `/u/…` and `/api/…` (private).

## 2. Pillar drafts (`status: draft`)

| URL | Primary keyword (unique) | Secondary keywords | Intent | P |
|---|---|---|---|---|
| 01 `/blog/personalised-birthday-website-guide` | personalised birthday website | personalized birthday website (US spelling, mentioned once), custom birthday website, create a personalized birthday website, personalized birthday wish website, how to make a birthday website, how to make birthday surprise website | Informational-commercial **guide**: how to plan and personalise one, step by step | P1 |
| 02 `/blog/online-birthday-surprise-ideas` | online birthday surprise ideas | digital birthday surprise ideas, virtual birthday surprise ideas (for boyfriend / best friend), online birthday celebration ideas (one section) | Informational: *things to do* online | P1 |
| 03 `/blog/digital-birthday-surprise-for-girlfriend` | online birthday surprise for girlfriend | digital birthday surprise for girlfriend (wording NOT VERIFIED: not in any autocomplete batch), digital birthday gift for girlfriend, birthday surprise website for girlfriend free (FAQ only) | Informational-commercial: **digital-only** ideas for her | P1 |
| 04 `/blog/digital-birthday-gifts-long-distance` | long distance birthday gift ideas | long distance birthday gifts (for him / her / boyfriend / girlfriend / husband), long distance birthday gift website, birthday gift for long distance relationship | Commercial investigation: *things to give* across the distance | P1 |
| 05 `/blog/birthday-website-with-photos-and-messages` | birthday website with photos (plural was a B1 seed only; "birthday website with photo" was returned) | birthday wish website with photo, birthday website with messages (wording NOT VERIFIED), birthday website letter, birthday website with music (honest: built-in music, no custom upload) | Informational: *what to put on it* (photo choice, captions, messages) | P1 |

## 3. Cannibalisation risks and the intent split that avoids each

| Risk | Pages | Level | Intent split | Enforcement |
|---|---|---|---|---|
| A | Pillar 01 and pillar 05 vs `/birthday-website` | **High** | `/birthday-website` owns the head term "birthday website" and the *tool or maker* choice (code vs builder vs MyLifafa, price, CTA). Pillar 01 owns *how to plan and personalise* one ("personalised …"). Pillar 05 owns *the content*: which photos, captions and messages. | Neither pillar uses "birthday website" alone in its title or H1. Both link to `/birthday-website` with the anchor "birthday website maker". Remove "how to create a birthday website" and "personalised birthday website" from `/birthday-website`'s secondary list (moved to pillar 01) and "with photos" (moved to pillar 05). |
| B | Pillar 01 vs pillar 05 | Medium | 01 is planning and personalisation; 05 is photos and messages. | Pillar 01 links to pillar 05 for "what to write". Pillar 05 does not cover "how to make" steps. |
| C | Pillar 03 vs `/birthday-surprise-for-girlfriend` | **High** | The landing page covers *all* surprise ideas for her (online and offline) and sells the product. Pillar 03 covers *only digital or online* surprises when you can't be there in person. | The landing page drops "online birthday surprise for girlfriend" from its secondary keywords and links to pillar 03 from its online section. Pillar 03's title must contain "online" or "digital". **If pillar 03 can't be made distinct**, merge it into the landing page and 301 the slug (OWNER DECISION). |
| D | Pillar 04 vs `/blog/long-distance-birthday-surprise-ideas` | **High** | The existing post covers *surprises to do* on the day across the distance (calls, timing, deliveries, plans). Pillar 04 covers *gifts to give*, mainly digital. | Move "birthday gift for long distance relationship" from the existing post to pillar 04. The two articles cross-link with distinct anchors ("long-distance surprise ideas" vs "long-distance gift ideas"). |
| E | Pillar 02 vs `/digital-birthday-gifts` | **High** | `/digital-birthday-gifts` covers *things to give* (gift types, comparison table, prices). Pillar 02 covers *things to do* (online surprise ideas and activities). | Pillar 02 must not be a gift list. It mentions gifts in one line that links to `/digital-birthday-gifts`. `/digital-birthday-gifts` keeps "online birthday gift ideas". |
| F | Pillar 02 vs `/` | Medium | `/` owns "online birthday surprise" (the product). Pillar 02 owns "…ideas" (a list, with MyLifafa as one idea). | Pillar 02's H1 must include "ideas". It links to `/` with the anchor "make an online birthday surprise". |
| G | Pillar 04 vs `/digital-birthday-gifts` | Medium | Pillar 04 is limited to the long-distance qualifier. | Pillar 04 links to `/digital-birthday-gifts` for the general list. |
| H | Pillar 03 vs pillar 02 | Low–medium | 02 covers everyone; 03 covers a girlfriend only. | Pillar 02 links to pillar 03 in its girlfriend line. |

## 4. Proposed new URLs for unmapped P1/P2 keywords (PROPOSED: build only with distinct content)

| PROPOSED URL | Primary keyword | P | Condition |
|---|---|---|---|
| `/blog/how-to-surprise-someone-on-their-birthday-online` | how to surprise someone on their birthday online (B3 seed only, not returned as a suggestion: wording NOT VERIFIED) | P2 | Already planned. It covers the step-by-step mechanics of sending one; it must not become a list of ideas, which pillar 02 owns. |
| `/hi/…` (Hindi pillar pages) | birthday surprise kaise de | P2 | Written by a fluent writer, with hreflang ([INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md)). |
| `/birthday-surprise-for-sister`, `/…-for-mom` | birthday surprise for sister / mom | P2 | Unchanged from the earlier plan: each page needs its own ideas, examples and FAQs. |
| `/virtual-birthday-cake` | virtual birthday cake | P3 for now (the wording evidence is strong, but the fit is partial) | Only if the cake scene can be shown honestly as part of the paid surprise with a free preview. Do not promise a free standalone cake. |
| `/blog/unique-birthday-gift-ideas` | unique birthday gift ideas | P3 | The observed intent leans physical. Build it only once the P1 and P2 pages are live. |

Unmapped by design:

- "digital birthday cards" and "interactive birthday card": these belong to the international phase.
- The excluded intents (city, delivery, gift cards, invitations) listed in KEYWORD_RESEARCH_COMPLETE.md §8.

## 5. Checklist before publishing any page in this file

- The title and H1 contain that page's primary keyword. No other page in this file uses that primary keyword in its title or H1.
- The page links to the page that owns each secondary keyword it mentions but doesn't own.
- Every product claim matches `server/config.js` and the home FAQ:
  - ₹149
  - a link valid for `LINK_EXPIRY_DAYS` days (default 365)
  - 8 photos, 5 reasons
  - no custom song or video upload
  - sealed after payment
  - English and Hindi

## Independent verification (2026-12-04)

Method: node script parsed all 27 mapping rows in sections 1, 2 and 4, checked that primary keywords are unique, and matched every primary and secondary keyword against the autocomplete evidence JSON.

- Uniqueness: VERIFIED. 27 rows, no primary keyword shared by two URLs, no URL listed twice.
- "birthday surprise for long distance wife" was UNSUPPORTED (not in any batch). Removed.
- "digital birthday surprise for girlfriend" and "birthday website with messages" were UNSUPPORTED wordings. Labelled NOT VERIFIED.
- Pillar 05 primary "birthday website with photos": the plural is UNSUPPORTED as returned wording (seed only). The singular is VERIFIED (B1). Labelled.
- "how to surprise someone on their birthday online" was UNSUPPORTED as wording (seed only). Labelled.
- Brand and navigational wordings (mylifafa price, contact, about, support, legal) have no evidence. They are NOT VERIFIED (OWNER ACTION REQUIRED: check Search Console after launch). They are kept because they are navigational, not demand claims.
