/**
 * The /maker page: one live tree in the hero (the film's real opening scene), the pickers that
 * change it, and the rest of the film full screen. "Add your words" puts the names and the tree in
 * the Christmas draft (core/store.js) and opens the builder. Names are only ever set as text, and
 * never go into an address: the Meta pixel and analytics see page URLs.
 */
import * as i18n from './core/i18n.js';
import * as audio from './core/audio.js';
import { clipChars, cleanName } from './core/dom.js';
import { getOrder, reloadDraft, updateDraft, saveNow } from './core/store.js';
import { paths, TREES } from './core/occasion.js';
import { createPlayer, normaliseGift } from './film/player.js';
import { loadScenes, useChristmasMusic, CHRISTMAS_IDS } from './film/scenes/index.js';

const $ = (s) => document.querySelector(s);
const form = $('#make');
const stage = $('#stage');
const to = $('#f-to');
const from = $('#f-from');
const NAME_MAX = 30; // as in the builder (builder/steps.js LIMITS)

// Only the film changes language, and its Hindi styles follow <html lang> (core/i18n.js sets it). The
// words of this page are English: say so, for screen readers and translators.
for (const el of document.querySelectorAll('.skip, .site-header, .xh__copy, .xh__intro, #make, .band, .site-footer')) el.lang = 'en-IN';
if (form && stage && to && from) startMaker();

function startMaker() {

// The film's one song starts buffering now, so #play and #rest start it at once.
useChristmasMusic();

/* ---------------------------------------------------------------- the sample film */
const SAMPLE = {
  en: {
    to: 'Ananya',
    from: 'Rahul',
    reasons: ['Your laugh fixes my worst days', 'You remember every little thing', 'You make Mondays feel like Fridays', 'You never let me give up', 'The world is softer with you in it'],
    letter: 'This year had its hard days, and somehow you were in all of the good ones. I still think about that rainy evening when everything was shut and we ate cake on the steps and laughed until the guard came. I hope these days are slow and warm, with good food, long calls and no alarms. Thank you for being the person I come home to.',
    captions: ['Park Street, all lit up', 'First plum cake of the year', 'Manali, our first snow'],
  },
  hi: {
    to: 'अनन्या',
    from: 'राहुल',
    reasons: ['आपकी हँसी से बुरा दिन भी अच्छा हो जाता है', 'आपको मेरी हर छोटी बात याद रहती है', 'आपके साथ हर दिन त्योहार लगता है', 'आपने मुझे कभी हार नहीं मानने दी', 'आपसे दुनिया थोड़ी और प्यारी है'],
    letter: 'इस साल कुछ दिन मुश्किल थे, पर हर अच्छे दिन में आपका साथ था। वह बारिश वाली शाम अब भी याद है, जब सब कुछ बंद था और हमने सीढ़ियों पर बैठकर केक खाया था। दुआ है कि ये दिन सुकून से भरे हों। आप हैं तो घर, घर लगता है।',
    captions: ['पार्क स्ट्रीट की रोशनी', 'साल का पहला प्लम केक', 'मनाली, हमारी पहली बर्फ़'],
  },
};

const look = () => form.elements.look.value;

function sampleGift(extra = {}) {
  const lang = i18n.getLang();
  const s = SAMPLE[lang];
  return normaliseGift({
    recipient: cleanName(to.value) || s.to,
    sender: cleanName(from.value) || s.from,
    reasons: s.reasons,
    letter: s.letter,
    photos: s.captions.map((caption, i) => ({ url: `/img/christmas/photo-${i + 1}.jpg`, caption, w: 900, h: 900 })),
    occasion: 'christmas',
    tree: look(),
    lang,
    ...extra,
  });
}

/* ---------------------------------------------------------------- the tree in the hero */
let hero = null;
let treeScene = null;
let visible = true;
let film = null; // the rest of the film, while it is open (see watch)

/** keepMusic: the song plays on into what replaces the tree (else it fades out with it, as when scrolled away). */
function dropTree({ keepMusic = false } = {}) {
  if (!hero) return;
  const old = hero;
  hero = null;
  const music = keepMusic && audio.currentMusic();
  old.root.remove();
  old.destroy(); // fades the music out…
  if (music) audio.playMusic(music); // …and this brings it straight back up: no pause, no restart
}

async function showTree(lit, { keepMusic = false } = {}) {
  if (!treeScene) [treeScene] = await loadScenes(['xtree']);
  dropTree({ keepMusic });
  if (!visible || film || !treeScene) return; // scrolled away, or covered by the film: don't draw it
  const player = createPlayer({
    gift: sampleGift({ lit }),
    scenes: [treeScene],
    mountInto: stage,
    onScene: (id) => { if (id === 'ended' && hero === player) watch('xgreet'); },
  });
  hero = player;
  player.lit = lit;
  player.root.dataset.bare = '1'; // no title bar above the tree here: it may start higher
  player.start();
}

/* ---------------------------------------------------------------- the rest of the film, full screen */
let filmEntry = false; // the film owns the current history entry, so the phone's Back button closes it

/** Keep Tab and screen readers inside the film while it covers the page. */
function holdPage(on) {
  for (const el of document.body.children) if (!el.classList.contains('watch')) el.inert = on;
}

async function watch(start) {
  if (film) return;
  const box = document.createElement('div');
  box.className = 'watch';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'The Christmas film');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'watch__close';
  close.textContent = 'Close';
  close.lang = 'en-IN';
  close.addEventListener('click', leave);
  box.append(close);
  const mine = { box, back: document.activeElement, player: null };
  film = mine;
  dropTree({ keepMusic: true }); // the song carries on from the tree into the film
  document.body.append(box);
  document.documentElement.classList.add('is-watching');
  holdPage(true);
  close.focus({ preventScroll: true });
  try { history.pushState({ film: true }, ''); filmEntry = true; } catch { /* Back just leaves the page */ }
  const scenes = await loadScenes(CHRISTMAS_IDS.slice(1));
  if (film !== mine) return; // closed while loading
  mine.player = createPlayer({ gift: sampleGift(), scenes, mountInto: box });
  mine.player.start(start);
  audio.playMusic('theme'); // usually playing already (then nothing happens); the tree starts it in the whole film
  // The finale's "make one too" link leads to this page: just go back to the pickers.
  box.addEventListener('click', (e) => {
    const a = e.target instanceof Element && e.target.closest('.fn-make');
    if (!a) return;
    e.preventDefault();
    leave();
    // After the browser has gone back one entry: it restores the old scroll position then.
    setTimeout(() => {
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
      to.focus({ preventScroll: true });
    }, 120);
  });
}

