// Better and Premium written for the job on screen, with a price for every
// upgrade. Better is Standard plus its upgrade lines. Premium is Better plus its
// own upgrade lines. The customer sees each upgrade with what it adds, so the
// difference between the prices is no longer a flat percentage.
//
// When the AI is not available, quote-options.mjs keeps the older lists and
// the 15% / 30% extra, so nothing stops working.

import { roundMoney } from "./quote-rules.mjs";
import { wholePackQuantity } from "./pack-quantity.mjs";
import { honestSwap, sameUpgradeKind } from "./upgrade-category.mjs";
import { cleanBullet, ordinaryChangePoint, pricedItemText, tierChangesFitJob } from "./tier-differences.mjs";

export const MAX_UPGRADES = 4;
export const UPGRADE_ID = { better: "opt-better-up-", premium: "opt-premium-up-" };

export const TIER_UPGRADES_PROMPT =
  "Also return tierUpgrades for this exact job. " +
  "standard: 3 or 4 short bullets a homeowner understands, saying what the Standard price includes, taken from the priced lines. " +
  "better: 2 to 4 upgrades on top of Standard. premium: 2 to 4 further upgrades on top of Better. " +
  "Each upgrade has text (one short bullet a homeowner understands, British spelling, no prices) and one priced line: " +
  "type ('material', 'labor', or 'service'), description, quantity, unit, and rate in GBP before VAT. " +
  "Write bullets to the customer as 'we' and 'you', such as 'We supply trade paint'. Never say 'tradesperson', 'contractor', or 'customer'. " +
  "The priced line is only the EXTRA cost over the tier below, not the full price of the item. " +
  "For a swap, the text must name both: 'Composite boards instead of treated timber boards'. " +
  "For a swap, price the difference: a brushed chrome switch plate instead of white plastic is about £8 more, not the plate's full price. " +
  "Name what is replaced in the same words as the priced Standard line. Never write 'instead of standard X' or 'instead of basic X'. " +
  "Premium must upgrade different things from Better: when Better already upgrades the wall paint, Premium must not offer another wall paint. " +
  "Anything sold in a tub, tin, pack, box, bag, or roll must have a whole-number quantity. " +
  "Every upgrade must improve something already in this job's lines or notes, or add a closely related item for the same work. " +
  "A one-switch job is about the switch, its plate, the back box, and testing; it is not downlights, sockets, or a rewire. " +
  "A kitchen fit is about units, doors, worktops, handles, sink, taps, and the fitting; painting is only part of it when painting is in the notes. " +
  "A kitchen splashback is not a shower or bathroom. " +
  "If the job has more than one kind of work, such as radiators and painting, the upgrades must cover the same kinds of work. " +
  "An upgrade that takes more time is a 'labor' line priced at the contractor's labour rate, with the extra hours as the quantity. " +
  "Do not upgrade something that is already a priced line, and do not repeat Standard. " +
  "Never use dust sheets, masking, a clean-up, or anything 'included as standard' as an upgrade. " +
  "Do not use vague upgrades such as 'upgraded materials', 'better quality', or 'a neater finish'. " +
  "Do not claim Gas Safe, NICEIC, or any other registration unless the notes say so.";

const upgradeSchema = {
  type: "object",
  properties: {
    text: { type: "string", description: "One short bullet a homeowner understands. No prices." },
    type: { type: "string", description: "One of: 'material', 'labor', 'service'" },
    description: { type: "string", description: "The priced line, as it reads on the quote" },
    quantity: { type: "number", description: "Quantity, such as 1 or the extra hours" },
    unit: { type: "string", description: "Unit, such as each, hrs, m², job" },
    rate: { type: "number", description: "Extra cost per unit over the tier below, in GBP before VAT" },
  },
  required: ["text", "type", "description", "quantity", "unit", "rate"],
};

export const tierUpgradesSchema = {
  type: "object",
  description: "Standard bullets, then priced upgrades. Better adds to Standard. Premium adds to Better.",
  properties: {
    standard: { type: "array", items: { type: "string" }, description: "3 or 4 bullets: what Standard includes." },
    better: { type: "array", items: upgradeSchema, description: "2 to 4 priced upgrades on top of Standard." },
    premium: { type: "array", items: upgradeSchema, description: "2 to 4 priced upgrades on top of Better." },
  },
  required: ["standard", "better", "premium"],
};

