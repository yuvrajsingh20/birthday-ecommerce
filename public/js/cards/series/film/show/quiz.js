/**
 * The quiz: a pad of paper slips, one question on each. An answer turns green, or red while the right one is
 * shown, and we say something about it. On with the button or a swipe, and back again; under the last slip lies the
 * score, with a bag of popcorn as full as it is good.
 */
import { h, clamp, fromHTML } from '../../../../core/dom.js';
import { says } from '../bits.js';
import { popcorn } from '../props.js';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 5L19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/></svg>';
const CORN = '<svg viewBox="-12 -12 24 24"><path d="M-7 1C-11 -4 -5 -10 -1 -6C2 -11 10 -8 7 -2C12 1 8 9 3 6C0 11 -9 8 -7 1z" fill="#f8e8ca"/><path d="M-3 2C-2 -2 3 -2 3 1C2 4 -2 5 -3 2z" fill="#f3a93c"/></svg>';
const SWIPE = 56; // px a slip has to be pushed aside

export function quiz(f) {
  const { quiz: questions, scores } = f.gift;
  const count = questions.length;
  let given = questions.map(() => -1);
  let at = 0;

  const heard = h('p', { class: 'sr-only', attrs: { role: 'status' } });
  const step = (name, text, go) => h('button', { class: ['sr-slip__go', name], type: 'button', text, on: { click: go } });

  const slips = questions.map(({ q, options, right, note }, i) => {
    const answers = options.map((text, n) => h('button', { class: 'sr-answer', type: 'button', on: { click: () => answer(i, n) } },
      h('b', { class: 'sr-answer__stub', text: 'ABCD'[n] }), says('span', 'sr-answer__text', text)));
    const next = step('is-next', i < count - 1 ? 'Next' : 'See the score', () => move(1));
    const el = h('div', { class: 'sr-slip', attrs: { role: 'group', tabindex: '-1', 'aria-label': `Question ${i + 1} of ${count}` } },
      h('p', { class: 'sr-slip__no' }, h('span', { text: `Question ${i + 1}` }), h('span', { text: `of ${count}` })),
      says('h3', ['sr-slip__q', q.length > 52 && 'is-long'], q),
      h('div', { class: 'sr-slip__answers' }, answers),
      h('div', { class: 'sr-slip__after' }, h('p', { class: 'sr-slip__hint', text: 'Take a guess.' }), says('p', ['sr-slip__note', note.length > 56 && 'is-long'], note)),
      h('div', { class: 'sr-slip__foot' }, i ? step('is-back', 'Back', () => move(-1)) : h('span'), next));
    const paint = () => {
      const mine = given[i];
      el.classList.toggle('is-answered', mine >= 0);
      answers.forEach((button, n) => {
        const state = mine < 0 ? '' : n === right ? 'is-right' : n === mine ? 'is-wrong' : 'is-other';
        button.className = `sr-answer ${state}`;
        button.disabled = mine >= 0;
        const stub = button.firstElementChild;
        if (state === 'is-right') stub.innerHTML = TICK; // our own drawings
        else if (state === 'is-wrong') stub.innerHTML = CROSS;
        else stub.textContent = 'ABCD'[n];
      });
    };
    return { el, answers, next, paint };
  });

  const total = h('p', { class: 'sr-score__total' });
  const verdict = h('p', { class: 'sr-score__line' });
  const bag = h('div', { class: 'sr-score__bag' });
  const score = { el: h('div', { class: 'sr-slip sr-score', attrs: { role: 'group', tabindex: '-1', 'aria-label': 'Your score' } },
    h('p', { class: 'sr-slip__no' }, h('span', { text: 'Your score' })), bag, total, verdict,
    h('div', { class: 'sr-slip__foot' }, step('is-back', 'Back', () => move(-1)), step('is-next', 'Play again', again))) };

  const pad = [...slips, score];
  const stack = h('div', { class: 'sr-slips' }, pad.map(({ el }) => el));
  const el = h('section', { class: 'sr-quiz' }, h('h2', { text: 'Were you paying attention?' }), stack, heard);

  function lay() {
    pad.forEach(({ el: slip }, i) => {
      slip.classList.toggle('is-past', i < at);
      slip.classList.toggle('is-on', i === at);
      slip.classList.toggle('is-under', i === at + 1);
      slip.style.transform = '';
      slip.inert = i !== at;
    });
  }
  function move(by) {
    const to = clamp(at + by, 0, pad.length - 1);
    if (to === at || (by > 0 && at < count && given[at] < 0)) return;
    const focused = pad[at].el.contains(document.activeElement);
    at = to;
    if (at === count) sum();
    lay();
    f.sfx('paper');
    if (focused) pad[at].el.focus({ preventScroll: true });
  }
  function answer(i, n) {
    if (i !== at || given[i] >= 0) return;
    given[i] = n;
    const { options, right, note } = questions[i];
    const good = n === right;
    const focused = document.activeElement === slips[i].answers[n];
    slips[i].paint();
    if (focused) slips[i].next.focus({ preventScroll: true }); // the answers are switched off now
    f.sfx(good ? 'success' : 'twang');
    heard.textContent = `${good ? 'Right.' : `No, it is ${options[right]}.`} ${note}`;
    if (good) f.burst(slips[i].answers[n].firstElementChild, { n: 7, make: () => CORN, spread: 90, rise: 96, fall: 90, ms: 900 });
    else if (!f.reduced) slips[i].answers[n].animate([0, -5, 5, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 360);
  }
  function sum() {
    const n = given.filter((mine, i) => mine === questions[i].right).length;
    total.textContent = `${n} of ${count}`;
    verdict.textContent = scores[n === count ? 2 : n * 3 <= count ? 0 : 1];
    bag.replaceChildren(fromHTML(popcorn(n / count)));
    heard.textContent = `${total.textContent}. ${verdict.textContent}`;
    f.after(260, () => {
      f.sfx(n === count ? 'success' : 'pop');
      f.burst(bag, { n: 4 + Math.round((n / count) * 12), make: () => CORN, spread: 130, rise: 130, fall: 150 });
    });
  }
  function again() {
    given = questions.map(() => -1);
    for (const slip of slips) slip.paint();
    move(-count);
  }

  // The slip follows a finger that pushes it aside; up and down still scrolls the page (touch-action in film.css).
  let from = null;
  let swiped = false;
  const pushed = (e) => (e.clientX - from.x) * from.scale;
  f.on(stack, 'pointerdown', (e) => { swiped = false; from = { x: e.clientX, y: e.clientY, scale: 390 / el.getBoundingClientRect().width }; });
  f.on(stack, 'pointermove', (e) => {
    if (!from) return;
    const x = pushed(e);
    if (!swiped && (Math.abs(x) < 10 || Math.abs(x) < Math.abs(e.clientY - from.y) * 1.5)) return;
    swiped = true;
    const free = x > 0 ? at > 0 : at < count && given[at] >= 0;
    pad[at].el.classList.add('is-held');
    pad[at].el.style.transform = `translateX(${free ? x : x * 0.15}px) rotate(${(free ? x : 0) / 32}deg)`;
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
    f.on(stack, type, (e) => {
      if (!from) return;
      const x = swiped && type === 'pointerup' ? pushed(e) : 0;
      from = null;
      pad[at].el.classList.remove('is-held');
      pad[at].el.style.transform = '';
      if (Math.abs(x) > SWIPE) move(x < 0 ? 1 : -1);
    });
  }
  f.on(stack, 'click', (e) => {
    if (!swiped) return;
    swiped = false;
    e.stopPropagation(); // the end of a swipe over an answer is not a tap on it
  }, { capture: true });

  for (const slip of slips) slip.paint();
  lay();

  return {
    el,
    fit({ h: height }) { el.classList.toggle('is-low', height < 780); },
    // Where a long slip's buttons would lie under the pause button, the heading has to go.
    stop: () => el.offsetTop + (stack.offsetTop + stack.offsetHeight + 90 > f.size().h ? stack.offsetTop - 14 : 0),
    /** The first question, answered wrong: that shows everything an answer can do. Then a look at the next slip. */
    async auto(hand) {
      const [{ q, options, right, note }] = questions;
      await hand.wait(1000 + q.length * 16);
      await hand.tap(slips[0].answers[right ? 0 : 1]);
      await hand.wait(1300 + (options[right].length + note.length) * 24);
      await hand.tap(slips[0].next);
      await hand.wait(1100);
    },
  };
}
