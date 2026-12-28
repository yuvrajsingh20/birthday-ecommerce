# Browser tests

End-to-end checks that drive the real app in headless Chromium and save screenshots.

```bash
npm install --no-save playwright-core     # test-only dependency
npx playwright install chromium           # or set CHROME_PATH to an installed Chrome/Chromium
npm start &                               # the app on http://localhost:3000 (demo payments)

node tests/e2e.mjs --lang en              # builder → photos → preview → PIN → checkout → thank-you → share → recipient
node tests/e2e.mjs --lang hi --mobile     # same, Hindi, phone viewport
node tests/film-walk.mjs --url "http://localhost:3000/dev/film.html?autostart=1&lang=en&preview=1"
node tests/film-walk.mjs --mobile --url "http://localhost:3000/dev/film.html?autostart=1&lang=hi"

# the Christmas surprise: /christmas/make → … → recipient, and its film
node tests/e2e.mjs --occasion christmas --lang en --mobile
node tests/film-walk.mjs --url "http://localhost:3000/dev/film.html?autostart=1&occasion=christmas&tree=rose"
```

```bash
node tests/pay-recovery.mjs               # closing the Razorpay window never loses a gift or charges twice
node tests/pay-recovery.mjs series period # the same, for some of the products only
```

That one starts its own copy of the app with the test suite's fake Razorpay, so it needs no server and
no keys. Run it after any change to `public/js/builder/checkout.js` or `public/js/core/store.js`.

```bash
node tests/photos.mjs                     # the photo scene with 1 to 8 photos, on six screen sizes
```

That one starts its own copy too. Run it after any change to `public/js/film/scenes/memories.js` or its
stylesheet.

```bash
node tests/cards.mjs                      # the four cards: maker → photos → preview → payment → link → change it later
node tests/cards.mjs wedding              # one of them
```

It starts its own copy too. Meanwhile each film plays through by itself once.

Each run prints `ok` / `FAIL` per stage (or the scene order and timings) plus any console errors,
and writes screenshots to `tests/output/`. The film walker uses the dev harness, which is not
served when `NODE_ENV=production`.
