// Accepted quotes stay as the customer agreed them.
// A later change is a new version, and the customer has to accept that one too.
// Older quotes with no version number are version 1.

import { todayInLondon } from "./london-date.mjs";
import { cleanDepositCovers, cleanStagePayments } from "./payment-schedule.mjs";
import { cleanScopeNote } from "./quote-scope.mjs";
import { roundMoney } from "./quote-rules.mjs";

export const CANCELLATION_STATEMENT =
  "You have 14 days to cancel, starting the day after you accept.";

export const CANCELLATION_NOT_ADVICE =
  "This is a short note about cancelling, not legal advice.";

export const EARLY_START_LABEL =
  "I'd like work to start within the 14-day cancellation period. I understand I'll pay for any work done or materials ordered if I cancel.";

/** The same point, for the terms a new account starts with and for Settings. */
export const CANCELLATION_TERMS =
  "You can cancel within 14 days of accepting. If you ask for work to start in those 14 days, you pay for any work already done and any materials already ordered if you cancel.";

export const QUOTE_CHANGED_MESSAGE =
  "This quote has changed. Open the link again and check the prices before you accept.";

export const LOCKED_QUOTE_MESSAGE =
  "This quote is accepted and locked. Create a new version to change it. The customer has to accept the new version.";

export const VERSION_SAVE_BLOCKED =
  "This new version stays on this phone until the database update has been approved and run. Your customer still sees the accepted quote.";

const LONDON = "Europe/London";

/**
 * @typedef {object} LineSnapshot
 * @property {string} id
 * @property {"labor" | "material" | "service"} type
 * @property {string} description
 * @property {number} quantity
 * @property {string} unit
 * @property {number} rate
 * @property {boolean} [usualPrice]
 * @property {"list" | "settings"} [rateSource]
 */

/**
 * @typedef {object} StageSnapshot
 * @property {string} label
 * @property {number} percent
 * @property {string} due
 */

/**
 * A frozen copy of the prices, lines, and name the customer accepted.
 * @typedef {object} AcceptanceSnapshot
 * @property {number} version
 * @property {string} title
 * @property {string} notes
 * @property {LineSnapshot[]} items
 * @property {number} subtotal
 * @property {boolean} vatEnabled
 * @property {number} vat
 * @property {number} total
 * @property {number} depositPercent
 * @property {number} deposit
 * @property {string} [depositCovers]
 * @property {string} [notIncluded]
 * @property {string} [priceAssumes]
 * @property {StageSnapshot[]} stagePayments
 * @property {string} [selectedOptionId]
 * @property {string} [selectedOptionLabel]
 * @property {string} acceptedSignatureName
 * @property {string} acceptedAt
 * @property {boolean} [startWithinCancellation]
 * @property {string} [quoteCreatedAt]
 */

/**
 * The fields versioning reads. A stored quote has these, plus its own id and customer.
 * @typedef {object} VersionQuote
 * @property {string} [id]
 * @property {string} [status]
 * @property {number} [version]
 * @property {AcceptanceSnapshot[]} [acceptedVersions]
 * @property {string} [acceptedSignatureName]
 * @property {string} [acceptedAt]
 * @property {boolean} [startWithinCancellation]
 * @property {string} [selectedOptionId]
 * @property {string} [createdAt]
 * @property {string} [title]
 * @property {string} [notes]
 * @property {LineSnapshot[]} [items]
 * @property {unknown[]} [options]
 * @property {number} [subtotal]
 * @property {boolean} [vatEnabled]
 * @property {number} [vat]
 * @property {number} [total]
 * @property {number} [depositPercent]
 * @property {number} [deposit]
 * @property {string} [depositCovers]
 * @property {string} [notIncluded]
 * @property {string} [priceAssumes]
 * @property {StageSnapshot[]} [stagePayments]
 * @property {string} [rejectedReason]
 * @property {string} [rejectedAt]
 */

