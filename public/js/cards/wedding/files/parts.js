/**
 * The poster and the video of an invitation, each on a slip of its own. Both are made in this browser from the saved
 * invitation, so they always show its last version. A buyer has them on the page after payment (../ready.js), and
 * everybody with the link on a page of their own (page.js).
 *
 *   part(kind, title, text, ...more)   a slip: { el, face, room }. kind: THINGS in ../wizard/signs.js
 *   button(text, onTap, { line })
 *   createFiles({ load, address })     { els: [the poster's slip, the video's], destroy() }
 *       load()     a promise for the invitation as ../film/gift.js toGift() makes it
 *       address    of page.js. The browser inside another app (Instagram, for one) can't save a file: whoever paid in
 *                  there opens this address in Chrome or Safari
 */
import { h, fromHTML, copyText, isAbort } from '../../../core/dom.js';
import * as audio from '../../../core/audio.js';
import { toast, openModal } from '../../../core/ui.js';
import { strand } from '../wizard/garland.js';
import { THINGS } from '../wizard/signs.js';
import { saveFile, canSave, canShare, shareFile, fileName, isIphone } from './save.js';

/** While the video is made. seconds: how long it takes altogether, as far as that can be told. */
const howLong = (seconds) => `This takes ${seconds < 50 ? 'about half a minute' : seconds < 90 ? 'about a minute' : `about ${Math.round(seconds / 60)} minutes`}. Keep this page open.`;
const elsewhere = () => (isIphone() ? 'Safari' : 'Chrome');

export const button = (text, onTap, { line = false } = {}) => h('button', { class: ['rk-btn wm-act', line && 'is-line'], type: 'button', text, on: { click: onTap } });
const wait = (text) => h('p', { class: 'wm-part__wait', text });

/** Shows something else in a part. The button that was used is gone then: whoever has a keyboard goes on from the new one. */
function fill({ room }, ...more) {
  const had = room.contains(document.activeElement);
  room.replaceChildren(...more);
  const next = had && room.querySelector('button');
  if (next) next.focus({ preventScroll: true });
}

export function part(kind, title, text, ...more) {
  const face = h('div', { class: 'wm-part__face' }, h('span', { class: 'wm-part__sign' }, fromHTML(THINGS[kind])));
  const room = h('div', { class: 'wm-part__room' }, more);
  const side = h('div', { class: 'wm-part__side' }, h('h2', { class: 'wm-part__title', text: title }), h('p', { class: 'wm-part__text', text }), room);
  return { el: h('section', { class: `wm-part is-${kind}` }, face, side), face, room };
}

