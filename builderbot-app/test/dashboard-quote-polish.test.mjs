import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { draftIsSaved, snapshotHasWork, shouldOfferRecovery } from "../lib/quote-autosave.mjs";
import { invoicesDueTotal, isDemoRecord, quoteCustomerId, winFigures, withoutDemo, countLabel } from "../lib/quote-stats.mjs";
import { authStorageKey, dropDeadSession, isDeadSession } from "../lib/session-tidy.mjs";
import { wholePackQuantity } from "../lib/pack-quantity.mjs";
import { honestSwap, sameUpgradeKind } from "../lib/upgrade-category.mjs";
import { sanitizeTierUpgrades } from "../lib/tier-upgrades.mjs";
import { buildChoiceOptions } from "../lib/quote-options.mjs";
import { repairLineItem } from "../lib/quote-ai.mjs";
import { needsPaymentDetails, normalizeStoredInvoice, withPaymentDetails } from "../lib/invoice-rules.mjs";
import { calculateDayRate, resultAtSavedRate } from "../lib/day-rate.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const now = new Date("2026-12-25T09:00:00Z");

test("an untouched new quote is not offered back", () => {
  assert.equal(snapshotHasWork({ vatEnabled: true, depositPercent: 30, depositCovers: "Materials" }), false);
  assert.equal(snapshotHasWork({ clientName: "Ann Lee", selectedCustomerId: "c1" }), false);
  assert.equal(snapshotHasWork({ items: [{ description: "Materials / Fixtures", quantity: 1, rate: 25 }] }), false);
  assert.equal(shouldOfferRecovery({ clientName: "Ann Lee", selectedCustomerId: "c1" }, null), false);
});

test("anything typed is still offered back", () => {
  for (const draft of [
    { notesInput: "Fit a door" },
    { clientName: "Ann Lee" },
    { quoteTitle: "Door" },
    { photos: ["x"] },
    { items: [{ description: "Oak door", quantity: 1, rate: 0 }] },
    { items: [{ description: "Materials / Fixtures", quantity: 1, rate: 80 }] },
  ]) assert.equal(snapshotHasWork(draft), true, JSON.stringify(draft));
});

test("a quote that is already saved is not offered back, but a later edit is", () => {
  const items = [{ id: "1", type: "material", description: "Panels", quantity: 6, unit: "each", rate: 40 }];
  const saved = { id: "BB-9", clientName: "Private Client", clientAddress: "Address to be confirmed", title: "Fence", notes: "Six", items, vatEnabled: false, depositPercent: 20, validityDays: 14 };
  const draft = { activeQuoteId: "BB-9", clientName: "", clientAddress: "", quoteTitle: "Fence", notesInput: "Six", items, vatEnabled: false, depositPercent: 20, validityDays: 14, photos: [] };
  assert.equal(draftIsSaved(draft, saved), true);
  assert.equal(draftIsSaved({ ...draft, notesInput: "Seven" }, saved), false);
  assert.equal(draftIsSaved({ ...draft, items: [{ ...items[0], rate: 41 }] }, saved), false);
  assert.equal(draftIsSaved({ ...draft, activeQuoteId: null }, saved), false);
  const options = buildChoiceOptions(items, false, 20, { notes: "Six", title: "Fence", items });
  assert.equal(draftIsSaved({ ...draft, choiceOptions: options, choiceIndex: 0 }, { ...saved, options }), true);
});

const quote = (status, total, extra = {}) => ({ status, total, createdAt: "2026-12-20", validityDays: 14, clientName: "Ann Lee", ...extra });

test("win rate counts declined, expired, and run-out quotes", () => {
  const figures = winFigures(
    [quote("Accepted", 100), quote("Rejected", 50), quote("Expired", 50), quote("Sent", 50, { createdAt: "2026-11-01" }), quote("Sent", 70), quote("Draft", 70)],
    now
  );
  assert.deepEqual(figures, { won: 1, lost: 3, decided: 4, wonTotal: 100, winRate: 25 });
  assert.equal(winFigures([quote("Accepted", 100, { createdAt: "2026-01-01" })], now).winRate, 100);
  assert.equal(winFigures([quote("Accepted", 100, { acceptedVersions: [{ total: 160 }] })], now).wonTotal, 160);
});

