# MyLifafa competitor research (sprint extension)

Date accessed for everything below: **2026-12-04**, between 15:26 and 15:36 UTC. Status: **complete for the sprint scope** (the unfinished items are listed at the end).

This extends [COMPETITOR_ANALYSIS.md](COMPETITOR_ANALYSIS.md) and `evidence/competitor-notes-2026-12-04.txt`, both from an earlier session today. Their findings are not repeated here unless I observed them again; where I rely on them, the label says "earlier session". The raw signals I extracted are in `evidence/competitor-signals-2026-12-04-sprint.txt`.

## Method and labels

- **Fetches.** I fetched pages with `curl -sL --max-time 12 -A "Mozilla/5.0 (compatible; MyLifafaResearch/1.0)"` and extracted the title, meta description, H1s, JSON-LD `@type` values, the visible word count of the **raw** HTML (with scripts and styles removed) and price strings using a small Node script. I counted `<loc>` entries in sitemaps and read robots.txt. Nothing was rendered in a browser, so anything a page adds with JavaScript is not seen.
- **Search samples.** I ran six WebSearch queries at about 15:27–15:28 UTC. The tool is **US-only**, so Google India results may differ. Appearing in a sample is not a ranking: positions, traffic and volume were not measured.
- **Labels.**
  - **VERIFIED** means I observed it directly today, at the URL given.
  - **earlier session** means it comes from today's earlier notes and I did not re-check it.
  - **NOT VERIFIED** means it was not observed.
  - **OWNER ACTION REQUIRED** and **NOT APPLICABLE** are used as defined in the sprint brief.
- **Not available.** Search volume, keyword difficulty, domain authority, backlinks, traffic and revenue are **NOT VERIFIED** for every competitor (no Ahrefs, Semrush or Search Console access). Ratings and user counts that vendors state about themselves are quoted as vendor claims and are **NOT VERIFIED**.
- **No copying.** Quotes are short and used only for analysis. Do not copy competitors' text, branding or images.

**MyLifafa facts used for comparison** (VERIFIED in `server/config.js`; these are defaults that environment variables can override): price `PRICE_INR` defaults to 199; the link is valid for `LINK_EXPIRY_DAYS`, default 90; limits are 5 reasons of up to 50 characters each, 5 photos, and a letter of 10–500 characters. Per the home FAQ, as given in the brief: no custom song or video upload, sealed after payment, English and Hindi, and no app or account needed.

## Competitor set

| # | Competitor | Type | Market | Source fetched |
|---|---|---|---|---|
| 1 | OurMoments | Direct: surprise-link maker | India (INR) | https://ourmoments.live/birthday/, `/`, `/birthday-international/`, sitemaps |
| 2 | MailMyCard | Direct: birthday surprise link, birthday website, e-cards | India-based, USD-first | https://www.mailmycard.com/birthday-surprise-link, `/birthday-website`, `/hindi-invitation-card`, sitemap |
| 3 | Just Meant For You (JMFY) | Direct: private page builder | Global, INR-localised | https://justmeantforyou.com/, `/pricing`, sitemap |
| 4 | Surprises.Gift | Direct and adjacent: free interactive virtual gifts | Global | https://surprises.gift/, sitemap |
| 5 | DIY builders and templates (Framer, Wegic, Mobirise, Replit, Nicepage, GitHub repos) | Substitute: build it yourself | Global | https://wegic.ai/ai-website-builder/birthday and https://www.framer.com/marketplace/templates/birthday-gift/ fetched; the rest seen in search results only |
| 6 | Fiverr custom birthday websites | Substitute: freelancer-built site | Global, including an India-based seller | Seen in results only. Not fetched (403 in the earlier session) |
| 7 | VidDay | Adjacent: group video gift | Global | https://www.vidday.com/, `/post/surprise-birthday-video-for-girlfriend`, sitemap index |
| 8 | Kudoboard | Adjacent: group e-cards, now workplace recognition | Global | https://www.kudoboard.com/, sitemap index |
| 9 | Memento | Adjacent: group videos and shared albums, with a birthday-surprise blog | Global | https://memento.com/blog/online-birthday-surprise-ideas, https://www.memento.com/ |
| 10 | CherishX | Adjacent: Indian surprise and experience planner (homepage title: "India's Favourite Surprise Planners & Balloon Decorators") | India | The cited page `cherishx.com/experiences/pune/quarantine-surprises` now 301-redirects to the homepage (dead page, independent check). Brand site https://cherishx.com/ resolves 200 |

