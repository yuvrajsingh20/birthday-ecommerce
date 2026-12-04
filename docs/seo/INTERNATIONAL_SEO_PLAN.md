# International SEO plan

**Current state:** one market (India), one public language (English, `en-IN`), prices in INR, payments through Razorpay. The product itself (builder and film) is bilingual English and Hindi. There is no hreflang, because no genuinely localised alternate pages exist yet. Adding hreflang to pages that differ only in a flag would be wrong.

## Phase 1: Hindi within India (recommended next)

This is the clearest gap: no competitor reviewed has a Hindi interface, and Hindi and Hinglish queries exist ("birthday surprise kaise de", "बर्थडे सरप्राइज कैसे दे", "husband / wife / boyfriend ko birthday surprise kaise de").

**URLs and content**
- Hindi pages go under `/hi/`: `/hi/` (home), `/hi/birthday-surprise-kaise-de`, and so on.
- Each must be written by a fluent writer for Hindi readers: Hindi ideas, Hindi example reasons and letters. Not a machine translation of the English page.
- Hinglish ("kaise de") is how many people type. Decide per page whether the audience is Devanagari Hindi or Roman Hinglish, and title pages the way that audience searches.

**hreflang**
- Add it only between true equivalents (for example `/` and `/hi/`): `en-IN`, `hi-IN` and `x-default` (English).
- Every page in a pair must list itself and the other. Google ignores one-way tags.

**Code changes needed** (small)
- a `lang` field in front matter, used for `<html lang>`, `og:locale` (`hi_IN`) and `inLanguage`;
- an `alternates` field, rendered as `<link rel="alternate" hreflang>`;
- the builder opened with `?lang=hi` from Hindi pages.

**Fonts:** marketing pages self-host only the Latin subset. Add Devanagari subsets of Baloo 2 and Nunito (or Mukta) for Hindi pages.

## Phase 2: English-speaking markets (US, UK, Canada, Australia)

Only start when there is a genuine plan for each market. Questions to answer per market:

| Area | Questions |
|---|---|
| **Currency and pricing** | Price in local currency (USD, GBP, CAD, AUD), not converted INR. Is ₹199 positioning (cheap, impulse) right, or should it be priced like peers ($5–$10)? |
| **Payments** | Can the Razorpay account accept international cards? Is international activation needed, and what are the fees? Or use a second provider with Apple Pay, Google Pay and PayPal. Tax: VAT/GST on digital services sold to consumers (the UK, EU and Australia tax digital supplies to consumers where the buyer lives). |
| **Language** | US spelling for the US ("personalized", "favorite"). British spelling for the UK, Australia and Canada (mostly). Different idioms: "mum" and "mom", "candles" are the same. Builder strings too. |
| **Birthday habits** | The midnight wish is mainly a South Asian habit. Western markets lean on group cards, video montages and "Happy birthday" on the morning of the day. Content must reflect that, not reuse India pages. |
| **Support** | Time-zone coverage for WhatsApp or email support, and response times. |
| **Refunds and consumer law** | UK and EU digital-content rules (the right to cancel and how it is waived when delivery starts; refunds for faulty digital content), Australian Consumer Law, US state rules. These need legal review. |
| **Privacy and consent** | UK GDPR and EU GDPR need consent before analytics cookies: a consent banner and Google Consent Mode before GA4 runs there. |
| **Competition** | Group-card and video-montage products (Kudoboard, GroupTogether, VidDay) are mature there. Position on the interactive, personal, one-to-one film. |

**URL structure:** subfolders on the one domain (`/us/`, `/uk/`, `/au/`, `/ca/`, or `/en-gb/` and so on) keep all authority on one site and are simplest to run. Country-code domains only if there is a local entity and budget to build each one up separately.

**hreflang example (only when the pages exist and differ for real):**

```html
<link rel="alternate" hreflang="en-IN" href="https://<domain>/">
<link rel="alternate" hreflang="hi-IN" href="https://<domain>/hi/">
<link rel="alternate" hreflang="en-GB" href="https://<domain>/uk/">
<link rel="alternate" hreflang="en-US" href="https://<domain>/us/">
<link rel="alternate" hreflang="x-default" href="https://<domain>/">
```

**Don't:**
- create country pages that only change the currency symbol;
- redirect by IP address (crawlers mostly come from the US, so the India pages would be hidden from them). Offer a country switch instead;
- put the INR price in structured data on non-India pages.

## What's already ready for expansion

- `SITE_URL` and all absolute URLs are configurable. Nothing is hard-coded to a domain.
- Copy pulls price, currency-sensitive text and limits from config tokens.
- The content system can hold per-market folders (`content/pages/uk/…` with `path: "/uk/..."`).
- Analytics records landing pages and traffic type. Add a `market` parameter when markets exist.
