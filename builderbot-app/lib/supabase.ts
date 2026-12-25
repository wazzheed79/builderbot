import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { dropDeadSession } from "./session-tidy.mjs";
import { Quote, Customer, BusinessProfile, Job, Invoice, SavedQuoteTemplate } from "./storage";
import { isInvoiceNumberClash, nextInvoiceNumber, normalizeStoredInvoice } from "./invoice-rules.mjs";
import { normalizeStoredTemplate } from "./quote-template-rules.mjs";
import {
  roundMoney,
  recalculateQuoteTotals,
  validateStatusTransition,
  isQuoteIdConflict,
  isSharedSequentialQuoteId,
  newQuoteId,
  clampValidityDays,
} from "./quote-rules.mjs";
import { profileUpsertOptions } from "./profile-sync.mjs";
import { RATE_COLUMNS, missingProfileColumns } from "./account-rates.mjs";
import { cleanReviewUrl } from "./review-request.mjs";
import { chargesVat } from "./vat.mjs";
import { londonDateOf, todayInLondon } from "./london-date.mjs";
import { cleanRebookDate, cleanRebookMonths } from "./rebook-rules.mjs";
import { cleanDepositCovers, cleanStagePayments, paymentFieldsFromStored } from "./payment-schedule.mjs";
import { cleanScopeNote } from "./quote-scope.mjs";
import {
  VERSION_SAVE_BLOCKED,
  cleanSnapshots,
  cleanStartWithin,
  quoteHasFrozenHistory,
  quoteVersion,
} from "./quote-version.mjs";

export { roundMoney, recalculateQuoteTotals, validateStatusTransition };

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = (): boolean => {
  return Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith("http"));
};

let clientInstance: SupabaseClient | null = null;

/**
 * Result of saving one record online. "skipped" means there is nothing to
 * save to (Supabase not configured, or nobody signed in), which is normal.
 * "failed" carries a short code only, never customer text.
 */
export type CloudSyncResult =
  | { status: "saved" }
  | { status: "skipped" }
  | { status: "failed"; code: string };

const CLOUD_SAVED: CloudSyncResult = { status: "saved" };
const CLOUD_SKIPPED: CloudSyncResult = { status: "skipped" };

function cloudFailed(error: unknown): CloudSyncResult {
  const row = (error && typeof error === "object" ? error : {}) as { code?: unknown; name?: unknown };
  const code = String(row.code || row.name || "unknown").slice(0, 60);
  return { status: "failed", code };
}

// Browser / Authenticated Client
export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!clientInstance && supabaseUrl && supabaseAnonKey) {
    // Only the unusable sign-in goes. Quotes kept on this phone are left alone.
    if (typeof window !== "undefined") dropDeadSession(window.localStorage, supabaseUrl);
    clientInstance = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        // Old Magic Link emails still return as a hash the callback page can
        // turn into a session. New emails should open /auth/confirm, which
        // waits for a tap before the link is used.
        flowType: "implicit",
        detectSessionInUrl: false,
      },
    });
  }
  return clientInstance;
}

/**
 * Start Google sign-in. Uses the PKCE (code) flow for Google only: the
 * app-wide client stays on the implicit flow that email links rely on.
 * This short-lived client shares the same storage key, so it saves the code
 * verifier where /auth/callback's exchangeCodeForSession looks for it.
 * Returns an error message, or null once the browser is on its way to Google.
 */
export async function startGoogleSignIn(redirectTo: string): Promise<string | null> {
  if (!isSupabaseConfigured() || !supabaseUrl || !supabaseAnonKey) {
    return "Sign-in is not set up on this site yet.";
  }
  const pkce = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      flowType: "pkce",
      detectSessionInUrl: false,
      autoRefreshToken: false,
      persistSession: true,
    },
  });
  const { error } = await pkce.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      // Lets someone on a shared phone pick which Google account to use.
      queryParams: { prompt: "select_account" },
    },
  });
  return error ? error.message : null;
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const sb = getSupabase();
  if (!sb) return headers;
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