## Per-competitor detail

### 1. OurMoments (closest direct competitor, India)

- **Positioning (VERIFIED).** The /birthday/ title is "Send a Birthday Surprise 🎂 | OurMoments" and its meta description is "Candles, confetti and a photo slideshow… Build it in 2 minutes". The home title is "Personalized Digital Gifts That Feel Real" and the home H1 is "Who is it for?". The /birthday/ H1 is "Happy Birthday" (preview copy), so the H1 says nothing about the product.
- **Pricing (VERIFIED in the raw HTML of /birthday/).** The page shows "60% off ₹499 −₹300 To pay ₹199" next to an "Offer price ends in 10:00" timer, plus "Pay ₹199 & get the link". The home page shows ₹199. **/birthday-international/: no price in the raw HTML. NOT VERIFIED** (probably rendered by JavaScript).
- **Features** (earlier session, not re-checked): 3 cakes, balloons with reasons, 5 photos, a 500-character letter and an optional midnight unlock.
- **Landing-page coverage (VERIFIED).** The WordPress sitemap index (`/wp-sitemap.xml`) has 4 sub-sitemaps. The page sitemap has **23 URLs**, among them /birthday/, /birthday-international/, /girlfriend/, /friendship/, /anniversary/, /apology/, /puzzle/, /surprise/, **/raksha-bandhan/**, **/wedding-invite/** and /how-it-works/. It also lists /testing/ and /coming-soon/. The earlier notes did not list /birthday-international/, /raksha-bandhan/ or /wedding-invite/.
- **Content strategy (VERIFIED).** The post sitemap has **1 URL, `/hello-world/`**, the WordPress default post. There is still no blog.
- **Page structure (VERIFIED).** WordPress (generator meta "WordPress 7.1.5"), `lang="en-US"`. About 485 visible words in the raw HTML of /birthday/. The /birthday-international/ HTML contains obfuscated inline JavaScript (`_0x…` identifiers). **No JSON-LD.** The canonical is set.
- **robots.txt (VERIFIED).** WordPress default: `Disallow: /wp-admin/` and a sitemap line. No rules for AI crawlers.
- **Search visibility.** It did not appear in any of my 6 samples (see below).
- **Language (VERIFIED).** No Hindi URL appears in its page sitemap.

### 2. MailMyCard (strongest SEO effort among direct competitors)

- **Positioning (VERIFIED).** The /birthday-surprise-link title is "A birthday surprise link that opens at midnight" and its H1 is "a birthday surprise link, sealed until midnight." The /birthday-website title is "A birthday website for them, made in minutes"; its meta description names girlfriend, boyfriend and best friend, plus "photos, music, reasons you love them and a quiz".
- **Pricing (VERIFIED as strings in the raw HTML of both pages).** $4.99, $6.99, $9.99 and $39. Which tier is which was not checked in this pass. Earlier session: $39 a year, and "from ₹249". The /hindi-invitation-card page shows $19, $39 and $99.
- **Features.** Midnight sealing (VERIFIED from the title). The meta descriptions mention WhatsApp and QR-code sharing. Up to 12 photos plus video and voice (earlier session).
- **Coverage (VERIFIED).** The sitemap has **356 URLs**, **40** of which contain "birthday". Among them are /birthday-surprise-link, /birthday-website, /virtual-birthday-gift, /birthday-qr-code, /whatsapp-birthday-cards, /digital-love-letter, /open-when-letters, birthday-card pages by relationship (husband, wife, boyfriend, mom, dad), /hindi-invitation-card, and free printables and GIF pages.
- **Content strategy (VERIFIED).** 77 URLs match /blog/ or /guide(s)/, and there are Q&A-style `/questions/…` URLs (for example `/questions/how-to-send-a-handwritten-letter-online`) and /blog/sending-cards-to-family-in-india. Free tools and printables are used as traffic magnets.
- **Hindi (VERIFIED).** /hindi-invitation-card: "Hindi invitation card for WhatsApp… your words in Devanagari", for weddings, pujas and griha pravesh. **This corrects the earlier note that no competitor has Hindi.** MailMyCard serves Hindi for invitations. No Hindi birthday-surprise URL was seen in its sitemap.
- **Structure (VERIFIED).** Server-rendered, with about 1,605 visible words in the raw HTML. JSON-LD types: Organization, WebSite, WebPage, BreadcrumbList, Product, Brand, Offer, ItemList, Person, PostalAddress, ContactPoint, and AggregateOffer on the Hindi page.
- **robots.txt (VERIFIED).** It blocks /dashboard, /admin, /api/, /signin, `/designs?`, /uploads/ and **/moments-media/**, so private user media is kept out of crawls.
- **Search visibility.** It did not appear in my "birthday surprise link for girlfriend" sample, or in any other sample.

### 3. Just Meant For You

- **Positioning (VERIFIED).** The home title is "Digital Love Letter Website | Create a Private Online Letter" and the H1 is "Create your Digital Love Letter Website". It now leads with love letters rather than birthdays.
- **Pricing (VERIFIED, /pricing).** ₹0 a month, ₹99 a month, and "$8.99/month USD". It is a subscription.
- **Coverage and content (VERIFIED).** The sitemap has **111 URLs**, **79** of them under /blog/. There is a birthday cluster at `/blog/birthday/`, including `birthday-website.php`, `birthday-gift-for-girlfriend-online.php`, `birthday-gift-for-boyfriend-online.php` and `birthday-message-ideas.php`.
- **Structure (VERIFIED).** About 944 raw words. JSON-LD: Organization, WebSite, WebPage, Product, Brand and **AggregateRating** (declared by the vendor; NOT VERIFIED).
- **robots.txt (VERIFIED).** Disallows `/dashboard/` and **`/personal-site/`** (private pages). It names AI crawlers (GPTBot, OAI-SearchBot, PerplexityBot, ClaudeBot, Google-Extended, meta-externalagent, Applebot-Extended, Amazonbot, Bytespider, cohere-ai), each in its own group with only `Allow: /`.

### 4. Surprises.Gift

- **Positioning (VERIFIED).** The title is "Free Virtual Gifts & Online Surprises" and the H1 repeats the brand line. The home page has 1 H2 and about 311 raw words.
- **Pricing.** No price appears in the home page's raw HTML. Earlier session: core gifts are free and add-ons start at $29.
- **Coverage (VERIFIED).** The sitemap has **131 URLs**, **34** of them containing "birthday". Examples: /happy-birthday, /blog/surprise-birthday-gift-online-guide, /online-birthday-gift-ideas.html, /30th-birthday-ideas.html, /40th-birthday-ideas.html, /happy-birthday-message-generator.html and /what-to-write-in-a-birthday-card.html. Milestone-age pages and generators are its pattern.
- **JSON-LD (VERIFIED).** Organization and WebSite only.
- **robots.txt (VERIFIED).** 16 `Allow: /` lines covering ad bots, Googlebot, Bingbot and AI crawlers (GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, PerplexityBot, Google-Extended).
- **Search visibility.** /online-birthday-gift-ideas.html appeared in the "online birthday surprise website" sample.

### 5. Build-it-yourself builders and templates

- **Seen in the "make a birthday website for someone" and "birthday website maker" samples (VERIFIED):** Framer marketplace templates (Many Happy Returns, Birthday Wish, Birthday Times, BIRTHDAY Gift), Nicepage, Webflow's "made in Webflow" gallery, Wix, Wegic, Replit, Mobirise, EventCreate, several GitHub repos (itsmarmot/hbd, amoossssss/birthday_webpage, rkruk/bday.website, yourvows/romantica), codepal.ai and DesignCrowd.
- **Wegic (VERIFIED).** The title is "AI Birthday Website Builder: Create Online Birthday Store". The page is aimed at birthday businesses, not at someone making a gift. About 1,042 raw words and no JSON-LD.
- **Framer "BIRTHDAY Gift" (VERIFIED).** It returned "Template unavailable" today. It appeared in search results with a done-for-you service ("you send the memories, we do the rest", search snippet).
- **Pricing.** NOT VERIFIED for any builder in this pass.

### 6. Fiverr freelancers

These were seen in results only. An India-based seller offers an "interactive birthday, wedding, or event website" (fiverr.com/ayushgurung465/…) and another listing is titled "Looks Like This Service Is On Hold". They were not fetched, so pricing and delivery time are NOT VERIFIED.

### 7. VidDay (adjacent: group video)

- **Positioning (VERIFIED).** The title is "Group Video Gift Maker & Tributes". The meta description says "Free to start. No app needed. Trusted by 8M+ users. Rated 4.9 on Trustpilot." These are vendor claims and NOT VERIFIED. A "$20" string appears on the home page.
- **Content (VERIFIED).** The sitemap index has 5 sub-sitemaps; the blog-posts sitemap has **184 URLs**. The post "How to Make a Surprise Birthday Video for Your Girlfriend" has about 3,053 raw words and 12 H2s, uses BlogPosting JSON-LD and is built on Wix (generator meta).
- **JSON-LD on home (VERIFIED).** WebApplication, FAQPage, Offer, AggregateOffer, AggregateRating, Review, VideoObject, Product and others.
- **robots.txt (VERIFIED).** Disallows /api/ and /_next/. It names AI crawlers (GPTBot, ChatGPT-User, OAI-SearchBot, PerplexityBot, ClaudeBot, anthropic-ai, Claude-Web, cohere-ai, Google-Extended) with `Allow: /`.
- **Search visibility.** Its girlfriend post appeared, on two hostnames (vidday.com/post/… and blog.vidday.com/post/…), in my "birthday surprise link for girlfriend" sample (position not recorded as a ranking). /birthday-video-surprise appeared in the "online birthday surprise website" sample.

### 8. Kudoboard (adjacent: group e-cards)

- **Positioning (VERIFIED).** The title is "Modern Employee Recognition and Online Group eCards" and the H1 is "Build a culture of appreciation, one moment at a time". It has shifted to the workplace.
- **Structure (VERIFIED).** WordPress with WP Rocket, about 2,502 raw words. JSON-LD includes FAQPage, BreadcrumbList and a SearchAction. The sitemap index has post, page, **ecard**, **industry** and content-type sitemaps (not counted).
- **robots.txt (VERIFIED).** `Disallow:` is empty, so everything is allowed.
- **Pricing.** Earlier session: $6.99–$19.99.

### 9. Memento (adjacent, and a direct content competitor for pillar 02)

- **Positioning (VERIFIED).** The home title is "Group Videos & Shared Albums".
- **Content (VERIFIED).** `https://memento.com/blog/online-birthday-surprise-ideas` has the title "Birthday Surprise Ideas | Memento Blog" and the H1 "8 Online Birthday Surprise Ideas". It has about 1,450 raw words, **only 1 H2**, **no meta description and no canonical** in the raw HTML, and JSON-LD for WebSite, WebApplication and Organization (no Article).
- **Search visibility.** It appeared in my "online birthday surprise website" sample (position not recorded as a ranking).
- **Relevance.** Its URL slug is the same as our pillar 02 slug (`/blog/online-birthday-surprise-ideas`).

### 10. CherishX (adjacent, India)

A "Digital Gifts & Surprises" page (`cherishx.com/experiences/pune/quarantine-surprises`) appeared in the "digital birthday surprise gift online India ₹" sample. **Independent check: that URL now 301-redirects to https://cherishx.com/ (homepage), so the page no longer exists (INCORRECT as a live page).** The result-summary details (song dedication, radio show, e-newspaper) are NOT VERIFIED. Earlier session: a QR-voucher "secret message" priced at ₹399 against ₹599.

## Search visibility samples (own WebSearch, US-only tool, about 15:27–15:28 UTC on 2026-12-04)

These are single samples, not ranking reports. The order is the order the tool listed results, which may not match Google.

| Query | What appeared (observed) | Dedicated surprise-link products present? |
|---|---|---|
| online birthday surprise website | Memento blog, Framer template, Paperless Post (several surprise-party pages), GitHub topic "birthday-gift", VidDay, Surprises.Gift, Kudoboard, Zazzle, Shutterfly, Fiverr, Greenvelope | Surprises.Gift only. Not OurMoments, MailMyCard or MyLifafa |
| personalised birthday website india | giftstoindia24x7 (most results, physical cards), Adobe Express IN, a Google Sites page, Fiverr (India-based seller) | None |
| birthday surprise link for girlfriend | VidDay girlfriend video post (two hostnames), Adobe Express, Under Lucky Stars, AOL, The Knot, Pinkvilla, MomJunction (wishes and long distance), GitHub yourvows/romantica, a Tally.so form | None |
| make a birthday website for someone | Framer (4 templates), GitHub repos, Fiverr (one on hold), codepal.ai, Nicepage, Replit, Wegic, Mobirise, Adobe | None (all build-it-yourself) |
| birthday website maker | Nicepage, Webflow, Wix, Wegic, Replit, Mobirise, Adobe, EventCreate, Framer, Vista, Venngage, Renderforest, PicMonkey, Picsart, Fiverr, DesignCrowd, Canva, Fotor | None |
| digital birthday surprise gift online India ₹ | LBB Delhi digital-gifting article, giftstoindia24x7 (many), FNP via an affiliate page, myheartcraft.com blog, CherishX, Winni 2026 gifting guide, phoolwala article | None |

**What the samples show (VERIFIED for these six samples only).** No ready-made surprise-link product (OurMoments, MailMyCard, JMFY or MyLifafa) appeared for the core "surprise link" or "birthday website" phrasings. The results are filled by builders and templates, group-video and group-card platforms, gift stores and listicles. The format is still unclaimed in these samples, but **this says nothing about search volume or purchase demand (NOT VERIFIED)**.

## 10 gaps MyLifafa can address

| # | Gap | Evidence (observed today unless marked) | Recommended action | Target page |
|---|---|---|---|---|
| 1 | Pillar 02 has a weak incumbent on the same slug | Memento's "8 Online Birthday Surprise Ideas" appeared in the "online birthday surprise website" sample (no ranking measured), with 1 H2, no meta description, no canonical and no Article schema | Publish a deeper pillar 02: one H2 per idea, an answer-first introduction, honest coverage of options that aren't MyLifafa (group video, e-cards, DIY), and a visible FAQ | `/blog/online-birthday-surprise-ideas` (pillar 02 agent) |
| 2 | "Birthday surprise link for girlfriend" is answered by a video guide and wish lists, not by a link product | VidDay's girlfriend video post appeared in the sample (no ranking measured). Pinkvilla, MomJunction and The Knot list wishes. No surprise-link product appeared | Define "birthday surprise link" in the first 50 words, give the steps, link to the girlfriend landing page, and offer a wishes section in your own words | `/blog/digital-birthday-surprise-for-girlfriend` (pillar 03), `/birthday-surprise-for-girlfriend` |
| 3 | Do-it-yourself queries have no honest comparison of the routes | Both DIY samples were all builders, templates, GitHub repos and Fiverr. Wegic's page targets "Online Birthday Store", not gifts | Add a comparison table: template or AI builder, GitHub, freelancer, ready-made link. Compare time, cost, hosting, privacy and expiry, and state our limits: 90-day link, 5 photos, no video upload | `/birthday-website`, `/blog/personalised-birthday-website-guide` (pillar 01) |
| 4 | India-specific "birthday website" intent is unserved | "personalised birthday website india" returned gift stores, Adobe and Fiverr only | Make India-first signals explicit in the title, meta description and first paragraph: ₹199 one-time, Razorpay checkout, WhatsApp sharing, English and Hindi | `/birthday-website`, `/pricing` |
| 5 | Hindi birthday surprise | MailMyCard has Hindi only for invitations (`/hindi-invitation-card`). OurMoments is `lang="en-US"`. Sitemap URLs matching `hindi`, `/hi/` or `hinglish` (VERIFIED by slug only): OurMoments 0, JMFY 0, Surprises.Gift 0, MailMyCard 1 (the invitation page) | Build a Hindi landing page (and later Hindi guides) per INTERNATIONAL_SEO_PLAN.md, written natively rather than machine-translated | New Hindi page (OWNER ACTION REQUIRED: approve the URL scheme and the Hindi copy reviewer) |
| 6 | Honest pricing versus false urgency | OurMoments shows "60% off ₹499" with an "Offer price ends in 10:00" timer (re-observed). JMFY is a ₹99-a-month subscription. MailMyCard is priced in USD first | State one price, one-time, with no timer and no struck-through "MRP", and list what's included and the refund terms from `content/legal/*`. Don't name competitors in the copy | `/pricing`, home FAQ |
| 7 | Structured data parity | MailMyCard: Product, Offer, BreadcrumbList, ItemList. VidDay: FAQPage, Offer, VideoObject. Kudoboard: FAQPage, BreadcrumbList. OurMoments: none | Make sure `/pricing` has Product and Offer (₹199, INR), blog posts have BlogPosting and BreadcrumbList, and FAQPage appears only where the FAQ is visible. **No AggregateRating or Review until real reviews exist** | `server/site/seo.js` (technical agent; recommendation only) |
| 8 | Question-led answer pages for AI and answer engines | MailMyCard runs `/questions/…` pages. VidDay and Kudoboard use FAQPage. Several competitors explicitly allow AI search crawlers in robots.txt | Add question-shaped H2s with 40–60-word answers to the pillars. Consider a "How does a birthday surprise link work?" explainer. Keep search and answer crawlers (OAI-SearchBot, PerplexityBot) allowed; AI-training crawlers are the owner's choice (`AI_TRAINING_CRAWLERS`) | Pillars 01–05, home FAQ, robots.txt (OWNER ACTION REQUIRED: decide `AI_TRAINING_CRAWLERS`) |
| 9 | Midnight or scheduled opening | MailMyCard's page title leads with "opens at midnight". OurMoments has an optional midnight unlock (earlier session). MyLifafa has no scheduling (COMPETITOR_ANALYSIS.md) | Content: in the midnight guide, describe the real workflow honestly (send the link at 12:00 yourself) and don't imply scheduling. Product: decide whether to build a scheduled unlock | `/blog/midnight-birthday-surprise-ideas`; product backlog (OWNER ACTION REQUIRED) |
| 10 | Family and festival relationships | MailMyCard has birthday-card pages for mom and dad. OurMoments added `/raksha-bandhan/`. MyLifafa has girlfriend, boyfriend, best friend, husband and wife pages, but nothing for mum, dad, sister or brother | Build mum, dad, sister and brother birthday-surprise pages only with distinct content (different reasons, examples and tone), not templated copies | New landing pages (future sprint) |

**Two more gaps, not ranked.**

- **Privacy as a selling point.** JMFY and MailMyCard keep private user pages and media out of crawls (`/personal-site/`, `/moments-media/`, `/uploads/`). MyLifafa's `/g/` links are PIN-locked and noindex, per the brief. State this plainly on landing pages.
- **robots.txt detail where we are already ahead (VERIFIED).** JMFY, VidDay and Surprises.Gift name AI crawlers in their own groups containing only `Allow: /`. Under RFC 9309 a crawler follows only the most specific group that matches it, so those named bots are not bound by the `User-agent: *` disallows (for example JMFY's `/personal-site/` and VidDay's `/api/`). MyLifafa's `robotsTxt()` (`server/site/seo.js`, lines 263–291 at verification time) repeats the private-path rules (`/api/`, `/m/`, `/u/`, `/dev/`) in every named group. It deliberately leaves `/g/` out and relies on PIN plus noindex, which is right because a disallowed URL can't show its noindex. No change is needed: keep this pattern if new bots are added.
- **One-to-one versus group.** VidDay, Kudoboard and Memento own group gifts. Position MyLifafa as the personal, single-sender option in a "solo vs group birthday surprise" guide. Adding contributions from friends is a product decision for the owner, not a promise.

## Backlink and mention opportunities (observed only)

These are pages seen in today's samples. None was contacted, and no link exists.

- **LBB Delhi, "Friend's Birthday Coming Up? Surprise Them With These Digital Gifting Options".** https://lbb.in/delhi/digital-gifting-for-birthdays, from the "digital birthday surprise gift online India ₹" sample. Independent check: 200 (redirects to the trailing-slash URL), H1 as quoted, title "Digital Gifting Options For Birthdays | LBB"; its meta description refers to the quarantine and dateModified is 2023-06-27, so it is an old pandemic-era list. Which products it lists is NOT VERIFIED. Pitch for inclusion (OWNER ACTION REQUIRED).
- **myheartcraft.com (HeartCraft): NOT a backlink prospect (corrected).** https://myheartcraft.com/blog/personalized-digital-gifts resolves 200 (title verified). But the HeartCraft homepage title is "Personalized Digital Cards for People You Love" and it sells birthday digital cards opened on a phone with no app, so it is a direct competitor (not analysed in this file) and, per the backlink file's own exclusion rule, will not link to us.
- **Winni, "Complete Guide to Birthday Gifting in India (2026 Edition)".** https://www.winni.in/celebrate-relations/complete-guide-to-birthday-gifting-in-india-2026-edition/, same sample. Independent check: 200, H1 as quoted, dateModified 2026-04-02. A gift retailer's guide, so inclusion is unlikely; the backlink file excludes retailer blogs.
- **GitHub topic "birthday-gift".** https://github.com/topics/birthday-gift, from the "online birthday surprise website" sample. Open-sourcing a small piece, such as the cake animation, could earn a natural profile link.
- **Template galleries (Framer, Webflow).** NOT APPLICABLE: they are marketplaces for builders, not for a hosted product.
- **Earlier session (not re-checked):** Product Hunt, Telangana Today and YourStory founder pitches, GyFTR and Stashfin last-minute gift lists, Peerlist.

## Not done / limits

- **Not re-fetched:** pricing pages for MailMyCard tiers, Surprises.Gift, Kudoboard and VidDay. Their tier details rely on the earlier session.
- **Not checked:** Fiverr, CherishX, Paperless Post, Adobe Express, Mobirise, Replit and Nicepage pages.
- **Not counted:** sub-sitemaps for Kudoboard, VidDay (other than the blog) and Surprises.Gift (beyond the one file).
- **No Google India sample:** the search tool is US-only. Running the six queries from an Indian IP or in Search Console is OWNER ACTION REQUIRED.
- **Not measured** (no tool access): backlinks, domain authority, traffic and keyword volumes for any competitor. All NOT VERIFIED.

## Independent verification (2026-12-04)

Verifier re-fetched every cited competitor URL, sitemap and robots.txt at 15:36–15:41 UTC (`curl -sIL`/`-sL`, UA "MyLifafaVerify/1.0"), and parsed them with a Node script.

- **VERIFIED (re-observed):** all 9 fetched competitor sites resolve 200 and match their brand (title or og:site_name). Titles, H1s, meta descriptions, JSON-LD types and price strings quoted for OurMoments, MailMyCard, JMFY, Surprises.Gift, VidDay, Kudoboard, Memento, Wegic and Framer match. Sitemap counts match: OurMoments 23 pages and 1 post (`/hello-world/`), MailMyCard 356 (40 birthday, 77 blog/guide), JMFY 111 (79 blog), Surprises.Gift 131 (34 birthday), VidDay index 5 and blog 184, Kudoboard index 5. The robots.txt descriptions match. Word counts differ by under 7% with a different tokenizer (approximate, as labelled).
- **INCORRECT, corrected:** the CherishX page cited in rows 10 and §10 now 301-redirects to the homepage, so it is dead. The brand site exists.
- **INCORRECT, corrected:** myheartcraft.com was listed as a backlink prospect, but HeartCraft sells personalised digital birthday cards, so it is a competitor. It was moved out of the prospect list.
- **UNSUPPORTED, removed:** "listed first" and "appeared first" in the gap table, §7 and §9. These are positional (ranking-style) claims from a US-only tool sample. Presence in a sample is kept. The verifier did not re-run the six WebSearch samples: NOT TESTED.
- **INCORRECT, corrected:** the `seo.js` line reference 262–291 is now 263–291.
- **Updated:** the LBB digital-gifting and Winni pages were fetched; both resolve 200.
- **NOT VERIFIED (unchanged):** the "earlier session" claims, Fiverr (truncated URL, not fetched) and every search-sample observation.
