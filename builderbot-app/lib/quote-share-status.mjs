// Saving a quote so the link exists is not the same as sending it.
// Sent is only for a quote that has actually been shared.

const KEPT = new Set(["Sent", "Viewed", "Accepted", "Rejected", "Expired"]);

/**
 * Status to store when the trade taps Save / Issue. A quote that was already
 * sent stays sent. Anything else stays a draft until it is shared.
 * @param {unknown} existingStatus
 * @returns {"Draft" | "Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired"}
 */
export function statusAfterIssue(existingStatus) {
  const status = String(existingStatus || "");
  if (KEPT.has(status)) return /** @type {"Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired"} */ (status);
  return "Draft";
}

/**
 * Status to store when the trade actually shares the quote.
 * Viewed, accepted, declined, and expired quotes keep that later status.
 * @param {unknown} existingStatus
 * @returns {"Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired"}
 */
export function statusAfterShare(existingStatus) {
  const status = String(existingStatus || "");
  if (status === "Viewed" || status === "Accepted" || status === "Rejected" || status === "Expired") {
    return status;
  }
  return "Sent";
}

/**
 * True when this save is the first time the quote is marked as sent.
 * @param {unknown} previousStatus
 * @param {unknown} nextStatus
 */
export function isFirstShare(previousStatus, nextStatus) {
  return nextStatus === "Sent" && previousStatus !== "Sent" && previousStatus !== "Viewed";
}
