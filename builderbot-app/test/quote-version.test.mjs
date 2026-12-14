import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  CANCELLATION_NOT_ADVICE,
  CANCELLATION_STATEMENT,
  CANCELLATION_TERMS,
  EARLY_START_LABEL,
  LOCKED_QUOTE_MESSAGE,
  QUOTE_CHANGED_MESSAGE,
  acceptanceFingerprint,
  acceptanceLine,
  acceptanceLineForQuote,
  createNextVersion,
  earlyStartLine,
  isQuoteLocked,
  lockedSaveAllowed,
  mergeCloudQuotes,
  quoteHasFrozenHistory,
  quoteVersion,
  recordAcceptance,
  restoreLatestAcceptance,
  seenPricesMatch,
  versionsForQuote,
} from "../lib/quote-version.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const ACCEPTED_AT = "2026-12-14T15:04:00.000Z";

function line(description, rate, quantity = 1) {
  return {
    id: description.toLowerCase(),
    type: "material",
    description,
    quantity,
    unit: "each",
    rate,
  };
}

function openQuote(extra = {}) {
  return {
    id: "BB-2001",
    token: "q_abc1234567890123",
    status: "Sent",
    version: 1,
    title: "Boiler swap",
    notes: "Swap the old boiler.",
    createdAt: "2026-11-01",
    vatEnabled: true,
    depositPercent: 20,
    depositCovers: "Materials and first-week labour",
    stagePayments: [{ label: "First fix", percent: 30, due: "When first fix is done" }],
    items: [line("Boiler", 1000)],
    subtotal: 1000,
    vat: 200,
    total: 1200,
    deposit: 240,
    ...extra,
  };
}

test("an older accepted quote is version 1 and locked", () => {
  const older = {
    status: "Accepted",
    acceptedSignatureName: "Pat Cole",
    acceptedAt: ACCEPTED_AT,
    items: [line("Tiles", 40, 5)],
    subtotal: 200,
    vatEnabled: false,
    vat: 0,
    total: 200,
    depositPercent: 0,
    deposit: 0,
  };
  assert.equal(quoteVersion(older), 1);
  assert.equal(quoteVersion({ version: 0 }), 1);
  assert.equal(quoteVersion({ version: 2 }), 2);
  assert.equal(isQuoteLocked(older), true);
  assert.equal(isQuoteLocked(openQuote()), false);
  assert.equal(
    acceptanceLine(older),
    "Accepted by Pat Cole on 14 December 2026, version 1"
  );
  assert.equal(acceptanceLineForQuote(openQuote()), "");
  assert.equal(versionsForQuote(older)[0].version, 1);
  assert.equal(versionsForQuote(older)[0].total, 200);
});

test("accepting freezes the lines, prices, VAT, deposit, option, name, time, and early-start tick", () => {
  const quote = openQuote({
    options: [
      {
        id: "standard",
        label: "Standard",
        items: [line("Boiler", 1000)],
        subtotal: 1000,
        vat: 200,
        total: 1200,
        deposit: 240,
      },
      {
        id: "better",
        label: "Better",
        items: [line("Boiler", 1000), line("Filter", 80)],
        subtotal: 1080,
        vat: 216,
        total: 1296,
        deposit: 259.2,
      },
    ],
  });
  const accepted = recordAcceptance(quote, {
    typedName: "  Sarah Jenkins ",
    acceptedAt: ACCEPTED_AT,
    selectedOptionId: "better",
    startWithinCancellation: true,
  });
  assert.equal(accepted.status, "Accepted");
  assert.equal(accepted.version, 1);
  assert.equal(accepted.selectedOptionId, "better");
  assert.equal(accepted.total, 1296);
  assert.equal(accepted.vat, 216);
  assert.equal(accepted.deposit, 259.2);
  assert.equal(accepted.subtotal, 1080);
  assert.equal(accepted.items.length, 2);
  assert.equal(accepted.items[1].rate, 80);
  assert.equal(accepted.depositCovers, "Materials and first-week labour");
  assert.equal(accepted.stagePayments[0].percent, 30);
  assert.equal(accepted.startWithinCancellation, true);
  assert.equal(accepted.acceptedSignatureName, "Sarah Jenkins");

  const frozen = accepted.acceptedVersions[0];
  assert.equal(frozen.selectedOptionLabel, "Better");
  assert.equal(frozen.vatEnabled, true);
  assert.equal(frozen.total, 1296);
  assert.equal(frozen.startWithinCancellation, true);
  quote.options[1].items[1].rate = 1;
  quote.options[1].total = 1;
  assert.equal(frozen.items[1].rate, 80);
  assert.equal(frozen.total, 1296);
  assert.throws(() => {
    frozen.items[1].rate = 5;
  });
  assert.equal(
    acceptanceLine(accepted),
    "Accepted by Sarah Jenkins on 14 December 2026, version 1"
  );
  assert.match(earlyStartLine(true), /Asked for work to start/);
  assert.match(earlyStartLine(false), /Did not ask/);
  assert.equal(earlyStartLine(undefined), "");
});

