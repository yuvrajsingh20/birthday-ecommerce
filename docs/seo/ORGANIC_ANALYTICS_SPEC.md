# Organic analytics spec

## Principles

1. **Off until configured.** No analytics script loads, and no analytics cookie is set, unless `GA4_MEASUREMENT_ID` is set.
2. **No personal data, ever.** No names, letters, reasons, captions, photos, PINs, hints, phone numbers, emails or gift links reach analytics. This is enforced in code, not left to convention, and tested end to end (`tests/e2e.mjs --gacheck`).
3. **Revenue comes from the server.** `purchase` is sent by the server after the payment signature or webhook is verified, once per gift. It is never sent from the browser.

## Implementation

| Piece | File |
|---|---|
| Browser: GA4 loader, allow-listed `track()`, URL and title sanitising, traffic classification, first-touch attribution | `public/js/core/analytics.js` |
| Marketing pages: page view, landing view, CTA and demo clicks, article view | `public/js/site.js` (CTAs carry `data-track` and `data-cta`) |
| Builder milestones and begin_checkout | `public/js/builder/main.js` |
| Attribution sent with a new gift | `public/js/core/api.js` (`createGift`) |
| Link shared | `public/js/builder/share.js` (payments workstream) |
| Recipient opened | `public/js/gift.js` |
| Demo started | `public/js/demo.js` |
| Attribution cleaning and server-side purchase | `server/analytics.js`, called on activation |
| Offline report from gift records | `scripts/organic-report.mjs` |

## Events

| Event (spec name) | GA4 name sent | When | Parameters |
|---|---|---|---|
| page_view | `page_view` | Every page that loads analytics (manual, so the location can be cleaned first) | `page_type` |
| organic_landing_page_view | `organic_landing_page_view` | First page of a visit, when the referrer is a search engine or AI assistant | `page_type`, `source_type` (`search` or `ai_assistant`) |
| CTA click | `cta_click` | Click on any "Create" CTA | `cta_location` (hero, header, sticky, pricing, closing, article, inline, 404), `link_path` |
| Demo click | `demo_click` | Click on "See an example" | `cta_location` |
| blog_article_view | `blog_article_view` | Article page load | `link_path` |
| birthday_create_started | `birthday_create_started` | First "Continue" from step 1, once per draft | `step`, `lang` |
| birthday_details_completed | `birthday_details_completed` | Letter step completed, once per draft | `photo_count`, `reason_count`, `has_age` |
| birthday_preview_viewed | `birthday_preview_viewed` | Preview film starts, once per draft | `lang` |
| checkout_started | **`begin_checkout`** (GA4 recommended ecommerce name) | Checkout sheet opens | `value`, `currency` |
| purchase | **`purchase`** (server, Measurement Protocol) | Payment verified (signature, webhook or reconcile). Razorpay only, never demo. | `transaction_id`, `value`, `currency`, `items`, `gift_language`, `landing_page`, `traffic_type`, `session_id` |
| birthday_link_shared | `birthday_link_shared` | WhatsApp share or copy link in the share sheet | `method` (`whatsapp`, `copy`) |
| birthday_experience_opened | `birthday_experience_opened` | Recipient unlocks the gift and the film starts | `lang`, `photo_count` |
| Demo started | `demo_started` | `/demo` film starts | `lang` |

Every event also carries `page_type`: home, landing, article, blog, builder, gift, demo or not_found.

## Privacy controls

These are enforced in `analytics.js`:

- **Parameter allow-list:**
  - Allowed keys: `page_type`, `cta_location`, `step`, `method`, `traffic_type`, `source_type`, `lang`, `value`, `currency`, `photo_count`, `reason_count`, `has_age`, `cake`, `link_path`.
  - Values must be numbers, booleans or short tokens matching `[A-Za-z0-9_\-./[\]]{1,60}`. No spaces, so free text can't pass.
- **`page_location` and `page_referrer`:**
  - Reduced to the path, with `/g/<id>` replaced by `/g/[gift]` and `/m/…` and `/u/…` masked.
  - Query strings keep only `utm_*` and `lang`.
  - Cross-origin referrers keep only their origin.
