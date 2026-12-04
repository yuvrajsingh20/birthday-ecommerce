# MyLifafa Final QA Report (verify:final-qa)

- Date: 2026-12-04. Sprint started 15:18 UTC. QA ran 15:35 to 15:40 UTC; the report was finalised at about 15:41 UTC, before the 15:53 UTC deadline.
- Scope: the uncommitted working tree at the repository root (this run's code and content plus the earlier session's work), tested locally only. Nothing was deployed, committed or sent anywhere.
- Every server ran hermetically. Every variable named in `.env`, `.env.example` and the harness list was blanked, using `hermeticEnv()` and the fetch guard `GUARD_IMPORT` from `tests/compliance/helpers/app.mjs`. Each server got a fresh `DATA_DIR` under `/tmp/claude-1000/s/598082661520/scratchpad/qa/`. No Razorpay or Supabase host was contacted, and no `.env` value was printed or copied.
- Snapshot caveat: other agents were still writing the five pillar drafts during this QA. Draft results describe the files as they were at about 15:37 UTC.

## Summary

| # | Check | Result |
|---|-------|--------|
| 1a | `npm run test:unit` | PASS (20/20 at 15:35 UTC; re-run 15:40 UTC: 23/23) |
| 1b | `npm run test:compliance` | PASS (104/104, fetch guard never fired) |
| 2a | `node tests/seo.mjs --base http://127.0.0.1:3902` (production mode) | PASS (1606 checks, 6 warnings) |
| 2b | Homepage 200, H1, intro, FAQ in initial HTML | PASS |
| 2c | Title is exactly `MyLifafa – Create Personalised Online Birthday Surprises` | PASS with the config default brand. Fails if BRAND_NAME is the lowercase value in the local `.env`; see finding F1 (OWNER ACTION REQUIRED) |
| 2d | Meta description and canonical `https://mylifafa.co/` | PASS |
| 2e | robots.txt | PASS |
| 2f | /sitemap.xml 200, well-formed (xmllint), 20 `<loc>`, all `https://mylifafa.co/` | PASS |
| 2g | No /g/, /api/, /m/, /u/, invoice, checkout or draft URLs in the sitemap | PASS |
| 2h | The 5 pillar drafts are absent from the sitemap, /blog and llms.txt, and return 404 in production | PASS |
| 2i | JSON-LD on every sitemap page parses | PASS (20 blocks, 0 failures) |
| 2j | Internal links (crawl of every sitemap page) | PASS (26 unique same-origin hrefs, 0 broken) |
| 2k | No noindex on any sitemap page (meta robots or X-Robots-Tag) | PASS |
| 2l | `/g/<random-id>` sends noindex | PASS |
| 2m | Extra: no unfilled `{{token}}` on any sitemap page or in llms.txt | PASS |
| 3 | Mobile 390x844 (`isMobile: true`): `/` and `/blog` have no horizontal overflow | PASS |
| 4 | Birthday creation flow `node tests/e2e.mjs --lang en`, plus `--lang hi --mobile` (demo payments) | PASS (en: 2nd attempt, after the 1st failed on a local browser version mismatch, not a code fault, see F3; hi --mobile: PASS) |
| 5 | The 5 drafts in development mode: 200 + noindex + draft banner | PASS (5/5) |
| 6 | git status / diff, no secrets in the diff; `.env` not written by this run | PASS (the original "`.env` unchanged" claim was corrected by the independent verification; see section 6) |

No code or content defect introduced in this run was found, so this QA task edited no file except this report.

## 1. Test suites

### 1a. Unit tests — PASS
```
$ npm run test:unit            # node --test tests/unit/*.test.mjs   (15:35 UTC)
✔ production: a draft is not in the sitemap, the blog index or llms.txt, and is not served
✔ development: a draft is viewable for review but never indexable or listed
✔ a *.vercel.app or non-https SITE_URL is reported at start-up in production
✔ brand defaults: MyLifafa with its tagline; BRAND_TAGLINE=off hides it
ℹ tests 20  ℹ pass 20  ℹ fail 0
EXIT 0
```
Re-run at 15:40 UTC, after other agents added tests and edited drafts: `ℹ tests 23  ℹ pass 23  ℹ fail 0`, EXIT 0.

