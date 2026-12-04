# MyLifafa domain migration audit: birthday-ecommerce.vercel.app → mylifafa.co

> **Superseded later on 2026-12-04:** the production domain changed again. The canonical origin is now `https://www.wishora.store` (`PRODUCTION_SITE_URL` in `server/config.js`). `mylifafa.co`, `www.mylifafa.co` and `birthday-ecommerce.vercel.app` are legacy hosts whose public pages 301 to it. Read each `mylifafa.co` target below as the earlier target, and the live observations as a record from before the switch. The current owner steps are in `MYLIFAFA_NEXT_STEPS.md`.

Date: 2026-12-04. Scope: canonical, sitemap, robots.txt, Open Graph, structured data and redirects for the production domain `https://mylifafa.co`.

**Status in one line:** the repository is fixed and tested locally. **Production has not been redeployed**, so the live site still shows the old host. Nothing was deployed, no Vercel setting or DNS record was changed, and no external form was submitted.

**Deploy order:** switch Vercel Domains first (make `mylifafa.co` primary and send `www` to it with a 308), or do it in the same release. If the code ships first, every canonical, sitemap `<loc>` and `og:url` points at `https://mylifafa.co/…`, which 308s to www until the switch. If you would rather keep www as the primary domain, set `SITE_URL=https://www.mylifafa.co` in Vercel (Production); the code honours it. See §6 step 1.

---

## 1. What was wrong (live production, checked 2026-12-04 15:29 UTC / 20:59 IST)

| URL | Result |
|---|---|
| `https://mylifafa.co/` | **308 → `https://www.mylifafa.co/`** (Vercel domain setting: www is currently the primary domain) |
| `http://mylifafa.co/` | 308 → `https://mylifafa.co/` → 308 → www |
| `https://www.mylifafa.co/` | 200, but `<link rel="canonical" href="https://birthday-ecommerce.vercel.app/">`, `og:url` the same, `og:image` `https://birthday-ecommerce.vercel.app/img/site/og-default.jpg` |
| `https://www.mylifafa.co/robots.txt` | 200, `Sitemap: https://birthday-ecommerce.vercel.app/sitemap.xml` |
| `https://www.mylifafa.co/sitemap.xml` | 200, all 20 `<loc>` on `https://birthday-ecommerce.vercel.app/` (see `docs/seo/evidence/live-production-check-2026-12-04.txt`) |
| `https://birthday-ecommerce.vercel.app/` | **200: a full duplicate of the production site** |

**Root cause.** No page or code file hard-codes `birthday-ecommerce.vercel.app`. Every SEO URL is built from one value, `config.siteUrl` (`SITE_URL`, falling back to `BASE_URL`, in `server/config.js`). In Vercel's production environment that value is `https://birthday-ecommerce.vercel.app`, so canonicals, `og:url`, `og:image`, JSON-LD (Organization, WebSite, WebPage, BreadcrumbList, Article), the sitemap, the robots.txt `Sitemap:` line and llms.txt all point at the deployment host. The local `.env` had the same value.

## 2. Every `birthday-ecommerce.vercel.app` reference in the repository

| Where | What it is | Action |
|---|---|---|
| Vercel env `SITE_URL` (and probably `BASE_URL`), Production | **The production misconfiguration** (inferred from live output; the Vercel API read was not permitted in this session, see §8) | Code no longer depends on it (§3). Owner should still update it (§6). |
| `.env` line `SITE_URL=` (local, untracked) | Local copy of the production value. `npm run indexnow` reads it and would have submitted vercel.app URLs. | **Changed** to `https://mylifafa.co`. |
| `.env` line `BASE_URL=` (local, untracked) | Origin for share links of gifts made locally | Left unchanged on purpose (it is not an SEO surface; see §6 step 3). |
| `MYLIFAFA_NEXT_STEPS.md` | Owner instructions quoting the live problem | Quotes kept. One sentence ("no code change can override it") corrected. |
| `docs/seo/evidence/live-production-check-2026-12-04.txt` | Dated evidence of the live problem | Intentional. Left as is. |
| `tests/unit/seo-deploy.test.mjs` | Test fixtures that check the vercel.app warning and redirect | Intentional. |
| Code (`server/`, `app/`, `public/`, `content/`, `scripts/`, `next.config.mjs`, `vercel.json`) | None found | Nothing to replace. |

## 3. The fix (files changed)