- **`page_title`:** fixed labels on the builder ("Create a birthday surprise"), gift ("Birthday surprise") and demo pages, because their tab titles contain the recipient's name.
- **Google settings:** `allow_google_signals: false` and `allow_ad_personalization_signals: false`.
- **Referrers:** the gift page sends no full referrer (`<meta name="referrer" content="strict-origin">`), and its "make one" links use `rel="noreferrer"`.
- **Server purchase:**
  - `transaction_id` is `bs_` plus a hash of the gift ID. The gift ID itself is the private link, and the order ID is not sent either.
  - `client_id` is the browser's GA ID or a random one.
  - Covered by `tests/unit/seo-privacy.test.mjs`.

## Attribution

A visit's first page records the landing data in `sessionStorage` (`bd.attr.v1`):

- the landing path;
- the traffic type:
  - `search`: Google, Bing, DuckDuckGo, Yahoo, Yandex, Ecosia, Baidu, Brave, Startpage, Qwant;
  - `ai_assistant`: chatgpt.com, perplexity.ai, copilot.microsoft.com, gemini.google.com, claude.ai, you.com, phind.com, meta.ai, chat.deepseek.com, grok.com, or a `utm_source` naming one;
  - `social`;
  - `referral`;
  - `campaign`: `utm_medium` other than organic;
  - `direct`;
- the referrer host;
- the `utm_source`, `utm_medium` and `utm_campaign` values.

`createGift()` sends that record plus the GA client and session IDs (from the `_ga` cookies). The server keeps only fields that match strict patterns (`cleanAttribution`) and stores them on the gift as `gift.analytics`. The purchase event then carries `session_id`, `landing_page` and `traffic_type`.

**Limits, stated honestly:**

- Referrers are often stripped: by in-app browsers (WhatsApp, Instagram), privacy browsers and some AI apps. That traffic shows as `direct`, so AI-referral numbers are a lower bound.
- `sessionStorage` is per tab. The builder opened in a new tab from a landing page starts a new record (internal links open in the same tab, so this is rare).
- Without consent to GA cookies, or with ad blockers, GA sees fewer users. The server-side purchase still counts revenue, but without a source when no client ID is available.

## GA4 property setup (owner)

1. Create a GA4 property with reporting time zone India and currency INR, and a Web data stream for the production domain.
2. Set `GA4_MEASUREMENT_ID=G-…`.
3. Create a Measurement Protocol API secret (Admin → Data streams → stream → Measurement Protocol API secrets) and set `GA4_API_SECRET`. It is server-side only; never expose it to the browser.
4. **Required: in the stream's Enhanced measurement settings, turn off:**
   - **Outbound clicks.** The share sheet's WhatsApp button is an outbound link (`wa.me/?text=…`) whose URL contains the gift link and the recipient's name. Outbound-click tracking would send that URL to Google.
   - **Form interactions.**
   - **Site search.**
   - **Page changes based on browser history events.** Our page views are sent manually with cleaned URLs, and the builder uses history entries for its preview.

   These events are generated inside Google's tag and **cannot be filtered by our code**. `tests/e2e.mjs --gacheck` stubs the tag, so it cannot catch them either. Scrolls and file downloads are harmless and can stay on.
5. **Custom dimensions** (event scope): `page_type`, `cta_location`, `traffic_type`, `source_type`, `landing_page`, `method`, `gift_language`. **Custom metrics:** `photo_count`, `reason_count`.
6. **Key events (conversions):** `purchase`, plus `begin_checkout` and `birthday_preview_viewed` as micro-conversions.
7. Link Search Console ([SEARCH_CONSOLE_SETUP.md](SEARCH_CONSOLE_SETUP.md)).
8. Data retention: 14 months. Do not enable Google signals.
9. **Consent:** no banner and no Consent Mode are implemented yet. Before turning GA on, decide with legal advice how India's Digital Personal Data Protection Act and its rules apply to analytics cookies. **A consent banner with Consent Mode is required before targeting the UK or EU.** Make sure the privacy policy (payments and compliance workstream) describes exactly the data listed above.