// Convert Supabase DB row to Quote object
export function mapRowToQuote(row: Record<string, unknown>): Quote {
  return {
    id: String(row.id),
    token: String(row.token),
    customerId: row.customer_id ? String(row.customer_id) : undefined,
    clientName: String(row.client_name ?? ""),
    clientCompany: row.client_company ? String(row.client_company) : undefined,
    clientAddress: String(row.client_address ?? ""),
    clientPhone: row.client_phone ? String(row.client_phone) : undefined,
    clientEmail: row.client_email ? String(row.client_email) : undefined,
    title: String(row.title ?? ""),
    notes: String(row.notes ?? ""),
    items: Array.isArray(row.items) ? (row.items as Quote["items"]) : [],
    subtotal: Number(row.subtotal ?? 0),
    vatEnabled: chargesVat(row.vat_enabled),
    vat: Number(row.vat ?? 0),
    total: Number(row.total ?? 0),
    depositPercent: Number(row.deposit_percent ?? 20),
    deposit: Number(row.deposit ?? 0),
    ...paymentFieldsFromStored(row),
    notIncluded: cleanScopeNote(row.not_included) || undefined,
    priceAssumes: cleanScopeNote(row.price_assumes) || undefined,
    status: (row.status as Quote["status"]) || "Draft",
    viewedAt: row.viewed_at ? String(row.viewed_at) : undefined,
    viewCount: Number(row.view_count) || 0,
    firstViewedAt: row.first_viewed_at ? String(row.first_viewed_at) : undefined,
    lastViewedAt: row.last_viewed_at ? String(row.last_viewed_at) : undefined,
    sentAt: row.sent_at ? String(row.sent_at) : undefined,
    reminderAfterDays: Number(row.reminder_after_days) || 3,
    validityDays: clampValidityDays(row.validity_days) ?? undefined,
    options: Array.isArray(row.options) ? (row.options as Quote["options"]) : undefined,
    selectedOptionId: row.selected_option_id ? String(row.selected_option_id) : undefined,
    acceptedSignatureName: row.accepted_signature_name ? String(row.accepted_signature_name) : undefined,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : undefined,
    version: quoteVersion({ version: row.version }),
    acceptedVersions: (() => {
      const snapshots = cleanSnapshots(row.accepted_versions);
      return snapshots.length ? snapshots : undefined;
    })(),
    startWithinCancellation: cleanStartWithin(row.start_within_cancellation),
    rejectedReason: row.rejected_reason ? String(row.rejected_reason) : undefined,
    rejectedAt: row.rejected_at ? String(row.rejected_at) : undefined,
    createdAt: row.created_at ? londonDateOf(String(row.created_at)) || String(row.created_at).slice(0, 10) : todayInLondon(),
    photos: Array.isArray(row.photos) ? (row.photos as string[]).slice(0, 6) : undefined,
  };
}

// Convert Supabase DB row to Customer object
export function mapRowToCustomer(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    company: row.company ? String(row.company) : undefined,
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    address: String(row.address ?? ""),
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: row.created_at ? londonDateOf(String(row.created_at)) || String(row.created_at).slice(0, 10) : todayInLondon(),
  };
}

