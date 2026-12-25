"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, MessageSquare, Printer, RotateCcw, Send, Star, Trash2 } from "lucide-react";
import InvoiceDocument from "@/components/invoices/InvoiceDocument";
import { useTodayIso } from "@/components/invoices/useTodayIso";
import LineItemEditor from "@/components/quotes/LineItemEditor";
import { callOutLine } from "@/lib/call-out.mjs";
import { displayInvoiceStatus, invoiceTotals, markInvoiceUnpaid, needsPaymentDetails, paymentDetails, withPaymentDetails } from "@/lib/invoice-rules.mjs";
import { getWhatsAppInvoiceShareUrl } from "@/lib/share";
import {
  deleteInvoice,
  fillInvoicePaymentDetails,
  getBusinessProfile,
  getPricingMemory,
  saveInvoice,
  saveJob,
  type Invoice,
  type LineItem,
} from "@/lib/storage";
import { useBusinessProfile, useClientReady, useInvoiceList, useJobList, useSiteOrigin } from "@/lib/live-store";
import RebookPicker from "@/components/jobs/RebookPicker";
import PaymentReminder from "@/components/invoices/PaymentReminder";
import { daysOverdue, owed } from "@/lib/payment-reminder.mjs";
import { captureEvent } from "@/lib/analytics";
import { cleanReviewUrl, reviewSmsUrl, reviewWhatsAppUrl } from "@/lib/review-request.mjs";

