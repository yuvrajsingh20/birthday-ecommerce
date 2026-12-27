/**
 * The cover: a record with both names on its label, the film's name written around it, and the button
 * that starts the film. The record turns slowly under a light that stays put; tapping it swings the arm
 * away and lets it run out, and tapping again sets it going.
 */
import { h, fromHTML } from '../../../core/dom.js';
import { YEAR } from '../../copy.js';

const TURN = 8000; // one turn of the record, in ms
const RUN_OUT = 700; // the time it takes to stop, or to be back at full speed (the arm swings as long)

/* ------------------------------------------------------------------ the names on the label */
const NAME_FONT = '"Playfair Display", "Mukta", Georgia, serif';
const NAME_SIZE = 30.8;
const NAME_GAP = 0.12; // between the two names, as a part of the letter size
const LABEL_R = 79; // the text stays this close to the middle of the label, inside its red ring

let ruler = null;
/** Width of a text in names' type, as a multiple of the letter size. */
function widthOf(text) {
  ruler = ruler || document.createElement('canvas').getContext('2d');
  ruler.font = `italic 700 100px ${NAME_FONT}`;
  return ruler.measureText(text).width / 100;
}

/** The name on one line, or on two where that leaves the shortest lines ("&" never stands alone). */
function layouts(name) {
  const words = name.split(' ');
  const halves = [];
  for (let i = words[0] === '&' ? 2 : 1; i < words.length; i += 1) halves.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  const wide = (lines) => Math.max(...lines.map(widthOf));
  halves.sort((a, b) => wide(a) - wide(b));
  return [[name], ...halves.slice(0, 1)];
}

/** How big the letters can be before a corner of these lines leaves the label. */
function sizeOf(blocks) {
  const rows = blocks.flatMap((lines, b) => lines.map((text, i) => ({ text, gap: b && !i ? NAME_GAP : 0 })));
  let y = -(rows.length + NAME_GAP * (blocks.length - 1)) / 2;
  let reach = 0;
  for (const { text, gap } of rows) {
    y += gap;
    reach = Math.max(reach, Math.hypot(widthOf(text) / 2, Math.max(Math.abs(y), Math.abs(y + 1))));
    y += 1;
  }
  return Math.min(NAME_SIZE, LABEL_R / reach);
}

/** Writes the names as large as they fit: long ones get smaller, or use two lines if that is larger. */
function writeNames(el, names) {
  let best = null;
  const [first, second = [null]] = names.map(layouts);
  for (const a of first) {
    for (const b of second) {
      const blocks = b ? [a, b] : [a];
      const size = sizeOf(blocks);
      if (!best || size > best.size + 0.5) best = { size, blocks };
    }
  }
  if (!best) return;
  el.style.fontSize = `${best.size.toFixed(2)}px`;
  el.replaceChildren(...best.blocks.map((lines) => h('span', { class: 'rf-cover-name' }, lines.map((text) => h('span', { text })))));
}

/* ------------------------------------------------------------------ drawings */
let made = 0;

/** The gold words, on two arcs around the middle of the record (0,0 here). */
function curvedWords() {
  made += 1;
  const id = `rf-cover-arc${made}`;
  return fromHTML(`<svg class="rf-cover-words" viewBox="-260 -260 520 520">
<defs><path id="${id}a" d="M-215.2 0A215.2 215.2 0 0 1 215.2 0"/><path id="${id}b" d="M-246.9 0A246.9 246.9 0 0 0 246.9 0"/></defs>
<text class="rf-cover-over"><textPath href="#${id}a" startOffset="46%" text-anchor="middle">our ${YEAR} recap</textPath></text>
<text class="rf-cover-under"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">these memories make me smile</textPath></text>
</svg>`);
}