## Reports to build

| Question | Where |
|---|---|
| Organic sessions and users | GA4 Acquisition → Traffic acquisition, Session default channel group = Organic Search |
| Branded vs non-branded search | Search Console Performance, filtering queries containing or not containing the brand name |
| Landing page performance | GA4 Landing page report, filtered to Organic Search. Search Console Pages. |
| Funnel | GA4 funnel exploration: `organic_landing_page_view` or `page_view` (landing) → `cta_click` → `birthday_create_started` → `birthday_details_completed` → `birthday_preview_viewed` → `begin_checkout` → `purchase` |
| Organic conversion rate and revenue | Purchases and revenue with channel Organic Search. Or offline: `node scripts/organic-report.mjs --days 30`. |
| Search impressions and clicks | Search Console (or the GA4 Search Console report once linked) |
| AI referrals | GA4 exploration on `source_type = ai_assistant`, or session source matching the AI hosts. `organic-report.mjs` "Traffic type" table. |
| Sharing and opening | `birthday_link_shared` by `method`; `birthday_experience_opened`, roughly opens per purchase |

## Testing

```bash
GA4_MEASUREMENT_ID=G-TEST12345 PORT=3000 npm start &
node tests/e2e.mjs --base http://localhost:3000 --lang en --gacheck
```

Google's tag is stubbed and nothing is sent to Google. The test prints every event recorded and fails if any call contains the test names, the PIN or the gift ID. On 4 December 2026 it recorded 11 calls with events page_view, birthday_create_started, birthday_details_completed, birthday_preview_viewed, begin_checkout and birthday_experience_opened in English/desktop and Hindi/mobile runs, with no leaks.

## Meta Pixel and Conversions API

On when `META_PIXEL_ID` is set; the server side also needs `META_CAPI_TOKEN` (see `.env.example`).

| Step | Event | Browser (`public/js`) | Server (`server/meta.js`) |
|---|---|---|---|
| Any page except gift pages | PageView | inline base code in `<head>` (`server/meta-pixel.js`) | — |
| Builder loads | ViewContent | `builder/main.js` boot | — |
| Preview of the finished surprise | AddToCart (once per draft) | `builder/main.js` launchFilm | — |
| Checkout sheet opens | InitiateCheckout | `builder/main.js` startCheckout | — |
| Pay pressed, Razorpay order created | AddPaymentInfo | `builder/checkout.js` | POST /api/gifts |
| Payment verified | Purchase | `/thank-you` (`builder/main.js`) | `orders.activate()`: confirm, webhook or reconcile |

- **Deduplication:** the browser and server copies share an event id (`payinfo_…`/`purchase_…`, a hash of the gift id, never the id itself), returned by POST /api/gifts and kept in `bd.order.v1`. Meta keeps one copy per id.
- **Matching:** the server sends the buyer's email and Indian mobile (SHA-256, normalised as Meta requires: `91` + 10 digits), `_fbp`/`_fbc`, and the IP and user agent of the request that created the order. The browser gives the pixel the same email/phone (`setMetaUser`, hashed by the pixel) before AddPaymentInfo and Purchase. The IP, user agent and browser ids are dropped from the gift once the Purchase is reported, or when its content is purged.
- **Never sent:** names, messages, photos, PINs, gift ids or links. `fbq('set','autoConfig',false,id)` keeps the pixel from scraping page text, button labels and metadata (it used to report the footer's support email as every visitor's email). No pixel on `/g/…`.
- **Values:** the amount actually charged (₹79 with the comeback offer), INR, product id `birthday-surprise`.
- **Reliability:** server sends run through `runAfterResponse()` (`server/background.js`, Next's `after()`), so Vercel doesn't freeze them mid-request; one retry on network errors, 429 and 5xx.
- **Tests:** `tests/unit/meta-capi.test.mjs`, `tests/compliance/meta.test.mjs` (mock Graph API through `META_GRAPH_BASE`, honoured outside production only).
