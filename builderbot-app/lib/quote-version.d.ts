export const CANCELLATION_STATEMENT: string;
export const CANCELLATION_NOT_ADVICE: string;
export const EARLY_START_LABEL: string;
export const CANCELLATION_TERMS: string;
export const QUOTE_CHANGED_MESSAGE: string;
export const LOCKED_QUOTE_MESSAGE: string;
export const VERSION_SAVE_BLOCKED: string;

export interface QuoteLineSnapshot {
  id: string;
  type: "labor" | "material" | "service";
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  usualPrice?: boolean;
  rateSource?: "list" | "settings";
}

export interface QuoteAcceptanceSnapshot {
  version: number;
  title: string;
  notes: string;
  items: QuoteLineSnapshot[];
  subtotal: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  depositPercent: number;
  deposit: number;
  depositCovers?: string;
  notIncluded?: string;
  priceAssumes?: string;
  stagePayments: { label: string; percent: number; due: string }[];
  selectedOptionId?: string;
  selectedOptionLabel?: string;
  acceptedSignatureName: string;
  acceptedAt: string;
  startWithinCancellation?: boolean;
  quoteCreatedAt?: string;
}

export function quoteVersion(quote: { version?: unknown } | null | undefined): number;
export function isQuoteLocked(quote: { status?: unknown } | null | undefined): boolean;
export function cleanStartWithin(value: unknown): boolean | undefined;
export function acceptanceLine(source: {
  acceptedSignatureName?: unknown;
  typedName?: unknown;
  acceptedAt?: unknown;
  version?: unknown;
} | null | undefined): string;
export function acceptanceLineForQuote(quote: {
  status?: unknown;
  acceptedSignatureName?: unknown;
  acceptedAt?: unknown;
  version?: unknown;
} | null | undefined): string;
export function earlyStartLine(value: unknown): string;
export function copyLineItems(items: unknown): QuoteLineSnapshot[];
export interface VersionQuote {
  id?: string;
  token?: string;
  status?: string;
  version?: number;
  acceptedVersions?: QuoteAcceptanceSnapshot[];
  acceptedSignatureName?: string;
  acceptedAt?: string;
  startWithinCancellation?: boolean;
  selectedOptionId?: string;
  createdAt?: string;
  title?: string;
  notes?: string;
  items?: QuoteLineSnapshot[];
  options?: unknown;
  subtotal?: number;
  vatEnabled?: boolean;
  vat?: number;
  total?: number;
  depositPercent?: number;
  deposit?: number;
  depositCovers?: string;
  notIncluded?: string;
  priceAssumes?: string;
  stagePayments?: { label: string; percent: number; due: string }[];
  clientName?: string;
}

export function pricedView(quote: VersionQuote | null | undefined, selectedOptionId?: unknown, preferOption?: boolean): {
  title: string;
  notes: string;
  items: QuoteLineSnapshot[];
  subtotal: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  depositPercent: number;
  deposit: number;
  depositCovers?: string;
  notIncluded?: string;
  priceAssumes?: string;
  stagePayments: { label: string; percent: number; due: string }[];
  selectedOptionId?: string;
  selectedOptionLabel?: string;
};
export function cleanSnapshots(value: unknown): QuoteAcceptanceSnapshot[];
export function versionsForQuote(quote: VersionQuote | null | undefined): QuoteAcceptanceSnapshot[];
export function quoteHasFrozenHistory(quote: { acceptedVersions?: unknown } | null | undefined): boolean;
export function recordAcceptance<T extends VersionQuote>(
  quote: T,
  input: {
    typedName?: unknown;
    acceptedAt?: unknown;
    startWithinCancellation?: unknown;
    selectedOptionId?: unknown;
  }
): T | null;
export function createNextVersion<T extends VersionQuote>(quote: T, now?: Date): T | null;
export function restoreLatestAcceptance<T extends VersionQuote>(quote: T): T | null;
export function lockedSaveAllowed(
  existing: VersionQuote | null | undefined,
  incoming: VersionQuote | null | undefined
): boolean;
export function acceptanceFingerprint(quote: VersionQuote | null | undefined, selectedOptionId?: unknown): string;
export function seenMoney(quote: VersionQuote | null | undefined, selectedOptionId?: unknown): {
  total: number;
  vat: number;
  deposit: number;
};
export function seenPricesMatch(
  quote: VersionQuote | null | undefined,
  seen: {
    selectedOptionId?: unknown;
    fingerprint?: unknown;
    total?: unknown;
    vat?: unknown;
    deposit?: unknown;
  } | null | undefined
): boolean;
export function mergeCloudQuotes(
  localQuotes: readonly VersionQuote[],
  cloudQuotes: readonly unknown[]
): VersionQuote[];
