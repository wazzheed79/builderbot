"use client";

import { AlertTriangle } from "lucide-react";
import { suggestEmailFix } from "@/lib/email-typo.mjs";

/**
 * Shows "Did you mean jane@gmail.com?" under an email box when the address
 * looks like a common slip (gamil.com, hotmial.co.uk), with a button to fix it.
 * Shows nothing when the address looks fine.
 */
export default function EmailTypoHint({
  email,
  onFix,
  id,
}: {
  email: string;
  onFix: (fixed: string) => void;
  id?: string;
}) {
  const suggestion = suggestEmailFix(email);
  if (!suggestion) return null;
  return (
    <div
      id={id}
      role="status"
      aria-live="polite"
      className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
    >
      <span className="flex min-w-[12rem] flex-1 items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 [overflow-wrap:break-word]">
          Did you mean <strong>{suggestion}</strong>?
        </span>
      </span>
      <button
        type="button"
        onClick={() => onFix(suggestion)}
        className="ml-auto inline-flex min-h-11 items-center rounded-lg border border-amber-300 bg-white px-3 text-sm font-bold text-ink hover:bg-amber-100"
      >
        Use this
      </button>
    </div>
  );
}
