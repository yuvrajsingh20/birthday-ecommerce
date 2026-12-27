# Wishora Christmas Experience — Detailed Implementation Plan

Handoff for implementation. Source of truth: `docs/christmas-brief/Wishora_Complete_Christmas_Experience_Developer_Brief_v2.pdf`.

Approved visual references, copied into this repository:

| Brief step | Reference file |
| --- | --- |
| Step 1, tree lighting | `docs/christmas-brief/references/01-tree-lighting-sequence.jpg` |
| Step 2, Merry Christmas greeting | `docs/christmas-brief/references/02-merry-christmas-greeting.png` |
| Steps 3–5, cake | `docs/christmas-brief/references/03-christmas-cake.png` |
| Steps 8–9, envelope | `docs/christmas-brief/references/08-christmas-envelope.png` |

Application root: `birthday-ecommerce/`. All paths below are relative to that directory.

This is an in-place visual and interaction update of the Christmas journey. It is not a replacement of the full journey. After the personalized letter, playback must continue into the existing video and finale.

---

## 1. Non-negotiable rules

1. Implement the nine specified Christmas stages in this exact order.
2. Keep the existing photo slideshow’s photos, content, order, crop behaviour, timing, transitions, controls, interactions and functionality. Restyle only its surrounding background and decorative accents.
3. After the letter interaction finishes, continue to the existing next scene. Do not add an ending, thank-you screen, completion state, restart or redirect after the envelope or letter.
4. Keep every later existing stage in its current order, with its content, media, interactions, timing and navigation.
5. Keep dynamic recipient names, personalized messages, reasons, English/Hindi switching, sound controls, existing Close/navigation behaviour, user media, backend connections and state transitions.
6. Do not change birthday gifts, unrelated pages, pricing, payment flows, checkout, coupons, admin or stored user data.
7. Every change to a file shared by birthday and Christmas must be guarded by the Christmas occasion. A birthday gift must look and behave exactly as it does today.
8. Do not reproduce phone status bars, browser address bars or Android navigation buttons from the screenshots. Recreate only the website content.
9. Insert user text only with `textContent`. Never use `innerHTML` for names, reasons, captions or the letter.
10. Do not commit or deploy unless the user asks.

---

## 2. Inventory of the current journey

Inspected implementation, December 2026.

### 2.1 Recipient link `/g/:id`

Defined in `public/js/gift.js`.

1. PIN lock screen, `public/js/film/lock.js` → `showLock`. Christmas uses a red envelope.
2. “Dear {name}” gate, `showGate`. The recipient presses “Unwrap it”, which also unlocks audio.
3. The film starts.

These two screens come before Step 1. Keep both, including PIN verification, hints, errors, language switching and the service footer. They may receive the Christmas palette only if that does not change their controls or behaviour. Do not remove them.

### 2.2 Current Christmas film order

`public/js/film/scenes/index.js`:

```js
export const CHRISTMAS_IDS = ['xtree', 'cake', 'memories', 'letter', 'video', 'finale'];
```

Birthday order, which must stay unchanged:

```js
export const SCENE_IDS = ['archery', 'tree', 'cake', 'balloons', 'memories', 'letter', 'video', 'fireworks', 'finale'];
```

The same Christmas list is used by:

- `public/js/gift.js`, recipient film
- `public/js/builder/main.js`, creator preview
- `public/js/christmas.js`, `/christmas` landing demo
- `public/dev/film.js`, development film at `/dev/film.html?occasion=christmas`

### 2.3 What each current Christmas scene does

**`xtree` — `public/js/film/scenes/xtree.js`, `public/css/scenes/xtree.css`**

- The tree is made of little hearts.
- The star waits below the tree in a candy-cane sling.
- The visitor pulls the star back and releases it, or taps it. It also launches by itself after about 4.8 seconds.
- The star flies up to the top of the tree.
- A letterboxed “Merry Christmas” title card appears, with black bars, in the style of the birthday archery card. The brief calls this the old Valentine-style treatment and asks for it to be replaced.
- After the title card, all light strings switch on together.
- A card says “Merry Christmas, {name}”, followed by “Keep going”.
- The sender can choose one of three tree looks: `classic`, `rose`, `snow`, with light sets `warm`, `multi`, `berry`.
- On `/christmas`, the hero embeds this scene. `gift.lit` shows the tree already lit.
- Snowman (`/audio/snowman.mp3`) starts around the lighting.

**`cake` — `public/js/film/scenes/cake.js`, `public/css/scenes/cake.css`, `public/js/film/santa.js`, `public/js/art/santa.js`**

Current Christmas order inside this scene:

1. Plum cake builds in.
2. The visitor presses and holds to pour icing.
3. Five thin candles appear. The visitor slides across them to light them.
4. Santa flies in on a sleigh, above a lane near the top, and tosses one wrapped gift for each reason written by the sender.
5. Tapping a gift opens it and reveals that reason.
6. After all gifts are open, Santa leaves and a continue button returns to the cake.
7. The visitor slides the knife down to cut a slice.
8. A lucky coin jumps out of the slice.
9. “Merry Christmas, {name}!” is written.
10. Tap anywhere makes the slice fly toward the viewer, then the scene ends.