/**
 * @typedef {object} AcceptanceInput
 * @property {unknown} [typedName]
 * @property {unknown} [acceptedAt]
 * @property {unknown} [startWithinCancellation]
 * @property {unknown} [selectedOptionId]
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} value
 */
function text(value) {
  return String(value ?? "").replace(/\u0000/g, "").trim();
}

/**
 * @param {unknown} value
 */
function copyNumber(value) {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return 0;
  return amount;
}

/**
 * @param {unknown} value
 * @returns {boolean | undefined}
 */
export function cleanStartWithin(value) {
  if (value === true) return true;
  if (value === false) return false;
  return undefined;
}

/**
 * @param {unknown} value
 */
function lineType(value) {
  if (value === "labor" || value === "service") return value;
  return "material";
}

/**
 * A copy of the lines. Later edits must not change a stored acceptance.
 * @param {unknown} items
 * @returns {LineSnapshot[]}
 */
export function copyLineItems(items) {
  const list = Array.isArray(items) ? items : [];
  return list.map((item) => {
    const row = isRecord(item) ? item : {};
    const rateSource = row.rateSource === "list" || row.rateSource === "settings" ? row.rateSource : undefined;
    return {
      id: text(row.id).slice(0, 80),
      type: lineType(row.type),
      description: text(row.description).slice(0, 500),
      quantity: copyNumber(row.quantity),
      unit: text(row.unit).slice(0, 40),
      rate: copyNumber(row.rate),
      ...(row.usualPrice === true ? { usualPrice: true } : {}),
      ...(rateSource ? { rateSource } : {}),
    };
  });
}

/**
 * @param {{ version?: unknown } | null | undefined} quote
 */
export function quoteVersion(quote) {
  const version = Number(quote?.version);
  if (!Number.isInteger(version) || version < 1 || version > 999) return 1;
  return version;
}

/**
 * @param {{ status?: unknown } | null | undefined} quote
 */
export function isQuoteLocked(quote) {
  return quote?.status === "Accepted";
}

/**
 * @param {unknown} value
 */
function acceptedWhen(value) {
  const parsed = Date.parse(String(value || ""));
  if (!Number.isFinite(parsed)) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: LONDON,
  }).format(new Date(parsed));
}

/**
 * "Accepted by Sarah Jenkins on 14 December 2026, version 1"
 * @param {{
 *   acceptedSignatureName?: unknown,
 *   typedName?: unknown,
 *   acceptedAt?: unknown,
 *   version?: unknown
 * } | null | undefined} source
 */
export function acceptanceLine(source) {
  const name = text(source?.acceptedSignatureName || source?.typedName) || "the customer";
  const when = acceptedWhen(source?.acceptedAt);
  const version = quoteVersion(source);
  if (!text(source?.acceptedSignatureName || source?.typedName) && !when && !source?.version && !source?.acceptedAt) {
    return "";
  }
  if (!when) return `Accepted by ${name}, version ${version}`;
  return `Accepted by ${name} on ${when}, version ${version}`;
}

/**
 * The line for a quote, only once that quote has been accepted.
 * @param {{ status?: unknown, acceptedSignatureName?: unknown, acceptedAt?: unknown, version?: unknown } | null | undefined} quote
 */
export function acceptanceLineForQuote(quote) {
  if (!isQuoteLocked(quote)) return "";
  return acceptanceLine(quote);
}

/**
 * What the tradesperson sees about the optional early-start tick.
 * Blank when this acceptance did not record the choice.
 * @param {unknown} value
 */
export function earlyStartLine(value) {
  if (value === true) return "Asked for work to start within the 14-day cancellation period.";
  if (value === false) return "Did not ask for work to start within the 14-day cancellation period.";
  return "";
}

/**
 * The price the customer is looking at, including the option they picked.
 * Totals are copied. They are not worked out again.
 * @param {VersionQuote | null | undefined} quote
 * @param {unknown} [selectedOptionId]
 * @param {boolean} [preferOption] When false, keep the quote's own lines. An accepted quote already has the chosen lines copied onto it.
 */