test("demo records are left out unless there is nothing else", () => {
  assert.equal(isDemoRecord({ clientName: "Demo Customer" }), true);
  assert.equal(isDemoRecord({ token: "q_demo_electrical", clientName: "David Miller" }), true);
  assert.equal(isDemoRecord({ clientName: "Demo Kitchens Ltd" }), false);
  assert.equal(isDemoRecord({ clientName: "Emma Sample" }), false);
  const rows = [quote("Accepted", 900, { clientName: "Demo Customer" }), quote("Accepted", 100)];
  assert.equal(winFigures(withoutDemo(rows), now).wonTotal, 100);
  assert.equal(withoutDemo(rows, true).length, 2);
});

test("Invoices due is only what has been sent and not paid", () => {
  assert.equal(
    invoicesDueTotal([
      { status: "Draft", balanceDue: 898.65 }, { status: "Draft", balanceDue: 898.65 },
      { status: "Sent", balanceDue: 120.5 }, { status: "Paid", balanceDue: 0 },
    ]),
    120.5
  );
});

test("each quote belongs to one customer", () => {
  const customers = [
    { id: "a", name: "Ann Lee", phone: "07700 900111", email: "" },
    { id: "b", name: "Ann Lee", phone: "07700 900222", email: "ann@b.test" },
    { id: "c", name: "Bob Ray", phone: "", email: "bob@c.test" },
  ];
  assert.equal(quoteCustomerId({ customerId: "b", clientName: "Ann Lee" }, customers), "b");
  assert.equal(quoteCustomerId({ customerId: "gone", clientName: " ann  LEE ", clientPhone: "+44 7700 900222" }, customers), "b");
  assert.equal(quoteCustomerId({ clientName: "Ann Lee" }, customers), "a");
  assert.equal(quoteCustomerId({ clientName: "Robert Ray", clientEmail: "BOB@c.test" }, customers), "c");
  assert.equal(quoteCustomerId({ clientName: "Someone Else" }, customers), "");
  assert.equal(countLabel(1, "quote"), "1 quote");
  assert.equal(countLabel(0, "quote"), "0 quotes");
});

test("only a sign-in that can never work is cleared", () => {
  const url = "https://abcd.supabase.co";
  assert.equal(authStorageKey(url), "sb-abcd-auth-token");
  assert.equal(isDeadSession(null), false);
  assert.equal(isDeadSession("not json"), true);
  assert.equal(isDeadSession(JSON.stringify({ access_token: "a", refresh_token: "" })), true);
  // Expired an hour ago, but it can still be renewed. Clearing it would sign people out.
  assert.equal(isDeadSession(JSON.stringify({ access_token: "a", refresh_token: "r", expires_at: 1 })), false);
  const store = { "sb-abcd-auth-token": "{}", "sb-abcd-auth-token-code-verifier": "keep" };
  const storage = { getItem: (k) => store[k] ?? null, removeItem: (k) => { delete store[k]; } };
  assert.equal(dropDeadSession(storage, url), true);
  assert.deepEqual(store, { "sb-abcd-auth-token-code-verifier": "keep" });
});

const paintItems = [
  { type: "material", description: "Durable matt emulsion for walls", quantity: 3, unit: "5L tub", rate: 45 },
  { type: "labor", description: "Decorating labour", quantity: 16, unit: "hrs", rate: 40 },
];
const paintContext = { title: "Paint living room", notes: "Paint the living room walls and woodwork", trade: "Painting & Decorating", items: paintItems };
const line = (text, description, quantity, unit, rate, type = "material") => ({ text, type, description, quantity, unit, rate });
const paintReply = {
  standard: ["Walls painted with two coats of durable matt emulsion", "Small holes filled and sanded first"],
  better: [
    line("Scrubbable paint instead of standard vinyl matt", "Upgrade to scrubbable paint", 2.5, "5L tub", 22.4),
    line("Satinwood on the woodwork", "Satinwood for skirting", 1, "tin", 28),
  ],
  premium: [
    line("Designer paint in a colour you choose", "Upgrade to designer paint", 2.5, "5L tub", 40),
    line("A third coat on the walls for a deeper colour", "Extra coat labour", 4, "hrs", 40, "labor"),
  ],
};

test("Premium does not charge for a second paint on top of Better's", () => {
  const up = sanitizeTierUpgrades(paintReply, paintContext);
  assert.deepEqual(up.better.map((u) => u.description), ["Upgrade to scrubbable paint", "Satinwood for skirting"]);
  assert.deepEqual(up.premium.map((u) => u.description), ["Extra coat labour"]);
  const premium = buildChoiceOptions(paintItems, false, 20, { ...paintContext, tierUpgrades: up })[2];
  assert.equal(premium.items.filter((i) => /paint/i.test(i.description) && /^opt-/.test(i.id)).length, 1);
  assert.deepEqual(sanitizeTierUpgrades(up, paintContext), up);
});

