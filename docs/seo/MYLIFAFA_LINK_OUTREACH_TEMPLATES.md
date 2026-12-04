# MyLifafa link outreach templates

> STATUS (2026-12-04): TEMPLATES ONLY. Nothing has been sent, submitted or posted. No backlinks have been acquired. Every send is OWNER ACTION REQUIRED, from the owner's own mailbox, one prospect at a time. Prospects and their verified URLs are in `docs/seo/MYLIFAFA_BACKLINK_OPPORTUNITIES.md`.

## Facts you may use (verified in code on 2026-12-04)

- ₹199, paid once per surprise through Razorpay (`server/config.js` default `priceInr: 199`, which an env variable can change; check the live /pricing page before every send).
- Building a surprise and watching the complete preview are free; you pay only for the private link (`content/pages/pricing.html`, terms).
- It opens like a little film: their name, a cake they light and cut, balloons with your reasons (up to 5), up to 5 photos, a letter, music and a finale (home FAQ, `server/config.js` limits).
- Locked with a PIN and sent as a private link. The recipient needs no app or account (home and pricing FAQ).
- No sign-up for the sender either: the terms have a section titled "No accounts: your access lives in your browser" (`content/legal/terms-and-conditions.html`).
- English or Hindi; the recipient can switch between them (pricing page).
- The link works for 90 days from payment with unlimited opens (`linkExpiryDays` default 90; home FAQ).
- Do NOT claim: video upload, your own song, scheduled or midnight opening, edits after payment, discounts, user numbers, reviews or press coverage. None of these is verified.

Short product description (paste as is):

> MyLifafa is a personalised birthday surprise that opens like a little film: a cake they light and cut, balloons that carry your reasons, your photos, a letter and music. You fill it in, watch the full preview free, and pay ₹199 once to get a private link locked with a PIN. It works in English and Hindi, and the person you send it to needs no app or account.

## Merge fields

`{{first_name}}` editor's first name (only if shown on the site; otherwise "Hi {{publication}} team") · `{{publication}}` · `{{article_title}}` · `{{article_url}}` · `{{specific_detail}}` one real, specific thing you read in their article · `{{reader_problem}}` e.g. partner in another city, forgot until the last day · `{{our_page_url}}` the most useful MyLifafa page for their readers (a published guide, /demo, or a recipient page) · `{{demo_url}}` https://www.wishora.store/demo · `{{test_offer}}` the free test surprise (OWNER ACTION REQUIRED: decide how to provide it; nothing like a voucher exists in code today) · `{{short product description}}` the paragraph above · `{{guidelines_url}}` the site's public contributor page · `{{working_title}}` · `{{original_subject}}` · `{{sender_name}}`, `{{sender_role}}` (owner fills in; never automated).

## Template 1: product feature / editorial mention