export function pricedView(quote, selectedOptionId, preferOption = true) {
  const source = isRecord(quote) ? quote : {};
  const options = Array.isArray(source.options) ? source.options : [];
  const requested = text(selectedOptionId || source.selectedOptionId).slice(0, 80);
  const match = options.find((item) => isRecord(item) && text(item.id) === requested);
  const found = isRecord(match) ? match : null;
  const chosen = preferOption && options.length > 1 ? found : null;
  const label = text((chosen || found)?.label).slice(0, 80);
  return {
    title: text(source.title).slice(0, 200),
    notes: text(source.notes).slice(0, 8000),
    items: copyLineItems(chosen ? chosen.items : source.items),
    subtotal: copyNumber(chosen ? chosen.subtotal : source.subtotal),
    vatEnabled: source.vatEnabled === true,
    vat: copyNumber(chosen ? chosen.vat : source.vat),
    total: copyNumber(chosen ? chosen.total : source.total),
    depositPercent: copyNumber(source.depositPercent),
    deposit: copyNumber(chosen ? chosen.deposit : source.deposit),
    depositCovers: cleanDepositCovers(source.depositCovers) || undefined,
    notIncluded: cleanScopeNote(source.notIncluded) || undefined,
    priceAssumes: cleanScopeNote(source.priceAssumes) || undefined,
    stagePayments: cleanStagePayments(source.stagePayments),
    selectedOptionId: (chosen ? text(chosen.id) : requested).slice(0, 80) || undefined,
    selectedOptionLabel: label || undefined,
  };
}

/**
 * @param {ReturnType<typeof pricedView>} view
 * @param {number} version
 * @param {{ typedName?: unknown, acceptedAt?: unknown, startWithinCancellation?: unknown, quoteCreatedAt?: unknown }} input
 */
function snapshotFromView(view, version, input) {
  const typedName = text(input.typedName).slice(0, 100);
  const acceptedAt = acceptedStamp(input.acceptedAt);
  if (!typedName || !acceptedAt) return null;
  const stages = view.stagePayments.map((stage) => Object.freeze({ ...stage }));
  const items = view.items.map((item) => Object.freeze({ ...item }));
  return Object.freeze({
    version,
    title: view.title,
    notes: view.notes,
    items: Object.freeze(items),
    subtotal: view.subtotal,
    vatEnabled: view.vatEnabled,
    vat: view.vat,
    total: view.total,
    depositPercent: view.depositPercent,
    deposit: view.deposit,
    ...(view.depositCovers ? { depositCovers: view.depositCovers } : {}),
    ...(view.notIncluded ? { notIncluded: view.notIncluded } : {}),
    ...(view.priceAssumes ? { priceAssumes: view.priceAssumes } : {}),
    stagePayments: Object.freeze(stages),
    ...(view.selectedOptionId ? { selectedOptionId: view.selectedOptionId } : {}),
    ...(view.selectedOptionLabel ? { selectedOptionLabel: view.selectedOptionLabel } : {}),
    acceptedSignatureName: typedName,
    acceptedAt,
    ...(cleanStartWithin(input.startWithinCancellation) !== undefined
      ? { startWithinCancellation: cleanStartWithin(input.startWithinCancellation) }
      : {}),
    ...(text(input.quoteCreatedAt) ? { quoteCreatedAt: text(input.quoteCreatedAt).slice(0, 40) } : {}),
  });
}

/**
 * @param {unknown} value
 */
function acceptedStamp(value) {
  const parsed = Date.parse(String(value || ""));
  if (!Number.isFinite(parsed)) return "";
  return new Date(parsed).toISOString();
}

/**
 * One stored acceptance. Invalid rows are dropped.
 * @param {unknown} value
 * @returns {AcceptanceSnapshot[]}
 */
