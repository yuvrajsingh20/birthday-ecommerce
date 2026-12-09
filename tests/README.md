# Browser tests

End-to-end checks that drive the real app in headless Chromium and save screenshots.

```bash
npm install --no-save playwright-core     # test-only dependency
npx playwright install chromium           # or set CHROME_PATH to an installed Chrome/Chromium
npm start &                               # the app on http://localhost:3000 (demo payments)

node tests/e2e.mjs --lang en              # builder → photos → PIN → preview → checkout → thank-you → share → recipient
node tests/e2e.mjs --lang hi --mobile     # same, Hindi, phone viewport
node tests/film-walk.mjs --url "http://localhost:3000/dev/film.html?autostart=1&lang=en&preview=1"
node tests/film-walk.mjs --mobile --url "http://localhost:3000/dev/film.html?autostart=1&lang=hi"
```

Each run prints `ok` / `FAIL` per stage (or the scene order and timings) plus any console errors,
and writes screenshots to `tests/output/`. The film walker uses the dev harness, which is not
served when `NODE_ENV=production`.
