# MyLifafa backlink and authority opportunities

> STATUS (2026-12-04): RESEARCH ONLY. Nothing has been sent, submitted, posted or bought. No accounts were created. No backlinks have been acquired, and no prospect has agreed to anything. Domain authority, traffic and referring-domain figures are NOT VERIFIED (this session had no Ahrefs, Semrush, Moz or Search Console access) and are deliberately not estimated. Every outreach step below is OWNER ACTION REQUIRED.

Sprint task `research:backlinks`, 15:26-15:40 UTC, 2026-12-04. Companion file: `docs/seo/MYLIFAFA_LINK_OUTREACH_TEMPLATES.md`.

## Method and evidence

- Source of prospects: WebSearch (standard mode, US-only results), 7 queries run 2026-12-04: "long distance relationship birthday gift ideas India blog"; "last minute digital birthday gift ideas online India"; "virtual birthday gift ideas for girlfriend long distance list"; "submit your startup India directory free listing"; "bonobology long distance relationship gifts birthday"; "mensxp OR herzindagi birthday gift ideas for girlfriend online"; "best virtual gifts digital gift ideas for friends far away list 2026". Plus well-known launch directories and communities.
- Every URL was checked on 2026-12-04 with `curl -sI -L` (status recorded below), and the key pages were fetched with `curl -sL` to read `<title>`, the modified date in their metadata and the contact links in their HTML. Raw results: `docs/seo/evidence/backlink-prospect-status-2026-12-04.txt`.
- A 403 or 406 means the site refused our curl client (bot protection). The page may still exist: it appeared in search results. Treat these as "exists per search result, status NOT VERIFIED by curl".
- Contact methods are listed only where a contact or submission link was visible in the fetched page HTML. No email address has been guessed. Where nothing was visible: NOT VERIFIED, owner to find it on the site.
- Reused earlier work: positioning and competitor facts come from `docs/seo/COMPETITOR_ANALYSIS.md` and `docs/seo/evidence/competitor-notes-2026-12-04.txt` (OurMoments, MailMyCard, Surprises.Gift, Just Meant For You). Keyword-to-page targets come from `docs/seo/KEYWORD_TO_PAGE_MAPPING.md`.
- Not done: no DA, DR, traffic or referring-domain lookups; no check of whether existing links on these pages are dofollow, nofollow or sponsored (NOT VERIFIED for all).

## Product facts used for outreach (verified in code, 2026-12-04)

| Fact | Where verified | Label |
|---|---|---|
| Price ₹199, one-time per surprise, paid through Razorpay | `server/config.js` line 103 (`priceInr: int(env.PRICE_INR, 199)`, can be changed by env), `content/pages/pricing.html` ("per surprise, paid once"), `content/legal/terms-and-conditions.html` §13 | VERIFIED (default value; confirm the live env value before sending) |
| Building it and watching the complete preview are free | `content/pages/pricing.html` FAQ, `terms-and-conditions.html` | VERIFIED |
| Locked with a PIN, sent as a private link; recipient needs no app or account | `content/pages/home.html` FAQ, `pricing.html` FAQ | VERIFIED |
| No accounts for the sender (section "No accounts: your access lives in your browser") | `content/legal/terms-and-conditions.html` | VERIFIED |
| English or Hindi; recipient can switch between the two | `pricing.html`, `privacy-policy.html` | VERIFIED |
| Link works for 90 days from payment, unlimited opens | `server/config.js` line 106 (`linkExpiryDays: int(env.LINK_EXPIRY_DAYS, 90)`), home FAQ ("{{days}} days from payment with unlimited opens") | VERIFIED (default value) |
| Up to 5 reasons (50 characters each) and 5 photos | `server/config.js` lines 204-206 (`limits`) | VERIFIED |
| No custom song or video upload; the film has its own music | home FAQ | VERIFIED |
| Cancellation with refund only within a short window after paying and before it is opened | `pricing.html` FAQ, `content/legal/cancellation-and-refund-policy.html` | VERIFIED (window is `{{polCancelHours}}`; quote the live page, not a number from memory) |

Never pitch: video upload, custom songs, scheduled or midnight unlock, edits after payment, a free plan with a shareable link. None of these exist in the code.

## What we can link to (linkable assets)

