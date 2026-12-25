import {
  syncCustomerToCloud,
  syncProfileToCloud,
  type ProfileCloudResult,
  updateCloudQuoteStatus,
  deleteCloudCustomer,
  deleteCloudQuote,
  syncJobToCloud,
  deleteCloudJob,
  syncInvoiceToCloud,
  deleteCloudInvoice,
  syncQuoteTemplateToCloud,
  deleteCloudQuoteTemplate,
  INVOICE_RENUMBERED_EVENT,
} from "./supabase";
import { cleanScopeNote } from "./quote-scope.mjs";
import { rateColumnsFromMemory } from "./account-rates.mjs";
import * as Sentry from "@sentry/nextjs";
import { CLOUD_SAVE_FAILED_EVENT, saveOnlineWithRetry, type CloudSyncResult } from "./cloud-retry.mjs";
import { newRecordId } from "./record-id.mjs";
import { todayInLondon } from "./london-date.mjs";
import { cloudListsToStore } from "./cloud-hydrate.mjs";
import { clearWorkingDraft } from "./quote-autosave.mjs";
import { GUEST_DEMO_STORAGE_KEY } from "./guest-demo.mjs";
import { needsPaymentDetails, withPaymentDetails } from "./invoice-rules.mjs";
import { isDemoRecord, quoteCustomerId, winFigures, withoutDemo } from "./quote-stats.mjs";
import { paymentFieldsForSave } from "./payment-schedule.mjs";
import {
  CANCELLATION_TERMS,
  cleanSnapshots,
  cleanStartWithin,
  lockedSaveAllowed,
  mergeCloudQuotes,
  quoteVersion,
} from "./quote-version.mjs";

export interface Customer {
  id: string;
  name: string;
  company?: string;
  phone: string;
  email: string;
  address: string;
  notes?: string;
  createdAt: string;
}

export interface LineItem {
  id: string;
  type: "labor" | "material" | "service";
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  usualPrice?: boolean;
  /** list: a saved price. settings: the day rate or hourly rate from Settings. */
  rateSource?: "list" | "settings";
}

/** One stage payment: a share of the quote total, and when it is due. */
export interface StagePayment {
  label: string;
  percent: number;
  due: string;
}

export interface QuoteOption {
  id: string;
  label: string;
  items: LineItem[];
  subtotal: number;
  vat: number;
  total: number;
  deposit: number;
  /** What this price includes, or what changes from the price below. Absent on older quotes. */
  changes?: string[];
  /** Better and Premium: each upgrade and what it adds (amountShown includes VAT when VAT is charged). Absent on older quotes. */
  upgrades?: { text: string; amount: number; amountShown: number }[];
}

/** A frozen copy of the quote a customer accepted. */
export interface QuoteAcceptance {
  version: number;
  title: string;
  notes: string;
  items: LineItem[];
  subtotal: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  depositPercent: number;
  deposit: number;
  depositCovers?: string;
  /** What the price does not cover. Optional. */
  notIncluded?: string;
  /** What the price assumes, e.g. boards sound. Optional. */
  priceAssumes?: string;
  stagePayments: StagePayment[];
  selectedOptionId?: string;
  selectedOptionLabel?: string;
  acceptedSignatureName: string;
  acceptedAt: string;
  startWithinCancellation?: boolean;
  quoteCreatedAt?: string;
}

export interface Quote {
  id: string;
  token: string;
  customerId?: string;
  clientName: string;
  clientCompany?: string;
  clientAddress: string;
  clientPhone?: string;
  clientEmail?: string;
  title: string;
  notes: string;
  photos?: string[];
  items: LineItem[];
  subtotal: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  depositPercent: number;
  deposit: number;
  /** What the deposit pays for. Absent until the trade writes it. */
  depositCovers?: string;
  /** What the price does not cover. Optional. */
  notIncluded?: string;
  /** What the price assumes, e.g. boards sound. Optional. */
  priceAssumes?: string;
  /** Stage payments. Absent, or empty, means the balance is due on completion. */
  stagePayments?: StagePayment[];
  status: "Draft" | "Sent" | "Viewed" | "Accepted" | "Rejected" | "Expired";
  viewedAt?: string;
  viewCount?: number;
  firstViewedAt?: string;
  lastViewedAt?: string;
  sentAt?: string;
  reminderAfterDays?: number;
  /** Days this quote's prices hold. Copied from Settings when the quote is first saved. Missing on older quotes. */
  validityDays?: number;
  options?: QuoteOption[];
  selectedOptionId?: string;
  acceptedSignatureName?: string;
  acceptedAt?: string;
  /** Missing on older quotes. Those count as version 1. */
  version?: number;
  /** Frozen acceptances. The latest one is what the customer agreed. */
  acceptedVersions?: QuoteAcceptance[];
  /** Whether the customer asked for work to start inside the 14-day cancellation period. */
  startWithinCancellation?: boolean;
  rejectedReason?: string;
  rejectedAt?: string;
  createdAt: string;
}

export interface Job {
  id: string;
  customerId: string;
  title: string;
  address: string;
  status: "Quoted" | "Scheduled" | "In Progress" | "Completed" | "Invoiced";
  notes?: string;
  quoteId?: string;
  /** Rebooking reminder due date (YYYY-MM-DD, London). Absent means no reminder. */
  rebookDue?: string;
  /** Months between visits, used to set the next reminder after a rebook. */
  rebookMonths?: number;
  createdAt: string;
}

export type StoredInvoiceStatus = "Draft" | "Sent" | "Paid";

export interface Invoice {
  id: string;
  number: string;
  token: string;
  quoteId?: string;
  jobId?: string;
  customerId?: string;
  optionId?: string;
  optionLabel?: string;
  title: string;
  notes?: string;
  clientName: string;
  clientCompany?: string;
  clientAddress: string;
  clientEmail?: string;
  clientPhone?: string;
  items: LineItem[];
  subtotal: number;
  vatEnabled: boolean;
  vat: number;
  total: number;
  depositPaid: number;
  balanceDue: number;
  status: StoredInvoiceStatus;
  issueDate: string;
  dueDate: string;
  paidAt?: string;
  createdAt: string;
  companyName?: string;
  tradingName?: string;
  ownerName?: string;
  businessPhone?: string;
  businessEmail?: string;
  businessAddress?: string;
  vatNumber?: string;
  bankName?: string;
  bankSortCode?: string;
  bankAccountNumber?: string;
  logoUrl?: string;
  accreditations?: string[];
  termsAndConditions?: string;
}