**`memories` — `public/js/film/scenes/memories.js`, `public/css/scenes/memories.css`**

- Photos hang as polaroids from a string of fairy lights.
- Up to 8 photos, with captions.
- Carousel: auto-advance every 4.5 seconds (3.2 seconds with 7 or 8 photos) until the visitor swipes, drags, selects a neighbouring photo or dot, uses arrow keys or uses the wheel.
- “Keep going” appears after every photo has been centred.
- `shouldPlay` returns false when the gift has no photos, so the scene is skipped. Keep that skip.

**`letter` — `public/js/film/scenes/letter.js`, `public/css/scenes/letter.css`**

- Heading: “One last thing, {name}”.
- Current subheading: “{from} wrote you a letter.”
- Christmas envelope is currently red paper with a gold seal carrying the sender’s initial.
- Tap opens it. The seal cracks, the flap opens, the letter slides out and unfolds.
- The sender’s actual letter is revealed line by line. A tap reveals the rest.
- Sign-off and “— {from}”, then a Continue button.
- The Continue button resolves the scene, and the player advances to the next scene. Keep this handoff.

**`video` — `public/js/film/scenes/video.js`, `public/css/scenes/video.css`**

- This is the first stage after the letter.
- Christmas plays `/video/christmas-wish.mp4`, the kitten in a Santa hat, in a gold-edged 9:16 card.
- It has its own skip control, sound fallback, stall handling and timing.
- Preserve all of it.

**`finale` — `public/js/film/scenes/finale.js`, `public/css/scenes/finale.css`**

- This is the existing final screen, after the video.
- Christmas shows “Merry Christmas” and the recipient name, with cats in Santa hats from `public/img/cats/cat-*-santa.webp`.
- Recipient actions: “Watch again” and “Make a tree for someone”.
- Creator preview shows its purchase call to action through `ctx.finaleCta`.
- The scene stays on screen until replay, Back or destroy. Preserve that.
- It is the existing ending of the full journey. Do not replace it with a new ending, and do not move an ending to the letter.

### 2.4 Controls around the film

- Top right of the film: English/Hindi switch and mute button, created in `public/js/film/player.js`.
- Creator preview: “Back” button on the left.
- `/christmas` full-screen demo: a “Close” button created by `public/js/christmas.js`, plus Escape and the browser Back button.
- Recipient gift links do not currently have a Close button.
- The envelope screenshot shows Close on the left and EN, हिंदी and sound on the right. Preserve Close wherever it already exists: the landing-page demo and the preview Back control. Keep language and sound controls on every film scene. Do not add a Close button that abandons a recipient’s paid gift if that gift currently has no Close button.
- The screenshot’s top status bar and bottom Android buttons are device chrome. Leave them out.

### 2.5 Stages after Step 9

Complete inventory of what follows the letter in the Christmas film:

| Order after the letter | Scene id | Content to preserve |
| --- | --- | --- |
| 1 | `video` | `/video/christmas-wish.mp4`, kitten in a Santa hat, card, skip, playback fallbacks, timing |
| 2 | `finale` | Merry Christmas finale, Santa-hat cats, replay, make-one link, preview purchase CTA |

There are no other film scenes after these. The player sets `data-scene="ended"` only after `finale` finishes, and `finale` intentionally stays visible. Do not change that completion behaviour.

If `video` cannot load its clip, `loadScenes` currently removes the video scene. Preserve that existing fallback. Do not introduce fireworks into the Christmas list.

---

## 3. Target sequence

| Position | Required stage | Implementation home |
| --- | --- | --- |
| Before the film | PIN lock, then “Dear {name}” gate | unchanged |
| 1 | Star detaches and rises; tree lights from top to bottom | `xtree` |
| 2 | Approved maroon Merry Christmas greeting | new scene `xgreet` |
| 3 | Approved cake appears, exactly two unlit candles | `cake`, Christmas branch |
| 4 | Visitor lights each candle with its own tap | `cake`, Christmas branch |
| 5 | Blow out candles, then knife cuts the cake and a slice is served | `cake`, Christmas branch |
| 6 | Santa arrives in the centre with a large gift bag and wrapped presents | new scene `xsanta`, reusing reason-opening behaviour |
| 7 | Existing photo slideshow, behaviour unchanged | `memories` |
| 8 | Approved Christmas envelope | `letter`, Christmas branch, closed state |
| 9 | Envelope opens and reveals the personalized letter | `letter`, Christmas branch, opening and reading |
| After 9 | Existing Christmas video | `video`, unchanged |
| After video | Existing finale | `finale`, unchanged |

Set the Christmas list to:

```js
export const CHRISTMAS_IDS = ['xtree', 'xgreet', 'cake', 'xsanta', 'memories', 'letter', 'video', 'finale'];
```

Register each new scene as `public/js/film/scenes/<id>.js` with stylesheet `public/css/scenes/<id>.css`, because `loadScenes` loads modules by that naming convention.

Separate scene modules make the required order visible and stop one stage from appearing over another. The player already fades one scene out before the next fades in.

Steps 3, 4 and 5 stay in one cake scene because they share the same cake artwork and happen as one continuous interaction. Steps 8 and 9 stay in one letter scene because the envelope opens into the letter.

