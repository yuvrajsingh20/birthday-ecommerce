# Performance audit

## How these numbers were measured

- Lighthouse 12 in headless Chrome against a local server (`NODE_ENV=development`, `SEO_INDEXING=on`), 4 December 2026.
- Mobile runs use Lighthouse's default simulated mid-range phone on a throttled 4G connection. Desktop uses `--preset=desktop`.
- **These are lab numbers on localhost:**
  - no real network distance;
  - no CDN;
  - no real devices;
  - no field data. The site has no live traffic yet, so there is no Chrome UX Report data and no Search Console Core Web Vitals data.
- **INP cannot be measured in the lab.** Total Blocking Time is reported as its lab proxy.
- **Expect production numbers to differ.** Re-measure on the live domain ([section 5](#5-after-launch)).

Thresholds for a "good" Core Web Vitals rating (75th percentile of real users): LCP ≤ 2.5 s, INP < 200 ms, CLS < 0.1.

## 1. Before

The old home page was the builder: an empty `#app`, five stylesheets and six Google Font families. Today the same HTML is served at `/birthday`, so it serves as the baseline:

| Page | Perf | A11y | BP | SEO | LCP | FCP | TBT | CLS | Weight |
|---|---|---|---|---|---|---|---|---|---|
| `/birthday` (old home page, mobile) | 98 | 95 | 100 | 66* | 2.0–2.1 s | 1.8–1.9 s | 0 ms | 0.016 | 255 KB |

\* SEO 66 is now intentional: the builder is `noindex`. Before this work, the home page had no crawlable text or links at all, whatever its score.

Main opportunity flagged: about 860 ms of render-blocking resources (Google Fonts CSS plus five stylesheets).

## 2. After: marketing pages

| Page | Mode | Perf | A11y | BP | SEO | LCP | FCP | TBT | CLS | Weight |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | mobile | 100 | 100 | 100 | 100 | 1.9 s | 0.9 s | 0 ms | 0 | 257 KB |
| `/birthday-website` | mobile | 100 | 100 | 100 | 100 | 1.7 s | 0.8 s | 0 ms | 0 | 130 KB |
| `/digital-birthday-gifts` | mobile | 100 | 100 | 100 | 100 | 1.7 s | 0.9 s | 0 ms | 0 | 115 KB |
| `/birthday-surprise-for-girlfriend` | mobile | 100 | 100 | 100 | 100 | 1.7 s | 0.9 s | 0 ms | 0 | 115 KB |
| `/blog` | mobile | 100 | 100 | 100 | 100 | 1.8 s | 0.9 s | 0 ms | 0 | 206 KB |
| `/blog/what-to-write-in-a-birthday-letter` | mobile | 100 | 100 | 100 | 100 | 1.7 s | 0.9 s | 0 ms | 0 | 124 KB |
| `/blog/long-distance-birthday-surprise-ideas` | mobile | 100 | 100 | 100 | 100 | 1.7 s | 0.9 s | 0 ms | 0 | 113 KB |
| `/` | desktop | 100 | 100 | 100 | 100 | 0.4 s | 0.3 s | 0 ms | 0 | 186 KB |
| `/blog/how-to-write-reasons-why-i-love-you` | desktop | 100 | 100 | 100 | 100 | 0.4 s | 0.3 s | 0 ms | 0 | 104 KB |

App pages, which are not search landing pages and whose code is unchanged:

| Page | Mode | Perf | A11y | BP | SEO | LCP | FCP | TBT | CLS | Weight |
|---|---|---|---|---|---|---|---|---|---|---|
| `/birthday` | mobile | 98 | 95 | 100 | 66 (noindex) | 2.0 s | 1.8 s | 0 ms | 0.016 | 255 KB |
| `/demo` | mobile | 92 | 95 | 100 | 66 (noindex) | 3.2 s | 1.8 s | 0 ms | 0 | 392 KB |

## 3. What was done

| Change | Effect |
|---|---|
| Server-side rendering of public pages | Content is in the first response. LCP is the hero text or image, with no JavaScript in the critical path. |
| Brotli/gzip for all text (HTML, CSS, JS, JSON, SVG, XML) | The server previously sent everything uncompressed. This also speeds up the builder and gift pages. |
| `site.css` inlined (about 4 KB compressed) | No render-blocking stylesheet request on marketing pages. FCP went from 1.1 s to 0.9 s. |
| Self-hosted Baloo 2 and Nunito (variable, Latin only, about 72 KB total), both preloaded, `font-display: swap` | No third-party font CSS. Removing the font-swap reflow took the article CLS from 0.171 to 0. |
| Product screenshots as responsive WebP (300/450/600 w) with width and height, lazy below the fold, `fetchpriority=high` on the hero | No layout shift from images. Phones download about 10–25 KB per screenshot. |
| Article images in a fixed-size phone frame | A large full-width image was being pushed down by the text reflow (CLS 0.171 → 0) |
| Content-hashed `?v=` URLs with year-long `immutable` caching for fonts and images, ETag and 304 for HTML | Repeat visits revalidate only the HTML |
| One small module script, analytics only | 0 ms Total Blocking Time |
| Darker secondary text, a real list for the screenshot strip | Accessibility 96 → 100 |

## 4. Remaining opportunities

1. **Image encoding:** Lighthouse estimates about 120 KB of savings on the home page from better image formats. ffmpeg 4.4 on this machine cannot write AVIF. With ffmpeg 6+ (or `sharp`), add AVIF variants and a `<picture>` element in `img()` (`server/site/layout.js`).
2. **The builder (`/birthday`) and `/demo`** still load six Google Font families and five stylesheets (FCP 1.8 s). They are `noindex`, so this doesn't affect search, but it does affect conversion. Options, each needing a visual check because the film uses these fonts:
   - self-host the fonts actually used;
   - load the scene fonts only when the film starts;
   - merge `tokens.css`, `base.css` and `builder.css`.
3. **CDN:** put the site behind a CDN that respects `Cache-Control`. HTML is `public, max-age=300` and fonts and images are immutable. Keep `/g/`, `/m/`, `/u/` and `/api/` uncached, which their headers already ensure.
4. **INR prices and copy are server-rendered**, so there's no client fetch of `/api/config` on marketing pages. Keep it that way.

## 5. After launch

- **Lab:** run Lighthouse on the live URLs (PageSpeed Insights, https://pagespeed.web.dev) for `/`, one landing page and one article, on both mobile and desktop. Record the results here with the date.
- **Field:** after about 28 days of traffic, check Search Console → Core Web Vitals and PageSpeed Insights "Discover what your real users are experiencing". Pages with too little traffic won't have field data, which is normal for a new site.
- **INP:** watch it in the field once there is data. There is almost no JavaScript on marketing pages; the builder and film are where interaction cost lives.
