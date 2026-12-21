import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import { estimateTradeJob } from "../lib/trade-estimator.mjs";
import { buildChoiceOptions, upgradeableSubtotal } from "../lib/quote-options.mjs";
import {
  fallbackTierChanges,
  resolveTierChanges,
  selectTierPack,
  tierChangesFitJob,
} from "../lib/tier-differences.mjs";
import { needsHourlyRateConfirm, confirmedHourlyRate } from "../lib/rate-confirm.mjs";
import { writeWorkingDraft, readWorkingDraft } from "../lib/quote-autosave.mjs";

const switchNotes = "replacing one standard 1-gang hallway light switch";
const mixedNotes = "replace two radiators plus repainting the front bedroom";

function labourTotal(items) {
  return items
    .filter((item) => item.type === "labor" || item.type === "labour")
    .reduce((sum, item) => sum + item.quantity * item.rate, 0);
}

test("a one-switch job gets switch wording, not downlights or sockets", () => {
  const estimate = estimateTradeJob(switchNotes, "Electrical");
  assert.equal(
    selectTierPack({ notes: switchNotes, trade: "Electrical", title: estimate.title, items: estimate.items }),
    "light-switch"
  );
  const changes = fallbackTierChanges({
    notes: switchNotes,
    trade: "Electrical",
    title: estimate.title,
    items: estimate.items,
  });
  const text = [...changes.standard, ...changes.better, ...changes.premium].join(" ");
  assert.match(text, /switch|faceplate/i);
  assert.doesNotMatch(text, /downlight|usb socket|fire-rated hood|socket plate/i);

  const options = buildChoiceOptions(estimate.items, false, 20, {
    notes: switchNotes,
    trade: "Electrical",
    title: estimate.title,
    items: estimate.items,
    tierChanges: {
      standard: ["Lights isolated and tested", "Existing cable reused where it is sound"],
      better: ["Dimmable LED downlights instead of basic lamps", "A USB socket where a new socket is added"],
      premium: ["Low-glare downlights in a warm colour agreed first", "Brushed or metal socket plates instead of plain white"],
    },
  });
  const shown = options.map((option) => (option.changes || []).join(" ")).join(" ");
  assert.doesNotMatch(shown, /downlight|usb socket|socket plate/i);
  assert.equal(
    tierChangesFitJob(
      {
        standard: ["Lights isolated and tested", "Existing cable reused"],
        better: ["Dimmable LED downlights instead of basic lamps", "Fire-rated hoods where a light sits"],
        premium: ["Low-glare downlights agreed first", "Brushed socket plates"],
      },
      { notes: switchNotes, trade: "Electrical" }
    ),
    false
  );
});

test("Better and Premium leave labour alone and only uplift materials and services", () => {
  const items = [
    { id: "1", type: "labor", description: "Fit the switch and test", quantity: 4, unit: "hrs", rate: 45 },
    { id: "2", type: "material", description: "1-gang light switch", quantity: 1, unit: "each", rate: 4.5 },
    { id: "3", type: "service", description: "Safety check", quantity: 1, unit: "job", rate: 25 },
  ];
  assert.equal(upgradeableSubtotal(items), 29.5);
  const options = buildChoiceOptions(items, false, 0, {
    notes: switchNotes,
    trade: "Electrical",
    title: "Hallway light switch",
    items,
  });
  assert.equal(options[0].total, 209.5);
  assert.equal(labourTotal(options[0].items), 180);
  assert.equal(labourTotal(options[1].items), 180);
  assert.equal(labourTotal(options[2].items), 180);
  assert.equal(options[1].items.at(-1).rate, 25);
  assert.equal(options[2].items.at(-1).rate, 45);
  assert.equal(options[1].total, 234.5);
  assert.equal(options[2].total, 254.5);
  assert.notEqual(options[1].total, 240.92);
  assert.notEqual(options[2].total, 272.35);
});

test("a radiator and paint job mentions both kinds of work", () => {
  const estimate = estimateTradeJob(mixedNotes, "");
  assert.match(estimate.title, /radiator/i);
  assert.match(estimate.title, /decorat/i);
  assert.ok(estimate.items.some((item) => /radiator|plumb|call-out/i.test(item.description)));
  assert.ok(estimate.items.some((item) => /emulsion|satinwood|gloss/i.test(item.description)));
  assert.equal(
    selectTierPack({ notes: mixedNotes, title: estimate.title, items: estimate.items }),
    "mixed-radiator-decorating"
  );
  const changes = fallbackTierChanges({
    notes: mixedNotes,
    title: estimate.title,
    items: estimate.items,
  });
  const standard = changes.standard.join(" ");
  assert.match(standard, /radiator/i);
  assert.match(standard, /paint|emulsion|woodwork|walls/i);

  const paintOnly = resolveTierChanges({
    notes: mixedNotes,
    title: "Front bedroom",
    items: estimate.items,
    tierChanges: {
      standard: ["Walls and ceilings in trade vinyl matt emulsion", "Woodwork in white satin"],
      better: ["Trade emulsion swapped for a durable washable paint", "An extra coat on the walls"],
      premium: ["A scrubbable paint, the sort used in a kitchen", "Woodwork filled, then two coats"],
    },
  });
  assert.match(paintOnly.standard.join(" "), /radiator/i);
});

test("the first quote asks for the hourly rate until it has been confirmed", () => {
  assert.equal(needsHourlyRateConfirm({ laborHourlyRate: 50 }), true);
  assert.equal(needsHourlyRateConfirm({ laborHourlyRate: 45, ratesSetByHand: true }), false);
  assert.equal(confirmedHourlyRate(45), 45);
  assert.equal(confirmedHourlyRate(4), null);
  const quotes = fs.readFileSync(new URL("../app/quotes/QuotesClient.tsx", import.meta.url), "utf8");
  assert.match(quotes, /needsHourlyRateConfirm/);
  assert.match(quotes, /Confirm your hourly rate before this quote is priced/);
  assert.match(quotes, /Confirm rate and build the quote/);
});

test("expanding the scope keeps the original notes on the builder", () => {
  const quotes = fs.readFileSync(new URL("../app/quotes/QuotesClient.tsx", import.meta.url), "utf8");
  assert.match(quotes, /Your original notes/);
  assert.match(quotes, /setOriginalNotes/);
  assert.match(quotes, /originalNotes/);
});

test("an empty builder says the draft is kept and to use Recover", () => {
  const quotes = fs.readFileSync(new URL("../app/quotes/QuotesClient.tsx", import.meta.url), "utf8");
  assert.match(quotes, /Your draft is kept in this browser/);
  assert.match(quotes, /use Recover/);

  const storage = {
    data: new Map(),
    getItem(key) {
      return this.data.has(key) ? this.data.get(key) : null;
    },
    setItem(key, value) {
      this.data.set(key, value);
    },
    removeItem(key) {
      this.data.delete(key);
    },
  };
  writeWorkingDraft(
    storage,
    {
      notesInput: "expanded scope",
      originalNotes: switchNotes,
      items: [],
    },
    "2026-12-21T12:00:00.000Z"
  );
  assert.equal(readWorkingDraft(storage).originalNotes, switchNotes);
});
