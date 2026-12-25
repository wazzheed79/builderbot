// "2 days for 2 of us" is priced as hours: 2 people x 2 days x 8 hours = 32.
// The quote has to say that sum where the customer reads it, and the sum it says
// has to be the hours it bills. When they differ, the customer is told nothing
// untrue and the tradesperson is asked to check.

const HOURS_IN_DAY = 8;
const MAX_CREW = 10;
const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const COUNT = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
const DAY_COUNT = "(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)";
const DAYS = new RegExp(`\\b${DAY_COUNT}\\s*days?\\b`);
const WORKERS = "(?:men|man|lads|blokes|workers|tradesmen|operatives)";
// "3 builders bags" and "2 decorators caulk" are materials, so a trade name needs a pause after it.
const TRADES = "(?:fitters|joiners|carpenters|electricians|plumbers|roofers|decorators|painters|builders|landscapers)";

// "people" alone is not enough: "decking for 6 people" is not six workers. It
// only counts when it sits right next to the number of days.
const CREW_PATTERNS = [
  new RegExp(`\\b${COUNT}\\s+of\\s+us\\b`),
  // "4 man days" is already a total, so it is not a crew of four.
  new RegExp(`\\b${COUNT}[\\s-]*${WORKERS}\\b(?![\\s-]*(?:days?|hours?|hrs?|lift(?:ing)?)\\b)`),
  new RegExp(`\\b${COUNT}\\s+${TRADES}\\s*(?:for\\b|on\\b|x\\b|×|,|\\.|$)`),
  new RegExp(`\\b${COUNT}[\\s-]*person\\s+(?:team|crew|job)\\b`),
  new RegExp(`\\bdays?(?:\\s+(?:work|labour|on site))?\\s*(?:for|with|x|×)?\\s*${COUNT}\\s+(?:people|persons)\\b`),
  new RegExp(`\\b${COUNT}\\s+(?:people|persons)\\s*(?:for|x|×)\\s*(?:about\\s+)?${DAY_COUNT}\\s*days?\\b`),
];

/** @param {string} value */
function toNumber(value) {
  return NUMBER_WORDS[value] || Number(value);
}

/**
 * How many people the notes say are working. 1 when they do not say.
 * @param {string} [notes]
 * @returns {number}
 */
export function statedLabourCrew(notes = "") {
  const text = String(notes || "").toLowerCase();
  for (const pattern of CREW_PATTERNS) {
    const match = text.match(pattern);
    if (!match) continue;
    const crew = toNumber(match[1]);
    if (Number.isInteger(crew) && crew >= 1 && crew <= MAX_CREW) return crew;
  }
  return 1;
}

/**
 * Hours to bill from the notes, for everyone working. Half a day is 4 hours
 * each. A bare day is 8 each. Hours written as hours are taken as the total.
 * @param {string} [notes]
 * @returns {number | null}
 */
export function statedLabourHours(notes = "") {
  const text = String(notes || "").toLowerCase();
  const crew = statedLabourCrew(text);
  if (/\bhalf\s+(?:a\s+)?day\b/.test(text)) return 4 * crew;
  const hours = text.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/);
  if (hours) return Math.max(0.5, Math.min(80, Number(hours[1])));
  const days = statedLabourDays(text);
  return days == null ? null : days * HOURS_IN_DAY * crew;
}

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
  const days = text.match(DAYS);
  if (days) return Math.max(0.5, Math.min(10, toNumber(days[1])));
  if (/\ba\s+day\b/.test(text)) return 1;
  return null;
}

/** @param {number} hours */
function hoursLabel(hours) {
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/**
 * "2 people × 2 days × 8 hours = 32 hours"
 * @param {number} days
 * @param {number} hours
 * @param {number} crew
 */
function crewSum(days, hours, crew) {
  const each = days === 0.5 ? "4 hours" : `${days === 1 ? "1 day" : `${days} days`} × 8 hours`;
  return `${crew} people × ${each} = ${hoursLabel(hours)}`;
}

/**
 * The sentence above the lines. The customer reads the sum. The tradesperson
 * is also asked to check it.
 * @param {number} days
 * @param {number} hours
 * @param {number} [rate]
 * @param {{ crew?: number, audience?: "trade" | "customer" }} [options]
 */
export function labourAssumptionNote(days, hours, rate, { crew = 1, audience = "trade" } = {}) {
  const rateBit = Number(rate) > 0 ? ` at £${Number(rate)}/hr` : "";
  const dayLabel = days === 0.5 ? "Half a day" : days === 1 ? "1 day" : `${days} days`;
  const sum =
    crew > 1
      ? `Labour is ${crewSum(days, hours, crew)}${rateBit}.`
      : `${dayLabel} labour is counted as ${hoursLabel(hours)}${rateBit}.`;
  return audience === "customer" ? sum : `${sum} Check the hours and the rate.`;
}

/**
 * Labour lines priced by the hour. The extra time inside a Better or Premium
 * upgrade is its own line, so it is not part of the days in the notes.
 * @param {unknown} items
 */
function hourlyLabourLines(items) {
  return (Array.isArray(items) ? items : []).filter((item) => {
    const type = String(item?.type || "").toLowerCase();
    if (type !== "labor" && type !== "labour") return false;
    if (/^opt-(?:better|premium)-/.test(String(item?.id || ""))) return false;
    return /^(?:hrs?|hours?)$/i.test(String(item?.unit || "").trim());
  });
}

/** @param {Array<{ quantity?: unknown }>} lines */
function billedHours(lines) {
  return Math.round(lines.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0) * 100) / 100;
}

/**
 * Short tag added to the labour line so the sum stays on the paperwork.
 * @param {number} days
 * @param {number} hours
 * @param {number} [crew]
 */