export default function InvoiceEditorClient({ invoiceId }: { invoiceId: string }) {
  const ready = useClientReady();
  const invoices = useInvoiceList();
  const jobs = useJobList();
  const today = useTodayIso();
  const origin = useSiteOrigin();
  const router = useRouter();
  const stored = invoices.find((invoice) => invoice.id === invoiceId);
  const [edits, setEdits] = useState<Invoice | null>(null);
  const [notice, setNotice] = useState("");
  const profile = useBusinessProfile();
  const current = edits && edits.id === stored?.id ? edits : stored ?? null;
  // An unpaid invoice made before the bank details were in Settings shows them now.
  const draft = current && needsPaymentDetails(current, profile) ? withPaymentDetails(current, profile) : current;
  const setDraft = (next: Invoice) => setEdits(next);

  // Save them too, so the customer's link says the same as this page.
  useEffect(() => {
    if (ready) fillInvoicePaymentDetails();
  }, [ready, invoices, profile]);

  if (!ready) {
    return <div className="mx-auto max-w-3xl px-4 py-12 text-sm text-stone-600">Loading invoice…</div>;
  }
  if (!draft) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <p className="font-bold text-ink">That invoice is not on this phone.</p>
        <Link href="/invoices" className="mt-4 inline-flex min-h-12 items-center font-bold text-clay-800 underline">
          Back to invoices
        </Link>
      </div>
    );
  }

  const statusLabel = today ? displayInvoiceStatus(draft.status, draft.dueDate, today) : draft.status;
  const locked = draft.status === "Paid";
  const rebookJob =
    jobs.find((job) => job.id === draft.jobId) ||
    (draft.quoteId ? jobs.find((job) => job.quoteId === draft.quoteId) : undefined);
  const link = origin && draft.token ? `${origin}/i/${draft.token}` : "";
  const figures = invoiceTotals(draft.items, draft.vatEnabled, locked ? draft.total : 0);
  const shown: Invoice = {
    ...draft,
    ...figures,
    balanceDue: locked ? 0 : figures.balanceDue,
    depositPaid: locked ? figures.total : figures.depositPaid,
  };

  const persist = (next: Invoice, message: string) => {
    const saved = saveInvoice(next);
    setDraft(saved);
    setNotice(message);
  };

  const updateItem = (id: string, field: keyof LineItem, value: string | number) => {
    const items = draft.items.map((item) => {
      if (item.id !== id || item[field] === value) return item;
      const clearsSource = field === "rate" || field === "description" || field === "unit";
      return {
        ...item,
        [field]: value,
        usualPrice: clearsSource ? false : item.usualPrice,
        rateSource: clearsSource ? undefined : item.rateSource,
      };
    });
    if (items.every((item, index) => item === draft.items[index])) return;
    setDraft({ ...draft, items });
  };

  const shareUrl = getWhatsAppInvoiceShareUrl({
    invoiceId: draft.number,
    link: link || undefined,
    clientName: draft.clientName,
    clientPhone: draft.clientPhone,
    title: draft.title,
    companyName: draft.companyName,
    contractorName: draft.ownerName,
    total: shown.total,
    balanceDue: shown.balanceDue,
    dueDate: draft.dueDate,
    bankName: draft.bankName,
    bankSortCode: draft.bankSortCode,
    bankAccountNumber: draft.bankAccountNumber,
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="no-print mb-4 flex items-center justify-between gap-3">
        <Link href="/invoices" className="inline-flex min-h-11 items-center text-sm font-bold text-clay-800 underline">
          All invoices
        </Link>
        <span className="font-mono text-sm font-black text-ink">{draft.number}</span>
      </div>

      <div className="no-print space-y-3 rounded-2xl border border-stone-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-bold text-ink">
            Issue date
            <input
              type="date"
              value={draft.issueDate || ""}
              disabled={locked}
              onChange={(event) => setDraft({ ...draft, issueDate: event.target.value })}
              className="mt-1 min-h-12 w-full rounded-xl border border-stone-300 px-3"
            />
          </label>
          <label className="block text-sm font-bold text-ink">
            Due date
            <input
              type="date"
              value={draft.dueDate || ""}
              disabled={locked}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
              className="mt-1 min-h-12 w-full rounded-xl border border-stone-300 px-3"
            />
          </label>
        </div>
        <label className="flex min-h-12 items-center gap-2 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            checked={draft.vatEnabled}
            disabled={locked}
            onChange={(event) => setDraft({ ...draft, vatEnabled: event.target.checked })}
            className="h-5 w-5"
          />
          Charge 20% VAT
          {draft.vatEnabled
            ? ". Line prices are excluding VAT."
            : ". No VAT is added. The total is what the customer pays."}
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            disabled={locked}
            onClick={() => persist(draft, "Invoice saved.")}
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-clay-700 px-4 font-bold text-white disabled:opacity-50"
          >
            Save changes
          </button>
          <a
            href={shareUrl}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              // Opens WhatsApp with the invoice link. A draft is marked as sent at the same time.
              if (draft.status === "Draft") {
                persist({ ...draft, status: "Sent" }, "WhatsApp opened. The invoice is marked as sent.");
              } else {
                setNotice("WhatsApp opened with the invoice link.");
              }
              captureEvent("invoice_sent_whatsapp");
            }}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 font-bold text-white"
          >
            <Send className="h-4 w-4" />
            {draft.status === "Draft" ? "Send invoice on WhatsApp" : "Send again on WhatsApp"}
          </a>
          <button
            type="button"
            onClick={() => {
              if (link) navigator.clipboard?.writeText(link).catch(() => {});
              setNotice(link ? "Customer link copied." : "Save the invoice, then copy the link.");
            }}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink"
          >
            <Copy className="h-4 w-4" />
            Copy customer link
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink"
          >
            <Printer className="h-4 w-4" />
            Print or save PDF
          </button>
        </div>
        <div className="border-t border-stone-200 pt-3">
          {draft.status !== "Paid" ? (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`Has ${draft.clientName || "the customer"} paid this invoice in full?`)) return;
                persist(
                  { ...draft, status: "Paid", depositPaid: draft.total, balanceDue: 0, paidAt: new Date().toISOString() },
                  "Marked as paid."
                );
                captureEvent("invoice_marked_paid");
              }}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-sm font-bold text-emerald-900"
            >
              <Check className="h-4 w-4" />
              Mark as paid
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm("Mark this invoice as not paid? The full amount will show as owed again.")) return;
                persist(markInvoiceUnpaid(draft), "Marked as not paid. You can edit and send it again.");
                captureEvent("invoice_marked_unpaid");
              }}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink"
            >
              <RotateCcw className="h-4 w-4" />
              Undo paid (mark as not paid)
            </button>
          )}
        </div>
        {statusLabel === "Overdue" && today && owed(draft) > 0 ? (
          <PaymentReminder invoice={draft} daysLate={daysOverdue(draft.dueDate, today)} origin={origin} />
        ) : null}
        {locked && <ReviewRequest invoice={draft} />}
        {locked && draft.customerId && (
          <RebookPicker
            rebookDue={rebookJob?.rebookDue}
            rebookMonths={rebookJob?.rebookMonths}
            onChange={(fields) => {
              // The reminder lives on the job. Use this invoice's job, or record the finished job now.
              const savedJob = saveJob(
                rebookJob
                  ? { ...rebookJob, ...fields }
                  : {
                      customerId: draft.customerId || "",
                      title: draft.title || "Job",
                      address: draft.clientAddress || "",
                      status: "Invoiced",
                      quoteId: draft.quoteId,
                      ...fields,
                    }
              );
              if (!rebookJob && !draft.quoteId) {
                // Link the new job so the next change updates it instead of adding another.
                setDraft(saveInvoice({ ...draft, jobId: savedJob.id }));
              }
              if (fields.rebookDue) {
                captureEvent("rebook_reminder_set", { months: fields.rebookMonths ?? 0 });
                setNotice("Rebook reminder saved. It will show on your dashboard a month before.");
              } else {
                captureEvent("rebook_reminder_cleared");
                setNotice("Rebook reminder removed.");
              }
            }}
          />
        )}
        <button
          type="button"
          disabled={locked}
          onClick={() => {
            const profile = getBusinessProfile();
            const payment = paymentDetails(profile);
            setDraft({
              ...draft,
              companyName: profile.companyName,
              tradingName: profile.tradingName,
              ownerName: profile.ownerName,
              businessPhone: profile.phone,
              businessEmail: profile.email,
              businessAddress: profile.address,
              vatNumber: profile.vatRegistered ? profile.vatNumber || "" : "",
              bankName: payment.bankName,
              bankSortCode: payment.sortCode,
              bankAccountNumber: payment.accountNumber,
              logoUrl: profile.logoUrl,
              accreditations: profile.accreditations,
              termsAndConditions: profile.termsAndConditions,
            });
            setNotice(
              payment.ready
                ? "Payment details copied from Settings."
                : "Settings has no account number, so this invoice says payment details to follow."
            );
          }}
          className="min-h-11 text-left text-sm font-semibold text-clay-800 underline disabled:opacity-50"
        >
          Use business and payment details from Settings
        </button>
        {draft.status === "Draft" && (
          <button
            type="button"
            onClick={() => {
              deleteInvoice(draft.id);
              router.push("/invoices");
            }}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-700"
          >
            <Trash2 className="h-4 w-4" />
            Delete draft
          </button>
        )}
        {notice && <p className="text-sm font-semibold text-ink">{notice}</p>}
        {link && <p className="break-all text-xs text-stone-500">{link}</p>}
      </div>

      {!locked && (
        <div className="no-print mt-4">
          <LineItemEditor
            heading="Invoice lines"
            items={draft.items}
            isAiDraft={false}
            onAcknowledgeAiDraft={() => {}}
            onAddPrice={(line) =>
              setDraft({
                ...draft,
                items: [...draft.items, { ...line, id: `line-${Date.now()}` }],
              })
            }
            onAddCallOut={() => {
              const line = callOutLine(getPricingMemory());
              if (!line) return;
              const item: LineItem = {
                id: `line-${Date.now()}`,
                type: "labor",
                description: line.description,
                quantity: line.quantity,
                unit: line.unit,
                rate: line.rate,
                rateSource: "settings",
              };
              setDraft({
                ...draft,
                items: [...draft.items, item],
              });
            }}
            onAddItem={(type) =>
              setDraft({
                ...draft,
                items: [
                  ...draft.items,
                  {
                    id: `line-${Date.now()}`,
                    type,
                    description: type === "labor" ? "Labour" : "Materials",
                    quantity: 1,
                    unit: type === "labor" ? "hrs" : "unit",
                    rate: 0,
                  },
                ],
              })
            }
            onUpdateItem={updateItem}
            onDeleteItem={(id) => setDraft({ ...draft, items: draft.items.filter((item) => item.id !== id) })}
          />
        </div>
      )}

      <div className="mt-4">
        <InvoiceDocument invoice={shown} statusLabel={statusLabel} />
      </div>
    </div>
  );
}