// Convert Supabase DB row to BusinessProfile object
export function mapRowToProfile(row: Record<string, unknown>): BusinessProfile {
  return {
    companyName: String(row.company_name ?? ""),
    tradingName: row.trading_name ? String(row.trading_name) : "",
    ownerName: String(row.owner_name ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    website: row.website ? String(row.website) : "",
    address: String(row.address ?? ""),
    trade: String(row.trade ?? "General Building & Renovation"),
    vatRegistered: Boolean(row.vat_registered ?? false),
    vatNumber: row.vat_number ? String(row.vat_number) : "",
    bankName: row.bank_name ? String(row.bank_name) : "",
    bankSortCode: row.bank_sort_code ? String(row.bank_sort_code) : "",
    bankAccountNumber: row.bank_account_number ? String(row.bank_account_number) : "",
    accreditations: Array.isArray(row.accreditations) ? (row.accreditations as string[]) : [],
    defaultDepositPercent: Number(row.default_deposit_percent ?? 20),
    defaultDepositCovers: cleanDepositCovers(row.default_deposit_covers),
    paymentTermsDays: Number(row.payment_terms_days ?? 7),
    quoteValidityDays: Number(row.quote_validity_days ?? 30),
    termsAndConditions: row.terms_and_conditions ? String(row.terms_and_conditions) : undefined,
    logoUrl: row.logo_url ? String(row.logo_url) : "",
    googleReviewUrl: cleanReviewUrl(row.google_review_url),
  };
}

// Convert Supabase DB row to Job object
export function mapRowToJob(row: Record<string, unknown>): Job {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    title: String(row.title ?? ""),
    address: String(row.address ?? ""),
    status: (row.status as Job["status"]) || "Quoted",
    notes: row.notes ? String(row.notes) : undefined,
    quoteId: row.quote_id ? String(row.quote_id) : undefined,
    rebookDue: cleanRebookDate(row.rebook_due),
    rebookMonths: cleanRebookMonths(row.rebook_months),
    createdAt: row.created_at ? londonDateOf(String(row.created_at)) || String(row.created_at).slice(0, 10) : todayInLondon(),
  };
}

// Convert Supabase DB row to Invoice object
export function mapRowToInvoice(row: Record<string, unknown>): Invoice {
  return normalizeStoredInvoice(row) as Invoice;
}

export function mapRowToTemplate(row: Record<string, unknown>): SavedQuoteTemplate {
  return normalizeStoredTemplate(row) as SavedQuoteTemplate;
}


export type CloudSaveResult = { ok: true; id: string } | { ok: false; error: string };

function plainCloudError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("customer")) {
    return "The customer record is not online yet. The quote was not saved for sharing.";
  }
  if (text.includes("address")) {
    return "Add an address, then try sharing again.";
  }
  if (text.includes("jwt") || text.includes("session") || text.includes("auth")) {
    return "Your sign-in has expired. Sign in again, then share the quote.";
  }
  return "The quote did not save online. Check your connection and try again.";
}

// A slower save must not overwrite a newer one. The tradesperson can edit
// and send again while the first request is still in flight.
let quoteCloudSerial = 0;

const OPTIONAL_QUOTE_COLUMNS = [
  "photos",
  "options",
  "selected_option_id",
  "sent_at",
  "reminder_after_days",
  // Added by 20261120120000_quote_validity_days.sql. Until that runs, quotes save without it.
  "validity_days",
  // Added by 20261202120000_quote_payment_schedule.sql. Until that runs, quotes save without them.
  "deposit_covers",
  "stage_payments",
  // Added by 20261214120000_quote_acceptance_versions.sql. Until that runs, a new version stays on this phone.
  "version",
  "accepted_versions",
  "start_within_cancellation",
  // Added by 20261222120000_quote_included_and_assumptions.sql. Until that runs, these stay on this phone.
  "not_included",
  "price_assumes",
];

/** Column names named in a database error, so a missing new column does not drop the older ones. */
export function optionalQuoteColumnsInError(message: string): string[] {
  const text = String(message || "").toLowerCase();
  return OPTIONAL_QUOTE_COLUMNS.filter((column) => text.includes(column));
}

async function writeQuoteRow(sb: SupabaseClient, row: Record<string, unknown>) {
  const first = await sb.from("quotes").upsert(row);
  if (!first.error || !isMissingOptionalQuoteColumn(first.error.message || "")) return first;
  const named = optionalQuoteColumnsInError(first.error.message || "");
  const removed = new Set(named.length > 0 ? named : OPTIONAL_QUOTE_COLUMNS);
  let payload = Object.fromEntries(Object.entries(row).filter(([key]) => !removed.has(key)));
  let result = await sb.from("quotes").upsert(payload);
  while (result.error && removed.size < OPTIONAL_QUOTE_COLUMNS.length) {
    const more = optionalQuoteColumnsInError(result.error.message || "").filter((column) => !removed.has(column));
    if (more.length === 0) break;
    for (const column of more) removed.add(column);
    payload = Object.fromEntries(Object.entries(row).filter(([key]) => !removed.has(key)));
    result = await sb.from("quotes").upsert(payload);
  }
  return result;
}

