export const HOME_NOTES_KEY: string;
export const HOME_NOTES_BUILD_KEY: string;

type NoteStore = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

export function rememberHomeNotes(
  storage: NoteStore,
  text: unknown,
  build?: "example" | "typed" | null
): boolean;

export function takeHomeNotes(
  storage: NoteStore
): { notes: string; build: "example" | "typed" | null } | null;
