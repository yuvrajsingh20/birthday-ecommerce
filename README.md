# mylifafa

A bilingual (English / हिंदी) birthday surprise builder. The sender fills in five quick steps (the
birthday star, a cake, five "reasons you're loved" balloons, up to eight photos and a letter), watches
the whole preview for free, sets a PIN, pays, and gets a private link that stays open for a year. The
recipient opens the link, types the PIN, and watches a short interactive film:

archery heart → "Happy Birthday" title card → heart tree → cake (light the candles, hold to blow,
cut a slice) → pop the balloons → photos on fairy lights → the letter → birthday video → finale.
(Without a video configured, an interactive fireworks scene takes the video's place.)

Everything works with touch, mouse and keyboard, on phones and desktops, with or without sound,
and with reduced motion. Every screen has an EN | हिंदी switch, and each gift remembers the
language it was made in.

## Christmas surprise

The same product for Christmas: `/christmas` is a quiet Santa page, and `/christmas/make` is the same builder. Ads land on `/christmas/make`.
The film: launch the star to the top of the tree, and the whole tree lights up → plum cake (hold to pour
the icing, slide across the candles) → Santa flies in and tosses down one gift per reason; each opens into
a note that stays (`public/js/film/santa.js`) → slide the knife down, find the lucky coin → photos on
coloured bulbs → the letter in a red envelope → the kitten video → finale. Price, payment, PIN, links and
deletion work exactly as for a birthday.

- A Christmas gift stores `occasion: 'christmas'` and its `tree` (`server/occasion.js`). A gift
  without an occasion is a birthday gift.
- Wording lives in `public/js/i18n/christmas.js` (film) and `christmas-builder.js` (builder, checkout,
  sharing). On Christmas pages a string named `"<key>@christmas"` replaces `"<key>"`.
- The page's own text is `content/pages/christmas.html`. **When the season is over, its block at the top gets
  `"status": "draft"` (it has it now); take that line out when the next season begins.** With it, `/christmas`
  leads to the home page, and the Christmas tile there and every link to the page are gone, while gifts already
  sent, and the pages buyers come back to, keep working. On your own machine `/christmas` still opens, to work on.
- `/dev/film.html?occasion=christmas&tree=classic|rose|snow` plays the film while developing.

## Yearly recap and Mixtape recap

Two gifts for the end of the year. `/yearly-recaps` lets the buyer choose; the makers are
`/yearly-recap/make` (the year as a record: three moments, a YouTube song, a letter, a camera roll, three
wishes) and `/mixtape-recap/make` (the year as a cassette: three moments, up to twelve photos, a letter, a
list for next year). Price, payment, links and deletion work as for a birthday. What is different:

- A recap stores `occasion: 'recap'` or `'mixtape'` (`server/occasion.js`).
- They don't use the birthday builder or film. The pages are `public/recap.html` and `public/mixtape.html`,
  the code is `public/js/recap/` with the mixtape in `mixtape/`, the styles are `public/css/recap/`. Each
  film is in its folder's `film/`; the comment at the top of `film/index.js` explains how it works.
- The PIN is made for the buyer and shown with the link. There is no PIN step.
- After paying, the buyer can still change the photos, the captions and the yearly recap's song
  (`/api/gifts/:id/recap`), and nothing else.
- The song plays in YouTube's own player, which has to stay visible. The mixtape plays
  `public/audio/theme-acoustic.mp3`.
- Both are in English only.
- When the season is over, `content/pages/yearly-recaps.html` is switched off as the Christmas page is (above).

## The four cards

| Card | Its maker | `occasion` |
|---|---|---|
| Apology card | `/apology-card/make` | `apology` |
| Wishflix card (the two of you as a series) | `/wishflix/make` | `series` |
| Period card | `/period-card/make` | `period` |
| Wedding invitation (link, poster and video) | `/wedding-invitation/make` | `wedding` |

Price, payment, links and deletion work as for a birthday. What is different:

- What a card is, its limits and its places for photos are in `server/cards.js`; what a buyer may send is
  checked in `server/validate-cards.js`. The browser's copy is `public/js/core/cards.js`
  (`tests/unit/cards.test.mjs` keeps the two the same). A gift stores what the buyer wrote in `content.card`.
- Each card is an app of its own on the recaps' flow: `public/<card>.html`, `public/js/cards/<card>/` and
  `public/css/cards/<card>/`. What they share is in `public/js/cards/kit/`: `flow.js` (maker, payment, link),
  `stage.js` (the films' scenes), `fields.js`, `photos.js`, `edit.js`, `music.js`. The top comment of each file
  explains it. `/dev/card.html?card=apology` plays a film while developing.
- **A wedding invitation opens without a PIN**, because it goes to every guest: `POST /api/gifts/:id/open` answers
  for it, and for no other gift. The link stays random and out of search engines.
- After paying, the photos of a card can still be changed, and everything in an invitation
  (`/api/gifts/:id/card`).
- The invitation's film is drawn on a canvas from its time alone (`public/js/cards/wedding/film/movie.js`), so the
  link, the poster and the video are the same drawings. The video is made in the buyer's browser
  (`public/js/cards/wedding/files/video.js`); nothing is uploaded.
- Many guests open an invitation on a slow line. Its page names the files of the first picture in its head
  (`early` in `server/cards.js`, `server/preload.js`), so they load side by side; the film follows while the envelope
  is there. No other page does this.
- The browser inside another app (Instagram, for one) can't save a file. So an invitation's link has a second page
  with its poster and its video, `/g/<id>#files`: whoever paid in such an app opens that address in Chrome or Safari.
- The music is ours: `npm run music:cards` renders it again. So are the pictures chats show with a link
  (`public/img/og-<occasion>.jpg`): `npm run images:cards`, with a local server running.
- "Wishflix" is `SERIES_NAME` in `server/cards.js` and `public/js/core/cards.js`, and the title in
  `public/series.html`. Those three places change the name everywhere but its address.
- The makers and films are in English only; buyers can write in any script.

## Quick start

```bash
node --version          # 20.10 or newer (its Unicode data counts Hindi characters the way browsers do)
cp .env.example .env    # optional; defaults work locally
npm start               # http://localhost:3000 (home page), builder at /birthday
```

There are no npm dependencies: the server uses only Node's standard library and the browser code
is plain ES modules (no build step).

Without Razorpay keys the app runs in **demo payment mode**: the checkout shows a "demo mode"
note and gifts activate without charging. Demo mode is off automatically when `NODE_ENV=production`.

Useful pages while developing (not served in production):

- `/dev/film.html?scene=cake&only=1&lang=hi` plays one scene with a sample gift
  (params: `scene`, `only`, `lang`, `preview=1`, `reasons=0..5`, `photos=0..8`, `age=23|none`,
  `cake=chocolate|strawberry|vanilla`, `name`, `from`, `letter=short|long`, `autostart=1`).

## Configuration (`.env`)

| Variable | Default | Notes |
|---|---|---|
| `PORT` | 3000 | |
| `BASE_URL` | request host | Public origin for share links, e.g. `https://gifts.example.com` |
| `NODE_ENV` | development | `production` disables demo payments and `/dev/` |
| `TRUST_PROXY` | 0 | Number of reverse proxies in front of the app: 1 behind the host's proxy or nginx, 2 if a CDN such as Cloudflare is also in front |
| `DATA_DIR` | `data` | Gifts, photos and the order index (back this up) |
| `BRAND_NAME` | mylifafa | Shown in the header, footer, Razorpay Checkout and legal pages |
| `PRICE_INR` | 149 | |
| `MRP_INR` | empty | Optional real "regular price" shown struck through |
| `LINK_EXPIRY_DAYS` | 365 | How long a new gift's link stays open, counted from payment. A gift keeps the closing date it was sold with. After it the link shows "This surprise has floated away" and photos are deleted |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | empty | Turns on real payments |
| `RAZORPAY_WEBHOOK_SECRET` | empty | Enables the webhook (recommended) |
| `MUSIC_THEME` | acoustic | The birthday film's built-in soundtrack when `MUSIC_URL` is empty: `acoustic` or `musicbox` |
| `MUSIC_URL` | empty | Replace the birthday film's built-in soundtrack with a track you are licensed to stream. The Christmas film ignores it |
| `VIDEO_URL` | `/video/birthday-wish.mp4` if present | The birthday video (9:16 MP4). `off` disables the scene |

## Payments (Razorpay)

1. Create API keys in the Razorpay dashboard and set `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET`.
2. Add a webhook to `https://<your-domain>/api/payments/razorpay/webhook` for the events
   `payment.captured` and `order.paid`, and set `RAZORPAY_WEBHOOK_SECRET`.

How it fits together:

- **Saving the gift:** when the sender presses Pay, the gift is saved as *pending* and a Razorpay
  order is created on the server.
- **Activation:** the checkout's success handler posts the payment signature to
  `/api/gifts/:id/confirm`. The server verifies it (HMAC-SHA256) and activates the gift.
- **Closed tab:** if the tab closes mid-payment, the webhook activates the gift instead. When the
  sender comes back, the builder asks the server, which checks the order with Razorpay, and the
  share sheet reappears.
- **Repeat Pay presses:** pressing Pay again for the same, unchanged gift reuses the same order.

## Coupons

Coupon codes are managed in the owner admin (`/secret` → **Coupons** tab): create a code, switch it
on or off, delete it, and see how often it was used.

- **Kinds:** *₹ off* (the price never goes below ₹1) or *Free* (₹0: no Razorpay payment, no invoice,
  not reported to Meta or GA4 as a purchase).
- **Limits:** optional max uses and an optional "ends on" date (the whole day, India time).
- **Comeback offer:** a coupon and the comeback offer never stack; the buyer gets the lower price.
- **Link codes:** `https://<your-domain>/birthday?coupon=CODE` (any page works) applies the code at
  checkout. The admin's **Copy link** button copies this link.
- **Counting:** a use is counted when a gift is made. Paid orders always count, so a limit can be
  passed by orders that were already being paid when the last use went; free uses never pass it.
- The server always computes the amount; the browser only sends the code.

**One-time setup on Postgres:** coupons live in the `Coupon` table. Run `npm run prisma:migrate`
(uses `DIRECT_URL`) once against the production database before deploying this code. Until then,
checkout without a coupon works as before and the coupon box and admin tab report that coupons are
unavailable.

## Music and video

**Birthday soundtrack.** By default the birthday film uses an original soundtrack generated by code,
which is free to use commercially:

- `public/audio/theme-acoustic.mp3` (default): "Blue Hour", an original fingerpicked acoustic-guitar
  theme (an 82-second seamless loop), in the soft, dreamy mood of a love-song instrumental.
- `public/audio/theme.mp3`: "Paper Lanterns", an original music-box theme (a 96-second seamless
  loop). Choose it with `MUSIC_THEME=musicbox`.
- `public/audio/happy-birthday.mp3`: a music-box arrangement of *Happy Birthday to You*. The melody
  is in the public domain. It plays while the candles are lit, then hands back to the theme.

Regenerate or tweak them with `npm run music` (needs `ffmpeg`). Sound effects (pops, the bow, the
candle strike, blowing, sparkles) are synthesised live with Web Audio.

**Using a song you have licensed (birthday).** Set `MUSIC_URL` to its address (a file in
`public/audio` or a CDN URL), then restart the server. It replaces the birthday theme and loops. It
starts when the arrow hits the heart, fades out under the birthday video and back in after it, and
keeps playing through the finale. Commercial songs need a licence that covers streaming them inside
your product. A track copied from another website is not licensed. With `MUSIC_URL` empty (the
default) the birthday film plays the built-in theme above.

**Christmas soundtrack.** The Christmas film has exactly one song, `public/audio/christmas-main.mp3`,
a track from [Mixkit](https://mixkit.co/free-stock-music/tag/christmas/). It loops from the first tap
to the finale: it starts buffering as soon as the page opens, starts inside the recipient's
"Unwrap it" tap, fades out under the Christmas clip and back in for the finale, and "Watch again"
starts it from the top. It is not chosen in env or in the database, and nothing else ever plays in
its place: if the file is missing, the film plays without music. Mixkit's free music licence allows
using the track inside a commercial product like this film (no credit needed) but not passing it on
as music by itself; check the licence named on the page of the track you download.

To add or change it:

1. Download one track from Mixkit and save it as `public/audio/christmas-main.mp3`.
2. Run `npm run music:christmas` (needs `ffmpeg` and `ffprobe`). It keeps the untouched original in
   `data/audio-originals/` (never served or committed), trims the silence at both ends so the loop
   has no gap, sets the loudness to -19 LUFS like the built-in themes (so the synthesised effects sit
   under it), re-encodes it at 128 kbps, and replaces the file in one step. It prints the length and
   loudness before and after. `npm run music:christmas -- <downloaded.mp3>` takes the download
   directly; `--out <file>` writes elsewhere.
3. Run `npm test`: the check that the file ships passes once it is there.

Removed in December 2026 and not to be put back: "Blue" (yung kai), which was the birthday default,
with its copy `licensed-theme.mp3`, and "Snowman", the old Christmas carol: neither had a licence on
record. Also removed, as nothing plays them any more: `we-wish-you-a-merry-christmas.mp3` (source not
recorded) and `jingle-bells.mp3` (our own music-box arrangement).

`GET /api/christmas/song` is still answered for pages that were open on the old film: it returns the
`christmas.song` setting (the `Setting` table, or `DATA_DIR/settings.json` without Postgres) when that
names a file that ships, otherwise `/audio/christmas-main.mp3`. The migration
`20261222120000_christmas_main_song` points the setting at the new song (`npm run prisma:migrate`).

**Birthday video.** The scene between the letter and the finale plays `public/video/birthday-wish.mp4`
(or `VIDEO_URL`). Use a short (10–20 s) vertical 9:16 MP4 with H.264 video and AAC audio, saved with
"faststart" so it starts while downloading:

```bash
ffmpeg -i input.mp4 -c copy -movflags +faststart public/video/birthday-wish.mp4
ffmpeg -ss 0.4 -i public/video/birthday-wish.mp4 -frames:v 1 -vf scale=358:-2 public/video/birthday-wish.jpg   # poster
```

The clip plays with sound when the browser allows it. Otherwise it plays muted with a "Tap for
sound" button, or as a last resort shows "Tap to play". It can always be skipped, and the scene
moves on by itself if the clip stalls or fails to load. Make sure you have the rights to the clip
you use. With `VIDEO_URL=off`, or no file, the fireworks scene plays instead.

**Christmas video.** The Christmas film plays its own clip, `public/video/christmas-wish.mp4`, in the same
place, in a plain gold-edged card. `VIDEO_URL` does not affect it. To change the clip, replace that file and
its poster (`christmas-wish.jpg`, the first frame). To remove the scene, take `'video'` out of
`CHRISTMAS_IDS` in `public/js/film/scenes/index.js`.

## How the gift is protected

- The PIN (4 or 6 digits) is hashed with scrypt on the server. The gift's content and photo URLs
  are only returned after the right PIN. New gifts also keep an AES-256-GCM copy of the PIN, sealed
  with a key derived from `ADMIN_SESSION_SECRET` (or `CRON_SECRET`) and bound to the gift id, so the
  owner admin at `/secret` can give a lost link and PIN back to the buyer. Changing that secret makes
  the copies saved before the change unreadable in the admin; the gifts still open normally. Wrong PINs are limited to 6 tries per device per
  10 minutes, 30 per gift per hour and 27 per gift per day (up to 40 when `LINK_EXPIRY_DAYS` is
  shorter), so guessing every 4-digit PIN would take longer than the link stays open (choose 6 digits
  for more). Each device can also make at most 60
  unlock attempts per 10 minutes. These counts are kept in memory: they start again when the server
  restarts, and on Vercel each running copy keeps its own.
- A wedding invitation is the exception: it has no PIN, so anyone with its link sees all of it. Its maker says so.
- Photo files have unguessable names and are only served while the gift is active.
- All names and messages are rendered as text, never as HTML. The server sends a
  Content-Security-Policy. When `META_PIXEL_ID` is set it also allows inline scripts and every Meta
  host, and no Cross-Origin-Opener-Policy is sent, so Meta's Event Setup Tool and Pixel Helper work.
- Photos are resized to 1000px and re-encoded (WebP/JPEG) in the browser before upload; the server
  checks the file signature. Unused uploads are deleted after 7 days.

## Public site and search

`/` and the other marketing pages are rendered on the server from files in `content/` (HTML with
JSON front matter), so search engines and AI tools get the full text without running JavaScript.
The builder lives at **`/birthday`**, and `/demo` plays a sample surprise.

The home page has a look of its own. Its headline, cells and questions are in `content/pages/home.html`; its
menu, buttons (and the line under them), tiles and footer in `server/site/home.js`; its styles in
`public/css/home.css`. Every other page uses `server/site/layout.js` and `public/css/site.css`.

| URL | What | Indexed |
|---|---|---|
| `/`, `/birthday-website`, `/digital-birthday-gifts`, `/birthday-surprise-for-*` | landing pages (`content/pages/`) | yes |
| `/blog`, `/blog/<slug>` | articles (`content/blog/`) | yes |
| `/birthday` | the builder | no (`noindex, follow`) |
| `/demo` | example surprise | no |
| `/g/:id`, `/m/…`, `/u/…`, `/api/…` | private gifts, photos, API | never |
| `/sitemap.xml`, `/robots.txt`, `/llms.txt` | generated from the content files | — |

Set `SITE_URL` in production (canonical URLs, sitemap, link previews). Optional: `SEO_INDEXING`,
`CANONICAL_REDIRECT`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION`, `INDEXNOW_KEY`,
`AI_TRAINING_CRAWLERS`, `SUPPORT_EMAIL`, `SOCIAL_PROFILES`, `GA4_MEASUREMENT_ID`, `GA4_API_SECRET`
(see `.env.example`). Search, analytics and content guides are in `docs/seo/`.

```bash
npm run test:unit                                   # SEO + privacy unit tests (no server)
SEO_INDEXING=on npm start & npm run test:seo        # crawls the sitemap: tags, links, schema, redirects
npm run images -- --shots /tmp/walk --base http://localhost:3000   # rebuild marketing screenshots
```

## Project layout

```
server/            zero-dependency Node server
  index.js         entry (npm start)
  routes.js        API + pages
  store.js         file storage (swap for a database later without touching routes)
  payments.js      Razorpay orders, signatures, webhook, demo mode
  validate.js      gift payload validation
  security.js      ids, scrypt PIN hashing, rate limiter
public/
  index.html       the builder            js/builder/*   css/builder.css, commerce.css
  gift.html        the recipient page     js/gift.js
  js/film/         the film player, lock screen and scenes (scenes/<id>.js + css/scenes/<id>.css)
  js/core/         i18n, audio engine, effects, DOM helpers, draft store, API client
  js/i18n/         English + Hindi strings (scene strings in js/i18n/scenes/)
  js/recap/        the two recaps
  js/cards/        the four cards
scripts/make-music.mjs   renders the birthday soundtrack
scripts/christmas-music.mjs   trims and normalises the Christmas song (npm run music:christmas)
```

Adding or reordering scenes: edit `SCENE_IDS` in `public/js/film/scenes/index.js`. The contract
every scene follows is documented at the top of `public/js/film/player.js`.

Translations: all text lives in `public/js/i18n/` with an `en` and a `hi` entry per key. Hindi
copy is written to be gender-neutral, because the app never knows the sender's or recipient's gender.

## Deploying

Any host that runs Node 20.10+ works (Hostinger Node.js hosting, a VPS, Render, Railway…):

1. Upload the project (no `npm install` needed) and set the environment variables, at least
   `NODE_ENV=production`, `BASE_URL`, and the Razorpay keys.
2. Start command: `npm start`. Put it behind HTTPS (the host's proxy or nginx) and set `TRUST_PROXY=1`
   (or 2 with a CDN in front).
3. Make sure `DATA_DIR` is on persistent storage and back it up. It holds every paid gift.

The file store suits a single server. For several instances, replace `server/store.js` with a
database-backed version; the route code doesn't change.

## Deliberate choices

- **Honest pricing:** there are no countdown timers or invented reviews. India's 2023 guidelines on
  dark patterns prohibit false urgency and fake social proof. `MRP_INR` is only for a real
  regular price.
- **Sealed after payment:** a paid gift can't be edited. "Create another gift" starts a new one. (Only the
  photos, captions and song of a recap, the photos of a card and the details of a wedding invitation can still be
  changed.)
- **No unlocked backup links:** every gift link is PIN-protected and checked on the server. Only a wedding
  invitation is made to be open.
