/**
 * Hands a file that was made in the browser to the buyer. Call all of it inside a tap.
 *
 *   saveFile(blob, name)          a promise for what happened:
 *       'saved'      a download has begun. An Android phone shows it in its gallery too
 *       'shared'     it was taken in the share sheet. That is the way on an iPhone: "Save Video" and "Save Image" in there
 *                    put it into Photos, while a download ends up in Files, where few people look
 *       'cancelled'  the share sheet was closed again. Say nothing
 *       'blocked'    nothing was saved, and nothing can be: this is the browser inside another app (Instagram, WhatsApp,
 *                    Facebook …), and it has no share sheet. It does nothing with a download, or loses the page over it.
 *                    Say that the file can be saved in Chrome or Safari
 *   canSave()                     false where saveFile would say 'blocked'. Ask it before a video is made: half a minute of
 *                                 waiting for a file that can't be saved is worse than hearing it first
 *   canShare(blob, name)          whether this phone can pass a file on to WhatsApp and other apps
 *   shareFile(blob, name, text)   does it: 'shared', 'cancelled' or 'failed' (then offer saveFile). An iPhone gets the file
 *                                 without the text: some apps there take only one of the two
 *   fileName(names, ending)       fileName(['Aarav', 'Meera'], 'mp4') → 'aarav-and-meera.mp4'. Latin letters and digits
 *                                 only: names in another script give 'our-invitation.mp4'
 */
import { h } from '../../../core/dom.js';

/** Safari reads a download after the tap, and asks the buyer first (ms). */
const KEEP_MS = 10 * 60000;

/** iPads call themselves Macs. */
export const isIphone = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** The browser inside another app. On an iPhone every real browser has Safari in its name, and those have not. */
const isInApp = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|Snapchat|Twitter|; wv\)|WhatsApp|LinkedInApp|Pinterest/i.test(navigator.userAgent)
  || (isIphone() && !/Safari\//.test(navigator.userAgent));

const fileOf = (blob, name) => new File([blob], name, { type: blob.type });

export function fileName(names, ending) {
  const words = names.map((name) => name.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase());
  const plain = words.every((word) => /[a-z0-9]/.test(word) && !/[^\P{L}a-z]/u.test(word));
  const base = plain ? words.map((word) => word.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).join('-and-') : 'our-invitation';
  return `${base}.${ending}`;
}

export function canShare(blob, name) {
  try { return navigator.canShare({ files: [fileOf(blob, name)] }); } catch { return false; }
}

export async function shareFile(blob, name, text = '') {
  try {
    await navigator.share({ files: [fileOf(blob, name)], ...(text && !isIphone() ? { text } : {}) });
    return 'shared';
  } catch (err) {
    // InvalidStateError: the share sheet is open already, from a tap before this one
    return ['AbortError', 'InvalidStateError'].includes(err.name) ? 'cancelled' : 'failed';
  }
}

export const canSave = () => !isInApp() || canShare(new Blob(['-'], { type: 'video/mp4' }), 'video.mp4');

export async function saveFile(blob, name) {
  if ((isIphone() || isInApp()) && canShare(blob, name)) {
    const how = await shareFile(blob, name);
    if (how !== 'failed') return how;
  }
  if (isInApp()) return 'blocked';
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, attrs: { download: name } });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS);
  return 'saved';
}
