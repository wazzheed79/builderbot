// Paint comes in whole tubs. "2.5 5L tub" is not something anyone can buy.
const WHOLE_UNIT =
  /\b(?:tubs?|tins?|cans?|packs?|packets?|box(?:es)?|bags?|rolls?|bottles?|tubes?|cartridges?|sets?|kits?|pairs?|sheets?|each|units?|items?|pcs?|pieces?)\b/i;

/**
 * Round part of a pack up to a whole one. Metres, hours, and litres are left alone.
 * @param {number} quantity
 * @param {unknown} unit
 * @param {unknown} [type]
 */
export function wholePackQuantity(quantity, unit, type) {
  const kind = String(type || "").toLowerCase();
  if (kind === "labor" || kind === "labour") return quantity;
  if (!Number.isFinite(quantity) || Number.isInteger(quantity)) return quantity;
  return WHOLE_UNIT.test(String(unit || "")) ? Math.ceil(quantity) : quantity;
}
