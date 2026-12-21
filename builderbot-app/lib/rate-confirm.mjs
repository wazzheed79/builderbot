// The first priced quote should use a rate the tradesperson has confirmed.
// A default or a guessed market rate is not that confirmation.

/**
 * True until the day or hourly rate was chosen in Settings, the calculator,
 * or the confirm box on the quote builder.
 * @param {{ ratesSetByHand?: boolean } | null | undefined} memory
 */
export function needsHourlyRateConfirm(memory) {
  return !(memory && memory.ratesSetByHand === true);
}

/**
 * A hourly rate the tradesperson typed. Empty when it is not a usable figure.
 * @param {unknown} value
 * @returns {number | null}
 */
export function confirmedHourlyRate(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 10 || rate > 500) return null;
  return Math.round(rate * 100) / 100;
}