### Landing-page demo

`public/js/christmas.js` needs matching updates:

- The hero still embeds `xtree`.
- When the hero tree scene ends, it currently calls `watch('cake')`. Change that continuation so the full-screen demo proceeds to `xgreet`, the next stage.
- `watch()` loads `CHRISTMAS_IDS.slice(1)`. With the new list, that includes `xgreet` and everything after it. Confirm the hero does not play the greeting twice.
- “Play it from the star” starts the unlit tree.
- “Play from the plum cake to the end” starts at `cake`. Keep that entry point.
- The hero’s already-lit state (`gift.lit`) must show the finished lit tree and must not trap the landing page in an animation.
- The demo Close button, Escape and browser Back must still close the overlay and restore the hero.

Update landing-page copy in `content/pages/christmas.html` only where it describes interactions that this redesign removes, such as pulling the star from a sling, pouring icing, sliding across candles, Santa’s sleigh, or the lucky coin. Keep pricing, FAQs, forms and checkout links unchanged. Update the six preview screenshots in `public/img/christmas/shot-*.webp` only if they would misrepresent the new screens; this is optional and must not change the slideshow photos `photo-1.jpg`, `photo-2.jpg` and `photo-3.jpg`.

---

## 4. Decisions where the brief and the current product meet

Apply these decisions. They keep the brief’s order and preserve user content.

### 4.1 Tree background

The tree storyboard has a deep purple night sky. The global palette names deep burgundy as the main background. The brief says the approved screenshots are the primary visual references for tree lighting.

For Step 1, match `01-tree-lighting-sequence.jpg`, including its deep purple-to-violet night sky, stars, snowy ground and distant pine silhouettes. From Step 2 onward, use the burgundy palette from the greeting, cake and envelope references.

### 4.2 Star interaction

The storyboard starts with the star resting on the top of the unlit tree. The star then detaches, rises upward and curves toward the upper right, leaving a golden trail. It remains in the upper-right sky while the tree lights.

Replace the candy-cane sling and the pull-to-launch gesture for the Christmas film with this sequence.

The sequence may play automatically after a short opening pause, because the brief describes the star rising and does not require a launch gesture. Also allow a tap on the star to start it immediately, so a visitor can begin without waiting. Start it only once.

If the visitor has not interacted and audio is locked, do not force audio playback before a user gesture. Browsers block that. Keep the existing audio unlock behaviour tied to a tap where needed. The visual animation itself can run without sound.

### 4.3 Tree choices

Keep the sender’s saved tree choice: `classic`, `rose` or `snow`. Use the approved bushy evergreen silhouette for all three, and apply the chosen look as its colour variation. `classic` matches the dark green tree in the reference. Do not change stored tree values or the builder’s picker.

The reference tree is a layered evergreen with dense foliage. Replace the heart-shaped foliage of the Christmas opening with that evergreen appearance.

### 4.4 Personalized reasons and Santa

The sender writes reasons, and Santa currently reveals each reason inside a gift. The brief says to preserve personalized messages and user content. It describes Santa with a large gift bag and several wrapped presents around him.

Keep the reasons. Each wrapped present around Santa opens on tap and reveals one of the sender’s reasons, in the sender’s order. Keep keyboard activation and accessible labels.

Change the composition: Santa stands in the centre of the screen as the main subject, with the large gift bag beside him and the wrapped presents arranged around him. Remove the sleigh as Santa’s vehicle. Santa wears the traditional red outfit and white beard, in a premium illustrated 3D style.

If the gift has no reasons, show Santa centred with the bag and decorative wrapped presents, then offer the existing continue action after a short pause. Do not invent reason text.

After the reasons have been opened, continue to the photo slideshow. Do not return to the cake, because cutting has already happened in Step 5.

Update `tests/unit/santa-layout.test.mjs` to match the new centred layout. Keep its purpose: Santa and every gift stay inside the screen and do not overlap, for 0 to 5 gifts, on small phones, landscape phones and desktop.

### 4.5 Cake interactions removed from Christmas

The approved cake is already covered with white icing. Remove the Christmas “press and hold to pour the icing” step.

Remove these Christmas-only beats because Step 5 ends when the served slice animation completes, and Step 6 follows:

- lucky-coin reveal
- handwritten line after the slice, if it delays the transition; the greeting is already Step 2
- “tap anywhere” before the slice flies toward the viewer
- the slice flying toward the viewer

Keep all of those behaviours in the birthday cake.

The cutting animation itself plays after the candles go out. The brief says “animate a knife cutting the cake and a slice being served. Continue after the cutting animation completes.” Play the knife cut and serving automatically after the flames are extinguished. A tap may start the cut if the animation is waiting, but do not require the old downward slide gesture, and do not wait indefinitely.

### 4.6 Microphone permission header

`server/http.js` sends:

```text
Permissions-Policy: camera=(), geolocation=(), microphone=(), ...
```

`microphone=()` prevents the page from using the microphone. For blow detection, change it to `microphone=(self)`. Keep camera and geolocation disabled.

Check whether any deployment configuration repeats this header and update that copy too. Do not loosen other permissions.

### 4.7 Envelope wording

Use the brief’s wording on the Christmas envelope:

