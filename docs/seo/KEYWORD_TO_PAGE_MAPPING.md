# Keyword to page mapping

One primary intent per URL. If two pages want the same query, one of them is wrong. Evidence for every keyword is in [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md). Volumes are unverified.

## Live pages

| URL | Primary keyword | Secondary keywords | Intent | Format | Must not target |
|---|---|---|---|---|---|
| `/` | online birthday surprise | birthday surprise link, online birthday surprise maker, interactive birthday surprise, personalised birthday surprise, birthday surprise link free | Commercial | Product page: PIN screen, the surprises in season, the four cards, what is inside, FAQ (with the price) | "birthday website" (owned by `/birthday-website`) |
| `/birthday-website` | birthday website | birthday website maker, how to create a birthday website, birthday website with photos / music, happy birthday website, birthday wishes website, personalised birthday website | Commercial plus DIY | Comparison guide (code / builder / maker) leading to the product | relationship variants beyond a link |
| `/digital-birthday-gifts` | digital birthday gifts | digital birthday gift ideas, online / virtual birthday gift ideas, last minute birthday gifts, digital gift for gf/bf | Commercial research | 12 ideas, comparison table, decision guide | "online birthday surprise" |
| `/birthday-surprise-for-girlfriend` | birthday surprise for girlfriend | …online, …long distance, birthday surprise website / link for girlfriend, birthday website for girlfriend | Commercial plus ideas | Ideas, then how to make it for her, then FAQ | generic "birthday surprise ideas" |
| `/birthday-surprise-for-boyfriend` | birthday surprise for boyfriend | …ideas, …long distance / ldr, …website, …online | Same | Same | |
| `/birthday-surprise-for-best-friend` | birthday surprise for best friend | …ideas, birthday surprise link for best friend, online ideas for best friend | Same | Same | |
| `/birthday-surprise-for-husband` | birthday surprise for husband | …at home, …ideas, romantic … at home | Same | Same | "midnight birthday surprise" (the article owns it) |
| `/birthday-surprise-for-wife` | birthday surprise for wife | …at home, …ideas, romantic … for wife | Same | Same | |
| `/blog/what-to-write-in-a-birthday-letter` | what to write in a birthday letter | birthday letter for [relation], birthday letter format | Informational | Guide, template, examples | |
| `/blog/long-distance-birthday-surprise-ideas` | long distance birthday surprise ideas | …for him / her / husband / girlfriend / boyfriend, birthday gift for long distance relationship | Informational | Grouped idea list | relationship pages keep only a short long-distance section that links here |
| `/blog/how-to-write-reasons-why-i-love-you` | reasons why i love you | …jar, …gift, …for him, …boyfriend, …best friend | Informational | How-to plus examples | |
| `/blog/midnight-birthday-surprise-ideas` | midnight birthday surprise ideas | …for husband, …for boyfriend, birthday surprise at midnight | Informational | Ideas plus practical tips | |
| `/blog` | (hub) | birthday surprise ideas | Navigational | List of articles | |

Not in the index on purpose:

- `/birthday` (builder) and `/demo` (example): `noindex, follow`.
- `/g/…`, `/m/…`, `/u/…` and `/api/…`: private.

Business and policy pages (`/about`, `/contact`, `/pricing`, `/terms-and-conditions`, `/privacy-policy`, `/cancellation-and-refund-policy`, `/shipping-and-delivery-policy`) are owned by the payments and compliance workstream. Brand queries ("[brand] price", "[brand] refund") should land there.

## Internal linking rules

- Every landing page links to `/birthday` (CTAs) and `/demo`, and lists two to four related pages.
- The home page links to all five relationship pages and to `/digital-birthday-gifts`.
- Relationship pages link to:
  - the letter article (where they discuss the letter);
  - the reasons article (where they discuss reasons);
  - the long-distance article (in their short long-distance section).
- Articles link to the relationship pages and guides where the reader would naturally go next.
- The footer links every indexable landing page, the blog, and every business and policy page.
- Use descriptive anchor text ("ideas for your girlfriend's birthday"), never "click here".
- `tests/seo.mjs` fails on orphan pages and broken internal links.

## Planned pages (build only with distinct content)

| Candidate URL | Keyword evidence | Condition before publishing |
|---|---|---|
| `/birthday-surprise-for-sister`, `/…-for-brother`, `/…-for-mom`, `/…-for-dad` | birthday surprise for sister / mom; birthday letter for sister / brother / mom / dad | Each needs its own ideas, examples and FAQs. Otherwise cover family in one article: "Birthday surprises for family who live far away". |
| `/hi/…` Hindi pages | "birthday surprise kaise de", "बर्थडे सरप्राइज कैसे दे", "husband / wife / boyfriend ko birthday surprise kaise de" | Written in Hindi by a fluent writer (not machine-translated), with hreflang pairs ([INTERNATIONAL_SEO_PLAN.md](INTERNATIONAL_SEO_PLAN.md)) |
| `/blog/how-to-surprise-someone-on-their-birthday-online` | how to surprise someone on their birthday online / long distance | Must not overlap the long-distance article. Focus on the "online" mechanics and same-city ideas. |
| `/blog/unique-ways-to-wish-happy-birthday` | how to wish birthday in different / unique ways | |
| `/blog/last-minute-birthday-ideas` | last minute birthday gifts / ideas | Make sure it doesn't cannibalise `/digital-birthday-gifts`. Write it as "it's 11 pm", not as a gift list. |

## Deliberately not targeted

- **City pages** ("birthday surprise for girlfriend in mumbai"). That intent is physical decoration services. City pages for a digital product would be doorway pages.
- **"birthday party website / RSVP", "e card birthday"** (invitation and e-card intents), **"online birthday gift same day delivery"** (physical delivery).
- **"birthday website github / source code"** beyond the honest DIY section on `/birthday-website`.
