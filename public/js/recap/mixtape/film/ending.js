/**
 * The ending: the last night of the year. While the page moves on, the neon 2026 charges, its 6 bursts and a
 * 7 drops into its place. Then it dawns: the wish, a film strip with the photos of the year, and hearts
 * that fly up and fall. Scrolled back up, it is the last night of 2026 again.
 */
import { h, fromHTML, clamp } from '../../../core/dom.js';
import { photoImg } from '../../film/photo.js';
import { HEART_PRINTS } from '../../film/samples.js';
import { YEAR, NEXT_YEAR } from '../copy.js';

/** The page moves on by this many pixels while the part stands still. What happens when, in shares of it: */
const RUN = 640;
const CHARGE = 0.12; // the neon begins to charge
const CHANGE = 0.31; // the 6 bursts
const DAWN = 0.5; // the sky, the wish and the film strip
const BACK = 0.3; // on the way back up: 2026 again
/** How long the 7 falls, in ms (the stylesheet has it too). It dawns only when it has landed. */
const FALL_MS = 240;

const LAST_NIGHT = 'The last track · 31 Dec';
const NEW_YEAR = 'Side B · The end';

/** The film strip: a picture with its gap, in pixels, and its speed in pixels a second. */
const FRAME = 92;
const STRIP_SPEED = 35;

/** The wish: how wide its lines are, and its largest and smallest type. */
const WISH_W = 342;
const WISH_MAX = 40;
const WISH_MIN = 24;
const WISH_FONT = '"Instrument Serif", "Playfair Display", "Mukta", Georgia, serif';

/** Long names wrap. Only a word that is wider than a line makes the type smaller. */
function wishSize(words) {
  const ruler = h('canvas').getContext('2d');
  ruler.font = `${WISH_MAX}px ${WISH_FONT}`;
  const widest = Math.max(...words.match(/[^\s-]+-?/g).map((word) => ruler.measureText(word).width));
  return clamp(Math.floor((WISH_MAX * WISH_W) / widest), WISH_MIN, WISH_MAX);
}

/* ------------------------------------------------------------------ the hearts */
const HEART = 'M12 21C10.9 21 2 14.7 2 8.6 2 5.4 4.4 3.3 7.2 3.3c2 0 3.8 1 4.8 2.8 1-1.8 2.8-2.8 4.8-2.8C19.6 3.3 22 5.4 22 8.6 22 14.7 13.1 21 12 21z';
const COLOURS = ['rgb(255, 95, 180)', 'rgb(201, 167, 255)', 'rgb(110, 195, 255)', 'rgb(255, 209, 102)'];
/** A heart with its glow is drawn once per colour, on a square of PRINT pixels in which the heart is PRINT_HEART wide. */
const PRINT = 128;
const PRINT_HEART = 64;
/** A heart flies out for this share of its life, then it falls and fades. */
const OUT = 0.45;
const slowing = (x) => 1 - (1 - x) ** 4;

function heartPrint(colour) {
  const canvas = h('canvas', { width: PRINT, height: PRINT });
  const pen = canvas.getContext('2d');
  const scale = PRINT_HEART / 20;
  pen.setTransform(scale, 0, 0, scale, PRINT / 2 - 12 * scale, PRINT / 2 - 12 * scale);
  pen.fillStyle = colour;
  pen.shadowColor = colour;
  pen.shadowBlur = 22;
  pen.fill(new Path2D(HEART));
  return canvas;
}

/** Bursts of hearts, on a canvas over the whole stage that is only there while they fly. */
function createHearts(f, host) {
  const density = Math.min(window.devicePixelRatio || 1, 2);
  let hearts = [];
  let prints = null;
  let canvas = null;
  let pen = null;
  let stop = null;

  function resize() {
    if (!canvas) return;
    const { W, H } = f.size();
    canvas.width = Math.round(W * density);
    canvas.height = Math.round(H * density);
  }

  function begin() {
    prints = prints || COLOURS.map(heartPrint);
    canvas = h('canvas', { class: 'mx-ending-hearts', attrs: { 'aria-hidden': 'true' } });
    pen = canvas.getContext('2d');
    resize();
    host.append(canvas);
    stop = f.frame(draw);
  }
  function end() {
    stop();
    canvas.remove();
    canvas = null;
  }

  function draw(time, dt) {
    for (const heart of hearts) heart.age += dt;
    hearts = hearts.filter((heart) => heart.age < heart.life);
    if (!hearts.length) { end(); return; }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, canvas.width, canvas.height);
    for (const { age, life, x, y, dx, dy, drop, size, turn, colour } of hearts) {
      if (age <= 0) continue;
      const share = age / life;
      const out = slowing(Math.min(share / OUT, 1));
      const fall = slowing(Math.max(0, (share - OUT) / (1 - OUT)));
      const angle = turn * (out + fall);
      const side = density * (4 + (size - 4) * out) * (1 - 0.2 * fall) * (PRINT / PRINT_HEART);
      const [cos, sin] = [side * Math.cos(angle), side * Math.sin(angle)];
      pen.globalAlpha = Math.min(share * 10, 1) * (1 - fall);
      pen.setTransform(cos, sin, -sin, cos, density * (x + dx * out), density * (y + dy * out + drop * fall));
      pen.drawImage(prints[colour], -0.5, -0.5, 1, 1);
    }
  }

  return {
    resize,
    /** `count` hearts fly from (x, y) to all sides, up to `reach` pixels far and `lift` higher, `wait` ms from now. */
    burst({ count, x, y, reach, lift, wait = 0 }) {
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * 2 * Math.PI;
        const far = reach * (0.5 + 0.5 * ((i * 0.414) % 1));
        const weight = (i * 0.618) % 1; // a heavier one is larger, turns and falls further and stays longer
        hearts.push({
          x,
          y,
          dx: Math.cos(angle) * far,
          dy: Math.sin(angle) * far * 0.8 - lift,
          drop: 120 + 215 * weight,
          size: (i % 5 ? 18 : 27) * (0.7 + 0.9 * weight),
          turn: 2.4 * (weight - 0.5),
          colour: i % COLOURS.length,
          life: 1600 + 1200 * weight,
          age: -wait - (i % 6) * 30,
        });
      }
      if (!canvas) begin();
    },
  };
}

