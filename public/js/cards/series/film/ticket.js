/**
 * [ticket] A ticket on dark velvet. Pull its stub, or tap it: it tears along the holes, not quite straight, and
 * falls away. The tap that starts the music.
 */
import { h, clamp, easeOutCubic } from '../../../core/dom.js';
import { INK, dab, path, seeded } from '../posters/kit.js';
import { fitText, says, whenDrawn } from './bits.js';

const W = 280;
const BODY = 376; // the height of the part that stays; the stub hangs under it
const STUB = 96;
const HOLE = 2.7;
const NOTCH = 11; // the bites out of the corners
const [PAPER, SHADE, FIBRE] = ['#f3dca6', '#c9995a', '#fff3d3'];
/** Between these holes the tear leaves the line: how far it runs under them. */
const ASTRAY = { 12: 5, 13: 9, 14: 8, 15: 4 };
/** How far the stub opens while it hangs on by its last corner (degrees), and how far a finger pulls it there (px). */
const OPEN = -15;
const PULL = 74;

/** The torn edge from left to right. side: -1 goes over the holes (the ticket's own edge), 1 under them (the stub's). */
function edge(side) {
  const next = seeded(3);
  const points = [[0, 1]];
  for (let i = 0; i < 20; i += 1) {
    const x = 7 + i * 14;
    const off = ASTRAY[i];
    if (off) points.push([x - 3, off - next() * 2], [x + 3, off + next() * 2]);
    else for (let a = 0; a <= 4; a += 1) points.push([x - Math.cos((a / 4) * Math.PI) * HOLE, side * Math.sin((a / 4) * Math.PI) * HOLE]);
    points.push([x + 7, ((off || 0) + (ASTRAY[i + 1] || 0)) / 2 + (next() - 0.5) * 2.4]);
  }
  return points;
}
const along = (points, y) => points.map(([x, dy]) => `${x.toFixed(1)} ${(y + dy).toFixed(1)}`).join('L');
const hole = (i, y) => { const x = 7 + i * 14; return `M${x - HOLE} ${y}a${HOLE} ${HOLE} 0 1 0 ${HOLE * 2} 0a${HOLE} ${HOLE} 0 1 0 ${-HOLE * 2} 0z`; };

/** One half of the ticket: its paper, the light on its upper and left edges, the fibres of the tear. */
function half(height, { shape, holes = '', lit, torn, frame }) {
  const paper = `${shape}${holes}`;
  return `<svg viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" overflow="visible" aria-hidden="true">
    <path class="sr-tk__fibre" d="M${torn}" fill="none" stroke="${FIBRE}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="${paper}" fill="${PAPER}" fill-rule="evenodd" stroke="${PAPER}" stroke-width=".7"/>
    <clipPath id="sr-half-${height}"><path d="${paper}" clip-rule="evenodd"/></clipPath>
    <g clip-path="url(#sr-half-${height})">${dab(height, SHADE, [0, 0, W, height], height * 1.4, (u, v) => 0.12 + ((u + v) / 2) ** 3, { opacity: 0.5 })}<path d="${lit}" fill="none" stroke="#fff4d6" stroke-width="4"/></g>
    ${path(frame, 'none', { stroke: INK.wine, 'stroke-width': 1.6 })}
  </svg>`;
}

function drawBody() {
  const n = NOTCH;
  const shape = `M0 ${n}A${n} ${n} 0 0 0 ${n} 0H${W - n}A${n} ${n} 0 0 0 ${W} ${n}V${BODY}L${along(edge(-1).reverse(), BODY)}z`;
  return half(BODY, {
    shape,
    holes: Object.keys(ASTRAY).map((i) => hole(Number(i), BODY)).join(''),
    lit: `M0 ${BODY}V${n}A${n} ${n} 0 0 0 ${n} 0H${W - n}`,
    torn: along(edge(-1), BODY),
    frame: `M9 ${BODY - 12}V20A12 12 0 0 0 20 9H${W - 20}A12 12 0 0 0 ${W - 9} 20V${BODY - 12}zM13 ${BODY - 16}V24M${W - 13} ${BODY - 16}V24`,
  });
}
function drawStub() {
  const n = NOTCH;
  const shape = `M${along(edge(1), 0)}V${STUB - n}A${n} ${n} 0 0 0 ${W - n} ${STUB}H${n}A${n} ${n} 0 0 0 0 ${STUB - n}z`;
  return half(STUB, {
    shape,
    lit: `M0 0V${STUB - n}`,
    torn: along(edge(1), 0),
    frame: `M9 15H${W - 9}V${STUB - 20}A12 12 0 0 0 ${W - 20} ${STUB - 9}H20A12 12 0 0 0 9 ${STUB - 20}z`,
  });
}