export interface SavedQuoteTemplate {
  id: string;
  name: string;
  title: string;
  notes: string;
  items: LineItem[];
  vatEnabled: boolean;
  createdAt: string;
}

export interface BusinessProfile {
  companyName: string;
  tradingName?: string;
  ownerName: string;
  phone: string;
  email: string;
  website?: string;
  address: string;
  trade: string;
  vatRegistered: boolean;
  vatNumber?: string;
  bankName?: string;
  bankSortCode?: string;
  bankAccountNumber?: string;
  accreditations: string[];
  defaultDepositPercent: number;
  /** Optional wording copied onto a new quote. Blank until set in Settings. */
  defaultDepositCovers?: string;
  paymentTermsDays: number;
  quoteValidityDays: number;
  termsAndConditions?: string;
  logoUrl?: string;
  /** The trade's Google review link (https://g.page/r/… or a Google Maps review link). */
  googleReviewUrl?: string;
}

/** Example company used only when someone asks to see a sample. Not a real account. */
export const SAMPLE_BUSINESS_PROFILE: BusinessProfile = {
  companyName: "Premier Trade Services",
  tradingName: "",
  ownerName: "Alex Morgan",
  phone: "+44 7700 900345",
  email: "quotes@premiertrade.co.uk",
  website: "www.premiertrade.co.uk",
  address: "Unit 4, Trade Enterprise Park, Bristol, BS2 8QJ",
  trade: "General Building & Renovation",
  vatRegistered: false,
  vatNumber: "",
  bankName: "",
  bankSortCode: "",
  bankAccountNumber: "",
  accreditations: [],
  defaultDepositPercent: 20,
  defaultDepositCovers: "",
  paymentTermsDays: 7,
  quoteValidityDays: 30,
  termsAndConditions:
    `1. All materials remain property of the contractor until paid in full.\n2. Workmanship guaranteed for 12 months from completion date.\n3. Deposit required before procurement of materials.\n4. ${CANCELLATION_TERMS}`,
  logoUrl: "",
};

/** Blank start. A new tradesperson has no made-up company name until they set one. */
export const DEFAULT_BUSINESS_PROFILE: BusinessProfile = {
  ...SAMPLE_BUSINESS_PROFILE,
  companyName: "",
  tradingName: "",
  ownerName: "",
  phone: "",
  email: "",
  website: "",
  address: "",
  vatNumber: "",
  bankName: "",
  bankSortCode: "",
  bankAccountNumber: "",
  accreditations: [],
  logoUrl: "",
};

const PROFILE_KEY = "builderbot_business_profile";


type OnlineKind = "customer" | "job" | "invoice" | "template";

/**
 * Saves the online copy in the background. The record is already on this
 * device. After a few tries a failure goes to Sentry (a short code only, no
 * customer details) and the "not saved online" notice is shown.
 */
function saveOnline(kind: OnlineKind, attempt: () => Promise<CloudSyncResult>): void {
  void saveOnlineWithRetry(attempt, {
    onFailed: ({ code, attempts }) => {
      Sentry.captureMessage(`Online save failed for a ${kind}`, {
        level: "warning",
        tags: { area: "cloud-sync", kind, code },
        extra: { attempts },
      });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(CLOUD_SAVE_FAILED_EVENT, { detail: { kind } }));
      }
    },
  });
}

export function getBusinessProfile(): BusinessProfile {
  if (typeof window === "undefined") return DEFAULT_BUSINESS_PROFILE;
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_BUSINESS_PROFILE;
    return { ...DEFAULT_BUSINESS_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_BUSINESS_PROFILE;
  }
}

export type { ProfileCloudResult };

export async function saveBusinessProfile(profile: BusinessProfile): Promise<ProfileCloudResult> {
  const result = await syncProfileToCloud(profile, rateColumnsFromMemory(getSavedPricingMemory()));
  if (!result.ok) return result;
  if (typeof window !== "undefined") {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  return result;
}

// Quote DNA & Personal Pricing Memory
export interface PricingMemory {
  laborDayRate: number; // e.g. £280/day
  laborHourlyRate: number; // e.g. £50/hr
  preferredMarkupPercent: number; // e.g. 20%
  /** Optional visit charge in pounds. 0 means none. Not added to a quote until the trade taps it. */
  callOutFee?: number;
  /** True once the day or hourly rate was chosen in the calculator or Settings. */
  ratesSetByHand?: boolean;
  totalQuotesLearned?: number;
  updatedAt?: string;
}

export const DEFAULT_PRICING_MEMORY: PricingMemory = {
  laborDayRate: 280,
  laborHourlyRate: 50,
  preferredMarkupPercent: 20,
  callOutFee: 0,
  totalQuotesLearned: 0,
  updatedAt: "2026-10-18T12:00:00Z",
};

const PRICING_MEMORY_KEY = "trademate_pricing_memory_v1";

export function getPricingMemory(): PricingMemory {
  if (typeof window === "undefined") return DEFAULT_PRICING_MEMORY;
  try {
    const raw = localStorage.getItem(PRICING_MEMORY_KEY);
    if (!raw) return DEFAULT_PRICING_MEMORY;
    return { ...DEFAULT_PRICING_MEMORY, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PRICING_MEMORY;
  }
}

/** The rates this browser saved, or null when it has never saved any. */
export function getSavedPricingMemory(): PricingMemory | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PRICING_MEMORY_KEY);
    if (!raw) return null;
    return { ...DEFAULT_PRICING_MEMORY, ...JSON.parse(raw) };
  } catch {
    return null;
  }
}

