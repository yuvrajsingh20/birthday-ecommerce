/**
 * The page and the white card every recap maker shows its steps in: the round buttons at the top with
 * the progress between them, the open step, and the button that stays under it.
 *
 *   createCard({ root, steps, progress, backLabel, onHome(), onPreview() })
 *     steps      one function per step: ({ changed }) => { title, sub, body, foot(), leave(), destroy() }
 *                  title, sub  a text, or a function that is asked again each time the step opens
 *                  foot()      what is under the card: { label, later (the pale button), off (disabled), note, hint }
 *                  leave()     called when the button takes the buyer on
 *                  stale()     true when an earlier step changed what this one offers: it is built again
 *                  changed()   call it when foot() may say something else now
 *     progress   { el, show(step, count) }
 *     backLabel  (step) => the arrow's name for screen readers
 *   returns { goTo(step), show(), hide(), destroy() }: hidden while the preview is open
 *
 * A step is built when it is first opened and then kept, so going back finds it as it was left.
 */
import { h, fromHTML } from '../core/dom.js';
import { icon } from '../core/ui.js';
import * as audio from '../core/audio.js';
import { updateDraft } from '../core/store.js';
import { BACK } from './ready.js';

const text = (t) => (typeof t === 'function' ? t() : t || '');

export function createCard({ root, steps, progress, backLabel = () => 'Back', onHome = () => {}, onPreview = () => {} }) {
  const last = steps.length;
  const views = []; // by step number
  let at = 0;

  const back = h('button', { class: 'rk-round', type: 'button', on: { click: () => { if (at > 1) goTo(at - 1); else onHome(); } } }, fromHTML(BACK));
  const sound = h('button', { class: 'rk-round is-glass', type: 'button', on: { click: switchSound } });
  const button = h('button', { class: 'rk-btn', type: 'submit' });
  const note = h('p', { class: 'rk-wz__note', attrs: { role: 'status' } });
  const hint = h('p', { class: 'rk-wz__hint' });
  const card = h('div', { class: 'rk-wz__card' }, h('div', { class: 'rk-wz__foot' }, button, note, hint));
  const el = h('main', { class: 'rk rk-wz' },
    h('header', { class: 'rk-wz__top' }, back, progress.el, sound),
    h('div', { class: 'rk-wz__room' }, card));

  function paintSound() {
    const muted = audio.isMuted();
    sound.setAttribute('aria-label', muted ? 'Unmute music' : 'Mute music');
    sound.replaceChildren(icon(muted ? 'soundOff' : 'soundOn'));
  }
  function switchSound() {
    audio.unlock();
    if (!audio.toggleMute() && !audio.currentMusic()) audio.playMusic('theme');
  }

  function paintFoot() {
    const { label, later, off, note: missing, hint: more } = views[at].foot();
    if (button.textContent !== label) button.textContent = label; // new text under a finger, and Safari forgets the tap
    button.disabled = Boolean(off);
    button.classList.toggle('is-later', Boolean(later));
    if (note.textContent !== (missing || '')) note.textContent = missing || '';
    hint.textContent = more || '';
  }

  function next() {
    const view = views[at];
    if (view.foot().off) return;
    if (view.leave) view.leave();
    if (at < last) goTo(at + 1);
    else onPreview();
  }

  /**
   * Enter moves to the next text field and, in the last one, goes on. It never presses "Do this later":
   * that would skip a step by accident.
   */
  function onEnter(e, form) {
    // 229 is Safari's word for a key that only finishes what a Hindi keyboard was composing
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !e.target.matches('input[type="text"]')) return;
    e.preventDefault();
    const inputs = [...form.querySelectorAll('input[type="text"]')];
    const empty = inputs.find((input) => input.required && !input.value.trim());
    const following = inputs[inputs.indexOf(e.target) + 1] || empty;
    const { off, later } = views[at].foot();
    if (at === 1 && !off) next();
    else if (following) following.focus();
    else if (!off && !later) next();
    else if (matchMedia('(pointer: coarse)').matches) e.target.blur(); // puts the phone's keyboard away
  }

  function build(step) {
    const view = steps[step - 1]({ changed: () => { if (at === step) paintFoot(); } });
    const form = h('form', {
      class: 'rk-wz__form',
      attrs: { id: `rk-step-${step}`, 'aria-label': `Step ${step} of ${last}`, novalidate: true },
      on: { submit: (e) => { e.preventDefault(); next(); }, keydown: (e) => onEnter(e, form) },
    }, view.body);
    const heading = h('h1', { class: 'rk-wz__title', attrs: { tabindex: '-1' } });
    const sub = view.sub ? h('p', { class: 'rk-wz__sub' }) : null;
    return { ...view, form, heading, line: sub, el: h('div', { class: 'rk-wz__view' }, heading, sub, form) };
  }

  function goTo(step) {
    const to = Math.min(last, Math.max(1, Math.round(Number(step)) || 1));
    const first = !at;
    if (at) views[at].el.remove();
    at = to;
    if (views[at] && views[at].stale && views[at].stale()) {
      if (views[at].destroy) views[at].destroy();
      views[at] = null;
    }
    if (!views[at]) views[at] = build(at);
    const view = views[at];
    view.heading.textContent = text(view.title);
    if (view.line) view.line.textContent = text(view.sub);
    card.prepend(view.el); // put back in, it floats up again
    button.setAttribute('form', view.form.id);
    back.setAttribute('aria-label', backLabel(at));
    progress.show(at, last);
    paintFoot();
    updateDraft({ step: at });
    if (first) return;
    card.scrollTop = 0;
    window.scrollTo({ top: 0 });
    // The heading, not the first field: that would open a phone's keyboard over the new step.
    view.heading.focus({ preventScroll: true });
  }

  // The second click of a double click would land on the next step's button.
  button.addEventListener('click', (e) => { if (e.detail > 1) e.preventDefault(); });

  // A photo dropped beside its place would open in the tab instead of the maker.
  for (const type of ['dragover', 'drop']) {
    el.addEventListener(type, (e) => {
      if (e.defaultPrevented || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return;
      if (e.target.matches('input[type="file"]')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'none';
    });
  }

  const stopMute = audio.onMuteChange(paintSound);
  paintSound();
  root.appendChild(el);

  return {
    goTo,
    show() {
      el.hidden = false;
      paintFoot();
      button.focus({ preventScroll: true }); // the button that opened the preview
    },
    hide() { el.hidden = true; },
    destroy() {
      stopMute();
      for (const view of views) if (view && view.destroy) view.destroy();
      el.remove();
    },
  };
}