export function labourAssumptionTag(days, hours, crew = 1) {
  if (crew > 1) return crewSum(days, hours, crew);
  if (days === 0.5) return "half a day counted as 4 hours";
  if (days === 1) return "1 day counted as 8 hours";
  return `${days} days counted as ${hours} hours`;
}

const CREW_TAG = /(\d+) people × (?:(\d+(?:\.\d+)?) days? × 8|4) hours = (\d+(?:\.\d+)?) hours?/i;
const DAY_TAG = /(half a|\d+(?:\.\d+)?)\s+days? counted as (\d+(?:\.\d+)?) hours/i;

/**
 * The sum written on one labour line, or null.
 * @param {unknown} description
 * @returns {{ crew: number, days: number, hours: number } | null}
 */
function readTag(description) {
  const text = String(description || "");
  const crew = text.match(CREW_TAG);
  if (crew) return { crew: Number(crew[1]), days: crew[2] ? Number(crew[2]) : 0.5, hours: Number(crew[3]) };
  const day = text.match(DAY_TAG);
  if (day) return { crew: 1, days: /half/i.test(day[1]) ? 0.5 : Number(day[1]), hours: Number(day[2]) };
  return null;
}

/**
 * Read the sum back off the labour lines, after the notes have been rewritten.
 * If the hours have since been edited, the customer sees no sentence and the
 * tradesperson is told the wording and the hours do not match.
 * @param {unknown} items
 * @param {"trade" | "customer"} [audience]
 */
export function labourAssumptionFromItems(items, audience = "trade") {
  const tagged = hourlyLabourLines(items).filter((item) => readTag(item.description));
  if (tagged.length === 0) return "";
  const tag = readTag(tagged[0].description);
  const billed = billedHours(tagged);
  if (billed !== tag.hours) {
    if (audience === "customer") return "";
    return `The labour wording says ${hoursLabel(tag.hours)}, but the quote bills ${hoursLabel(billed)}. Change the wording or the hours before you send it.`;
  }
  const rates = new Set(tagged.map((item) => Number(item.rate) || 0));
  const rate = rates.size === 1 ? [...rates][0] : undefined;
  return labourAssumptionNote(tag.days, tag.hours, rate, { crew: tag.crew, audience });
}

/**
 * For the tradesperson: the notes name a number of days, and the labour lines
 * bill a different number of hours. Empty when they agree.
 * @param {string} [notes]
 * @param {unknown} [items]
 */
export function labourHoursWarning(notes, items) {
  const days = statedLabourDays(notes);
  const hours = statedLabourHours(notes);
  if (days == null || hours == null) return "";
  const lines = hourlyLabourLines(items);
  if (lines.length === 0) return "";
  const billed = billedHours(lines);
  if (billed === hours) return "";
  const crew = statedLabourCrew(notes);
  const sum = crew > 1 ? crewSum(days, hours, crew) : labourAssumptionTag(days, hours);
  return `Your notes work out as ${sum}, but the quote bills ${hoursLabel(billed)} of labour. Check the hours before you send it.`;
}

/**
 * The note for a quote whose notes are still to hand. Empty when the notes
 * named hours, labour is priced in days, or the hours billed are different.
 * @param {string} [notes]
 * @param {unknown} [items]
 */
export function labourAssumptionFromQuote(notes, items) {
  const days = statedLabourDays(notes);
  const hours = statedLabourHours(notes);
  if (days == null || hours == null) return "";
  const lines = hourlyLabourLines(items);
  if (lines.length === 0 || billedHours(lines) !== hours) return "";
  return labourAssumptionNote(days, hours, lines[0].rate, { crew: statedLabourCrew(notes) });
}

const DAYS_IN_BRACKETS = new RegExp(
  `\\s*\\((?:about\\s+)?(?:(half\\s+a)|${DAY_COUNT})\\s*days?(?:\\s+(?:on site|labour|work))?(?:\\s*(?:for|x|×|with)\\s*(?:${COUNT}\\s*)?[a-z]+)?\\)`,
  "gi"
);

/**
 * The AI sometimes adds its own "(2 days for 1 painter)". Our sum says the same,
 * so that one goes. If it names different days or people it is left to be seen.
 * @param {string} description
 * @param {number} days
 * @param {number} crew
 */
function withoutRepeatedDays(description, days, crew) {
  return description
    .replace(DAYS_IN_BRACKETS, (whole, half, count, people) => {
      const said = half ? 0.5 : toNumber(String(count).toLowerCase());
      const saidCrew = people ? toNumber(String(people).toLowerCase()) : crew;
      return said === days && saidCrew === crew ? "" : whole;
    })
    .trim();
}

/**
 * Put the days-to-hours sum on the hourly labour lines, only when it is the
 * number of hours those lines really bill.
 * @param {Array<{ id?: string, type?: string, description?: string, quantity?: number, unit?: string, rate?: number }>} items
 * @param {string} [notes]
 */
export function applyLabourAssumption(items, notes) {
  if (!Array.isArray(items)) return items;
  const days = statedLabourDays(notes);
  const hours = statedLabourHours(notes);
  if (days == null || hours == null) return items.slice();
  const lines = hourlyLabourLines(items);
  if (lines.length === 0 || billedHours(lines) !== hours) return items.slice();
  const crew = statedLabourCrew(notes);
  const tag = labourAssumptionTag(days, hours, crew);
  const suffix = lines.length > 1 ? ` (part of ${tag})` : ` (${tag})`;
  return items.map((item) => {
    if (!lines.includes(item)) return item;
    const description = String(item.description || "").trim();
    if (readTag(description)) return item;
    const name = withoutRepeatedDays(description, days, crew) || description;
    return { ...item, description: `${name.slice(0, 200 - suffix.length).trim()}${suffix}`.trim() };
  });
}