/** True when the save failed only because an optional column is not in the database yet. */
export function isMissingOptionalQuoteColumn(message: string): boolean {
  return /photo|option|sent_at|reminder|deposit_covers|stage_payments|accepted_versions|start_within_cancellation|column "version"|not_included|price_assumes|validity_days/i.test(
    message
  );
}

/** True when the database does not have the acceptance-version columns yet. */
export function isMissingVersionColumn(message: string): boolean {
  const text = String(message || "").toLowerCase();
  return text.includes("accepted_versions") || text.includes("start_within_cancellation") || text.includes('column "version"');
}

// Background sync helpers (authenticated)
export async function syncQuoteToCloud(quote: Quote): Promise<CloudSaveResult> {
  const serial = ++quoteCloudSerial;
  const sb = getSupabase();
  if (!sb) {
    return { ok: false, error: "Online save is not set up on this site yet." };
  }

  try {
    const { data: userData } = await sb.auth.getSession();
    if (serial !== quoteCloudSerial) return { ok: true, id: quote.id };
    const ownerId = userData.session?.user?.id;
    if (!ownerId) {
      return {
        ok: false,
        error:
          "Sign in before you share. This quote is only on this phone until then, so the customer link will not open.",
      };
    }

    const address = quote.clientAddress.trim() || "Address to be confirmed";
    const clientName = quote.clientName.trim() || "Private client";
    const title = quote.title.trim() || "Trade works";
    let customerId = quote.customerId || null;

    if (customerId) {
      const existing = await sb
        .from("customers")
        .select("id")
        .eq("id", customerId)
        .eq("owner_id", ownerId)
        .maybeSingle();
      if (!existing.data) {
        const created = await sb.from("customers").upsert({
          id: customerId,
          owner_id: ownerId,
          name: clientName,
          phone: quote.clientPhone?.trim() || "Not given",
          email: quote.clientEmail?.trim() || "not-given@local.invalid",
          address,
        });
        if (created.error) customerId = null;
      }
    }

    const recalculated = recalculateQuoteTotals(quote.items, quote.vatEnabled, quote.depositPercent);
    const photos = Array.isArray(quote.photos)
      ? quote.photos.filter((photo) => photo.length < 180_000).slice(0, 4)
      : [];

    const row = {
      id: quote.id,
      token: quote.token,
      owner_id: ownerId,
      customer_id: customerId,
      client_name: clientName,
      client_company: quote.clientCompany || null,
      client_address: address,
      client_phone: quote.clientPhone || null,
      client_email: quote.clientEmail || null,
      title,
      notes: quote.notes,
      items: quote.items.map((item) => ({
        id: item.id,
        type: item.type,
        description: item.description,
        quantity: item.quantity,
        unit: item.unit,
        rate: item.rate,
        ...(item.usualPrice ? { usualPrice: true } : {}),
        ...(item.rateSource === "list" || item.rateSource === "settings" ? { rateSource: item.rateSource } : {}),
      })),
      options: quote.options && quote.options.length > 1 ? quote.options : null,
      selected_option_id: quote.selectedOptionId || null,
      sent_at: quote.sentAt || null,
      reminder_after_days: quote.reminderAfterDays || 3,
      validity_days: clampValidityDays(quote.validityDays),
      subtotal: recalculated.subtotal,
      vat_enabled: quote.vatEnabled,
      vat: recalculated.vat,
      total: recalculated.total,
      deposit_percent: quote.depositPercent,
      deposit: recalculated.deposit,
      deposit_covers: cleanDepositCovers(quote.depositCovers) || null,
      not_included: cleanScopeNote(quote.notIncluded) || null,
      price_assumes: cleanScopeNote(quote.priceAssumes) || null,
      stage_payments: cleanStagePayments(quote.stagePayments),
      status: quote.status,
      accepted_signature_name: quote.acceptedSignatureName || null,
      accepted_at: quote.acceptedAt || null,
      version: quoteVersion(quote),
      accepted_versions: cleanSnapshots(quote.acceptedVersions),
      start_within_cancellation: cleanStartWithin(quote.startWithinCancellation) ?? null,
      rejected_reason: quote.rejectedReason || null,
      rejected_at: quote.rejectedAt || null,
      photos,
    };

    if (serial !== quoteCloudSerial) return { ok: true, id: quote.id };
    let rowId = quote.id;
    // A new version must keep the frozen acceptance. Dropping those columns and
    // still saving would replace the prices the customer already agreed.
    const versioned = quoteVersion(quote) > 1 || quoteHasFrozenHistory(quote);
    const writeRow = (id: string) =>
      versioned ? sb.from("quotes").upsert({ ...row, id }) : writeQuoteRow(sb, { ...row, id });
    let written = await writeRow(rowId);
    if (serial !== quoteCloudSerial) return { ok: true, id: quote.id };
    if (written.error && versioned && isMissingVersionColumn(written.error.message || "")) {
      return { ok: false, error: VERSION_SAVE_BLOCKED };
    }
    if (written.error && isSharedSequentialQuoteId(rowId) && isQuoteIdConflict(written.error)) {
      rowId = newQuoteId();
      written = await writeRow(rowId);
    }
    if (written.error && versioned && isMissingVersionColumn(written.error.message || "")) {
      return { ok: false, error: VERSION_SAVE_BLOCKED };
    }
    if (written.error) return { ok: false, error: plainCloudError(written.error.message || "") };
    return { ok: true, id: rowId };
  } catch {
    return { ok: false, error: "The quote did not save online. Check your connection and try again." };
  }
}