| Asset | URL | Ready? |
|---|---|---|
| Free demo (best for editors: they can see it without paying) | https://www.wishora.store/demo | Live: 200 (the apex https://mylifafa.co/demo 308-redirects to www). Served `noindex, follow`, and at verification time the live canonical on this and other pages pointed to `https://birthday-ecommerce.vercel.app/…`. OWNER ACTION REQUIRED: fix the canonical host before any outreach |
| Long-distance pillar | https://www.wishora.store/blog/digital-birthday-gifts-long-distance | DRAFT being written today. Do not pitch until published. OWNER ACTION REQUIRED |
| Last-minute / online ideas pillar | https://www.wishora.store/blog/online-birthday-surprise-ideas | DRAFT. Same rule |
| Girlfriend pillar | https://www.wishora.store/blog/digital-birthday-surprise-for-girlfriend | DRAFT. Same rule |
| Existing posts | /blog/long-distance-birthday-surprise-ideas, /blog/midnight-birthday-surprise-ideas, /blog/what-to-write-in-a-birthday-letter, /blog/how-to-write-reasons-why-i-love-you | In repo as published content (live indexing NOT VERIFIED) |
| Recipient pages | /birthday-surprise-for-girlfriend, /birthday-surprise-for-boyfriend, /birthday-surprise-for-best-friend, /birthday-surprise-for-husband, /birthday-surprise-for-wife | In repo |

Note on `/blog/midnight-birthday-surprise-ideas`: MyLifafa has no scheduled or midnight unlock (that is a competitor feature per `COMPETITOR_ANALYSIS.md`). Do not imply one in outreach.

## Prospect table (29 rows, 28 distinct sites: #3 and #4 are the same site)

Columns: # · site · exact linking-page URL · HTTP status (2026-12-04) · relevance and evidence · outreach angle · contact (only if seen) · priority and reason · type · label. DA, traffic and referring domains: NOT VERIFIED for every row.

### A. Gift guides and listicles (India first)

