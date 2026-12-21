export const RATE_COLUMNS: string[];
export function rateColumnsFromMemory(memory: {
  laborDayRate?: number; laborHourlyRate?: number; preferredMarkupPercent?: number; callOutFee?: number; ratesSetByHand?: boolean; updatedAt?: string;
} | null | undefined): Record<string, unknown> | null;
export function memoryFromRateColumns(row: Record<string, unknown> | null | undefined): {
  laborHourlyRate?: number; laborDayRate?: number; preferredMarkupPercent?: number; callOutFee: number; ratesSetByHand: true; updatedAt?: string;
} | null;
export function chooseRates(
  phone: { ratesSetByHand?: boolean; updatedAt?: string } | null | undefined,
  account: { ratesSetByHand?: boolean; updatedAt?: string } | null | undefined
): "account" | "phone" | "same";
export function missingProfileColumns(error: unknown): boolean;
