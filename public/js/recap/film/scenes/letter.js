/**
 * "Words I meant to say": an envelope with the sender's initial. It opens by itself a moment after the
 * scene starts, or at once when its wax seal is tapped: the wax breaks in two and falls, the flap turns
 * up, the sheet slides out and grows to the whole letter, which is then written out by hand.
 */
import { h, fromHTML, clipChars } from '../../../core/dom.js';

/** The opening, in ms after the wax breaks. By itself it breaks BY_ITSELF ms into the scene. */
const BY_ITSELF = 1000;
const FLAP = 450;
const SLIDE = 1300;
const GROW = 2300;
const WRITE = 3300;
/** The whole letter is written in this time; a very short one takes its own, slower pace. */
const WRITING = 2800;
const PER_SIGN = 60;

/** The sheet may grow to this height (stage px) before the writing gets smaller. */
const SHEET_MAX = 505;
/** Handwriting sizes, largest first: [font size, line height]. */
const SIZES = [[25, 40], [24, 37], [23, 34.5], [22, 32], [21, 30], [20, 28], [19, 26], [18, 24], [17, 22.4], [16, 20.8], [15, 19.4], [14, 18], [13, 16.7], [12, 15.4], [11, 14], [10, 12.6]];

/* ---------- the line that gets the marker */
const WORDS = /[\p{L}\p{N}]/u;
const SMALL_LETTER = /^[^\p{L}\p{N}\s]*\p{Ll}/u;
/** What ends a sentence, in English and Hindi, with the quotes, brackets or hearts right behind it. */
const ENDS = /([.!?…।॥]+)([^\p{L}\p{N}\s]*)$/u;
const TITLES = /^(?:mr|mrs|ms|dr|st|rs)\.$/i;
const SHORTS = /^(?:[ap]\.m|e\.g|i\.e|etc|vs)\.$/i;
/** A letter of one sentence is marked whole, which only reads well when it is short. */
const ONE_LINE = 90;