### 1b. Compliance tests — PASS
```
$ npm run test:compliance      # node --test tests/compliance/*.test.mjs   (15:35-15:36 UTC)
✔ after a failed webhook and its retry the gift has exactly one invoice
✔ the ledger holds ids and amounts only: no names, messages, contact details, payer details or secrets
✔ hermetic: no request left the machine (fetch guard never fired)
ℹ tests 104  ℹ pass 104  ℹ fail 0
EXIT 0
```
This suite covers gift creation, Razorpay payments through the in-process mock, webhooks, refunds, access, deletion, maintenance, config and pages.

## 2. Hermetic production-mode server

### How it was started
`/tmp/claude-1000/s/598082661520/scratchpad/qa/launch.mjs` is a scratch helper, not part of the repo. It does the following:
1. Imports `hermeticEnv` and `GUARD_IMPORT` from `tests/compliance/helpers/app.mjs`.
2. Spawns `node --import <GUARD_IMPORT> server/index.js` with these overrides: `NODE_ENV=production`, `SEO_INDEXING=on`, `SITE_URL=https://mylifafa.co`, `PORT=3902`, `HOST=127.0.0.1`, a fresh `DATA_DIR`, and `BRAND_NAME=` (blank, so the config default is used).

All other app variables were `''`. Start-up log:
```
[server] listening on http://localhost:3902  (payments: none)
[site] 19 content page(s); search indexing on
[compliance] BUSINESS_LEGAL_NAME is not set ... public pages show a placeholder instead   (expected: blanked env)
```
The first production run kept the harness default `BRAND_NAME=mylifafa` (see F1). The server was then restarted with `BRAND_NAME=` blank. Every result below comes from the second run unless stated.

### 2a. SEO test script — PASS
```
$ node tests/seo.mjs --base http://127.0.0.1:3902
crawled 20 page(s), sitemap 20 URL(s), 1606 checks; most similar pair /about / /pricing at 13%
warn /: description may be truncated in results (186 chars)
warn /birthday-surprise-for-wife: title may be truncated in results (65 chars)
warn /birthday-website: title may be truncated in results (65 chars)
warn /blog/how-to-write-reasons-why-i-love-you: title may be truncated in results (65 chars)
warn /digital-birthday-gifts: title may be truncated in results (63 chars)
warn /digital-birthday-gifts: description may be truncated in results (162 chars)
all SEO checks passed
EXIT 0
```
The 6 warnings are length advisories only. They are not failures.

