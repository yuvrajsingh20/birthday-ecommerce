/**
 * 7. A chat with the sender. Five requests are buttons: a tap sends one, three dots, and the answer writes itself (two for
 * each, so asking again brings something new). A tap in between is kept, and sent when it is its turn.
 */
import { h, fromHTML } from '../../../../core/dom.js';
import { bottle } from '../bottle.js';
import { ICONS } from '../art.js';
import { REQUESTS } from '../texts.js';
import { fit, initial, pop, wayOn } from '../ui.js';

/** What each request looks like, and what the bottle on the window's edge makes of it. */
const LOOK = {
  chocolate: ['chocolate', 'hungry'],
  hug: ['mitten', 'warm'],
  distract: ['die', 'cheerful'],
  space: ['planet', 'asleep'],
  sweet: ['words', 'smiling'],
};

const HOW = 'Pick whatever you like. More than one is fine.';

export default {
  id: 'chat',
  create(f) {
    const { from, texts } = f.gift;
    const line = h('div', { class: 'pc-phone__line' });
    const talk = h('div', { class: 'pc-phone__talk', attrs: { role: 'log', tabindex: '0', 'aria-label': `Chat with ${from}` } }, line);
    const name = h('b', { text: from });
    const status = h('span', { text: 'here all day' });
    const friend = h('div', { class: 'pc-phone__bottle' }, fromHTML(bottle('smiling')));
    const go = wayOn(f, { later: 'I\'m good for now', label: 'I\'m good for now' });
    const asked = {}; // how often each request was answered
    const queue = [];
    let busy = false;
    const pace = f.preview ? 0.6 : 1;

    const buttons = Object.entries(REQUESTS).map(([key, label]) => h('button', { class: 'pc-ask', type: 'button', on: { click: () => ask(key) } }, fromHTML(ICONS[LOOK[key][0]]), h('span', { text: label })));
    const button = (key) => buttons[Object.keys(REQUESTS).indexOf(key)];

    function say(side, ...what) {
      const bubble = h('p', { class: ['pc-said', `is-${side}`] }, what);
      line.append(bubble);
      const [was, to] = [talk.scrollTop, talk.scrollHeight - talk.clientHeight];
      f.tween(320, (p) => { talk.scrollTop = was + (to - was) * p; });
      pop(bubble);
      return bubble;
    }

    function ask(key) {
      f.sfx('tap');
      pop(button(key).firstChild);
      queue.push(key);
      button(key).classList.add('is-sent');
      if (!busy) answer();
    }

    async function answer() {
      busy = true;
      while (queue.length) {
        const key = queue.shift();
        const [icon, state] = LOOK[key];
        const mine = say('mine', REQUESTS[key]);
        f.sfx('whoosh');
        await f.wait(420 * pace);
        friend.replaceChildren(fromHTML(bottle(state)));
        pop(friend.firstChild);
        f.burst(mine, { n: 6, make: () => ICONS[icon], spread: 80, rise: 90, fall: 150 });
        await f.wait(300 * pace);
        status.textContent = 'typing';
        const dots = say('theirs', h('i', { class: 'pc-dots' }, [1, 2, 3].map(() => h('i'))));
        await f.wait(1100 * pace);
        dots.remove();
        const text = h('span');
        const reply = texts.answers[key][(asked[key] || 0) % 2];
        asked[key] = (asked[key] || 0) + 1;
        text.textContent = reply;
        say('theirs', text);
        f.sfx('pop');
        await f.type(text, reply, { cps: 40 / pace, caret: false });
        status.textContent = 'here all day';
        if (!queue.includes(key)) button(key).classList.remove('is-sent');
        go.ready();
        await f.wait(300);
      }
      busy = false;
    }

    return {
      el: h('div', { class: 'pc-page pc-page--chat' },
        h('div', { class: 'pc-phone' },
          friend,
          h('header', { class: 'pc-phone__top' }, h('i', { class: 'pc-who', text: initial(from), attrs: { 'aria-hidden': 'true' } }), h('div', {}, name, status)),
          talk,
          h('div', { class: 'pc-phone__asks', attrs: { role: 'group', 'aria-label': 'Your requests' } }, buttons)),
        go.el),
      enter() {
        fit(name, [18, 16, 14, 13, 12, 11, 10], 31);
        f.after(450, () => { say('theirs', texts.ask); f.sfx('pop'); });
        f.after(1300, () => { say('theirs', HOW); f.sfx('pop'); });
      },
      resize() { talk.scrollTop = talk.scrollHeight; }, // the phone was turned: the newest one stays in sight
      async auto(hand) {
        await hand.wait(2100);
        for (const key of ['chocolate', 'sweet']) {
          await hand.tap(() => button(key));
          while (busy) await hand.wait(100);
          await hand.wait(900);
        }
        await hand.tap(go.el);
      },
    };
  },
};
