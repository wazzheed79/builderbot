// A note such as "1 day labour" is priced as 8 hours. The quote has to say so,
// or the tradesperson cannot see the assumption they are being asked to check.

/**
 * Hours the notes actually mention. Half a day is 4 hours. A bare day is 8.
 * @param {string} [notes]
 * @returns {number | null}
 */
export function statedLabourHours(notes = "") {
  const text = String(notes || "").toLowerCase();
  if (/\bhalf\s+(?:a\s+)?day\b/.test(text)) return 4;
  const hours = text.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/);
  if (hours) return Math.max(0.5, Math.min(80, Number(hours[1])));
  const days = text.match(/\b(\d+(?:\.\d+)?)\s*days?\b/);
  if (days) return Math.max(0.5, Math.min(80, Number(days[1]) * 8));
  if (/\b(?:a|one)\s+day\b/.test(text)) return 8;
  return null;
}

const DAY_COUNTED = /\bcounted as\b|\b1 day\b.+\b8 hours\b|\bhalf a day\b.+\b4 hours\b/i;

/**
 * Days of labour the notes actually mention. Half a day is 0.5. A bare day is 1.
 * Hours written as hours are left alone: those notes already name the unit.
 * @param {string} [notes]
 * @returns {number | null}
 */
export function statedLabourDays(notes = "") {
  const text = String(notes || "").toLowerCase();
  if (/\bhalf\s+(?:a\s+)?day\b/.test(text)) return 0.5;
  if (/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/.test(text)) return null;
  const days = text.match(/\b(\d+(?:\.\d+)?)\s*days?\b/);
  if (days) return Math.max(0.5, Math.min(10, Number(days[1])));
  if (/\b(?:a|one)\s+day\b/.test(text)) return 1;
  return null;
}

/**
 * @param {number} days
 * @param {number} hours
 * @param {number} [rate]
 */
export function labourAssumptionNote(days, hours, rate) {
  const dayLabel = days === 0.5 ? "Half a day" : days === 1 ? "1 day" : `${days} days`;
  const hourLabel = hours === 1 ? "1 hour" : `${hours} hours`;
  const rateBit = Number(rate) > 0 ? ` at £${Number(rate)}/hr` : "";
  return `${dayLabel} labour is counted as ${hourLabel}${rateBit}. Check the hours and the rate.`;
}

/**
 * @param {unknown} items
 */
function labourLines(items) {
  return (Array.isArray(items) ? items : []).filter((item) => {
    const type = String(item?.type || "").toLowerCase();
    return type === "labor" || type === "labour";
  });
}

/**
 * The note to show on the quote when days were turned into hours.
 * Empty when the notes already named hours, or labour is still priced in days.
 * @param {string} [notes]
 * @param {unknown} [items]
 */
export function labourAssumptionFromQuote(notes, items) {
  const days = statedLabourDays(notes);
  const hours = statedLabourHours(notes);
  if (days == null || hours == null) return "";
  const lines = labourLines(items);
  if (lines.length === 0) return "";
  const hourly = lines.find((item) => /^(?:hrs?|hours?)$/i.test(String(item.unit || "")));
  if (!hourly) return "";
  if (Number(hourly.quantity) !== hours && !lines.some((item) => DAY_COUNTED.test(String(item.description || "")))) {
    // The hours on the quote are not the 8-hour day. Still flag a day that was rewritten as hours.
    if (!lines.some((item) => /^(?:hrs?|hours?)$/i.test(String(item.unit || "")))) return "";
  }
  return labourAssumptionNote(days, hours, hourly.rate);
}

/**
 * Short tag added to the labour line so the assumption stays on the paperwork.
 * @param {number} days
 * @param {number} hours
 */
export function labourAssumptionTag(days, hours) {
  if (days === 0.5) return "half a day counted as 4 hours";
  if (days === 1) return "1 day counted as 8 hours";
  return `${days} days counted as ${hours} hours`;
}

/**
 * Read the assumption back off a labour line after the notes have been rewritten.
 * @param {unknown} items
 */
export function labourAssumptionFromItems(items) {
  for (const item of labourLines(items)) {
    const description = String(item.description || "");
    if (/half a day counted as 4 hours/i.test(description)) {
      return labourAssumptionNote(0.5, 4, item.rate);
    }
    const match = description.match(/(\d+(?:\.\d+)?)\s+days? counted as (\d+(?:\.\d+)?) hours/i);
    if (match) return labourAssumptionNote(Number(match[1]), Number(match[2]), item.rate);
    if (/1 day counted as 8 hours/i.test(description)) {
      return labourAssumptionNote(1, 8, item.rate);
    }
  }
  return "";
}

/**
 * Put the day-to-hours assumption on each hourly labour line.
 * @param {Array<{ type?: string, description?: string, quantity?: number, unit?: string, rate?: number }>} items
 * @param {string} [notes]
 */
export function applyLabourAssumption(items, notes) {
  const days = statedLabourDays(notes);
  const hours = statedLabourHours(notes);
  if (!Array.isArray(items)) return items;
  if (days == null || hours == null) return items.slice();
  const tag = labourAssumptionTag(days, hours);
  return items.map((item) => {
    const type = String(item?.type || "").toLowerCase();
    if (type !== "labor" && type !== "labour") return item;
    if (!/^(?:hrs?|hours?)$/i.test(String(item.unit || ""))) return item;
    const description = String(item.description || "").trim();
    if (description.toLowerCase().includes(tag)) return item;
    const next = `${description} (${tag})`.trim();
    return { ...item, description: next.slice(0, 200) };
  });
}
