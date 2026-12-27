/**
 * Product limits the browser has to know before the server answers. The server has the last word:
 * MAX_PHOTOS is limits.photos, MAX_MIXTAPE_PHOTOS limits.mixtapePhotos and LINK_DAYS the default
 * LINK_EXPIRY_DAYS in server/config.js (tests/unit/limits.test.mjs checks that they agree).
 */
export const MAX_PHOTOS = 8;
/** A mixtape recap: one photo for each of the three moments and up to twelve tracks. */
export const MAX_MIXTAPE_PHOTOS = 15;
export const LINK_DAYS = 365;

/** How long a link stays open, in words: 365 is "1 year", 60 is "60 days". Kept identical to server/link-life.js. */
export function linkLife(days, lang = 'en') {
  const years = days / 365;
  if (years >= 1 && Number.isInteger(years)) return lang === 'hi' ? `${years} साल` : `${years} year${years === 1 ? '' : 's'}`;
  return lang === 'hi' ? `${days} दिन` : `${days} day${days === 1 ? '' : 's'}`;
}