**`server/config.js`: one central production origin, chosen per environment**
- New `PRODUCTION_SITE_URL = 'https://mylifafa.co'`: the single place the production domain is defined.
- New `resolveSiteUrl()` decides `config.siteUrl` by environment:

| Environment | Canonical origin used |
|---|---|
| Vercel **production** (`VERCEL_ENV=production`) | `SITE_URL`, then `BASE_URL`, **unless empty or `*.vercel.app`: then `https://mylifafa.co`**. A real domain in `SITE_URL` (for example `https://www.mylifafa.co`) still wins. |
| Vercel **preview / development** | `''`, so each deployment uses its own host. It never publishes production URLs for pages that may not exist in production. These deployments are already `noindex` with robots.txt `Disallow: /`. |
| Anywhere else (local, tests, another host) | `SITE_URL`, then `BASE_URL`, else the request's own origin (unchanged). |

- A start-up warning is logged on Vercel production when a `*.vercel.app` (or empty) value is overridden: `[site] SITE_URL/BASE_URL "…" is a *.vercel.app host: using https://mylifafa.co …`.
- New `config.legacyHosts`, read from `LEGACY_HOSTS` (comma-separated; default `birthday-ecommerce.vercel.app`; `off` turns it off).

**`server/site/index.js`: 301 from the old host for public pages only**
- New `legacyHostRedirect()`, called first in `handleSite()`. A GET or HEAD on `birthday-ecommerce.vercel.app` for a public page, `/robots.txt`, `/llms.txt` or `/sitemap.xml` gets a **301 to the same path and query on `https://mylifafa.co`**.
- **Never redirected:** `/api/*` (Razorpay order, verify and webhook, and the Vercel cron `/api/cron/cleanup`), `/g/*` (gift links already sent), `/m/*` and `/u/*` (media), `/dev/*`, `/birthday` (the builder, so a half-made surprise keeps its local draft), `/demo`, and every static file (CSS, JS modules, fonts, images, audio). On Vercel, static files are served before this code runs. `/api/`, `/g/`, `/m/` and `/u/` are answered by earlier routes and are also excluded inside the function.
- Matching is on the exact host, so preview URLs (`birthday-ecommerce-git-…vercel.app`) and `www.mylifafa.co` / `mylifafa.co` are never redirected. There is no loop.
- Done in the app router rather than in `next.config.mjs`, so it needs no host-regex rules in the Next config and is covered by the existing test harness.

**Other files**
- `tests/unit/seo-deploy.test.mjs`: two new tests. One covers origin resolution in production, preview, development and off Vercel, plus the warning. One covers 19 old-host redirect cases, including every path that must not move.
- `.env.example`: documents the production default and `LEGACY_HOSTS`.
- `.gitignore`: allows this file (`!/MYLIFAFA_DOMAIN_MIGRATION_AUDIT.md`), since root `*.md` files are otherwise ignored.

**Not changed (already correct):** sitemap content rules (published, indexable pages only; pages with a foreign canonical excluded), robots.txt crawl rules (all crawlers allowed except `/api/ /m/ /u/ /dev/`; Googlebot and Bingbot not blocked), `noindex` on gift, builder, demo, API, invoice and preview responses. `lastmod` comes from each page's front-matter `updated` date (then `published`, then file mtime). Every page sets one, so it does not drift with deploys. Today all 20 read `2026-12-04`. Editors should change `updated` only for meaningful edits.

## 4. Local results (this working tree, before any deploy)