- Heading: `One last thing, {recipient name}`
- If there is no recipient name: `One last thing…`
- Subheading: `We wrote you a letter.`
- Hindi heading: keep the existing `बस एक आख़िरी बात, {name}`
- Hindi subheading: `हमने आपके लिए एक चिट्ठी लिखी है।`
- Hint: `Tap to open`, Hindi `खोलने के लिए टैप करें`

Add these as Christmas overrides in `public/js/i18n/christmas.js`, using keys such as `letter.sub@christmas`. Leave birthday wording as “{from} wrote you a letter.”

The opened letter keeps “Dear {name},”, the sender’s letter, the existing sign-off and “— {from}”.

---

## 5. Step-by-step specification

### Step 1 — Star rises and gradually lights the tree

Files: `public/js/film/scenes/xtree.js`, `public/css/scenes/xtree.css`.

Reference: `references/01-tree-lighting-sequence.jpg`.

Follow these 12 visual beats:

1. **Tree is off.** A dark evergreen stands centred on snowy ground. The golden five-point star rests on its tip. Distant pines and a purple night sky with small stars. No coloured bulbs are lit.
2. **The star prepares to move.** Golden sparkles gather around the star. The tree stays unlit.
3. **The star lifts off.** It separates from the tip and begins to rise. A short curved golden light trail follows it.
4. **The star rises higher.** It travels upward and toward the upper right along a smooth curve, with the trail and a few golden particles. The tree is still unlit.
5. **Top lights turn on.** The star reaches the upper-right sky. The lights nearest the top of the tree turn on. Lower sections remain dark.
6. **Upper section lights up.** Warm multicoloured bulbs and a light string illuminate the upper portion.
7. **Middle section joins.** Illumination continues downward through the middle.
8. **Lower section starts lighting.** The lower branches begin to light.
9. **Almost fully lit.** Nearly all strings and bulbs glow. The bottom edge may still be catching up.
10. **Full tree lights up.** The whole tree is illuminated, with strings draped across it.
11. **Final glow and sparkle.** A warm glow surrounds the fully lit tree, with restrained golden sparkles. The star stays glowing in the upper right.
12. **End frame.** Hold the fully lit tree, glowing star and sparkle briefly, then transition to Step 2.

Requirements:

- Light the tree section by section from top to bottom. Do not switch the whole tree on at once.
- Bulb colours are warm and multicoloured: gold, red, pink, blue, green and white, as in the storyboard.
- Use smooth easing. The star’s path is continuous, with a golden trail.
- Keep sparkles restrained.
- Remove the sling, the pull gesture and the letterboxed title card from this scene. The greeting belongs to Step 2.
- Keep Snowman as the Christmas carol. Start it as the tree lights, preserving the current rule that a failed song request falls back to `/audio/snowman.mp3`.
- After the end frame holds for about 1.2 seconds, resolve the scene so Step 2 begins. Do not require “Keep going” here, because the storyboard is an animation that leads into the greeting. If a continue control is retained for accessibility, it must not block automatic continuation forever.
- Suggested duration for the full animation: about 8 to 11 seconds, excluding reduced motion.
- Reduced motion: show the star in its upper-right position and reveal the lighting from top to bottom with short fades, in the same order. Then continue.
- The scene must clean up animation frames, timers and listeners when aborted.

### Step 2 — Merry Christmas greeting

New files: `public/js/film/scenes/xgreet.js`, `public/css/scenes/xgreet.css`.

Reference: `references/02-merry-christmas-greeting.png`.

Visual design:

- Full-screen deep burgundy background, darker toward the edges, with a soft warmer glow behind the words.
- Large warm-ivory, dimensional serif lettering on two lines: “Merry” and “Christmas”.
- The letters have a soft bevel, warm highlight on the upper edges and a gentle shadow, giving a 3D appearance.
- A red Santa hat with white trim and a white pom-pom rests on the upper right of the “y” in “Merry”.
- Evergreen branches enter from the top-left and top-right corners, with red berries and small warm lights.
- Gold snowflake ornaments and round gold baubles hang from the upper branches on thin gold strings.
- Two small lit Christmas trees stand at the lower left and lower right.
- Dark pine silhouettes sit behind them.
- Soft pink-ivory snow hills form the bottom of the frame.
- Under the words, two thin champagne-gold curves flank a small gold Christmas-tree icon.
- Subtle snowfall.
- Replace the current letterboxed title card and its black bars.

Behaviour:

- Fade and gently scale the greeting in.
- Hold long enough to read it, about 3 seconds.
- Then show the existing continue affordance, “Keep going”, or continue automatically after the hold plus a short pause. Prefer a visible continue button so the visitor controls the pace, matching the current film’s continuation pattern. The button must work with touch, mouse, Enter and Space.
- English shows “Merry Christmas”, matching the artwork.
- Hindi shows “क्रिसमस मुबारक हो”, using the existing Hindi wording. Keep the same decoration and layout, and fit the Devanagari text without clipping. Use Mukta, which already supports Devanagari.
- The recipient’s name may remain in the accessible description. The approved artwork itself shows “Merry Christmas” without a name, so do not add a name over the artwork.
- Language changes update the text immediately.