function leave() {
  if (!film) return;
  const { box, player, back } = film;
  film = null;
  if (player) player.destroy();
  box.remove();
  document.documentElement.classList.remove('is-watching');
  holdPage(false);
  if (back && back.isConnected) back.focus({ preventScroll: true });
  if (filmEntry) { filmEntry = false; history.back(); }
  showTree(true);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });
window.addEventListener('popstate', () => { if (film) { filmEntry = false; leave(); } });

/* ---------------------------------------------------------------- pickers */
const isPaid = (order) => Boolean(order && order.status === 'active');

/**
 * Fill in what this browser already knows, at the start and each time Back brings this page back.
 * `first`: this script has only just arrived. On a slow phone people are typing by then, so whatever
 * they have already entered stays.
 */
function fillIn(first = false) {
  const order = getOrder();
  const draft = reloadDraft();
  // A tree they already started comes back with its names. Once it is paid for, the next one is new.
  to.value = (first && to.value) || (isPaid(order) ? '' : draft.recipient);
  from.value = (first && from.value) || draft.sender;
  const picked = first && look() !== TREES[0];
  if (!picked && !isPaid(order) && TREES.includes(draft.tree)) form.elements.look.value = draft.tree;

  // Paid, then the tab was closed: this page is where they come back to, so say where the link is.
  const ended = isPaid(order) && order.expiresAt && Date.now() > Number(order.expiresAt); // e.g. last year's tree
  const waiting = order && !ended && (isPaid(order) || order.status === 'paid-unconfirmed');
  const ready = $('#ready');
  ready.replaceChildren();
  ready.hidden = !waiting;
  if (!waiting) return;
  const name = cleanName(order.recipient);
  const link = document.createElement('a');
  link.href = paths().create;
  link.textContent = isPaid(order) ? `Your tree${name ? ` for ${name}` : ''} is ready. See its link and PIN` : 'Your last payment is being confirmed. See your gift';
  ready.append(link);
}
fillIn(true);
window.addEventListener('pageshow', (e) => { if (e.persisted) { fillIn(); if (hero) showTree(true); } });

let wait = 0;
form.addEventListener('input', (e) => {
  for (const input of [to, from]) {
    const v = clipChars(input.value, NAME_MAX);
    if (v !== input.value) input.value = v;
  }
  clearTimeout(wait);
  wait = setTimeout(() => showTree(true), e.target.type === 'radio' ? 0 : 450);
});

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const names = { recipient: cleanName(to.value), sender: cleanName(from.value) };
  // Read it again now: the words may have been written since this page opened (another tab, or Back).
  const d = reloadDraft();
  updateDraft({
    ...names,
    tree: look(),
    // The gift opens in the language being used here, unless it was already chosen with the PIN.
    ...(d.pin ? {} : { lang: i18n.getLang() }),
    // Both names and the tree are done here: start with the words, or where they left off.
    step: names.recipient && names.sender ? Math.max(3, isPaid(getOrder()) ? 3 : d.step) : 1,
  });
  saveNow();
  const lang = new URLSearchParams(location.search).get('lang');
  location.assign(`${paths().create}${lang === 'en' || lang === 'hi' ? `?lang=${lang}` : ''}`);
});

$('#play').addEventListener('click', () => {
  audio.unlock();
  audio.playMusic('theme'); // the song starts in this tap and runs on under the tree and the film
  clearTimeout(wait);
  visible = true; // it may be off the top of the screen: it is scrolled into view below
  showTree(false, { keepMusic: true });
  const r = stage.getBoundingClientRect();
  if (r.top < 60 || r.bottom > innerHeight) stage.scrollIntoView({ behavior: 'smooth', block: innerWidth < 1000 ? 'start' : 'center' });
});
$('#rest')?.addEventListener('click', () => { audio.unlock(); audio.playMusic('theme'); watch('cake'); });
i18n.onLangChange(() => { if (hero && hero.lit) showTree(true); });

showTree(false);
// Off screen the tree stops (it is drawn every frame); it comes back lit.
new IntersectionObserver(([e]) => {
  const now = e.isIntersecting;
  if (now === visible) return;
  visible = now;
  if (!now) dropTree();
  else if (!hero) showTree(true);
}, { rootMargin: '200px' }).observe(stage);
}
