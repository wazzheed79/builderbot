export type TierUpgrade = { text: string; type: string; description: string; quantity: number; unit: string; rate: number };
export type TierUpgradeSet = { standard: string[]; better: TierUpgrade[]; premium: TierUpgrade[] };
export const MAX_UPGRADES: number;
export const UPGRADE_ID: { better: string; premium: string };
export const TIER_UPGRADES_PROMPT: string;
export const tierUpgradesSchema: Record<string, unknown>;
export function sanitizeTierUpgrades(
  raw: unknown,
  context?: { items?: unknown; notes?: unknown; title?: unknown; trade?: unknown }
): TierUpgradeSet | null;
export function upgradeLines(
  upgrades: TierUpgrade[],
  tier: "better" | "premium"
): Array<{ id: string; type: string; description: string; quantity: number; unit: string; rate: number; upgrade: string }>;
export function tierUpgradesFromOptions(options: unknown): TierUpgradeSet | null;
export function upgradeShown(upgrade: { text: string; quantity: number; rate: number }, vatEnabled: boolean): { text: string; amount: number; amountShown: number };
export function pricedItemText(items: unknown): string;