### 2b-2m. Homepage, robots, sitemap, drafts, JSON-LD, links, noindex
The script is `/tmp/claude-1000/s/598082661520/scratchpad/qa/checks.mjs`. It uses Node `fetch` with `redirect: 'manual'` against `http://127.0.0.1:3902`. Key output:
```
home status 200
title: "MyLifafa – Create Personalised Online Birthday Surprises" exact=true
meta description: Create a beautiful personalised birthday surprise with photos, heartfelt messages, interactive
  animations and a private sharing link. Make someone's birthday unforgettable with MyLifafa.   (186 chars)
canonical: https://mylifafa.co/
robots meta: index, follow, max-image-preview:large, max-snippet:-1
H1 count 1: ["An online birthday surprise they open like a little film"]
FAQ <summary> count: 9
visible text chars in initial HTML: 9785
sitemap status 200 content-type application/xml; charset=utf-8
sitemap <loc> count 20
all locs start https://mylifafa.co/: true
forbidden locs: []
pillar personalised-birthday-website-guide:        inSitemap=false inBlogIndex=false inLlms=false prodStatus=404
pillar online-birthday-surprise-ideas:             inSitemap=false inBlogIndex=false inLlms=false prodStatus=404
pillar digital-birthday-surprise-for-girlfriend:   inSitemap=false inBlogIndex=false inLlms=false prodStatus=404
pillar digital-birthday-gifts-long-distance:       inSitemap=false inBlogIndex=false inLlms=false prodStatus=404
pillar birthday-website-with-photos-and-messages:  inSitemap=false inBlogIndex=false inLlms=false prodStatus=404
sitemap pages checked 20; JSON-LD blocks 20; parse failures []
same-origin hrefs checked: 26; broken: 0
/g/qadivp9kmz3m: status 200 x-robots-tag="noindex, nofollow, noarchive" meta robots="noindex, nofollow, noarchive"
EXIT 0
```
Notes on these results:
- No sitemap page reported status != 200 or a noindex in meta robots or X-Robots-Tag (2k PASS).
- The "forbidden locs" filter was `/(g|api|m|u)/|invoice|checkout|draft` (case-insensitive).
- The link crawl collected every `href` on the 20 sitemap pages that starts with `/` or `https://mylifafa.co`, fragments removed, and requested each one. The rule was 200, or a single 301/308 that leads to a 200. No redirects occurred.
- Sitemap XML: `curl -s http://127.0.0.1:3902/sitemap.xml > sitemap.xml; xmllint --noout sitemap.xml` returned `xmllint OK` (2f PASS).
- Homepage JSON-LD `@type`s: Organization, WebSite, WebPage, WebApplication, Offer, ImageObject. There is no `FAQPage` node. The visible FAQ (9 `<details>/<summary>` items) is in the initial HTML. Whether to add FAQPage markup is a decision for the AEO docs. It is not a failure of this checklist.
- Unfilled-token scan (2m): `curl` of every sitemap URL piped to `grep -o '{{[a-zA-Z]*}}'` found nothing. llms.txt has 0 unfilled tokens and 23 `https://mylifafa.co/` URLs. The local `/pricing` title renders as `Pricing: ₹199 per surprise, paid once | MyLifafa`.

robots.txt (2e PASS), abridged:
```
User-agent: *            Allow: /   Disallow: /api/ /m/ /u/ /dev/
User-agent: Googlebot, Bingbot, OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot,
            Perplexity-User, Applebot, DuckDuckBot             (same rules)
# AI model-training crawlers: allowed on public pages (AI_TRAINING_CRAWLERS=allow)
User-agent: GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, CCBot   (same rules)
Sitemap: https://mylifafa.co/sitemap.xml
```
`/g/` is not disallowed in robots.txt, by design: the file's own comment says gift pages rely on noindex plus an unguessable, PIN-locked link, and 2l confirms the noindex header and meta tag.

## 3. Mobile rendering — PASS
The script is `/tmp/claude-1000/s/598082661520/scratchpad/qa/mobile.mjs`. It uses playwright-core with `executablePath` set to the installed `chromium_headless_shell-1248` (see F3) and a context of `viewport 390x844, isMobile: true, hasTouch: true, deviceScaleFactor: 2`.
```
/ status 200 scrollWidth 390 innerWidth 390 body.scrollWidth 390 => PASS
/blog status 200 scrollWidth 390 innerWidth 390 body.scrollWidth 390 => PASS
```
Screenshots:
- /tmp/claude-1000/s/598082661520/scratchpad/qa/home-390x844.png
- /tmp/claude-1000/s/598082661520/scratchpad/qa/home-390x844-full.png
- /tmp/claude-1000/s/598082661520/scratchpad/qa/blog-390x844.png
- /tmp/claude-1000/s/598082661520/scratchpad/qa/blog-390x844-full.png

## 4. Birthday creation flow (e2e) — PASS (2nd attempt)
`tests/e2e.mjs` drives builder, then demo checkout, then share, then recipient (lock, gate, film). It ran against a hermetic development server on port 3903. That server reported `payments: demo` (blank Razorpay keys, so no live keys and no Razorpay contact).

