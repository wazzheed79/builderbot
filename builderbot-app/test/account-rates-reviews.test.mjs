import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { chooseRates, memoryFromRateColumns, missingProfileColumns, rateColumnsFromMemory } from "../lib/account-rates.mjs";
import { cleanReviewUrl, reviewRequestMessage, reviewSmsUrl, reviewWhatsAppUrl } from "../lib/review-request.mjs";
import { isInvoiceNumberClash, nextInvoiceNumber } from "../lib/invoice-rules.mjs";

test("only rates the trade chose go to the account, and come back the same", () => {
  assert.equal(rateColumnsFromMemory({ laborHourlyRate: 50, laborDayRate: 280, ratesSetByHand: false }), null);
  const columns = rateColumnsFromMemory({
    laborHourlyRate: 45,
    laborDayRate: 360,
    preferredMarkupPercent: 15,
    callOutFee: 35,
    ratesSetByHand: true,
    updatedAt: "2026-12-21T19:00:00.000Z",
  });
  assert.deepEqual(columns, {
    labor_day_rate: 360,
    labor_hourly_rate: 45,
    preferred_markup_percent: 15,
    call_out_fee: 35,
    rates_set_by_hand: true,
    rates_updated_at: "2026-12-21T19:00:00.000Z",
  });
  const back = memoryFromRateColumns(columns);
  assert.equal(back.laborHourlyRate, 45);
  assert.equal(back.laborDayRate, 360);
  assert.equal(back.preferredMarkupPercent, 15);
  assert.equal(back.callOutFee, 35);
  assert.equal(back.ratesSetByHand, true);
  assert.equal(memoryFromRateColumns({ rates_set_by_hand: false, labor_hourly_rate: 45 }), null);
  assert.equal(memoryFromRateColumns(null), null);
});

test("the newer choice of rates wins between the phone and the account", () => {
  const older = { ratesSetByHand: true, updatedAt: "2026-12-01T10:00:00Z" };
  const newer = { ratesSetByHand: true, updatedAt: "2026-12-21T10:00:00Z" };
  assert.equal(chooseRates({ ratesSetByHand: false }, newer), "account", "a new phone takes the account's rates");
  assert.equal(chooseRates(null, newer), "account");
  assert.equal(chooseRates(older, newer), "account");
  assert.equal(chooseRates(newer, older), "phone");
  assert.equal(chooseRates(newer, null), "phone", "rates chosen before the migration go up afterwards");
  assert.equal(chooseRates({ ratesSetByHand: false }, null), "same");
  assert.equal(chooseRates(newer, newer), "same");
});

test("a missing rate or review column is spotted, so saving still works before the migration", () => {
  assert.equal(missingProfileColumns({ message: "Could not find the 'labor_hourly_rate' column of 'profiles' in the schema cache" }), true);
  assert.equal(missingProfileColumns({ message: "column profiles.google_review_url does not exist" }), true);
  assert.equal(missingProfileColumns({ message: "duplicate key value" }), false);
  const supabase = fs.readFileSync(new URL("../lib/supabase.ts", import.meta.url), "utf8");
  assert.match(supabase, /missingProfileColumns\(error\)/);
  const migration = fs.readFileSync(
    new URL("../supabase/migrations/20261221120000_profile_rates_and_review_link.sql", import.meta.url),
    "utf8"
  );
  for (const column of ["labor_day_rate", "labor_hourly_rate", "preferred_markup_percent", "call_out_fee", "rates_set_by_hand", "rates_updated_at", "google_review_url"]) {
    assert.match(migration, new RegExp(`add column if not exists ${column}`));
  }
});

test("review links are cleaned, and the message is short and polite", () => {
  assert.equal(cleanReviewUrl("g.page/r/CabcDEF/review"), "https://g.page/r/CabcDEF/review");
  assert.equal(cleanReviewUrl("http://www.checkatrade.com/trades/premier"), "https://www.checkatrade.com/trades/premier");
  assert.equal(cleanReviewUrl("not a link"), "");
  assert.equal(cleanReviewUrl("javascript:alert(1)"), "");
  assert.equal(cleanReviewUrl(""), "");
  const params = {
    clientName: "Sarah Jenkins",
    clientPhone: "07700 900123",
    companyName: "Premier Trade Services",
    ownerName: "Mike Smith",
    reviewUrl: "https://g.page/r/CabcDEF/review",
  };
  const message = reviewRequestMessage(params);
  assert.match(message, /^Hi Sarah, thanks for choosing Premier Trade Services\./);
  assert.match(message, /https:\/\/g\.page\/r\/CabcDEF\/review/);
  assert.match(message, /Mike$/);
  assert.match(reviewWhatsAppUrl(params), /^https:\/\/wa\.me\/447700900123\?text=/);
  assert.match(reviewSmsUrl(params), /^sms:\+447700900123\?&body=/);
  assert.match(reviewWhatsAppUrl({ ...params, clientPhone: "" }), /^https:\/\/wa\.me\/\?text=/);
});

test("a clashing invoice number is spotted and the next free one is used", () => {
  assert.equal(
    isInvoiceNumberClash({ code: "23505", message: 'duplicate key value violates unique constraint "idx_invoices_owner_number"' }),
    true
  );
  assert.equal(isInvoiceNumberClash({ code: "23505", message: 'duplicate key value violates unique constraint "idx_invoices_token"' }), false);
  assert.equal(isInvoiceNumberClash({ code: "42501", message: "permission denied" }), false);
  // Phone B thought INV-0001 was free; the account already has 0001 to 0003.
  assert.equal(nextInvoiceNumber(["INV-0001", "INV-0002", "INV-0003", "INV-0001"]), "INV-0004");
  const supabase = fs.readFileSync(new URL("../lib/supabase.ts", import.meta.url), "utf8");
  assert.match(supabase, /isInvoiceNumberClash\(error\)/);
  assert.match(supabase, /INVOICE_RENUMBERED_EVENT/);
});

test("the badge on customer quotes and invoices invites trades to the try page", () => {
  const quote = fs.readFileSync(new URL("../app/q/[id]/CustomerQuoteClient.tsx", import.meta.url), "utf8");
  const invoice = fs.readFileSync(new URL("../app/i/[token]/PublicInvoiceClient.tsx", import.meta.url), "utf8");
  assert.match(quote, /\/try\?utm_source=customer_quote&utm_medium=badge/);
  assert.match(invoice, /\/try\?utm_source=customer_invoice&utm_medium=badge/);
});
