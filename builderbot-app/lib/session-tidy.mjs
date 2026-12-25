// A sign-in kept in this browser that can never work again. Without a refresh
// token the sign-in library reports an error on every page and never removes it.
//
// An expired access token is NOT dead: it lasts an hour, and the refresh token
// beside it signs the person back in. Only Supabase knows whether that token is
// still good, so those are left for the library, which clears a refused one.

/** @param {string} supabaseUrl The key supabase-js uses by default */
export function authStorageKey(supabaseUrl) {
  try {
    return `sb-${new URL(supabaseUrl).hostname.split(".")[0]}-auth-token`;
  } catch {
    return "";
  }
}

/** @param {string | null} raw */
export function isDeadSession(raw) {
  if (raw === null) return false;
  try {
    const session = JSON.parse(raw);
    if (!session || typeof session !== "object") return true;
    return !String(session.access_token || "").trim() || !String(session.refresh_token || "").trim();
  } catch {
    return true;
  }
}

/**
 * @param {{ getItem: (key: string) => string | null, removeItem: (key: string) => void }} storage
 * @param {string} supabaseUrl
 * @returns {boolean} true when one was removed
 */
export function dropDeadSession(storage, supabaseUrl) {
  const key = authStorageKey(supabaseUrl);
  if (!key) return false;
  try {
    if (!isDeadSession(storage.getItem(key))) return false;
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