const TYPES = new Set(["material", "labor", "service"]);

const BATHROOM_JOB = /\b(?:shower|bath(?:room)?|en-?suite|wet ?room|wc|toilet|cloakroom)\b/i;
const BATHROOM_WORDS = /\b(?:shower|bath(?:room)?|shower tray|tray|en-?suite|wet ?room)\b/i;
const PAINT_JOB = /\b(?:paint(?:ing|ed)?|decorat\w*|emulsion|repaint|undercoat|gloss|satinwood|wallpaper)\b/i;
const PAINT_WORDS = /\b(?:paint|emulsion|satin(?:wood)?|gloss|undercoat|scrim)\b/i;

/**
 * True when one upgrade belongs to this job. Shower and bath upgrades need a
 * bathroom job; paint upgrades need painting in the job.
 * @param {string} words The upgrade text and its line
 * @param {string} job The notes, title, and lines
 */
function upgradeFitsJob(words, job) {
  if (BATHROOM_WORDS.test(words) && !BATHROOM_JOB.test(job)) return false;
  if (PAINT_WORDS.test(words) && !PAINT_JOB.test(job)) return false;
  return true;
}
const MAX_DESCRIPTION = 160;
const MAX_UNIT = 20;

function clip(value, max) {
  return String(value ?? "")
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

function upgradeType(value) {
  const type = String(value || "").trim().toLowerCase();
  if (type === "labour") return "labor";
  return TYPES.has(type) ? type : "material";
}

/**
 * One upgrade, or null when it is not usable.
 * @param {unknown} raw
 * @param {{ cap: number, covered: string, job?: string, earlier: string[], standardLines?: string[], taken?: Upgrade[] }} limits
 */
function cleanUpgrade(raw, limits) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = /** @type {Record<string, unknown>} */ (raw);
  const text = honestSwap(cleanBullet(row.text), limits.standardLines || []);
  if (!text || ordinaryChangePoint(text)) return null;
  const lower = text.toLowerCase();
  if (limits.earlier.some((other) => other.toLowerCase() === lower)) return null;
  const quantity = wholePackQuantity(roundMoney(Number(row.quantity)), row.unit, row.type);
  const rate = roundMoney(Number(row.rate));
  if (!(quantity > 0) || quantity > 1000) return null;
  if (!(rate > 0)) return null;
  const amount = roundMoney(quantity * rate);
  if (amount > limits.cap) return null;
  const description = clip(row.description, MAX_DESCRIPTION) || clip(text, MAX_DESCRIPTION);
  if (limits.job && !upgradeFitsJob(`${text} ${description}`, limits.job)) return null;
  // An upgrade that is word for word a Standard line is not an upgrade.
  if (limits.covered.includes(`\n${description.toLowerCase()}\n`)) return null;
  // Better already changed this, so Premium cannot charge for it a second time.
  if ((limits.taken || []).some((other) => sameUpgradeKind({ text, description }, other))) return null;
  return {
    text,
    type: upgradeType(row.type),
    description,
    quantity,
    unit: clip(row.unit, MAX_UNIT) || "each",
    rate,
  };
}

function cleanUpgradeList(value, limits) {
  if (!Array.isArray(value)) return null;
  const out = [];
  for (const raw of value) {
    const upgrade = cleanUpgrade(raw, { ...limits, earlier: [...limits.earlier, ...out.map((u) => u.text)] });
    if (upgrade) out.push(upgrade);
    if (out.length === MAX_UPGRADES) break;
  }
  return out.length >= 1 ? out : null;
}

function standardList(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const raw of value) {
    const text = cleanBullet(raw);
    if (text && !out.some((line) => line.toLowerCase() === text.toLowerCase())) out.push(text);
    if (out.length === 4) break;
  }
  return out;
}

/**
 * Checks the AI's tierUpgrades. Returns null when they cannot be trusted, so
 * the caller keeps the older lists.
 * @param {unknown} raw
 * @param {{ items?: unknown, notes?: unknown, title?: unknown, trade?: unknown }} [context]
 * @returns {{ standard: string[], better: Upgrade[], premium: Upgrade[] } | null}
 *
 * @typedef {{ text: string, type: string, description: string, quantity: number, unit: string, rate: number }} Upgrade
 */
