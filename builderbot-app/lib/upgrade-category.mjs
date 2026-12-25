// What an upgrade is about, so Premium cannot charge for a second paint on top
// of the paint Better already upgraded, and so "instead of" names the right thing.

/** @type {Array<[string, RegExp]>} First match wins, so the narrower ones lead. */
const CATEGORIES = [
  ["paint-coat", /\b(?:extra|additional|third|second|another)\s+(?:finish(?:ing)?\s+)?coats?\b/],
  ["woodwork-paint", /\b(?:satinwood|gloss|eggshell|woodwork|skirting|undercoat)\b/],
  ["ceiling-paint", /\bceilings?\b.*\b(?:paint|emulsion|finish)\b|\b(?:paint|emulsion)\b.*\bceilings?\b/],
  ["primer", /\b(?:primer|stain block(?:er)?|mist coat)\b/],
  ["wall-paint", /\b(?:paint|emulsion)\b/],
  ["wallpaper", /\bwallpaper\b/],
  ["smart-switch", /\b(?:dimmer|smart switch)\b/],
  ["switch-plate", /\b(?:switch|face|socket)?\s?plates?\b/],
  ["balusters", /\b(?:balusters?|spindles?)\b/],
  ["fixings", /\b(?:fasteners?|fixings?|screws?|nails?|clips?)\b/],
  ["deck-boards", /\b(?:decking|deck) boards?\b/],
  ["shower-screen", /\bshower (?:screen|enclosure|door)\b|\bglass (?:screen|enclosure)\b/],
  ["shower-tray", /\b(?:shower )?trays?\b/],
  ["shower-head", /\b(?:rain(?:fall)?|shower)\s?heads?\b/],
  ["towel-rail", /\btowel (?:rails?|radiators?|warmers?)\b/],
  ["trv", /\b(?:trvs?|thermostatic (?:radiator )?valves?|radiator valves?)\b/],
  ["radiator", /\bradiators?\b/],
  ["heating-control", /\b(?:room |smart |programmable )?thermostats?\b|\bheating controls?\b/],
  ["grout", /\bgrout\b/],
  ["tiles", /\b(?:tiles?|porcelain|ceramic)\b/],
  ["worktop", /\bworktops?\b/],
  ["handles", /\bhandles?\b/],
  ["hinges", /\bhinges?\b/],
  ["tap", /\b(?:taps?|mixer)\b/],
  ["sink", /\bsinks?\b/],
  ["toilet", /\b(?:toilets?|wc|cisterns?)\b/],
  ["basin", /\b(?:basins?|vanity)\b/],
  ["fence-panels", /\b(?:fence |fencing |closeboard )?panels?\b/],
  ["posts", /\bposts?\b/],
  ["paving", /\b(?:paving|slabs?|sandstone|block pav\w*)\b/],
  ["underlay", /\bunderlay\b/],
  ["flooring", /\b(?:flooring|laminate|vinyl|engineered)\b/],
  ["gutter", /\bgutter(?:ing|s)?\b/],
];

const GENERIC = /\b(?:standard|basic|ordinary|regular|normal|usual|plain)\b/gi;
const SWAP = /\s+(?:instead of|rather than|in place of)\s+/i;
const SMALL_WORDS = new Set(["a", "an", "the", "of", "and", "or", "with", "for", "in", "on", "to", "your", "our"]);
const SAME_THING = { spindle: "baluster", emulsion: "paint", tin: "tub", board: "board" };

/** The thing being fitted: "Hidden fasteners" from "Hidden fasteners instead of screws for the boards". */
function subject(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/^(?:upgrade|upgraded|swap|change)\s+(?:to|the|from)\s+/, "")
    .split(SWAP)[0]
    .split(/\s(?:for|with|in|on|from|that|which|you|throughout)\s|[,(]/)[0]
    .trim();
}

/**
 * @param {string} text
 * @returns {string} "" when it is not one of the kinds above
 */
export function upgradeCategory(text) {
  const about = subject(text);
  const found = CATEGORIES.find(([, pattern]) => pattern.test(about));
  return found ? found[0] : "";
}

/**
 * True when two upgrades change the same thing, so only one can be charged.
 * @param {{ text: string, description?: string }} one
 * @param {{ text: string, description?: string }} other
 */
export function sameUpgradeKind(one, other) {
  const kind = (/** @type {{ text: string, description?: string }} */ row) =>
    upgradeCategory(row.text) || upgradeCategory(row.description || "");
  const first = kind(one);
  return first !== "" && first === kind(other);
}

/** @param {string} text */
function words(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !SMALL_WORDS.has(word))
    .map((word) => word.replace(/(?<=[a-z]{3})s$/, ""))
    .map((word) => SAME_THING[word] || word);
}

/**
 * "instead of standard matt emulsion" is only said when Standard really is
 * that. If one Standard line names it, the word "standard" goes. If not, the
 * bullet stops guessing and points at the Standard choice.
 * @param {string} text
 * @param {string[]} standardLines Priced lines and bullets on Standard
 */
export function honestSwap(text, standardLines) {
  const at = String(text || "").search(SWAP);
  if (at < 0) return text;
  const joiner = text.slice(at).match(SWAP)?.[0] || " instead of ";
  const upgrade = text.slice(0, at);
  const replaced = text.slice(at + joiner.length).trim();
  GENERIC.lastIndex = 0;
  if (!GENERIC.test(replaced) || /^the standard choice$/i.test(replaced)) return text;
  const named = replaced.replace(GENERIC, " ").replace(/\s+/g, " ").trim();
  const needed = words(named.split(/\s(?:for|on|in)\s/i)[0]);
  const known = needed.length > 0 && standardLines.some((line) => {
    const has = new Set(words(line));
    return needed.every((word) => has.has(word));
  });
  return known ? `${upgrade}${joiner}${named}` : `${upgrade} instead of the Standard choice`;
}
