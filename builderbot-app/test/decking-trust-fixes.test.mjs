import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  applyLabourAssumption,
  labourAssumptionFromItems,
  labourHoursWarning,
  statedLabourCrew,
  statedLabourHours,
} from "../lib/labour-assumption.mjs";
import { estimateTradeJob } from "../lib/trade-estimator.mjs";
import { guestQuotePayload, readGuestDemoQuote, writeGuestDemoQuote } from "../lib/guest-demo.mjs";
import { buildChoiceOptions } from "../lib/quote-options.mjs";
import { scopeTextForTier, tierScope } from "../lib/tier-scope.mjs";
import { buildInvoiceFromQuote } from "../lib/invoice-rules.mjs";
import { recordAcceptance } from "../lib/quote-version.mjs";

const notes =
  "Build 20m² treated timber decking in back garden. Dig out and set 6 concrete footings, 4x2 treated sub-frame, grooved decking boards, handrail on one side. 2 days for 2 of us.";
const labour = (quantity, extra = {}) => ({ type: "labor", description: "Decking labour", quantity, unit: "hrs", rate: 45, ...extra });
const items = [
  { type: "material", description: "Treated timber boards and sub-frame", quantity: 1, unit: "lot", rate: 1200 },
  labour(32),
];
const up = (text, description, rate) => ({ text, type: "material", description, quantity: 1, unit: "job", rate });
const tierUpgrades = {
  standard: ["Treated timber decking boards", "Six concrete footings"],
  better: [up("Composite boards instead of treated timber boards", "Upgrade to composite boards", 600)],
  premium: [up("A picture-frame border around the deck", "Picture-frame border", 250)],
};
const scope = "Build 20m² treated timber decking on six concrete footings.";
const payload = () => guestQuotePayload({ title: "Garden decking", scopeOfWork: scope, notes, items, tierUpgrades, aiPowered: true });

test("the people in the notes are counted", () => {
  for (const [text, crew] of [
    ["2 days for 2 of us", 2],
    ["two days for two of us", 2],
    ["3 man team, 2 days", 3],
    ["two-man job, 1 day", 2],
    ["2 people for 3 days", 2],
    ["1 day for 2 people", 2],
    ["2 roofers for 2 days", 2],
    ["2 days labour", 1],
  ]) assert.equal(statedLabourCrew(text), crew, text);
  assert.equal(statedLabourHours("two days for two of us"), 32);
  assert.equal(statedLabourHours("half a day for 2 of us"), 8);
});

test("numbers that are not workers do not multiply the labour", () => {
  for (const text of [
    "Deck to seat 6 people, 2 days labour",
    "4 man days",
    "3 builders bags of sand, 1 day",
    "2 decorators caulk, 1 day",
    "Two man lift for the bath, 1 day",
    "Replace two radiators, 1 day labour",
  ]) assert.equal(statedLabourCrew(text), 1, text);
});

test("the customer reads the same hours that are billed", () => {
  const labelled = applyLabourAssumption(items, notes);
  assert.match(labelled[1].description, /2 people × 2 days × 8 hours = 32 hours/);
  assert.equal(
    labourAssumptionFromItems(labelled, "customer"),
    "Labour is 2 people × 2 days × 8 hours = 32 hours at £45/hr."
  );
  assert.match(labourAssumptionFromItems(labelled), /Check the hours and the rate\.$/);
  assert.deepEqual(applyLabourAssumption(labelled, notes), labelled);
});

test("hours that do not match are never stated to the customer, and the trade is warned", () => {
  const short = [labour(16)];
  assert.equal(applyLabourAssumption(short, notes)[0].description, "Decking labour");
  assert.match(labourHoursWarning(notes, short), /= 32 hours, but the quote bills 16 hours/);
  const edited = applyLabourAssumption([labour(32)], notes).map((item) => ({ ...item, quantity: 40 }));
  assert.equal(labourAssumptionFromItems(edited, "customer"), "");
  assert.match(labourAssumptionFromItems(edited), /says 32 hours, but the quote bills 40 hours/);
  // A quote already sent with the old wrong wording stops repeating it above the breakdown.
  assert.equal(labourAssumptionFromItems([labour(32, { description: "Labour (2 days counted as 16 hours)" })], "customer"), "");
});

