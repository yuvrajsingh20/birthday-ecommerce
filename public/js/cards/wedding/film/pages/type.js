/**
 * The type of the invitation's text pages: text as blocks that can be measured, stacked (column.js) and printed.
 *
 *   TYPE                 script (names), caps (small headings), serif (to be read), italic: the faces of text.js, with
 *                        figures and Hindi letters that go with them
 *   loadType(texts)      a promise: before anything of these texts is measured
 *   text(string, { face, size, colour, max, lines, track, leading, align })   a block, or null for no text
 *     lines              at most so many: the text gets smaller until it fits
 *     returns { w, h, base, print(ctx, x, y) }. (x, y): the upper left corner of the block. h goes from the top of the
 *     capitals to the last baseline, which is at base (in script, whose loops go far down, to the end of the loops)
 *   onLine(blocks, space)   several blocks as one, next to each other on one baseline
 */
import { FACES, write } from '../text.js';

/**
 * Cormorant's own figures are old-style, and its 1 is a small capital I: "Plot 11" would read "Plot II". It has a second
 * set, as tall as the capitals, which a canvas can only ask for in a face of its own. Hindi letters come from a file
 * that has one weight and no italic: named for all of them here, a browser doesn't make up a bold or a slanted one.
 */
const FIGURES = '\'Wd Figures\'';
const HINDI = '\'Wd Hindi\'';
const [upright, italic, tiro] = ['cormorant-garamond-latin', 'cormorant-garamond-latin-italic', 'tiro-devanagari-hindi-devanagari']
  .map((file) => `url('/fonts/${file}.woff2') format('woff2')`);
const LINING = { unicodeRange: 'U+30-39', weight: '500 700', featureSettings: '"lnum"' };
const DEVANAGARI = { unicodeRange: 'U+0900-097F, U+200C-200D, U+20B9, U+25CC, U+A8E0-A8FF', weight: '100 900' };

const own = (face, ...families) => Object.freeze({ ...face, family: families.join(', ') });
export const TYPE = Object.freeze({
  script: own(FACES.script, FACES.script.family, HINDI),
  caps: own(FACES.caps, FACES.caps.family, HINDI),
  serif: own(FACES.serif, FIGURES, FACES.serif.family, HINDI),
  italic: own(FACES.italic, FIGURES, FACES.italic.family, HINDI),
});

const isHindi = (string) => /[\u0900-\u097F]/.test(string);

let faces = null;
/** The Hindi letters are as large as all the others together: they come only if there are any. */
export function loadType(texts) {
  if (!faces) {
    faces = {
      figures: [new FontFace('Wd Figures', upright, LINING), new FontFace('Wd Figures', italic, { ...LINING, style: 'italic' })],
      hindi: [new FontFace('Wd Hindi', tiro, DEVANAGARI), new FontFace('Wd Hindi', tiro, { ...DEVANAGARI, style: 'italic' })],
    };
    for (const face of Object.values(faces).flat()) document.fonts.add(face);
  }
  const needed = texts.some(isHindi) ? [...faces.figures, ...faces.hindi] : faces.figures;
  return Promise.all(needed.map((face) => face.load().catch(() => {}))); // without them: the faces of text.js
}

/** Hindi letters fill their line, Latin script doesn't: next to each other they look alike at this size. */
export const hindiSize = (string, size) => (isHindi(string) ? size * 0.72 : size);

/** The height of the capitals, in sizes. */
const CAPITALS = new Map([[TYPE.caps, 0.7], [TYPE.serif, 0.63], [TYPE.italic, 0.63]]);
const paper = document.createElement('canvas').getContext('2d');

export function text(string, { face = TYPE.serif, size = 18, colour = '#000', max = Infinity, lines = Infinity, track = 0, leading = 1.24, align = 'center' }) {
  const set = write(paper, string, { face, size, track, leading, max, lines, dry: true });
  if (!set.lines.length) return null;
  const n = set.lines.length;
  const tall = set.h / n;
  paper.font = `${face.style} ${face.weight} ${set.size}px ${face.family}, Georgia, serif`;
  const above = paper.measureText(set.lines[0]).actualBoundingBoxAscent;
  const below = paper.measureText(set.lines[n - 1]).actualBoundingBoxDescent;
  const cap = CAPITALS.has(face) && !isHindi(set.lines[0]) ? CAPITALS.get(face) * set.size : above;
  const base = cap + tall * (n - 1);
  const down = tall / 2 + set.size * 0.31; // where text.js puts the baseline in a line
  return {
    w: set.w,
    h: base + (face === TYPE.script ? below : 0),
    base,
    size: set.size,
    pad: set.size * 0.5 + 2,
    print(ctx, x, y) {
      const at = align === 'center' ? x + set.w / 2 : align === 'right' ? x + set.w : x;
      write(ctx, set.lines.join('\n'), { x: at, y: y + cap - down, face, size: set.size, colour, align, track: (track * set.size) / size, leading });
    },
  };
}

export function onLine(blocks, space) {
  const all = blocks.filter(Boolean);
  const base = Math.max(...all.map((block) => block.base));
  return {
    w: all.reduce((sum, block) => sum + block.w, space * (all.length - 1)),
    h: base + Math.max(...all.map((block) => block.h - block.base)),
    base,
    pad: Math.max(...all.map((block) => block.pad)),
    print(ctx, x, y) {
      let left = x;
      for (const block of all) {
        block.print(ctx, left, y + base - block.base);
        left += block.w + space;
      }
    },
  };
}