export function savePricingMemory(
  memory: PricingMemory,
  options: { fromAccount?: boolean } = {}
): PricingMemory {
  if (typeof window !== "undefined") {
    // A changed rate gets the time it changed, so the newest choice wins across phones.
    // Rates that just came from the account keep the account's time.
    const before = getSavedPricingMemory();
    const rateChanged =
      !before ||
      before.laborDayRate !== memory.laborDayRate ||
      before.laborHourlyRate !== memory.laborHourlyRate ||
      before.preferredMarkupPercent !== memory.preferredMarkupPercent ||
      (before.callOutFee || 0) !== (memory.callOutFee || 0);
    if (rateChanged && memory.ratesSetByHand && !options.fromAccount) {
      memory = { ...memory, updatedAt: new Date().toISOString() };
    } else if (!options.fromAccount && before?.updatedAt && Date.parse(before.updatedAt) > Date.parse(memory.updatedAt || "")) {
      // Same rates saved again from an older copy (a repeated React update): keep the newer time.
      memory = { ...memory, updatedAt: before.updatedAt };
    }
    localStorage.setItem(PRICING_MEMORY_KEY, JSON.stringify(memory));
    window.dispatchEvent(new Event("trademate_pricing_memory_updated"));
  }
  return memory;
}

export function learnPricingFromQuote(items: LineItem[]): PricingMemory {
  const current = getPricingMemory();
  const laborItems = items.filter(
    (it) => it.type === "labor" && it.rate > 0 && !isSettingsCallOutLine(it)
  );
  if (laborItems.length === 0) return current;

  const hourlyItems = laborItems.filter((it) => it.unit === "hrs" || it.rate <= 120);
  const dayItems = laborItems.filter((it) => it.unit === "days" || it.rate > 150);

  let newHourly = current.laborHourlyRate;
  let newDay = current.laborDayRate;

  if (hourlyItems.length > 0) {
    const avgHourly = hourlyItems.reduce((acc, it) => acc + it.rate, 0) / hourlyItems.length;
    newHourly = roundMoney(current.laborHourlyRate * 0.7 + avgHourly * 0.3);
  }

  if (dayItems.length > 0) {
    const avgDay = dayItems.reduce((acc, it) => acc + it.rate, 0) / dayItems.length;
    newDay = roundMoney(current.laborDayRate * 0.7 + avgDay * 0.3);
  } else if (newHourly) {
    newDay = roundMoney(newHourly * 8);
  }

  const updated: PricingMemory = keepChosenRates(current, {
    ...current,
    laborHourlyRate: newHourly,
    laborDayRate: newDay,
    totalQuotesLearned: (current.totalQuotesLearned || 0) + 1,
    updatedAt: new Date().toISOString(),
  });

  savePricingMemory(updated);
  return updated;
}

import { isSettingsCallOutLine } from "./call-out.mjs";
import { keepChosenRates } from "./price-memory.mjs";
import {
  roundMoney,
  recalculateQuoteTotals,
  validateStatusTransition,
  generateToken,
  calculateQuoteExpiry,
  clampValidityDays,
  effectiveValidityDays,
  newQuoteId,
  reassignQuoteReferences,
} from "./quote-rules.mjs";
import {
  buildInvoiceFromQuote,
  invoiceTotals,
  newInvoiceId,
  newInvoiceToken,
  normalizeStoredInvoice,
  nextInvoiceNumber,
  todayIso,
} from "./invoice-rules.mjs";
import { normalizeStoredTemplate, templateFromQuote } from "./quote-template-rules.mjs";

export {
  roundMoney,
  recalculateQuoteTotals,
  validateStatusTransition,
  generateToken,
  calculateQuoteExpiry,
};

const DEFAULT_CUSTOMERS: Customer[] = [
  {
    id: "cust-1",
    name: "Sarah Jenkins",
    company: "Private Homeowner",
    phone: "+44 7911 123456",
    email: "sarah.jenkins@example.com",
    address: "24 Orchard Way, Bristol, BS8 4EJ",
    notes: "Requires advance notice for site access (has two dogs). Prefers morning visits.",
    createdAt: "2026-10-10",
  },
  {
    id: "cust-2",
    name: "David Miller",
    company: "Miller Property Investments",
    phone: "+44 7700 900123",
    email: "david.m@millerprop.co.uk",
    address: "12 Meadow Lane, Bath, BA1 5TT",
    notes: "Manages 4 rental properties. Always pays deposits same-day.",
    createdAt: "2026-10-12",
  },
  {
    id: "cust-3",
    name: "Oakfield Management Ltd",
    company: "Commercial Property",
    phone: "+44 7820 445566",
    email: "estates@oakfield.co.uk",
    address: "Suite 4, Oakfield Business Park, Bristol, BS1 2AB",
    notes: "Requires formal VAT invoices and Gas Safe / NICEIC compliance sheets.",
    createdAt: "2026-10-14",
  },
];

