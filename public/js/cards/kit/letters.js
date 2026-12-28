/** The letters of a text as people count them: an emoji, or a Hindi letter with its marks, is one. */
export function letters(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  return Array.from(text);
}
