# Google Search Console setup

Do this when the production domain is live with HTTPS. Do not enter or commit any verification token you haven't generated yourself in Search Console.

## 1. Before you start

- [ ] `SITE_URL` is set to the final origin, for example `https://www.example.in`. The choice of www or non-www is yours. Pick one and keep it.
- [ ] `NODE_ENV=production`. `SEO_INDEXING` must be unset or `on`. Check that `https://<domain>/robots.txt` doesn't say `Disallow: /` for `User-agent: *`.
- [ ] `https://<domain>/sitemap.xml` lists the production URLs (not localhost or a temporary host).
- [ ] The other host variant and plain `http://` redirect to `SITE_URL`, either through your host's settings or `CANONICAL_REDIRECT=on` with `TRUST_PROXY` set.

## 2. Add a property

Choose one:

- **Domain property (recommended):** covers http, https, www and every subdomain. It can only be verified with a **DNS TXT record** at your domain registrar. Search Console shows the exact record. Add it, wait for DNS, then click Verify.
- **URL-prefix property** for `https://<domain>/`. Verify with the HTML meta tag:
  1. Search Console gives you `<meta name="google-site-verification" content="TOKEN">`.
  2. Set only the token: `GOOGLE_SITE_VERIFICATION=TOKEN` in the production environment, then restart.
  3. Check that the home page source contains the tag, then click Verify.
  4. Keep the variable set permanently, or verification lapses.

Other methods also work (HTML file upload, Google Analytics, Tag Manager), but the meta tag needs no file changes.

## 3. First steps after verifying

1. **Sitemaps:** submit `https://<domain>/sitemap.xml`. Status should become "Success" with the discovered URL count matching the sitemap.
2. **URL inspection:** inspect `/`, `/birthday-website` and one article. "Test live URL" should show the page as indexable, with the user-declared canonical equal to the URL.
3. **Request indexing** for the home page and the most important landing pages. You only need to do this once per page.
4. **Search generative AI control:** leave the site included in AI Overviews and AI Mode unless you decide otherwise. See [GEO_IMPLEMENTATION.md](GEO_IMPLEMENTATION.md).
5. **Associate GA4:** in GA4 Admin → Product links → Search Console links. This brings query data into GA4 reports.
6. **Users:** add a second owner (a business email you control) so access isn't tied to one personal account.

## 4. What to monitor

| Report | How often | What to look for |
|---|---|---|
| Pages (indexing) | Weekly at first, then monthly | Landing pages "Indexed". `/birthday` and `/demo` should be "Excluded by noindex", which is expected. No `/g/` URLs should appear; if any do, they must show "Excluded by noindex". Watch for "Soft 404" (there shouldn't be any now) and "Duplicate without user-selected canonical". |
| Sitemaps | After deploys | No errors. Discovered count = sitemap URLs. |
| Performance | Weekly | Queries per page against [KEYWORD_TO_PAGE_MAPPING.md](KEYWORD_TO_PAGE_MAPPING.md). Pages with impressions but a low click-through rate: rewrite the title or description. Branded vs non-branded queries: filter by the brand name. |
| Core Web Vitals | Monthly once there is traffic | Field data per URL group. Thresholds are LCP ≤ 2.5 s, INP < 200 ms and CLS < 0.1 at the 75th percentile. |
| HTTPS | Monthly | All URLs HTTPS |
| Links | Monthly | Top linked pages and linking sites, to spot new mentions |
| Manual actions, Security issues | Monthly | Should both be empty |

## 5. Crawl errors and broken links

- Run `node tests/seo.mjs --base https://<domain>` after every deploy. It crawls the sitemap and linked pages and fails on broken internal links, broken images, missing tags and redirect problems.
- When Search Console reports 404s for URLs that used to exist, add a 301 in `content/redirects.json` to the closest page.
- If `/g/` gift links ever show as "Crawled – currently not indexed" or "Excluded by noindex", that is expected and fine. They are private, PIN-locked and noindex.

## 6. Placeholders you must fill (never invent these)

| Setting | Where it comes from |
|---|---|
| `GOOGLE_SITE_VERIFICATION` | Search Console → Add property → HTML tag (the `content` value only) |
| DNS TXT record | Search Console → Domain property |
| `SITE_URL` | Your chosen production domain |
