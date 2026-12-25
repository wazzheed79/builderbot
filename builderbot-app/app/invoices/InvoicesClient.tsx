"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BellRing, Download, PoundSterling } from "lucide-react";
import { displayInvoiceStatus, formatUkDate } from "@/lib/invoice-rules.mjs";
import { formatGbp } from "@/lib/quote-print.mjs";
import { ReminderButtons, reminderParams } from "@/components/invoices/PaymentReminder";
import { daysOverdue, overdueInvoices, owed } from "@/lib/payment-reminder.mjs";
import { countLabel } from "@/lib/quote-stats.mjs";
import { fillInvoicePaymentDetails } from "@/lib/storage";
import { useBusinessProfile, useClientReady, useInvoiceList, useSiteOrigin } from "@/lib/live-store";
import { useTodayIso } from "@/components/invoices/useTodayIso";
import { buildXeroInvoiceCsv, xeroFileName } from "@/lib/xero-export.mjs";

function tone(status: string) {
  if (status === "Paid") return "bg-emerald-100 text-emerald-800";
  if (status === "Overdue") return "bg-rose-100 text-rose-800";
  if (status === "Draft") return "bg-stone-100 text-stone-700";
  return "bg-amber-100 text-amber-950";
}

export default function InvoicesClient() {
  const ready = useClientReady();
  const invoices = useInvoiceList();
  const profile = useBusinessProfile();
  const origin = useSiteOrigin();
  const today = useTodayIso();
  const overdue = today ? overdueInvoices(invoices, today) : [];
  const overdueTotal = overdue.reduce((sum, row) => sum + owed(row.invoice), 0);

  // Unpaid invoices made before the bank details were in Settings pick them up here.
  useEffect(() => {
    if (ready) fillInvoicePaymentDetails();
  }, [ready, invoices, profile]);

  const downloadXeroCsv = () => {
    const csv = buildXeroInvoiceCsv(invoices);
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = xeroFileName(today);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (!ready) {
    return <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-stone-600">Loading invoices…</div>;
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-ink sm:text-3xl">Invoices</h1>
          <p className="mt-1 text-sm text-stone-600">
            Made from a quote. Send a link, then mark it paid when the money arrives.
          </p>
        </div>
        <PoundSterling className="h-8 w-8 shrink-0 text-clay-700" aria-hidden="true" />
      </div>

      {overdue.length > 0 && (
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-950">
          <BellRing className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {countLabel(overdue.length, "invoice")} overdue, {formatGbp(overdueTotal)} owed. Send a reminder from the invoice below.
          </span>
        </p>
      )}

      {invoices.length > 0 && (
        <div className="mt-4">
          <button
            type="button"
            onClick={downloadXeroCsv}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink transition hover:border-clay-300"
          >
            <Download className="h-4 w-4" />
            Download CSV for Xero
          </button>
          <p className="mt-1.5 text-xs text-stone-500">
            In Xero, go to Invoices, then Import. Account code 200 (Sales) is used. Check it matches your Xero chart of accounts.
          </p>
        </div>
      )}

      {invoices.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6 text-center">
          <p className="font-bold text-ink">No invoices yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-stone-600">
            Open a quote you have sent, then tap Create invoice. The lines, customer, and VAT come across with it.
          </p>
          <Link
            href="/quotes"
            className="mt-4 inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-700 px-5 font-bold text-white"
          >
            Go to quotes
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {invoices.map((invoice) => {
            const status = today ? displayInvoiceStatus(invoice.status, invoice.dueDate, today) : invoice.status;
            const late = status === "Overdue" && owed(invoice) > 0 ? daysOverdue(invoice.dueDate, today) : 0;
            return (
              <li
                key={invoice.id}
                className={`rounded-2xl border bg-white shadow-xs transition hover:border-clay-300 ${
                  late > 0 ? "border-rose-300" : "border-stone-200"
                }`}
              >
                <Link href={`/invoices/${invoice.id}`} className="block rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-sm font-black text-ink">{invoice.number}</p>
                      <p className="mt-1 truncate font-bold text-ink">{invoice.title}</p>
                      <p className="truncate text-sm text-stone-600">{invoice.clientName}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${tone(status)}`}>{status}</span>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
                    <p className={`text-xs ${late > 0 ? "font-bold text-rose-800" : "text-stone-500"}`}>
                      Due {formatUkDate(invoice.dueDate) || "—"}
                      {late > 0 ? ` · ${countLabel(late, "day")} late` : ""}
                      {invoice.optionLabel ? ` · ${invoice.optionLabel}` : ""}
                    </p>
                    <p className="text-lg font-black tabular-nums text-ink">{formatGbp(invoice.balanceDue)}</p>
                  </div>
                </Link>
                {late > 0 && (
                  <div className="border-t border-rose-100 px-4 pb-4 pt-2">
                    <ReminderButtons params={reminderParams(invoice, profile, origin, late)} where="invoice" />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

