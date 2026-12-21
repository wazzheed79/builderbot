// The day rate, hourly rate, material markup, and call-out fee are kept on the
// account (profiles row) as well as on the phone, so a second phone prices a
// quote the same way. Only rates the trade chose (ratesSetByHand) are shared.

/** Columns added by 20261221120000_profile_rates_and_review_link.sql */
export const RATE_COLUMNS = [
  "labor_day_rate",
  "labor_hourly_rate",
  "preferred_markup_percent",
  "call_out_fee",
  "rates_set_by_hand",
  "rates_updated_at",
];

function positive(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/**
 * The profile columns for these rates. Null when they were never chosen by hand.
 * @param {{ laborDayRate?: number, laborHourlyRate?: number, preferredMarkupPercent?: number, callOutFee?: number, ratesSetByHand?: boolean, updatedAt?: string } | null | undefined} memory
 */
export function rateColumnsFromMemory(memory) {
  if (!memory || memory.ratesSetByHand !== true) return null;
  const markup = Number(memory.preferredMarkupPercent);
  return {
    labor_day_rate: positive(memory.laborDayRate) || null,
    labor_hourly_rate: positive(memory.laborHourlyRate) || null,
    preferred_markup_percent: Number.isFinite(markup) ? Math.min(100, Math.max(0, markup)) : null,
    call_out_fee: positive(memory.callOutFee) || 0,
    rates_set_by_hand: true,
    rates_updated_at: memory.updatedAt || new Date().toISOString(),
  };
}

/**
 * Rates saved on the account, or null when there are none to use.
 * @param {Record<string, unknown> | null | undefined} row
 */
export function memoryFromRateColumns(row) {
  if (!row || row.rates_set_by_hand !== true) return null;
  const hourly = positive(row.labor_hourly_rate);
  const daily = positive(row.labor_day_rate);
  if (!hourly && !daily) return null;
  const markup = Number(row.preferred_markup_percent);
  return {
    ...(hourly ? { laborHourlyRate: hourly } : {}),
    ...(daily ? { laborDayRate: daily } : {}),
    ...(Number.isFinite(markup) && row.preferred_markup_percent !== null ? { preferredMarkupPercent: markup } : {}),
    callOutFee: positive(row.call_out_fee),
    ratesSetByHand: true,
    updatedAt: row.rates_updated_at ? String(row.rates_updated_at) : undefined,
  };
}

function time(value) {
  const t = Date.parse(String(value || ""));
  return Number.isFinite(t) ? t : 0;
}

/**
 * Which rates to use after sign-in.
 * - "account": the phone has no chosen rates, or the account's are newer.
 * - "phone": the phone's chosen rates are newer, or the account has none. Send them up.
 * - "same": nothing to do.
 * @param {{ ratesSetByHand?: boolean, updatedAt?: string } | null | undefined} phone
 * @param {{ ratesSetByHand?: boolean, updatedAt?: string } | null | undefined} account
 * @returns {"account" | "phone" | "same"}
 */
export function chooseRates(phone, account) {
  const phoneChosen = Boolean(phone && phone.ratesSetByHand === true);
  if (!account) return phoneChosen ? "phone" : "same";
  if (!phoneChosen) return "account";
  const a = time(account.updatedAt);
  const p = time(phone && phone.updatedAt);
  if (a > p) return "account";
  if (p > a) return "phone";
  return "same";
}

/**
 * True when a Supabase error means the rate or review columns are not there yet
 * (the migration has not been applied).
 * @param {unknown} error
 */
export function missingProfileColumns(error) {
  const text = String(/** @type {{ message?: unknown }} */ (error || {}).message || "");
  return /labor_day_rate|labor_hourly_rate|preferred_markup_percent|call_out_fee|rates_set_by_hand|rates_updated_at|google_review_url/i.test(text);
}
