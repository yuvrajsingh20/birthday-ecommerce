# Bing Webmaster Tools setup

Bing powers Bing search and grounds Microsoft Copilot answers, and DuckDuckGo and others use its index. Set it up as soon as Search Console is verified.

## 1. Add the site

Pick one method at https://www.bing.com/webmasters:

- **Import from Google Search Console (fastest):** sign in, choose Import, and allow access. Verified sites and their sitemaps are imported, and imported sites need no separate Bing verification. Analytics data is not imported.
- **HTML meta tag:** Bing shows `<meta name="msvalidate.01" content="TOKEN">`. Set `BING_SITE_VERIFICATION=TOKEN` (the content value only), restart, check the home page source, then click Verify.
- **XML file or DNS CNAME:** also supported. Use them if you prefer not to change environment variables.

## 2. Sitemap and IndexNow

1. Submit `https://<domain>/sitemap.xml` under Sitemaps (if it wasn't imported).
2. **IndexNow:** tells Bing and other participating engines immediately when URLs change. A `200` or `202` response means "received", not "indexed".
   1. Choose a key of 8–128 letters, digits or dashes. Any random string works, for example the output of `node -e "console.log(require('crypto').randomUUID())"`.
   2. Set `INDEXNOW_KEY=<key>` in production and deploy. Check that `https://<domain>/<key>.txt` returns the key.
   3. After each deploy that adds or changes pages, run:
      ```bash
      SITE_URL=https://<domain> INDEXNOW_KEY=<key> npm run indexnow          # every sitemap URL
      SITE_URL=https://<domain> INDEXNOW_KEY=<key> npm run indexnow -- /blog/new-post
      ```
      Use `--dry-run` to see the request without sending it.

## 3. What to check

- **Site Explorer and URL Inspection:** landing pages indexed. `/birthday` and `/demo` excluded by noindex, which is intended.
- **Search Performance:** queries and pages, compared with Google.
- **Recommendations / SEO reports:** fix real issues. Ignore warnings about pages that are noindex on purpose.
- **Copilot and AI preferences:** Bing announced page-level training and grounding preferences in October 2026. The site uses the defaults, which allow both. Revisit if the business decides otherwise ([GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md)).

## 4. Placeholders you must fill (never invent these)

| Setting | Where it comes from |
|---|---|
| `BING_SITE_VERIFICATION` | Bing Webmaster Tools → Add site → HTML meta tag (content value) |
| `INDEXNOW_KEY` | Any random string you generate yourself |