| # | Site | Linking page | Status | Relevance (observed) | Angle | Contact seen | Priority | Type | Label |
|---|---|---|---|---|---|---|---|---|---|
| 1 | LBB (India) | https://lbb.in/delhi/gift-guide-online-delivery-delhi-india/ | 200 | Title "12 Best Online Brands To Get That Last-Minute Gift I LBB"; dateModified 2026-10-23; page text mentions digital gifts and e-cards (search snippet: "We especially love the addition of digital gifts, which include e-cards, game apps and even a serenade on call") | Last-minute + digital + India + ₹199: the link and PIN appear as soon as payment is confirmed (terms, shipping policy), no courier | None found in page HTML. NOT VERIFIED | High: exact fit for last-minute digital gifting in India, recently updated | Gift-guide inclusion | VERIFIED (page, title, date); contact NOT VERIFIED |
| 2 | Bonobology (India, relationships) | https://www.bonobology.com/long-distance-birthday-gifts/ (canonical; fetched via /?p=442886) | 200 | Title "18 Long-Distance Birthday Gifts To Make Your Partner's Birthday Special"; modified 2024-10-07 | Ask to consider a digital option for partners in another city or country; offer a free test surprise | Contact page https://www.bonobology.com/contact-us/ and https://www.bonobology.com/submit-your-story/ (links seen in the article HTML; whether submit-your-story accepts brand content NOT VERIFIED). An /advertise/ page also exists: any paid placement must be rel="sponsored" | High: Indian relationship publisher, exact LDR birthday topic | Gift-guide inclusion; guest contribution if their rules allow | VERIFIED (page, title, date, links) |
| 3 | Lasting the Distance (international LDR blog) | https://lastingthedistance.com/long-distance-birthday-ideas/ | 200 | Title "23 Long Distance Birthday Ideas to Make Them Feel Close"; modified 2026-11-23; visible text mentions "virtual" 7 times and "ecard" twice (independent recount; the earlier 8/5/5 counts were not reproducible) | A ready-made birthday website / surprise for LDR couples; demo link; global audience suits the later US/UK/CA/AU markets | https://lastingthedistance.com/contact-us/ (relative link `/contact-us/` in the article HTML; page resolves 200, "Contact Us - Lasting The Distance") | High: exact topic, actively updated, already discusses virtual ideas | Gift-guide inclusion | VERIFIED (page, title, date) |
| 4 | Lasting the Distance | https://lastingthedistance.com/long-distance-friendship-gifts/ | 200 | Title "Long Distance Friendship Gifts: 24 Gifts You'll Both Love"; modified 2026-11-23 | Best-friend angle (/birthday-surprise-for-best-friend). Pitch together with #3, one email | Same as #3 | Medium: same site as #3, so one pitch covers both | Gift-guide inclusion | VERIFIED; DUPLICATE site and contact of #3 (one prospect, two pages) |
| 5 | StyleCraze | https://www.stylecraze.com/articles/long-distance-birthday-wishes-for-girlfriend/ | 200 | Title "153 Special Ways To Wish Your Long-Distance Girlfriend On Her Birthday"; modified 2025-04-09; mentions digital and virtual | "Put the wish inside a surprise": the letter and reasons in MyLifafa carry these wishes | https://www.stylecraze.com/contact-us/ (footer link in the article HTML; resolves 200; corrected from "none found") | Medium: strong topic match, but a wishes list rather than a gift list | Editorial mention | VERIFIED (page, contact) |
| 6 | MomJunction | https://www.momjunction.com/articles/long-distance-birthday-ideas_00653299/ | 200 (independent re-check; earlier 403) | Title "50+ Fun Long Distance Relationship Birthday Ideas For Couples"; modified 2024-10-16 | Add a digital surprise idea | https://www.momjunction.com/contact-us/ (footer link in the article HTML; resolves 200). Same publisher group as StyleCraze #5 (shared JSON-LD contact number), so coordinate | Medium: exact topic | Gift-guide inclusion | VERIFIED (page, title, date, contact) |
| 7 | Boldsky (India) | https://www.boldsky.com/relationship/long-distance-gifts-for-couples-that-will-bring-you-closer-to-their-partners-143958.html | 200 | Title "Long Distance Gifts For Couples That Will Bring You Closer To Their Partners"; modified 2023-01-12 | INR-priced digital gift for couples apart; Hindi option ("India-made" removed: origin not stated in product sources, OWNER ACTION REQUIRED to confirm) | Publisher contact https://www.greynium.com/contact-us.html (link seen in page HTML) | Medium: right topic and country, but old article and only a corporate contact | Gift-guide inclusion | VERIFIED |
| 8 | The Atlas Heart | https://theatlasheart.com/gifts-for-long-distance-friends/ | 200 | Title "37 Fun & Best Gifts For Long-Distance Friends [2025 Guide]"; modified 2026-11-30 | Digital gift for a far-away best friend, no shipping | https://theatlasheart.com/contact/ (link seen) | Medium: recently updated, good fit, international | Gift-guide inclusion | VERIFIED |
| 9 | TODAY.com (US) | https://www.today.com/shop/best-long-distance-relationship-gifts-t257917 | 200 | Title "15 long distance relationship gifts for every kind of couple 2022"; dateModified 2022-07-29 | Later-market (US) pitch only | https://www.today.com/information/contact-us-send-today-your-questions-comments-t215381 (link seen in the article HTML; it now redirects to https://www.today.com/about/today-rcna226078, "About TODAY: … Editorial Policies and Contact"; general contact, not a commerce-desk pitch address) | Low: US commerce desk, old page, product is India-first | Gift-guide inclusion | VERIFIED (page); fit ESTIMATED low |
| 10 | The Knot (US) | https://www.theknot.com/content/gifts-for-long-distance-couples | 403 to curl | Seen in two search results | Later-market only | NOT VERIFIED | Low: US, bot-blocked, large publisher | Gift-guide inclusion | NOT VERIFIED |
| 11 | Autostraddle (US) | https://www.autostraddle.com/holigay-gift-guide-for-your-long-distance-friends/ | 200 | Title "Holiday Gifts For Your Long-Distance Friends"; modified 2022-11-10 | Later-market only; seasonal | /contact/ link seen (https://www.autostraddle.com/contact/) | Low: old seasonal guide | Gift-guide inclusion | VERIFIED |
| 29 | Amar Ujala (Hindi news, India) | https://www.amarujala.com/photo-gallery/lifestyle/relationship/valentine-gift-ideas-for-girlfriend-in-hindi-budget-friendly-gifts-2026-02-06 | 200 | Hindi gift guide. Title "Valentine Gift For Girlfriend: सिर्फ 500 रुपये में गर्लफ्रेंड को दें सबसे रोमांटिक वैलेंटाइन गिफ्ट"; published and modified 2026-02-06. Search snippet lists a handmade love letter and "Reasons Why I Love You" notes, which is what MyLifafa packages | Hindi-language pitch: a ₹199 surprise (under their ₹500 budget) with reasons and a letter, opening in Hindi. Seasonal: pitch for a Valentine 2027 refresh or a birthday piece | https://www.amarujala.com/contact-us (link seen in page HTML; general contact) | Medium: only Hindi prospect found; strong feature match; seasonal page and generic contact | Gift-guide inclusion / editorial mention | VERIFIED (page, title, date) |