/** The tonearm, in stage pixels with its pivot at 72,28.4. */
function tonearm() {
  made += 1;
  const id = `rf-cover-arm${made}`;
  return fromHTML(`<svg class="rf-cover-arm" viewBox="0 0 100 245" aria-hidden="true" focusable="false">
<defs>
<radialGradient id="${id}a" cx=".38" cy=".26" r=".82"><stop offset="0" stop-color="#e6e2da"/><stop offset=".5" stop-color="#cdc8bd"/><stop offset="1" stop-color="#8d877b"/></radialGradient>
<linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="0" y1="28" x2="0" y2="199"><stop offset="0" stop-color="#8f8b82"/><stop offset=".45" stop-color="#96928a"/><stop offset=".72" stop-color="#b9b5ae"/><stop offset=".81" stop-color="#e4e1db"/><stop offset="1" stop-color="#9f9a90"/></linearGradient>
<linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b3739"/><stop offset="1" stop-color="#201d1f"/></linearGradient>
<linearGradient id="${id}d" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="198"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity=".14"/></linearGradient>
</defs>
<circle cx="72" cy="28.4" r="22" fill="url(#${id}a)"/>
<circle cx="72" cy="28.4" r="21.4" fill="none" stroke="#5f5a50" stroke-opacity=".5" stroke-width="1.2"/>
<circle cx="72" cy="28.4" r="13" fill="none" stroke="#756f63" stroke-opacity=".6" stroke-width=".8"/>
<rect x="66.8" y="4.3" width="10.6" height="14.5" rx="2.6" fill="#2c292b"/>
<circle cx="72" cy="28.4" r="6.5" fill="#59544a"/>
<path d="M71.8 28.4L65.2 156.8 38.6 198" fill="none" stroke="url(#${id}b)" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M70.1 33L63.7 156.4 37.4 197" fill="none" stroke="url(#${id}d)" stroke-width="3" stroke-linejoin="round"/>
<path d="M44.6 203.3L54.9 209.9 56.1 215.4" fill="none" stroke="#d8d3ca" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
<g transform="translate(32.7 202) rotate(34.3)">
<path d="M-11 5h22v8h-22z" fill="#141214"/>
<path d="M-.2 14.6l.4 7.2" stroke="#cbc6bc" stroke-width="2" stroke-linecap="round"/>
<path d="M-11.9 12.5h24v3.4h-24z" fill="#bb1a31"/>
<rect x="-15.5" y="-5.5" width="31" height="11" rx="2.6" fill="url(#${id}c)" stroke="#6a645b" stroke-width=".9"/>
</g></svg>`);
}

const ARROW = '<svg viewBox="0 0 19.2 12" aria-hidden="true" focusable="false"><path d="M1.4 5.1h10.5V1.7L17 6l-5.1 4.3V6.9H1.4z" fill="currentColor"/></svg>';

export default {
  id: 'cover',
  create(f) {
    const { sender, recipient } = f.gift;
    const names = [sender, recipient && (sender ? `& ${recipient}` : recipient)].filter(Boolean);
    const words = h('span', { class: 'rf-cover-names' });
    writeNames(words, names);
    // Measured again once the real letters are there.
    if (document.fonts) document.fonts.load(`italic 700 30px ${NAME_FONT}`, names.join(' ')).then(() => writeNames(words, names), () => {});

    const disc = h('div', { class: 'rf-cover-disc' }, h('div', { class: 'rf-cover-label' }, words));
    const press = h('button', { class: 'rf-cover-press', type: 'button', on: { click: () => { f.sfx('tap'); turn(!turning); } } });
    const record = h('div', { class: 'rf-cover-record' },
      disc,
      h('i', { class: 'rf-cover-light' }),
      press,
      curvedWords());
    const arm = tonearm();
    const film = h('div', { class: 'rf-cover-film', attrs: { 'aria-hidden': 'true' } },
      h('i', { text: '01' }),
      [1, 2, 3, 4].map((n) => h('span', {}, h('b', { text: String(n) }))));

    /* The record: one endless turn whose speed goes up and down. */
    const spin = disc.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: TURN, iterations: Infinity });
    let turning = true;
    let frame = 0;
    function turn(on, ms = RUN_OUT) {
      turning = on;
      press.setAttribute('aria-label', on ? 'Pause the record' : 'Play the record');
      arm.classList.toggle('is-off', !on);
      cancelAnimationFrame(frame);
      const from = spin.playbackRate;
      const start = performance.now();
      const step = () => {
        const part = ms ? Math.min(1, (performance.now() - start) / ms) : 1;
        spin.playbackRate = from + ((on ? 1 : 0) - from) * part;
        if (part < 1) frame = requestAnimationFrame(step);
        else if (!on) spin.pause(); // at speed 0 the browser would go on drawing it
      };
      if (on) spin.play();
      step();
    }
    turn(!f.reduced, 0);

    const start = () => { f.music(); f.go('chooser'); };
    return {
      el: [
        film,
        record,
        arm,
        h('button', { class: 'rf-cover-start', type: 'button', on: { click: () => { f.sfx('tap'); start(); } } }, 'Start our recap', fromHTML(ARROW)),
      ],
      auto: [[3000, start]],
      destroy() {
        cancelAnimationFrame(frame);
        spin.cancel();
      },
    };
  },
};