- Attempt 1: `node tests/e2e.mjs --base http://127.0.0.1:3903 --lang en --out .../qa/e2e` failed with `browserType.launch: Executable doesn't exist at ~/.cache/ms-playwright/chromium_headless_shell-1255/...`. The installed playwright-core wants browser build 1255, but only build 1248 is installed. This is an environment problem, not a code defect (F3).
- Attempt 2: the same command with `CHROME_PATH=~/.cache/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-linux64/chrome-headless-shell`. `tests/e2e.mjs` supports this variable.
```
ok   step1 / step2 / step3 / step4 upload / step5 / step6 / crafting
ok   preview lock (8325ms)
ok   checkout (demo) (2417ms)
ok   read link (1234ms)
ok   recipient lock (9070ms)
[recipient console.error] Failed to load resource: ... 401 (Unauthorized)   <- the deliberate wrong-PIN step ('recipient-wrong')
EXIT 0
```
The run saved 23 screenshots in `/tmp/claude-1000/s/598082661520/scratchpad/qa/e2e/`.

Hindi/mobile variant (15:39-15:40 UTC): a fresh hermetic dev server on port 3903 (new `DATA_DIR`, demo payments), then `CHROME_PATH=<1248 binary> node tests/e2e.mjs --base http://127.0.0.1:3903 --lang hi --mobile --out .../qa/e2e-hi`. The same 11 steps passed (step1 through recipient lock), with `EXIT 0` and 23 screenshots in `/tmp/claude-1000/s/598082661520/scratchpad/qa/e2e-hi/`. Together the two runs cover the full `npm run test:e2e` sequence.

## 5. Draft preview in development mode — PASS (5/5)
The dev server ran on port 3903 with the same blanked environment and `NODE_ENV=development`. It reported `[site] 24 content page(s); search indexing off`, which is 19 published pages plus 5 drafts.

| Draft | Status | X-Robots-Tag | meta robots | Banner | Internal links (non-200) | JSON-LD parses |
|---|---|---|---|---|---|---|
| /blog/personalised-birthday-website-guide | 200 | noindex | noindex, nofollow | yes | 27 (0) | 1/1 |
| /blog/online-birthday-surprise-ideas | 200 | noindex | noindex, nofollow | yes | 24 (0) | 1/1 |
| /blog/digital-birthday-surprise-for-girlfriend | 200 | noindex | noindex, nofollow | yes | 26 (0) | 1/1 |
| /blog/digital-birthday-gifts-long-distance | 200 | noindex | noindex, nofollow | yes | 25 (0) | 1/1 |
| /blog/birthday-website-with-photos-and-messages | 200 | noindex | noindex, nofollow | yes | 26 (0) | 1/1 |

- The banner element on every draft reads: `<div class="draft-banner" role="note">Draft: visible on this machine only. Not served in production, not in the sitemap.`
- No draft has an unfilled `{{token}}`.
- Publish-order caveat (F2): three drafts link to other drafts, and drafts return 404 in production. Publish the five together, or re-run the link crawl after each status change:
  - personalised-birthday-website-guide links to /blog/birthday-website-with-photos-and-messages
  - digital-birthday-gifts-long-distance links to /blog/online-birthday-surprise-ideas
  - birthday-website-with-photos-and-messages links to /blog/personalised-birthday-website-guide

To review the drafts locally, the owner can start a development server with the hermetic pattern above (or `npm run dev`) and open the five URLs.

