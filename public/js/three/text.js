/**
 * Text painted INTO the 3D world (a name on card, a caption under a photo). It is drawn with canvas
 * fillText, which shapes Devanagari correctly, into a CanvasTexture. It is never parsed as HTML.
 * Readable UI text (titles, reasons, the letter, buttons) stays in DOM overlays instead.
 *
 *   const { canvas, lines } = await textCanvas('अनन्या', { family: '"Tiro Devanagari Hindi", serif', size: 96 });
 *   const tex = await textTexture(THREE, name, { family, size: 96, color: '#2a1d17' });
 */
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const graphemes = (s) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : Array.from(s));

/** Wait until the faces needed for `sample` in `font` are loaded (or `ms` passes). */
export async function ensureFont(font, sample = 'Aa अ', ms = 2500) {
  if (!document.fonts || !document.fonts.load) return;
  try {
    await Promise.race([document.fonts.load(font, sample), new Promise((r) => setTimeout(r, ms))]);
  } catch { /* draw with whatever is available */ }
}

/** Break text into lines that fit maxWidth (px, already scaled). Honours \n; never splits a grapheme. */
export function wrapLines(ctx, text, maxWidth, letterSpacing = 0) {
  const width = (s) => ctx.measureText(s).width + Math.max(0, graphemes(s).length - 1) * letterSpacing;
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/(\s+)/).filter((w) => w.length);
    let line = '';
    for (const w of words) {
      const next = line + w;
      if (!line || width(next.trimEnd()) <= maxWidth) {
        line = next;
      } else {
        out.push(line.trimEnd());
        line = /^\s+$/.test(w) ? '' : w;
      }
      // a single word wider than the line (the first word too): break it between graphemes
      while (width(line.trimEnd()) > maxWidth && graphemes(line.trimEnd()).length > 1) {
        const g = graphemes(line.trimEnd());
        let cut = g.length - 1;
        while (cut > 1 && width(g.slice(0, cut).join('')) > maxWidth) cut--;
        out.push(g.slice(0, cut).join(''));
        line = g.slice(cut).join('');
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

/**
 * Draw text onto a new canvas sized to fit it.
 * opts: family (CSS font-family list), weight, size (CSS px), scale (canvas px per CSS px, default 2),
 *       color, align ('left'|'center'|'right'), maxWidth (CSS px, default 600), lineHeight (multiplier),
 *       maxLines (extra lines are dropped, the last gets an ellipsis), padding (CSS px), letterSpacing (px),
 *       italic, shadow ({ color, blur, x, y }), background (fill colour or null), minWidth (CSS px).
 * -> { canvas, lines, width, height }   (width/height in CSS px)
 */
export async function textCanvas(text, opts = {}) {
  const {
    family = 'serif', weight = 600, size = 48, scale = 2, color = '#1f1a17', align = 'center',
    maxWidth = 600, lineHeight = 1.25, maxLines = 0, padding = 8, letterSpacing = 0, italic = false,
    shadow = null, background = null, minWidth = 0,
  } = opts;
  const font = `${italic ? 'italic ' : ''}${weight} ${size * scale}px ${family}`;
  await ensureFont(`${italic ? 'italic ' : ''}${weight} ${size}px ${family}`, String(text).slice(0, 200) || 'A');

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing * scale}px`;
  let lines = wrapLines(ctx, String(text), maxWidth * scale, 'letterSpacing' in ctx ? 0 : letterSpacing * scale);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxWidth * scale) last = graphemes(last).slice(0, -1).join('');
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  const widest = Math.max(minWidth * scale, ...lines.map((l) => ctx.measureText(l).width));
  const lh = size * scale * lineHeight;
  const pad = padding * scale;
  canvas.width = Math.max(2, Math.ceil(widest + pad * 2));
  canvas.height = Math.max(2, Math.ceil(lh * lines.length + pad * 2 + size * scale * 0.25));

  // resizing the canvas resets its state
  ctx.font = font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing * scale}px`;
  if (background) { ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = align;
  if (shadow) {
    ctx.shadowColor = shadow.color || 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = (shadow.blur || 0) * scale;
    ctx.shadowOffsetX = (shadow.x || 0) * scale;
    ctx.shadowOffsetY = (shadow.y || 0) * scale;
  }
  const x = align === 'left' ? pad : align === 'right' ? canvas.width - pad : canvas.width / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, x, pad + lh * i + size * scale * 0.95);
  });
  return { canvas, lines, width: canvas.width / scale, height: canvas.height / scale };
}

/** textCanvas() wrapped in a CanvasTexture ready for a material's map (sRGB, mipmapped). */
export async function textTexture(THREE, text, opts = {}) {
  const { canvas, lines, width, height } = await textCanvas(text, opts);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.aspect = width / height;
  tex.userData.lines = lines;
  tex.userData.cssSize = { width, height };
  return tex;
}