export function cleanSnapshots(value) {
  const list = Array.isArray(value) ? value : [];
  /** @type {AcceptanceSnapshot[]} */
  const snapshots = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const row = item;
    const view = pricedView(
      {
        title: row.title,
        notes: row.notes,
        items: row.items,
        subtotal: row.subtotal,
        vatEnabled: row.vatEnabled,
        vat: row.vat,
        total: row.total,
        depositPercent: row.depositPercent,
        deposit: row.deposit,
        depositCovers: row.depositCovers,
        notIncluded: row.notIncluded,
        priceAssumes: row.priceAssumes,
        stagePayments: row.stagePayments,
        selectedOptionId: row.selectedOptionId,
        options: row.selectedOptionLabel
          ? [{ id: row.selectedOptionId, label: row.selectedOptionLabel, items: row.items, subtotal: row.subtotal, vat: row.vat, total: row.total, deposit: row.deposit }]
          : undefined,
      },
      row.selectedOptionId
    );
    // pricedView with a one-element options list ignores the option (a real choice needs two).
    // Put the label back. The lines above are already the accepted lines.
    const snap = snapshotFromView(
      { ...view, selectedOptionLabel: text(row.selectedOptionLabel).slice(0, 80) || undefined },
      quoteVersion(row),
      {
        typedName: row.acceptedSignatureName,
        acceptedAt: row.acceptedAt,
        startWithinCancellation: row.startWithinCancellation,
        quoteCreatedAt: row.quoteCreatedAt,
      }
    );
    if (!snap) continue;
    snapshots.push(snap);
  }
  return snapshots.sort((a, b) => quoteVersion(a) - quoteVersion(b));
}

/**
 * Acceptances already stored, or version 1 built from an older accepted quote.
 * @param {VersionQuote | null | undefined} quote
 * @returns {AcceptanceSnapshot[]}
 */
export function versionsForQuote(quote) {
  const stored = cleanSnapshots(quote?.acceptedVersions);
  if (stored.length) return stored;
  if (!isQuoteLocked(quote) || !quote) return [];
  const snap = snapshotFromView(pricedView(quote, quote.selectedOptionId, false), quoteVersion(quote), {
    typedName: quote.acceptedSignatureName,
    acceptedAt: quote.acceptedAt,
    startWithinCancellation: quote.startWithinCancellation,
    quoteCreatedAt: quote.createdAt,
  });
  return snap ? [snap] : [];
}

/**
 * @param {VersionQuote | null | undefined} quote
 */
export function quoteHasFrozenHistory(quote) {
  return Array.isArray(quote?.acceptedVersions) && quote.acceptedVersions.length > 0;
}

/**
 * Freeze the prices on screen into an accepted quote.
 * The result is the same quote, with the accepted prices and the snapshot kept on it.
 * @template {VersionQuote} T
 * @param {T} quote
 * @param {AcceptanceInput} input
 * @returns {T | null}
 */
export function recordAcceptance(quote, input) {
  if (!quote || typeof quote !== "object") return null;
  const view = pricedView(quote, input?.selectedOptionId);
  const snap = snapshotFromView(view, quoteVersion(quote), {
    typedName: input?.typedName,
    acceptedAt: input?.acceptedAt,
    startWithinCancellation: input?.startWithinCancellation,
    quoteCreatedAt: quote.createdAt,
  });
  if (!snap) return null;
  const history = cleanSnapshots(quote.acceptedVersions).filter((item) => quoteVersion(item) !== snap.version);
  history.push(snap);
  history.sort((a, b) => quoteVersion(a) - quoteVersion(b));
  return {
    ...quote,
    status: "Accepted",
    version: snap.version,
    title: view.title || quote.title,
    notes: view.notes,
    items: view.items.map((item) => ({ ...item })),
    subtotal: view.subtotal,
    vatEnabled: view.vatEnabled,
    vat: view.vat,
    total: view.total,
    depositPercent: view.depositPercent,
    deposit: view.deposit,
    depositCovers: view.depositCovers,
    notIncluded: view.notIncluded,
    priceAssumes: view.priceAssumes,
    stagePayments: view.stagePayments.map((stage) => ({ ...stage })),
    selectedOptionId: view.selectedOptionId,
    acceptedSignatureName: snap.acceptedSignatureName,
    acceptedAt: snap.acceptedAt,
    startWithinCancellation: snap.startWithinCancellation,
    acceptedVersions: history,
  };
}

