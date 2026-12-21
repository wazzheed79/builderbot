// After a job is paid, a one-tap message asking the customer for a review.
// Nothing is sent by itself: the trade taps the button and their own WhatsApp
// or text messages opens with the words filled in.

import { normalizePhoneNumber } from "./share-rules.mjs";

const MAX_URL = 500;

/**
 * A review link the trade saved, or "" when it is not a usable https link.
 * Google (g.page, maps.app.goo.gl, search.google.com), Checkatrade, Trustpilot,
 * and others are all fine.
 * @param {unknown} value
 */
export function cleanReviewUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > MAX_URL) return "";
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  if (!url.hostname.includes(".") || /\s/.test(raw)) return "";
  url.protocol = "https:";
  return url.toString();
}

/**
 * @param {{ clientName?: string, companyName?: string, ownerName?: string, reviewUrl: string }} params
 */
export function reviewRequestMessage(params) {
  const first = String(params.clientName || "").trim().split(/\s+/)[0] || "there";
  const business = String(params.companyName || "").trim() || "us";
  const signOff = String(params.ownerName || "").trim().split(/\s+/)[0] || String(params.companyName || "").trim();
  const lines = [
    `Hi ${first}, thanks for choosing ${business}.`,
    "If you're happy with the work, a quick review would really help a small business like mine:",
    params.reviewUrl,
    "Thanks very much.",
  ];
  if (signOff) lines.push(signOff);
  return lines.join("\n");
}

/**
 * @param {{ clientName?: string, clientPhone?: string, companyName?: string, ownerName?: string, reviewUrl: string }} params
 */
export function reviewWhatsAppUrl(params) {
  const text = encodeURIComponent(reviewRequestMessage(params));
  const phone = normalizePhoneNumber(params.clientPhone || "");
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

/**
 * @param {{ clientName?: string, clientPhone?: string, companyName?: string, ownerName?: string, reviewUrl: string }} params
 */
export function reviewSmsUrl(params) {
  const phone = normalizePhoneNumber(params.clientPhone || "");
  return `sms:${phone ? `+${phone}` : ""}?&body=${encodeURIComponent(reviewRequestMessage(params))}`;
}