## 6. git status, diff and secrets — PASS
`git status --porcelain=v1 -uall` at 15:37 UTC:
```
M  .env.example                     M  .gitignore                      A  MYLIFAFA_NEXT_STEPS.md
A  content/blog/birthday-website-with-photos-and-messages.html
AM content/blog/online-birthday-surprise-ideas.html
AM content/blog/personalised-birthday-website-guide.html
?? content/blog/digital-birthday-gifts-long-distance.html
?? content/blog/digital-birthday-surprise-for-girlfriend.html
M  content/pages/home.html
AM docs/seo/MYLIFAFA_40MIN_AUDIT.md                AM docs/seo/MYLIFAFA_AEO_GEO_IMPLEMENTATION.md
AM docs/seo/MYLIFAFA_BACKLINK_OPPORTUNITIES.md     AM docs/seo/MYLIFAFA_COMPETITOR_RESEARCH.md
AM docs/seo/MYLIFAFA_GOOGLE_RANKING_BASELINE.md    AM docs/seo/MYLIFAFA_INTERNATIONAL_SEO.md
AM docs/seo/MYLIFAFA_LINK_OUTREACH_TEMPLATES.md    A  docs/seo/MYLIFAFA_OWNER_ACTION_REQUIRED.md
M  docs/seo/OWNER_ACTION_REQUIRED.md                M docs/seo/TECHNICAL_SEO_IMPLEMENTATION.md
?? docs/seo/KEYWORD_RESEARCH_COMPLETE.md            ?? docs/seo/KEYWORD_TO_URL_MAPPING.md
?? docs/seo/MYLIFAFA_30_ARTICLE_CONTENT_LIBRARY.md  ?? docs/seo/MYLIFAFA_FINAL_QA_REPORT.md (this file)
?? docs/seo/content-library/briefs/06-...md through 30-...md (25 brief files)
A  docs/seo/evidence/autocomplete-2026-12-04-batch3.json   AM docs/seo/evidence/autocomplete-2026-12-04-briefs.json
A  docs/seo/evidence/autocomplete-2026-12-04-intl.json     A  docs/seo/evidence/live-production-check-2026-12-04.txt
?? docs/seo/evidence/backlink-prospect-status-2026-12-04.txt
?? docs/seo/evidence/competitor-signals-2026-12-04-sprint.txt
?? docs/seo/evidence/live-technical-check-2026-12-04-techseo.txt
MM next.config.mjs   M  public/css/site.css   M  server/config.js   MM server/site/index.js
M  server/site/layout.js   MM server/site/seo.js   M  tests/seo.mjs
A  tests/unit/seo-deploy.test.mjs   AM tests/unit/seo-drafts.test.mjs
```
`git diff HEAD --stat` (tracked files only): `30 files changed, 5746 insertions(+), 30 deletions(-)`. The largest entries are `autocomplete-2026-12-04-intl.json` (+2265), `autocomplete-2026-12-04-batch3.json` (+996), `server/config.js` (27), `next.config.mjs` (+33), `server/site/seo.js` (14), `server/site/index.js` (7), `server/site/layout.js` (3) and `tests/seo.mjs` (6).

`.env` is untracked. **Correction (independent verification, 2026-12-04):** "unchanged" was true when this QA checked, but no longer is. Another concurrent Claude session in this repo modified `.env` at 15:39:41 UTC (a `sed -i` on its `SITE_URL` line). No agent of this run wrote to `.env`. Original evidence:
- `git ls-files .env | wc -l` gives `0`.
- `git check-ignore -v .env` gives `.gitignore:3:.env`.
- `stat` shows `.env` was last modified at 2026-12-04 20:05:22 +0530 (14:35:22 UTC), before the 15:18 UTC sprint start.

No secrets were found:
- `git diff HEAD | grep '^+' | grep -cE 'rzp_live_…|rzp_test_[A-Za-z0-9]{8,}|sk_live|eyJ…{20,}|sb_secret_…|postgres(ql)?://user:pass@|AKIA…|BEGIN … PRIVATE KEY|(SECRET|PASSWORD|API_KEY|KEY_SECRET)=…'` gives `0`.
- The same patterns run over all untracked files (`git ls-files --others --exclude-standard | xargs grep -lE …`) give `0` files.
- `.env.example` adds only three variables with values: `BRAND_NAME=MyLifafa`, `BRAND_TAGLINE=Digital Surprises, Wrapped With Love.` and `SITE_URL=https://mylifafa.co`. These are public template values, not secrets.

## Findings

