"use client";

import Link from "next/link";
import { BellRing } from "lucide-react";
import { useBusinessProfile, useInvoiceList, useSiteOrigin } from "@/lib/live-store";
import { useTodayIso } from "@/components/invoices/useTodayIso";
import { owed, overdueInvoices } from "@/lib/payment-reminder.mjs";
import { ReminderButtons, reminderParams } from "@/components/invoices/PaymentReminder";

function lateLabel(days: number) {
  return days === 1 ? "1 day late" : `${days} days late`;
}

/**
 * Invoices past their due date with money still owed. One tap opens a polite
 * reminder in WhatsApp or text messages. Nothing is sent by itself.
 */
export default function OverdueInvoices() {
  const invoices = useInvoiceList();
  const profile = useBusinessProfile();
  const origin = useSiteOrigin();
  const today = useTodayIso();
  if (!today) return null;
  const rows = overdueInvoices(invoices, today).slice(0, 5);
  if (rows.length === 0) return null;

  return (
    <section className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 sm:p-5" aria-labelledby="overdue-heading">
      <h2 id="overdue-heading" className="flex items-center gap-2 text-base font-black text-rose-950">
        <BellRing className="h-5 w-5" aria-hidden="true" />
        Waiting to be paid
      </h2>
      <p className="mt-0.5 text-xs text-rose-900">
        Past the due date. A friendly reminder now keeps things easy for the next job.
      </p>
      <ul className="mt-3 space-y-3">
        {rows.map(({ invoice, daysLate }) => (
          <li key={invoice.id} className="rounded-xl border border-rose-200 bg-white p-3">
            <Link href={`/invoices/${encodeURIComponent(invoice.id)}`} className="flex min-h-11 items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">{invoice.clientName || "Customer"}</span>
                <span className="block truncate text-xs text-stone-600">
                  {invoice.number} · {invoice.title}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-bold tabular-nums text-ink">
                  £{owed(invoice).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <span className="block text-xs font-semibold text-rose-800">{lateLabel(daysLate)}</span>
              </span>
            </Link>
            <ReminderButtons params={reminderParams(invoice, profile, origin, daysLate)} where="dashboard" />
          </li>
        ))}
      </ul>
    </section>
  );
}
