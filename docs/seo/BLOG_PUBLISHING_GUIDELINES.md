# Blog and page publishing guidelines

For anyone adding or editing an article or landing page. Content lives in the repository as HTML files with JSON front matter. There is no CMS: a deploy publishes it.

## 1. Where files go

| Kind | Folder | URL |
|---|---|---|
| Article | `content/blog/<slug>.html` | `/blog/<slug>` |
| Landing or info page | `content/pages/<name>.html` | the `path` in front matter |
| Policy page | `content/legal/<name>.html` | the `path` in front matter |

We use HTML rather than Markdown for two reasons: the server stays dependency-free, and this repository's `.gitignore` excludes `*.md`.

## 2. Front matter (articles)

```html
<!--
{
  "slug": "how-to-surprise-someone-online",
  "title": "How to Surprise Someone on Their Birthday Online",
  "description": "140–158 characters. What the reader gets, in plain words. Include the main phrase once, naturally.",
  "h1": "How to surprise someone on their birthday, online",
  "intro": "One or two sentences shown under the H1.",
  "breadcrumb": "Surprise someone online",
  "published": "2026-12-20",
  "updated": "2026-12-20",
  "category": "Ideas",
  "tags": ["online birthday surprise", "long distance"],
  "image": "scene-memories",
  "imageAlt": "What the image actually shows",
  "status": "draft",
  "related": ["/blog/long-distance-birthday-surprise-ideas", "/digital-birthday-gifts"],
  "keywords": { "primary": "how to surprise someone on their birthday online", "secondary": [] }
}
-->
```

| Field | Required | Notes |
|---|---|---|
| `slug` | articles | Lowercase words joined by dashes. Becomes `/blog/<slug>`. **Never change it after publishing** (or add a redirect). |
| `path` | pages | Clean lowercase path, no trailing slash |
| `title` | yes | The `<title>` tag. Aim for 60 characters or fewer. " \| brand" is added only when the total stays within 65 characters. Set `"titleAbsolute": true` to never add it. |
| `description` | yes | Meta description, 140–158 characters, unique |
| `h1` | yes | The visible headline. Unique. Exactly one per page (the template adds it). |
| `intro` | no | Shown under the H1. May contain `{{tokens}}`. |
| `published` / `updated` | articles | `YYYY-MM-DD`. Change `updated` only for real edits: it feeds the sitemap `lastmod` and the article schema. |
| `author` | no | Leave out for "The [brand] team". For a real person: `{ "type": "Person", "name": "Asha Rao", "url": "/about" }`. Only real people, with their consent. |
| `category`, `tags` | no | Category shows beside the date on the article's card on `/blog`. Tags go into the Article schema keywords. |
| `image`, `imageAlt` | no | A name from `public/img/site/manifest.json`. Alt text describes the image, not the keyword. |
| `canonical` | no | Only for something first published elsewhere: an absolute `https://` URL. The page is then kept out of the sitemap. |
| `status` | no | `published` (default) or `draft`. Drafts render locally with a banner and are **never** served in production. |
| `indexable` | no | `false` gives `noindex, follow` and keeps the page out of the sitemap |
| `faqs` | pages | `[{ "q": "…", "a": "<p>…</p>" }]`, rendered where `<!--@faq-->` appears. Questions must be real and answers accurate. |
| `related` | no | 2–4 paths, rendered as cards |
| `hero` | pages | `{ "image": "scene-cake", "alt": "…", "cta": true, "tone": "peach", "envelope": "For your wife" }`. `tone` is the colour behind it (`blue`, `peach` or `lavender`), `envelope` the words written on the envelope. Both are optional. |
| `navLabel`, `breadcrumb`, `eyebrow`, `closingCta`, `closingTitle`, `stickyCta` | no | Presentation. An `eyebrow` that starts with "For " is written on the envelope; any other is not shown. |
| `keywords` | no | Documentation only. Never rendered (there is no meta keywords tag). |

The JSON must be valid. Use typographic quotes (“ ” ’) in text, or escape straight double quotes as `\"`.

## 3. Body