export async function syncCustomerToCloud(customer: Customer): Promise<CloudSyncResult> {
  const sb = getSupabase();
  if (!sb) return CLOUD_SKIPPED;

  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return CLOUD_SKIPPED;

    const { error } = await sb.from("customers").upsert({
      id: customer.id,
      owner_id: ownerId,
      name: customer.name,
      company: customer.company || null,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      notes: customer.notes || null,
      created_at: customer.createdAt,
    });
    return error ? cloudFailed(error) : CLOUD_SAVED;
  } catch (caught) {
    return cloudFailed(caught);
  }
}

export type ProfileCloudResult =
  | { ok: true; cloud: boolean }
  | { ok: false; error: string };

const PROFILE_SAVE_ERROR =
  "Your business details did not save to your account. Check your connection and try again.";

export async function syncProfileToCloud(
  profile: BusinessProfile,
  rateColumns?: Record<string, unknown> | null
): Promise<ProfileCloudResult> {
  const sb = getSupabase();
  if (!sb) return { ok: true, cloud: false };

  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return { ok: true, cloud: false };

    const profileRow = {
      owner_id: ownerId,
      company_name: profile.companyName,
      trading_name: profile.tradingName || null,
      // Only the business name is required. Blanks are stored as empty text (the columns are NOT NULL).
      owner_name: profile.ownerName || "",
      phone: profile.phone || "",
      email: profile.email || "",
      website: profile.website || null,
      address: profile.address || "",
      trade: profile.trade,
      vat_registered: profile.vatRegistered,
      vat_number: profile.vatNumber || null,
      bank_name: profile.bankName || null,
      bank_sort_code: profile.bankSortCode || null,
      bank_account_number: profile.bankAccountNumber || null,
      accreditations: profile.accreditations,
      default_deposit_percent: profile.defaultDepositPercent,
      default_deposit_covers: cleanDepositCovers(profile.defaultDepositCovers) || null,
      payment_terms_days: profile.paymentTermsDays,
      quote_validity_days: profile.quoteValidityDays,
      terms_and_conditions: profile.termsAndConditions || null,
      logo_url: profile.logoUrl || null,
      google_review_url: cleanReviewUrl(profile.googleReviewUrl) || null,
      ...(rateColumns || {}),
      updated_at: new Date().toISOString(),
    };
    let { error } = await sb.from("profiles").upsert(profileRow, profileUpsertOptions());
    // Until 20261221120000_profile_rates_and_review_link.sql runs, rates and the review link stay on this phone.
    if (error && missingProfileColumns(error)) {
      const withoutNew = Object.fromEntries(
        Object.entries(profileRow).filter(([key]) => key !== "google_review_url" && !RATE_COLUMNS.includes(key))
      );
      ({ error } = await sb.from("profiles").upsert(withoutNew, profileUpsertOptions()));
    }
    // Until 20261202120000_quote_payment_schedule.sql runs, the wording stays on this phone.
    if (error && /default_deposit_covers/i.test(error.message || "")) {
      const withoutCovers = Object.fromEntries(
        Object.entries(profileRow).filter(([key]) => key !== "default_deposit_covers")
      );
      ({ error } = await sb.from("profiles").upsert(withoutCovers, profileUpsertOptions()));
    }
    if (error) {
      console.warn("Profile save failed:", error.code || "", error.message || "");
      return { ok: false, error: PROFILE_SAVE_ERROR };
    }
    return { ok: true, cloud: true };
  } catch (err) {
    console.warn("Profile save failed:", err instanceof Error ? err.message : "unknown");
    return { ok: false, error: PROFILE_SAVE_ERROR };
  }
}

