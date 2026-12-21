import { tierChangeHeading, visibleTierChanges } from "@/lib/tier-differences.mjs";

/**
 * Short points under a Standard, Better, or Premium price.
 * Rendered as lines inside a button, so the markup stays valid phrasing content.
 * Quotes saved before these points existed show the price alone.
 */
type ShownUpgrade = { text?: unknown; amount?: unknown; amountShown?: unknown };

function upgradeMoney(value: number) {
  return `+£${value.toLocaleString("en-GB", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function TierChangeList({
  label,
  changes,
  items,
  upgrades,
}: {
  label: string;
  changes?: unknown;
  items?: unknown;
  /** Better and Premium written for the job: each upgrade with what it adds. */
  upgrades?: unknown;
}) {
  const priced = (Array.isArray(upgrades) ? (upgrades as ShownUpgrade[]) : [])
    .map((upgrade) => ({
      text: String(upgrade?.text || "").trim(),
      amount: Number(upgrade?.amountShown ?? upgrade?.amount),
    }))
    .filter((upgrade) => upgrade.text && Number.isFinite(upgrade.amount) && upgrade.amount > 0);
  if (priced.length > 0) {
    return (
      <span className="mt-2 block border-t border-stone-200 pt-2">
        <span className="block text-[11px] font-bold uppercase tracking-wide text-stone-500">
          {tierChangeHeading(label)}
        </span>
        {priced.map((upgrade) => (
          <span key={upgrade.text} className="mt-1 flex items-start justify-between gap-3 text-sm leading-snug text-stone-700">
            <span className="min-w-0">
              <span aria-hidden="true">• </span>
              {upgrade.text}
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-ink">{upgradeMoney(upgrade.amount)}</span>
          </span>
        ))}
      </span>
    );
  }
  const lines = visibleTierChanges({ label, changes }, items);
  if (lines.length === 0) return null;
  return (
    <span className="mt-2 block border-t border-stone-200 pt-2">
      <span className="block text-[11px] font-bold uppercase tracking-wide text-stone-500">
        {tierChangeHeading(label)}
      </span>
      {lines.map((line) => (
        <span key={line} className="mt-1 block text-sm leading-snug text-stone-700">
          <span aria-hidden="true">• </span>
          {line}
        </span>
      ))}
    </span>
  );
}