/** Does a new sentence start at `next`, after `before` and the white space `gap`? */
function startsSentence(before, gap, next) {
  if (!WORDS.test(next)) return false; // only a heart or a smile is left
  const word = before.slice(before.search(/\S+$/));
  const small = SMALL_LETTER.test(next);
  if (gap.includes('\n') && !small && !/[,;:–—-]$/.test(word)) return true;
  const end = ENDS.exec(word);
  if (!end || TITLES.test(word)) return false;
  // "at 2 a.m. and", "well... you", '"reached?" text' go on
  return !(small && (SHORTS.test(word) || /\.\.|…/.test(end[1]) || /["'”’»)\]]/.test(end[2])));
}

/** The letter in three parts: before the last sentence, the sentence, and a signature after it ('' if none). */
export function splitLetter(text, sender = '') {
  const starts = [0];
  for (const gap of text.matchAll(/\s+/g)) {
    const at = gap.index + gap[0].length;
    if (startsSentence(text.slice(0, gap.index), gap[0], text.slice(at))) starts.push(at);
  }
  let from = starts.pop();
  let to = text.length;
  const tail = text.slice(from);
  // "Love, Kabir" under the letter is not the line that matters
  if (starts.length && sender && tail.length <= sender.length + 24 && !ENDS.test(tail) && tail.toLowerCase().includes(sender.toLowerCase())) {
    to = text.slice(0, from).trimEnd().length;
    from = starts.pop();
  }
  if (from === 0 && to > ONE_LINE) return [text, '', ''];
  return [text.slice(0, from), text.slice(from, to), text.slice(to)];
}

/** Where the text may be cut while it is being written: never inside a letter with its vowel sign or an emoji. */
function cutsOf(text) {
  const signs = typeof Intl !== 'undefined' && Intl.Segmenter
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    : Array.from(text);
  let at = 0;
  return signs.map((s) => { at += s.length; return at; });
}

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 20.4C6.4 16.6 3 13.3 3 9.2 3 6.4 5.1 4.4 7.6 4.4c1.8 0 3.5 1 4.4 2.7.9-1.7 2.6-2.7 4.4-2.7C18.9 4.4 21 6.4 21 9.2c0 4.1-3.4 7.4-9 11.2z"/></svg>';

export default {
  id: 'letter',
  create(f) {
    const { sender, recipient, letter, roll } = f.gift;
    const cuts = cutsOf(letter);
    let alive = true;
    let broken = false;
    let written = false;

    /* ---------- the writing: everything is laid out from the start, what is not written yet is hidden */
    let at = 0;
    const parts = splitLetter(letter, sender).map((text, i) => {
      const from = at;
      at += text.length;
      const done = h('span');
      const rest = h('span', { class: 'rf-letter-rest', text });
      return { from, text, done, rest, el: h(i === 1 ? 'mark' : 'span', {}, done, rest) };
    }).filter((p) => p.text);
    const caret = h('i', { class: 'rf-letter-caret' });
    const ink = h('p', { class: 'rf-letter-ink', attrs: { 'aria-hidden': 'true', dir: 'auto' } }, parts.map((p) => p.el), caret);

    const sheet = h('div', { class: 'rf-letter-sheet', attrs: { tabindex: '-1' }, on: { click: finishWriting } },
      h('h3', { class: 'rf-letter-top', text: 'From the Heart' }),
      h('p', { class: 'rf-letter-names' },
        recipient ? h('span', { text: `To: ${recipient}` }) : null,
        sender ? h('span', { text: `From: ${sender}` }) : null),
      h('p', { class: 'rf-letter-read', text: letter }), // the whole letter at once for screen readers
      ink,
      h('i', { class: 'rf-letter-heart', attrs: { 'aria-hidden': 'true' } }, fromHTML(HEART)));

    const seal = h('button', { class: 'rf-letter-seal', type: 'button', attrs: { 'aria-label': 'Break the wax seal to open your letter' }, on: { click: () => { f.sfx('pop'); open(); } } },
      h('i'), h('i'), h('i')); // whole, left half, right half
    const post = h('div', { class: 'rf-letter-post' },
      h('i', { class: 'rf-letter-inside' }),
      sheet,
      h('i', { class: 'rf-letter-front' }),
      h('div', { class: 'rf-letter-flap', attrs: { 'aria-hidden': 'true' } }, h('b', { text: clipChars(sender, 1).toUpperCase() })),
      seal);

    /** The largest writing that keeps the whole sheet on the stage. */
    function fit() {
      if (!alive) return;
      for (const breaks of ['pre-line', 'normal']) { // too many line breaks to fit: they become spaces
        ink.style.whiteSpace = breaks;
        for (const [size, line] of SIZES) {
          ink.style.fontSize = `${size}px`;
          ink.style.lineHeight = `${line}px`;
          if (sheet.offsetHeight <= SHEET_MAX) return;
        }
      }
    }

    function write(upTo) {
      let last = null;
      for (const p of parts) {
        const n = Math.max(0, Math.min(upTo - p.from, p.text.length));
        if (p.done.textContent.length !== n) {
          p.done.textContent = p.text.slice(0, n);
          p.rest.textContent = p.text.slice(n);
        }
        if (n) last = p;
      }
      const lines = last ? last.done.getClientRects() : [];
      if (!lines.length) return;
      const end = lines[lines.length - 1];
      const box = ink.getBoundingClientRect();
      const scale = box.width / ink.offsetWidth || 1;
      caret.style.transform = `translate(${(end.right - box.left) / scale}px, ${((end.top + end.bottom) / 2 - box.top) / scale}px)`;
    }

    function finishWriting() {
      if (written || !post.classList.contains('is-out')) return;
      written = true;
      write(letter.length);
      ink.classList.add('is-written');
    }

    function writeOut() {
      if (written) return;
      fit();
      const from = performance.now();
      const time = Math.min(WRITING, cuts.length * PER_SIGN);
      ink.classList.add('is-writing');
      (function next() {
        if (written) return;
        const k = (performance.now() - from) / time;
        if (!(k < 1)) { finishWriting(); return; }
        write(cuts[Math.floor(k * cuts.length)]);
        f.after(16, next);
      })();
    }

    /* ---------- the opening */
    const step = (name) => post.classList.add(name);
    function open() {
      if (broken) return;
      broken = true;
      stopWaiting();
      const hadFocus = document.activeElement === seal;
      seal.disabled = true;
      if (hadFocus) sheet.focus({ preventScroll: true });
      if (f.reduced) {
        ['is-broken', 'is-open', 'is-out', 'is-read'].forEach(step);
        fit();
        finishWriting();
        return;
      }
      step('is-broken');
      f.after(FLAP, () => step('is-open'));
      f.after(SLIDE, () => { step('is-out'); f.sfx('paper'); });
      f.after(GROW, () => step('is-read'));
      f.after(WRITE, writeOut);
    }
    const stopWaiting = f.after(BY_ITSELF, open);

    f.after(0, fit);
    if (document.fonts && document.fonts.load) {
      // the sizes are only right once the handwriting has arrived
      Promise.all(['400', '700'].map((w) => document.fonts.load(`${w} 25px Caveat, Kalam, Mukta`, letter || 'a'))).then(fit, () => {});
    }

    const photos = roll.length > 0;
    const next = photos ? () => f.go('camera') : () => f.finish('message');
    return {
      el: [
        f.head({ eyebrow: 'A message for you · in words', title: ['Words I ', { em: 'meant' }, ' to say'] }),
        post,
        f.nav({ next: photos ? 'Next' : 'Back to surprises ✓', onNext: next, onBack: () => f.go('chooser', 'back') }),
      ],
      auto: [[9200, next]],
      destroy() { alive = false; },
    };
  },
};
