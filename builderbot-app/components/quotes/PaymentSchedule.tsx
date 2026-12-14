import { PaymentScheduleView } from "@/lib/payment-schedule-view.mjs";
import type { StagePayment } from "@/lib/storage";

/** Deposit, what it covers, stage payments, and the balance left on completion. */
export default function PaymentSchedule({
  total,
  depositPercent,
  depositCovers,
  stagePayments,
  variant = "document",
  vatCharged = false,
}: {
  total: number;
  depositPercent: number;
  depositCovers?: string;
  stagePayments?: StagePayment[];
  variant?: "document" | "modal" | "banner";
  /** Words only. True adds "incl. VAT" so the percent is not read as the VAT rate. */
  vatCharged?: boolean;
}) {
  return (
    <PaymentScheduleView
      total={total}
      depositPercent={depositPercent}
      depositCovers={depositCovers || ""}
      stagePayments={stagePayments || []}
      variant={variant}
      vatCharged={vatCharged}
    />
  );
}