test("different things are not mistaken for the same upgrade", () => {
  const same = (a, b) => sameUpgradeKind({ text: a }, { text: b });
  assert.equal(same("Composite decking boards instead of treated softwood decking boards", "Hidden fastener system instead of surface screws for composite boards"), false);
  assert.equal(same("A brushed chrome switch plate instead of white plastic", "A screwless designer plate in a finish you choose"), true);
  assert.equal(same("Satinwood on the woodwork", "Scrubbable paint on the walls"), false);
  assert.equal(same("LED post lights", "A longer guarantee"), false);
});

test("part packs are rounded up; hours and metres are not", () => {
  assert.equal(wholePackQuantity(2.5, "5L tub", "material"), 3);
  assert.equal(wholePackQuantity(2.5, "hrs", "labor"), 2.5);
  assert.equal(wholePackQuantity(2.5, "m²", "material"), 2.5);
  assert.equal(wholePackQuantity(2.5, "metres", "material"), 2.5);
  assert.equal(repairLineItem({ type: "material", description: "Emulsion", quantity: 2.5, unit: "5L tub", rate: 45 }, 0).quantity, 3);
  assert.equal(repairLineItem({ type: "labour", description: "Labour", quantity: 2.5, unit: "hrs", rate: 45 }, 0).quantity, 2.5);
});

test("'instead of standard X' is only said when Standard is that", () => {
  const lines = ["Durable matt emulsion for walls", "Timber handrail posts, rails, and balusters"];
  assert.equal(honestSwap("Scrubbable paint instead of standard vinyl matt", lines), "Scrubbable paint instead of the Standard choice");
  assert.equal(honestSwap("Scrubbable paint instead of standard matt emulsion", lines), "Scrubbable paint instead of matt emulsion");
  assert.equal(honestSwap("Aluminium balusters instead of standard timber spindles for handrail", lines), "Aluminium balusters instead of timber spindles for handrail");
  assert.equal(honestSwap("Composite boards instead of treated timber boards", lines), "Composite boards instead of treated timber boards");
  assert.equal(honestSwap("Scrubbable paint instead of the Standard choice", lines), "Scrubbable paint instead of the Standard choice");
});

test("bank details from Settings reach unpaid invoices, and never overwrite any", () => {
  const profile = { bankName: "Test Bank", bankSortCode: "00-00-00", bankAccountNumber: "00000000" };
  assert.equal(needsPaymentDetails({ status: "Sent" }, profile), true);
  assert.equal(needsPaymentDetails({ status: "Paid" }, profile), false);
  assert.equal(needsPaymentDetails({ status: "Sent", bankAccountNumber: "11111111" }, profile), false);
  assert.equal(needsPaymentDetails({ status: "Sent" }, {}), false);
  assert.equal(withPaymentDetails({ status: "Sent" }, profile).bankAccountNumber, "00000000");
  assert.equal(normalizeStoredInvoice({ notes: "Better option:\n• One\n• Two" }).notes, "Better option:\n• One\n• Two");
});

test("the calculator shows a chosen rate, not one learned from old quotes", () => {
  const worked = calculateDayRate({});
  const shown = resultAtSavedRate(worked, { laborDayRate: 360, laborHourlyRate: 45, ratesSetByHand: true });
  assert.equal(shown.dayRate, 360);
  assert.equal(shown.hourlyRate, 45);
  assert.equal(shown.vat.turnover, 360 * worked.days.billable);
  assert.equal(resultAtSavedRate(worked, { laborDayRate: 360, laborHourlyRate: 45 }), null);
  assert.equal(resultAtSavedRate(worked, null), null);
});

test("page wording", () => {
  const quotes = read("app/quotes/QuotesClient.tsx");
  assert.doesNotMatch(quotes, /Good, Better/);
  assert.match(quotes, /user \? "Photos are saved with the quote\."/);
  assert.match(read("app/invoices/InvoicesClient.tsx"), /<PoundSterling /);
  assert.match(read("app/settings/page.tsx"), /Clear business details/);
  assert.match(read("app/try/TryClient.tsx"), /Back to home/);
  assert.match(read("app/try/TryClient.tsx"), /rates\?\.ratesSetByHand/);
});
