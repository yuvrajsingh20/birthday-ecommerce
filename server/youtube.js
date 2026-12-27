/**
 * A YouTube link the buyer pastes for a yearly recap. The recap keeps the song's title and,
 * when a link is valid, a visible YouTube player that opens on a tap.
 * Only https YouTube watch / short / share URLs are kept, rewritten to a watch URL.
 */
const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be']);

/** Canonical watch URL, '' when empty, or null when the text is not a YouTube link. */
export function youtubeWatchUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let u;
  try { u = new URL(s); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  if (!HOSTS.has(host)) return null;
  let id = '';
  if (host === 'youtu.be') id = u.pathname.split('/').filter(Boolean)[0] || '';
  else if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
  else {
    const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname);
    if (m) id = m[1];
  }
  if (!ID.test(id)) return null;
  return `https://www.youtube.com/watch?v=${id}`;
}