test("a locked quote cannot be saved over, and a new version keeps the accepted prices", () => {
  const accepted = recordAcceptance(openQuote(), {
    typedName: "Sarah Jenkins",
    acceptedAt: ACCEPTED_AT,
    startWithinCancellation: false,
  });
  const tampered = { ...accepted, total: 1, items: [line("Boiler", 1)], status: "Accepted" };
  assert.equal(lockedSaveAllowed(accepted, tampered), false);

  const next = createNextVersion(accepted, new Date("2026-12-14T12:00:00.000Z"));
  assert.equal(next.version, 2);
  assert.equal(next.status, "Draft");
  assert.equal(next.acceptedSignatureName, undefined);
  assert.equal(next.acceptedAt, undefined);
  assert.equal(next.startWithinCancellation, undefined);
  assert.equal(next.createdAt, "2026-12-14");
  assert.equal(next.total, 1200);
  assert.equal(lockedSaveAllowed(accepted, next), true);
  assert.equal(quoteHasFrozenHistory(next), true);

  next.items[0].rate = 50;
  next.total = 60;
  assert.equal(next.acceptedVersions[0].items[0].rate, 1000);
  assert.equal(next.acceptedVersions[0].total, 1200);
  assert.equal(next.acceptedVersions[0].startWithinCancellation, false);
  assert.equal(
    acceptanceLine(next.acceptedVersions[0]),
    "Accepted by Sarah Jenkins on 14 December 2026, version 1"
  );

  const again = recordAcceptance(next, {
    typedName: "Sarah Jenkins",
    acceptedAt: "2026-12-20T10:00:00.000Z",
    startWithinCancellation: false,
  });
  assert.equal(again.version, 2);
  assert.equal(again.acceptedVersions.length, 2);
  assert.equal(again.acceptedVersions[0].total, 1200);
  assert.equal(again.acceptedVersions[1].version, 2);
  assert.equal(
    acceptanceLine(again),
    "Accepted by Sarah Jenkins on 20 December 2026, version 2"
  );

  const restored = restoreLatestAcceptance(next);
  assert.equal(restored.status, "Accepted");
  assert.equal(restored.version, 1);
  assert.equal(restored.total, 1200);
  assert.equal(restored.items[0].rate, 1000);
  assert.equal(restored.createdAt, "2026-11-01");
});

test("the fingerprint changes when a price changes, and an old quote merges without losing history", () => {
  const quote = openQuote();
  const seen = acceptanceFingerprint(quote);
  assert.equal(seenPricesMatch(quote, { fingerprint: seen, total: 1200, vat: 200, deposit: 240 }), true);
  const changed = { ...quote, total: 999, items: [line("Boiler", 999)] };
  assert.equal(seenPricesMatch(changed, { fingerprint: seen, total: 1200 }), false);
  assert.notEqual(acceptanceFingerprint(changed), seen);

  const local = createNextVersion(
    recordAcceptance(quote, { typedName: "Sarah Jenkins", acceptedAt: ACCEPTED_AT, startWithinCancellation: false })
  );
  const cloud = [{ ...quote, status: "Accepted", acceptedSignatureName: "Sarah Jenkins", acceptedAt: ACCEPTED_AT }];
  const merged = mergeCloudQuotes([local], cloud);
  assert.equal(merged[0].version, 2);
  assert.equal(merged[0].acceptedVersions[0].total, 1200);

  const cloudWithHistory = [{ ...local, total: 1200 }];
  const olderLocal = [{ ...quote, version: 1, acceptedVersions: [] }];
  assert.equal(mergeCloudQuotes(olderLocal, cloudWithHistory)[0].version, 2);
});

