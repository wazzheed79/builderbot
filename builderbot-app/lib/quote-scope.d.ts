export const SCOPE_NOTE_MAX: number;
export const ASSUMPTION_SUGGESTIONS: string[];
export const NOT_INCLUDED_SUGGESTIONS: string[];
export function cleanScopeNote(value: unknown): string;
export function addScopeLine(current: string, line: string): string;
export function scopeLines(value: unknown): string[];
export function includedFromItems(quote: {
  notes?: string;
  items?: Array<{ description?: string; type?: string }>;
}): string[];
