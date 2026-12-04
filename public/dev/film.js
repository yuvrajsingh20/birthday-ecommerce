/**
 * Dev harness for the gift film. Plays any scene with a sample gift.
 *
 *   /dev/film.html?scene=cake            start at the cake and continue to the end
 *   &only=1                              play just that scene
 *   &lang=hi                             Hindi UI
 *   &preview=1                           creator preview chrome (badge + Back) and finale CTA
 *   &reasons=0..5  &photos=0..5  &age=23|none  &cake=chocolate|strawberry|vanilla
 *   &name=...  &from=...  &letter=short|long
 *   &autostart=1                         skip the "Start" button (no audio until a tap)
 *   &addons=a,b,c                        paid extras by id (a text add-on: id:text, e.g. &addons=topper:Ananya)
 *   &gl=off|low|mid|high                 classic scenes, or force a 3D performance tier
 *   &s3d=cake,letter                     play these scenes' 3D versions even if not listed in SCENES_3D
 *   scene=_probe                         a probe of the 3D film world (box, camera, anchored button)
 *
 * Automation: window.__film = { ready, scene, log[], player, gift }. The current scene id is also
 * on .film[data-scene]; it becomes "ended" after the last scene.
 */
import * as i18n from '../js/core/i18n.js';
import * as audio from '../js/core/audio.js';
import { createPlayer, normaliseGift } from '../js/film/player.js';
import { getConfig } from '../js/core/api.js';
import { loadScenes, SCENE_IDS } from '../js/film/scenes/index.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? Math.max(0, Math.min(5, Number(q.get(k)) || 0)) : d);
if (q.get('lang') === 'hi' || q.get('lang') === 'en') i18n.setLang(q.get('lang'), { persist: false });

const hi = i18n.getLang() === 'hi';
const REASONS = hi
  ? ['तुम्हारी हँसी मेरी पसंदीदा आवाज़ है', 'तुम्हारे साथ हर दिन त्योहार लगता है', 'तुम मेरी हर बात ध्यान से सुनते हो', 'मुश्किल दिनों में तुम्हारा फ़ोन सब ठीक कर देता है', 'तुमसे दुनिया थोड़ी और प्यारी है']
  : ['Your laugh fixes my worst days', 'You remember every little thing', 'You make Mondays feel like Fridays', 'You never let me give up', 'The world is softer with you in it'];
const CAPTIONS = hi ? ['गोवा, 2023', 'दिवाली की रात', 'पिकनिक', '', 'समंदर किनारे'] : ['Goa, 2023', 'Diwali night', 'That picnic', '', 'Beach day'];
const LETTER_SHORT = hi
  ? 'जन्मदिन मुबारक! तुम्हारे साथ बिताया हर पल मेरे लिए ख़ास है। इस साल तुम्हें ढेर सारी ख़ुशियाँ मिलें।'
  : 'Happy birthday! Every moment with you is a gift. I hope this year is gentle and full of good surprises.';
const LETTER_LONG = hi
  ? 'जन्मदिन मुबारक हो! सोचता रहता हूँ कि तुम्हारे जैसा दोस्त मिलना कितनी बड़ी किस्मत है। तुमने मुझे मेरे सबसे बुरे दिनों में भी संभाला, और मैं शायद ही कभी शुक्रिया कह पाया। इस साल तुम्हारी हर छोटी-बड़ी ख़्वाहिश पूरी हो, और हर सुबह तुम्हें थोड़ी और मुस्कान दे। तुम हो तो सब कुछ आसान लगता है। ढेर सारा प्यार।'
  : 'Happy birthday! I keep thinking about how lucky I am to know you. You have been there on my worst days and somehow made them lighter, and I never say thank you enough. This year I hope every small wish comes true, every morning gives you a reason to smile, and every plan you keep postponing finally happens. Thank you for being exactly who you are.';

const nR = num('reasons', 5);
const nP = num('photos', 3);
const draft = {
  recipient: q.get('name') || (hi ? 'अनन्या' : 'Ananya'),
  sender: q.get('from') || (hi ? 'राहुल' : 'Rahul'),
  age: q.get('age') === 'none' ? '' : (q.get('age') || '23'),
  cake: q.get('cake') || 'chocolate',
  reasons: REASONS.slice(0, nR),
  photos: Array.from({ length: nP }, (_, i) => ({ url: `/dev/samples/photo-${i + 1}.jpg`, caption: CAPTIONS[i], w: 800, h: 600 })),
  letter: q.get('letter') === 'short' ? LETTER_SHORT : LETTER_LONG,
  lang: i18n.getLang(),
  addOns: Object.fromEntries((q.get('addons') || '').split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const i = x.indexOf(':');
    return i > 0 ? [x.slice(0, i), decodeURIComponent(x.slice(i + 1))] : [x, true];
  })),
};
const gift = normaliseGift(draft);
const state = { ready: false, scene: null, log: [], player: null, gift };
window.__film = state;

/** Minimal scene that exercises the player helpers (used to test the player itself). */
const SMOKE = {
  id: 'smoke',
  backdrop: 'night',
  chrome: 'dark',
  async play(stage, ctx) {
    const title = document.createElement('h2');
    title.className = 'scene-title';
    title.textContent = `Hello ${ctx.names.toFirst} — ${ctx.t('film.continue')}`;
    const box = document.createElement('div');
    box.style.cssText = 'width:120px;height:120px;margin-top:80px;border-radius:24px;background:#ff8fab';
    stage.append(title, box);
    const off = ctx.gestureHint(box, 'tap');
    await ctx.tapAnywhere({ delay: 300 });
    off();
    await ctx.continueButton({});
  },
};

async function boot() {
  try {
    const cfg = await getConfig();
    if (cfg.music && cfg.music.url) audio.configure({ musicUrl: cfg.music.url });
  } catch { /* the harness also works without the API */ }
  let ids = SCENE_IDS;
  const start = q.get('scene');
  if (start && q.get('only') === '1') ids = [start];
  else if (start && SCENE_IDS.includes(start)) ids = SCENE_IDS.slice(SCENE_IDS.indexOf(start));
  const scenes = start === '_smoke' ? [SMOKE] : start === '_probe' ? [(await import('./probe-scene.js')).default] : await loadScenes(ids);
  const preview = q.get('preview') === '1';
  const player = createPlayer({
    gift,
    scenes,
    preview,
    onExit: () => { state.log.push({ t: Date.now(), event: 'exit' }); },
    finaleCta: preview ? { onClick: () => state.log.push({ t: Date.now(), event: 'finale-cta' }) } : null,
    onScene: (id) => { state.scene = id; state.log.push({ t: Date.now(), event: 'scene', id }); console.log('[harness] scene', id); },
  });
  state.player = player;
  state.ready = true;
  player.start();
}

if (q.get('autostart') === '1') boot();
else {
  const wrap = document.createElement('div');
  wrap.className = 'harness-start';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Start ▶';
  btn.addEventListener('click', () => { audio.unlock(); wrap.remove(); boot(); });
  wrap.appendChild(btn);
  document.body.appendChild(wrap);
}
