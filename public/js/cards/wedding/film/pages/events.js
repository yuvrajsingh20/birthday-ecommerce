/** "The festivities": one celebration as large as the day itself, or two or three as a small programme. */
import { row } from './column.js';
import { TITLES, dateRow, divider, dress, heading, hairline, ornament } from './parts.js';
import { TYPE, text } from './type.js';

/** The year is only worth saying when it isn't the wedding's. */
const monthOf = (day, wedding) => (wedding && wedding.year !== day.year ? `${day.month} ${day.year}` : day.month);

function single(e, env, k) {
  const { ink, box } = env;
  const max = box.w;
  return [
    row(text(e.name, { size: 42 * k, colour: ink.title, max, lines: 2, leading: 1 }), 30 * k),
    row(text(e.day ? e.day.weekday : '', { face: TYPE.italic, size: 24 * k, colour: ink.text }), 30 * k),
    e.day && dateRow(e.day, 17 * k, { ...env, size: 84 * k }),
    row(text(e.time, { size: 25 * k, colour: ink.text }), 22 * k),
    divider(env, 28 * k),
    row(text(e.venue, { size: 25 * k, colour: ink.title, max, lines: 3, leading: 1.12 }), 24 * k),
    row(dress(e.dress, env, { size: 20 * k, max, colour: ink.soft }), 18 * k),
  ];
}

/** So much further apart (units) the lines of a celebration may stand on a tall phone. */
const AIRY = 4.5;

/** One line of the programme: the day in front, everything else beside it. */
function entry(e, env, k, wide) {
  const { ink, box, gift } = env;
  const left = wide + 27 * k;
  const max = box.w - left;
  const day = e.day && text(String(e.day.day), { face: TYPE.caps, size: 56 * k, colour: ink.title });
  const lines = [
    [text(e.day ? `${monthOf(e.day, gift.day)}, ${e.day.weekday}`.toUpperCase() : '', { face: TYPE.caps, size: Math.max(10.5, 12.2 * k), track: Math.max(1.2, 1.5 * k), colour: ink.accent, max, lines: 1, align: 'left' }), 0],
    [text(e.name, { size: 29 * k, colour: ink.title, max, lines: 2, leading: 0.98, align: 'left' }), 10],
    [text(e.time, { size: 19 * k, colour: ink.text, align: 'left' }), 10],
    [text(e.venue, { size: 19 * k, colour: ink.text, max, lines: 3, leading: 1.12, align: 'left' }), 9.5],
    [dress(e.dress, env, { size: 18 * k, max, colour: ink.soft }), 10],
  ].filter(([piece]) => piece);
  const h = lines.reduce((sum, [piece, gap], i) => sum + piece.h + (i ? gap * k : 0), 0);
  const least = day ? day.h : 0;
  return {
    h: Math.max(h, least),
    tall: h + (lines.length - 1) * AIRY * k,
    pieces(now) {
      const more = lines.length > 1 && h > least ? (now - h) / (lines.length - 1) : 0;
      let y = 0;
      const pieces = lines.map(([piece, gap], i) => {
        if (i) y += gap * k + more;
        const placed = { ...piece, x: left, y, after: i + 1 };
        y += piece.h;
        return placed;
      });
      if (day) pieces.push({ ...day, x: (wide - day.w) / 2, y: 0 });
      const high = Math.max(y, least);
      return [...pieces, { w: 1, h: high, print: (ctx, x, top) => stem(ctx, x, top, high, ink.rule), x: wide + 12 * k, y: 0, how: 'rise' }];
    },
  };
}

/** The fine line beside the day. */
function stem(ctx, x, y, h, colour) {
  const scale = ctx.getTransform().a;
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, Math.max(1, Math.round(0.9 * scale)) / scale, h);
}

/** Which page of how many it is, between two lines. */
function count(words, { ink }, k) {
  const set = text(words, { face: TYPE.caps, size: 12.5 * k, track: 1.6, colour: ink.soft });
  const [reach, space] = [44, 11];
  return {
    w: set.w + 2 * (reach + space),
    h: set.h,
    pad: set.pad,
    print(ctx, x, y) {
      for (const left of [x, x + set.w + reach + 2 * space]) hairline(ctx, left, y + set.h / 2, reach, ink.rule);
      set.print(ctx, x + reach + space, y);
    },
  };
}

export function eventsRows(page, env) {
  const { events, part, of } = page;
  return (k) => {
    const top = [heading(TITLES.events, env, k), of > 1 ? row(count(`${part} / ${of}`, env, Math.min(k, 1.1)), 15 * k, { how: 'open' }) : divider(env, 13 * k)];
    if (events.length === 1) return [...top, ...single(events[0], env, k)];
    const wide = Math.max(...events.map((e) => (e.day ? text(String(e.day.day), { face: TYPE.caps, size: 56 * k }).w : 0)), 34 * k);
    return [
      ...top,
      ...events.flatMap((e, i) => {
        const thread = i ? row(ornament(env, 'text-thread', env.box.w), 19 * k, { how: 'open' }) : null;
        return [thread, { ...entry(e, env, k, wide), gap: (i ? 15 : 26) * k }];
      }),
    ];
  };
}

export const readEvents = (page) => page.events.map((e) => [e.name, e.day ? `${e.day.weekday}, ${e.day.text}` : '', e.time, e.venue, e.dress && `Dress code: ${e.dress}`].filter(Boolean).join(', '));