export function sanitizeTierUpgrades(raw, context = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = /** @type {Record<string, unknown>} */ (raw);
  const items = Array.isArray(context.items) ? context.items : [];
  const net = items.reduce((sum, item) => sum + (Number(item?.quantity) || 0) * (Number(item?.rate) || 0), 0);
  // One upgrade can't cost more than the whole Standard job, or £150 on a small job.
  const cap = Math.max(150, roundMoney(net));
  const covered = `\n${items.map((item) => String(item?.description || "").trim().toLowerCase()).join("\n")}\n`;
  const job = [context.title, context.notes, ...items.map((item) => item?.description)].filter(Boolean).join(" \n ");
  const standard = standardList(record.standard);
  const standardLines = [...items.map((item) => String(item?.description || "")), ...standard];
  const better = cleanUpgradeList(record.better, { cap, covered, job, earlier: standard, standardLines });
  if (!better) return null;
  const premium = cleanUpgradeList(record.premium, {
    cap,
    covered,
    job,
    standardLines,
    taken: better,
    earlier: [...standard, ...better.map((u) => u.text)],
  });
  if (!premium) return null;
  const result = { standard, better, premium };
  // The words must be about this job: a switch job must not talk about downlights.
  const words = {
    standard: standard.length >= 2 ? standard : ["The work listed on the quote", "Tested and left tidy"],
    better: better.map((u) => u.text),
    premium: premium.map((u) => u.text),
  };
  if (!tierChangesFitJob(words, { ...context, items })) return null;
  return result;
}

/**
 * The priced lines for one tier's upgrades.
 * @param {Array<{ type: string, description: string, quantity: number, unit: string, rate: number }>} upgrades
 * @param {"better" | "premium"} tier
 */
export function upgradeLines(upgrades, tier) {
  return (Array.isArray(upgrades) ? upgrades : []).map((upgrade, index) => ({
    id: `${UPGRADE_ID[tier]}${index + 1}`,
    type: upgrade.type,
    description: upgrade.description,
    quantity: upgrade.quantity,
    unit: upgrade.unit,
    rate: upgrade.rate,
    upgrade: tier,
  }));
}

/**
 * Upgrades read back from saved options, so a quote rebuilt from its Standard
 * lines keeps them. Null for an older quote that used the flat extra.
 * @param {unknown} options
 */
export function tierUpgradesFromOptions(options) {
  if (!Array.isArray(options)) return null;
  const byLabel = (name) => options.find((option) => String(option?.label || "").toLowerCase() === name);
  const read = (option, tier) => {
    const lines = (Array.isArray(option?.items) ? option.items : []).filter((item) =>
      String(item?.id || "").startsWith(UPGRADE_ID[tier])
    );
    const texts = Array.isArray(option?.upgrades) ? option.upgrades : [];
    return lines.map((line, index) => ({
      text: String(texts[index]?.text || line.description || ""),
      type: upgradeType(line.type),
      description: String(line.description || ""),
      quantity: Number(line.quantity) || 1,
      unit: String(line.unit || "each"),
      rate: Number(line.rate) || 0,
    }));
  };
  const better = read(byLabel("better"), "better");
  const premium = read(byLabel("premium"), "premium");
  if (better.length === 0 || premium.length === 0) return null;
  const standardOption = byLabel("standard");
  const standard = Array.isArray(standardOption?.changes) ? standardOption.changes.map(String) : [];
  return { standard, better, premium };
}

/**
 * What a customer sees for one upgrade: its words and what it adds.
 * @param {{ text: string, quantity: number, rate: number }} upgrade
 * @param {boolean} vatEnabled
 */
export function upgradeShown(upgrade, vatEnabled) {
  const amount = roundMoney((Number(upgrade.quantity) || 0) * (Number(upgrade.rate) || 0));
  return { text: upgrade.text, amount, amountShown: vatEnabled ? roundMoney(amount * 1.2) : amount };
}

/** Covered-text helper re-exported for the route. */
export { pricedItemText };
