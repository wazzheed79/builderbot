import { createElement } from "react";
import { paymentScheduleLines, scheduleForCustomer } from "./payment-schedule.mjs";

const VARIANT_CLASS = {
  document: "max-w-full space-y-1 text-xs text-slate-600 wrap-break-word",
  modal: "max-w-full space-y-1 wrap-break-word rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-slate-800",
  banner: "max-w-full space-y-1 text-sm text-emerald-50 wrap-break-word",
};

/**
 * The payment block on the customer quote, its printout, the accept box, and the accepted banner.
 * @param {{
 *   total?: number,
 *   depositPercent?: number,
 *   depositCovers?: string,
 *   stagePayments?: { label?: string, percent?: number, due?: string }[],
 *   variant?: "document" | "modal" | "banner",
 *   vatCharged?: boolean,
 * }} props
 */
export function PaymentScheduleView({
  total = 0,
  depositPercent = 0,
  depositCovers = "",
  stagePayments = [],
  variant = "document",
  vatCharged = false,
}) {
  const schedule = scheduleForCustomer({ total, depositPercent, depositCovers, stagePayments });
  const lines = paymentScheduleLines(schedule, { vatCharged });
  const heading = schedule.hasStages ? "Payment schedule" : "Payment & Deposit Terms:";
  const headingClass =
    variant === "banner"
      ? "font-semibold text-white"
      : variant === "modal"
        ? "font-semibold text-slate-900"
        : "font-semibold text-slate-700";
  return createElement(
    "div",
    {
      "data-payment-schedule": variant,
      className: VARIANT_CLASS[variant] || VARIANT_CLASS.document,
    },
    createElement("p", { className: headingClass }, heading),
    ...lines.map((line, index) =>
      createElement("p", { key: `${index}-${line.text}` }, line.bullet ? `• ${line.text}` : line.text)
    )
  );
}