export default {
  id: 'ending',
  create(f) {
    const { recipient, reel: photos } = f.gift;
    const [same, old, next] = [String(YEAR).slice(0, -1), String(YEAR).slice(-1), String(NEXT_YEAR).slice(-1)];
    const words = `Happy New Year${recipient ? `, ${recipient}` : ''}.`;

    const kicker = h('p', { class: 'mx-kicker mx-ending-kicker', text: LAST_NIGHT });
    const year = h('p', { class: 'mx-ending-year', attrs: { role: 'img', 'aria-label': `${YEAR} becomes ${NEXT_YEAR}` } },
      h('span', { class: 'mx-ending-same', text: same, dataset: { hot: same } }),
      h('span', { class: 'mx-ending-last' }, h('b', { text: old }), h('b', { text: next, dataset: { hot: next } })));
    const wish = h('h2', { class: 'mx-ending-wish', text: words });
    const reel = h('div', { class: 'mx-ending-reel' });
    const pin = h('div', { class: 'mx-pin' },
      kicker, year, wish,
      h('p', { class: 'mx-ending-ask' }, 'Same tape next year? ',
        fromHTML(`<svg viewBox="2 3.3 20 17.7" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path fill="currentColor" d="${HEART}"/></svg>`)),
      h('div', { class: 'mx-ending-strip', attrs: { 'aria-hidden': 'true' } }, reel));
    const el = h('section', { class: 'mx-part mx-pinned mx-ending', attrs: { style: `--run:${RUN}px` } }, pin);

    const fit = () => { wish.style.fontSize = `${wishSize(words)}px`; };
    fit();
    // Measured again once the real letters are there.
    if (document.fonts) document.fonts.load(`${WISH_MAX}px ${WISH_FONT}`, words).then(fit, () => {});

    /** The strip is two equal halves, each at least as wide as the stage: the second takes over where the first ends. */
    let half = 0;
    function fillReel(W) {
      const wanted = photos.length * Math.ceil(W / FRAME / photos.length);
      if (wanted === half) return;
      half = wanted;
      reel.replaceChildren(...Array.from({ length: 2 * half }, (_, i) => {
        const n = (i % half) % photos.length;
        return photoImg(photos[n].url, { attrs: { decoding: 'async' }, instead: HEART_PRINTS[n % HEART_PRINTS.length].url });
      }));
      reel.style.animationDuration = `${(half * FRAME) / STRIP_SPEED}s`;
    }

    /* ---------- the change of the year */
    const hearts = f.reduced ? null : createHearts(f, pin);
    let charge = 0;
    let changed = false;
    let landed = false;
    let dawned = false;
    let stopFall = null;

    function setCharge(share) {
      if (share === charge) return;
      charge = share;
      year.style.setProperty('--charge', share.toFixed(3));
    }
    /** Where the last digit stands on the stage. */
    const lastDigit = () => ({ x: f.size().W / 2 + 70, y: year.offsetTop + 67 });

    function change() {
      changed = true;
      setCharge(0);
      el.classList.add('is-new');
      if (hearts) hearts.burst({ ...lastDigit(), count: 16, reach: 120, lift: 30 });
      stopFall = f.after(f.reduced ? 0 : FALL_MS, () => { landed = true; f.refresh(); });
    }
    function dawn() {
      dawned = true;
      el.classList.add('is-dawn');
      kicker.textContent = NEW_YEAR;
      if (!hearts) return;
      hearts.burst({ ...lastDigit(), count: 34, reach: 250, lift: 65 });
      hearts.burst({ ...lastDigit(), x: f.size().W / 2, count: 18, reach: 350, lift: 60, wait: 250 });
    }
    function back() {
      stopFall();
      [changed, landed, dawned] = [false, false, false];
      el.classList.remove('is-new', 'is-dawn');
      kicker.textContent = LAST_NIGHT;
    }

    return {
      el,
      sky: () => (dawned ? 'dawn' : 'night'),
      scroll({ y, top }) {
        const p = clamp((y - top) / RUN, 0, 1);
        if (changed && p < BACK) back();
        if (!changed) setCharge(clamp((p - CHARGE) / (CHANGE - CHARGE), 0, 1));
        if (!changed && p >= CHANGE) change();
        if (landed && !dawned && p >= DAWN) dawn();
      },
      resize({ W }) {
        fillReel(W);
        if (hearts) hearts.resize();
      },
    };
  },
};
