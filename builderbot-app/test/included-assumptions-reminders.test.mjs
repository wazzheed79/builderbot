import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  addScopeLine,
  cleanScopeNote,
  includedFromItems,
  scopeLines,
  SCOPE_NOTE_MAX,
} from "../lib/quote-scope.mjs";
import {
  daysOverdue,
  overdueInvoices,
  paymentReminderMessage,
  reminderSmsUrl,
  reminderWhatsAppUrl,
} from "../lib/payment-reminder.mjs";
import { pricedView } from "../lib/quote-version.mjs";

test("scope notes are trimmed, squeezed and capped", () => {
  assert.equal(cleanScopeNote("  Boards  sound \r\n\n\n\nAccess clear  "), "Boards sound\n\nAccess clear");
  assert.equal(cleanScopeNote(42), "");
  assert.equal(cleanScopeNote("x".repeat(900)).length, SCOPE_NOTE_MAX);
});

test("a starter line is added once", () => {
  const once = addScopeLine("", "Clear access to the work area");
  assert.equal(once, "Clear access to the work area");
  assert.equal(addScopeLine(once, "clear access to the work area"), once);
  assert.equal(addScopeLine(once, "Skip hire"), "Clear access to the work area\nSkip hire");
});

test("notes split into points without bullets or blanks", () => {
  assert.deepEqual(scopeLines("- Skip hire\n\n• Moving furniture\n"), ["Skip hire", "Moving furniture"]);
});

test("what's included comes from the lines only when no scope is written", () => {
  const items = [
    { description: "Supply and fit new radiator" },
    { description: "supply and fit new radiator" },
    { description: "" },
    { description: "Labour" },
  ];
  assert.deepEqual(includedFromItems({ notes: "", items }), ["Supply and fit new radiator", "Labour"]);
  assert.deepEqual(includedFromItems({ notes: "Fit radiator in hall.", items }), []);
});

test("the accepted view keeps what the price assumes and leaves out", () => {
  const view = pricedView({
    title: "Hall radiator",
    notes: "",
    items: [{ id: "1", description: "Radiator", quantity: 1, unit: "item", rate: 100, type: "materials" }],
    subtotal: 100,
    vatEnabled: false,
    vat: 0,
    total: 100,
    depositPercent: 20,
    deposit: 20,
    priceAssumes: "Pipework sound",
    notIncluded: "Redecorating",
  });
  assert.equal(view.priceAssumes, "Pipework sound");
  assert.equal(view.notIncluded, "Redecorating");
});

test("cloud save drops the new columns until the migration runs", () => {
  const src = readFileSync(new URL("../lib/supabase.ts", import.meta.url), "utf8");
  assert.match(src, /"not_included",\n\s*"price_assumes",\n\];/);
  assert.match(src, /not_included\|price_assumes\|/);
});

test("days overdue counts calendar days", () => {
  assert.equal(daysOverdue("2026-12-15", "2026-12-22"), 7);
  assert.equal(daysOverdue("2026-12-22", "2026-12-22"), 0);
  assert.equal(daysOverdue("bad", "2026-12-22"), 0);
});

test("only sent, late, unpaid invoices are listed, most late first", () => {
  const rows = overdueInvoices(
    [
      { id: "a", status: "Sent", dueDate: "2026-12-20", balanceDue: 50 },
      { id: "b", status: "Sent", dueDate: "2026-12-01", balanceDue: 80 },
      { id: "c", status: "Paid", dueDate: "2026-12-01", balanceDue: 0 },
      { id: "d", status: "Draft", dueDate: "2026-12-01", balanceDue: 80 },
      { id: "e", status: "Sent", dueDate: "2026-12-30", balanceDue: 80 },
      { id: "f", status: "Sent", dueDate: "2026-12-01", balanceDue: 0 },
    ],
    "2026-12-22"
  );
  assert.deepEqual(rows.map((row) => [row.invoice.id, row.daysLate]), [["b", 21], ["a", 2]]);
});

test("the reminder is polite, and asks when they can pay only after two weeks", () => {
  const base = {
    clientName: "Sarah Jenkins",
    clientPhone: "07700 900123",
    companyName: "Premier Trade Services",
    ownerName: "Mike Smith",
    invoiceNumber: "INV-0003",
    title: "hall radiator",
    amount: 450,
    dueDate: "2026-12-15",
    link: "https://www.chuffedquotes.co.uk/i/i_abc",
  };
  const week = paymentReminderMessage({ ...base, daysLate: 7 });
  assert.match(week, /^Hi Sarah, just a friendly reminder that invoice INV-0003 for hall radiator \(£450\.00\) was due on 15 Dec 2026\./);
  assert.match(week, /already on its way, thank you/);
  assert.doesNotMatch(week, /expect to pay/);
  assert.match(week, /https:\/\/www\.chuffedquotes\.co\.uk\/i\/i_abc/);
  assert.match(week, /\nMike$/);
  assert.match(paymentReminderMessage({ ...base, daysLate: 20 }), /when you expect to pay/);
  assert.match(reminderWhatsAppUrl(base), /^https:\/\/wa\.me\/447700900123\?text=Hi%20Sarah/);
  assert.match(reminderSmsUrl(base), /^sms:\+447700900123\?&body=Hi%20Sarah/);
});