export function createFiles({ load: read, address }) {
  let dead = false;
  let gift = null;
  let tools = null; // { makePoster, makeVideo }
  let making = null; // the AbortController of a video in the making
  const urls = [];
  const urlOf = (blob) => { const url = URL.createObjectURL(blob); urls.push(url); return url; };

  /* ---------------------------------------------------------------- a finished file: save it, share it */
  /**
   * Puts it small beside its part. A tap shows it as large as the window: that is what it returns. A video needs a
   * moment for its first picture: what was here before stays until then, and not an empty frame.
   */
  function display(face, name, small, large, onClose) {
    const enlarge = () => {
      const picture = large();
      openModal({ content: picture, label: name, sheet: false, className: 'wm-large', onClose }).modal.querySelector('.modal-close').focus({ preventScroll: true });
      if (picture.play) picture.play().catch(() => {}); // an iPhone gives it sound only inside the tap
    };
    const open = h('button', { class: 'wm-part__open', type: 'button', attrs: { 'aria-label': `${name}, large` }, on: { click: enlarge } }, small);
    if (!small.play) { face.replaceChildren(open); return enlarge; }
    const there = () => {
      open.classList.remove('is-coming');
      for (const other of [...face.children]) if (other !== open) other.remove(); // the video itself must not be moved: it would stop
    };
    open.classList.add('is-coming');
    face.append(open);
    small.addEventListener('loadeddata', there, { once: true });
    setTimeout(there, 2500); // a phone that saves power loads it only when it is played
    return enlarge;
  }
  /** blocked(): shows what is left where a file can't be saved. */
  function handOver(place, blob, name, blocked) {
    const save = button('Save', async () => {
      const how = await saveFile(blob, name);
      if (dead) return;
      if (how === 'saved') toast('Saved. Look in your gallery or your downloads.');
      if (how === 'blocked') blocked();
    });
    const share = button('Share', async () => {
      const how = await shareFile(blob, name);
      if (how === 'failed') toast('That didn\'t work. Save it, then share it from your gallery.');
    }, { line: true });
    fill(place, h('div', { class: 'wm-acts' }, save, canShare(blob, name) ? share : null));
  }

  /* ---------------------------------------------------------------- the poster */
  const poster = part('poster', 'The poster', 'One picture with everything on it, to post or to print.');
  function noPoster(enlarge) {
    const said = h('p', { class: 'wm-part__wait', attrs: { role: 'status' } });
    const copy = button('Copy the address', async () => { said.textContent = await copyText(address) ? `Copied. Paste it in ${elsewhere()}.` : address; });
    fill(poster, wait(`This app can't save files. Open this address in ${elsewhere()}: your poster and your video are there to save.`), copy, said, button('See it large', enlarge, { line: true }));
  }
  async function drawPoster() {
    fill(poster, wait('Drawing your poster'));
    try {
      const blob = await tools.makePoster(gift);
      if (dead) return;
      const src = urlOf(blob);
      const picture = (name) => h('img', { class: name, src, attrs: { alt: 'Your poster' } });
      const enlarge = display(poster.face, 'Your poster', picture('wm-part__picture'), () => picture('wm-large__picture'));
      if (canSave()) handOver(poster, blob, fileName(gift.names, 'jpg'), () => noPoster(enlarge));
      else noPoster(enlarge);
    } catch (err) {
      console.error(err);
      if (!dead) fill(poster, wait('The poster didn\'t come out.'), button('Try again', drawPoster, { line: true }));
    }
  }

  /* ---------------------------------------------------------------- the video */
  const video = part('video', 'The video', 'The film with music, for the family groups and your status.');
  const noVideo = () => fill(video, wait(`Make it in ${elsewhere()}, at the same address. Until then the link plays the same film, with the music.`));
  // Half a minute of waiting for a file that can't be saved is worse than hearing it first.
  const make = () => { if (canSave()) fill(video, button('Make the video', makeIt)); else noVideo(); };

  async function makeIt() {
    const percent = h('span', { class: 'wm-making__n', text: '0%' });
    const time = wait(howLong(0));
    const flowers = strand();
    const from = performance.now();
    const stop = new AbortController();
    making = stop;
    const bar = h('div', { class: 'wm-making', attrs: { role: 'progressbar', 'aria-label': 'Making the video', 'aria-valuenow': 0 } }, flowers.el, percent);
    fill(video, bar, time, h('button', { class: 'wm-quiet', type: 'button', text: 'Cancel', on: { click: () => stop.abort() } }));
    try {
      const { blob, name, sound } = await tools.makeVideo(gift, {
        signal: stop.signal,
        onProgress(done) {
          const n = Math.min(99, Math.round(done * 100));
          percent.textContent = `${n}%`;
          bar.setAttribute('aria-valuenow', n);
          flowers.show(done);
          const words = howLong(done > 0.1 ? (performance.now() - from) / 1000 / done : 0);
          if (time.textContent !== words) time.textContent = words;
        },
      });
      if (dead) return;
      const src = `${urlOf(blob)}#t=0.1`; // an iPhone shows nothing of a video that doesn't play yet without a time in it
      const film = (kind, attrs) => h('video', { class: kind, src, attrs: { playsinline: true, ...attrs } });
      const plays = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const small = film('wm-part__picture', { loop: true, autoplay: plays });
      small.muted = true; // a phone lets only a silent video start by itself
      display(video.face, 'Your video', small,
        () => { audio.duck(0, 0.2); small.pause(); return film('wm-large__picture', { controls: true }); },
        () => { audio.unduck(); if (plays) small.play().catch(() => {}); });
      handOver(video, blob, name, noVideo);
      if (/\.webm$/.test(name)) video.room.append(wait('Some apps don\'t take the kind of video this browser makes. The link opens everywhere.'));
      if (sound === false) video.room.append(wait('The music didn\'t load, so this one is silent.'), h('button', { class: 'wm-quiet', type: 'button', text: 'Make it again', on: { click: makeIt } }));
    } catch (err) {
      if (dead) return;
      if (isAbort(err)) { make(); return; }
      if (err.code === 'unsupported') { fill(video, wait('This browser can\'t make the video. The link plays the same film, and the poster is yours to save.')); return; }
      console.error(err);
      fill(video, wait('The video didn\'t come out.'), button('Try again', makeIt, { line: true }));
    } finally {
      making = null;
    }
  }

  /* ---------------------------------------------------------------- the saved invitation */
  async function load() {
    for (const place of [poster, video]) fill(place, wait('One moment'));
    try {
      // The video has to be started inside the tap, so its code is here before there is a button for it.
      const [saved, { makePoster }, { makeVideo }] = await Promise.all([read(), import('./poster.js'), import('./video.js')]);
      gift = saved;
      tools = { makePoster, makeVideo };
    } catch (err) {
      if (dead) return;
      const text = err.code === 'network' ? 'No internet. Check your connection and try again.' : 'Your details didn\'t load.';
      fill(poster, wait(text), button('Try again', load, { line: true }));
      fill(video);
      return;
    }
    if (dead) return;
    make();
    drawPoster();
  }

  const onUnload = (e) => { if (!making) return; e.preventDefault(); e.returnValue = ''; };
  window.addEventListener('beforeunload', onUnload);
  load();

  return {
    els: [poster.el, video.el],
    destroy() {
      dead = true;
      if (making) making.abort();
      window.removeEventListener('beforeunload', onUnload);
      for (const url of urls) URL.revokeObjectURL(url);
    },
  };
}
