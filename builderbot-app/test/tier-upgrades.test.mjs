import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeTierUpgrades, tierUpgradesFromOptions } from "../lib/tier-upgrades.mjs";
import { buildChoiceOptions } from "../lib/quote-options.mjs";
import { quoteDraftForSave } from "../lib/quote-draft.mjs";

const switchItems = [
  { type: "material", description: "1-gang single-way light switch, white", quantity: 1, unit: "each", rate: 6 },
  { type: "labor", description: "Electrician labour", quantity: 1, unit: "hrs", rate: 45 },
];
const switchContext = { title: "Hallway light switch replacement", notes: "Replace the hallway light switch", trade: "Electrical", items: switchItems };
const switchReply = {
  standard: ["The old switch taken off and a new white switch fitted", "The circuit isolated, then tested when we finish"],
  better: [
    { text: "A brushed chrome switch plate instead of white plastic", type: "material", description: "Upgrade to brushed chrome 1-gang switch plate", quantity: 1, unit: "each", rate: 9 },
    { text: "The back box checked and replaced if it is cracked", type: "material", description: "Metal back box, if needed", quantity: 1, unit: "each", rate: 4 },
  ],
  premium: [
    { text: "A screwless designer plate in a finish you choose", type: "material", description: "Upgrade to screwless designer plate", quantity: 1, unit: "each", rate: 14 },
    { text: "A smart dimmer switch you can set from your phone", type: "material", description: "Smart dimmer switch", quantity: 1, unit: "each", rate: 38 },
    { text: "Extra time to set up and test the smart switch", type: "labor", description: "Smart switch set-up", quantity: 0.5, unit: "hrs", rate: 45 },
  ],
};

test("good AI upgrades for a switch job are kept, each with a price", () => {
  const up = sanitizeTierUpgrades(switchReply, switchContext);
  assert.ok(up);
  assert.equal(up.better.length, 2);
  assert.equal(up.premium.length, 3);
  assert.equal(up.better[0].rate, 9);
  assert.equal(up.premium[2].type, "labor");
});

test("Better and Premium add their upgrades: Premium is Better plus its own", () => {
  const up = sanitizeTierUpgrades(switchReply, switchContext);
  const [standard, better, premium] = buildChoiceOptions(switchItems, false, 20, { ...switchContext, tierUpgrades: up });
  assert.equal(standard.subtotal, 51);
  assert.equal(better.subtotal, 64); // 51 + 9 + 4
  assert.equal(premium.subtotal, 64 + 14 + 38 + 22.5);
  assert.deepEqual(better.upgrades.map((u) => u.amount), [9, 4]);
  assert.deepEqual(premium.upgrades.map((u) => u.amount), [14, 38, 22.5]);
  assert.equal(better.changes[0], "A brushed chrome switch plate instead of white plastic");
  assert.ok(standard.changes.length >= 2);
  assert.equal(standard.upgrades, undefined);
});

test("with VAT the customer sees each upgrade with VAT, so it adds up to the prices shown", () => {
  const up = sanitizeTierUpgrades(switchReply, switchContext);
  const [standard, better] = buildChoiceOptions(switchItems, true, 20, { ...switchContext, tierUpgrades: up });
  const added = better.upgrades.reduce((sum, u) => sum + u.amountShown, 0);
  assert.equal(Math.round((standard.total + added) * 100) / 100, better.total);
});