Use for: Inc42 startup submission, YourStory, Indian lifestyle desks (prospects #12, #13, #5).

Subject line options:
1. A ₹199 birthday surprise that opens like a short film
2. Story idea: birthday gifts for people who live far from the ones they love
3. For {{publication}}: a digital birthday surprise in English and Hindi

Body:

> Hi {{first_name}},
>
> I read {{article_title}} and liked {{specific_detail}}.
>
> I'm {{sender_name}}, {{sender_role}} of MyLifafa. {{short product description}}
>
> Why it might suit {{publication}}: many of your readers have someone in another city or country, or remember a birthday late. MyLifafa is made for that moment, and it costs the same ₹199 whether they open it once or fifty times.
>
> You can see the whole thing without paying here: {{demo_url}}. If you'd like to try it properly, I can {{test_offer}}.
>
> Happy to answer questions or share screenshots. If it isn't a fit, no reply is needed.
>
> {{sender_name}}
> wishora.store

## Template 2: gift-guide inclusion

Use for: existing gift guides and listicles (prospects #1-#11). Ask once, for consideration, never for a specific anchor text or a dofollow link.

Subject line options:
1. A digital idea for {{article_title}}
2. Suggestion for your long-distance birthday list: no shipping needed
3. A last-minute birthday gift that still feels personal

Body:

> Hi {{first_name}},
>
> Your guide {{article_title}} ({{article_url}}) is one of the more useful ones I've found, especially {{specific_detail}}.
>
> One gap I noticed: almost every pick has to be shipped, which doesn't help a reader whose partner is abroad or who remembers on the day. MyLifafa might fit there. {{short product description}}
>
> If it helps, here is a page written for your readers' situation: {{our_page_url}}. The free preview needs no sign-up: {{demo_url}}. I can also {{test_offer}} so you can judge it yourself.
>
> If you add it, please describe it however you think is fair. If it's not right for the list, that's completely fine.
>
> {{sender_name}}, MyLifafa

## Template 3: guest contribution

Use only where the site publicly invites contributions (e.g. Bonobology's submit-your-story page, if its rules allow brand-written pieces: NOT VERIFIED). Offer a genuinely useful article, written by the owner, not a disguised ad.

Subject line options:
1. Guest piece idea: what to write in a birthday letter when you can't be there
2. Pitch: 7 ways to make a long-distance birthday feel close (with no courier)
3. Contributor pitch for {{publication}}: birthday surprises across time zones

Body:

> Hi {{first_name}},
>
> I'd like to pitch an original piece for {{publication}}, following your contributor guidelines at {{guidelines_url}}.
>
> Working title: {{working_title}}
> Outline: 3 to 5 bullet points
> Why your readers: {{reader_problem}}
>
> I run MyLifafa, a digital birthday surprise, so I'll say that in my bio. The article itself will be useful on its own: it won't be a product pitch, and I'll only mention MyLifafa where your guidelines allow and where it helps the reader. Any link is your editorial decision, including rel="sponsored" or "nofollow" if that is your policy.
>
> The article has not been published anywhere else, and I won't republish it.
>
> {{sender_name}}, MyLifafa

## Follow-up template (send once, 5 to 7 days later, then stop)

Subject: Re: {{original_subject}}

> Hi {{first_name}},
>
> Just bringing this back to the top of your inbox in case it got buried. The free preview is still at {{demo_url}}, and my offer of {{test_offer}} stands.
>
> If it's not a fit, no problem at all. I won't follow up again.
>
> {{sender_name}}

## Do and don't rules

Do:
- Personalise every email with something real from their page ({{specific_detail}}). If you can't find one, don't send.
- Use only the facts above, and re-check price and validity on the live /pricing page before each send.
- Disclose that you are the maker in every pitch, post and community comment.
- Read each community's rules first (subreddit sidebars, Show HN guidelines). Post only where self-promotion is allowed.
- Send at most one follow-up, then stop. Log every send and reply.
- Pitch a page that helps their readers (a published guide or /demo), not just the homepage.

Don't:
- Don't pay for links unless they are marked rel="sponsored" (or nofollow). Any paid placement (including "advertise" pages) is advertising, not a backlink.
- Don't offer or accept link exchanges ("I'll link to you if you link to me"), including reciprocal links from the MyLifafa blog.
- Don't write fake guest posts, use made-up author names, or spin one article across sites.
- Don't invent reviews, testimonials, user numbers, press mentions or awards.
- Don't buy listings in "100 directories" packages or post on spam sites, copied pages or staging domains.
- Don't send bulk or automated email, and don't guess email addresses. Use only contact routes the site shows publicly.
- Respect a no. If someone declines, asks you to stop, or doesn't reply after one follow-up, don't contact them again about this.
- Don't post the same promotional message in several communities, and don't ask friends to upvote.

## Independent verification (2026-12-04)

- **VERIFIED:** every product fact in "Facts you may use" and in the short description was checked against the current sources:
  - `server/config.js` lines 103 and 106 (₹199 and 90 days, both env-overridable defaults) and `limits` (5 reasons of 50 characters, 5 photos);
  - `content/pages/pricing.html` ("per surprise, paid once", INR, English or Hindi with switching);
  - the home FAQ (unlimited opens, no own song or video, "they light and cut the cake");
  - `terms-and-conditions.html` (§5 "No accounts: your access lives in your browser", §13 Razorpay).
- **VERIFIED:** nothing in this file claims that an email was sent or that a link was acquired. It contains no email addresses, form URLs or social handles. The one URL is the merge-field value https://mylifafa.co/demo, which 308-redirects to https://www.mylifafa.co/demo (200).
- **UNSUPPORTED, removed:** "(made in India)" in Template 1's subject line. No product source states where it is made (OWNER ACTION REQUIRED: confirm before using it).
- **OWNER ACTION REQUIRED:** at verification time, live pages declared `https://birthday-ecommerce.vercel.app/…` as their canonical. Fix this before sending any pitch that links to the site.