/** After a paid job: ask the customer for a review in one tap. Nothing is sent by itself. */
function ReviewRequest({ invoice }: { invoice: Invoice }) {
  const ready = useClientReady();
  if (!ready) return null;
  const profile = getBusinessProfile();
  const reviewUrl = cleanReviewUrl(profile.googleReviewUrl);
  if (!reviewUrl) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-700">
        <p className="flex items-center gap-2 font-bold text-ink">
          <Star className="h-4 w-4 text-clay-700" aria-hidden="true" />
          Ask for a review
        </p>
        <p className="mt-1">
          Add your Google or Checkatrade review link in{" "}
          <Link href="/settings" className="font-semibold text-clay-700 underline">
            Settings
          </Link>{" "}
          and you can send it to {invoice.clientName || "the customer"} in one tap.
        </p>
      </div>
    );
  }
  const params = {
    clientName: invoice.clientName,
    clientPhone: invoice.clientPhone,
    companyName: profile.tradingName || profile.companyName,
    ownerName: profile.ownerName,
    reviewUrl,
  };
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
      <p className="flex items-center gap-2 text-sm font-bold text-ink">
        <Star className="h-4 w-4 text-clay-700" aria-hidden="true" />
        Paid. Ask for a review?
      </p>
      <p className="mt-1 text-sm text-stone-700">
        Opens your messages with a short thank-you and your review link. You check it before it goes.
      </p>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <a
          href={reviewWhatsAppUrl(params)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => captureEvent("review_request_opened")}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#1f8f4e] px-4 text-sm font-bold text-white"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          Ask on WhatsApp
        </a>
        <a
          href={reviewSmsUrl(params)}
          onClick={() => captureEvent("review_request_opened")}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold text-ink"
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          Ask by text
        </a>
      </div>
    </div>
  );
}
