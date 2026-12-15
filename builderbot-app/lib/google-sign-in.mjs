import { safeNextPath } from "./auth-callback.mjs";

/** Marks a callback that came back from Google, so its errors go back to /login. */
export const GOOGLE_CALLBACK_FLAG = "provider=google";

/**
 * The Google button only shows when NEXT_PUBLIC_GOOGLE_SIGNIN is "on".
 * Until Google is switched on in Supabase, the button would lead to an error page.
 * @param {string | undefined | null} value
 */
export function googleSignInEnabled(value) {
  return String(value || "").trim().toLowerCase() === "on";
}

/**
 * Where Google (through Supabase) sends the browser back to.
 * Always this site's own /auth/callback, so the try-out quote saved in this
 * browser is still there. A same-site `next` path is carried through.
 * @param {string} origin e.g. https://www.chuffedquotes.co.uk
 * @param {string | null | undefined} [next]
 */
export function googleRedirectUrl(origin, next) {
  const base = String(origin || "").replace(/\/+$/, "");
  const params = new URLSearchParams({ provider: "google" });
  const raw = String(next || "").trim();
  if (raw) {
    const safe = safeNextPath(raw);
    if (safe !== "/dashboard" || raw === "/dashboard") params.set("next", safe);
  }
  return `${base}/auth/callback?${params.toString()}`;
}

/**
 * True when the callback came back from Google sign-in.
 * @param {string} [search]
 */
export function isGoogleCallback(search = "") {
  return new URLSearchParams(String(search || "").replace(/^\?/, "")).get("provider") === "google";
}

/**
 * The same-site path to open after Google sign-in, or null for the usual place.
 * @param {string} [search]
 */
export function googleNextPath(search = "") {
  const next = new URLSearchParams(String(search || "").replace(/^\?/, "")).get("next");
  return next ? safeNextPath(next) : null;
}

/**
 * A short code for /login?google_error=..., from what Supabase sent back.
 * Cancelling on Google's page arrives as error=access_denied.
 * @param {string} [search]
 * @param {string} [hash]
 * @returns {"cancelled" | "failed"}
 */
export function googleErrorCode(search = "", hash = "") {
  const text = `${search || ""} ${hash || ""}`.toLowerCase();
  if (text.includes("access_denied") || text.includes("cancel")) return "cancelled";
  return "failed";
}

const GOOGLE_MESSAGES = {
  cancelled: "Google sign-in was cancelled. You can try again, or use your email below.",
  failed: "Google sign-in didn't work this time. Try again, or use your email below.",
  unavailable: "Google sign-in isn't available right now. Use your email below.",
};

/**
 * The plain-English message for /login?google_error=..., or null.
 * @param {string | null | undefined} code
 */
export function googleErrorMessage(code) {
  const key = String(code || "").trim();
  if (!key) return null;
  return GOOGLE_MESSAGES[/** @type {keyof typeof GOOGLE_MESSAGES} */ (key)] || GOOGLE_MESSAGES.failed;
}

/**
 * Google refuses sign-in inside apps' built-in browsers (Facebook, Instagram,
 * TikTok, Snapchat, LinkedIn, and Android web views). Those visitors are told
 * to open the page in their phone's browser.
 * @param {string | null | undefined} userAgent
 */
export function isInAppBrowser(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return false;
  return /FBAN|FBAV|FB_IAB|FBIOS|Instagram|TikTok|musical_ly|BytedanceWebview|Bytedance|Snapchat|LinkedInApp|Pinterest|Line\/|MicroMessenger|; wv\)/i.test(
    ua
  );
}
