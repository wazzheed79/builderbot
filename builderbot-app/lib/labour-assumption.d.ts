export function statedLabourHours(notes?: string): number | null;

export function statedLabourDays(notes?: string): number | null;

export function labourAssumptionNote(days: number, hours: number, rate?: number): string;

export function labourAssumptionFromQuote(notes?: string, items?: unknown): string;

export function labourAssumptionFromItems(items?: unknown): string;

export function labourAssumptionTag(days: number, hours: number): string;

export function applyLabourAssumption<T extends { type?: string; description?: string; quantity?: number; unit?: string; rate?: number }>(
  items: T[],
  notes?: string
): T[];