/**
 * The accepted quote stays in the history. The copy on screen can be edited,
 * and it is not accepted until the customer agrees again.
 * @template {VersionQuote} T
 * @param {T} quote
 * @param {Date} [now]
 * @returns {T | null}
 */
export function createNextVersion(quote, now = new Date()) {
  if (!isQuoteLocked(quote)) return null;
  const current = quoteVersion(quote);
  const history = versionsForQuote(quote).map((snap) => {
    if (quoteVersion(snap) !== current || snap.quoteCreatedAt || !quote.createdAt) return snap;
    return (
      snapshotFromView(pricedView(snap, snap.selectedOptionId, false), current, {
        typedName: snap.acceptedSignatureName,
        acceptedAt: snap.acceptedAt,
        startWithinCancellation: snap.startWithinCancellation,
        quoteCreatedAt: quote.createdAt,
      }) || snap
    );
  });
  return {
    ...quote,
    version: current + 1,
    status: "Draft",
    acceptedVersions: history,
    acceptedSignatureName: undefined,
    acceptedAt: undefined,
    startWithinCancellation: undefined,
    rejectedReason: undefined,
    rejectedAt: undefined,
    createdAt: todayInLondon(now),
  };
}

/**
 * Put the last accepted version back. Used when a new draft is thrown away.
 * @template {VersionQuote} T
 * @param {T} quote
 * @returns {T | null}
 */
export function restoreLatestAcceptance(quote) {
  const history = versionsForQuote(quote);
  const snap = history[history.length - 1];
  if (!snap) return null;
  return {
    ...quote,
    status: "Accepted",
    version: quoteVersion(snap),
    title: snap.title || quote.title,
    notes: snap.notes,
    items: copyLineItems(snap.items),
    subtotal: snap.subtotal,
    vatEnabled: snap.vatEnabled === true,
    vat: snap.vat,
    total: snap.total,
    depositPercent: snap.depositPercent,
    deposit: snap.deposit,
    depositCovers: snap.depositCovers,
    notIncluded: snap.notIncluded,
    priceAssumes: snap.priceAssumes,
    stagePayments: cleanStagePayments(snap.stagePayments),
    selectedOptionId: snap.selectedOptionId,
    acceptedSignatureName: snap.acceptedSignatureName,
    acceptedAt: snap.acceptedAt,
    startWithinCancellation: cleanStartWithin(snap.startWithinCancellation),
    acceptedVersions: history,
    createdAt: text(snap.quoteCreatedAt) || quote.createdAt,
    rejectedReason: undefined,
    rejectedAt: undefined,
  };
}

/**
 * An accepted quote can only be saved when the save is the next version
 * and the accepted copy is still in the history.
 * @param {VersionQuote | null | undefined} existing
 * @param {VersionQuote | null | undefined} incoming
 */
export function lockedSaveAllowed(existing, incoming) {
  if (!existing || !isQuoteLocked(existing)) return true;
  const nextVersion = Number(incoming?.version);
  const current = quoteVersion(existing);
  if (!Number.isInteger(nextVersion) || nextVersion !== current + 1) return false;
  if (incoming?.status === "Accepted") return false;
  const history = Array.isArray(incoming?.acceptedVersions) ? incoming.acceptedVersions : [];
  return history.some((snap) => snap && quoteVersion(/** @type {{ version?: unknown }} */ (snap)) === current);
}