export const ticket = {
  id: 'ticket',
  create(f) {
    const { to, title } = f.gift;
    // Four figures that belong to these two names.
    const number = String([...`${to}${title}`].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 9000, 7) + 1000);
    const part = (name, drawing, ...inside) => {
      const el = h('div', { class: ['sr-tk__part', name] }, ...inside);
      el.insertAdjacentHTML('afterbegin', drawing); // our own drawing
      return el;
    };
    const cell = (label, value) => h('span', { class: 'sr-tk__cell' }, h('small', { text: label }), h('b', { text: value }));
    const name = says('p', 'sr-tk__name', to);
    const film = says('p', 'sr-tk__film', title);
    const body = part('is-body', drawBody(),
      h('p', { class: 'sr-tk__top' }, h('span', { text: 'Evening show' }), h('b', { text: `No. ${number}` })),
      h('p', { class: 'sr-tk__admit' }, h('span', { text: 'Admit' }), h('span', { text: 'one' })),
      h('p', { class: 'sr-tk__cells' }, cell('Row', 'Us'), cell('Seat', '1')),
      h('div', { class: 'sr-tk__for' }, h('small', { text: 'For' }), name),
      h('div', { class: 'sr-tk__see' }, h('small', { text: 'To see' }), film));
    const stub = part('is-stub', drawStub(), h('p', { class: 'sr-tk__ask', text: 'Tear it to go in' }), h('b', { class: 'sr-tk__no', text: number }));
    // The stub moves under the finger, this lies still.
    const grip = h('button', { class: 'sr-tk__grip', type: 'button', attrs: { 'aria-label': 'Tear the ticket to go in' } });
    const paper = h('div', { class: 'sr-tk' }, body, stub, grip);

    let torn = false;
    let open = 0; // 0 closed, 1 hanging on by its corner
    let start = null;
    let pulled = false; // the click that ends a pull is not a tap
    const swing = (p) => {
      open = p;
      stub.style.transform = `translate(${p * -2}px, ${p * 3}px) rotate(${OPEN * p}deg)`;
    };

    async function tear() {
      if (torn) return;
      torn = true;
      f.music();
      f.sfx('paper');
      paper.classList.add('is-torn');
      const from = open;
      await f.tween(60 + 260 * (1 - from), (p) => swing(from + (1 - from) * p), { easing: easeOutCubic });
      f.sfx('slice');
      f.burst(f.place(paper, { x: 0.9, y: BODY / (BODY + STUB) }), { n: 6, spread: 34, rise: 26, fall: 190, ms: 900, make: () => `<svg viewBox="0 0 24 24"><path d="M9 8l5-1 2 4-3 5-5-2z" fill="${PAPER}"/></svg>` });
      stub.animate([
        { transform: `translate(-2px, 3px) rotate(${OPEN}deg)`, easing: 'cubic-bezier(0.45, 0, 0.9, 0.5)' },
        { transform: 'translate(-46px, 560px) rotate(-64deg)' },
      ], { duration: f.reduced ? 1 : 720, fill: 'forwards' });
      body.animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(1.2deg)', offset: 0.3 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' });
      f.after(1050, f.next);
    }

    f.drag(grip, {
      onStart(at) { start = at; pulled = false; },
      onMove(at) {
        if (torn || !start) return;
        const way = at.y - start.y + Math.abs(at.x - start.x) * 0.3;
        if (Math.abs(way) > 7) pulled = true;
        if (!pulled) return;
        paper.classList.add('is-held');
        const p = clamp(way / PULL, 0, 1);
        if (p > 0.12 && open <= 0.12) f.sfx('paper');
        swing(p);
      },
      onEnd() {
        if (torn || !pulled) return;
        if (open > 0.4) { tear(); return; }
        const from = open;
        f.tween(320, (p) => { if (!torn) swing(from * (1 - p)); }, { easing: easeOutCubic });
        paper.classList.remove('is-held');
      },
    });
    f.on(grip, 'click', () => {
      if (pulled) { pulled = false; return; }
      tear();
    });

    return {
      el: h('div', { class: 'sr-table' }, h('h1', { class: 'sr-only', text: `A ticket for ${to}, to see ${title}` }), paper),
      enter() {
        whenDrawn(paper, () => {
          fitText(name, { from: 46, to: 17, height: 50 });
          fitText(film, { from: 44, to: 17, height: 62 });
        });
      },
      async auto(hand) {
        await hand.wait(2000);
        await hand.drag(grip, [[0.16, 0.3], [0.18, 0.7], [0.2, 1.25]], 750);
        await hand.wait(4000);
      },
    };
  },
};
