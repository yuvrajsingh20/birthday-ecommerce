/**
 * Text on the invitation's canvas. Every y is the top of the text, so that lines can be stacked by their heights.
 *
 *   write(ctx, text, { x, y, face, size, colour, align, track, leading, max, lines, alpha, dry })
 *     face      one of FACES. A Hindi text gets Hindi letters by itself
 *     size      in units of the 390-wide film; leading: the height of a line, in sizes
 *     align     'center' (x is the middle), 'left' or 'right'
 *     track     space between the letters, in units. Never in Hindi: it would tear its words apart
 *     max       the width it has to fit in: longer text goes on in the next line, as evenly as it can
 *     lines     at most so many: the text is written smaller until it fits (never cut off)
 *     dry       measures only
 *     returns { w, h, lines: [text], size }
 *   loadFaces(texts)   before the first write: the letters these texts need
 */
import { letters } from '../../kit/letters.js';

const HINDI = '\'Tiro Devanagari Hindi\'';
export const FACES = Object.freeze({
  script: { family: '\'Pinyon Script\'', weight: 400, style: 'normal' }, // the two names
  caps: { family: '\'Marcellus\'', weight: 400, style: 'normal' }, // small headings, in capitals and tracked
  serif: { family: '\'Cormorant Garamond\'', weight: 600, style: 'normal' }, // everything to be read
  italic: { family: '\'Cormorant Garamond\'', weight: 600, style: 'italic' }, // lines of feeling, and the "&"
});
const fontOf = ({ family, weight, style }, size) => `${style} ${weight} ${size}px ${family}, ${HINDI}, Georgia, serif`;
const isHindi = (text) => /[\u0900-\u097F]/.test(text);

export async function loadFaces(texts) {
  const all = `${texts.join(' ')} &,.·+0123456789 ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz’`;
  await Promise.all(Object.values(FACES).map((face) => document.fonts.load(fontOf(face, 40), all).catch(() => {}))); // it falls back to Georgia
}

const widthOf = (ctx, line, track) => ctx.measureText(line).width + (track ? track * (letters(line).length - 1) : 0);

/** The words in as many lines as `max` asks for. */
function wrap(ctx, text, max, track) {
  const out = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && widthOf(ctx, `${line} ${word}`, track) <= max) { line = `${line} ${word}`; continue; }
      if (line) out.push(line);
      while (widthOf(ctx, word, track) > max && letters(word).length > 1) { // one word wider than the line
        const all = letters(word);
        let n = all.length - 1;
        while (n > 1 && widthOf(ctx, all.slice(0, n).join(''), track) > max) n -= 1;
        out.push(all.slice(0, n).join(''));
        word = all.slice(n).join('');
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/** The same number of lines, but as narrow as they can be: no single word at the end, and no word in two pieces. */
function even(ctx, text, max, track) {
  const n = wrap(ctx, text, max, track).length;
  if (n < 2) return wrap(ctx, text, max, track);
  const longest = Math.max(...text.split(/\s+/).map((word) => widthOf(ctx, word, track)));
  let [low, high] = [Math.min(max, Math.max(max / 2, longest)), max];
  for (let i = 0; i < 7; i += 1) {
    const mid = (low + high) / 2;
    if (wrap(ctx, text, mid, track).length <= n) high = mid; else low = mid;
  }
  return wrap(ctx, text, high, track);
}

export function write(ctx, raw, { x = 0, y = 0, face = FACES.serif, size = 16, colour = '#000', align = 'center', track = 0, leading = 1.3, max = Infinity, lines = Infinity, alpha = 1, dry = false } = {}) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return { w: 0, h: 0, lines: [], size };
  const space = isHindi(text) ? 0 : track;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  let now = size;
  let rows;
  for (;;) {
    ctx.font = fontOf(face, now);
    const gapNow = space * (now / size);
    rows = Number.isFinite(max) ? even(ctx, text, max, gapNow) : text.split('\n');
    const broken = Number.isFinite(max) && text.split(/\s+/).some((word) => widthOf(ctx, word, gapNow) > max); // a word in two pieces
    if (lines === Infinity || now <= size * 0.45 || (rows.length <= lines && !broken)) break;
    now *= 0.94;
  }
  const gap = space * (now / size);
  const high = now * (isHindi(text) ? Math.max(leading, 1.45) : leading);
  const wide = Math.max(...rows.map((row) => widthOf(ctx, row, gap)));
  if (!dry && alpha > 0) {
    ctx.globalAlpha *= Math.min(1, alpha);
    ctx.fillStyle = colour;
    rows.forEach((row, i) => {
      const w = widthOf(ctx, row, gap);
      const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      const base = y + high * i + high / 2 + now * 0.31;
      if (!gap) { ctx.fillText(row, left, base); return; }
      let before = '';
      letters(row).forEach((letter, k) => {
        ctx.fillText(letter, left + ctx.measureText(before + letter).width - ctx.measureText(letter).width + gap * k, base);
        before += letter;
      });
    });
  }
  ctx.restore();
  return { w: wide, h: high * rows.length, lines: rows, size: now };
}
