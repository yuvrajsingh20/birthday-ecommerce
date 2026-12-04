/**
 * Paid extras ("add-ons", ₹10–15 each) the sender can tick inside the builder step they belong to.
 *
 * Prices live only here. The builder shows what GET /api/config lists, and sends back which add-ons
 * were picked (an object { id: true } or, for the few that carry words, { id: 'text' }). The server
 * validates them against this catalog, adds their prices to the gift price, and stores them with the
 * gift so the film can show them. Nothing is ever pre-selected: an add-on is only bought if the sender
 * ticks it (and, for a text add-on, writes something).
 *
 * Catalog entry: { id, price, step, text?: { max }, requires?, exterior? }
 *   id        kebab-case and stable: it is stored in gifts and read by the film
 *   price     whole rupees
 *   step      the builder step (1..5) that offers it; the checkout bill lists every picked one.
 *             Step 6 (the lock) offers nothing.
 *   text      only for add-ons that carry a short text (max = characters as people count them)
 *   requires  'photo': only sold when the gift has at least one photo
 *   exterior  shows on the outside of the closed box, so the lock screen may know it was picked
 *             before the PIN (as a flag only, never any text)
 */
const CATALOG = [
  { id: 'gold-foil-name', price: 10, step: 1, exterior: true },
  { id: 'pet-name', price: 10, step: 1, text: { max: 16 } },
  { id: 'cake-name', price: 10, step: 2 },
  { id: 'trick-candle', price: 10, step: 2 },
  { id: 'foil-balloons', price: 15, step: 3 },
  { id: 'lid-photo', price: 15, step: 4, requires: 'photo', exterior: true },
  { id: 'rose-petals', price: 10, step: 5 },
  { id: 'lid-secret', price: 10, step: 5, text: { max: 60 } },
];

export const ADDONS = Object.freeze(CATALOG.map((a) => Object.freeze({ ...a, ...(a.text ? { text: Object.freeze({ ...a.text }) } : {}) })));

const BY_ID = new Map(ADDONS.map((a) => [a.id, a]));
const picked = (selected, id) => Boolean(selected && Object.prototype.hasOwnProperty.call(selected, id) && selected[id]);

export function addOnDef(id) {
  return BY_ID.get(id) || null;
}

/** What the builder needs to show the catalog (ids, prices, where they are offered, what they need). */
export function publicCatalog() {
  return ADDONS.map((a) => ({
    id: a.id,
    price: a.price,
    step: a.step,
    ...(a.text ? { textMax: a.text.max } : {}),
    ...(a.requires ? { requires: a.requires } : {}),
  }));
}

/** Total price in rupees of a validated add-on selection. */
export function addOnsTotal(selected) {
  let sum = 0;
  for (const a of ADDONS) if (picked(selected, a.id)) sum += a.price;
  return sum;
}

/** Bill lines for records and the receipt, in catalog order: [{ id, price }]. */
export function addOnLines(selected) {
  return ADDONS.filter((a) => picked(selected, a.id)).map((a) => ({ id: a.id, price: a.price }));
}

/**
 * The picked add-ons that show on the outside of the closed box: { id: true }. Flags only, never a
 * text, because this goes into the public gift meta that anyone with the link can read before the PIN.
 */
export function exteriorFlags(selected) {
  const out = {};
  for (const a of ADDONS) if (a.exterior && picked(selected, a.id)) out[a.id] = true;
  return out;
}
