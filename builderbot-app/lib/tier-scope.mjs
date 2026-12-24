// The written scope is the Standard job. When the customer picks Better or
// Premium, the scope has to say what that price changes, or they pay for
// composite boards on a quote that still says treated timber.
//
// It is worked out from the lines being charged, so it also reads correctly on
// a quote that was accepted or sent before this existed. Nothing extra is saved.
import { UPGRADE_ID } from "./tier-upgrades.mjs";
import { visibleTierChanges } from "./tier-differences.mjs";

const TIERS = /** @type {const} */ (["better", "premium"]);
const LABELS = { better: "Better", premium: "Premium" };
const flatId = (tier) => `opt-${tier}-extra`;

/** @param {unknown} item */
function lineId(item) {
  return String(/** @type {{ id?: unknown }} */ (item)?.id || "");
}

/**
 * True for a line that Better or Premium added.
 * @param {unknown} item
 */
export function isTierLine(item) {
  const id = lineId(item);
  return TIERS.some((tier) => id.startsWith(UPGRADE_ID[tier]) || id === flatId(tier));
}

/**
 * @param {unknown} options
 * @param {"better" | "premium" | "standard"} tier
 */
function optionFor(options, tier) {
  return (Array.isArray(options) ? options : []).find(
    (option) => String(option?.label || "").trim().toLowerCase() === tier
  );
}

/**
 * The words for one tier's priced upgrades: the wording on the price card when
 * it still matches the line, otherwise the line itself.
 */
function pricedWords(items, option, tier) {
  const upgrades = Array.isArray(option?.upgrades) ? option.upgrades : [];
  return items
    .filter((item) => lineId(item).startsWith(UPGRADE_ID[tier]))
    .map((item) => {
      const upgrade = upgrades[Number(lineId(item).slice(UPGRADE_ID[tier].length)) - 1];
      const amount = (Number(item.quantity) || 0) * (Number(item.rate) || 0);
      const same = upgrade && Math.abs(Number(upgrade.amount) - amount) < 0.01;
      return String((same && upgrade.text) || item.description || "").trim();
    });
}

/**
 * What the chosen price changes in the scope. Null on Standard, or on a quote
 * with one price.
 * @param {unknown} items The lines being charged for the chosen price
 * @param {unknown} [options] All the prices on the quote
 * @returns {{ label: string, lines: string[] } | null}
 */
export function tierScope(items, options) {
  const list = Array.isArray(items) ? items : [];
  const flat = TIERS.find((tier) => list.some((item) => lineId(item) === flatId(tier)));
  const priced = TIERS.filter((tier) => list.some((item) => lineId(item).startsWith(UPGRADE_ID[tier])));
  const top = priced.includes("premium") || flat === "premium" ? "premium" : priced.length || flat ? "better" : null;
  if (!top) return null;

  let words = [];
  if (priced.length > 0) {
    words = priced.flatMap((tier) => pricedWords(list, optionFor(options, tier), tier));
  } else {
    // The standard lists: Premium is described as changes from Better, so it needs both.
    const standard = optionFor(options, "standard")?.items || list.filter((item) => !isTierLine(item));
    const tiers = top === "premium" ? TIERS : ["better"];
    words = tiers.flatMap((tier) => visibleTierChanges(optionFor(options, tier), standard));
    if (words.length === 0) {
      const line = list.find((item) => lineId(item) === flatId(top));
      words = String(line?.description || "").split(";");
    }
  }
  const lines = [];
  for (const word of words) {
    const text = String(word).replace(/\s+/g, " ").trim();
    if (text && !lines.some((other) => other.toLowerCase() === text.toLowerCase())) lines.push(text);
  }
  return lines.length > 0 ? { label: LABELS[top], lines } : null;
}

/** @param {string} label */
export function tierScopeRule(label) {
  return label === "Premium"
    ? "Everything else is as the Standard scope. Where they differ, the Premium points apply, and a later point replaces an earlier one."
    : `Everything else is as the Standard scope. Where they differ, the ${label} points apply.`;
}

/**
 * The scope as plain text, for an invoice.
 * @param {unknown} notes
 * @param {unknown} items
 * @param {unknown} [options]
 */
export function scopeTextForTier(notes, items, options) {
  const text = String(notes ?? "").trim();
  const scope = tierScope(items, options);
  if (!text || !scope) return text;
  return [
    `${scope.label} option, what it changes:`,
    ...scope.lines.map((line) => `• ${line}`),
    tierScopeRule(scope.label),
    "",
    "Standard scope:",
    text,
  ].join("\n");
}