const DEFAULT_QUOTES: Quote[] = [
  {
    id: "BB-1042",
    token: "q_demo_bathroom_link",
    customerId: "cust-1",
    clientName: "Sarah Jenkins",
    clientCompany: "Private Homeowner",
    clientAddress: "24 Orchard Way, Bristol, BS8 4EJ",
    clientPhone: "+44 7911 123456",
    clientEmail: "sarah.jenkins@example.com",
    title: "En-suite Bathroom Renovation & Radiator Upgrade",
    notes:
      "Strip out old shower suite. Supply and install thermostatic bar shower, 1200x500mm heated towel rail, low-profile resin tray, vanity basin, pipework rerouting, testing, and licensed trade waste disposal.",
    photos: [
      "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='600' height='450' viewBox='0 0 600 450'><rect width='600' height='450' fill='%23f1f5f9'/><rect x='20' y='20' width='560' height='410' rx='16' fill='%23e2e8f0'/><path d='M80 350 L220 180 L340 290 L440 160 L520 350 Z' fill='%2394a3b8'/><circle cx='440' cy='100' r='32' fill='%23f59e0b'/><text x='300' y='390' font-family='sans-serif' font-size='18' font-weight='bold' text-anchor='middle' fill='%231e293b'>Site Reference Photo: Existing Shower Area</text></svg>",
    ],
    items: [
      {
        id: "1",
        type: "material",
        description: "Thermostatic Bar Shower Kit & Riser Rail",
        quantity: 1,
        unit: "unit",
        rate: 245.0,
      },
      {
        id: "2",
        type: "material",
        description: "Chrome Heated Towel Rail (1200x500mm) + Angled Valves",
        quantity: 1,
        unit: "unit",
        rate: 165.0,
      },
      {
        id: "3",
        type: "material",
        description: "Low Profile Stone Resin Shower Tray (1200x800mm)",
        quantity: 1,
        unit: "unit",
        rate: 195.0,
      },
      {
        id: "4",
        type: "labor",
        description: "Certified plumbing labour, waste routing and pressure testing",
        quantity: 16,
        unit: "hrs",
        rate: 55.0,
      },
      {
        id: "5",
        type: "service",
        description: "Old suite rip-out & licensed trade waste disposal",
        quantity: 1,
        unit: "job",
        rate: 180.0,
      },
    ],
    subtotal: 1665.0,
    vatEnabled: true,
    vat: 333.0,
    total: 1998.0,
    depositPercent: 20,
    deposit: 399.6,
    status: "Sent",
    createdAt: "2026-10-16",
  },
  {
    id: "BB-1041",
    token: "q_demo_electrical",
    customerId: "cust-2",
    clientName: "David Miller",
    clientCompany: "Miller Property Investments",
    clientAddress: "12 Meadow Lane, Bath, BA1 5TT",
    clientPhone: "+44 7700 900123",
    clientEmail: "david.m@millerprop.co.uk",
    title: "Full Consumer Unit Upgrade & 8 Downlights",
    notes:
      "Supply and fit 10-way dual RCD consumer unit, replace 8 kitchen downlights with fire-rated LEDs, full circuit testing and issue an Electrical Installation Certificate (EIC).",
    items: [
      {
        id: "1",
        type: "material",
        description: "10-Way Dual RCD Metal Consumer Unit + RCBOs",
        quantity: 1,
        unit: "unit",
        rate: 280.0,
      },
      {
        id: "2",
        type: "material",
        description: "Fire-rated IP65 Warm White LED Downlights",
        quantity: 8,
        unit: "units",
        rate: 26.0,
      },
      {
        id: "3",
        type: "labor",
        description: "Consumer unit replacement, circuit testing and an Electrical Installation Certificate (EIC)",
        quantity: 8,
        unit: "hrs",
        rate: 60.0,
      },
    ],
    subtotal: 968.0,
    vatEnabled: true,
    vat: 193.6,
    total: 1161.6,
    depositPercent: 20,
    deposit: 232.32,
    status: "Accepted",
    acceptedSignatureName: "David Miller",
    acceptedAt: "2026-10-15T14:30:00Z",
    createdAt: "2026-10-15",
  },
  {
    id: "BB-1040",
    token: "q_demo_boiler_link",
    customerId: "cust-3",
    clientName: "Oakfield Management Ltd",
    clientCompany: "Commercial Property",
    clientAddress: "Suite 4, Oakfield Business Park, Bristol, BS1 2AB",
    clientPhone: "+44 7820 445566",
    clientEmail: "estates@oakfield.co.uk",
    title: "Commercial Combi Boiler Plant Inspection & Flush",
    notes:
      "Annual safety inspection on plant room boiler, chemical powerflush of commercial heating loop, test all motorized zone valves, and issue CP12 certificate.",
    items: [
      {
        id: "1",
        type: "material",
        description: "Commercial system chemical inhibitor & cleaner packs",
        quantity: 4,
        unit: "bottles",
        rate: 45.0,
      },
      {
        id: "2",
        type: "labor",
        description: "Commercial technician inspection & heating flush",
        quantity: 14,
        unit: "hrs",
        rate: 65.0,
      },
      {
        id: "3",
        type: "service",
        description: "Safety Inspection Certificate & emissions compliance sign-off",
        quantity: 1,
        unit: "cert",
        rate: 95.0,
      },
    ],
    subtotal: 1185.0,
    vatEnabled: true,
    vat: 237.0,
    total: 1422.0,
    depositPercent: 25,
    deposit: 355.5,
    status: "Draft",
    createdAt: "2026-10-14",
  },
];

export const DEFAULT_JOBS: Job[] = [
  {
    id: "job-101",
    customerId: "cust-1",
    title: "Master Ensuite Bathroom Renovation",
    address: "24 Orchard Way, Bristol, BS8 4EJ",
    status: "In Progress",
    notes: "Site survey completed. Customer requested walk-in shower tray instead of bathtub. Access code 4812.",
    quoteId: "BB-1042",
    createdAt: "2026-10-10",
  },
  {
    id: "job-102",
    customerId: "cust-2",
    title: "Full Consumer Unit Upgrade & 8 Downlights",
    address: "12 Meadow Lane, Bath, BA1 5TT",
    status: "Scheduled",
    notes: "Consumer unit and downlights from the accepted quote. Installation scheduled for Monday 8:00 AM.",
    quoteId: "BB-1041",
    createdAt: "2026-10-12",
  },
  {
    id: "job-103",
    customerId: "cust-3",
    title: "Commercial Heating Plant Safety Inspection & Power Flush",
    address: "Suite 4, Oakfield Business Park, Bristol, BS1 2AB",
    status: "Quoted",
    notes: "Requires out-of-hours technician access certificate.",
    quoteId: "BB-1040",
    createdAt: "2026-10-14",
  },
];

export const DEFAULT_INVOICES: Invoice[] = [
  {
    id: "INV-1042",
    quoteId: "BB-1042",
    jobId: "job-101",
    customerId: "cust-1",
    title: "Master Ensuite Bathroom Renovation — Initial Deposit",
    clientName: "Sarah Jenkins",
    clientAddress: "24 Orchard Way, Bristol, BS8 4EJ",
    clientEmail: "sarah.jenkins@example.com",
    clientPhone: "+44 7911 123456",
    items: [
      {
        id: "1",
        type: "service",
        description: "Ensuite refurbishment procurement & initial deposit payment",
        quantity: 1,
        unit: "stage",
        rate: 745.0,
      },
    ],
    subtotal: 745.0,
    vatEnabled: true,
    vat: 149.0,
    total: 894.0,
    depositPaid: 894.0,
    balanceDue: 0.0,
    status: "Paid",
    issueDate: "2026-10-15",
    dueDate: "2026-10-17",
    paidAt: "2026-10-15T14:30:00Z",
    createdAt: "2026-10-15",
    number: "INV-1042",
    token: "i_demo1042invoice01",
    notes: "",
    companyName: "",
    bankName: "",
    bankSortCode: "",
    bankAccountNumber: "",
  },
];