### Step 3 — Christmas cake appears

Files: `public/js/film/scenes/cake.js`, `public/css/scenes/cake.css`, Christmas branch only.

Reference: `references/03-christmas-cake.png`.

Visual design:

- Deep burgundy background with sparse small white stars or snow dots.
- Round chocolate cake, centred, with horizontal layers in dark and medium brown.
- Thick white icing covers the top and drips down the upper sides in rounded drips.
- Exactly two candles, one on the left and one on the right of the topper.
- Each candle has diagonal red-and-ivory candy-cane stripes and stands in a small gold holder.
- Both candles start unlit. Their wicks are visible, with no flame.
- Between them is a cream, scalloped plaque with a gold outline.
- The plaque reads “Merry Christmas” in deep red serif lettering, with a small red tree above the words and a gold flourish below.
- In front of the plaque: two green holly leaves and three red berries.
- Small gold stars decorate the icing.
- The cake sits on an ivory pedestal cake stand with a thin gold ring around the plate.
- Soft shadow beneath the stand.

Entrance:

- The cake and stand rise or fade into place gently, already iced and decorated.
- The two candles appear unlit.
- Do not show an icing jug.
- Then move to Step 4 on the same screen.

Hindi: the plaque may show “क्रिसमस मुबारक हो” if it fits cleanly inside the plaque. If it cannot fit, keep the illustrated English plaque as artwork and provide the Hindi wording to screen readers. Do not clip the text.

### Step 4 — User lights both candles

- Each candle is an independent button with a comfortably large touch target, at least 44 by 44 CSS pixels, including invisible padding around the candle and wick.
- Tapping the left candle lights only the left candle.
- Tapping the right candle lights only the right candle.
- Tapping an already lit candle does nothing.
- Do not light both candles from one tap.
- Do not light a candle automatically.
- Do not use the current slide-across-the-candles gesture for Christmas.
- Keyboard: each candle can receive focus and lights with Enter or Space.
- Show a short instruction such as “Tap each candle to light it”, with a Hindi equivalent.
- A lit candle shows a warm flame with a soft glow and a small flicker.
- Play the existing light sound for each candle.
- Ignore repeated activation of the same candle.
- Proceed to Step 5 only after both candles are lit.
- Birthday candle behaviour, including number candles based on age, stays unchanged.

### Step 5 — Blow out candles and cut the cake

After both candles are lit, invite the visitor to blow them out. Example: “Blow out the candles”, with “or tap to blow them out”.

**Microphone**

- Use microphone detection only when `navigator.mediaDevices.getUserMedia` exists, the page is in a secure context, and permission is granted.
- Ask for microphone access only after the visitor chooses to use the microphone, through a clearly labelled control such as “Use microphone to blow”. Do not show a permission prompt automatically when the cake appears.
- If permission is denied, unavailable, blocked by policy, or the device has no microphone, continue with the tap fallback and do not show an error that stops the journey.
- Detect a blow from sustained microphone volume above the ambient level, for example a level that stays elevated for roughly 250–400 ms. Ignore a single click or speech spike where practical by requiring a short sustained sound.
- Analyse audio locally with the Web Audio API. Do not record, store or upload audio.
- Stop every microphone track and close the audio context as soon as the candles go out, the scene ends, or the scene is aborted.
- The tap fallback is always visible while waiting for the blow. Tapping “Tap to blow out the candles”, or tapping the cake, extinguishes both flames.
- Support keyboard activation of the fallback.

**Extinguishing**

- Both flames lean and go out.
- Subtle smoke rises from both wicks and fades.
- Do not use a large birthday confetti burst if it clashes with the restrained Christmas style. A few golden sparkles are enough.

**Cutting and serving**

- A knife appears and cuts down through the front of the cake.
- A slice separates and moves onto a small plate beside the cake, so the slice is visibly served.
- Reuse the existing knife, cut-face and slice-to-plate animation where it fits the new cake artwork.
- When the serving animation has completed, hold briefly, about 600 ms, and finish the cake scene.
- The player then starts Step 6.
- Guard the blow and cut so repeated taps cannot run either animation twice.

### Step 6 — Santa arrives centred with gifts

New scene `public/js/film/scenes/xsanta.js` and `public/css/scenes/xsanta.css`. Reuse gift artwork and reason-opening logic from `public/js/film/santa.js` and `public/js/art/santa.js` where suitable. Move the Christmas visit out of the cake scene.

Composition:

- Santa is the central focus, positioned in the middle of the screen.
- He arrives with a large gift bag.
- Several wrapped presents are arranged around him, balanced on the left and right and below, without covering his face.
- Premium 3D illustration style.
- Traditional red outfit, white fur trim, white beard, black belt and boots.
- Warm lighting, snow and restrained golden sparkles.
- Burgundy Christmas background consistent with the surrounding stages.
- On mobile, keep Santa, the bag and all presents inside the viewport, clear of the top controls and the bottom safe area.
- In short landscape layouts, scale the group down so nothing overlaps or leaves the screen.

Sequence:

