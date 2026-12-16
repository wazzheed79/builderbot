/** View labels and reminder timing. Shared by the app and the tests. */

import { calculateQuoteExpiry, effectiveValidityDays } from "./quote-rules.mjs";

export const DEFAULT_REMINDER_DAYS = 3;

/**
 * @param {{ viewCount?: number, status?: string }} quote
 */
export function viewLabel(quote) {
  const count = Number(quote?.viewCount) || 0;
  if (count > 1) return `Viewed ${count} times`;
  if (count === 1 || quote?.status === "Viewed") return "Viewed";
  return "Not opened yet";
}

/**
 * True once the quote's valid-for days have run out. A quote with no created date never expires here.
 * @param {{ createdAt?: string, validityDays?: unknown }} quote
 * @param {Date} [now]
 * @param {unknown} [profileValidityDays]
 */
export function quoteHasExpired(quote, now = new Date(), profileValidityDays) {
  if (!quote?.createdAt) return false;
  return calculateQuoteExpiry(
    quote.createdAt,
    effectiveValidityDays(quote, profileValidityDays),
    now.getTime()
  ).isExpired;
}

/**
 * A sent quote that is still waiting after the reminder window.
 * An expired quote is a dead job, so it never asks for a reminder.
 * @param {{ status?: string, sentAt?: string, createdAt?: string, reminderAfterDays?: number, validityDays?: unknown }} quote
 * @param {Date} [now]
 * @param {unknown} [profileValidityDays] the business default, for older quotes with no figure of their own
 */
export function reminderDue(quote, now = new Date(), profileValidityDays) {
  if (!quote || (quote.status !== "Sent" && quote.status !== "Viewed")) return false;
  if (quoteHasExpired(quote, now, profileValidityDays)) return false;
  const days = Number(quote.reminderAfterDays) > 0 ? Number(quote.reminderAfterDays) : DEFAULT_REMINDER_DAYS;
  const start = new Date(quote.sentAt || quote.createdAt || "").getTime();
  if (Number.isNaN(start)) return false;
  return now.getTime() - start >= days * 24 * 60 * 60 * 1000;
}