/**
 * A stable description of the prices on screen, so a later edit cannot be
 * accepted as if the customer had seen it.
 * @param {VersionQuote | null | undefined} quote
 * @param {unknown} [selectedOptionId]
 */
export function acceptanceFingerprint(quote, selectedOptionId) {
  const view = pricedView(quote, selectedOptionId);
  return JSON.stringify([
    quoteVersion(quote),
    view.selectedOptionId || "",
    view.vatEnabled,
    roundMoney(view.subtotal),
    roundMoney(view.vat),
    roundMoney(view.total),
    roundMoney(view.deposit),
    roundMoney(view.depositPercent),
    view.depositCovers || "",
    view.notIncluded || "",
    view.priceAssumes || "",
    view.stagePayments,
    view.items.map((item) => ({
      type: item.type,
      description: item.description,
      quantity: roundMoney(item.quantity),
      unit: item.unit,
      rate: roundMoney(item.rate),
    })),
  ]);
}

/**
 * @param {VersionQuote | null | undefined} quote
 * @param {unknown} [selectedOptionId]
 * @returns {{ total: number, vat: number, deposit: number }}
 */
export function seenMoney(quote, selectedOptionId) {
  const view = pricedView(quote, selectedOptionId);
  return {
    total: roundMoney(view.total),
    vat: roundMoney(view.vat),
    deposit: roundMoney(view.deposit),
  };
}

/**
 * True when the prices just loaded are the prices the customer is accepting.
 * @param {VersionQuote | null | undefined} quote
 * @param {{
 *   selectedOptionId?: unknown,
 *   fingerprint?: unknown,
 *   total?: unknown,
 *   vat?: unknown,
 *   deposit?: unknown
 * } | null | undefined} seen
 */
export function seenPricesMatch(quote, seen) {
  if (!seen) return true;
  const view = pricedView(quote, seen.selectedOptionId);
  const same = (left, right) => roundMoney(left) === roundMoney(right);
  if (seen.total != null && !same(view.total, seen.total)) return false;
  if (seen.vat != null && !same(view.vat, seen.vat)) return false;
  if (seen.deposit != null && !same(view.deposit, seen.deposit)) return false;
  if (seen.fingerprint && seen.fingerprint !== acceptanceFingerprint(quote, seen.selectedOptionId)) return false;
  return true;
}

/**
 * Keep a newer version that is only on this phone when the cloud copy
 * does not have it yet. An older local copy does not win.
 * @param {readonly VersionQuote[]} localQuotes
 * @param {readonly unknown[]} cloudQuotes
 * @returns {VersionQuote[]}
 */
export function mergeCloudQuotes(localQuotes, cloudQuotes) {
  const localList = Array.isArray(localQuotes) ? localQuotes : [];
  const cloudList = Array.isArray(cloudQuotes) ? cloudQuotes : [];
  /** @type {Map<string, VersionQuote>} */
  const localById = new Map(
    localList.filter(isRecord).map((quote) => [String(quote.id ?? ""), /** @type {VersionQuote} */ (quote)])
  );
  return cloudList.filter(isRecord).map((cloud) => {
    const row = /** @type {VersionQuote} */ (cloud);
    const local = localById.get(String(row.id));
    if (!local) return row;
    if (quoteVersion(local) > quoteVersion(row) && quoteHasFrozenHistory(local)) return local;
    const localStored = Array.isArray(local.acceptedVersions) ? local.acceptedVersions.length : 0;
    const cloudStored = Array.isArray(row.acceptedVersions) ? row.acceptedVersions.length : 0;
    if (quoteVersion(local) === quoteVersion(row) && localStored > cloudStored) {
      return {
        ...row,
        acceptedVersions: local.acceptedVersions,
        startWithinCancellation:
          typeof row.startWithinCancellation === "boolean"
            ? row.startWithinCancellation
            : local.startWithinCancellation,
      };
    }
    return cloud;
  });
}