1. The cake scene fades out.
2. Santa enters smoothly and settles in the centre, with the bag.
3. Wrapped presents settle around him. One present corresponds to each sender reason, up to the existing maximum of 5.
4. The visitor taps each present to open it and read its reason.
5. When every reason has been revealed, show a continue button.
6. Continue to Step 7, the photo slideshow. If there are no photos, the player’s existing `shouldPlay` skips the slideshow and goes to the envelope.

Prevent a second tap on an opened present from reopening it or changing state.

### Step 7 — Existing photo slideshow

File: `public/js/film/scenes/memories.js`.

Preserve exactly:

- the gift’s photos and their URLs
- captions
- photo order
- maximum of 8 photos
- polaroid frames and clothespins
- hanging wire and bulbs, as part of the slideshow presentation
- crop behaviour
- development animation
- auto-advance timing of 4.5 seconds
- swipe, drag, side-photo, dot, arrow-key and wheel controls
- looping rules for 3 or more photos
- behaviour for 1 and 2 photos
- when “Keep going” appears
- idle hint and safety-net timing
- skipping the scene when there are no photos
- image loading and fallback behaviour

Allowed change: harmonise only the surrounding screen background and decorative accents with deep burgundy, champagne gold, warm ivory, Christmas red and evergreen.

Do not replace the photos with generated artwork. Do not change carousel mechanics while restyling. Scope Christmas style overrides with `.film[data-occasion="christmas"] .scene--memories`, so the birthday slideshow is unchanged.

### Step 8 — Christmas envelope appears

Files: `public/js/film/scenes/letter.js`, `public/css/scenes/letter.css`, Christmas branch only.

Reference: `references/08-christmas-envelope.png`.

Visual design:

- Deep burgundy background with subtle falling snow or small light dots.
- Evergreen branches in the top-left and top-right corners, with red berries and small warm lights.
- Heading centred near the top: “One last thing, {recipient name}”, in warm ivory, large and softly weighted.
- Subheading below it: “We wrote you a letter.” in warm ivory italic.
- Under the subheading, a thin gold divider with small diamond ends and a small gold Christmas tree in the centre.
- A large warm-ivory envelope in the centre, landscape orientation, with rounded corners and a soft shadow.
- A warm glow behind the envelope.
- Candy-cane border of diagonal red and ivory stripes around the envelope edge.
- Diagonal flap lines form the envelope folds, with realistic shading.
- A vertical deep-red ribbon runs down the centre, with a fine gold edge.
- A round champagne-gold wax seal sits at the centre, embossed with a Christmas tree.
- Green holly leaves and three red berries sit above the seal.
- Faint snowflake motifs on the left and right of the envelope front.
- A faint row of evergreen tree silhouettes along the lower part of the envelope.
- Below the envelope: a small gold sparkle and “Tap to open”.
- Bottom of the screen: snowy hills, dark pines, a small lit Christmas tree, and a warmly lit cottage with snow on its roof and smoke from the chimney.
- Keep the language switch and sound control visible. Keep Close where that control already exists.

The envelope can keep a gentle floating motion. Honour reduced motion by keeping it still.

The envelope is the control that opens the letter. Make the whole envelope tappable, with an accessible name. Enter and Space also open it.

Birthday envelope artwork and wording stay unchanged.

### Step 9 — Envelope opens and reveals the personalized letter

On tap:

1. The gold wax seal glows.
2. The seal dissolves or breaks into gold sparkles.
3. The envelope flap rotates open.
4. The letter rises from inside the envelope.
5. The letter settles in the centre and reveals the existing personalized message.

Preserve:

- recipient-name personalisation, including “Dear {name},”
- the actual letter written by the sender
- the existing Christmas fallback letter only when the sender’s letter is empty
- line-by-line reveal and tap to reveal the rest
- long-letter scrolling
- sign-off and sender signature
- music ducking while reading
- Hindi layout
- the Continue button beneath the letter

Ignore further taps that would restart the opening animation while it is running.

When the visitor presses Continue, the letter scene resolves. The player must then run `video`, followed by `finale`.

Do not navigate away, show a completion screen, or stop the film after the letter.

---

## 6. After Step 9

The transition after the letter’s Continue button is the existing player transition to the next scene in `CHRISTMAS_IDS`.

Required order:

```text
letter → video → finale
```

For `video` and `finale`:

- Keep current order, screens, wording, media, controls, animations, timing and navigation.
- Keep `/video/christmas-wish.mp4`.
- Keep skip behaviour, muted playback fallback and “Tap for sound”.
- Keep finale cats, replay and links.
- Keep preview behaviour and the preview purchase button.
- Visual styling may be harmonised with the Christmas palette only where the surrounding appearance needs it. Keep original structure and functionality.
- Do not replace the kitten video or the Santa-hat cats with generated artwork.

---

## 7. Global visual system

Use the exact values from the brief:

| Element | Colour | Use |
| --- | --- | --- |
| Deep burgundy | `#390814` / `#510D20` | Main backgrounds and gradients |
| Dark wine | `#260611` | Depth and shadows |
| Champagne gold | `#E8B85B` | Seals, lines, sparkles and highlights |
| Warm ivory | `#FFF0D9` | Typography and envelope |
| Christmas green | `#174B35` | Pine, holly and tree details |
| Christmas red | `#B51F32` | Ribbon, berries and festive accents |