- Articles: plain prose HTML with `<h2>`, `<h3>`, `<p>`, `<ul>`, `<ol>`, `<blockquote>`, `<table>`. Start with a short-answer box: `<div class="tldr"><p><strong>Short answer:</strong> …</p></div>`.
- Pages: sections `<section class="band">` or `<section class="band band--soft">` (alternate them), each containing `<div class="wrap narrow">`.
- Numbered ideas: `<ol class="idea-list"><li><h3>…</h3><p>…</p></li></ol>`. To continue numbering in a later list, use `<ol class="idea-list" start="6">`.
- Components, each on its own line:
  - `<!--@cta {"where":"mid"}-->`
  - `<!--@steps-->`
  - `<!--@pricing-->`
  - `<!--@privacy-->`
  - `<!--@inside-->`
  - `<!--@demo-->`
  - `<!--@faq-->`
  - `<!--@related-->`
  - `<!--@shot {"name":"scene-letter","alt":"…","caption":"…"}-->`
  
  An unknown component shows a visible marker, and `tests/seo.mjs` fails on it.
- Tokens, filled from server config so facts can't go stale: `{{price}}`, `{{mrp}}`, `{{linkLife}}` ("1 year"), `{{photos}}`, `{{reasons}}`, `{{letterMax}}`, `{{brand}}`, `{{createUrl}}`, `{{year}}`. Never type the price or limits by hand.
- Links: relative paths (`/birthday-surprise-for-wife`) with descriptive anchor text. External links only to sources you would trust yourself.
- No inline scripts, iframes or tracking pixels. The content security policy blocks them anyway.

## 4. Images

- Product screenshots: `npm run images -- --shots <film-walk dir> --base http://localhost:3000` regenerates `public/img/site/` and `manifest.json`.
- A new image needs:
  - a WebP at 300, 450 and 600 px wide (or the sizes that fit its layout);
  - a descriptive file name (`scene-letter-600.webp`, not `IMG_2041.webp`);
  - a manifest entry with `w`, `h`, `src`, `variants` and `alt`.
- Only use images you own or are licensed to publish. No photos of real customers without written permission.

## 5. Quality bar (all must be true)

- [ ] It answers a question someone really asks. Check [KEYWORD_RESEARCH.md](KEYWORD_RESEARCH.md) or support chats.
- [ ] It doesn't target the same query as an existing page ([KEYWORD_TO_PAGE_MAPPING.md](KEYWORD_TO_PAGE_MAPPING.md)).
- [ ] The first 100 words answer the question.
- [ ] Every idea is concrete enough to act on today. Examples are original.
- [ ] Product facts are true today: no scheduling, no own music, one sender, sealed after payment, up to {{photos}} photos, the preview first and the PIN after it, a link open for {{linkLife}}, ₹{{price}}. Never "forever" or "never expires". See the facts list in [AEO_IMPLEMENTATION.md](AEO_IMPLEMENTATION.md).
- [ ] The product is mentioned at most once or twice, in a section where it genuinely helps.
- [ ] **None of these:** invented statistics, studies, experts, quotes, testimonials, reviews, customer counts, awards, fake urgency or discounts.
- [ ] Indian English with British spelling. No filler ("in today's digital age", "look no further", "unforgettable", "delve", "elevate", "seamless"). Plain punctuation.
- [ ] Inclusive: don't assume genders or family set-ups beyond what the page is about.

## 6. Publishing workflow

1. Write with `"status": "draft"` and run the server locally (`SEO_INDEXING=on npm start`). Drafts show at their URL with a banner.
2. Read it on a phone-sized window. Check the title and description in the page source.
3. Set `"status": "published"` and run:
   ```bash
   npm run test:unit
   node tests/seo.mjs --base http://localhost:3000
   ```
   These check titles, descriptions, H1s, canonicals, links, images, schema, duplicates and orphans.
4. Commit and deploy. The sitemap, `/blog`, the footer and `llms.txt` update automatically.
5. Run `npm run indexnow` (Bing and others). For important pages, use "Request indexing" in Search Console.
6. After four weeks, check the page in Search Console (impressions, queries) and adjust the title or description if the queries differ from what you expected.

## 7. Updating and removing

- **Updating:** edit, change `updated`, test, deploy.
- **Removing:** delete the file and add a 301 to the closest page in `content/redirects.json` (`"/old-path": "/new-path"`). Removal without a redirect turns external links into 404s.
- **Renaming a URL:** never do this without a 301.