### B. Indian startup media and launch directories

| # | Site | Linking page | Status | Relevance (observed) | Angle | Contact seen | Priority | Type | Label |
|---|---|---|---|---|---|---|---|---|---|
| 12 | Inc42 | https://inc42.com/startup-submission/ | 200 | Title "Get Featured on Inc42: Submit Your Startup For Potential Coverage"; modified 2025-09-19. Coverage is not promised; whether it is free NOT VERIFIED | Indian consumer-internet story (origin: OWNER ACTION REQUIRED to confirm): a ₹199 one-time digital gift with a free preview, English + Hindi | The submission page itself; also https://inc42.com/contact/ | Medium: Indian startup media; coverage uncertain | Editorial mention | VERIFIED (page) |
| 13 | YourStory | https://yourstory.com/ | 403 to curl | Search results show YourStory "MyStory" contributor posts on birthday gift ideas (e.g. https://yourstory.com/mystory/ab274641f1-exciting-birthday-present-ideas-for-girlfriends). Submission terms NOT VERIFIED | Founder story; or a genuinely useful contributor article, clearly disclosed | NOT VERIFIED | Medium: Indian startup media; terms unknown | Editorial mention / guest contribution | NOT VERIFIED |
| 14 | Product Hunt | https://www.producthunt.com/ (launch guide: https://help.producthunt.com/en/collections/19793093-launch-guide, where /launch 308-redirects) | HEAD 200; GET 403 (Cloudflare challenge); launch guide 200 | Global launch platform; the free full preview lets visitors try it without paying | Launch "MyLifafa: a birthday surprise that opens like a little film" | Maker account needed (OWNER ACTION REQUIRED) | Medium: one-time spike, global audience, not India-specific. Link attributes NOT VERIFIED | Directory listing / launch | VERIFIED (URLs resolve) |
| 15 | Hacker News (Show HN) | https://news.ycombinator.com/showhn.html (rules); posts go to https://news.ycombinator.com/show | 200 (GET; HEAD gives 405) | Rules seen today: "Show HN is for something you've made that other people can play with"; "make it easy for users to try your thing out, ideally without barriers such as signups"; "Don't post landing pages or fundraisers" | Link /demo or /birthday, where anyone can build and preview free with no signup; owner answers comments personally | HN account (OWNER ACTION REQUIRED) | Medium: fits the rules because of the free no-signup preview; audience is not the buyer | Community | VERIFIED (rules text) |
| 16 | BetaList | https://betalist.com/submissions/new (redirect from /submit) | 200 | Startup discovery site; eligibility for an already-live product NOT VERIFIED | Early-stage consumer startup ("from India": OWNER ACTION REQUIRED to confirm) | Submission form | Medium | Directory listing | VERIFIED (URL); terms NOT VERIFIED |
| 17 | Startup India (DPIIT) | https://www.startupindia.gov.in/ ; directory https://www.startupindia.gov.in/content/sih/en/search.html | 200 | Government startup portal; profile needs registration; recognition eligibility NOT VERIFIED | Trust and entity signal, not a ranking lever | Registration on the portal (OWNER ACTION REQUIRED) | Low-Medium: credibility for Indian buyers and press | Directory listing | VERIFIED (URLs) |
| 18 | Uneed | https://www.uneed.best/submit-a-tool | 200 | Title "Add your product to Uneed"; tool directory | Consumer web product | Submission page | Low: general tool directory, weak topical relevance | Directory listing | VERIFIED (URL) |
| 19 | Microlaunch | https://microlaunch.net/ | 200 | Title "World-class Tech Products on Microlaunch" | Launch listing | Site itself | Low | Directory listing | VERIFIED (URL) |
| 20 | SaaSHub | https://www.saashub.com/submit | 200 | Software directory; MyLifafa is a consumer product, not SaaS | Only if a relevant category exists (NOT VERIFIED) | Submission page | Low | Directory listing | VERIFIED (URL) |
| 21 | Launching Next | https://www.launchingnext.com/submit/ | 200 | Title "Submit Your Project" | Startup listing | Submission page | Low | Directory listing | VERIFIED (URL) |
| 22 | Startup Buffer | https://startupbuffer.com/site/submit (link seen on homepage) | 200 (homepage and submit page) | Title "Startup Buffer: Startup Directory to Discover New Startups & List Yours Free" | Startup listing | https://startupbuffer.com/site/contact (link seen) | Low | Directory listing | VERIFIED (homepage; submit page 200, "Submit Your Startup for Free") |
| 23 | Crunchbase | https://www.crunchbase.com/ | 200 | Company profile; helps entity consistency (see `GEO_IMPLEMENTATION.md`) more than rankings | Consistent name, URL, description | Account needed (OWNER ACTION REQUIRED) | Low | Directory listing | VERIFIED (URL) |
| 24 | AlternativeTo | https://alternativeto.net/ | 403 to curl | Users list alternatives to apps; whether competitors (OurMoments, MailMyCard) are listed NOT VERIFIED | List MyLifafa as an alternative in the same category, with honest description | Account needed | Low | Directory listing | NOT VERIFIED |

