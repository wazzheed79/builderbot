"use client";

import { useState } from "react";
import Link from "next/link";
import { hasBusinessName } from "@/lib/business-name.mjs";
import { getBusinessProfile, saveBusinessProfile } from "@/lib/storage";

/**
 * Shown where a quote cannot be sent yet. The business name is the only thing
 * needed, so it can be typed right here. Everything else in Settings is optional.
 */
export function BusinessNamePrompt({ className = "" }: { className?: string }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const companyName = name.replace(/\s+/g, " ").trim();
    if (!hasBusinessName(companyName)) {
      setError("Type the name your customer will see on the quote.");
      return;
    }
    setSaving(true);
    setError("");
    const result = await saveBusinessProfile({ ...getBusinessProfile(), companyName });
    setSaving(false);
    if (!result.ok) setError(result.error);
  };

  return (
    <form
      onSubmit={save}
      noValidate
      className={`rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950 ${className}`}
    >
      <label htmlFor="quick-business-name" className="block font-bold">
        Your business name, so the customer knows who the quote is from
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <input
          id="quick-business-name"
          type="text"
          autoComplete="organization"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Boylen Plumbing"
          className="min-h-12 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-base text-ink"
        />
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl bg-clay-700 px-4 font-bold text-white hover:bg-clay-800 disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save name"}
        </button>
      </div>
      {error && (
        <p className="mt-2 font-semibold text-red-800" role="alert">
          {error}
        </p>
      )}
      <p className="mt-2 text-xs text-amber-900">
        That is all you need to send. Phone, address, logo, and bank details are optional, in{" "}
        <Link href="/settings" className="font-bold text-clay-800 underline">
          Settings
        </Link>
        .
      </p>
    </form>
  );
}
