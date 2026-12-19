export function statusAfterIssue(
  existingStatus?: unknown
): "Draft" | "Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired";

export function statusAfterShare(
  existingStatus?: unknown
): "Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired";

export function isFirstShare(previousStatus?: unknown, nextStatus?: unknown): boolean;