Define these as CSS custom properties on Christmas film roots, for example on `.film[data-occasion="christmas"]`. Do not change the birthday colour tokens globally.

Typography:

- Greeting and cake plaque: a warm, rounded serif with weight and dimensionality, close to the references. If a suitable font is not already bundled, draw or style the lettering with an available local font and layered shadows. Do not depend on a remote font request that the Content Security Policy blocks.
- Hindi: Mukta.
- Envelope heading: clean warm-ivory sans or soft serif, matching the reference.

Artwork approach:

- Prefer inline SVG and CSS for the tree, star, cake, candles, Santa, gifts and envelope, consistent with the current film, which draws its art in code.
- Match the approved references in composition, colours, proportions and details.
- Raster images are acceptable if they reproduce the approved artwork faithfully, are compressed for mobile, and have suitable resolution. Store them under `public/img/christmas/`.
- Decorative artwork is hidden from assistive technology with `aria-hidden="true"`. Interactive objects have accessible names.

---

## 8. Animation, mobile, accessibility and performance

- Use smooth easing, gentle fades, subtle scale transitions and restrained glows.
- Keep snow and particles lightweight. Reuse `public/js/film/snow.js`. Limit particle counts on small screens. Animate transforms and opacity.
- Cap canvas pixel ratio as the existing scenes do.
- Do not overlap stages. Do not start the next stage before the current interaction is complete.
- Prevent duplicate triggers from repeated taps, double clicks and repeated key presses.
- Design mobile-first for Android and iOS.
- Test widths from 320 px upward, including 360 × 640, 390 × 844, 430 × 932, and landscape phones around 740 × 360.
- Prevent horizontal scrolling, clipped text and overlapping controls.
- Respect `env(safe-area-inset-*)`.
- Keep top language and sound controls usable and clear of headings.
- Respect `prefers-reduced-motion`. Provide the same stages and outcomes with fades and shorter movement.
- Keep touch, mouse and keyboard operation.
- Stop timers, animation frames, media tracks and listeners when a scene is aborted through Back, Close, replay or destroy.
- Pause decorative animation when the document is hidden if the existing code already does so.
- Keep audio behaviour: mute button works, and music continues according to the existing audio engine.

---

## 9. Files to change

Expected Christmas changes:

| File | Change |
| --- | --- |
| `public/js/film/scenes/index.js` | New Christmas scene order. Leave `SCENE_IDS` unchanged. |
| `public/js/film/scenes/xtree.js` | Step 1 star rise and progressive lighting. Keep landing-page lit state working. |
| `public/css/scenes/xtree.css` | Step 1 appearance. |
| `public/js/film/scenes/xgreet.js` | New Step 2. |
| `public/css/scenes/xgreet.css` | New Step 2 styles. |
| `public/js/film/scenes/cake.js` | Christmas Steps 3–5. Birthday branch unchanged. Remove Christmas Santa call from inside the cake. |
| `public/css/scenes/cake.css` | Christmas cake appearance, scoped to Christmas. |
| `public/js/film/scenes/xsanta.js` | New Step 6. |
| `public/css/scenes/xsanta.css` | New Step 6 styles. |
| `public/js/film/santa.js`, `public/js/art/santa.js` | Reuse or adapt gift opening and Santa art for the centred composition. |
| `public/js/film/scenes/memories.js`, `public/css/scenes/memories.css` | Surrounding Christmas styling only. |
| `public/js/film/scenes/letter.js`, `public/css/scenes/letter.css` | Christmas envelope and opening animation. Birthday letter unchanged. |
| `public/js/i18n/christmas.js` | Christmas English and Hindi strings for new instructions and envelope subheading. |
| `public/js/i18n/scenes/xtree.js`, `public/js/i18n/scenes/cake.js` | Update Christmas instructions that describe removed gestures. |
| `public/js/christmas.js` | Landing demo continuation and scene list behaviour. |
| `content/pages/christmas.html` | Copy that describes removed interactions. |
| `server/http.js` | Allow microphone for the same origin: `microphone=(self)`. |
| `public/js/film/scenes/video.js`, `public/js/film/scenes/finale.js` | No functional changes. Palette adjustment only if needed. |
| `tests/unit/santa-layout.test.mjs` | Update for centred Santa layout. |
| `tests/film-walk.mjs` | Update the Christmas walk for the new interactions. |
| `tests/compliance/christmas.test.mjs` | Keep passing. Add checks only if server behaviour changes. |

`public/js/film/player.js` already exposes `data-occasion` on the film root. Use it for scoped CSS.

Preloading on `/christmas`: `server/site/christmas.js` preloads modules reachable from `js/christmas.js` and `js/film/scenes/xtree.js`. Confirm new modules load correctly. Add preloads only if needed for the opening scene.

---

## 10. Implementation order

