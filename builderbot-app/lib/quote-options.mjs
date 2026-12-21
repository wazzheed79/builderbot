import { recalculateQuoteTotals, roundMoney } from "./quote-rules.mjs";
import { resolveTierChanges, tierUpgradeSummary } from "./tier-differences.mjs";
import { upgradeLines, upgradeShown } from "./tier-upgrades.mjs";

/**
 * Labour stays on every tier. Better and Premium only uplift the parts that
 * can change: materials and services. A line with no type still counts as
 * materials, matching the rest of the quote.
 * @param {{ type?: string }} item
 */
export function isLabourLine(item) {
  const type = String(item?.type || "").toLowerCase();
  return type === "labor" || type === "labour";
}

/**
 * The amount Better and Premium may uplift. Labour is left out, because the
 * hours stay the same when the work is the same.
 * @param {Array<{ type?: string, quantity?: number, rate?: number }>} items
 */
export function upgradeableSubtotal(items = []) {
  return (Array.isArray(items) ? items : []).reduce((sum, item) => {
    if (isLabourLine(item)) return sum;
    return sum + (Number(item.quantity) || 0) * (Number(item.rate) || 0);
  }, 0);
}

/**
 * Up to three optional prices from one set of lines.
 * Standard keeps the lines as they are. Better and Premium add one extra line.
 * The extra is 15% and 30% of the materials and services (with the same £25
 * and £45 floors). Labour is copied unchanged. When the job is known, that
 * line names the difference and `changes` lists it in short points. With no
 * job to go on, the older general line is kept.
 * A quote with no options, or only one, stays a single price.
 * @param {Array<{ type?: string, description: string, quantity: number, unit: string, rate: number, id?: string, usualPrice?: boolean, rateSource?: string }>} items
 * @param {boolean} [vatEnabled] True only when this quote charges VAT. The 15% and 30% extras are of the upgradeable net, before VAT.
 * @param {number} depositPercent
 * @param {{ notes?: string, trade?: string, title?: string, items?: unknown[], tierChanges?: unknown, tierUpgrades?: any } | null} [context]
 */
export function buildChoiceOptions(items = [], vatEnabled = false, depositPercent = 20, context = null) {
  const base = items.map((item, index) => ({
    id: item.id || `line-${index + 1}`,
    type: item.type || "material",
    description: item.description,
    quantity: item.quantity,
    unit: item.unit,
    rate: item.rate,
    ...(item.usualPrice ? { usualPrice: true } : {}),
    ...(item.rateSource === "list" || item.rateSource === "settings" ? { rateSource: item.rateSource } : {}),
  }));
  const upgrades = context && context.tierUpgrades && Array.isArray(context.tierUpgrades.better)
    ? context.tierUpgrades
    : null;
  if (upgrades && upgrades.better.length > 0 && Array.isArray(upgrades.premium) && upgrades.premium.length > 0) {
    return pricedUpgradeOptions(base, upgrades, vatEnabled, depositPercent, context);
  }

  const upgradeable = upgradeableSubtotal(base);
  const betterExtra = roundMoney(Math.max(25, upgradeable * 0.15));
  const premiumExtra = roundMoney(Math.max(45, upgradeable * 0.3));
  const changes = resolveTierChanges(
    context
      ? {
          ...context,
          items: context.items && context.items.length ? context.items : base,
        }
      : null
  );

  const packs = [
    { id: "opt-standard", label: "Standard", items: base, changes: changes?.standard },
    {
      id: "opt-better",
      label: "Better",
      changes: changes?.better,
      items: [
        ...base,
        {
          id: "opt-better-extra",
          type: "service",
          description: changes
            ? tierUpgradeSummary(changes.better)
            : "Upgraded materials and a neater finish",
          quantity: 1,
          unit: "job",
          rate: betterExtra,
        },
      ],
    },
    {
      id: "opt-premium",
      label: "Premium",
      changes: changes?.premium,
      items: [
        ...base,
        {
          id: "opt-premium-extra",
          type: "service",
          description: changes
            ? tierUpgradeSummary(changes.premium)
            : "Premium materials, more time on site, and a longer guarantee",
          quantity: 1,
          unit: "job",
          rate: premiumExtra,
        },
      ],
    },
  ];

  return packs.map((pack) => ({
    id: pack.id,
    label: pack.label,
    items: pack.items,
    ...(pack.changes && pack.changes.length > 0 ? { changes: pack.changes } : {}),
    ...recalculateQuoteTotals(pack.items, vatEnabled, depositPercent),
  }));
}

/**
 * Better is Standard plus its priced upgrade lines; Premium is Better plus its
 * own. Each option carries `upgrades` (the words and what each adds) so the
 * customer can see what they pay for.
 * @param {Array<Record<string, unknown>>} base
 * @param {{ standard?: string[], better: Array<{ text: string, type: string, description: string, quantity: number, unit: string, rate: number }>, premium: Array<{ text: string, type: string, description: string, quantity: number, unit: string, rate: number }> }} upgrades
 * @param {boolean} vatEnabled
 * @param {number} depositPercent
 * @param {{ notes?: string, trade?: string, title?: string, items?: unknown[] } | null} context
 */
function pricedUpgradeOptions(base, upgrades, vatEnabled, depositPercent, context) {
  const betterLines = upgradeLines(upgrades.better, "better");
  const premiumLines = upgradeLines(upgrades.premium, "premium");
  let standard = Array.isArray(upgrades.standard) ? upgrades.standard.filter(Boolean).slice(0, 4) : [];
  if (standard.length < 2) {
    const fallback = resolveTierChanges(context ? { ...context, items: base } : null);
    standard = fallback?.standard || [];
  }
  const packs = [
    { id: "opt-standard", label: "Standard", items: base, changes: standard },
    {
      id: "opt-better",
      label: "Better",
      items: [...base, ...betterLines],
      changes: upgrades.better.map((u) => u.text),
      upgrades: upgrades.better.map((u) => upgradeShown(u, vatEnabled)),
    },
    {
      id: "opt-premium",
      label: "Premium",
      items: [...base, ...betterLines, ...premiumLines],
      changes: upgrades.premium.map((u) => u.text),
      upgrades: upgrades.premium.map((u) => upgradeShown(u, vatEnabled)),
    },
  ];
  return packs.map((pack) => ({
    id: pack.id,
    label: pack.label,
    items: pack.items,
    ...(pack.changes && pack.changes.length > 0 ? { changes: pack.changes } : {}),
    ...(pack.upgrades ? { upgrades: pack.upgrades } : {}),
    ...recalculateQuoteTotals(pack.items, vatEnabled, depositPercent),
  }));
}

/**
 * Copy the chosen option onto the quote. Single-price quotes are unchanged.
 * @param {{ options?: Array<{ id: string, items: unknown[], subtotal: number, vat: number, total: number, deposit: number }> }} quote
 * @param {string} optionId
 */
export function chosenOptionFigures(quote, optionId) {
  const options = Array.isArray(quote?.options) ? quote.options : [];
  if (options.length < 2) return null;
  return options.find((option) => option.id === optionId) || null;
}
