/**
 * The order of the builder, apart from its screens so it can be tested on its own:
 *
 *   steps 1-5  ->  the whole preview  ->  the PIN (step 6)  ->  checkout
 *
 * Nobody is asked for a PIN before they have watched the preview, and checkout can't start without one.
 */
export const LETTER_STEP = 5;
export const PIN_STEP = 6;

/** The draft has a complete 4- or 6-digit PIN. */
export function hasPin(draft) {
  return new RegExp(`^\\d{${draft.pinLength === 6 ? 6 : 4}}$`).test(draft.pin || '');
}

/** Where the main button leads from a step, or from the film's last button ('preview'): a step, 'preview' or 'checkout'. */
export function nextAfter(from, draft) {
  if (from === LETTER_STEP) return 'preview';
  if (from === 'preview') return PIN_STEP;
  if (from === PIN_STEP) return hasPin(draft) ? 'checkout' : PIN_STEP;
  return from + 1;
}

/** The step a saved draft opens on. The PIN step only once its preview was watched: older drafts stopped there before it. */
export function resumeStep(draft) {
  const step = Math.min(PIN_STEP, Math.max(1, Number(draft.step) || 1));
  if (step < PIN_STEP) return step;
  if (!draft.recipient) return 1;
  return draft.previewed ? PIN_STEP : LETTER_STEP;
}
