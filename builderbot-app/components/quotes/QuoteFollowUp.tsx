"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageCircle, XCircle } from "lucide-react";
import { viewLabel, reminderDue, quoteHasExpired } from "@/lib/quote-follow.mjs";
import { hasBusinessName } from "@/lib/business-name.mjs";
import { getWhatsAppFollowUpUrl } from "@/lib/share";
import { useClientReady, useSiteOrigin } from "@/lib/live-store";
import { getBusinessProfile, updateQuoteStatus, type Quote } from "@/lib/storage";

/** Saved on the quote when the trade closes it. Customers decline on the link with their own words. */
export const MARKED_LOST_REASON = "Marked as lost by the trade";

export function QuoteFollowUp({
  quote,
  companyName,
  alwaysOfferClose = false,
}: {
  quote: Quote;
  companyName?: string;
  /** On the quote itself, offer They said no straight away, not only when a reminder is due. */
  alwaysOfferClose?: boolean;
}) {
  const origin = useSiteOrigin();
  const ready = useClientReady();
  const [confirmLost, setConfirmLost] = useState(false);
  const label = viewLabel(quote);
  const validity = ready ? getBusinessProfile().quoteValidityDays : undefined;
  // Dates only after load, so the server render stays the same every time.
  const now = ready ? new Date() : null;
  const due = Boolean(now) && reminderDue(quote, now!, validity) && Boolean(origin);
  const open = quote.status === "Sent" || quote.status === "Viewed";
  const offerClose = Boolean(now) && open && !quoteHasExpired(quote, now!, validity) && (due || alwaysOfferClose);

  const markLost = () => {
    updateQuoteStatus(quote.id, "Rejected", { reason: MARKED_LOST_REASON });
    setConfirmLost(false);
  };
  const href = due
    ? getWhatsAppFollowUpUrl(
        {
          quoteId: quote.id,
          token: quote.token,
          clientName: quote.clientName,
          clientPhone: quote.clientPhone,
          quoteTitle: quote.title,
          companyName: companyName || "",
          total: quote.total,
          deposit: quote.deposit,
          depositPercent: quote.depositPercent,
        },
        origin
      )
    : "";

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-stone-600">{label}</span>
      {ready && due && !hasBusinessName(companyName) && (
        <Link href="/settings" className="inline-flex min-h-11 items-center text-xs font-bold text-clay-800 underline">
          Add your business name in Settings before sending your first quote
        </Link>
      )}
      {ready && due && hasBusinessName(companyName) && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-clay-700 px-3 py-2 text-xs font-bold text-white"
        >
          <MessageCircle className="h-3.5 w-3.5" />
          Send a reminder
        </a>
      )}
      {offerClose && !confirmLost && (
        <button
          type="button"
          onClick={() => setConfirmLost(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50"
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          They said no
        </button>
      )}
      {offerClose && confirmLost && (
        <span className="inline-flex flex-wrap items-center gap-2 text-xs text-stone-700">
          <span>Close this quote as lost? No more reminders.</span>
          <button
            type="button"
            onClick={markLost}
            className="inline-flex min-h-11 items-center rounded-xl bg-stone-800 px-3 py-2 font-bold text-white"
          >
            Yes, close it
          </button>
          <button
            type="button"
            onClick={() => setConfirmLost(false)}
            className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 bg-white px-3 py-2 font-bold text-ink"
          >
            Keep it open
          </button>
        </span>
      )}
    </div>
  );
}