### C. Communities (honest participation only; owner posts personally and discloses being the maker)

| # | Community | URL | Status | Self-promotion rules | Angle | Priority | Type | Label |
|---|---|---|---|---|---|---|---|---|
| 25 | r/LongDistance | https://www.reddit.com/r/LongDistance/ | exists, fetch blocked (NOT VERIFIED): the 200 is a JS challenge page | NOT VERIFIED: our rules.json request returned HTML. Read the sidebar and wiki first; assume promotion is restricted unless the rules say otherwise | Answer real "what do I do for their birthday from far away" threads; mention MyLifafa only where allowed, with disclosure | Medium: best audience fit, highest removal risk | Community | NOT VERIFIED (rules) |
| 26 | r/SideProject | https://www.reddit.com/r/SideProject/ | exists, fetch blocked (NOT VERIFIED): the 200 is a JS challenge page | NOT VERIFIED today; it is a known place to share projects, but read the current rules | Maker post: what you built, what you learned, free preview link | Medium | Community | NOT VERIFIED (rules) |
| 27 | r/indianstartups | https://www.reddit.com/r/indianstartups/ | exists, fetch blocked (NOT VERIFIED): the 200 is a JS challenge page | NOT VERIFIED | Indian founder post; ask for feedback, not sales | Medium | Community | NOT VERIFIED (rules) |
| 28 | So Delhi (so.city) Q&A | https://so.city/delhi/question/birthday-gift-ideas-for-a-long-distance-relationship-1614284236707 | 200 | NOT VERIFIED; site contact https://so.city/contact-us (link seen) | Title "Birthday gift ideas/things in Delhi that can be delivered to another city/country?". The question id looks like a 2021 timestamp, so the thread may be old | Low: old thread; answer only if answering is still open and allowed | Community | VERIFIED (page); rules NOT VERIFIED |

