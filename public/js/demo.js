/**
 * /demo: a sample birthday surprise anyone can watch, with made-up names and the party-cat
 * pictures as its "photos". Same player and scenes as a real gift, no PIN and no server data.
 * The finale's "Make one for someone" link leads to the builder.
 */
import { register, setLang, getLang } from './core/i18n.js';
import filmStrings from './i18n/film.js';
import * as audio from './core/audio.js';
import { getConfig } from './core/api.js';
import { showGate } from './film/lock.js';
import { createPlayer, normaliseGift, firstName } from './film/player.js';
import { loadScenes } from './film/scenes/index.js';
import { initAnalytics, track } from './core/analytics.js';
import { captureCouponParam } from './core/coupon-link.js';

// A ?coupon= link to the example: keep the code for the pay sheet (before analytics reads the URL).
captureCouponParam();
register(filmStrings);
const q = new URLSearchParams(location.search);
if (q.get('lang') === 'hi' || q.get('lang') === 'en') setLang(q.get('lang'), { persist: false });
const hi = getLang() === 'hi';

const SAMPLE = hi ? {
  recipient: 'सुहानी', sender: 'Yuvraj', age: 24, cake: 'chocolate',
  reasons: ['तुम्हारी हँसी मेरा बुरा दिन भी ठीक कर देती है', 'तुम्हें हर छोटी बात याद रहती है', 'तुम्हारे साथ सोमवार भी शुक्रवार लगता है', 'तुमने मुझे कभी हार नहीं मानने दी', 'तुमसे दुनिया थोड़ी और प्यारी है'],
  captions: ['पार्टी की तैयारी', 'केक कब कटेगा?', 'सबसे प्यारी मुस्कान', 'आज तो जश्न है'],
  letter: 'जन्मदिन मुबारक! यह एक नमूना है, तो यहाँ आपकी अपनी चिट्ठी होगी: कोई याद, कोई शुक्रिया, आने वाले साल के लिए कोई दुआ। जो बात आप अक्सर नहीं कह पाते, वही यहाँ सबसे अच्छी लगती है। ढेर सारा प्यार।',
} : {
  recipient: 'Suhani', sender: 'Yuvraj', age: 24, cake: 'chocolate',
  reasons: ['Your laugh fixes my worst days', 'You remember every little thing', 'You make Mondays feel like Fridays', 'You never let me give up', 'The world is softer with you in it'],
  captions: ['Party prep', 'Is it cake time yet?', 'Best smile in the room', 'Officially celebrating'],
  letter: 'Happy birthday! This is an example, so imagine your own words here: a memory only the two of you share, a thank-you you never said out loud, a wish for the year ahead. The things you rarely say are the ones that land best. Here is to the most wonderful year yet.',
};
const CATS = [['cat-1', 293, 388], ['cat-2', 307, 428], ['cat-3', 245, 412], ['cat-4', 250, 367]];

const gift = normaliseGift({
  ...SAMPLE,
  photos: CATS.map(([f, w, h], i) => ({ url: `/img/cats/${f}.webp`, caption: SAMPLE.captions[i], w, h })),
  lang: getLang(),
});

async function boot() {
  initAnalytics({ pageType: 'demo', title: 'Example birthday surprise' });
  document.getElementById('app').replaceChildren();
  getConfig().then((cfg) => { if (cfg.music && cfg.music.url) audio.configure({ musicUrl: cfg.music.url }); }).catch(() => {});
  const names = { to: gift.recipient, toFirst: firstName(gift.recipient), from: gift.sender, fromFirst: firstName(gift.sender) };
  const scenesReady = loadScenes();
  await showGate({ names });
  track('demo_started', { lang: getLang() });
  audio.preload('theme');
  const player = createPlayer({ gift, scenes: await scenesReady, preview: false });
  player.start();
}

boot();