1. Read the brief PDF and all four reference images.
2. Run the current Christmas film from beginning to end and record the existing stages, including lock, gate, video and finale. Use `/dev/film.html?occasion=christmas&autostart=1&preview=1` and the `/christmas` demo.
3. Run the birthday film once to establish the baseline that must remain unchanged.
4. Change `CHRISTMAS_IDS` to the target order and add empty scene modules that follow the scene contract in `public/js/film/player.js`.
5. Implement Step 1.
6. Implement Step 2.
7. Implement Steps 3–5 in the Christmas cake branch, including microphone permission handling and tap fallback.
8. Implement Step 6 with centred Santa and preserved reasons.
9. Restyle only the surroundings of Step 7.
10. Implement Steps 8 and 9.
11. Verify the letter’s Continue button leads to the video, then the finale.
12. Update the landing-page demo flow and outdated interaction copy.
13. Update tests.
14. Test the complete journey on mobile sizes, in English and Hindi, for Christmas and birthday.

---

## 11. Verification

Start the app from `birthday-ecommerce/`:

```sh
npm run dev
```

Useful URLs:

- Christmas development film: `http://localhost:3000/dev/film.html?occasion=christmas&autostart=1&preview=1`
- Birthday development film: `http://localhost:3000/dev/film.html?autostart=1&preview=1`
- Landing page: `http://localhost:3000/christmas`
- Recipient gift: `/g/{id}` for a Christmas gift, including PIN and gate
- Builder preview for a Christmas draft

Automated checks:

```sh
npm test
npm run lint
node tests/film-walk.mjs --url "http://localhost:3000/dev/film.html?occasion=christmas&autostart=1&lang=en&preview=1"
```

Adapt the film walk if its selectors depend on the old sling or cake gestures. Also run the birthday film walk.

### Acceptance checklist

**Order and continuity**

- [ ] The nine stages appear in the specified order.
- [ ] PIN lock and “Dear {name}” gate still appear before the film on recipient links.
- [ ] After the letter’s Continue button, the kitten video plays.
- [ ] After the video, the existing finale appears, with replay and its links.
- [ ] No new ending, redirect or stop occurs after Step 9.
- [ ] A gift with no photos skips only the slideshow and continues to the envelope.
- [ ] Creator preview and the `/christmas` demo follow the same Christmas order.
- [ ] Landing demo Close, Escape and browser Back still work.

**Step 1**

- [ ] The star begins on top of the unlit tree.
- [ ] The star detaches and rises smoothly toward the upper right with a golden trail.
- [ ] Lights turn on from the top, through the upper and middle sections, down to the bottom.
- [ ] The whole tree is never illuminated in one instant.
- [ ] The final frame shows the fully lit tree and the star in the sky.
- [ ] The old sling launch and letterboxed title are absent.

**Step 2**

- [ ] The greeting matches the approved maroon design: ivory 3D “Merry Christmas”, Santa hat, branches, berries, ornaments, hanging baubles, corner trees, snow hills and gold divider.
- [ ] Hindi greeting fits.

**Steps 3–5**

- [ ] The cake matches the approved chocolate cake, white dripping icing, plaque, holly, pedestal and two striped candles.
- [ ] Exactly two candles appear, both unlit.
- [ ] The first tap lights only the candle that was tapped.
- [ ] The second candle lights only when it is tapped.
- [ ] Blow invitation appears only after both are lit.
- [ ] Microphone blow works when permission is granted.
- [ ] Tap fallback works when permission is denied or the microphone is unavailable.
- [ ] Microphone tracks stop after use.
- [ ] Flames go out with subtle smoke.
- [ ] The knife cuts the cake and a slice is served.
- [ ] Santa follows after the serving animation.

**Step 6**

- [ ] Santa is centred, with a large gift bag and wrapped presents around him.
- [ ] Presents reveal the sender’s reasons.
- [ ] Layout fits mobile portrait and landscape without overlap.
- [ ] The next stage is the slideshow.

**Step 7**

- [ ] Photos, captions, order, cropping, timing, transitions and controls match the previous slideshow.
- [ ] Only surrounding styling changed.

**Steps 8–9**

- [ ] Envelope matches the approved reference.
- [ ] Heading includes the recipient’s name.
- [ ] Subheading reads “We wrote you a letter.”
- [ ] “Tap to open” is shown.
- [ ] Seal glows and becomes gold sparkles, flap opens, and the letter rises.
- [ ] The sender’s actual letter appears with the recipient’s name.
- [ ] Continue proceeds to the video.
- [ ] Language and sound controls remain available.

**Regression**

- [ ] Birthday journey order and interactions are unchanged: archery, tree, cake, balloons, memories, letter, video, finale.
- [ ] Birthday cake still uses age candles, hold-to-blow and its existing cutting flow.
- [ ] English and Hindi switching works during each Christmas stage.
- [ ] Mute works.
- [ ] Reduced-motion mode completes every stage.
- [ ] No horizontal overflow at 320 px.
- [ ] Payment, pricing, builder data, PIN protection and stored gifts are unchanged.
- [ ] `npm test` and lint pass.

Report at the end:

- files changed
- the final Christmas scene order
- confirmation that video and finale still follow the letter
- test results
- anything that could not be verified in a browser, including real microphone blowing on a physical phone

---

## 12. Instruction to the implementing agent

Implement this plan in `birthday-ecommerce/`. Follow the PDF brief and the four reference images. Preserve the photo slideshow and every stage after the letter. Keep birthday behaviour unchanged. Verify the full Christmas journey in the browser on a mobile viewport before reporting completion. Do not commit or deploy unless asked.