test("two labour lines share the total", () => {
  const split = applyLabourAssumption([labour(12), labour(20, { description: "Boards" })], notes);
  assert.match(split[0].description, /part of 2 people/);
  assert.match(labourAssumptionFromItems(split, "customer"), /= 32 hours at £45\/hr/);
});

test("the rough estimate bills both people, and never bills the total twice", () => {
  const hours = (estimate) =>
    estimate.items.filter((i) => i.type === "labor").reduce((sum, i) => sum + i.quantity, 0);
  assert.equal(hours(estimateTradeJob(notes, "Joinery")), 32);
  const mixed = estimateTradeJob("Replace two radiators and paint the living room, 2 days labour", "Plumbing");
  assert.equal(hours(mixed), 16);
});

test("the scope follows the price that is picked", () => {
  const { options } = payload();
  const [standard, better, premium] = options;
  assert.equal(tierScope(standard.items, options), null);
  assert.deepEqual(tierScope(better.items, options), {
    label: "Better",
    lines: ["Composite boards instead of treated timber boards"],
  });
  assert.deepEqual(tierScope(premium.items, options), {
    label: "Premium",
    lines: ["Composite boards instead of treated timber boards", "A picture-frame border around the deck"],
  });
});

test("an upgrade line whose price was edited uses the line's own words", () => {
  const { options } = payload();
  const changed = options[1].items.map((i) => (i.id === "opt-better-up-1" ? { ...i, description: "Cedar boards", rate: 700 } : i));
  assert.deepEqual(tierScope(changed, options).lines, ["Cedar boards"]);
});

test("the standard lists also change the scope, and Premium keeps Better's points", () => {
  const options = buildChoiceOptions(items, false, 20, { notes, title: "Garden decking", trade: "Joinery", items });
  const better = tierScope(options[1].items, options);
  const premium = tierScope(options[2].items, options);
  assert.ok(better.lines.length >= 2);
  for (const line of better.lines) assert.ok(premium.lines.includes(line), line);
});

test("the scope still matches after the customer accepts, and on the invoice", () => {
  const { options } = payload();
  const quote = { id: "BB-1", status: "Sent", title: "Garden decking", notes: scope, items: options[0].items, options, clientName: "Sam" };
  const accepted = recordAcceptance(quote, { typedName: "Sam", acceptedAt: "2026-12-24T09:00:00Z", selectedOptionId: "opt-better" });
  assert.equal(tierScope(accepted.items, accepted.options).label, "Better");
  assert.equal(tierScope(accepted.acceptedVersions[0].items).label, "Better");
  const { invoice } = buildInvoiceFromQuote({ quote: accepted, today: "2026-12-24", id: "i", token: "t" });
  assert.match(invoice.notes, /^Better option, what it changes:\n• Composite boards instead of treated timber boards/);
  assert.match(invoice.notes, /Standard scope:\nBuild 20m²/);
  assert.equal(scopeTextForTier(scope, options[0].items, options), scope);
});

test("a refresh or sign-up does not reprice Better and Premium", () => {
  const store = {};
  const storage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const before = payload();
  assert.equal(writeGuestDemoQuote(storage, before, new Date().toISOString()), true);
  const after = readGuestDemoQuote(storage);
  assert.deepEqual(after.options, before.options);
  assert.equal(after.options[1].total, 3240);
});

test("the customer page and the preview use the shared scope and customer wording", () => {
  for (const file of ["../app/q/[id]/CustomerQuoteClient.tsx", "../components/demo/GuestQuotePreview.tsx"]) {
    const page = readFileSync(new URL(file, import.meta.url), "utf8");
    assert.match(page, /<ScopeOfWork /);
    assert.match(page, /labourAssumptionFromItems\(\w+, "customer"\)/);
  }
});
