// A polite reminder for an invoice that is past its due date.
// Nothing is sent by itself: the trade taps a button and their own WhatsApp or
// text messages opens with the words filled in, so they can check it first.

import { displayInvoiceStatus } from "./invoice-rules.mjs";
import { formatLondonDate } from "./london-date.mjs";
import { normalizePhoneNumber } from "./share-rules.mjs";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days after this many late, the reminder also asks when they expect to pay. */
export const FIRMER_AFTER_DAYS = 14;

/**
 * Whole days between the due date and today (both YYYY-MM-DD). 0 or less is not late.
 * @param {unknown} dueDate
 * @param {unknown} today
 */
export function daysOverdue(dueDate, today) {
  const due = String(dueDate || "").slice(0, 10);
  const now = String(today || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || !/^\d{4}-\d{2}-\d{2}$/.test(now)) return 0;
  return Math.round((Date.parse(`${now}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / DAY_MS);
}

/**
 * Sent invoices past their due date with money still owed, most late first.
 * @template {{ status?: string, dueDate?: string, balanceDue?: number, total?: number }} T
 * @param {T[]} invoices
 * @param {string} today
 * @returns {{ invoice: T, daysLate: number }[]}
 */
export function overdueInvoices(invoices, today) {
  return (Array.isArray(invoices) ? invoices : [])
    .filter((invoice) => displayInvoiceStatus(invoice.status, invoice.dueDate, today) === "Overdue")
    .filter((invoice) => owed(invoice) > 0)
    .map((invoice) => ({ invoice, daysLate: daysOverdue(invoice.dueDate, today) }))
    .sort((a, b) => b.daysLate - a.daysLate);
}

/** @param {{ balanceDue?: number, total?: number }} invoice */
export function owed(invoice) {
  const balance = Number(invoice?.balanceDue);
  if (Number.isFinite(balance)) return Math.max(0, balance);
  return Math.max(0, Number(invoice?.total) || 0);
}

function pounds(value) {
  return `£${Number(value || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dueOn(dueDate) {
  const iso = String(dueDate || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  // Noon UTC is the same calendar day in London all year.
  return formatLondonDate(new Date(`${iso}T12:00:00Z`));
}

/**
 * @typedef {object} ReminderParams
 * @property {string} [clientName]
 * @property {string} [clientPhone]
 * @property {string} [companyName]
 * @property {string} [ownerName]
 * @property {string} [invoiceNumber]
 * @property {string} [title]
 * @property {number} [amount]
 * @property {string} [dueDate]
 * @property {number} [daysLate]
 * @property {string} [link]
 */

/** @param {ReminderParams} params */
export function paymentReminderMessage(params) {
  const first = String(params.clientName || "").trim().split(/\s+/)[0] || "there";
  const number = String(params.invoiceNumber || "").trim();
  const job = String(params.title || "").trim();
  const due = dueOn(params.dueDate);
  const signOff = String(params.ownerName || "").trim().split(/\s+/)[0] || String(params.companyName || "").trim();

  const what = [number ? `invoice ${number}` : "the invoice", job ? `for ${job}` : "", `(${pounds(params.amount)})`]
    .filter(Boolean)
    .join(" ");
  const lines = [
    `Hi ${first}, just a friendly reminder that ${what} ${due ? `was due on ${due}` : "is now due"}.`,
    "If it's already on its way, thank you, and please ignore this.",
  ];
  if ((Number(params.daysLate) || 0) >= FIRMER_AFTER_DAYS) {
    lines.push("If there's a problem, just let me know when you expect to pay and we can sort it out.");
  }
  if (params.link) lines.push(`The invoice and payment details are here: ${params.link}`);
  lines.push("Thanks.");
  if (signOff) lines.push(signOff);
  return lines.join("\n");
}

/** @param {ReminderParams} params */
export function reminderWhatsAppUrl(params) {
  const text = encodeURIComponent(paymentReminderMessage(params));
  const phone = normalizePhoneNumber(params.clientPhone || "");
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

/** @param {ReminderParams} params */
export function reminderSmsUrl(params) {
  const phone = normalizePhoneNumber(params.clientPhone || "");
  return `sms:${phone ? `+${phone}` : ""}?&body=${encodeURIComponent(paymentReminderMessage(params))}`;
}
