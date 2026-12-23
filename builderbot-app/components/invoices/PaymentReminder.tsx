"use client";

import { BellRing, MessageSquare, Send } from "lucide-react";
import type { Invoice } from "@/lib/storage";
import { useBusinessProfile } from "@/lib/live-store";
import { captureEvent } from "@/lib/analytics";
import { owed, reminderSmsUrl, reminderWhatsAppUrl, type ReminderParams } from "@/lib/payment-reminder.mjs";

export function reminderParams(
  invoice: Invoice,
  profile: { tradingName?: string; companyName?: string; ownerName?: string },
  origin: string,
  daysLate: number
): ReminderParams {
  return {
    clientName: invoice.clientName,
    clientPhone: invoice.clientPhone,
    companyName: profile.tradingName || profile.companyName,
    ownerName: profile.ownerName,
    invoiceNumber: invoice.number,
    title: invoice.title,
    amount: owed(invoice),
    dueDate: invoice.dueDate,
    daysLate,
    link: origin && invoice.token ? `${origin}/i/${invoice.token}` : undefined,
  };
}

/** On an overdue invoice: a polite reminder in one tap. Nothing is sent by itself. */
export default function PaymentReminder({
  invoice,
  daysLate,
  origin,
}: {
  invoice: Invoice;
  daysLate: number;
  origin: string;
}) {
  const profile = useBusinessProfile();
  const params = reminderParams(invoice, profile, origin, daysLate);
  const late = daysLate === 1 ? "1 day" : `${daysLate} days`;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
      <p className="flex items-center gap-2 text-sm font-bold text-ink">
        <BellRing className="h-4 w-4 text-rose-700" aria-hidden="true" />
        {late} overdue. Send a polite reminder?
      </p>
      <p className="mt-1 text-sm text-stone-700">
        Opens your messages with a short, friendly reminder and the invoice link. You check it before it goes.
      </p>
      <ReminderButtons params={params} where="invoice" />
    </div>
  );
}

export function ReminderButtons({ params, where }: { params: ReminderParams; where: "invoice" | "dashboard" }) {
  return (
    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <a
        href={reminderWhatsAppUrl(params)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => captureEvent("payment_reminder_opened", { channel: "whatsapp", where })}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1f8f4e] px-4 text-sm font-bold text-white"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        Remind on WhatsApp
      </a>
      <a
        href={reminderSmsUrl(params)}
        onClick={() => captureEvent("payment_reminder_opened", { channel: "text", where })}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        Remind by text
      </a>
    </div>
  );
}
