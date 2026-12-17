/**
 * Notes typed, spoken, or chosen on the homepage, handed to the next screen once.
 * `build` is set only for a signed-out visitor. The try-it page then starts the
 * quote immediately, instead of waiting for another tap.
 */
export const HOME_NOTES_KEY = "chuffed_home_notes_v1";
export const HOME_NOTES_BUILD_KEY = "chuffed_home_notes_build_v1";

/**
 * @param {{ setItem?: (key: string, value: string) => void, removeItem?: (key: string) => void } | null | undefined} storage
 * @param {unknown} text
 * @param {"example" | "typed" | null | undefined} build
 */
export function rememberHomeNotes(storage, text, build) {
  if (!storage || typeof storage.setItem !== "function" || typeof storage.removeItem !== "function") return false;
  const notes = String(text ?? "").replace(/\u0000/g, "").trim().slice(0, 2000);
  if (notes.length < 3) return false;
  storage.setItem(HOME_NOTES_KEY, notes);
  if (build === "example" || build === "typed") storage.setItem(HOME_NOTES_BUILD_KEY, build);
  else storage.removeItem(HOME_NOTES_BUILD_KEY);
  return true;
}

/**
 * Reads the homepage handoff and clears it, so a refresh does not build it again.
 * @param {{ getItem?: (key: string) => string | null, removeItem?: (key: string) => void } | null | undefined} storage
 * @returns {{ notes: string, build: "example" | "typed" | null } | null}
 */
export function takeHomeNotes(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.removeItem !== "function") return null;
  const raw = storage.getItem(HOME_NOTES_KEY);
  const flag = storage.getItem(HOME_NOTES_BUILD_KEY);
  storage.removeItem(HOME_NOTES_KEY);
  storage.removeItem(HOME_NOTES_BUILD_KEY);
  const notes = typeof raw === "string" ? raw.replace(/\u0000/g, "").trim().slice(0, 2000) : "";
  if (!notes) return null;
  return { notes, build: flag === "example" || flag === "typed" ? flag : null };
}