export async function updateCloudQuoteStatus(
  idOrToken: string,
  status: Quote["status"],
  metadata?: {
    signatureName?: string;
    reason?: string;
  }
): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;

  try {
    const updatePayload: Record<string, unknown> = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (metadata?.signatureName) {
      updatePayload.accepted_signature_name = metadata.signatureName;
      updatePayload.accepted_at = new Date().toISOString();
    }
    if (metadata?.reason) {
      updatePayload.rejected_reason = metadata.reason;
      updatePayload.rejected_at = new Date().toISOString();
    }

    const isToken = idOrToken.startsWith("q_");
    const query = isToken
      ? sb.from("quotes").update(updatePayload).eq("token", idOrToken)
      : sb.from("quotes").update(updatePayload).eq("id", idOrToken);

    const { error } = await query;
    return !error;
  } catch {
    return false;
  }
}

/**
 * Saves the rates the trade chose to their account, so another phone uses them.
 * Does nothing before the business profile exists or before the migration runs.
 */
export async function syncRatesToCloud(rateColumns: Record<string, unknown> | null): Promise<boolean> {
  const sb = getSupabase();
  if (!sb || !rateColumns) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;
    const { error } = await sb.from("profiles").update(rateColumns).eq("owner_id", ownerId);
    return !error;
  } catch {
    return false;
  }
}

/** The rates saved on the account, or null when there are none (or the columns are not there yet). */
export async function fetchCloudRates(): Promise<Record<string, unknown> | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;
    const { data, error } = await sb.from("profiles").select(RATE_COLUMNS.join(",")).eq("owner_id", ownerId).maybeSingle();
    if (error || !data) return null;
    return data as unknown as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Cloud Data Fetchers (Source of Truth)
export async function fetchCloudProfile(): Promise<BusinessProfile | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;

    const { data, error } = await sb
      .from("profiles")
      .select("*")
      .eq("owner_id", ownerId)
      .maybeSingle();

    if (error || !data) return null;
    return mapRowToProfile(data);
  } catch {
    return null;
  }
}

export async function fetchCloudCustomers(): Promise<Customer[] | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;

    const { data, error } = await sb
      .from("customers")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error || !data) return null;
    return data.map(mapRowToCustomer);
  } catch {
    return null;
  }
}

export async function fetchCloudQuotes(): Promise<Quote[] | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;

    const { data, error } = await sb
      .from("quotes")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error || !data) return null;
    return data.map(mapRowToQuote);
  } catch {
    return null;
  }
}

