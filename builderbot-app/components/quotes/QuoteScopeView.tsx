import { includedFromItems, scopeLines } from "@/lib/quote-scope.mjs";

type ScopeQuote = {
  notes?: string;
  items?: Array<{ description?: string; type?: string }>;
};

/** "What's included" built from the job lines, for a quote with no written scope. */
export function IncludedFromLines({ quote }: { quote: ScopeQuote }) {
  const lines = includedFromItems(quote);
  if (lines.length === 0) return null;
  return (
    <div className="quote-included">
      <h2 className="mb-2 text-xs font-extrabold uppercase tracking-widest text-stone-600">What&apos;s included</h2>
      <ul className="space-y-1 rounded-xl border border-stone-200 bg-stone-50 p-4 text-sm leading-relaxed text-stone-800">
        {lines.map((line) => (
          <li key={line} className="flex gap-2 wrap-break-word">
            <span aria-hidden="true">•</span>
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** "This price assumes" and "Not included", shown next to the price. */
export function PriceAssumptions({ priceAssumes, notIncluded }: { priceAssumes?: string; notIncluded?: string }) {
  const assumes = scopeLines(priceAssumes);
  const excluded = scopeLines(notIncluded);
  if (assumes.length === 0 && excluded.length === 0) return null;
  return (
    <div className="quote-assumptions grid gap-3 sm:grid-cols-2">
      {assumes.length > 0 ? (
        <NoteList title="This price assumes" lines={assumes} tone="amber" />
      ) : null}
      {excluded.length > 0 ? <NoteList title="Not included" lines={excluded} tone="stone" /> : null}
    </div>
  );
}

function NoteList({ title, lines, tone }: { title: string; lines: string[]; tone: "amber" | "stone" }) {
  const box = tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-950" : "border-stone-200 bg-stone-50 text-stone-800";
  return (
    <div className={`rounded-xl border p-4 ${box}`}>
      <h2 className="mb-2 text-xs font-extrabold uppercase tracking-widest">{title}</h2>
      <ul className="space-y-1 text-sm leading-relaxed">
        {lines.map((line) => (
          <li key={line} className="flex gap-2 wrap-break-word">
            <span aria-hidden="true">•</span>
            <span className="min-w-0">{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
