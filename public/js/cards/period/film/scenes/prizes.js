/**
 * 5. "You won!" One ticket for every prize. Its silver is scratched off with the finger; at half the rest goes by itself,
 * and a stamp lands on it. A tap or a key scratches the whole ticket.
 */
import { h, fromHTML, clamp, charLength } from '../../../../core/dom.js';
import { bottle, bottleFace } from '../bottle.js';
import { TICKET, createSilver, ticketArt } from '../ticket.js';
import { fit, land, pop, wayOn } from '../ui.js';

const FACES = ['cheerful', 'regal', 'hungry'];
const HALF = 0.5;
const CRUMB = '<svg viewBox="-14 -14 28 28"><path d="M-5-1L0-5L5-2L3 4L-4 3Z" fill="#a3a9b7"/></svg>';
/** The way a hand goes over a ticket: down and up, from left to right. x and y: 0 to 1 of the silver. */
const zigzag = (p) => ({ x: 0.02 + 0.96 * p, y: 0.5 + 0.44 * Math.sin(p * Math.PI * 9 + 1.2) });

export default {
  id: 'prizes',
  when: (gift) => gift.prizes.length > 0,
  create(f) {
    const { prizes } = f.gift;
    const many = prizes.length > 1;
    const go = wayOn(f, { later: 'I\'ll scratch later', label: 'Something warm, please' });
    const room = (stage) => stage - 146 - 164; // for the tickets, and for the bottle when they are few
    const high = Math.round(clamp((room(f.size().h) - (prizes.length - 1) * 14) / prizes.length, 104, 124));
    const host = h('div', { class: 'pc-host' }, fromHTML(bottle('cheerful')));
    const panel = { w: TICKET.w - TICKET.stub - TICKET.pad * 2 + 2, h: high - TICKET.pad * 2 };
    let left = prizes.length;

    const tickets = prizes.map((prize, i) => {
      const words = h('span', { class: 'pc-ticket__prize', attrs: { 'aria-hidden': 'true' } }, h('span', { text: prize }));
      const silver = createSilver(panel);
      const stamp = h('span', { class: 'pc-ticket__stamp', attrs: { hidden: true, 'aria-hidden': 'true' } }, h('b', { text: 'Yours' }));
      const el = h('button', { class: ['pc-ticket', `is-${i + 1}`], type: 'button', style: { height: `${high}px` }, attrs: { 'aria-label': `Ticket ${i + 1}. Scratch it` } },
        fromHTML(ticketArt(i, high)), h('span', { class: 'pc-ticket__face' }, fromHTML(bottleFace(FACES[i]))), h('span', { class: 'pc-ticket__panel' }, words, silver.el), stamp);
      const mine = { el, words, silver, stamp, prize, done: false };
      scratchable(mine);
      return mine;
    });

    /** Where a point of the ticket is on its silver, stage px. */
    const onSilver = ({ x, y }) => ({ x: x - TICKET.stub - TICKET.pad + 1, y: y - TICKET.pad });

    function scratchable(ticket) {
      let way = 0;
      let was = null;
      let heard = -1;
      const rub = (at) => {
        if (ticket.done) return;
        way += was ? Math.hypot(at.x - was.x, at.y - was.y) : 0;
        was = at;
        if (way < 5) return; // a tap: see click
        const p = onSilver(at);
        ticket.silver.rub(p.x, p.y);
        if (Math.floor(way / 60) !== heard) { // now and then a rasp and a few crumbs
          heard = Math.floor(way / 60);
          f.sfx('paper');
          const { x, y } = f.place(ticket.el, { x: at.x / at.w, y: at.y / at.h });
          f.burst({ x, y }, { n: 2, make: () => CRUMB, spread: 26, rise: 16, fall: 90, ms: 620 });
        }
        if (ticket.silver.bare() >= HALF) finish(ticket, 420);
      };
      f.drag(ticket.el, {
        onStart(at) { way = 0; heard = -1; was = at; },
        onMove: rub,
        onEnd() { was = null; ticket.silver.lift(); },
      });
      f.on(ticket.el, 'click', (e) => { if (e.detail === 0 || way < 5) finish(ticket, 1000); });
    }

    async function finish(ticket, ms) {
      if (ticket.done) { pop(ticket.stamp.firstChild); f.sfx('tap'); return; }
      ticket.done = true;
      left -= 1;
      ticket.silver.lift();
      if (ms > 500) { f.sfx('paper'); f.after(420, () => f.sfx('paper')); }
      await f.tween(ms, (p) => { const { x, y } = zigzag(p); ticket.silver.rub(x * panel.w, y * panel.h); }, { easing: (p) => p });
      ticket.silver.el.classList.add('is-gone');
      ticket.words.removeAttribute('aria-hidden');
      ticket.el.setAttribute('aria-label', `Ticket ${prizes.indexOf(ticket.prize) + 1}, yours: ${ticket.prize}`);
      await f.wait(180);
      ticket.stamp.hidden = false;
      land(ticket.stamp, { turn: -13, from: 'translateX(46px) scale(2.4)', ms: 380 }); // its left edge stays where it is: beside the words
      f.after(150, () => f.sfx('thud'));
      f.after(300, () => f.sfx('coin'));
      if (!left) f.after(750, () => { f.sfx('chime'); go.ready(); });
    }

    /** The bottle gets what the tickets leave, or stays away. Also after the phone has been turned. */
    function seat({ h: stage }) {
      const free = room(stage) - prizes.length * (high + 14);
      host.hidden = free <= 100;
      host.style.height = `${Math.min(free, 176)}px`;
    }
    seat(f.size());

    return {
      el: h('div', { class: 'pc-page pc-page--prizes' },
        host,
        h('h2', { class: 'pc-title', text: 'You won!' }),
        h('p', { class: 'pc-sub', text: many ? 'Scratch them all. There are no blanks.' : 'Scratch it and see.' }),
        h('div', { class: 'pc-tickets' }, tickets.map(({ el }) => el)),
        go.el),
      enter() {
        tickets.forEach(({ el, words, prize }, i) => {
          fit(words.firstChild, [20, 19, 18, 17, 16, 15, 14, 13], charLength(prize) > 34 ? 62 : 50); // three lines, or two
          land(el, { delay: 150 + i * 110, from: 'translateY(60px)', ms: 440 });
        });
      },
      resize: seat,
      async auto(hand) {
        await hand.wait(1000);
        for (const [i, { el }] of tickets.entries()) {
          if (i < 2) await hand.drag(el, [[0.24, 0.3], [0.42, 0.8], [0.52, 0.2], [0.66, 0.8], [0.76, 0.2], [0.9, 0.75]], 1000);
          else await hand.tap(el);
          await hand.wait(i < 2 ? 950 : 900);
        }
        await hand.wait(1300);
        await hand.tap(go.el);
      },
    };
  },
};