export async function pullUserDataFromCloud(): Promise<{
  profile: BusinessProfile | null;
  customers: Customer[] | null;
  quotes: Quote[] | null;
  jobs: Job[] | null;
  invoices: Invoice[] | null;
  templates: SavedQuoteTemplate[] | null;
} | null> {
  const sb = getSupabase();
  if (!sb) return null;

  try {
    const { data: userData } = await sb.auth.getSession();
    if (!userData.session?.user?.id) return null;

    const [profile, customers, quotes, jobs, invoices, templates] = await Promise.all([
      fetchCloudProfile(),
      fetchCloudCustomers(),
      fetchCloudQuotes(),
      fetchCloudJobs(),
      fetchCloudInvoices(),
      fetchCloudQuoteTemplates(),
    ]);

    return { profile, customers, quotes, jobs, invoices, templates };
  } catch (err) {
    console.error("Failed to pull user data from cloud:", err);
    return null;
  }
}

export async function deleteCloudCustomer(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;

    const { error } = await sb
      .from("customers")
      .delete()
      .eq("id", id)
      .eq("owner_id", ownerId);

    return !error;
  } catch {
    return false;
  }
}

export async function deleteCloudQuote(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;

    const { error } = await sb
      .from("quotes")
      .delete()
      .eq("id", id)
      .eq("owner_id", ownerId);

    return !error;
  } catch {
    return false;
  }
}

// Jobs Cloud Sync
// Added by 20261126120000_job_rebook_reminders.sql. Until that runs, jobs save without them.
const OPTIONAL_JOB_COLUMNS = ["rebook_due", "rebook_months"];

export async function syncJobToCloud(job: Job): Promise<CloudSyncResult> {
  const sb = getSupabase();
  if (!sb) return CLOUD_SKIPPED;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return CLOUD_SKIPPED;

    const row = {
      id: job.id,
      owner_id: ownerId,
      customer_id: job.customerId,
      title: job.title,
      address: job.address,
      status: job.status,
      notes: job.notes || null,
      quote_id: job.quoteId || null,
      rebook_due: cleanRebookDate(job.rebookDue) || null,
      rebook_months: cleanRebookMonths(job.rebookMonths) ?? null,
      created_at: job.createdAt,
    };
    let { error } = await sb.from("jobs").upsert(row);
    if (error && /rebook/i.test(error.message || "")) {
      // 20261126120000_job_rebook_reminders.sql has not run yet. Save the job without the reminder.
      const withoutExtras = Object.fromEntries(
        Object.entries(row).filter(([key]) => !OPTIONAL_JOB_COLUMNS.includes(key))
      );
      ({ error } = await sb.from("jobs").upsert(withoutExtras));
    }
    return error ? cloudFailed(error) : CLOUD_SAVED;
  } catch (caught) {
    return cloudFailed(caught);
  }
}

export async function deleteCloudJob(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;

    const { error } = await sb.from("jobs").delete().eq("id", id).eq("owner_id", ownerId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudJobs(): Promise<Job[] | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;

    const { data, error } = await sb
      .from("jobs")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error || !data) return null;
    return data.map(mapRowToJob);
  } catch {
    return null;
  }
}

/** Sent when an invoice had to take a new number to save to the account. */
export const INVOICE_RENUMBERED_EVENT = "chuffed_invoice_renumbered";

