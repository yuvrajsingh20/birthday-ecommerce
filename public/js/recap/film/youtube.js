/**
 * The song's YouTube player. It opens only when someone taps play, always in plain sight, at least
 * 200×200 with nothing over it (YouTube's rules for embedded players), so it is laid over the record's
 * sleeve in real pixels instead of being scaled with the stage. The film's own music stops meanwhile.
 */
import { h } from '../../core/dom.js';
import { icon } from '../../core/ui.js';
import * as audio from '../../core/audio.js';

const MIN = 200;
/** The close button's size (as in scene-song.css) and the space it keeps from the player. */
const CLOSE = 36;
const GAP = 8;
/** On a layer shorter than this the film's heading sits right above the sleeve: the button goes beside it. */
const SHORT = 480;

/**
 * layer   a positioned element with room for the player (the film, or the dark area around the phone)
 * anchor  the sleeve's picture: the player covers it, larger when the picture is under 200 px
 */
export function openYouTube({ layer, anchor, id, title, onClose = () => {} }) {
  const close = h('button', { class: 'rf-yt__close', type: 'button', attrs: { 'aria-label': 'Stop the song' } }, icon('close'));
  const frame = h('iframe', {
    attrs: {
      src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0`,
      title: `${title || 'Our song'} on YouTube`,
      allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true,
      referrerpolicy: 'strict-origin-when-cross-origin',
    },
  });
  const el = h('div', { class: 'rf-yt' }, frame, close);
  const hadFocus = anchor.contains(document.activeElement);
  let open = true;
  // The page's own sound button can't reach into YouTube's player: muting stops the song.
  const offMute = audio.onMuteChange((muted) => { if (muted) shut(); });

  function place() {
    if (!open || !anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const l = layer.getBoundingClientRect();
    const size = Math.max(MIN, Math.ceil(a.width));
    const above = l.height >= SHORT || l.width < size + CLOSE + GAP;
    const spare = (size - a.height) / 2; // it reaches past a small picture: more upwards, so the title stays readable
    const keep = (at, low, high) => Math.floor(Math.max(low, Math.min(at, high - size)));
    const left = keep(a.left - l.left - spare, 0, above ? l.width : l.width - CLOSE - GAP);
    const top = keep(a.top - l.top - spare - Math.min(spare, 18), above ? CLOSE + GAP : 0, l.height);
    // The button above the player keeps clear of the sleeve's edge too.
    const sleeve = anchor.parentElement.getBoundingClientRect().top - l.top;
    const lift = Math.round(Math.min(Math.max(0, top - sleeve) + GAP, top - CLOSE));
    Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${size}px`, height: `${size}px` });
    Object.assign(close.style, above
      ? { left: 'auto', right: '0', top: 'auto', bottom: `calc(100% + ${lift}px)` }
      : { left: `calc(100% + ${GAP}px)`, right: 'auto', top: '0', bottom: 'auto' });
  }

  function shut() {
    if (!open) return;
    open = false;
    offMute();
    const focused = el.contains(document.activeElement);
    window.removeEventListener('resize', place);
    el.remove();
    audio.playMusic('theme', { fade: 1.2 });
    onClose();
    if (focused && anchor.isConnected) anchor.focus({ preventScroll: true });
  }

  close.addEventListener('click', shut);
  window.addEventListener('resize', place);
  audio.stopMusic({ fade: 0.5 });
  layer.appendChild(el);
  place();
  if (hadFocus) close.focus({ preventScroll: true });
  return { el, place, close: shut };
}