const CUSTOMERS_KEY = "builderbot_customers_v1";
const QUOTES_KEY = "builderbot_quotes_v1";
const JOBS_KEY = "builderbot_jobs_v1";
const INVOICES_KEY = "builderbot_invoices_v1";
const TEMPLATES_KEY = "builderbot_quote_templates_v1";

function readStoredList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

// Customers Repository
export function getCustomers(): Customer[] {
  return readStoredList<Customer>(CUSTOMERS_KEY);
}

export function saveCustomer(customer: Omit<Customer, "id" | "createdAt"> & { id?: string }): Customer {
  const current = getCustomers();
  let saved: Customer;

  if (customer.id) {
    saved = {
      ...(customer as Customer),
      createdAt: (customer as Customer).createdAt || todayInLondon(),
    };
    const updated = current.map((c) => (c.id === customer.id ? saved : c));
    if (typeof window !== "undefined") {
      localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  } else {
    saved = {
      ...customer,
      id: newRecordId("cust-"),
      createdAt: todayInLondon(),
    };
    const updated = [saved, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  }

  saveOnline("customer", () => syncCustomerToCloud(saved));
  return saved;
}

export function deleteCustomer(id: string): void {
  const current = getCustomers().filter((c) => c.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  deleteCloudCustomer(id).catch(() => {});
}

export function getCustomerById(id: string): Customer | undefined {
  return getCustomers().find((c) => c.id === id);
}

// Quotes Repository
export function getQuotes(): Quote[] {
  return readStoredList<Quote>(QUOTES_KEY);
}

export function getQuoteById(idOrToken: string): Quote | undefined {
  if (!idOrToken) return undefined;
  const quotes = getQuotes();
  const lower = idOrToken.toLowerCase();
  return quotes.find((q) => q.id.toLowerCase() === lower || q.token.toLowerCase() === lower);
}

/**
 * The online row had to use a different id because BB-1041 already belonged to
 * someone else. Local quotes, jobs, and invoices follow that id. The customer
 * link token is left as it was.
 */
export function reassignStoredQuoteId(fromId: string, toId: string): Quote | undefined {
  if (!fromId || !toId || fromId === toId) return getQuoteById(fromId || toId);
  const next = reassignQuoteReferences(
    {
      quotes: readStoredList<Quote>(QUOTES_KEY),
      jobs: readStoredList<Job>(JOBS_KEY),
      invoices: readStoredList<Invoice>(INVOICES_KEY),
    },
    fromId,
    toId
  );
  if (typeof window !== "undefined") {
    localStorage.setItem(QUOTES_KEY, JSON.stringify(next.quotes));
    localStorage.setItem(JOBS_KEY, JSON.stringify(next.jobs));
    localStorage.setItem(INVOICES_KEY, JSON.stringify(next.invoices));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  return next.quotes.find((quote) => quote.id === toId) as Quote | undefined;
}

export function saveQuote(
  quote: Omit<Quote, "id" | "token" | "createdAt"> & { id?: string; token?: string; createdAt?: string }
): Quote {
  const current = getQuotes();
  let saved: Quote;

  // Round currency to pence
  const subtotal = roundMoney(quote.subtotal);
  const vat = roundMoney(quote.vat);
  const total = roundMoney(quote.total);
  const deposit = roundMoney(quote.deposit);
  const payment = paymentFieldsForSave(quote);
  // Each quote keeps its own validity, so changing Settings later does not move old quotes.
  const validityDays =
    clampValidityDays(quote.validityDays) ?? effectiveValidityDays(null, getBusinessProfile().quoteValidityDays);

  if (quote.id) {
    const existing = current.find((q) => q.id === quote.id);
    // An accepted quote stays as the customer agreed it. A new version is the way to change it.
    if (existing && !lockedSaveAllowed(existing, quote)) {
      return existing;
    }
    const version = quote.version !== undefined ? quoteVersion(quote) : quoteVersion(existing);
    const acceptedVersions =
      quote.acceptedVersions !== undefined
        ? cleanSnapshots(quote.acceptedVersions)
        : cleanSnapshots(existing?.acceptedVersions);
    const startWithinCancellation = Object.prototype.hasOwnProperty.call(quote, "startWithinCancellation")
      ? cleanStartWithin(quote.startWithinCancellation)
      : cleanStartWithin(existing?.startWithinCancellation);
    // Updating existing quote
    saved = {
      ...quote,
      id: quote.id,
      token: quote.token || generateToken(),
      subtotal,
      vat,
      total,
      deposit,
      depositCovers: payment.depositCovers,
      notIncluded: cleanScopeNote(quote.notIncluded) || undefined,
      priceAssumes: cleanScopeNote(quote.priceAssumes) || undefined,
      stagePayments: payment.stagePayments.length ? payment.stagePayments : undefined,
      validityDays,
      version,
      acceptedVersions: acceptedVersions.length ? acceptedVersions : undefined,
      startWithinCancellation,
      createdAt: quote.createdAt || existing?.createdAt || todayInLondon(),
    };
    const updated = current.map((q) => (q.id === quote.id ? saved : q));
    if (typeof window !== "undefined") {
      localStorage.setItem(QUOTES_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  } else {
    // A random ref, so two accounts cannot both be given BB-1041.
    const used = new Set(current.map((q) => q.id));
    let nextId = newQuoteId();
    for (let attempt = 0; used.has(nextId) && attempt < 5; attempt += 1) {
      nextId = newQuoteId();
    }

    saved = {
      ...quote,
      id: nextId,
      token: quote.token || generateToken(),
      subtotal,
      vat,
      total,
      deposit,
      depositCovers: payment.depositCovers,
      notIncluded: cleanScopeNote(quote.notIncluded) || undefined,
      priceAssumes: cleanScopeNote(quote.priceAssumes) || undefined,
      stagePayments: payment.stagePayments.length ? payment.stagePayments : undefined,
      validityDays,
      createdAt: todayInLondon(),
    };
    const updated = [saved, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(QUOTES_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  }

  try {
    learnPricingFromQuote(saved.items);
  } catch {}

  return saved;
}

export function updateQuoteStatus(
  idOrToken: string,
  status: Quote["status"],
  metadata?: { signatureName?: string; reason?: string }
): Quote | undefined {
  const current = getQuotes();
  let target: Quote | undefined;

  const lower = idOrToken.toLowerCase();
  const now = new Date().toISOString();

  if (status === "Accepted" || status === "Rejected" || status === "Viewed") {
    const existing = current.find(
      (q) => q.id.toLowerCase() === lower || q.token.toLowerCase() === lower
    );
    if (!existing) return undefined;
    const profile = getBusinessProfile();
    const expiry = calculateQuoteExpiry(
      existing.createdAt,
      effectiveValidityDays(existing, profile.quoteValidityDays)
    );
    const check = validateStatusTransition(
      existing.status,
      status,
      existing.status === "Expired" || expiry.isExpired
    );
    if (!check.allowed) return undefined;
  }

  const updated = current.map((q) => {
    if (q.id.toLowerCase() === lower || q.token.toLowerCase() === lower) {
      target = {
        ...q,
        status,
        ...(status === "Viewed" ? { viewedAt: q.viewedAt || now } : {}),
        ...(status === "Accepted" && metadata?.signatureName
          ? { acceptedSignatureName: metadata.signatureName, acceptedAt: now }
          : {}),
        ...(status === "Rejected" && metadata?.reason
          ? { rejectedReason: metadata.reason, rejectedAt: now }
          : {}),
      };
      return target;
    }
    return q;
  });

  if (typeof window !== "undefined" && target) {
    localStorage.setItem(QUOTES_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }

  updateCloudQuoteStatus(idOrToken, status, metadata).catch(() => {});
  return target;
}

export function markQuoteViewed(idOrToken: string): Quote | undefined {
  const current = getQuotes();
  let target: Quote | undefined;

  const lower = idOrToken.toLowerCase();
  const now = new Date().toISOString();

  const updated = current.map((q) => {
    if (q.id.toLowerCase() === lower || q.token.toLowerCase() === lower) {
      if (q.status === "Sent") {
        target = {
          ...q,
          status: "Viewed",
          viewedAt: q.viewedAt || now,
        };
        return target;
      }
      target = q;
      return q;
    }
    return q;
  });

  if (typeof window !== "undefined" && target && target.status === "Viewed") {
    localStorage.setItem(QUOTES_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
    updateCloudQuoteStatus(idOrToken, "Viewed").catch(() => {});
  }

  return target;
}

export function deleteQuote(id: string): void {
  const current = getQuotes().filter((q) => q.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(QUOTES_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  deleteCloudQuote(id).catch(() => {});
}

// Jobs Repository
export function getJobs(): Job[] {
  return readStoredList<Job>(JOBS_KEY);
}

export function getJobById(id: string): Job | undefined {
  return getJobs().find((j) => j.id === id);
}

export function getJobsByCustomer(customerId: string): Job[] {
  return getJobs().filter((j) => j.customerId === customerId);
}

export function saveJob(job: Omit<Job, "id" | "createdAt"> & { id?: string; createdAt?: string }): Job {
  const current = getJobs();
  let saved: Job;

  if (job.id) {
    saved = {
      ...(job as Job),
      createdAt: (job as Job).createdAt || todayInLondon(),
    };
    const updated = current.map((j) => (j.id === job.id ? saved : j));
    if (typeof window !== "undefined") {
      localStorage.setItem(JOBS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  } else {
    saved = {
      ...job,
      id: newRecordId("job-"),
      createdAt: todayInLondon(),
    };
    const updated = [saved, ...current];
    if (typeof window !== "undefined") {
      localStorage.setItem(JOBS_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("builderbot_storage_updated"));
    }
  }

  saveOnline("job", () => syncJobToCloud(saved));
  return saved;
}

export function deleteJob(id: string): void {
  const current = getJobs().filter((j) => j.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(JOBS_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  deleteCloudJob(id).catch(() => {});
}

// Invoices Repository
export function getInvoices(): Invoice[] {
  return readStoredList<Invoice>(INVOICES_KEY).map((invoice) => normalizeStoredInvoice(invoice) as Invoice);
}

export function getInvoiceById(idOrToken: string): Invoice | undefined {
  if (!idOrToken) return undefined;
  const lower = idOrToken.toLowerCase();
  return getInvoices().find(
    (invoice) =>
      invoice.id.toLowerCase() === lower ||
      invoice.token.toLowerCase() === lower ||
      invoice.number.toLowerCase() === lower
  );
}

export function getInvoicesByCustomer(customerId: string): Invoice[] {
  return getInvoices().filter((invoice) => invoice.customerId === customerId);
}

export function saveInvoice(
  invoice: Omit<Invoice, "id" | "createdAt" | "number" | "token"> & {
    id?: string;
    createdAt?: string;
    number?: string;
    token?: string;
  }
): Invoice {
  const current = getInvoices();
  const today = todayInLondon();
  const existing = invoice.id ? current.find((row) => row.id === invoice.id) : undefined;
  const numbers = current.filter((row) => row.id !== invoice.id).flatMap((row) => [row.number, row.id]);
  const normalized = normalizeStoredInvoice({
    ...invoice,
    id: invoice.id || newInvoiceId(),
    number: invoice.number || existing?.number || nextInvoiceNumber(numbers),
    token: invoice.token || existing?.token || newInvoiceToken(),
    createdAt: invoice.createdAt || existing?.createdAt || today,
    issueDate: invoice.issueDate || existing?.issueDate || today,
  }) as Invoice;
  const figures = invoiceTotals(normalized.items, normalized.vatEnabled, normalized.status === "Paid" ? normalized.total : normalized.depositPaid);
  const saved: Invoice = {
    ...normalized,
    ...figures,
    depositPaid: normalized.status === "Paid" ? figures.total : figures.depositPaid,
    balanceDue: normalized.status === "Paid" ? 0 : figures.balanceDue,
    paidAt: normalized.status === "Paid" ? normalized.paidAt || new Date().toISOString() : undefined,
  };
  const updated = existing ? current.map((row) => (row.id === saved.id ? saved : row)) : [saved, ...current];
  if (typeof window !== "undefined") {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  saveOnline("invoice", () => syncInvoiceToCloud(saved));
  return saved;
}

// When the account already had this invoice's number, the cloud save took the
// next free one. Keep this phone's copy the same.
if (typeof window !== "undefined") {
  window.addEventListener(INVOICE_RENUMBERED_EVENT, (event) => {
    const detail = (event as CustomEvent<{ id?: string; number?: string }>).detail;
    if (!detail?.id || !detail.number) return;
    const current = getInvoices();
    if (!current.some((row) => row.id === detail.id && row.number !== detail.number)) return;
    const updated = current.map((row) => (row.id === detail.id ? { ...row, number: detail.number as string } : row));
    localStorage.setItem(INVOICES_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  });
}

export function deleteInvoice(id: string): void {
  const current = getInvoices().filter((i) => i.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  deleteCloudInvoice(id).catch(() => {});
}

/**
 * Invoices not yet paid that were made before the bank details were in
 * Settings take them now, so the customer's link stops saying "to follow".
 * An invoice that already has an account number is never changed.
 */
export function fillInvoicePaymentDetails(): number {
  const profile = getBusinessProfile();
  const waiting = getInvoices().filter((invoice) => needsPaymentDetails(invoice, profile));
  for (const invoice of waiting) saveInvoice(withPaymentDetails(invoice, profile) as Invoice);
  return waiting.length;
}

// 1-Tap Convert Quote to Invoice. One invoice per quote. Payment is marked by hand.
export function convertQuoteToInvoice(quote: Quote, depositOnly: boolean = false): Invoice {
  const currentInvoices = getInvoices();
  const existing = currentInvoices.find((invoice) => invoice.quoteId === quote.id);
  if (existing) return existing;

  const built = buildInvoiceFromQuote({
    quote,
    profile: getBusinessProfile(),
    existingNumbers: currentInvoices.flatMap((invoice) => [invoice.number, invoice.id]),
    today: todayIso(),
    id: newInvoiceId(),
    token: newInvoiceToken(),
    depositOnly,
  });
  if (!built.ok) {
    throw new Error(built.error);
  }
  return saveInvoice(built.invoice as Invoice);
}

export function getQuoteTemplates(): SavedQuoteTemplate[] {
  return readStoredList<SavedQuoteTemplate>(TEMPLATES_KEY).map(
    (template) => normalizeStoredTemplate(template) as SavedQuoteTemplate
  );
}

export function saveQuoteTemplate(
  template: Omit<SavedQuoteTemplate, "id" | "createdAt"> & { id?: string; createdAt?: string }
): SavedQuoteTemplate {
  const current = getQuoteTemplates();
  const today = todayInLondon();
  const saved = normalizeStoredTemplate({
    ...template,
    id: template.id || newRecordId("tpl_"),
    createdAt: template.createdAt || today,
  }) as SavedQuoteTemplate;
  const updated = current.some((row) => row.id === saved.id)
    ? current.map((row) => (row.id === saved.id ? saved : row))
    : [saved, ...current];
  if (typeof window !== "undefined") {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  saveOnline("template", () => syncQuoteTemplateToCloud(saved));
  return saved;
}

export function deleteQuoteTemplate(id: string): void {
  const current = getQuoteTemplates().filter((template) => template.id !== id);
  if (typeof window !== "undefined") {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(current));
    window.dispatchEvent(new Event("builderbot_storage_updated"));
  }
  deleteCloudQuoteTemplate(id).catch(() => {});
}

export { templateFromQuote };

// Cloud Hydration & Cache Synchronization
export function hydrateLocalCache(data: {
  profile?: BusinessProfile | null;
  customers?: Customer[] | null;
  quotes?: Quote[] | null;
  jobs?: Job[] | null;
  invoices?: Invoice[] | null;
  templates?: SavedQuoteTemplate[] | null;
}): void {
  if (typeof window === "undefined") return;
  if (data.profile) {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(data.profile));
  }
  const lists = cloudListsToStore(data);
  if (lists.customers) {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(lists.customers));
  }
  if (lists.quotes) {
    const merged = mergeCloudQuotes(getQuotes(), lists.quotes);
    localStorage.setItem(QUOTES_KEY, JSON.stringify(merged));
  }
  if (lists.jobs) {
    localStorage.setItem(JOBS_KEY, JSON.stringify(lists.jobs));
  }
  if (lists.invoices) {
    localStorage.setItem(INVOICES_KEY, JSON.stringify(lists.invoices));
  }
  if (lists.templates) {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(lists.templates));
  }
  localStorage.setItem("builderbot_data_source", "cloud");
  window.dispatchEvent(new Event("builderbot_storage_updated"));
}

export function loadDemoSampleData(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(DEFAULT_CUSTOMERS));
  localStorage.setItem(QUOTES_KEY, JSON.stringify(DEFAULT_QUOTES));
  localStorage.setItem(JOBS_KEY, JSON.stringify(DEFAULT_JOBS));
  localStorage.setItem(INVOICES_KEY, JSON.stringify(DEFAULT_INVOICES));
  localStorage.setItem(PROFILE_KEY, JSON.stringify(SAMPLE_BUSINESS_PROFILE));
  localStorage.setItem("builderbot_data_source", "demo");
  window.dispatchEvent(new Event("builderbot_storage_updated"));
}

export function clearLocalData(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CUSTOMERS_KEY, JSON.stringify([]));
  localStorage.setItem(QUOTES_KEY, JSON.stringify([]));
  localStorage.setItem(JOBS_KEY, JSON.stringify([]));
  localStorage.setItem(INVOICES_KEY, JSON.stringify([]));
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify([]));
  localStorage.removeItem("builderbot_data_source");
  clearWorkingDraft(localStorage);
  localStorage.removeItem(GUEST_DEMO_STORAGE_KEY);
  window.dispatchEvent(new Event("builderbot_storage_updated"));
}

/** "Show me an example" was tapped and nothing real has been added yet. */
function onlyExamples(quotes: Quote[]): boolean {
  return quotes.length > 0 && quotes.every((quote) => isDemoRecord(quote));
}

// Computed Dashboard Metrics
export function getDashboardMetrics() {
  const everyQuote = getQuotes();
  const examplesOnly = onlyExamples(everyQuote);
  const quotes = withoutDemo(everyQuote, examplesOnly);
  const validity = getBusinessProfile().quoteValidityDays;
  const win = winFigures(quotes, new Date(), validity);

  const sentQuotes = quotes.filter((q) => q.status === "Sent");
  const viewedQuotes = quotes.filter((q) => q.status === "Viewed");
  const acceptedQuotes = quotes.filter((q) => q.status === "Accepted");
  const rejectedQuotes = quotes.filter((q) => q.status === "Rejected");
  const draftQuotes = quotes.filter((q) => q.status === "Draft");

  const totalPendingValue = roundMoney(
    quotes.filter((q) => q.status === "Sent" || q.status === "Viewed").reduce((acc, q) => acc + q.total, 0)
  );
  const totalDraftValue = roundMoney(draftQuotes.reduce((acc, q) => acc + q.total, 0));


  return {
    totalQuotesCount: quotes.length,
    sentQuotesCount: sentQuotes.length,
    viewedQuotesCount: viewedQuotes.length,
    activePipelineCount: sentQuotes.length + viewedQuotes.length,
    acceptedQuotesCount: acceptedQuotes.length,
    rejectedQuotesCount: rejectedQuotes.length,
    draftQuotesCount: draftQuotes.length,
    totalAcceptedValue: win.wonTotal,
    totalPendingValue,
    totalDraftValue,
    winRate: win.winRate,
    decidedQuotesCount: win.decided,
    examplesOnly,
    recentQuotes: everyQuote.slice(0, 8),
  };
}

export interface ActivityItem {
  id: string;
  type: "quote_accepted" | "quote_viewed" | "quote_sent" | "quote_rejected" | "customer_created";
  title: string;
  description: string;
  timestamp: string;
  relativeTime: string;
  link?: string;
}

export function getCustomerQuotes(customerIdOrName: string): Quote[] {
  const customers = getCustomers();
  const wanted = customers.some((c) => c.id === customerIdOrName)
    ? customerIdOrName
    : quoteCustomerId({ clientName: customerIdOrName }, customers);
  return getQuotes().filter((q) => wanted !== "" && quoteCustomerId(q, customers) === wanted);
}

export function getCustomerMetrics(customerIdOrName: string) {
  const quotes = getCustomerQuotes(customerIdOrName);
  const win = winFigures(quotes, new Date(), getBusinessProfile().quoteValidityDays);
  const pending = quotes.filter((q) => q.status === "Sent" || q.status === "Viewed");
  const totalBilled = roundMoney(quotes.reduce((acc, q) => acc + q.total, 0));
  const totalPending = roundMoney(pending.reduce((acc, q) => acc + q.total, 0));

  return {
    totalQuotes: quotes.length,
    totalBilled,
    totalWon: win.wonTotal,
    totalPending,
    winRate: win.winRate,
    quotes,
  };
}

export function getRecentActivityFeed(): ActivityItem[] {
  const quotes = getQuotes();
  const customers = getCustomers();
  const activities: ActivityItem[] = [];

  for (const q of quotes) {
    if (q.acceptedAt) {
      activities.push({
        id: `${q.id}-accepted`,
        type: "quote_accepted",
        title: `Quote ${q.id} Accepted`,
        description: `${q.acceptedSignatureName || q.clientName} accepted £${q.total.toFixed(2)} (${q.title})`,
        timestamp: q.acceptedAt,
        relativeTime: formatRelativeTime(q.acceptedAt),
        link: `/q/${q.token || q.id}`,
      });
    }

    if (q.viewedAt) {
      activities.push({
        id: `${q.id}-viewed`,
        type: "quote_viewed",
        title: `Quote ${q.id} Viewed`,
        description: `${q.clientName} opened quote link (${q.title})`,
        timestamp: q.viewedAt,
        relativeTime: formatRelativeTime(q.viewedAt),
        link: `/q/${q.token || q.id}`,
      });
    }

    if (q.status === "Sent") {
      const sentTime = q.createdAt ? `${q.createdAt}T10:00:00Z` : new Date().toISOString();
      activities.push({
        id: `${q.id}-sent`,
        type: "quote_sent",
        title: `Quote ${q.id} Sent`,
        description: `Issued £${q.total.toFixed(2)} quote to ${q.clientName}`,
        timestamp: sentTime,
        relativeTime: formatRelativeTime(sentTime),
        link: `/q/${q.token || q.id}`,
      });
    }

    if (q.rejectedAt) {
      activities.push({
        id: `${q.id}-rejected`,
        type: "quote_rejected",
        title: `Quote ${q.id} Declined`,
        description: `${q.clientName} declined: ${q.rejectedReason || "No reason given"}`,
        timestamp: q.rejectedAt,
        relativeTime: formatRelativeTime(q.rejectedAt),
        link: `/q/${q.token || q.id}`,
      });
    }
  }

  for (const c of customers) {
    const custTime = c.createdAt ? `${c.createdAt}T08:00:00Z` : new Date().toISOString();
    activities.push({
      id: `${c.id}-created`,
      type: "customer_created",
      title: "New Customer Added",
      description: `${c.name} added to trade directory`,
      timestamp: custTime,
      relativeTime: formatRelativeTime(custTime),
      link: `/customers/${c.id}`,
    });
  }

  // Sort newest first
  return activities
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);
}

function formatRelativeTime(isoString: string): string {
  if (!isoString) return "Recently";
  try {
    const timestamp = new Date(isoString).getTime();
    if (isNaN(timestamp)) return "Recently";

    // Safe fallback for SSR / static prerender
    if (typeof window === "undefined") {
      return new Date(isoString).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
    }

    const diffMs = Date.now() - timestamp;
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHrs = Math.floor(diffMin / 60);
    const diffDays = Math.floor(diffHrs / 24);

    if (diffMin < 2) return "Just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHrs < 24) return `${diffHrs}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(isoString).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  } catch {
    return "Recently";
  }
}