// Invoices Cloud Sync
export async function syncInvoiceToCloud(invoice: Invoice): Promise<CloudSyncResult> {
  const sb = getSupabase();
  if (!sb) return CLOUD_SKIPPED;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return CLOUD_SKIPPED;

    const row = {
      id: invoice.id,
      number: invoice.number,
      token: invoice.token,
      owner_id: ownerId,
      quote_id: invoice.quoteId || null,
      job_id: invoice.jobId || null,
      customer_id: invoice.customerId || null,
      option_id: invoice.optionId || null,
      option_label: invoice.optionLabel || null,
      title: invoice.title,
      notes: invoice.notes || null,
      client_name: invoice.clientName,
      client_company: invoice.clientCompany || null,
      client_address: invoice.clientAddress || "Address to be confirmed",
      client_email: invoice.clientEmail || null,
      client_phone: invoice.clientPhone || null,
      items: invoice.items,
      subtotal: invoice.subtotal,
      vat_enabled: invoice.vatEnabled,
      vat: invoice.vat,
      total: invoice.total,
      deposit_paid: invoice.depositPaid,
      balance_due: invoice.balanceDue,
      status: invoice.status,
      issue_date: invoice.issueDate || null,
      due_date: invoice.dueDate || null,
      paid_at: invoice.paidAt || null,
      company_name: invoice.companyName || null,
      trading_name: invoice.tradingName || null,
      owner_name: invoice.ownerName || null,
      business_phone: invoice.businessPhone || null,
      business_email: invoice.businessEmail || null,
      business_address: invoice.businessAddress || null,
      vat_number: invoice.vatNumber || null,
      bank_name: invoice.bankName || null,
      bank_sort_code: invoice.bankSortCode || null,
      bank_account_number: invoice.bankAccountNumber || null,
      logo_url: invoice.logoUrl || null,
      accreditations: invoice.accreditations || [],
      terms_and_conditions: invoice.termsAndConditions || null,
      created_at: invoice.createdAt,
    };
    let { error } = await sb.from("invoices").upsert(row);
    if (error && isInvoiceNumberClash(error)) {
      // Another phone already used this number for this account. Take the next free one.
      const { data: taken } = await sb.from("invoices").select("number").eq("owner_id", ownerId);
      const used = (taken || []).map((entry: { number?: string | null }) => String(entry.number || ""));
      const number = nextInvoiceNumber([...used, invoice.number]);
      ({ error } = await sb.from("invoices").upsert({ ...row, number }));
      if (!error && typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(INVOICE_RENUMBERED_EVENT, { detail: { id: invoice.id, number } })
        );
      }
    }
    return error ? cloudFailed(error) : CLOUD_SAVED;
  } catch (caught) {
    return cloudFailed(caught);
  }
}

export async function deleteCloudInvoice(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;

    const { error } = await sb.from("invoices").delete().eq("id", id).eq("owner_id", ownerId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudInvoices(): Promise<Invoice[] | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;

    const { data, error } = await sb
      .from("invoices")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });

    if (error || !data) return null;
    return data.map(mapRowToInvoice);
  } catch {
    return null;
  }
}

export async function syncQuoteTemplateToCloud(template: SavedQuoteTemplate): Promise<CloudSyncResult> {
  const sb = getSupabase();
  if (!sb) return CLOUD_SKIPPED;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return CLOUD_SKIPPED;
    const { error } = await sb.from("quote_templates").upsert({
      id: template.id,
      owner_id: ownerId,
      name: template.name,
      title: template.title,
      notes: template.notes,
      items: template.items,
      vat_enabled: template.vatEnabled,
      created_at: template.createdAt,
    });
    return error ? cloudFailed(error) : CLOUD_SAVED;
  } catch (caught) {
    return cloudFailed(caught);
  }
}

export async function deleteCloudQuoteTemplate(id: string): Promise<boolean> {
  const sb = getSupabase();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return false;
    const { error } = await sb.from("quote_templates").delete().eq("id", id).eq("owner_id", ownerId);
    return !error;
  } catch {
    return false;
  }
}

export async function fetchCloudQuoteTemplates(): Promise<SavedQuoteTemplate[] | null> {
  const sb = getSupabase();
  if (!sb) return null;
  try {
    const { data: userData } = await sb.auth.getSession();
    const ownerId = userData.session?.user?.id;
    if (!ownerId) return null;
    const { data, error } = await sb
      .from("quote_templates")
      .select("*")
      .eq("owner_id", ownerId)
      .order("created_at", { ascending: false });
    if (error || !data) return null;
    return data.map(mapRowToTemplate);
  } catch {
    return null;
  }
}