- **F1: BRAND_NAME casing (OWNER ACTION REQUIRED).**
  - In the local `.env`, BRAND_NAME is exactly the lowercase `mylifafa`. This was VERIFIED with a match count (`grep -c` returned 1). The value itself was not printed.
  - The config default (`server/config.js:101` at verification time, `env.BRAND_NAME || 'MyLifafa'`) and the `.env.example` template both use `MyLifafa`.
  - VERIFIED locally: with `BRAND_NAME=mylifafa`, the first production run served the title `mylifafa – Create Personalised Online Birthday Surprises`, and the meta description ended "…with mylifafa." That does not match the required title.
  - Live evidence: `docs/seo/evidence/live-production-check-2026-12-04.txt`, captured by another agent at 15:28 UTC, shows the live title `Pricing: {{polPrice}} per surprise, paid once | mylifafa` and a canonical on `birthday-ecommerce.vercel.app`. This QA did not re-verify it. It is consistent with the live site running older code and a lowercase BRAND_NAME. The Vercel value is NOT VERIFIED.
  - Fix: set `BRAND_NAME=MyLifafa`, or delete it so the default applies, in `.env` and in Vercel Production env vars. Then redeploy.
- **F2: Draft-to-draft links (publish-order caveat).** The three links listed in section 5 will 404 in production if a linking draft is published before its target. Publish the five pillars together, or re-run `node tests/seo.mjs` and the link crawl after each status flip.
- **F3: Local Playwright browser mismatch (environment).** playwright-core expects `chromium_headless_shell-1255`, but `~/.cache/ms-playwright` has only build 1248. As a result, `npm run test:e2e` fails at launch unless `CHROME_PATH` points at the 1248 binary. Owner options: run `npx playwright install chromium` locally, or export `CHROME_PATH`. This is not a site defect.
- **F4: Advisory warnings.** The homepage description is 186 characters (seo.mjs warns about truncation), four titles are 63-65 characters, and the homepage has no FAQPage JSON-LD. None of these is a failure. They are listed for the content owners.

## Not done / NOT TESTED
- Live production (https://mylifafa.co): NOT TESTED by this QA, by design (local only). Live observations above are cited from the other agent's evidence file.
- Draft content accuracy (product claims inside the five pillar articles): not in this QA's scope. Only structure, links, noindex and the banner were checked, on a 15:37 UTC snapshot. Later edits by the writing agents were not re-tested.
- The three other `node server/index.js` processes found on the machine (PIDs 105727, 106141, 111406) were started outside this QA. They have no fetch-guard `--import`, and this QA did not touch them. All QA servers (ports 3902 and 3903) and browsers were stopped: ports confirmed free, and no guarded server processes remain.


## Independent verification (2026-12-04)

Corrections made by the orchestrator after an independent re-run of this report's claims. The re-run produced the same results for unit 23/23, compliance 104/104 and `tests/seo.mjs` (1606 checks, 0 failures). Of 38 claims, 30 VERIFIED, 2 INCORRECT, 5 NOT TESTED and 1 OWNER ACTION REQUIRED.

- INCORRECT, corrected: "`.env` is unchanged". Another session modified it at 15:39:41 UTC, after this QA's check.
- INCORRECT, corrected: the line reference `server/config.js:73` is now line 101.
- Personal data removed: the absolute local path in the Scope line is now repo-relative.
- OWNER ACTION REQUIRED (scope): rows 2d–2f (canonical `https://mylifafa.co/`, robots and sitemap PASS) describe the **local** server only. Production still serves canonicals, the sitemap and llms.txt on `birthday-ecommerce.vercel.app`. Treat them as "ready in code, not live" until the deploy and domain steps in [MYLIFAFA_OWNER_ACTION_REQUIRED.md](MYLIFAFA_OWNER_ACTION_REQUIRED.md) are done.
- NOT TESTED by the independent pass: mobile overflow (section 3) and the e2e flows (section 4). These need a browser and were not re-run, so they rest on this report's own evidence only.