- `npm test`: **127 tests, 127 pass, 0 fail.** This includes the payments, webhooks, refunds, access/deletion and pages compliance suites. `node --test tests/unit/seo-deploy.test.mjs`: 6/6 pass.
- Hermetic production-mode server (`NODE_ENV=production`, `SITE_URL=https://mylifafa.co`, no payment keys, temporary data dir), requests sent as `www.mylifafa.co`:
  - `/sitemap.xml`: 200, `application/xml`, parses as XML, 20 URLs, **all `https://mylifafa.co/…`**, none on vercel.app, none private (`/g/ /api/ /m/ /u/ /dev/`, `/birthday`, `/demo`, invoice).
  - All 20 sitemap URLs: 200, `index, follow`, no `noindex` header, **self-referencing canonical**, `og:url` equal to the canonical, `og:image` on `https://mylifafa.co/`, JSON-LD URLs only on `mylifafa.co` (and schema.org), and no `vercel.app` anywhere in the HTML.
  - `/robots.txt`: 200, `Sitemap: https://mylifafa.co/sitemap.xml`, no blanket `Disallow: /`.
  - Old host (`X-Forwarded-Host: birthday-ecommerce.vercel.app`), GET and HEAD: `/`, `/about`, `/blog`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`, `/pricing?utm_source=x` give a **301 to the same URL on mylifafa.co** (query kept). `/birthday`, `/demo`, `/api/config`, `/g/…`, `/css/site.css` and `/js/core/analytics.js` give **200 with no redirect**.
  - `www.mylifafa.co`, `mylifafa.co` and a preview host give 200, no redirect.
- On Vercel production and preview, origin resolution is covered by the unit tests above (simulated `VERCEL`/`VERCEL_ENV`), not by a real Vercel deployment.

## 5. Validation checklist: local repository vs live production

| # | Check | Local (fixed code) | Live production now (not redeployed) |
|---|---|---|---|
| 1 | Homepage 200 | Pass | www 200; apex 308 → www (Vercel domain setting) |
| 2 | Sitemap 200 | Pass | www 200; apex 308 → www |
| 3 | Sitemap valid XML | Pass | See §5a |
| 4 | Every sitemap URL on mylifafa.co | Pass (20/20) | **Fail**: 20/20 on vercel.app |
| 5 | No Vercel URL in sitemap | Pass | **Fail** |
| 6 | robots.txt 200 | Pass | www 200; apex 308 → www |
| 7 | robots Sitemap on mylifafa.co | Pass | **Fail**: vercel.app |
| 8 | Canonicals on mylifafa.co | Pass (20/20 self-referencing) | **Fail**: vercel.app |
| 9 | No redirect loops | Pass | No loop today. After deploy: old host → `mylifafa.co` → (308 → www until §6 step 1). That is a 2-hop chain, not a loop. |
| 10 | No private URLs in sitemap | Pass | Pass (same rules; the hosts are wrong) |
| 11 | Birthday creation works | Pass (compliance suite; builder and API not redirected) | Not exercised live (no gift was created) |
| 12 | Razorpay flow intact | Pass (payments and webhooks suites; `/api/*` never redirected) | Not exercised live (no payment was made) |

### 5a. Live sitemap re-check at hand-off
Recorded at the end of this file (§9) with a timestamp.

## 6. Owner actions required (in this order)

1. **Make the apex the primary domain in Vercel** (Project → Settings → Domains). Set `mylifafa.co` to serve the Production environment with no redirect. Edit `www.mylifafa.co` to "Redirect to `mylifafa.co`" (308). This is a Vercel project setting, not a DNS change, and I did not make it. **Until it is done, the new canonicals (`https://mylifafa.co/…`) point at a URL that 308s to www.** Both hosts are yours, which is still far better than vercel.app, but the signals only agree once this is done. Do it before or together with the deploy. (The alternative is to keep www primary and set `SITE_URL=https://www.mylifafa.co`. The brief chose the apex.)
2. **Set `SITE_URL=https://mylifafa.co` for the Production environment only** (Settings → Environment Variables). The code already uses mylifafa.co on production when the value is `*.vercel.app`; setting it removes the start-up warning and makes it explicit. Do not add it to Preview.
3. **Decide `BASE_URL` (share links for new gifts).** It is not an SEO setting, so the code does not override it. Recommended: `https://mylifafa.co` after step 1. Links already sent on `birthday-ecommerce.vercel.app/g/…` keep working, because gift links are never redirected and that host stays attached to the project.
4. **Razorpay dashboard (check only).** Confirm the webhook URL host. It keeps working on either host, because `/api/*` is never redirected. Also confirm the website URL registered with Razorpay. If Razorpay requires the live domain to match, update it to `https://mylifafa.co` (Razorpay may ask for re-verification).
5. **Approve and deploy** this change. Nothing has been deployed.
6. **After the deploy, verify:**
   ```
   curl -sI https://mylifafa.co/ | head -1                                   # 200 after step 1
   curl -s  https://mylifafa.co/ | grep -o '<link rel="canonical"[^>]*>'      # https://mylifafa.co/
   curl -s  https://mylifafa.co/robots.txt | grep Sitemap                     # https://mylifafa.co/sitemap.xml
   curl -s  https://mylifafa.co/sitemap.xml | grep -c '<loc>https://mylifafa.co/'   # 20 (all)
   curl -s  https://mylifafa.co/sitemap.xml | grep -c 'vercel.app'                   # 0
   curl -sI https://birthday-ecommerce.vercel.app/about | grep -i '^location'        # https://mylifafa.co/about
   curl -sI https://birthday-ecommerce.vercel.app/birthday | head -1                 # 200 (builder not moved)
   ```
   Check the Vercel function logs for `[site]` warnings.
7. **Google Search Console / Bing:** add a Domain property for `mylifafa.co` (DNS TXT at your DNS provider), then submit `https://mylifafa.co/sitemap.xml`. **Ownership is not verified** and nothing was submitted in this session.
8. **Do not turn on `CANONICAL_REDIRECT`** while Vercel redirects the apex to www. With `SITE_URL` on the apex, that loops. Use Vercel's Domains settings for www/apex redirects.

**What this fix does not claim:** a corrected sitemap does not mean Google has re-indexed anything. Re-crawling and canonical consolidation take days to weeks after the deploy, and Search Console is the only reliable way to watch it.

## 7. Remaining Vercel configuration actions (summary)

| Setting | Now (observed or inferred) | Needed |
|---|---|---|
| Domains: `mylifafa.co` | 308 → www | Serves Production (primary) |
| Domains: `www.mylifafa.co` | Primary, 200 | 308 → `mylifafa.co` |
| Domains: `birthday-ecommerce.vercel.app` | 200 duplicate | Keep attached (webhooks, cron, sent links). Code now 301s its public pages. |
| Env `SITE_URL` (Production) | `https://birthday-ecommerce.vercel.app` (inferred from live output) | `https://mylifafa.co` |
| Env `BASE_URL` (Production) | Probably the vercel.app host (not verified) | `https://mylifafa.co` (recommended) |
| Env `SITE_URL` (Preview) | Unknown | Not needed (ignored on previews) |

## 8. Limits of this audit

- **The Vercel REST API read (domains and env-var targets) was refused by this session's permission settings.** Vercel settings above are inferred from live HTTP responses, not read from the project.
- The production rule depends on Vercel's system variables `VERCEL` and `VERCEL_ENV` being present at runtime (Vercel's default). The existing preview-`noindex` logic already depends on them. If they were missing, the code would fall back to the `SITE_URL` env var, which is why step 2 matters.
- No `next build` was run, because `next.config.mjs` was not changed by this fix. No deploy, no DNS change, no external form.
- Other sessions edited this working tree at the same time, and many files are currently **staged**. Their changes are not part of this fix: the policy-token import in `server/routes.js`, llms.txt token filling, new `content/blog` drafts, `docs/seo/*` and earlier config, redirect and header edits. Review the staged set before committing; it includes unreviewed content drafts.

## 9. Live production re-check at hand-off

Checked 2026-12-04T15:42:26Z (production not redeployed; read-only GET/HEAD requests):
```
308 https://mylifafa.co/ -> https://www.mylifafa.co/
200 https://www.mylifafa.co/ -> 
200 https://birthday-ecommerce.vercel.app/ -> 
200 https://www.mylifafa.co/robots.txt -> 
200 https://www.mylifafa.co/sitemap.xml -> 
<link rel="canonical" href="https://birthday-ecommerce.vercel.app/">
Sitemap: https://birthday-ecommerce.vercel.app/sitemap.xml
sitemap: well-formed XML, 20 URLs, hosts: {'birthday-ecommerce.vercel.app': 20}
```

Live result: still the old host everywhere. Expected until the deploy (§6 step 5) and the domain change (§6 step 1).

## 10. Independent review (two read-only reviewers, after the first version)

Verdict from both: **no blocking issues**. They checked loops, preview/production detection, HEAD/query/case handling, open-redirect attempts, the order of the webhook, cron, gift, media and builder routes, and every consumer of `config.siteUrl`. Fixed after review:
- **Malformed `SITE_URL` (no scheme, e.g. `mylifafa.co`):** this used to make the old-host redirect throw, giving a 500. Now Vercel production treats any value that is not an http(s) URL like an empty one and uses `https://mylifafa.co`. Both redirect helpers also return "no redirect" if the value cannot be parsed.
- **`CANONICAL_REDIRECT=on` with the built-in default:** this would have looped www → apex (code) → www (Vercel). `canonicalRedirect` now acts only on a `SITE_URL`/`BASE_URL` someone set (`config.siteUrlIsDefault`). It still must not be turned on while Vercel redirects the apex to www (§6 step 8).
- Tests added for both. After the fixes: unit 24/24, full `npm test` result: ℹ pass 128 ℹ fail 0 (exit 0).
- Remaining reviewer note: the deploy order (top of this file and §6 step 1).