test("upgrades that do not fit the job, are padding, or cost too much are refused", () => {
  // Downlights on a one-switch job: the whole set is refused, so the older lists are used.
  const wrongJob = {
    ...switchReply,
    better: [
      { text: "Dimmable LED downlights instead of basic lamps", type: "material", description: "LED downlights", quantity: 4, unit: "each", rate: 20 },
      { text: "A USB socket where a new socket is added", type: "material", description: "USB socket", quantity: 1, unit: "each", rate: 15 },
    ],
  };
  assert.equal(sanitizeTierUpgrades(wrongJob, switchContext), null);

  const padded = sanitizeTierUpgrades(
    {
      ...switchReply,
      better: [
        { text: "Dust sheets, masking, and a clean-up", type: "service", description: "Protection", quantity: 1, unit: "job", rate: 10 },
        { text: "Upgraded materials", type: "material", description: "Upgrade", quantity: 1, unit: "job", rate: 20 },
        { text: "Gas Safe registered engineer for the work", type: "service", description: "Gas Safe", quantity: 1, unit: "job", rate: 20 },
        { text: "A brushed chrome switch plate instead of white plastic", type: "material", description: "Chrome plate upgrade", quantity: 1, unit: "each", rate: 9 },
      ],
    },
    switchContext
  );
  assert.equal(padded.better.length, 1);
  assert.equal(padded.better[0].rate, 9);

  const tooDear = sanitizeTierUpgrades(
    { ...switchReply, better: [{ text: "A gold-plated switch plate made to order", type: "material", description: "Gold plate", quantity: 1, unit: "each", rate: 900 }] },
    switchContext
  );
  assert.equal(tooDear, null, "an upgrade costing more than the cap means the set is not trusted");

  assert.equal(sanitizeTierUpgrades(null, switchContext), null);
  assert.equal(sanitizeTierUpgrades({ standard: [], better: [], premium: [] }, switchContext), null);
});

test("a saved quote rebuilt from its Standard lines keeps the priced upgrades", () => {
  const up = sanitizeTierUpgrades(switchReply, switchContext);
  const options = buildChoiceOptions(switchItems, false, 20, { ...switchContext, tierUpgrades: up });
  const back = tierUpgradesFromOptions(options);
  assert.equal(back.better.length, 2);
  assert.equal(back.premium[1].rate, 38);
  assert.equal(back.better[0].text, "A brushed chrome switch plate instead of white plastic");

  // The trade edits a Standard line; Better and Premium move with it and keep their upgrades.
  const editedItems = [{ ...switchItems[0], rate: 8 }, switchItems[1]];
  const saved = quoteDraftForSave({
    items: editedItems,
    vatEnabled: false,
    depositPercent: 20,
    choiceOptions: options,
    choiceIndex: 0,
    notesInput: switchContext.notes,
    quoteTitle: switchContext.title,
  });
  assert.equal(saved.options[0].subtotal, 53);
  assert.equal(saved.options[1].subtotal, 66);
  assert.equal(saved.options[1].upgrades.length, 2);
});

test("older quotes and a missing AI reply keep the old behaviour", () => {
  const [, better] = buildChoiceOptions(switchItems, false, 20, switchContext);
  assert.equal(better.upgrades, undefined);
  assert.equal(better.items.length, 3); // Standard lines plus the single extra line
  assert.equal(tierUpgradesFromOptions([{ label: "Better", items: better.items }]), null);
});

test("a kitchen splashback is not given shower wording, and a kitchen fit is not only paint", () => {
  const splash = { title: "Kitchen splashback tiling", notes: "Tile the splashback behind the hob and sink, about 5 m2", trade: "Tiling",
    items: [{ type: "material", description: "Ceramic wall tiles", quantity: 5, unit: "m2", rate: 30 }, { type: "labor", description: "Tiling labour", quantity: 1, unit: "days", rate: 250 }] };
  const showery = {
    standard: ["Tiles fixed behind the hob and sink", "Grouted and sealed"],
    better: [
      { text: "Tanking across the shower walls, not only the tray", type: "material", description: "Tanking kit", quantity: 1, unit: "each", rate: 60 },
      { text: "Epoxy grout in the shower, which resists mould", type: "material", description: "Epoxy grout", quantity: 1, unit: "each", rate: 35 },
    ],
    premium: [{ text: "Larger porcelain tiles with fewer grout lines", type: "material", description: "Porcelain upgrade", quantity: 5, unit: "m2", rate: 15 }],
  };
  assert.equal(sanitizeTierUpgrades(showery, splash), null);
  const good = sanitizeTierUpgrades(
    {
      standard: ["Ceramic tiles fixed behind the hob and sink", "Grouted and sealed along the worktop"],
      better: [{ text: "Rectified porcelain tiles instead of basic ceramic", type: "material", description: "Porcelain tile upgrade", quantity: 5, unit: "m2", rate: 12 }],
      premium: [{ text: "Brushed steel edge trims on every open edge", type: "material", description: "Steel edge trim", quantity: 3, unit: "lengths", rate: 9 }],
    },
    splash
  );
  assert.ok(good);
});
