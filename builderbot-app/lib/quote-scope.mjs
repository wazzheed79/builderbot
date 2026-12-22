// What a quote covers, what it leaves out, and what the price assumes.
// Written down before the job so a fast quote from the van does not turn into
// a disagreement halfway through.

export const SCOPE_NOTE_MAX = 600;

/** One-tap starters for "This price assumes…". The trade edits them after. */
export const ASSUMPTION_SUGGESTIONS = [
  "Clear access to the work area",
  "Existing boards, walls and pipework sound; any rot or hidden damage priced separately",
  "Work done in normal working hours, Monday to Friday",
];

/** One-tap starters for "Not included". */
export const NOT_INCLUDED_SUGGESTIONS = [
  "Skip hire or waste removal",
  "Redecorating after the work",
  "Moving furniture",
];

/**
 * Trimmed note, blank lines squeezed, capped in length. Empty string when blank.
 * @param {unknown} value
 * @returns {string}
 */
export function cleanScopeNote(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, SCOPE_NOTE_MAX)
    .trim();
}

/**
 * Adds a starter line unless the note already says it.
 * @param {string} current
 * @param {string} line
 * @returns {string}
 */
export function addScopeLine(current, line) {
  const text = String(current || "").trim();
  const add = String(line || "").trim();
  if (!add) return text;
  if (text.toLowerCase().includes(add.toLowerCase())) return text;
  return cleanScopeNote(text ? `${text}\n${add}` : add);
}

/**
 * The note as separate points, for a bullet list.
 * @param {unknown} value
 * @returns {string[]}
 */
export function scopeLines(value) {
  return cleanScopeNote(value)
    .split("\n")
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);
}

/**
 * "What's included" when the trade wrote no scope: the work lines themselves.
 * Empty when there is a written scope (that is shown instead) or no lines.
 * @param {{ notes?: string, items?: Array<{ description?: string, type?: string }> }} quote
 * @returns {string[]}
 */
export function includedFromItems(quote) {
  if (String(quote?.notes || "").trim()) return [];
  const seen = new Set();
  const lines = [];
  for (const item of Array.isArray(quote?.items) ? quote.items : []) {
    const text = String(item?.description || "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    lines.push(text.length > 140 ? `${text.slice(0, 137)}…` : text);
    if (lines.length >= 12) break;
  }
  return lines;
}
