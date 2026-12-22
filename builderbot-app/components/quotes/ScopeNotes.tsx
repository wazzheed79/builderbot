"use client";

import { useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import {
  ASSUMPTION_SUGGESTIONS,
  NOT_INCLUDED_SUGGESTIONS,
  SCOPE_NOTE_MAX,
  addScopeLine,
} from "@/lib/quote-scope.mjs";

type Props = {
  notIncluded: string;
  priceAssumes: string;
  disabled?: boolean;
  onNotIncluded: (value: string) => void;
  onPriceAssumes: (value: string) => void;
};

/**
 * Optional "This price assumes…" and "Not included" notes. Written before the
 * job so a quick quote does not turn into an argument halfway through.
 */
export default function ScopeNotes({ notIncluded, priceAssumes, disabled, onNotIncluded, onPriceAssumes }: Props) {
  const filled = Boolean(notIncluded.trim() || priceAssumes.trim());
  const [open, setOpen] = useState(false);
  const shown = open || filled;

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-4" aria-labelledby="scope-notes-heading">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={shown}
        aria-controls="scope-notes-body"
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left"
      >
        <span>
          <span id="scope-notes-heading" className="block text-sm font-bold text-ink">
            What the price assumes, and what&apos;s not included
          </span>
          <span className="block text-xs text-stone-600">
            Optional. Saves awkward chats halfway through a job.
          </span>
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-stone-500 transition-transform ${shown ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {shown ? (
        <div id="scope-notes-body" className="mt-3 space-y-4">
          <NoteBox
            id="price-assumes"
            label="This price assumes"
            placeholder="Boards sound; any rot priced separately"
            value={priceAssumes}
            suggestions={ASSUMPTION_SUGGESTIONS}
            disabled={disabled}
            onChange={onPriceAssumes}
          />
          <NoteBox
            id="not-included"
            label="Not included"
            placeholder="Skip hire, redecorating after"
            value={notIncluded}
            suggestions={NOT_INCLUDED_SUGGESTIONS}
            disabled={disabled}
            onChange={onNotIncluded}
          />
          <p className="text-[11px] leading-snug text-stone-500">
            Both show on the customer&apos;s quote and printout, next to the price. One point per line.
          </p>
        </div>
      ) : null}
    </section>
  );
}

function NoteBox({
  id,
  label,
  placeholder,
  value,
  suggestions,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  suggestions: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const unused = suggestions.filter((line) => !value.toLowerCase().includes(line.toLowerCase()));
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-stone-700">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        rows={2}
        maxLength={SCOPE_NOTE_MAX}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value.slice(0, SCOPE_NOTE_MAX))}
        placeholder={placeholder}
        className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-base leading-snug disabled:opacity-60"
      />
      {!disabled && unused.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {unused.map((line) => (
            <button
              key={line}
              type="button"
              onClick={() => onChange(addScopeLine(value, line))}
              className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-full border border-stone-300 bg-white px-3 text-left text-xs font-semibold text-stone-700"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{line}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
