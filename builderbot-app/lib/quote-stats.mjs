// The sums behind the dashboard and customer figures, in one place so the two
// pages cannot disagree.
import { roundMoney } from "./quote-rules.mjs";
import { quoteHasExpired } from "./quote-follow.mjs";
import { normalizeStoredStatus } from "./invoice-rules.mjs";

const DEMO_TOKEN = /^[qi]_demo/i;
const DEMO_NAME = /^(?:demo|sample|example)(?:\s+(?:customer|client|quote))?$/i;

/** @param {unknown} value */
function clean(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

/** @param {unknown} value */
function phoneKey(value) {
  const digits = String(value ?? "").replace(/\D/g, "").replace(/^(?:0044|44)(?=\d{10}$)/, "0");
  return digits.length >= 10 ? digits : "";
}

/**
 * An example record: the built-in samples, or anything under the name
 * "Demo Customer". A real customer called "Demo Kitchens Ltd" is not one.
 * @param {{ token?: unknown, clientName?: unknown, name?: unknown } | null | undefined} record
 */
export function isDemoRecord(record) {
  if (!record) return false;
  return DEMO_TOKEN.test(String(record.token || "")) || DEMO_NAME.test(clean(record.clientName ?? record.name));
}

/**
 * Leave the examples out of the figures. When there is nothing but examples,
 * as after "Show me an example", they are kept so the page is not all zeros.
 * @template T
 * @param {T[]} records
 * @returns {T[]}
 */
export function withoutDemo(records, onlyExamples = false) {
  const list = Array.isArray(records) ? records : [];
  return onlyExamples ? list : list.filter((record) => !isDemoRecord(/** @type {any} */ (record)));
}

/**
 * Won, lost, or still open. A quote that ran out with no answer is lost, even
 * when nobody changed its status from Sent.
 * @param {{ status?: string, createdAt?: string, validityDays?: unknown }} quote
 * @param {Date} [now]
 * @param {unknown} [profileValidityDays]
 * @returns {"won" | "lost" | "open" | "draft"}
 */
export function quoteOutcome(quote, now = new Date(), profileValidityDays) {
  const status = quote?.status;
  if (status === "Accepted") return "won";
  if (status === "Rejected" || status === "Expired") return "lost";
  if (status === "Sent" || status === "Viewed") {
    return quoteHasExpired(quote, now, profileValidityDays) ? "lost" : "open";
  }
  return "draft";
}

/**
 * What the customer agreed to pay. The frozen acceptance wins over the quote.
 * @param {{ total?: unknown, acceptedVersions?: Array<{ total?: unknown }> }} quote
 */
export function wonValue(quote) {
  const agreed = Array.isArray(quote?.acceptedVersions) ? quote.acceptedVersions.at(-1) : null;
  const total = Number(agreed?.total);
  return Number.isFinite(total) && total > 0 ? total : Number(quote?.total) || 0;
}

/**
 * @param {Array<any>} quotes
 * @param {Date} [now]
 * @param {unknown} [profileValidityDays]
 */
export function winFigures(quotes, now = new Date(), profileValidityDays) {
  let won = 0;
  let lost = 0;
  let value = 0;
  for (const quote of Array.isArray(quotes) ? quotes : []) {
    const outcome = quoteOutcome(quote, now, profileValidityDays);
    if (outcome === "won") {
      won += 1;
      value += wonValue(quote);
    } else if (outcome === "lost") {
      lost += 1;
    }
  }
  const decided = won + lost;
  return { won, lost, decided, wonTotal: roundMoney(value), winRate: decided > 0 ? Math.round((won / decided) * 100) : 0 };
}

/**
 * Money owed on invoices the customer has actually been sent.
 * @param {Array<{ status?: unknown, balanceDue?: unknown }>} invoices
 */
export function invoicesDueTotal(invoices) {
  return roundMoney(
    (Array.isArray(invoices) ? invoices : [])
      .filter((invoice) => normalizeStoredStatus(invoice?.status) === "Sent")
      .reduce((sum, invoice) => sum + Math.max(0, Number(invoice?.balanceDue) || 0), 0)
  );
}

/**
 * The one customer a quote belongs to. A link to a saved customer always wins.
 * With no link, or a link to a customer who has since gone, the email, mobile,
 * then name decide. Two customers with one name never both get the money.
 * @template {{ id: string, name?: string, phone?: string, email?: string }} C
 * @param {{ customerId?: string, clientName?: string, clientEmail?: string, clientPhone?: string }} quote
 * @param {C[]} customers
 * @returns {string} customer id, or ""
 */
export function quoteCustomerId(quote, customers) {
  const list = Array.isArray(customers) ? customers : [];
  if (quote?.customerId && list.some((customer) => customer.id === quote.customerId)) return quote.customerId;
  const name = clean(quote?.clientName);
  const email = clean(quote?.clientEmail);
  const phone = phoneKey(quote?.clientPhone);
  const sameName = name ? list.filter((customer) => clean(customer.name) === name) : [];
  const sameContact = (/** @type {C} */ customer) =>
    Boolean((email && clean(customer.email) === email) || (phone && phoneKey(customer.phone) === phone));
  const match = sameName.find(sameContact) || sameName[0] || list.find(sameContact);
  return match ? match.id : "";
}

/** @param {number} count @param {string} one */
export function countLabel(count, one) {
  return `${count} ${one}${count === 1 ? "" : "s"}`;
}