Also checked (resolve, not ranked): r/IMadeThis (https://www.reddit.com/r/IMadeThis/, JS challenge page, existence and rules NOT VERIFIED), Indie Hackers products (403), Peerlist (403), F6S (403 HEAD, 405 GET), Femina, Cosmopolitan India, iDiva, HerZindagi, MensXP and The Better India homepages (all 200), but no specific gift-guide page on those sites was identified in this sprint: NOT VERIFIED, research next.

### Excluded on purpose

- Competitor blogs: Memento (https://www.memento.com/blog/long-distance-birthday-gift-ideas, 200, group-video gift product), Tribute (blog.tribute.co), and the competitors in `COMPETITOR_ANALYSIS.md`. They will not link to a competitor.
- Physical-gift retailers' blogs (IGP, FNP, ChocoCraft, Confetti Gifts, GiftsToIndia24x7, GyFTR tag pages; one GyFTR tag URL returned 404). Low chance, and asking them is a link exchange in disguise.
- Spammy or copied pages seen in search results (zixgate.hioscar.com PDF, wwwstag.nelson-atkins.org copies, staging4.bonobology.com). Never seek links from these.
- Paid "Top 20 startup directories" advertorials (Tribune India and others, marked advertorial). Not sources of editorial links.

## Suggested order (OWNER ACTION REQUIRED for every step)

0. Fix the production canonical host first. At verification time, live pages on www.mylifafa.co declared `https://birthday-ecommerce.vercel.app/…` as canonical, so earned links would point at a non-canonical host (OWNER ACTION REQUIRED).
1. Publish the pillar drafts first (especially `/blog/digital-birthday-gifts-long-distance` and `/blog/online-birthday-surprise-ideas`) so the pitches have a useful page to point at, not only the homepage.
2. Prepare a free test surprise for editors (owner decision: a voucher or a pre-paid demo link; nothing like this exists in code today).
3. High: #1 LBB, #2 Bonobology, #3/#4 Lasting the Distance (templates 2 and 3).
4. Medium: #29 Amar Ujala (Hindi), #12 Inc42, #13 YourStory, #14 Product Hunt, #15 Show HN (same week, so the free preview gets traffic), #5 StyleCraze, #7 Boldsky, #8 The Atlas Heart, #16 BetaList, communities #25-27.
5. Low: the rest, only after the above.
6. Log every send, reply and outcome in a sheet: date, prospect, template, follow-up date, result, link URL and rel attribute if one is ever placed. Re-check any claimed link with curl before recording it.

## Unfinished / not done (deadline 15:40 UTC)

- No DA, DR, traffic, referring-domain or link-attribute data (NOT VERIFIED; needs a paid tool, OWNER ACTION REQUIRED if wanted).
- Subreddit rules could not be read automatically (HTML returned instead of JSON). Read each sidebar manually before posting.
- Contacts NOT VERIFIED for LBB (#1), The Knot (#10) and YourStory (#13). StyleCraze (#5) and MomJunction (#6) were found in the independent check.
- Only one Hindi-language prospect (#29 Amar Ujala) was found; HerZindagi, Jagran and Navbharat Times returned nothing in one search. Next research step.
- No India-specific "last minute birthday gift" listicle beyond LBB was confirmed; the search mostly returned retailer blogs.
- Directory terms (free vs paid, dofollow vs nofollow, eligibility of an already-live product) NOT VERIFIED for #14, #16, #18-#22.

## Independent verification (2026-12-04)

Method: a script fetched all 50 distinct URLs in this file, plus the 9 "also checked" homepages, with `curl -sIL` and `curl -sL` (UA "MyLifafaVerify/1.0", `xargs -P 6`) at 15:35–15:42 UTC. Titles came from the HTML. Each contact link was grepped for in the HTML of the cited source page.

- **VERIFIED:** 23 of the 29 rows exist (no dead links). The 6 that do not are #10, #13 and #24 (bot-blocked) and #25–27 (Reddit). Each resolves 200 with a title matching the stated topic. Every modified date quoted matches the page's `dateModified`.
- **Contacts VERIFIED** (link present in the cited page's HTML, and the contact page resolves 200): Bonobology contact and submit-your-story, Lasting the Distance, Greynium (Boldsky), The Atlas Heart, TODAY (now redirects to its About/Contact page), Autostraddle, Amar Ujala, Inc42, Startup Buffer and so.city. Neither file contains an email address.
- **Bot-blocked, so NOT VERIFIED:** #10 The Knot (403), #13 YourStory (403), #24 AlternativeTo (403). The Product Hunt homepage returns 403 to GET.
- **INCORRECT, corrected:**
  - #6 MomJunction now returns 200. Its title, date and footer contact were verified.
  - #5 StyleCraze has a footer contact link; the file said "none found".
  - #3 keyword counts were not reproducible; replaced with the verifier's counts.
  - The `config.js` line numbers were stale (now 103, 106 and 204-206).
  - #25–27 and r/IMadeThis: the reported "200" is a JavaScript challenge page. A made-up subreddit also returns 200, and WebSearch cannot reach reddit.com, so their existence is NOT VERIFIED.
- **NOW VERIFIED:** the Startup Buffer submit page (200). /demo is live (200 on www).
- **UNSUPPORTED, relabelled:** "India-made" and "from India" in three outreach angles. No product source states the origin, so these are OWNER ACTION REQUIRED.
- **DUPLICATE:** #3 and #4 are the same site and contact (28 distinct sites).
- **OWNER ACTION REQUIRED:** live pages declare `https://birthday-ecommerce.vercel.app/…` as canonical (new step 0).
- **NOT TESTED:** link attributes, DA and traffic (no tool access), and the subreddit and directory rules.