test("the customer page, the quote editor, and settings use the lock and the cancellation wording", () => {
  const customer = read("app/q/[id]/CustomerQuoteClient.tsx");
  assert.match(customer, /CANCELLATION_STATEMENT/);
  assert.match(customer, /EARLY_START_LABEL/);
  assert.match(customer, /CANCELLATION_NOT_ADVICE/);
  assert.match(customer, /id="acceptance-early-start"/);
  assert.match(customer, /acceptanceLineForQuote/);
  assert.match(customer, /earlyStartLine/);
  assert.match(customer, /seenFingerprint/);
  assert.match(customer, /startWithinCancellation/);

  const editor = read("app/quotes/QuotesClient.tsx");
  assert.match(editor, /data-quote-locked/);
  assert.match(editor, /Create a new version/);
  assert.match(editor, /Earlier versions/);
  assert.match(editor, /LOCKED_QUOTE_MESSAGE/);
  assert.match(editor, /isQuoteLocked/);

  const settings = read("app/settings/page.tsx");
  assert.match(settings, /CANCELLATION_STATEMENT/);
  assert.match(settings, /EARLY_START_LABEL/);
  assert.match(settings, /CANCELLATION_NOT_ADVICE/);
  assert.match(settings, /14-day cancellation/);

  const storage = read("lib/storage.ts");
  assert.match(storage, /CANCELLATION_TERMS/);
  assert.match(storage, /lockedSaveAllowed/);
  assert.match(storage, /mergeCloudQuotes/);

  assert.match(CANCELLATION_STATEMENT, /14 days to cancel/);
  assert.match(EARLY_START_LABEL, /I'd like work to start/);
  assert.match(CANCELLATION_TERMS, /14 days of accepting/);
  assert.match(CANCELLATION_NOT_ADVICE, /not legal advice/);
  assert.match(QUOTE_CHANGED_MESSAGE, /check the prices/);
  assert.match(LOCKED_QUOTE_MESSAGE, /new version/);
});

test("the migration freezes an acceptance and locks the row, and it is not run by the app", () => {
  const file = "supabase/migrations/20261214120000_quote_acceptance_versions.sql";
  const sql = read(file);
  assert.match(sql, /Do not run this from the app/);
  assert.match(sql, /ALTER TABLE public\.quotes ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1/);
  assert.match(sql, /accepted_versions JSONB NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(sql, /start_within_cancellation BOOLEAN/);
  assert.match(sql, /quote_acceptances_token_version_key/);
  assert.match(sql, /protect_accepted_quote/);
  assert.match(sql, /An accepted quote is locked/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /p_start_within_cancellation BOOLEAN/);
  assert.match(sql, /p_seen_total NUMERIC/);
  assert.match(sql, /This quote has changed/);
  assert.match(sql, /'startWithinCancellation'/);
  assert.match(sql, /'acceptedVersions'/);
  assert.match(sql, /'version', COALESCE\(v_quote\.version, 1\)/);
  const signature =
    "submit_public_quote_decision\\(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, NUMERIC, NUMERIC, NUMERIC\\)";
  assert.match(sql, new RegExp(`REVOKE ALL ON FUNCTION public\\.${signature} FROM anon`));
  assert.match(sql, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${signature} TO service_role;`));
  assert.doesNotMatch(sql, new RegExp(`${signature} TO anon`));

  const schema = read("supabase/schema.sql");
  assert.match(schema, /protect_accepted_quote/);
  assert.match(schema, /accepted_versions JSONB NOT NULL DEFAULT '\[\]'::jsonb/);
  assert.match(schema, new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${signature} TO service_role;`));
  assert.doesNotMatch(schema, new RegExp(`${signature} TO anon`));

  const server = read("lib/supabase-server.ts");
  assert.match(server, /p_start_within_cancellation/);
  assert.match(server, /p_seen_total/);
  assert.match(server, /getServiceRoleSupabase\(\)/);
  assert.doesNotMatch(read("package.json"), /supabase db push|apply_migration/);
});
