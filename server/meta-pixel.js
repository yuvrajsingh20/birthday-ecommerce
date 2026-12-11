/**
 * Meta Pixel base code. analyticsMetaTags() (server/site/seo.js) puts it inline in <head>, and the
 * CSP (server/http.js) allows exactly this script through its sha256 hash.
 *
 * Inline rather than loaded by our own modules, so it starts while the page is still parsing (a
 * visitor from an ad who leaves after a second still counts as a PageView) and Meta's "is a pixel
 * on this website?" check can find it in the HTML.
 *
 * autoConfig is off: no automatic button-click events, no page metadata, and no automatic
 * matching of emails or phone numbers found in the page. With it on, the pixel read the support
 * email in the footer and reported it as every visitor's own email. Buyers are matched from
 * the server instead (server/meta.js).
 */
import { createHash } from 'node:crypto';
import { config } from './config.js';

/** The script body ('' when META_PIXEL_ID is not set). The id is digits only (server/config.js). */
export function metaPixelScript() {
  const id = config.metaPixel.id;
  if (!id) return '';
  return "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?"
    + 'n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;'
    + "n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;"
    + "s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script',"
    + "'https://connect.facebook.net/en_US/fbevents.js');"
    + `fbq('set','autoConfig',false,'${id}');fbq('init','${id}');fbq('track','PageView');`;
}

/** The CSP source that allows exactly that script, e.g. 'sha256-…' ('' when the pixel is off). */
export function metaPixelCspSource() {
  const js = metaPixelScript();
  return js ? `'sha256-${createHash('sha256').update(js, 'utf8').digest('base64')}'` : '';
}
