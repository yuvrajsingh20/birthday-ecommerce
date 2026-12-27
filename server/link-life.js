/** How long gift links stay open, in days and in words. */
import { config } from './config.js';

const DAY_MS = 24 * 3600 * 1000;

/**
 * Days this gift's link was sold for. The gift's own dates decide, not today's setting: a gift bought
 * while LINK_EXPIRY_DAYS was 90 still closes after 90 days.
 */
export function openDays(gift) {
  const days = Math.round((gift.expiresAt - gift.activatedAt) / DAY_MS);
  return days > 0 ? days : config.linkExpiryDays; // no dates yet: the sample invoice, an unpaid gift
}

/** 365 is "1 year", 60 is "60 days". Kept identical to public/js/core/limits.js (tests/unit/limits.test.mjs). */
export function linkLife(days, lang = 'en') {
  const years = days / 365;
  if (years >= 1 && Number.isInteger(years)) return lang === 'hi' ? `${years} साल` : `${years} year${years === 1 ? '' : 's'}`;
  return lang === 'hi' ? `${days} दिन` : `${days} day${days === 1 ? '' : 's'}`;
}

/** For the policies: "1 year (365 days)", so a leap year leaves no doubt. */
export function linkLifeExact(days) {
  const life = linkLife(days);
  return life.includes('year') ? `${life} (${days} days)` : life;
}
